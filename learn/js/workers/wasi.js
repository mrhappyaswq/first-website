// The small part of WASI that C and C++ programs need: console, program input, clock, random numbers
// and files kept in memory for one run.
const E = { OK: 0, BADF: 8, EXIST: 20, INVAL: 28, ISDIR: 31, NOENT: 44, NOSYS: 52, NOTDIR: 54, NOTEMPTY: 55, SPIPE: 70 };
// C++ "catch (...)" also catches JavaScript errors, but never a real WebAssembly trap. So exit() records its code and traps.
const TRAP = new Uint8Array([0, 97, 115, 109, 1, 0, 0, 0, 1, 4, 1, 96, 0, 0, 3, 2, 1, 0, 7, 5, 1, 1, 116, 0, 0, 10, 5, 1, 3, 0, 0, 11]);
const dec = new TextDecoder(), enc = new TextEncoder();

export async function runWasi(program, input, out) {
  let memory, left = new Uint8Array(0), exited = null;
  const trap = (await WebAssembly.instantiate(TRAP)).instance.exports.t;
  const view = () => new DataView(memory.buffer);
  const bytes = (ptr, len) => new Uint8Array(memory.buffer, ptr, len);
  const files = new Map();                          // path -> { data, size }
  const open = new Map([[0, { tty: true }], [1, { tty: 'stdout' }], [2, { tty: 'stderr' }], [3, { dir: '' }]]);
  let nextFd = 4;
  const text = (ptr, len) => dec.decode(bytes(ptr, len));
  const clean = path => path.split('/').filter(p => p && p !== '.').join('/');

  // Terminal input arrives a line at a time.
  const readInput = max => {
    if (!left.length) { const line = input.next(); if (line == null) return new Uint8Array(0); left = enc.encode(line); }
    const part = left.subarray(0, max); left = left.subarray(part.length);
    return part;
  };
  const vectors = (ptr, n) => Array.from({ length: n }, (_, i) => [view().getUint32(ptr + 8 * i, true), view().getUint32(ptr + 8 * i + 4, true)]);
  const stat = (ptr, file, isDir) => {
    bytes(ptr, 64).fill(0);
    view().setUint8(ptr + 16, isDir ? 3 : 4); view().setBigUint64(ptr + 24, 1n, true); view().setBigUint64(ptr + 32, BigInt(file?.size ?? 0), true);
    return E.OK;
  };
  const wasi = {
    args_sizes_get: (n, size) => { view().setUint32(n, 1, true); view().setUint32(size, 8, true); return E.OK; },
    args_get: (argv, buf) => { view().setUint32(argv, buf, true); bytes(buf, 8).set(enc.encode('program\0')); return E.OK; },
    environ_sizes_get: (n, size) => { view().setUint32(n, 0, true); view().setUint32(size, 0, true); return E.OK; },
    environ_get: () => E.OK,
    clock_res_get: (id, ptr) => { view().setBigUint64(ptr, 1000n, true); return E.OK; },
    clock_time_get: (id, precision, ptr) => {
      const ms = id === 0 ? performance.timeOrigin + performance.now() : performance.now();
      view().setBigUint64(ptr, BigInt(Math.round(ms * 1e6)), true); return E.OK;
    },
    random_get: (ptr, len) => { for (let i = 0; i < len; i += 65536) crypto.getRandomValues(bytes(ptr + i, Math.min(65536, len - i))); return E.OK; },
    sched_yield: () => E.OK,
    proc_exit: code => { exited = code; trap(); },
    poll_oneoff: (subs, events, n, count) => {       // sleeping: wait until the clock says so
      const relative = !(view().getUint16(subs + 40, true) & 1), t = Number(view().getBigUint64(subs + 24, true)) / 1e6;
      const until = relative ? performance.now() + t : view().getUint32(subs + 16, true) === 0 ? t - performance.timeOrigin : t;
      out.flush();
      while (performance.now() < until) { /* busy wait: this worker has nothing else to do */ }
      bytes(events, 32).fill(0); bytes(events, 8).set(bytes(subs, 8)); view().setUint32(count, 1, true);
      return E.OK;
    },
    fd_write: (fd, iov, n, done) => {
      const f = open.get(fd); if (!f || f.dir != null) return E.BADF;
      let total = 0;
      for (const [ptr, len] of vectors(iov, n)) {
        const part = bytes(ptr, len);
        if (f.tty) out.bytes(f.tty === true ? 'stdout' : f.tty, part.slice());
        else {
          if (f.append) f.at = f.file.size;
          const need = f.at + len;
          if (need > f.file.data.length) { const bigger = new Uint8Array(Math.max(need, f.file.data.length * 2, 256)); bigger.set(f.file.data); f.file.data = bigger; }
          f.file.data.set(part, f.at); f.at = need; f.file.size = Math.max(f.file.size, need);
        }
        total += len;
      }
      view().setUint32(done, total, true); return E.OK;
    },
    fd_read: (fd, iov, n, done) => {
      const f = open.get(fd); if (!f || f.dir != null) return E.BADF;
      let total = 0;
      if (f.tty) out.flush();
      for (const [ptr, len] of vectors(iov, n)) {
        if (!len) continue;
        const part = f.tty ? readInput(len) : f.file.data.subarray(f.at, Math.min(f.file.size, f.at + len));
        bytes(ptr, part.length).set(part); total += part.length;
        if (!f.tty) f.at += part.length;
        if (part.length < len) break;
      }
      view().setUint32(done, total, true); return E.OK;
    },
    fd_close: fd => (open.delete(fd) ? E.OK : E.BADF),
    fd_seek: (fd, offset, whence, ptr) => {
      const f = open.get(fd); if (!f) return E.BADF; if (f.tty || f.dir != null) return E.SPIPE;
      const at = Number(offset) + [0, f.at, f.file.size][whence]; if (at < 0) return E.INVAL;
      f.at = at; view().setBigUint64(ptr, BigInt(at), true); return E.OK;
    },
    fd_tell: (fd, ptr) => { const f = open.get(fd); if (!f?.file) return E.BADF; view().setBigUint64(ptr, BigInt(f.at), true); return E.OK; },
    fd_fdstat_get: (fd, ptr) => {
      const f = open.get(fd); if (!f) return E.BADF;
      bytes(ptr, 24).fill(0); view().setUint8(ptr, f.tty ? 2 : f.dir != null ? 3 : 4);
      view().setUint16(ptr + 2, f.append ? 1 : 0, true);
      // A terminal must not claim that it can seek, or the C library treats it as a file.
      const rights = f.tty ? 0x1fffffffn & ~0x24n : 0x1fffffffn; view().setBigUint64(ptr + 8, rights, true); view().setBigUint64(ptr + 16, rights, true);
      return E.OK;
    },
    fd_fdstat_set_flags: () => E.OK,
    fd_filestat_get: (fd, ptr) => { const f = open.get(fd); if (!f) return E.BADF; stat(ptr, f.file, f.dir != null); if (f.tty) view().setUint8(ptr + 16, 2); return E.OK; },
    fd_filestat_set_size: (fd, size) => { const f = open.get(fd); if (!f?.file) return E.BADF; f.file.size = Number(size); return E.OK; },
    fd_prestat_get: (fd, ptr) => { if (fd !== 3) return E.BADF; view().setUint32(ptr, 0, true); view().setUint32(ptr + 4, 1, true); return E.OK; },
    fd_prestat_dir_name: (fd, ptr) => { if (fd !== 3) return E.BADF; bytes(ptr, 1)[0] = 46; return E.OK; },
    path_open: (dir, look, ptr, len, oflags, rights, inherit, fdflags, result) => {
      const path = clean(text(ptr, len));
      if (!path) { open.set(nextFd, { dir: '' }); view().setUint32(result, nextFd++, true); return E.OK; }
      let file = files.get(path);
      if (!file) { if (!(oflags & 1)) return E.NOENT; files.set(path, file = { data: new Uint8Array(0), size: 0 }); } else if (oflags & 4) return E.EXIST;
      if (oflags & 8) { file.data = new Uint8Array(0); file.size = 0; }
      open.set(nextFd, { file, at: 0, append: !!(fdflags & 1) }); view().setUint32(result, nextFd++, true); return E.OK;
    },
    path_filestat_get: (dir, flags, ptr, len, result) => { const p = clean(text(ptr, len)), f = files.get(p); return p && !f ? E.NOENT : stat(result, f, !p); },
    path_unlink_file: (dir, ptr, len) => (files.delete(clean(text(ptr, len))) ? E.OK : E.NOENT),
    path_rename: (d1, p1, l1, d2, p2, l2) => { const a = clean(text(p1, l1)), f = files.get(a); if (!f) return E.NOENT; files.delete(a); files.set(clean(text(p2, l2)), f); return E.OK; },
  };
  const module = program instanceof WebAssembly.Module ? program : await WebAssembly.compile(program);
  const imports = { wasi_snapshot_preview1: wasi, breakpoint: { note: (ptr, len) => { out.write('warning', text(ptr, len)); } } };
  for (const { module: m, name } of WebAssembly.Module.imports(module)) if (!(imports[m] ??= {})[name]) imports[m][name] = () => E.NOSYS;
  const instance = await WebAssembly.instantiate(module, imports);
  memory = instance.exports.memory;
  const start = performance.now();
  let status = 0;
  try { instance.exports._start(); } catch (e) {
    if (exited != null) status = exited;
    else {
      out.flush();
      const m = String(e?.message ?? e);
      const why = e instanceof RangeError || /call stack/i.test(m) ? 'Stack overflow: a function kept calling itself and never stopped.'
        : /unreachable/i.test(m) ? 'The program aborted.'
        : /out of bounds/i.test(m) ? 'Crash: the program read or wrote memory it does not own (on a computer: segmentation fault).'
        : /divide by zero|division by zero/i.test(m) ? 'Crash: integer division by zero.'
        : /unrepresentable|integer overflow/i.test(m) ? 'Crash: integer overflow in a division.'
        : /indirect call|signature|table index/i.test(m) ? 'Crash: called through a bad function pointer.' : `Crash: ${m}`;
      return { status: 1, ms: performance.now() - start, crash: why };
    }
  }
  return { status, ms: performance.now() - start };
}
