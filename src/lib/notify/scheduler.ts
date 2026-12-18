import { get, set } from 'idb-keyval';
import type { ScheduledNotification } from './reminders';

export const QUEUE_KEY = 'notifications:queue';
export const DELIVERED_KEY = 'notifications:delivered';

export type PermissionState = NotificationPermission | 'unsupported';

export function notificationPermission(): PermissionState {
  return typeof Notification === 'undefined' ? 'unsupported' : Notification.permission;
}

export async function requestPermission(): Promise<PermissionState> {
  if (typeof Notification === 'undefined') return 'unsupported';
  return Notification.requestPermission();
}

async function show(n: ScheduledNotification) {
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

export async function registerBackgroundSync() {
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
