// Language packs: big compiler files, fetched once and then served from Cache Storage.
import { PACKS } from "./packs.js";
export { PACKS };
const CACHE = "dry-run-packs";
const root = new URL("../../", import.meta.url);
export const abs = p => new URL(p, root).href;
// a file is saved under its fingerprint, so after an update only the files that changed are fetched again
const V = Object.fromEntries(Object.values(PACKS).flatMap(p => p.files.map(f => [f.path, f.v]))), key = path => abs(path) + (V[path] ? "?v=" + V[path] : "");
const store = () => (globalThis.caches ? caches.open(CACHE) : null);

/** which of a pack's files are saved for offline use */
export async function packState(id) {
  const c = await store(), files = PACKS[id].files;
  let have = 0, bytes = 0;
  if (c) for (const f of files) if (await c.match(key(f.path))) { have++; bytes += f.size; }
  return { ready: have === files.length, partial: have > 0 && have < files.length, bytes, total: PACKS[id].size };
}

/** makes sure every file of a pack is saved; onProgress(doneBytes, totalBytes) */
export async function fetchPack(id, onProgress = () => {}, signal) {
  const c = await store(), pack = PACKS[id], missing = [];
  let done = 0;
  for (const f of pack.files) { if (c && await c.match(key(f.path))) done += f.size; else missing.push(f); }
  if (!missing.length) return;
  if (!c) return; // no Cache Storage (plain http): the engines will read straight from the network
  onProgress(done, pack.size);
  for (const f of missing) {
    let r;
    try { r = await fetch(key(f.path), { signal }); } catch (e) { if (e.name === "AbortError") throw e; throw new Error("offline"); }
    if (!r.ok) throw new Error(`Couldn't download ${f.path} (${r.status})`);
    const parts = [], reader = r.body.getReader();
    for (let x; !(x = await reader.read()).done;) { parts.push(x.value); done += x.value.length; onProgress(Math.min(done, pack.size), pack.size); }
    await c.put(key(f.path), new Response(new Blob(parts), { headers: { "Content-Type": r.headers.get("Content-Type") ?? "application/octet-stream" } }));
  }
}

export async function dropPack(id) {
  const c = await store(); if (c) for (const f of PACKS[id].files) await c.delete(key(f.path));
}

async function saved(path) {
  const c = await store(), r = (c && await c.match(key(path))) || await fetch(key(path));
  if (!r.ok) throw new Error(`Couldn't load ${path} (${r.status})`); return r;
}
/** a pack file exactly as it is stored */
export const raw = async path => new Uint8Array(await (await saved(path)).arrayBuffer());

/** opens a pack file, un-gzipping it when it is compressed */
export async function open(path, type = "application/octet-stream") {
  const reader = (await saved(path)).body.getReader(), first = await reader.read(), head = first.value ?? new Uint8Array(0);
  let body = new ReadableStream({
    start(k) { if (head.length) k.enqueue(head); if (first.done) k.close(); },
    async pull(k) { const x = await reader.read(); if (x.done) k.close(); else k.enqueue(x.value); },
  });
  if (head[0] === 0x1f && head[1] === 0x8b) body = body.pipeThrough(new DecompressionStream("gzip"));
  return new Response(body, { headers: { "Content-Type": type } });
}
export const bytes = async path => new Uint8Array(await (await open(path)).arrayBuffer());

export function untar(u) {
  const files = {}, td = new TextDecoder();
  const str = (o, n) => { let e = o; while (e < o + n && u[e]) e++; return td.decode(u.subarray(o, e)); };
  for (let o = 0; o + 512 <= u.length;) {
    const name = str(o, 100); if (!name) break;
    const prefix = str(o + 345, 155), size = parseInt(str(o + 124, 12), 8) || 0;
    const parts = ((prefix ? prefix + "/" : "") + name).split("/"), f = parts.pop();
    let d = files; for (const p of parts) d = d[p] ??= {};
    d[f] = u.subarray(o + 512, o + 512 + size);
    o += 512 + Math.ceil(size / 512) * 512;
  }
  return files;
}
