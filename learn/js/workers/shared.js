// Helpers used by every language worker.
const RUNTIMES = new URL('../../runtimes/', import.meta.url);

// Opens a runtime file from the downloaded copy, or from the network if it was not downloaded. Unpacks .gz files.
export async function openFile(path, type = 'application/octet-stream') {
  const url = new URL(path, RUNTIMES).href;
  let res = self.caches && await caches.match(url).catch(() => null);
  if (!res) res = await fetch(url);
  if (!res.ok) throw new Error(`Could not load ${path} (status ${res.status})`);
  if (!path.endsWith('.gz')) return res;
  if (typeof DecompressionStream === 'undefined') throw new Error('This iOS version is too old. Update to iOS 16.4 or later.');
  return new Response(res.body.pipeThrough(new DecompressionStream('gzip')), { headers: { 'content-type': type } });
}
export const openBytes = async path => new Uint8Array(await (await openFile(path)).arrayBuffer());
export const openWasm = async path => {
  const res = await openFile(path, 'application/wasm');
  return WebAssembly.compileStreaming ? WebAssembly.compileStreaming(res) : WebAssembly.compile(await res.arrayBuffer());
};

// Collects program output and sends it to the page in batches, so a fast loop cannot freeze the screen.
const LIMIT = 200_000;
export class Output {
  constructor(send) { this.send = send; this.reset(); }
  reset() { this.buf = ''; this.stream = 'stdout'; this.last = 0; this.total = 0; this.full = false; this.decoders = {}; }
  write(stream, text) {
    if (!text || this.full) return;
    if (stream !== this.stream) { this.flush(); this.stream = stream; }
    this.total += text.length;
    this.buf += text;
    if (this.total > LIMIT) { this.flush(); this.full = true; this.send({ type: 'limit' }); return; }
    const now = performance.now();
    if (this.buf.length > 8192 || now - this.last > 40) { this.flush(); this.last = now; }
  }
  bytes(stream, data) {
    const d = this.decoders[stream] ??= new TextDecoder();
    this.write(stream, d.decode(data, { stream: true }));
  }
  flush() { if (this.buf) this.send({ type: 'out', stream: this.stream, text: this.buf }); this.buf = ''; }
}

// Hands out program input one line at a time, the way a terminal does.
export class Input {
  constructor(text, onLine) {
    this.lines = text ? text.replace(/\r\n?/g, '\n').replace(/\n$/, '').split('\n') : [];
    this.onLine = onLine; this.ranOut = false;
  }
  next() {
    if (!this.lines.length) { this.ranOut = true; return null; }
    const line = this.lines.shift() + '\n';
    this.onLine?.(line);
    return line;
  }
}
