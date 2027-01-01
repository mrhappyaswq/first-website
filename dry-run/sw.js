// Offline support. FILES and VERSION are filled in by stamp.py; run it after any change.
const VERSION = "b75cf842bc";
const FILES = ["app/code.js", "app/content.js", "app/engines/arrays.js", "app/engines/clang.worker.js", "app/engines/exec.worker.js", "app/engines/java.worker.js", "app/engines/pack.js", "app/engines/packs.js", "app/engines/python.worker.js", "app/engines/runner.js", "app/engines/rust.js", "app/engines/stdio.js", "app/engines/trace.js", "app/engines/trap.js", "app/engines/wasi.js", "app/harness.js", "app/main.js", "app/store.js", "app/style.css", "app/terminal.js", "app/theme.js", "app/ui.js", "app/views/home.js", "app/views/ide.js", "app/views/learn.js", "app/views/practice.js", "app/views/settings.js", "app/wrap.js", "app/zip.js", "content/c/lessons.txt", "content/c/questions.txt", "content/challenges.txt", "content/cpp/lessons.txt", "content/cpp/questions.txt", "content/general/lessons.txt", "content/general/questions.txt", "content/java/lessons.txt", "content/java/questions.txt", "content/python/lessons.txt", "content/python/questions.txt", "content/rust/lessons.txt", "content/rust/questions.txt", "fonts/ah-mono-normal.woff2", "fonts/ah-next-italic.woff2", "fonts/ah-next-normal.woff2", "icons/icon-180.png", "icons/icon-192.png", "icons/icon-512.png", "icons/icon.svg", "index.html", "licenses.html", "manifest.webmanifest", "vendor/editor/codemirror.js"];
const SHELL = `dry-run-shell-${VERSION}`, PACKS = "dry-run-packs";
const at = p => new URL(p, self.registration.scope).href;

self.addEventListener("install", e => e.waitUntil((async () => {
  const c = await caches.open(SHELL);
  await Promise.all(FILES.map(async f => { const r = await fetch(at(f), { cache: "no-cache" }); if (!r.ok) throw new Error(`${f}: ${r.status}`); await c.put(at(f), r); }));
  // languages that are saved on this device get their newer compiler files now, so they never stop working offline
  const p = await caches.open(PACKS), plain = u => new URL(u).pathname.replace(/-[\d.]+\//, "/"), saved = (await p.keys()).map(r => r.url);
  for (const u of await packFiles()) if (!saved.includes(u) && saved.some(s => plain(s) === plain(u))) { const r = await fetch(u); if (!r.ok) throw new Error(`${u}: ${r.status}`); await p.put(u, new Response(r.body, { headers: { "Content-Type": r.headers.get("Content-Type") ?? "application/octet-stream" } })); }
})()));
// a new version waits until the app asks for it at its next start, so that screens from two versions never mix
self.addEventListener("message", e => { if (e.data === "update") self.skipWaiting(); });

self.addEventListener("activate", e => e.waitUntil((async () => {
  for (const k of await caches.keys()) if (k.startsWith("dry-run-shell-") && k !== SHELL) await caches.delete(k);
  // drop compiler files from older versions of the app
  const c = await caches.open(PACKS), keep = await packFiles(); if (keep.size) for (const r of await c.keys()) if (!keep.has(r.url)) await c.delete(r);
  await self.clients.claim();
})()));
async function packFiles() { try { const t = await (await caches.match(at("app/engines/packs.js"), { cacheName: SHELL })).text(); return new Set([...t.matchAll(/"path": "([^"]+)",[^}]*?"v": "([^"]+)"/g)].map(m => at(m[1]) + "?v=" + m[2])); } catch { return new Set(); } }

// Cross-origin isolation, which lets a program wait for typed input. GitHub Pages can't send these headers itself.
function isolate(r) {
  if (!r || r.status === 0 || r.type === "opaque") return r;
  const h = new Headers(r.headers); h.set("Cross-Origin-Opener-Policy", "same-origin"); h.set("Cross-Origin-Embedder-Policy", "require-corp"); h.set("Cross-Origin-Resource-Policy", "same-origin");
  return new Response(r.body, { status: r.status, statusText: r.statusText, headers: h });
}
self.addEventListener("fetch", e => {
  const url = new URL(e.request.url);
  if (e.request.method !== "GET" || url.origin !== location.origin || !url.href.startsWith(self.registration.scope)) return;
  e.respondWith((async () => {
    const clean = url.origin + url.pathname, key = e.request.mode === "navigate" && (clean === self.registration.scope || clean.endsWith("/index.html")) ? at("index.html") : clean;
    const hit = await caches.match(key, { cacheName: SHELL }) ?? await caches.match(url.search ? url.href : clean, { cacheName: PACKS, ignoreSearch: !url.search }); // with a fingerprint, only that very version will do
    if (hit) return isolate(hit);
    return isolate(await fetch(e.request));
  })());
});
