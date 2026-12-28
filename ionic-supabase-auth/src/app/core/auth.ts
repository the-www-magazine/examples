import { computed, inject, Injectable, NgZone, signal } from '@angular/core';
import { Router } from '@angular/router';
import { App, URLOpenListenerEvent } from '@capacitor/app';
import { Browser } from '@capacitor/browser';
import { Capacitor } from '@capacitor/core';
import { Session } from '@supabase/supabase-js';
import { environment } from '../../environments/environment';
import { SupabaseService } from './supabase';

@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly supabase = inject(SupabaseService).client;
  private readonly router = inject(Router);
  private readonly zone = inject(NgZone);

  /** The current session, or null when signed out. */
  readonly session = signal<Session | null>(null);
  /** True once the saved session has been loaded at startup. */
  readonly ready = signal(false);

  readonly user = computed(() => this.session()?.user ?? null);
  readonly isSignedIn = computed(() => this.session() !== null);

  /** Runs once at startup, before the first route loads. */
  async init(): Promise<void> {
    const { data } = await this.supabase.auth.getSession();
    this.session.set(data.session);

    this.supabase.auth.onAuthStateChange((_event, session) => {
      this.session.set(session);
    });

    if (Capacitor.isNativePlatform()) {
      this.listenForDeepLinks();
      this.refreshOnlyWhenActive();
    }

    this.ready.set(true);
  }

  async signUp(email: string, password: string) {
    const { data, error } = await this.supabase.auth.signUp({ email, password });
    if (error) throw error;
    // With "Confirm email" turned on, session is null until the user clicks
    // the link in the confirmation email.
    return { needsConfirmation: data.session === null };
  }

  async signIn(email: string, password: string): Promise<void> {
    const { error } = await this.supabase.auth.signInWithPassword({ email, password });
    if (error) throw error;
  }

  async signInWithGoogle(): Promise<void> {
    const native = Capacitor.isNativePlatform();
    const redirectTo = native
      ? environment.nativeRedirectUrl
      : `${window.location.origin}/auth/callback`;

    const { data, error } = await this.supabase.auth.signInWithOAuth({
      provider: 'google',
      options: {
        redirectTo,
        // In the app we open the Google page ourselves in the system browser.
        skipBrowserRedirect: native,
      },
    });
    if (error) throw error;

    if (native && data.url) {
      await Browser.open({ url: data.url, windowName: '_self' });
    }
  }

  /** Swaps the ?code= from the redirect URL for a session. */
  async completeSignIn(url: string): Promise<void> {
    const params = new URL(url).searchParams;
    const errorText = params.get('error_description') ?? params.get('error');
    if (errorText) throw new Error(errorText);

    const code = params.get('code');
    if (!code) throw new Error('No sign-in code was found in the redirect URL.');

    const { error } = await this.supabase.auth.exchangeCodeForSession(code);
    if (error) throw error;
  }

  async signOut(): Promise<void> {
    await this.supabase.auth.signOut();
    await this.router.navigateByUrl('/login', { replaceUrl: true });
  }

  /** Android and iOS: Supabase redirects to our URL scheme after Google sign-in. */
  private listenForDeepLinks(): void {
    App.addListener('appUrlOpen', ({ url }: URLOpenListenerEvent) => {
      void this.handleRedirect(url);
    });

    // If the OS closed the app while the browser was open, the redirect
    // starts it again. Read the launch URL too, so that link isn't missed.
    App.getLaunchUrl()
      .then((launch) => {
        if (launch?.url) void this.handleRedirect(launch.url);
      })
      .catch(() => undefined);
  }

  private handledRedirect: string | null = null;

  private async handleRedirect(url: string): Promise<void> {
    if (!url.startsWith(environment.nativeRedirectUrl)) return;
    if (url === this.handledRedirect) return; // Each code works only once.
    this.handledRedirect = url;

    await this.zone.run(async () => {
      await Browser.close().catch(() => undefined); // iOS closes it for us
      try {
        await this.completeSignIn(url);
        await this.router.navigateByUrl('/home', { replaceUrl: true });
      } catch (err) {
        console.error('Google sign-in failed', err);
        await this.router.navigateByUrl('/login', { replaceUrl: true });
      }
    });
  }

  /** Stops token refresh timers while the app is in the background. */
  private refreshOnlyWhenActive(): void {
    App.addListener('appStateChange', ({ isActive }) => {
      if (isActive) {
        this.supabase.auth.startAutoRefresh();
      } else {
        this.supabase.auth.stopAutoRefresh();
      }
    });
  }
}
