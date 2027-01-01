// The one place that runs code. Views call run(); everything else here is worker bookkeeping.
import { PACKS, packState, fetchPack } from "./pack.js";
import { runRust } from "./rust.js";

export const LANGS = {
  python: { name: "Python", short: "Py", ext: "py", main: "main.py", pack: "python" },
  c: { name: "C", short: "C", ext: "c", main: "main.c", pack: "clang" },
  cpp: { name: "C++", short: "C++", ext: "cpp", main: "main.cpp", pack: "clang" },
  java: { name: "Java", short: "Java", ext: "java", main: "Main.java", pack: "java" },
  rust: { name: "Rust", short: "Rs", ext: "rs", main: "main.rs", pack: null },
};
export const ORDER = ["python", "c", "cpp", "java", "rust"];
export const interactive = () => !!globalThis.crossOriginIsolated && !!globalThis.SharedArrayBuffer;

const url = n => new URL(n, import.meta.url);
const compilers = {}; let python = null, spare = null, job = null, seq = 0;

class Compiler {
  constructor(file) { this.w = new Worker(url(file), { type: "module" }); this.wait = new Map(); this.w.onmessage = ({ data }) => { this.wait.get(data.id)?.(data); this.wait.delete(data.id); }; this.w.onerror = e => { for (const r of this.wait.values()) r({ crash: e.message || "The compiler failed to start." }); this.wait.clear(); this.dead = true; }; }
  ask(msg) { const id = ++seq; return new Promise(r => { this.wait.set(id, r); this.w.postMessage({ id, ...msg }); }); }
  kill() { this.w.terminate(); this.dead = true; }
}
const compiler = k => (compilers[k] && !compilers[k].dead) ? compilers[k] : (compilers[k] = new Compiler(k + ".worker.js"));
const execWorker = () => { const w = spare ?? new Worker(url("exec.worker.js"), { type: "module" }); spare = null; setTimeout(() => { spare ??= new Worker(url("exec.worker.js"), { type: "module" }); }, 300); return w; };

/** phones give a web page little memory, so only one of the big engines stays loaded there */
const makeRoom = pack => { if (pack && globalThis.matchMedia?.("(pointer: coarse)").matches) release(pack); };
const TINY = { c: ["main.c", "int main(void) { return 0; }"], cpp: ["main.cpp", "#include <iostream>\nint main() { std::cout << 1; }"], java: ["Main.java", "class Main { public static void main(String[] a) { System.out.println(1); } }"] };
/** starts a language's engine ahead of time if its files are already saved; the first compile is by far the slowest */
export async function warm(lang) {
  const p = LANGS[lang]?.pack; if (!p || job || !(await packState(p)).ready || job) return;
  makeRoom(p); if (p === "python") return void pythonWorker();
  const c = compiler(p); if (c.started || c.warm) return; c.warm = true; c.ask({ files: { [TINY[lang][0]]: TINY[lang][1] } });
}
/** frees the big compilers' memory */
export function release(keep) { for (const k of Object.keys(compilers)) if (k !== keep) { compilers[k].kill(); delete compilers[k]; } if (keep !== "python" && python) { python.terminate(); python = null; } }
function pythonWorker() { if (!python) { const w = python = new Worker(url("python.worker.js"), { type: "module" }); w.addEventListener("message", e => { if (e.data.type === "loaded") w.up = true; }); w.postMessage({ id: 0 }); } return python; }

export const running = () => job;
export function stop(reason = "Stopped.") { job?.stop(reason); }
export function sendInput(text) { job?.input(text); }
export function endInput() { job?.input(null); }

const NEVER = new Promise(() => {});

/**
 * Compiles and runs a program. Resolves (never rejects) with
 *   { ok, stage: "setup" | "compile" | "run", code, out, err, build, diagnostics, crash, wrote, ms, compileMs }
 * hooks: onOut(fd, text), onStatus(text, fraction?), onInput(waiting)
 */
