# Local-first tasks with Ionic, Angular, Capacitor and Supabase

A small task app that works fully offline. Every change is saved on the device first, in IndexedDB, and syncs to Supabase in the background when a connection is available.

Tutorial: [Local-First Ionic App with Offline Sync (Angular, Capacitor and Supabase)](https://thewwwmagazine.com/ionic-local-first-offline-sync/)

![The app on a phone, offline, in light and dark mode](screenshot.png)

## What it shows

- **IndexedDB as the source of truth** with [Dexie](https://dexie.org/). The UI reads a live query, so the list updates on every change.
- **An outbox pattern.** Every edit marks its row as `dirty`. Sync sends dirty rows, then clears the flag.
- **Last write wins** conflict handling, enforced on the server by the `push_tasks` function, so an old offline edit can't overwrite a newer one.
- **Incremental pulls** using a server timestamp, so devices only download what changed.
- **Soft deletes**, so deletions sync to other devices.
- **Network awareness** with `@capacitor/network`, plus retries with backoff.
- **An offline web version** with the Angular service worker. On Android and iOS the app files ship inside the app.
- **Anonymous Supabase users**, so the demo works without a sign-up screen. Row Level Security keeps each user's tasks private.

Stack: Ionic 9, Angular 22 (standalone, zoneless), Capacitor 9, Dexie 4, supabase-js 2.

## Run it

1. In your Supabase project's Authentication settings, turn on **Allow anonymous sign-ins**.
2. Open the **SQL editor** and run [`supabase/schema.sql`](supabase/schema.sql).
3. Put your project URL and publishable key in `src/environments/environment.ts`.
4. Install and start:

```bash
npm install
npm start
```

Open http://localhost:4200, add a few tasks, then turn off your network in the browser's developer tools. Keep adding and editing tasks, and reload the page. Then turn the network back on and watch the pending count go to zero.

The service worker only runs in a production build. To test the offline web version, serve the build output:

```bash
npm run build
npx http-server dist/ionic-local-first/browser -p 8080
```

## Regression tests

`tests/push_reconcile_test.py` drives the production build in headless Chromium against a mocked Supabase API. It checks that a stale offline edit is replaced by the server's winning row and marked clean, and that the app backs off when `push_tasks` refuses a full batch of 200 rows. See the top of the file for how to run it.

## Android and iOS

Use Node.js 24.15 or later in the 24.x line for the native builds (Capacitor 9 requires Node 24; Angular 22 supports ^24.15.0). Node 22 still works for the web build.

```bash
npm install @capacitor/android@^9.2.0   # on a Mac, for iOS: npm install @capacitor/ios@^9.2.0
npx cap add android                      # or: npx cap add ios
npm run android                          # or: npm run ios
```

No extra native setup is needed. IndexedDB and the Supabase session are stored inside the app's WebView.

## How sync works

| Step | What happens |
|---|---|
| Write | The app writes to IndexedDB with `dirty: 1` and a device timestamp. |
| Push | Dirty rows go to `push_tasks` in batches of 200. The server keeps whichever version has the newer `updated_at`. |
| Reconcile | `push_tasks` returns the row the server holds for every ID sent. The app adopts that version and marks the row clean, so an edit the server rejected doesn't linger on the device. A row edited again during the push stays dirty. |
| Pull | The app fetches rows after its last cursor (`server_updated_at` plus `id`, so rows sharing a timestamp aren't skipped), re-reading a 5-second window. |
| Merge | A newer local edit that hasn't been pushed yet is kept. Otherwise the server version replaces the local copy. |

Sync runs at start-up, shortly after each edit, when the network comes back, when the app returns to the foreground, and every 30 seconds.

## Limits

- **Last write wins uses device clocks.** If a device clock is badly wrong, its edits can win or lose unfairly. For collaborative editing, use a CRDT library instead.
- **Anonymous users are tied to one device.** If the app's storage is cleared, that anonymous account and its link to the data are lost. For real apps, let users sign in (see [ionic-supabase-auth](../ionic-supabase-auth)), and Supabase can link an anonymous user to a permanent account.
- **The 5-second pull overlap isn't a guarantee.** Postgres `now()` records when a transaction started, not when it committed, so a transaction that runs longer than the window can be missed until that row changes again. For lossless sync, use a dedicated sync engine.
- **Whole-row conflicts.** Two offline edits to different fields of the same task still resolve as one winner.
- **Anonymous sign-ins can be abused** to create lots of users. Supabase recommends turning on CAPTCHA or rate limits for them before you go to production.
- **Browsers can evict IndexedDB** when storage is very low. Calling `navigator.storage.persist()` asks the browser to keep it.

## Files

```
src/app/core/db.ts        Dexie database and schema
src/app/core/tasks.ts     Reads and writes (always local first)
src/app/core/sync.ts      Push, pull, retries and conflict handling
src/app/core/network.ts   Online and offline status
src/app/core/supabase.ts  Supabase client
src/app/pages/tasks/      The task list screen
supabase/schema.sql       Table, Row Level Security and push function
```

## License

MIT
