import {
  ApplicationConfig,
  inject,
  isDevMode,
  provideAppInitializer,
  provideBrowserGlobalErrorListeners,
} from '@angular/core';
import { provideRouter } from '@angular/router';
import { provideServiceWorker } from '@angular/service-worker';
import { provideIonicAngular } from '@ionic/angular';
import { routes } from './app.routes';
import { NetworkService } from './core/network';
import { SyncService } from './core/sync';

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    provideIonicAngular({}),
    provideRouter(routes),
    // Start watching the network, then start background sync.
    provideAppInitializer(async () => {
      // inject() only works before the first await, so get both services first.
      const network = inject(NetworkService);
      const sync = inject(SyncService);
      await network.init();
      await sync.init();
    }),
    // Caches the app shell so the web version opens with no connection.
    // Not needed on Android and iOS, where the files ship inside the app.
    provideServiceWorker('ngsw-worker.js', {
      enabled: !isDevMode(),
      registrationStrategy: 'registerWhenStable:30000',
    }),
  ],
};
