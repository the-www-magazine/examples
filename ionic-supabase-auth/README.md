# Ionic + Angular + Supabase Auth

> 📖 **Full tutorial:** [Ionic Supabase Auth: Email and Google Sign-In with Angular and Capacitor](https://thewwwmagazine.com/ionic-supabase-auth/)

A complete sign-in flow for an Ionic Angular app, backed by Supabase Auth:

- Email and password sign-up and sign-in
- "Continue with Google" on the web, Android and iOS (OAuth with PKCE and a deep link)
- The session is saved with Capacitor Preferences, so users stay signed in
- Route guards for signed-in and signed-out pages
- Zoneless Angular with signals, standalone Ionic components, light and dark mode

![Login, home and dark mode screens](./screenshot.png)

## Tested with

- Node.js 22 for the web build. For Android and iOS, use Node.js 24.15 or later in the 24.x line (Capacitor 9 requires Node 24; Angular 22 supports ^24.15.0)
- Ionic 9.1 / Angular 22.3 / Capacitor 9.2
- @supabase/supabase-js 2.120
- Last tested: 2026-12-19 (web build, plus a simulated sign-in in Chromium)

## Run it on the web

```bash
cd ionic-supabase-auth
npm install
npm start
```

Open http://localhost:4200. Before you sign in, add your Supabase keys (next section).

## 1. Add your Supabase keys

Edit `src/environments/environment.ts`:

```ts
supabaseUrl: 'https://YOUR-PROJECT-REF.supabase.co',
supabasePublishableKey: 'your-publishable-key',
```

Find both in the Supabase dashboard under **Project Settings → API Keys**.
The publishable key is meant to ship inside apps. Never put a secret key (`sb_secret_...`) in this project.

## 2. Allow the redirect URLs in Supabase

In **Authentication → URL Configuration**, add these to **Redirect URLs**:

```
http://localhost:4200/auth/callback
com.thewwwmagazine.authdemo://auth/callback
```

Add your live site's `/auth/callback` URL too when you deploy.

## 3. Turn on Google sign-in (optional)

1. In Google Cloud Console, create an OAuth client ID of type **Web application**.
2. Add `https://YOUR-PROJECT-REF.supabase.co/auth/v1/callback` as an authorised redirect URI.
3. In Supabase, open **Authentication → Sign In / Providers → Google**, turn it on and paste the client ID and secret.

## 4. Run it on Android and iOS

Install Capacitor's native platform packages first, then add the projects. iOS needs a Mac with Xcode.

```bash
npm install @capacitor/android@^9.2.0
npx cap add android

# on a Mac
npm install @capacitor/ios@^9.2.0
npx cap add ios
```

Then register the app's URL scheme so the Google redirect opens the app.

**Android** — in `android/app/src/main/AndroidManifest.xml`, add this inside the `<activity>` tag, next to the existing `<intent-filter>`:

```xml
<intent-filter>
    <action android:name="android.intent.action.VIEW" />
    <category android:name="android.intent.category.DEFAULT" />
    <category android:name="android.intent.category.BROWSABLE" />
    <data android:scheme="@string/custom_url_scheme" />
</intent-filter>
```

Capacitor sets `custom_url_scheme` to your app ID (`com.thewwwmagazine.authdemo`) in `strings.xml`.

**iOS** — in `ios/App/App/Info.plist`, add inside the top-level `<dict>`:

```xml
<key>CFBundleURLTypes</key>
<array>
    <dict>
        <key>CFBundleURLName</key>
        <string>com.thewwwmagazine.authdemo</string>
        <key>CFBundleURLSchemes</key>
        <array>
            <string>com.thewwwmagazine.authdemo</string>
        </array>
    </dict>
</array>
```

Then build and open the native project:

```bash
npm run android   # opens Android Studio
npm run ios       # opens Xcode
```

If you change `appId` in `capacitor.config.ts`, change the scheme in `environment.ts`, the iOS `Info.plist` and the Supabase redirect URL to match.

## How it works

| File | What it does |
|---|---|
| `src/app/core/supabase.ts` | Creates the Supabase client with PKCE and Capacitor Preferences storage |
| `src/app/core/auth.ts` | Session signals, sign-up, sign-in, Google OAuth, deep-link handling (including `App.getLaunchUrl()` for cold starts), sign-out |
| `src/app/core/auth.guard.ts` | `authGuard` for private pages, `guestGuard` for the login page |
| `src/app/pages/login/` | Email/password form and the Google button |
| `src/app/pages/home/` | Shows the signed-in user and a sign-out button |
| `src/app/pages/auth-callback/` | Web only: swaps the `?code=` for a session |

## Common errors

- **"Couldn't reach Supabase"** — `supabaseUrl` in `environment.ts` is still the placeholder, or there's no network.
- **"Email not confirmed"** — Supabase requires email confirmation by default. Click the link in the email, or turn off **Confirm email** under Authentication → Sign In / Providers → Email while testing.
- **Google sign-in returns to the website instead of the app** — the redirect URL isn't in Supabase's Redirect URLs list, or the URL scheme isn't registered in `AndroidManifest.xml` / `Info.plist`.
- **"No sign-in code was found in the redirect URL"** — the redirect URL in Supabase doesn't exactly match the one in `environment.ts`.
- **"invalid flow state, no valid flow state found"** — the sign-in started on a different device or browser than it finished on. Start again from the same app.

## Security notes

- Capacitor Preferences isn't encrypted. For banking-grade apps, store the session in the iOS Keychain / Android Keystore with a secure storage plugin instead.
- Turn on Row Level Security for every table, and write policies with `auth.uid()`.
- Before you submit to the App Store, check Apple's [guideline 4.8](https://developer.apple.com/app-store/review/guidelines/#login-services). An app that uses Google Sign-In for the main account must also offer an equivalent privacy-focused login. Most apps meet it with Sign in with Apple, which Supabase supports.

## Licence

MIT. See the [licence](../LICENSE) at the root of this repo.
