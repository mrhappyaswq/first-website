// Downloads each language's compiler once and keeps it for offline use. The service worker serves these copies.
import { LANGS, PACKS } from './langs.js';

const BASE = new URL('../runtimes/', import.meta.url);
const listeners = new Set();
let info = {};                       // from packs.json
const status = {};                   // pack -> { state: none | busy | ready | update | failed, done, message }
export const onDownloads = fn => { listeners.add(fn); return () => listeners.delete(fn); };
const tell = () => { for (const fn of listeners) fn(); };

const prefix = pack => `learn-pack-${pack}@`;
const cacheName = pack => prefix(pack) + info[pack].version;
const doneMark = pack => new URL(`${pack}.complete`, BASE).href;

export async function initDownloads() {
  try { info = await (await fetch(new URL('packs.json', BASE))).json(); } catch { info = {}; }
  const names = self.caches ? await caches.keys() : [];
  for (const pack of Object.keys(PACKS)) {
    status[pack] = { state: 'none', done: 0 };
    if (!info[pack]) continue;
    for (const name of names.filter(n => n.startsWith(prefix(pack)))) {
      const complete = await (await caches.open(name)).match(doneMark(pack));
      if (complete) status[pack] = { state: name === cacheName(pack) ? 'ready' : 'update', done: info[pack].size };
      if (name === cacheName(pack) && complete) break;
    }
  }
  tell();
}

export const packInfo = pack => info[pack] ? { ...info[pack], ...status[pack] } : null;
export const usable = pack => ['ready', 'update'].includes(status[pack]?.state);
export const packExists = pack => !!info[pack];
export const langReady = lang => LANGS[lang].packs.every(usable);
export const langBusy = lang => LANGS[lang].packs.some(p => status[p]?.state === 'busy');
export const missingPacks = lang => LANGS[lang].packs.filter(p => !usable(p));
export const downloadSize = packs => packs.reduce((n, p) => n + (info[p]?.size ?? 0), 0);
export const megabytes = n => (n / 1e6 < 10 ? (n / 1e6).toFixed(1) : Math.round(n / 1e6)) + ' MB';

const hex = buf => [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, '0')).join('');

export async function download(pack) {
  if (status[pack].state === 'busy') return status[pack].promise;
  const old = status[pack];
  const job = status[pack] = { state: 'busy', done: 0 };
  job.promise = (async () => {
    try {
      for (const need of PACKS[pack].needs ?? []) if (!usable(need)) await download(need);
      const cache = await caches.open(cacheName(pack));
      for (const file of info[pack].files) {
        const url = new URL(file.path, BASE).href;
        if (await cache.match(url)) { job.done += file.size; tell(); continue; }   // left over from an interrupted download
        const before = job.done;
        const res = await fetch(url, { cache: 'no-store' });
        if (!res.ok) throw new Error(`The server answered ${res.status} for ${file.path}.`);
        const chunks = [], reader = res.body.getReader();
        for (;;) {
          const { done, value } = await reader.read();
          if (done) break;
          chunks.push(value); job.done += value.length; tell();
        }
        const blob = new Blob(chunks);
        const sum = crypto.subtle ? hex(await crypto.subtle.digest('SHA-256', await blob.arrayBuffer())) : file.sha256;
        if (sum !== file.sha256) throw new Error(`${file.path} arrived damaged. Try the download again.`);
        await cache.put(url, new Response(blob, { headers: { 'content-type': mime(file.path), 'content-length': String(blob.size) } }));
        job.done = before + file.size;
        tell();
      }
      await cache.put(doneMark(pack), new Response('ok'));
      for (const name of await caches.keys()) if (name.startsWith(prefix(pack)) && name !== cacheName(pack)) await caches.delete(name);
      status[pack] = { state: 'ready', done: info[pack].size };
    } catch (e) {
      const offline = !navigator.onLine || e instanceof TypeError;
      const full = e?.name === 'QuotaExceededError';
      status[pack] = {
        state: old.state === 'update' ? 'update' : 'failed', done: 0,
        message: full ? 'There is not enough free storage on this phone.' : offline ? 'The download needs internet. Connect and try again.' : e.message,
      };
      tell();
      throw new Error(status[pack].message);
    }
    tell();
  })();
  tell();
  return job.promise;
}

const mime = p => (/\.mjs$|\.js$/.test(p) ? 'text/javascript' : /\.wasm$/.test(p) ? 'application/wasm' : /\.gz$/.test(p) ? 'application/gzip' : 'application/octet-stream');

export async function removePack(pack) {
  for (const name of await caches.keys()) if (name.startsWith(prefix(pack))) await caches.delete(name);
  status[pack] = { state: 'none', done: 0 };
  tell();
}