export async function run({ lang, files, entry, args = [], stdin = "", ask = false, limit = 0, checks = true, frames = true }, hooks = {}) {
  stop("Stopped to run something else.");
  const L = LANGS[lang], say = hooks.onStatus ?? (() => {}), res = { ok: false, stage: "setup", out: "", err: "", build: "", diagnostics: [], crash: null, wrote: {}, code: null };
  const abort = new AbortController(); let halt; const halted = new Promise(r => { halt = r; }), lines = [];
  const me = job = { lang, stop(why) { halt({ stopped: why }); abort.abort(); this.kill?.(why); }, input(t) { lines.push(t); this.feed?.(); } };
  const out = (fd, t) => { if (fd === 1) res.out += t; else res.err += t; hooks.onOut?.(fd, t); };
  const finish = extra => { Object.assign(res, extra); if (job === me) job = null; hooks.onInput?.(false); say(""); return res; };
  entry ??= Object.keys(files).find(f => f === L.main) ?? Object.keys(files).find(f => f.endsWith("." + L.ext)) ?? L.main;
  try {
    if (lang === "rust") {
      say("Sending to the Rust Playground…"); const t = performance.now();
      const r = await Promise.race([runRust(files[entry], { signal: abort.signal }), halted]);
      if (r.stopped) return finish({ crash: r.stopped, stopped: true });
      if (r.offline) return finish({ crash: "Rust needs a connection: it runs on the online Rust Playground. Everything else works offline.", offline: true });
      if (r.busy) return finish({ crash: r.busy });
      if (r.build) res.build = r.build; res.diagnostics = r.diagnostics; res.compileMs = performance.now() - t;
      if (!r.compiled) return finish({ stage: "compile", code: r.code });
      if (r.out) out(1, r.out); if (r.err) out(2, r.err);
      return finish({ stage: "run", ok: r.code === 0, code: r.code, crash: r.code && !r.err && r.detail ? r.detail : null });
    }
    const st = await packState(L.pack);
    if (!st.ready && globalThis.caches) {
      const mb = n => (n / 1e6).toFixed(n < 1e7 ? 1 : 0);
      say(`Downloading ${PACKS[L.pack].name} (${mb(PACKS[L.pack].size)} MB, one time)`, 0);
      try { const g = fetchPack(L.pack, (d, t) => say(`Downloading ${PACKS[L.pack].name}: ${mb(d)} of ${mb(t)} MB`, d / t), abort.signal); g.catch(() => {}); const r = await Promise.race([g, halted]); if (r?.stopped) return finish({ crash: r.stopped, stopped: true }); }
      catch (e) { return finish({ crash: e.message === "offline" ? `${PACKS[L.pack].name} isn't on this device yet, and there's no connection to download it.` : e.message, offline: e.message === "offline" }); }
    }
    makeRoom(L.pack);
    const canAsk = ask && interactive(), channel = canAsk ? new SharedArrayBuffer(8 + 65536) : null;
    let worker, kind = "wasi", wasm;
    if (lang === "python") { worker = pythonWorker(); say(worker.up ? "Running…" : "Starting Python…"); }
    else {
      const c = compiler(L.pack), started = c.started; say(started ? "Compiling…" : `Starting ${L.name}…`); const t = performance.now();
      if (!started) { const r = await Promise.race([c.ask({}), halted]); if (r.stopped) return finish({ crash: r.stopped, stopped: true }); if (r.crash) { c.kill(); return finish({ crash: `${L.name} couldn't start: ${r.crash}` }); } c.started = true; say("Compiling…"); }
      const r = await Promise.race([c.ask({ files, checks }), halted]);
      if (r.stopped) { c.kill(); return finish({ crash: r.stopped, stopped: true }); }
      if (r.crash) { c.kill(); return finish({ stage: "compile", crash: "The compiler crashed: " + r.crash }); }
      res.compileMs = performance.now() - t;
      if (lang === "java") { res.diagnostics = r.diags; res.build = javaLog(r.diags, files); } else { res.build = clangLog(r.log); res.diagnostics = clangDiagnostics(r.log); }
      if (!r.ok) return finish({ stage: "compile", code: 1, note: lang === "java" ? javaNote(res.build) : clangNote(res.build) });
      wasm = r.wasm; kind = lang === "java" ? "java" : "wasi"; worker = execWorker();
    }
    if (lang !== "python") say("Running…"); res.stage = "run";
    const id = ++seq, irq = interactive() ? new SharedArrayBuffer(1) : null; let settle; const exited = new Promise(r => { settle = r; });
    // stdin: a shared buffer the program sleeps on until a line arrives
    let hungry = false, since = 0, waited = 0; const ctrl = channel && new Int32Array(channel, 0, 2), room = channel && new Uint8Array(channel, 8);
    me.feed = () => {
      if (!hungry || !lines.length) return; hungry = false; waited += performance.now() - since; hooks.onInput?.(false);
      const l = lines.shift();
      if (l === null) ctrl[1] = -1;
      else { const b = new TextEncoder().encode(l), n = Math.min(b.length, room.length); room.set(b.subarray(0, n)); ctrl[1] = n; if (n < b.length) lines.unshift(new TextDecoder().decode(b.subarray(n))); }
      Atomics.store(ctrl, 0, 1); Atomics.notify(ctrl, 0);
    };
    let timer; const arm = () => { say("Running…"); if (limit) timer = setTimeout(() => { halt({ stopped: `Stopped after ${limit / 1000} seconds. Is there a loop that never ends?`, timedOut: true }); me.kill(); }, limit); };
    worker.onmessage = ({ data }) => {
      if (data.type === "start") arm(); // the program itself begins now, so a slow engine start doesn't eat into its time
      else if (data.type === "out") for (const [fd, t] of data.parts) out(fd, t);
      else if (data.type === "input") { hungry = true; since = performance.now(); if (!lines.length) hooks.onInput?.(true); me.feed(); }
      else if (data.type === "exit") settle(data);
    };
    worker.onerror = e => settle({ code: null, crash: "The program's worker failed: " + (e.message || "out of memory?"), dead: true });
    const end = () => { if (lang === "python") { python?.terminate(); python = null; } else worker.terminate(); };
    me.kill = () => { if (lang === "python" && irq) { new Uint8Array(irq)[0] = 2; if (hungry) { hungry = false; ctrl[1] = -1; Atomics.store(ctrl, 0, 1); Atomics.notify(ctrl, 0); } setTimeout(() => { if (!me.exited) end(); }, 700); } else end(); };
    exited.then(() => { me.exited = true; });
    worker.postMessage({ id, kind, wasm, files: lang === "java" ? undefined : files, entry, args, stdin, channel, frames, interrupt: irq, name: entry.replace(/\.\w+$/, "") }, wasm ? [wasm.buffer] : []);
    const r = await Promise.race([exited, halted]); clearTimeout(timer);
    if (lang !== "python") worker.terminate(); else if (r.dead) end();
    if (r.stopped) return finish({ crash: r.stopped, stopped: true, timedOut: r.timedOut });
    if (r.diagnostics?.length) res.diagnostics = r.diagnostics;
    return finish({ code: r.code, crash: r.crash, note: r.note, wrote: r.wrote ?? {}, ms: Math.max(0, r.ms - waited), ok: r.code === 0 && !r.crash });
  } catch (e) { return finish({ crash: "Something went wrong in the app: " + String(e?.message || e) }); }
}

