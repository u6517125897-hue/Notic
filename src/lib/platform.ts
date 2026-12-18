// Device and browser facts that change what the app can promise, especially on iPhone.
import { isNative, nativePlatform, type NativePlatform } from './native';
import { checkPermission } from './notify/scheduler';

export function isIOS(): boolean {
  if (typeof navigator === 'undefined') return false;
  return /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
}

/** Running from the Home Screen (installed), not in a browser tab. */
export function isStandalone(): boolean {
  if (typeof window === 'undefined') return false;
  return window.matchMedia?.('(display-mode: standalone)').matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;
}

export interface DeviceReport {
  /** Running inside the Android or iOS app rather than a browser. */
  native?: NativePlatform;
  ios: boolean;
  standalone: boolean;
  notifications: NotificationPermission | 'unsupported';
  serviceWorker: 'active' | 'installing' | 'none' | 'unsupported';
  periodicSync: boolean;
  storagePersisted: boolean | 'unknown';
  online: boolean;
  timezone: string;
  userAgent: string;
}

export async function deviceReport(): Promise<DeviceReport> {
  if (isNative()) {
    const native = nativePlatform();
    return {
      native,
      ios: native === 'ios',
      standalone: true,
      notifications: await checkPermission(),
      serviceWorker: 'unsupported',
      periodicSync: true,
      storagePersisted: true,
      online: navigator.onLine,
      timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
      userAgent: navigator.userAgent,
    };
  }
  let serviceWorker: DeviceReport['serviceWorker'] = 'unsupported';
  let periodicSync = false;
  if ('serviceWorker' in navigator) {
    const reg = await navigator.serviceWorker.getRegistration().catch(() => undefined);
    serviceWorker = reg?.active ? 'active' : reg ? 'installing' : 'none';
    periodicSync = !!reg && 'periodicSync' in reg;
  }
  let storagePersisted: DeviceReport['storagePersisted'] = 'unknown';
  try {
    if (navigator.storage?.persisted) storagePersisted = await navigator.storage.persisted();
  } catch {
    /* ignore */
  }
  return {
    ios: isIOS(),
    standalone: isStandalone(),
    notifications: typeof Notification === 'undefined' ? 'unsupported' : Notification.permission,
    serviceWorker,
    periodicSync,
    storagePersisted,
    online: navigator.onLine,
    timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
    userAgent: navigator.userAgent,
  };
}

/**
 * Ask the browser to keep saved locations, reminders and cached forecasts.
 * Safari clears storage of sites not opened for a week unless they are on the Home Screen.
 */
export async function requestPersistentStorage(): Promise<void> {
  if (isNative()) return; // app storage is not evicted
  try {
    if (navigator.storage?.persist && !(await navigator.storage.persisted())) await navigator.storage.persist();
  } catch {
    /* not supported */
  }
}
