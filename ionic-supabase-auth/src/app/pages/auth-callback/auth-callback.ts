import { Component, inject, OnInit, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { IonButton, IonContent, IonSpinner, IonText } from '@ionic/angular';
import { AuthService } from '../../core/auth';

/** Web only: finishes Google sign-in after Supabase redirects back here. */
@Component({
  selector: 'app-auth-callback',
  imports: [IonButton, IonContent, IonSpinner, IonText, RouterLink],
  template: `
    <ion-content class="ion-padding">
      <div class="center">
        @if (error()) {
          <ion-text color="danger"><p>{{ error() }}</p></ion-text>
          <ion-button routerLink="/login">Back to sign in</ion-button>
        } @else {
          <ion-spinner name="crescent" />
          <p>Signing you in…</p>
        }
      </div>
    </ion-content>
  `,
  styles: `
    .center {
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      gap: 12px;
      height: 100%;
      text-align: center;
    }
  `,
})
export class AuthCallbackPage implements OnInit {
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  readonly error = signal('');

  async ngOnInit(): Promise<void> {
    try {
      await this.auth.completeSignIn(window.location.href);
      await this.router.navigateByUrl('/home', { replaceUrl: true });
    } catch (err) {
      this.error.set(err instanceof Error ? err.message : 'Sign-in failed.');
    }
  }
}
