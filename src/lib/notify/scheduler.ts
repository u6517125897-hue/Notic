import { get, set } from 'idb-keyval';
import type { ScheduledNotification } from './reminders';
import { isNative, notificationId } from '../native';

export const QUEUE_KEY = 'notifications:queue';
export const DELIVERED_KEY = 'notifications:delivered';

export type PermissionState = NotificationPermission | 'unsupported';

/** Most recent answer from the native permission check (the native call is async). */
let nativePerm: PermissionState = 'default';

const fromNative = (d: string): PermissionState => (d === 'granted' ? 'granted' : d === 'denied' ? 'denied' : 'default');

const native = () => import('@capacitor/local-notifications').then((m) => m.LocalNotifications);

/** Immediate answer; in the native apps call checkPermission() for a fresh one. */
export function notificationPermission(): PermissionState {
  if (isNative()) return nativePerm;
  return typeof Notification === 'undefined' ? 'unsupported' : Notification.permission;
}

export async function checkPermission(): Promise<PermissionState> {
  if (!isNative()) return notificationPermission();
  try {
    nativePerm = fromNative((await (await native()).checkPermissions()).display);
  } catch {
    /* keep the last answer */
  }
  return nativePerm;
}

export async function requestPermission(): Promise<PermissionState> {
  if (isNative()) {
    try {
      nativePerm = fromNative((await (await native()).requestPermissions()).display);
    } catch {
      /* keep the last answer */
    }
    return nativePerm;
  }
  if (typeof Notification === 'undefined') return 'unsupported';
  return Notification.requestPermission();
}

/** Android groups alerts by channel; users can tune "Tide alerts" in system settings. */
const CHANNEL = 'tide-alerts';
let channelReady: Promise<unknown> | undefined;
async function nativeChannel() {
  const ln = await native();
  channelReady ??= ln
    .createChannel({ id: CHANNEL, name: 'Tide alerts', description: 'Reminders before low tides', importance: 4, visibility: 1, lights: true, lightColor: '#8ED9CF', vibration: true })
    .catch(() => undefined);
  await channelReady;
  return ln;
}

/** iOS keeps at most 64 pending local notifications per app; stay under it. */
export const NATIVE_LIMIT = 60;

const nativeNotification = (n: ScheduledNotification, at: number) => ({
  id: notificationId(n.id),
  title: n.title,
  body: n.body,
  largeBody: n.body,
  schedule: { at: new Date(at), allowWhileIdle: true },
  channelId: CHANNEL,
  smallIcon: 'ic_stat_tide',
  iconColor: '#D4B26A',
  extra: { locationId: n.locationId, reminderId: n.reminderId },
});

let lastNativeSignature = '';

/**
 * Hand the next alerts to the operating system, which delivers them even when
 * the app is closed. The app owns every pending notification, so the set is
 * replaced as a whole whenever the queue changes.
 */
async function syncNative(queue: ScheduledNotification[]) {
  const now = Date.now();
  const upcoming = queue.filter((n) => n.fireAt > now + 5_000).slice(0, NATIVE_LIMIT);
  const signature = upcoming.map((n) => `${n.id}@${n.fireAt}:${n.body}`).join('|');
  if (signature === lastNativeSignature) return;
  if ((await checkPermission()) !== 'granted') return;
  try {
    const ln = await nativeChannel();
    const pending = await ln.getPending();
    if (pending.notifications.length) await ln.cancel({ notifications: pending.notifications.map((p) => ({ id: p.id })) });
    if (upcoming.length) await ln.schedule({ notifications: upcoming.map((n) => nativeNotification(n, n.fireAt)) });
    lastNativeSignature = signature;
  } catch {
    /* try again on the next queue change */
  }
}

async function show(n: ScheduledNotification) {
  if (isNative()) {
    const ln = await nativeChannel();
    await ln.schedule({ notifications: [nativeNotification(n, Date.now() + 1_000)] });
    return;
  }
  const reg = 'serviceWorker' in navigator ? await navigator.serviceWorker.getRegistration() : undefined;
  const opts: NotificationOptions = { body: n.body, tag: n.id, icon: './icon-192.png', badge: './icon-192.png', data: { locationId: n.locationId } };
  if (reg) await reg.showNotification(n.title, opts);
  else new Notification(n.title, opts);
}

let timer: ReturnType<typeof setTimeout> | undefined;

/**
 * Persist the queue (so the service worker can deliver it on periodic sync) and
 * arm an in-page timer for the next due notification while the app is open.
 */
export async function syncQueue(queue: ScheduledNotification[]) {
  if (isNative()) return syncNative(queue);
  try {
    await set(QUEUE_KEY, queue);
  } catch {
    /* ignore */
  }
  armTimer(queue);
}

async function delivered(): Promise<Set<string>> {
  try {
    return new Set(((await get(DELIVERED_KEY)) as string[] | undefined) ?? []);
  } catch {
    return new Set();
  }
}

async function markDelivered(ids: string[]) {
  const d = await delivered();
  ids.forEach((id) => d.add(id));
  try {
    await set(DELIVERED_KEY, [...d].slice(-500));
  } catch {
    /* ignore */
  }
}

export async function deliverDue(queue: ScheduledNotification[], now = Date.now()) {
  if (notificationPermission() !== 'granted') return;
  const done = await delivered();
  // Deliver anything due in the last 30 minutes that hasn't been shown yet.
  const due = queue.filter((n) => n.fireAt <= now && n.fireAt > now - 30 * 60_000 && !done.has(n.id));
  for (const n of due) await show(n);
  if (due.length) await markDelivered(due.map((n) => n.id));
}

function armTimer(queue: ScheduledNotification[]) {
  if (timer) clearTimeout(timer);
  const now = Date.now();
  void deliverDue(queue, now);
  const next = queue.find((n) => n.fireAt > now);
  if (!next) return;
  // Browsers clamp long timers; re-arm at most every 6 hours.
  const wait = Math.min(next.fireAt - now, 6 * 3_600_000);
  timer = setTimeout(() => armTimer(queue), Math.max(1000, wait + 500));
}

/** True when alerts arrive with the app closed. Always so in the native apps. */
export async function registerBackgroundSync() {
  if (isNative()) return true;
  if (!('serviceWorker' in navigator)) return false;
  const reg = await navigator.serviceWorker.ready;
  const periodic = (reg as ServiceWorkerRegistration & { periodicSync?: { register(tag: string, o: { minInterval: number }): Promise<void> } }).periodicSync;
  if (!periodic) return false;
  try {
    await periodic.register('tide-reminders', { minInterval: 15 * 60_000 });
    return true;
  } catch {
    return false;
  }
}

export async function sendTest() {
  await show({ id: `test:${Date.now()}`, reminderId: 'test', fireAt: Date.now(), eventAt: Date.now(), locationId: '', title: 'Luxury Marine', body: 'Notifications are working. Tide alerts will look like this.' });
}
