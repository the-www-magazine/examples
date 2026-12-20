# AGENTS.md

## Project
Ionic 9 + Angular 22 (standalone, zoneless) + Capacitor 9 app with
Supabase email and Google sign-in. Web first; Android and iOS via Capacitor.

## Commands
- Install: `npm ci`
- Dev server: `npm start` (http://localhost:4200)
- Build (also the main check): `npm run build`
- Android: `npm run android` / iOS: `npm run ios`
- There are no unit tests yet. A change is done when `npm run build` passes.

## Layout
- `src/app/core/` – Supabase client, AuthService, route guards
- `src/app/pages/` – login, home, auth-callback (one folder per page)
- `src/environments/environment.ts` – Supabase URL and publishable key
- `capacitor.config.ts` – app ID and web directory

## Conventions
- Standalone components only. No NgModules.
- State with Angular signals, not BehaviorSubject.
- Use Ionic components (`ion-*`) for UI; no other UI library.
- Keep Supabase calls inside `src/app/core/`. Pages call AuthService.
- 2-space indentation, single quotes, strict TypeScript.

## Auth rules
- Sign-in uses PKCE. Don't switch to the implicit flow.
- Sessions are stored with Capacitor Preferences, not localStorage.
- The native redirect URL is `com.thewwwmagazine.authdemo://auth/callback`.
  Changing it means updating Android and iOS config too.

## Never
- Never commit real keys. `environment.ts` holds placeholders only.
- Never use the Supabase secret (service role) key in this app.
- Don't edit files in `android/`, `ios/` or `dist/` unless asked.
- Don't add dependencies without saying why.
