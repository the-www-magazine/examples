import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import {
  AlertController,
  IonBadge,
  IonButton,
  IonButtons,
  IonCheckbox,
  IonContent,
  IonFooter,
  IonHeader,
  IonIcon,
  IonInput,
  IonItem,
  IonItemOption,
  IonItemOptions,
  IonItemSliding,
  IonLabel,
  IonList,
  IonNote,
  IonTitle,
  IonToolbar,
} from '@ionic/angular';
import { addIcons } from 'ionicons';
import { add, cloudDoneOutline, cloudOfflineOutline, refresh, syncOutline, trash, warningOutline } from 'ionicons/icons';
import type { Task } from '../../core/db';
import { NetworkService } from '../../core/network';
import { SyncService } from '../../core/sync';
import { TaskStore } from '../../core/tasks';

@Component({
  selector: 'app-tasks',
  imports: [
    FormsModule,
    IonBadge, IonButton, IonButtons, IonCheckbox, IonContent, IonFooter, IonHeader,
    IonIcon, IonInput, IonItem, IonItemOption, IonItemOptions, IonItemSliding,
    IonLabel, IonList, IonNote, IonTitle, IonToolbar,
  ],
  template: `
    <ion-header>
      <ion-toolbar>
        <ion-title>Tasks</ion-title>
        <ion-buttons slot="end">
          <ion-button (click)="sync.syncNow()" [disabled]="!network.online()" aria-label="Sync now">
            <ion-icon slot="icon-only" name="refresh" />
          </ion-button>
        </ion-buttons>
      </ion-toolbar>
      <ion-toolbar>
        <form class="add" (ngSubmit)="add()">
          <ion-input
            name="title"
            [(ngModel)]="draft"
            placeholder="Add a task"
            aria-label="New task"
            maxlength="500"
          />
          <ion-button type="submit" [disabled]="!draft().trim()" aria-label="Add task">
            <ion-icon slot="icon-only" name="add" />
          </ion-button>
        </form>
      </ion-toolbar>
    </ion-header>

    <ion-content>
      @if (store.tasks().length === 0) {
        <p class="empty">No tasks yet. Add one above, online or offline.</p>
      }
      <ion-list>
        @for (task of store.tasks(); track task.id) {
          <ion-item-sliding>
            <ion-item>
              <ion-checkbox
                slot="start"
                [checked]="task.done"
                (ionChange)="store.toggle(task)"
                [attr.aria-label]="'Mark ' + task.title + ' as done'"
              />
              <ion-label [class.done]="task.done" (click)="rename(task)">{{ task.title }}</ion-label>
              @if (task.dirty) {
                <ion-note slot="end" class="unsynced">Not synced</ion-note>
              }
            </ion-item>
            <ion-item-options side="end">
              <ion-item-option color="danger" (click)="store.remove(task)">
                <ion-icon slot="icon-only" name="trash" />
              </ion-item-option>
            </ion-item-options>
          </ion-item-sliding>
        }
      </ion-list>
    </ion-content>

    <ion-footer>
      <ion-toolbar>
        <div class="status" role="status" aria-live="polite">
          <ion-icon [name]="statusIcon()" />
          <span>{{ statusText() }}</span>
          @if (sync.pending() > 0) {
            <ion-badge color="warning">{{ sync.pending() }} pending</ion-badge>
          }
        </div>
      </ion-toolbar>
    </ion-footer>
  `,
  styles: `
    .add { display: flex; align-items: center; gap: 8px; padding: 0 12px; }
    .add ion-input { flex: 1; }
    .empty { text-align: center; color: var(--ion-color-medium); margin-top: 48px; padding: 0 24px; }
    .done { text-decoration: line-through; color: var(--ion-color-medium); }
    .unsynced { font-size: 12px; }
    .status { display: flex; align-items: center; gap: 8px; padding: 0 16px; font-size: 14px; }
  `,
})
export class TasksPage {
  protected readonly store = inject(TaskStore);
  protected readonly sync = inject(SyncService);
  protected readonly network = inject(NetworkService);
  private readonly alerts = inject(AlertController);

  protected readonly draft = signal('');

  protected readonly statusIcon = computed(() => {
    switch (this.sync.status()) {
      case 'offline': return 'cloud-offline-outline';
      case 'syncing': return 'sync-outline';
      case 'error': return 'warning-outline';
      default: return 'cloud-done-outline';
    }
  });

  protected readonly statusText = computed(() => {
    switch (this.sync.status()) {
      case 'offline': return 'Offline. Changes are saved on this device.';
      case 'syncing': return 'Syncing…';
      case 'error': return 'Sync failed. Retrying soon.';
      default: {
        const at = this.sync.lastSyncedAt();
        return at ? `Synced ${new Date(at).toLocaleTimeString()}` : 'Not synced yet';
      }
    }
  });

  constructor() {
    addIcons({ add, cloudDoneOutline, cloudOfflineOutline, refresh, syncOutline, trash, warningOutline });
  }

  protected async add(): Promise<void> {
    const title = this.draft();
    this.draft.set('');
    await this.store.add(title);
  }

  protected async rename(task: Task): Promise<void> {
    const alert = await this.alerts.create({
      header: 'Rename task',
      inputs: [{ name: 'title', value: task.title, attributes: { maxlength: 500 } }],
      buttons: [
        { text: 'Cancel', role: 'cancel' },
        { text: 'Save', handler: (v: { title: string }) => void this.store.rename(task, v.title) },
      ],
    });
    await alert.present();
  }
}
