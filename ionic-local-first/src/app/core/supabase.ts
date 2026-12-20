import { createClient } from '@supabase/supabase-js';
import { environment } from '../../environments/environment';

// One shared client. Supabase keeps the session in localStorage,
// which also works inside the Capacitor WebView on Android and iOS.
export const supabase = createClient(
  environment.supabaseUrl,
  environment.supabasePublishableKey,
  {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: false,
    },
  },
);
