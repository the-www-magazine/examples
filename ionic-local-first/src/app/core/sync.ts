import { Injectable, effect, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { App } from '@capacitor/app';
import { liveQuery } from 'dexie';
import { from } from 'rxjs';
import { db, getMeta, setMeta, type Task } from './db';
import { NetworkService } from './network';
import { supabase } from './supabase';

type SyncStatus = 'idle' | 'syncing' | 'offline' | 'error';

interface RemoteTask {
  id: string;
  title: string;
  done: boolean;
  deleted: boolean;
  updated_at: string;
  server_updated_at: string;
}

/** The last row a pull applied: its server timestamp and its id. */
interface PullCursor {
  ts: string;
  id: string;
}

const NIL_UUID = '00000000-0000-0000-0000-000000000000';
const PAGE_SIZE = 500;
const PUSH_BATCH = 200;
/** Re-read this much history on each pull, in case a slow write landed late. */
const PULL_OVERLAP_MS = 5000;
const PERIODIC_SYNC_MS = 30000;

/**
 * Moves changes between IndexedDB and Supabase.
 *
 * 1. Push: send every dirty row to the push_tasks function.
 * 2. Pull: fetch rows the server changed since the last pull.
 *
 * It runs at start-up, after local edits, when the network comes back,
 * when the app returns to the foreground, and every 30 seconds.
 */
@Injectable({ providedIn: 'root' })
export class SyncService {
  private readonly network = inject(NetworkService);

  readonly status = signal<SyncStatus>('idle');
  readonly lastSyncedAt = signal<string | null>(null);
  readonly pending = toSignal(
    from(liveQuery(() => db.tasks.where('dirty').equals(1).count())),
    { initialValue: 0 },
  );

  private running: Promise<void> | null = null;
  private runAgain = false;
  private timer: ReturnType<typeof setTimeout> | undefined;
  private failures = 0;

  constructor() {
    // Sync as soon as the network comes back.
    effect(() => {
      if (this.network.online()) {
        this.requestSync(0);
      } else {
        this.status.set('offline');
      }
    });
  }

  async init(): Promise<void> {
    this.lastSyncedAt.set((await getMeta('lastSyncedAt')) ?? null);
    setInterval(() => this.requestSync(0), PERIODIC_SYNC_MS);
    await App.addListener('resume', () => this.requestSync(0));
  }

  /** Ask for a sync soon. Several quick edits are grouped into one sync. */
  requestSync(delayMs = 800): void {
    clearTimeout(this.timer);
    this.timer = setTimeout(() => void this.syncNow(), delayMs);
  }

  syncNow(): Promise<void> {
    if (!this.network.online()) {
      this.status.set('offline');
      return Promise.resolve();
    }
    if (this.running) {
      this.runAgain = true;
      return this.running;
    }
    this.running = this.run().finally(() => {
      this.running = null;
      if (this.runAgain) {
        this.runAgain = false;
        this.requestSync(0);
      }
    });
    return this.running;
  }

  private async run(): Promise<void> {
    this.status.set('syncing');
    try {
      await this.ensureSession();
      await this.push();
      await this.pull();
      const now = new Date().toISOString();
      await setMeta('lastSyncedAt', now);
      this.lastSyncedAt.set(now);
      this.failures = 0;
      this.status.set(this.network.online() ? 'idle' : 'offline');
    } catch (err) {
      console.warn('Sync failed, will retry', err);
      this.failures++;
      this.status.set(this.network.online() ? 'error' : 'offline');
      // Back off: 2s, 4s, 8s ... up to one minute.
      this.requestSync(Math.min(60000, 1000 * 2 ** this.failures));
    }
  }

  /** Each device gets an anonymous Supabase user the first time it syncs. */
  private async ensureSession(): Promise<void> {
    const { data } = await supabase.auth.getSession();
    if (data.session) return;
    const { error } = await supabase.auth.signInAnonymously();
    if (error) throw error;
  }

  private async push(): Promise<void> {
    for (;;) {
      const batch = await db.tasks.where('dirty').equals(1).limit(PUSH_BATCH).toArray();
      if (batch.length === 0) return;

      const { data, error } = await supabase.rpc('push_tasks', {
        rows: batch.map((t) => ({
          id: t.id,
          title: t.title,
          done: t.done,
          deleted: t.deleted,
          updated_at: t.updatedAt,
        })),
      });
      if (error) throw error;

      // The server returns what it now holds for every row we sent. If our
      // edit lost to a newer or equal one, that's the winner, not our copy.
      const serverRows = new Map(((data ?? []) as RemoteTask[]).map((r) => [r.id, r]));
      let missing = 0;

      await db.transaction('rw', db.tasks, async () => {
        for (const sent of batch) {
          const current = await db.tasks.get(sent.id);
          // Edited again during the push: keep it dirty for the next push.
          if (!current || current.updatedAt !== sent.updatedAt) continue;
          const server = serverRows.get(sent.id);
          // No confirmation from the server: keep it dirty.
          if (!server) {
            missing++;
            continue;
          }
          // Adopt the server's version and mark the row clean.
          await this.applyRemote(server);
        }
      });

      // Something is wrong on the server side (for example, a row-level
      // security rule). Fail this sync so run() retries with backoff,
      // instead of sending the same batch again straight away.
      if (missing > 0) {
        throw new Error(`push_tasks returned no row for ${missing} task(s)`);
      }

      if (batch.length < PUSH_BATCH) return;
    }
  }

  private async pull(): Promise<void> {
    const saved = await getMeta('pullCursor');
    let cursor: PullCursor = saved?.startsWith('{')
      ? JSON.parse(saved)
      : { ts: saved ?? '1970-01-01T00:00:00Z', id: NIL_UUID };

    // The first page re-reads a short window before the cursor, in case a
    // slow transaction became visible after our last pull.
    const overlapStart = new Date(Date.parse(cursor.ts) - PULL_OVERLAP_MS).toISOString();
    let firstPage = true;

    for (;;) {
      let query = supabase
        .from('tasks')
        .select('id,title,done,deleted,updated_at,server_updated_at')
        .order('server_updated_at', { ascending: true })
        .order('id', { ascending: true })
        .limit(PAGE_SIZE);
      query = firstPage
        ? query.gte('server_updated_at', overlapStart)
        : query.or(
            `server_updated_at.gt."${cursor.ts}",` +
              `and(server_updated_at.eq."${cursor.ts}",id.gt.${cursor.id})`,
          );

      const { data, error } = await query;
      if (error) throw error;
      const rows = (data ?? []) as RemoteTask[];
      if (rows.length === 0) return;

      await db.transaction('rw', db.tasks, async () => {
        for (const r of rows) {
          await this.applyRemote(r);
        }
      });

      // Keep the server's timestamp string as it is. It has microseconds,
      // and converting it to a JavaScript Date would round them away.
      const last = rows[rows.length - 1];
      cursor = { ts: last.server_updated_at, id: last.id };
      await setMeta('pullCursor', JSON.stringify(cursor));
      firstPage = false;
      if (rows.length < PAGE_SIZE) return;
    }
  }

  /** Last write wins: keep whichever version was changed most recently. */
  private async applyRemote(r: RemoteTask): Promise<void> {
    const local = await db.tasks.get(r.id);
    const remoteTime = Date.parse(r.updated_at);
    if (local && local.dirty === 1 && Date.parse(local.updatedAt) > remoteTime) {
      return; // Our newer local edit will be pushed on the next sync.
    }
    const task: Task = {
      id: r.id,
      title: r.title,
      done: r.done,
      deleted: r.deleted,
      updatedAt: new Date(remoteTime).toISOString(),
      dirty: 0,
    };
    await db.tasks.put(task);
  }
}
