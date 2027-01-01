// A small WASI (preview 1) host: console, blocking stdin, clock, and an
// in-memory file system. Enough for C and C++ programs built by our clang.
import { trapper } from "./trap.js";

const E = { OK: 0, ACCES: 2, BADF: 8, EXIST: 20, INVAL: 28, ISDIR: 31, NOENT: 44, NOSYS: 52, NOTDIR: 54, NOTEMPTY: 55, SPIPE: 70 };
const DIR = 3, FILE = 4, CHAR = 2;


const norm = p => {
  const out = [];
  for (const s of p.split("/")) { if (!s || s === ".") continue; if (s === "..") out.pop(); else out.push(s); }
  return out.join("/");
};

export class Wasi {
  /** files: {path: Uint8Array}; write(fd, bytes); read(max) -> Uint8Array | null at end of input */
  constructor({ args = ["program"], env = {}, files = {}, write, read }) {
    this.args = args; this.env = env; this.write = write; this.read = read;
    this.nodes = new Map([["", { dir: true }]]);
    for (const [k, v] of Object.entries(files)) this.put(norm(k), v);
    this.fds = [{ tty: true }, { tty: true }, { tty: true }, { path: "", preopen: "/" }];
    this.pending = new Uint8Array(0);
    this.exitCode = null; this.trapper = trapper(code => { this.exitCode = code; });
  }
  put(path, data) {
    const parts = path.split("/");
    for (let i = 1; i < parts.length; i++) this.nodes.set(parts.slice(0, i).join("/"), { dir: true });
    this.nodes.set(path, { data, size: data.length });
  }
  /** files as they are now, as {path: Uint8Array} */
  snapshot() {
    const o = {};
    for (const [k, n] of this.nodes) if (!n.dir) o[k] = n.data.slice(0, n.size);
    return o;
  }
  get v() { return new DataView(this.memory.buffer); }
  get u() { return new Uint8Array(this.memory.buffer); }
  str(p, n) { return new TextDecoder().decode(this.u.slice(p, p + n)); }
  resolve(fd, p, n) {
    const f = this.fds[fd]; if (!f || f.path === undefined) return null;
    return norm(f.path + "/" + this.str(p, n));
  }
  iov(ptr, n) {
    const v = this.v, l = [];
    for (let i = 0; i < n; i++) l.push([v.getUint32(ptr + 8 * i, true), v.getUint32(ptr + 8 * i + 4, true)]);
    return l;
  }
  stat(buf, node, tty) {
    const v = this.v;
    for (let i = 0; i < 64; i += 8) v.setBigUint64(buf + i, 0n, true);
    v.setUint8(buf + 16, tty ? CHAR : node.dir ? DIR : FILE);
    v.setBigUint64(buf + 24, 1n, true);
    v.setBigUint64(buf + 32, BigInt(node?.size ?? 0), true);
  }
  strings(list, ptrs, buf) {
    const v = this.v, u = this.u, te = new TextEncoder();
    for (const s of list) { v.setUint32(ptrs, buf, true); ptrs += 4; const b = te.encode(s + "\0"); u.set(b, buf); buf += b.length; }
    return E.OK;
  }
  sizes(list, n, size) {
    const te = new TextEncoder();
    this.v.setUint32(n, list.length, true);
    this.v.setUint32(size, list.reduce((a, s) => a + te.encode(s).length + 1, 0), true);
    return E.OK;
  }
  readInto(iovs, at) {
    // at(max) -> bytes; returns the count written across the vectors
    let total = 0;
    for (const [p, len] of iovs) {
      if (!len) continue;
      const b = at(len, total); if (!b || !b.length) break;
      this.u.set(b, p); total += b.length;
      if (b.length < len) break;
    }
    return total;
  }
  imports() {
    const env = Object.entries(this.env).map(([k, v]) => `${k}=${v}`);
    const me = this;
    const pread = (f, iovs, pos) => {
      const n = me.nodes.get(f.path) ?? f.node;
      return me.readInto(iovs, (len, done) => n.data.subarray(pos + done, Math.min(n.size, pos + done + len)));
    };
    const pwrite = (f, iovs, pos) => {
      const n = f.node; let total = 0;
      for (const [p, len] of iovs) {
        const end = pos + total + len;
        if (end > n.data.length) { const d = new Uint8Array(Math.max(end, n.data.length * 2, 256)); d.set(n.data.subarray(0, n.size)); n.data = d; }
        n.data.set(me.u.subarray(p, p + len), pos + total); total += len;
        if (end > n.size) n.size = end;
      }
      return total;
    };
    const w = {
      args_get: (a, b) => me.strings(me.args, a, b),
      args_sizes_get: (a, b) => me.sizes(me.args, a, b),
      environ_get: (a, b) => me.strings(env, a, b),
      environ_sizes_get: (a, b) => me.sizes(env, a, b),
      clock_res_get: (id, p) => { me.v.setBigUint64(p, 1000n, true); return E.OK; },
      clock_time_get: (id, prec, p) => {
        const ms = id === 0 ? Date.now() : performance.now();
        me.v.setBigUint64(p, BigInt(Math.round(ms * 1e6)), true); return E.OK;
      },
      random_get: (p, n) => { for (let i = 0; i < n; i += 65536) crypto.getRandomValues(me.u.subarray(p + i, p + Math.min(n, i + 65536))); return E.OK; },
      proc_exit: me.trapper.exit,
      sched_yield: () => E.OK,
      poll_oneoff: (inp, out, n, nev) => {
        // only sleeping is supported: wait for the soonest clock subscription
        const v = me.v; let wait = Infinity;
        for (let i = 0; i < n; i++) {
          const s = inp + 48 * i;
          if (v.getUint8(s + 8) === 0) {
            const t = Number(v.getBigUint64(s + 24, true)) / 1e6, abs = v.getUint16(s + 40, true) & 1;
            wait = Math.min(wait, abs ? t - (v.getUint32(s + 16, true) === 0 ? Date.now() : performance.now()) : t);
          } else wait = 0;
          v.setBigUint64(out + 32 * i, v.getBigUint64(s, true), true);
          v.setUint16(out + 32 * i + 8, 0, true); v.setUint8(out + 32 * i + 10, v.getUint8(s + 8));
        }
        me.onSleep?.(Math.max(0, wait === Infinity ? 0 : wait));
        me.v.setUint32(nev, n, true); return E.OK;
      },
      fd_write: (fd, iov, n, out) => {
        const f = me.fds[fd]; if (!f) return E.BADF;
        const iovs = me.iov(iov, n); let total = 0;
        if (f.tty) {
          for (const [p, len] of iovs) { if (len) me.write(fd, me.u.slice(p, p + len)); total += len; }
        } else {
          if (!f.node || f.node.dir) return E.ISDIR;
          if (f.append) f.pos = f.node.size;
          total = pwrite(f, iovs, f.pos); f.pos += total;
        }
        me.v.setUint32(out, total, true); return E.OK;
      },
      fd_read: (fd, iov, n, out) => {
        const f = me.fds[fd]; if (!f) return E.BADF;
        if (f.tty && !me.pending.length) me.flush?.(0); // a prompt without a newline shows up before the program waits, as in a terminal
        const iovs = me.iov(iov, n); let total = 0;
        if (f.tty) {
          total = me.readInto(iovs, (len, done) => {
            if (!me.pending.length && !done) me.pending = me.read(len) ?? new Uint8Array(0);
            const b = me.pending.subarray(0, len); me.pending = me.pending.subarray(b.length); return b;
          });
        } else {
          if (!f.node || f.node.dir) return E.ISDIR;
          total = me.readInto(iovs, len => { const b = f.node.data.subarray(f.pos, Math.min(f.node.size, f.pos + len)); f.pos += b.length; return b; });
        }
        me.v.setUint32(out, total, true); return E.OK;
      },
      fd_pread: (fd, iov, n, off, out) => { const f = me.fds[fd]; if (!f?.node) return E.BADF; me.v.setUint32(out, pread(f, me.iov(iov, n), Number(off)), true); return E.OK; },
      fd_pwrite: (fd, iov, n, off, out) => { const f = me.fds[fd]; if (!f?.node) return E.BADF; me.v.setUint32(out, pwrite(f, me.iov(iov, n), Number(off)), true); return E.OK; },
      fd_close: fd => { if (!me.fds[fd]) return E.BADF; me.fds[fd] = undefined; return E.OK; },
      fd_seek: (fd, off, whence, out) => {
        const f = me.fds[fd]; if (!f) return E.BADF; if (f.tty) return E.SPIPE;
        const base = whence === 0 ? 0 : whence === 1 ? f.pos : f.node.size, pos = base + Number(off);
        if (pos < 0) return E.INVAL; f.pos = pos; me.v.setBigUint64(out, BigInt(pos), true); return E.OK;
      },
      fd_tell: (fd, out) => { const f = me.fds[fd]; if (!f) return E.BADF; if (f.tty) return E.SPIPE; me.v.setBigUint64(out, BigInt(f.pos), true); return E.OK; },
      fd_fdstat_get: (fd, p) => {
        const f = me.fds[fd]; if (!f) return E.BADF; const v = me.v;
        v.setUint8(p, f.tty ? CHAR : f.preopen || f.node?.dir ? DIR : FILE);
        v.setUint16(p + 2, f.append ? 1 : 0, true);
        // a terminal must not claim seek/tell rights: libc uses that to detect isatty
        const rights = f.tty ? 0x1fffffffn & ~0x24n : 0x1fffffffn;
        v.setBigUint64(p + 8, rights, true); v.setBigUint64(p + 16, 0x1fffffffn, true); return E.OK;
      },
      fd_fdstat_set_flags: () => E.OK, fd_fdstat_set_rights: () => E.OK, fd_advise: () => E.OK, fd_allocate: () => E.OK,
      fd_sync: () => E.OK, fd_datasync: () => E.OK, fd_filestat_set_times: () => E.OK, path_filestat_set_times: () => E.OK,
      fd_filestat_get: (fd, p) => { const f = me.fds[fd]; if (!f) return E.BADF; me.stat(p, f.tty ? null : f.node ?? { dir: true }, f.tty); return E.OK; },
      fd_filestat_set_size: (fd, size) => {
        const n = me.fds[fd]?.node; if (!n) return E.BADF; const s = Number(size), d = new Uint8Array(s);
        d.set(n.data.subarray(0, Math.min(s, n.size))); n.data = d; n.size = s; return E.OK;
      },
      fd_prestat_get: (fd, p) => { const f = me.fds[fd]; if (!f?.preopen) return E.BADF; me.v.setUint8(p, 0); me.v.setUint32(p + 4, f.preopen.length, true); return E.OK; },
      fd_prestat_dir_name: (fd, p, n) => { const f = me.fds[fd]; if (!f?.preopen) return E.BADF; me.u.set(new TextEncoder().encode(f.preopen).subarray(0, n), p); return E.OK; },
      fd_renumber: (a, b) => { me.fds[b] = me.fds[a]; me.fds[a] = undefined; return E.OK; },
      fd_readdir: (fd, buf, len, cookie, out) => {
        const f = me.fds[fd]; if (!f) return E.BADF;
        const pre = f.path ? f.path + "/" : "", names = [".", ".."];
        for (const k of me.nodes.keys()) if (k && k.startsWith(pre) && !k.slice(pre.length).includes("/") && k !== f.path) names.push(k.slice(pre.length));
        let used = 0; const te = new TextEncoder();
        for (let i = Number(cookie); i < names.length && used < len; i++) {
          const nb = te.encode(names[i]), ent = new Uint8Array(24 + nb.length), d = new DataView(ent.buffer);
          d.setBigUint64(0, BigInt(i + 1), true); d.setBigUint64(8, BigInt(i + 1), true); d.setUint32(16, nb.length, true);
          d.setUint8(20, i < 2 || me.nodes.get(pre + names[i])?.dir ? DIR : FILE); ent.set(nb, 24);
          const part = ent.subarray(0, len - used); me.u.set(part, buf + used); used += part.length;
        }
        me.v.setUint32(out, used, true); return E.OK;
      },
      path_open: (dfd, dflags, p, n, oflags, rights, inherit, fdflags, out) => {
        const path = me.resolve(dfd, p, n); if (path === null) return E.BADF;
        let node = me.nodes.get(path);
        const [creat, dir, excl, trunc] = [1, 2, 4, 8].map(b => oflags & b);
        if (node && creat && excl) return E.EXIST;
        if (!node) {
          if (!creat) return E.NOENT;
          const parent = path.split("/").slice(0, -1).join("/"); if (!me.nodes.get(parent)?.dir) return E.NOENT;
          node = { data: new Uint8Array(0), size: 0 }; me.nodes.set(path, node);
        }
        if (dir && !node.dir) return E.NOTDIR;
        if (trunc && !node.dir) { node.data = new Uint8Array(0); node.size = 0; }
        let fd = 4; while (me.fds[fd]) fd++;
        me.fds[fd] = { path, node, pos: 0, append: !!(fdflags & 1) };
        me.v.setUint32(out, fd, true); return E.OK;
      },
      path_filestat_get: (fd, flags, p, n, buf) => { const node = me.nodes.get(me.resolve(fd, p, n)); if (!node) return E.NOENT; me.stat(buf, node); return E.OK; },
      path_create_directory: (fd, p, n) => { const k = me.resolve(fd, p, n); if (me.nodes.has(k)) return E.EXIST; me.nodes.set(k, { dir: true }); return E.OK; },
      path_remove_directory: (fd, p, n) => {
        const k = me.resolve(fd, p, n), node = me.nodes.get(k); if (!node) return E.NOENT; if (!node.dir) return E.NOTDIR;
        for (const q of me.nodes.keys()) if (q.startsWith(k + "/")) return E.NOTEMPTY;
        me.nodes.delete(k); return E.OK;
      },
      path_unlink_file: (fd, p, n) => { const k = me.resolve(fd, p, n), node = me.nodes.get(k); if (!node) return E.NOENT; if (node.dir) return E.ISDIR; me.nodes.delete(k); return E.OK; },
      path_rename: (fd, p, n, fd2, p2, n2) => {
        const a = me.resolve(fd, p, n), b = me.resolve(fd2, p2, n2); if (!me.nodes.has(a)) return E.NOENT;
        for (const [k, node] of [...me.nodes]) if (k === a || k.startsWith(a + "/")) { me.nodes.delete(k); me.nodes.set(b + k.slice(a.length), node); }
        return E.OK;
      },
      path_link: () => E.NOSYS, path_symlink: () => E.NOSYS, path_readlink: () => E.INVAL, proc_raise: () => E.NOSYS,
      sock_accept: () => E.NOSYS, sock_recv: () => E.NOSYS, sock_send: () => E.NOSYS, sock_shutdown: () => E.NOSYS,
    };
    return { wasi_snapshot_preview1: w };
  }
  /** runs the program to completion and returns its exit code */
  start(module) {
    const inst = new WebAssembly.Instance(module, this.imports());
    this.memory = inst.exports.memory; this.flush = inst.exports.fflush;
    try { inst.exports._start(); return 0; }
    catch (e) { if (this.exitCode !== null) return this.exitCode; throw e; }
  }
}
