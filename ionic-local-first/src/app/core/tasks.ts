import { Injectable, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { liveQuery } from 'dexie';
import { from } from 'rxjs';
import { db, newId, type Task } from './db';
import { SyncService } from './sync';

/**
 * Reads and writes tasks. Every write goes to IndexedDB first and marks
 * the row as dirty, so the app works the same with or without a network.
 * The sync service sends dirty rows to Supabase later.
 */
@Injectable({ providedIn: 'root' })
export class TaskStore {
  private readonly sync = inject(SyncService);

  /** Live list of visible tasks, newest first. Updates on every change. */
  readonly tasks = toSignal(
    from(
      liveQuery(async () => {
        const all = await db.tasks.orderBy('updatedAt').reverse().toArray();
        return all.filter((t) => !t.deleted);
      }),
    ),
    { initialValue: [] as Task[] },
  );

  async add(title: string): Promise<void> {
    const clean = title.trim();
    if (!clean) return;
    await db.tasks.add({
      id: newId(),
      title: clean.slice(0, 500),
      done: false,
      deleted: false,
      updatedAt: new Date().toISOString(),
      dirty: 1,
    });
    this.sync.requestSync();
  }

  async toggle(task: Task): Promise<void> {
    await this.update(task.id, { done: !task.done });
  }

  async rename(task: Task, title: string): Promise<void> {
    const clean = title.trim();
    if (!clean || clean === task.title) return;
    await this.update(task.id, { title: clean.slice(0, 500) });
  }

  /** Soft delete, so the deletion can sync to other devices. */
  async remove(task: Task): Promise<void> {
    await this.update(task.id, { deleted: true });
  }

  private async update(id: string, changes: Partial<Task>): Promise<void> {
    await db.tasks.update(id, {
      ...changes,
      updatedAt: new Date().toISOString(),
      dirty: 1,
    });
    this.sync.requestSync();
  }
}