const clangLog = s => s.replace(/^\d+ (?:warnings?|errors?)(?: and \d+ (?:warnings?|errors?))? generated\.\n/gm, "").replace(/^wasm-ld: error: (?:[\w./-]+\.o: )?undefined symbol: (.*)$/gm, "Linker error: '$1' is declared but never defined.").replace(/^wasm-ld: /gm, "Linker ");
/** a plain word about headers and functions that only exist elsewhere */
function clangNote(log) {
  const f = /fatal error: '([^']+)' file not found/.exec(log)?.[1];
  if (f) return /^(conio|windows|graphics|dos|direct|process|io|tchar|winsock2?)\.h$/i.test(f) ? `${f} belongs to Windows compilers. Standard C and C++ don’t have it, so this program needs another way.` : /^(sys\/|netinet\/|arpa\/|netdb|termios|n?curses|semaphore|pwd|grp|spawn)/.test(f) ? `${f} needs an operating system. Programs in this app can’t use the network, start other programs or control a terminal.` : `There’s no ${f} in this project, and this app only has the standard library.`;
  if (/(?:undeclared (?:function|identifier)|implicit declaration of function) '(fork|vfork|exec[lv]p?e?|pipe|dup2?|wait|waitpid|kill|popen)'/.test(log)) return "Programs in this app can’t start other programs or processes.";
  if (/undeclared (?:function|identifier) '(getch|getche|kbhit|clrscr|gotoxy|textcolor|Sleep)'/.test(log)) return "That function belongs to Windows compilers. Standard C and C++ don’t have it.";
}
function javaNote(log) {
  const p = /package ((?:java|javax|javafx|jdk|org\.junit|com\.google|lombok)[\w.]*) does not exist/.exec(log)?.[1];
  if (p) return /^javax?\./.test(p) ? `This app’s Java library is smaller than a full JDK: it has no windows (Swing), networking or databases, and ${p} isn’t in it.` : `${p} isn’t part of Java itself, and this app only has the standard library.`;
}
function clangDiagnostics(log) {
  return [...log.matchAll(/^([^\s:][^:\n]*):(\d+):(\d+): (fatal error|error|warning): (.*)$/gm)].map(m => ({ file: m[1], line: +m[2], col: +m[3], severity: m[4] === "warning" ? "warning" : "error", message: m[5] }));
}
function javaLog(diags, files) {
  const n = diags.filter(d => d.severity === "error").length;
  return diags.map(d => {
    if (!d.file) return `error: ${d.message}\n`;
    const src = files[d.file]?.split("\n")[d.line - 1], [first, ...rest] = d.message.split("\n");
    return `${d.file}:${d.line}: ${d.severity}: ${first}\n` + (src !== undefined ? src + "\n" + (d.col > 0 ? " ".repeat(Math.min(d.col - 1, src.length)) + "^\n" : "") : "") + rest.map(x => x + "\n").join("");
  }).join("") + (n ? `${n} error${n > 1 ? "s" : ""}\n` : "");
}
