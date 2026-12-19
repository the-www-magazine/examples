// Your Supabase project's URL and publishable key.
// Find both in the Supabase dashboard: Project Settings → API Keys.
// The publishable key (sb_publishable_...) is safe to ship in an app:
// Row Level Security decides what each signed-in user can read and write.
export const environment = {
  supabaseUrl: 'https://YOUR-PROJECT-REF.supabase.co',
  supabasePublishableKey: 'your-publishable-key',

  // Where Supabase sends users back after Google sign-in on Android and iOS.
  // It must match the URL scheme in capacitor.config.ts, AndroidManifest.xml
  // and Info.plist, and be listed under Auth → URL Configuration in Supabase.
  nativeRedirectUrl: 'com.thewwwmagazine.authdemo://auth/callback',
};
