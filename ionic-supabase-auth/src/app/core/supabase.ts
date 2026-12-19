import { Injectable } from '@angular/core';
import { Preferences } from '@capacitor/preferences';
import { createClient, SupabaseClient, SupportedStorage } from '@supabase/supabase-js';
import { environment } from '../../environments/environment';

/**
 * Stores the Supabase session with Capacitor Preferences.
 * On Android and iOS this is the app's native key-value storage, so the user
 * stays signed in after the app is closed. On the web it falls back to
 * localStorage.
 */
const capacitorStorage: SupportedStorage = {
  getItem: async (key) => (await Preferences.get({ key })).value,
  setItem: async (key, value) => {
    await Preferences.set({ key, value });
  },
  removeItem: async (key) => {
    await Preferences.remove({ key });
  },
};

@Injectable({ providedIn: 'root' })
export class SupabaseService {
  readonly client: SupabaseClient = createClient(
    environment.supabaseUrl,
    environment.supabasePublishableKey,
    {
      auth: {
        storage: capacitorStorage,
        persistSession: true,
        autoRefreshToken: true,
        // We exchange the OAuth code ourselves, on the web and in the app.
        detectSessionInUrl: false,
        // PKCE returns a short-lived ?code= that only this device can use.
        flowType: 'pkce',
      },
    },
  );
}
