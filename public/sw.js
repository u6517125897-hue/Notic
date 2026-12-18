// Luxury Marine service worker: offline shell + background delivery of tide reminders.
const SHELL = 'lm-shell-v2';

self.addEventListener('install', (e) => {
  e.waitUntil(
    (async () => {
      const cache = await caches.open(SHELL);
      await cache.addAll(['./', './index.html', './manifest.webmanifest', './icon.svg', './apple-touch-icon.png', './icon-192.png', './data/noaa-stations.json']).catch(() => undefined);
      // Also cache the hashed scripts, styles and fonts the page needs, so it opens offline on the next launch.
      try {
        const html = await (await fetch('./index.html', { cache: 'no-cache' })).text();
        const assets = [...html.matchAll(/(?:src|href)="(\.?\/?assets\/[^"]+)"/g)].map((m) => m[1]);
        await cache.addAll(assets);
      } catch {
        /* offline during install: assets are cached as they load instead */
      }
    })(),
  );
  self.skipWaiting();
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== SHELL).map((k) => caches.delete(k)))).then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== self.location.origin) return; // forecasts are never served stale by the SW
  if (e.request.mode === 'navigate') {
    e.respondWith(fetch(e.request).catch(() => caches.match('./index.html')));
    return;
  }
  e.respondWith(
    caches.match(e.request).then(
      (hit) =>
        hit ||
        fetch(e.request).then((res) => {
          if (res.ok) {
            const copy = res.clone();
            caches.open(SHELL).then((c) => c.put(e.request, copy));
          }
          return res;
        }),
    ),
  );
});

// idb-keyval default store: database "keyval-store", object store "keyval".
function idbGet(key) {
  return new Promise((resolve) => {
    const open = indexedDB.open('keyval-store');
    open.onupgradeneeded = () => open.result.createObjectStore('keyval');
    open.onerror = () => resolve(undefined);
    open.onsuccess = () => {
      try {
        const req = open.result.transaction('keyval', 'readonly').objectStore('keyval').get(key);
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => resolve(undefined);
      } catch {
        resolve(undefined);
      }
    };
  });
}
function idbSet(key, value) {
  return new Promise((resolve) => {
    const open = indexedDB.open('keyval-store');
    open.onerror = () => resolve();
    open.onsuccess = () => {
      try {
        const tx = open.result.transaction('keyval', 'readwrite');
        tx.objectStore('keyval').put(value, key);
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
      } catch {
        resolve();
      }
    };
  });
}

async function deliverDue() {
  const queue = (await idbGet('notifications:queue')) || [];
  const delivered = new Set((await idbGet('notifications:delivered')) || []);
  const now = Date.now();
  const due = queue.filter((n) => n.fireAt <= now && n.fireAt > now - 30 * 60000 && !delivered.has(n.id));
  for (const n of due) {
    await self.registration.showNotification(n.title, { body: n.body, tag: n.id, icon: './icon-192.png', badge: './icon-192.png', data: { locationId: n.locationId } });
    delivered.add(n.id);
  }
  if (due.length) await idbSet('notifications:delivered', [...delivered].slice(-500));
}

self.addEventListener('periodicsync', (e) => {
  if (e.tag === 'tide-reminders') e.waitUntil(deliverDue());
});

self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  e.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((list) => {
      for (const c of list) if ('focus' in c) return c.focus();
      return self.clients.openWindow('./');
    }),
  );
});
