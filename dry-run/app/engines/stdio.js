// Console plumbing shared by the workers that run programs.
const LIMIT = 400_000;
export class OutputLimit extends Error { constructor() { super("output limit"); } }

export class Stdio {
  constructor({ stdin = "", channel = null }) {
    this.enc = new TextEncoder(); this.dec = [null, new TextDecoder(), new TextDecoder()];
    this.queue = this.enc.encode(stdin);
    if (channel) { this.ctrl = new Int32Array(channel, 0, 2); this.data = new Uint8Array(channel, 8); }
    this.buf = []; this.size = 0; this.total = 0; this.last = 0; this.eof = false;
  }
  text(fd, s) {
    if (!s) return;
    this.total += s.length;
    const tail = this.buf.at(-1);
    if (tail && tail[0] === fd) tail[1] += s; else this.buf.push([fd, s]);
    this.size += s.length;
    if (this.total > LIMIT) { this.flush(); this.limited = true; if (this.halt) this.halt(); throw new OutputLimit(); }
    const now = performance.now();
    if (this.size > 8000 || now - this.last > 60) this.flush(now);
  }
  bytes(fd, b) { this.text(fd, this.dec[fd].decode(b, { stream: true })); }
  flush(now = performance.now()) { this.last = now; if (this.buf.length) { postMessage({ type: "out", parts: this.buf }); this.buf = []; this.size = 0; } }
  get available() { return this.queue.length; }
  /** blocks until there is input; null at end of input */
  read(max) {
    if (!this.queue.length) {
      if (this.eof || !this.ctrl) return null;
      this.flush(); postMessage({ type: "input" });
      Atomics.wait(this.ctrl, 0, 0);
      const n = this.ctrl[1];
      this.queue = n < 0 ? new Uint8Array(0) : this.data.slice(0, n);
      Atomics.store(this.ctrl, 0, 0); postMessage({ type: "taken" });
      if (n < 0) { this.eof = true; return null; }
    }
    const r = this.queue.subarray(0, max); this.queue = this.queue.subarray(r.length); return r;
  }
  readByte() { const b = this.read(1); return b && b.length ? b[0] : -1; }
  /** one line without its newline, or null at end of input */
  readLine() {
    const out = [];
    for (let c; (c = this.readByte()) !== 10;) { if (c < 0) { if (!out.length) return null; break; } out.push(c); }
    return new TextDecoder().decode(new Uint8Array(out));
  }
}
