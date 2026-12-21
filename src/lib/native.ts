// The Android and iOS app shells (Capacitor). Everything here is a no-op in a
// browser, so the same build runs as the web app and inside the native apps.
import { Capacitor } from '@capacitor/core';

export type NativePlatform = 'android' | 'ios';

/** True inside the Android or iOS app, false in a browser. */
export function isNative(): boolean {
  return Capacitor.isNativePlatform();
}

export function nativePlatform(): NativePlatform | undefined {
  const p = Capacitor.getPlatform();
  return p === 'android' || p === 'ios' ? p : undefined;
}

/**
 * Native notification ids must be 32-bit integers. Our reminder ids are strings,
 * so hash them (FNV-1a), keeping the value positive and non-zero.
 */
export function notificationId(id: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < id.length; i++) {
    h ^= id.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 1) || 1;
}

interface BackActions {
  /** Close the topmost sheet; return false when none is open. */
  closeSheet(): boolean;
  /** Step back inside the app (sub-view, then tab); return false at the start screen. */
  stepBack(): boolean;
}

/** One-time native setup: status-bar style, Android back button, notification taps. */
export async function initNative(actions: BackActions, onOpenLocation: (locationId: string) => void) {
  if (!isNative()) return;
  const [{ SystemBars, SystemBarsStyle }, { App }, { LocalNotifications }] = await Promise.all([
    import('@capacitor/core'),
    import('@capacitor/app'),
    import('@capacitor/local-notifications'),
  ]);
  SystemBars.setStyle({ style: SystemBarsStyle.Light }).catch(() => undefined);

  // Android back: close a sheet, then step back through the app, then leave
  // the app in the background (as the Home button does) rather than killing it.
  App.addListener('backButton', () => {
    if (actions.closeSheet()) return;
    if (actions.stepBack()) return;
    App.minimizeApp().catch(() => App.exitApp());
  });

  // Tapping a tide alert opens the app on that alert's location.
  LocalNotifications.addListener('localNotificationActionPerformed', (e) => {
    const id = (e.notification.extra as { locationId?: string } | undefined)?.locationId;
    if (id) onOpenLocation(id);
  });
}

/**
 * Save a text file and open the system share sheet for it, so it can go to a
 * calendar, Files, mail or another app. Returns false if the user cancelled.
 */
export async function shareTextFile(name: string, content: string, title: string): Promise<boolean> {
  const [{ Filesystem, Directory, Encoding }, { Share }] = await Promise.all([import('@capacitor/filesystem'), import('@capacitor/share')]);
  const file = await Filesystem.writeFile({ path: name, data: content, directory: Directory.Cache, encoding: Encoding.UTF8 });
  try {
    await Share.share({ title, files: [file.uri], dialogTitle: title });
    return true;
  } catch {
    return false;
  }
}
