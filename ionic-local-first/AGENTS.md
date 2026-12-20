# AGENTS.md

## Project
Local-first task app: Ionic 9 + Angular 22 (standalone, zoneless) + Capacitor 9.
Data lives in IndexedDB (Dexie 4) and syncs to Supabase in the background.

## Commands
- Install: `npm ci`
- Dev server: `npm start` (http://localhost:4200)
- Build (also the main check): `npm run build`
- Android: `npm run android` / iOS: `npm run ios`
- There are no unit tests yet. A change is done when `npm run build` passes.

## Layout
- `src/app/core/db.ts` – Dexie schema. Bump the version number for schema changes.
- `src/app/core/tasks.ts` – all reads and writes
- `src/app/core/sync.ts` – push, pull, retries, conflict handling
- `src/app/pages/tasks/` – the only screen
- `supabase/schema.sql` – table, RLS policy, `push_tasks` function

## Rules
- Every write goes to IndexedDB first and sets `dirty: 1`. Never call Supabase from a page.
- Never hard-delete tasks. Set `deleted: true` so the deletion syncs.
- Conflict rule is last write wins on `updated_at`, enforced in `push_tasks`.
  Keep the app and SQL in step if you change it.
- Pull uses `server_updated_at`, never the device clock.
- State with Angular signals. Ionic components only for UI.

## Never
- Never commit real Supabase keys. `environment.ts` holds placeholders.
- Never use the Supabase secret (service role) key in this app.
- Don't edit `android/`, `ios/` or `dist/` unless asked.
