import Dexie, { type EntityTable } from 'dexie';

export interface Task {
  id: string;
  title: string;
  done: boolean;
  deleted: boolean;
  /** When the change was made on this device (ISO string). */
  updatedAt: string;
  /** 1 = changed locally and not yet sent to the server. 0 = in sync. */
  dirty: 0 | 1;
}

interface Meta {
  key: string;
  value: string;
}

/**
 * The on-device database. It is the source of truth for the UI:
 * every screen reads from here, and every edit is written here first.
 */
export const db = new Dexie('local-first-tasks') as Dexie & {
  tasks: EntityTable<Task, 'id'>;
  meta: EntityTable<Meta, 'key'>;
};

db.version(1).stores({
  // Primary key first, then the fields we query by.
  tasks: 'id, dirty, updatedAt',
  meta: 'key',
});

export async function getMeta(key: string): Promise<string | undefined> {
  return (await db.meta.get(key))?.value;
}

export async function setMeta(key: string, value: string): Promise<void> {
  await db.meta.put({ key, value });
}

export function newId(): string {
  const c: Crypto = globalThis.crypto;
  if (typeof c.randomUUID === 'function') {
    return c.randomUUID();
  }
  // Fallback for older WebViews without crypto.randomUUID().
  const b = c.getRandomValues(new Uint8Array(16));
  b[6] = (b[6] & 0x0f) | 0x40;
  b[8] = (b[8] & 0x3f) | 0x80;
  const h = [...b].map((x) => x.toString(16).padStart(2, '0')).join('');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}
