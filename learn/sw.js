// Keeps the app working offline. precache.js lists every app, lesson and question file with its checksum.
// The big language downloads are not in that list: js/downloads.js saves them when you ask for them.
importScripts('precache.js');                       // defines PRECACHE = { version, files: { path: checksum } }
const SHELL = 'learn-shell@' + PRECACHE.version;
const at = path => new URL(path, self.registration.scope).href;

self.addEventListener('install', e => e.waitUntil((async () => {
  const cache = await caches.open(SHELL);
  const older = (await caches.keys()).filter(n => n.startsWith('learn-shell@') && n !== SHELL);
  const known = {};
  for (const name of older) {
    const c = await caches.open(name), list = await c.match(at('precache.json'));
    if (list) known[name] = { cache: c, files: (await list.json()).files };
  }
  const queue = Object.entries(PRECACHE.files);
  // Copies files that did not change from the previous version, and downloads only the rest.
  const worker = async () => {
    for (let next; (next = queue.pop());) {
      const [path, sum] = next;
      let res = null;
      for (const old of Object.values(known)) if (old.files[path] === sum) res ??= await old.cache.match(at(path));
      if (!res) {
        res = await fetch(at(path), { cache: 'no-cache' });
        if (!res.ok) throw new Error(`${path}: ${res.status}`);
      }
      await cache.put(at(path), res);
    }
  };
  await Promise.all(Array.from({ length: 6 }, worker));
  await cache.put(at('precache.json'), new Response(JSON.stringify(PRECACHE)));
  if (!older.length) await self.skipWaiting();      // first install: start straight away
})()));

self.addEventListener('activate', e => e.waitUntil((async () => {
  for (const n of await caches.keys()) if (n.startsWith('learn-shell@') && n !== SHELL) await caches.delete(n);
  await self.clients.claim();
})()));

self.addEventListener('message', e => { if (e.data === 'activate') self.skipWaiting(); });

self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin || !url.href.startsWith(self.registration.scope)) return;
  e.respondWith((async () => {
    const shell = await caches.open(SHELL);
    const path = e.request.mode === 'navigate' ? at('index.html') : url.origin + url.pathname;
    const saved = await shell.match(path) ?? (url.pathname.includes('/runtimes/') ? await caches.match(path) : null);
    return saved ?? fetch(e.request);
  })());
});
