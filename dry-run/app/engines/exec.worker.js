// Runs one compiled program (C, C++ or Java), then gets thrown away.
import { Wasi } from "./wasi.js";
import { Stdio } from "./stdio.js";
import { trapper } from "./trap.js";
import { tracer } from "./trace.js";
import { DIRS } from "./packs.js";

const sleeper = globalThis.SharedArrayBuffer ? new Int32Array(new SharedArrayBuffer(4)) : null;
const sleep = ms => { if (sleeper) Atomics.wait(sleeper, 0, 0, ms); else { const t = performance.now(); while (performance.now() - t < ms); } };

function crashText(e) {
  const m = String(e?.message ?? e);
  if (e instanceof RangeError || /call stack/i.test(m)) return "Crashed: stack overflow. Usually that's recursion that never reaches its base case.";
  if (/divide by zero/.test(m)) return "Crashed: integer division by zero.";
  if (/integer overflow/.test(m)) return "Crashed: integer overflow in a division.";
  if (/out of bounds memory|memory access out of bounds|out of bounds/i.test(m)) return "Crashed: the program touched memory it doesn't own (a segmentation fault). Look for a bad index, a bad pointer, or endless recursion.";
  if (/unreachable/i.test(m)) return "Aborted.";
  if (/signature mismatch|null function|indirect call/i.test(m)) return "Crashed: called a function pointer that's null or has the wrong type.";
  return "Crashed: " + m;
}

async function runWasi({ wasm, args, files, name }, io) {
  const te = new TextEncoder(), fs = {};
  for (const [k, v] of Object.entries(files ?? {})) fs[k] = typeof v === "string" ? te.encode(v) : v;
  const w = new Wasi({ args: [name ?? "program", ...(args ?? [])], files: fs, write: (fd, b) => io.bytes(fd, b), read: n => io.read(n) });
  w.onSleep = ms => { io.flush(); sleep(ms); };
  let code = null, crash = null;
  try { const m = await WebAssembly.compile(wasm); postMessage({ type: "start" }); code = w.start(m); } catch (e) { if (io.limited) throw e; crash = crashText(e); }
  if (code === 139) crash = "Segmentation fault: the program used a null pointer.";
  else if (code === 136) crash = "Crashed: division by zero.";
  else if (code === 134) crash = "Aborted.";
  const wrote = {};
  for (const [k, v] of Object.entries(w.snapshot())) if (!fs[k] || fs[k].length !== v.length || fs[k].some((x, i) => x !== v[i])) wrote[k] = v;
  return { code, crash, wrote };
}

async function runJava({ wasm, args, frames = true }, io) {
  const { load } = await import(new URL("../../" + DIRS.java + "runtime.js", import.meta.url).href);
  globalThis.__drReadByte = () => io.readByte(); globalThis.__drAvailable = () => io.available;
  let pending = 0, exit, err = "", threw = false, mainDone = false, openPool = false; const done = new Promise(r => { exit = r; });
  Error.stackTraceLimit = 100; const trace = tracer(wasm);
  const app = await load(wasm, {
    onExit: code => exit({ code, crash: null }),
    installImports(o) {
      // the console hands over UTF-16 code units one at a time
      o.teavmConsole.putcharStdout = c => io.text(1, String.fromCharCode(c));
      o.teavmConsole.putcharStderr = c => { if (c === 0xe000 || c === 0xe001) { mainDone = true; openPool = c === 0xe001; return; } const s = String.fromCharCode(c); io.text(2, s); if (s !== "\n") err += s; else { threw ||= err.startsWith('Exception in thread "main"'); err = ""; } };
      o.teavm.takeStackTrace = thrown => { const at = frames ? new Error().stack : ""; return { getStack: () => trace(at, thrown) }; };
      // count timers so we know when background threads have finished
      const { offer, kill } = o.teavmAsync, live = new Set();
      o.teavmAsync.offer = (e, t, n) => { pending++; const h = offer(e, x => { live.delete(h); pending--; try { t(x); } catch (y) { fail(y); } }, n); live.add(h); return h; };
      o.teavmAsync.kill = h => { if (live.delete(h)) pending--; kill(h); };
    },
  });
  const fail = e => {
    if (io.limited) return exit({ limit: true });
    if (e instanceof RangeError) {
      const f = frames ? trace(e.stack ?? "").map(f => `\tat ${f.className}.${f.method}(${f.file ?? "Unknown Source"}${f.line > 0 ? ":" + f.line : ""})\n`) : [];
      io.text(2, 'Exception in thread "main" java.lang.StackOverflowError\n' + f.slice(0, 5).join("") + (f.length > 5 ? "\t... and so on\n" : "")); return exit({ code: 1, crash: null });
    }
    if (e?.name === "TeaVMExitError") return;
    exit({ code: 1, crash: crashText(e) });
  };
  let finished = false;
  postMessage({ type: "start" });
  (async () => { try { await app.exports.main(args ?? []); } catch (e) { fail(e); } finished = true; })();
  const watch = async () => { // threads can outlive main; a program that's stuck with no timers is deadlocked
    let quiet = 0;
    for (;;) {
      await new Promise(r => setTimeout(r, quiet ? 30 : 0));
      quiet = pending ? 0 : quiet + 1;
      if (finished && mainDone && quiet) return exit({ code: threw ? 1 : 0, crash: null, note: openPool ? "An executor was never shut down. On a desktop JVM this program would keep running: call shutdown() when you're done with it." : null });
      if (quiet > 8) return exit({ code: 1, crash: "Stuck: every thread is waiting for another one (a deadlock)." });
    }
  };
  watch();
  const r = await done; if (r.limit) throw new Error("limit"); return r;
}

onmessage = async ({ data }) => {
  const io = new Stdio(data), t = performance.now(); let r;
  io.halt = trapper(() => {}).trap;
  try { r = await (data.kind === "java" ? runJava : runWasi)(data, io); }
  catch (e) { r = io.limited ? { code: null, crash: "Stopped: the program printed more than 400,000 characters. Check for a loop that never ends." } : { code: null, crash: crashText(e) }; }
  io.flush(); postMessage({ type: "exit", ...r, ms: performance.now() - t });
};
postMessage({ type: "ready" });
