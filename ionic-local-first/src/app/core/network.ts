import { Injectable, signal } from '@angular/core';
import { Network } from '@capacitor/network';

/**
 * Tracks whether the device is online.
 * On Android and iOS it uses the native network status; on the web it uses
 * the browser's online and offline events. Either way, "online" only means
 * a network is connected. The sync service still handles failed requests.
 */
@Injectable({ providedIn: 'root' })
export class NetworkService {
  // Start from the browser's own guess until the native status arrives.
  readonly online = signal(typeof navigator === 'undefined' ? true : navigator.onLine);

  async init(): Promise<void> {
    const status = await Network.getStatus();
    this.online.set(status.connected);
    await Network.addListener('networkStatusChange', (s) => {
      this.online.set(s.connected);
    });
  }
}
