import { DatePipe } from '@angular/common';
import { Component, inject } from '@angular/core';
import {
  IonButton,
  IonButtons,
  IonCard,
  IonCardContent,
  IonCardHeader,
  IonCardSubtitle,
  IonCardTitle,
  IonContent,
  IonHeader,
  IonIcon,
  IonItem,
  IonLabel,
  IonList,
  IonTitle,
  IonToolbar,
} from '@ionic/angular';
import { addIcons } from 'ionicons';
import { logOutOutline } from 'ionicons/icons';
import { AuthService } from '../../core/auth';

@Component({
  selector: 'app-home',
  imports: [
    DatePipe,
    IonButton,
    IonButtons,
    IonCard,
    IonCardContent,
    IonCardHeader,
    IonCardSubtitle,
    IonCardTitle,
    IonContent,
    IonHeader,
    IonIcon,
    IonItem,
    IonLabel,
    IonList,
    IonTitle,
    IonToolbar,
  ],
  template: `
    <ion-header>
      <ion-toolbar>
        <ion-title>Home</ion-title>
        <ion-buttons slot="end">
          <ion-button (click)="auth.signOut()" aria-label="Sign out">
            <ion-icon slot="icon-only" name="log-out-outline" />
          </ion-button>
        </ion-buttons>
      </ion-toolbar>
    </ion-header>

    <ion-content class="ion-padding">
      @if (auth.user(); as user) {
        <ion-card>
          <ion-card-header>
            <ion-card-subtitle>You're signed in</ion-card-subtitle>
            <ion-card-title>{{ user.email }}</ion-card-title>
          </ion-card-header>
          <ion-card-content>
            <ion-list lines="none">
              <ion-item>
                <ion-label>
                  <p>Signed in with</p>
                  <h3>{{ user.app_metadata['provider'] ?? 'email' }}</h3>
                </ion-label>
              </ion-item>
              <ion-item>
                <ion-label>
                  <p>Account created</p>
                  <h3>{{ user.created_at | date: 'medium' }}</h3>
                </ion-label>
              </ion-item>
              <ion-item>
                <ion-label>
                  <p>User ID (use it in Row Level Security policies)</p>
                  <h3 class="mono">{{ user.id }}</h3>
                </ion-label>
              </ion-item>
            </ion-list>
          </ion-card-content>
        </ion-card>

        <ion-button expand="block" color="medium" (click)="auth.signOut()">Sign out</ion-button>
      }
    </ion-content>
  `,
  styles: `
    .mono {
      font-family: ui-monospace, monospace;
      font-size: 13px;
      word-break: break-all;
    }
  `,
})
export class HomePage {
  protected readonly auth = inject(AuthService);

  constructor() {
    addIcons({ logOutOutline });
  }
}
