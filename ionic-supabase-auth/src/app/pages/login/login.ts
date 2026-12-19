import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import {
  IonButton,
  IonContent,
  IonHeader,
  IonIcon,
  IonInput,
  IonInputPasswordToggle,
  IonLabel,
  IonNote,
  IonSegment,
  IonSegmentButton,
  IonSpinner,
  IonText,
  IonTitle,
  IonToolbar,
} from '@ionic/angular';
import { addIcons } from 'ionicons';
import { logoGoogle } from 'ionicons/icons';
import { AuthService } from '../../core/auth';

type Mode = 'signin' | 'signup';

/** Turns network and Supabase errors into a message a user can act on. */
function friendlyError(err: unknown): string {
  const text = err instanceof Error ? err.message : String(err);
  if (/failed to fetch|network/i.test(text)) {
    return "Couldn't reach Supabase. Check your connection and the supabaseUrl in environment.ts.";
  }
  return text || 'Something went wrong. Please try again.';
}

@Component({
  selector: 'app-login',
  imports: [
    FormsModule,
    IonButton,
    IonContent,
    IonHeader,
    IonIcon,
    IonInput,
    IonInputPasswordToggle,
    IonLabel,
    IonNote,
    IonSegment,
    IonSegmentButton,
    IonSpinner,
    IonText,
    IonTitle,
    IonToolbar,
  ],
  templateUrl: './login.html',
  styleUrl: './login.scss',
})
export class LoginPage {
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);

  mode: Mode = 'signin';
  email = '';
  password = '';

  readonly busy = signal(false);
  readonly error = signal('');
  readonly message = signal('');

  constructor() {
    addIcons({ logoGoogle });
  }

  async submit(): Promise<void> {
    this.error.set('');
    this.message.set('');

    if (!this.email || this.password.length < 6) {
      this.error.set('Enter your email and a password of at least 6 characters.');
      return;
    }

    this.busy.set(true);
    try {
      if (this.mode === 'signup') {
        const { needsConfirmation } = await this.auth.signUp(this.email, this.password);
        if (needsConfirmation) {
          this.message.set('Check your inbox and click the link to confirm your email.');
          return;
        }
      } else {
        await this.auth.signIn(this.email, this.password);
      }
      await this.router.navigateByUrl('/home', { replaceUrl: true });
    } catch (err) {
      this.error.set(friendlyError(err));
    } finally {
      this.busy.set(false);
    }
  }

  async google(): Promise<void> {
    this.error.set('');
    try {
      await this.auth.signInWithGoogle();
    } catch (err) {
      this.error.set(friendlyError(err));
    }
  }
}
