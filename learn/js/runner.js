// Runs programs. Each language has an "engine"; this file picks the right one and gives them all the same shape.
//
// run(job, on) -> result
//   job:    { lang, code, stdin, name, files, limit }      limit is in seconds
//   on:     called with { type: 'status', text } and { type: 'out', stream, text }
//   result: { outcome, status, line, ms, needsInput, message }
//   outcome: ok | error (the program failed) | compile (did not compile) | stopped | timeout | limit | offline | failed
import { LANGS } from './langs.js';
import { langReady } from './downloads.js';
import { RustEngine } from './engines/rust.js';

const worker = name => new Worker(new URL(`./workers/${name}.js`, import.meta.url), { type: 'module' });

// One worker, one question at a time.
export class Proc {
  constructor(name) {
    this.w = worker(name);
    this.w.onmessage = e => this.on?.(e.data);
    this.w.onerror = e => { e.preventDefault?.(); this.on?.({ type: 'crash', message: e.message || 'This part of the app could not start. Check your connection, then try again.' }); };
  }
  // Sends a message and resolves with the first reply whose type is listed in `until`.
  ask(message, until, onOther, transfer = []) {
    return new Promise(resolve => {
      this.on = m => { if (until.includes(m.type)) { this.on = null; resolve(m); } else onOther?.(m); };
      this.w.postMessage(message, transfer);
    });
  }
  kill() { this.on = null; this.w.onmessage = this.w.onerror = null; this.w.terminate(); }
}

class PythonEngine {
  async warm(on) {
    if (this.proc) return null;
    on?.({ type: 'status', text: 'Starting Python' });
    const proc = this.proc = new Proc('python');
    const m = await proc.ask({ type: 'load' }, ['ready', 'failed', 'crash']);
    if (m.type === 'ready') return null;
    this.stop();
    return { outcome: 'failed', message: m.message };
  }
  async run(job, on) {
    const problem = await (this.warming ??= this.warm(on).finally(() => { this.warming = null; }));
    if (problem) return problem;
    on({ type: 'status', text: 'Running' });
    const m = await this.proc.ask({ type: 'run', code: job.code, stdin: job.stdin, name: job.name, files: job.files }, ['done', 'crash', 'limit'], on);
    if (m.type === 'done') return { outcome: m.status ? 'error' : 'ok', status: m.status, line: m.line, ms: m.ms, needsInput: m.needsInput };
    this.stop();
    return m.type === 'limit' ? { outcome: 'limit' } : { outcome: 'failed', message: m.message };
  }
  stop() { this.proc?.kill(); this.proc = null; }
}

// Java, C and C++: one worker keeps the compiler loaded, a second short-lived worker runs the finished program.
class CompiledEngine {
  constructor(name) { this.name = name; }
  async warm(on, lang) {
    if (!this.compiler) this.compiler = new Proc(this.name);
    if (this.ready === lang || (this.ready === 'cpp' && lang === 'c')) return null;
    on?.({ type: 'status', text: `Starting ${LANGS[lang].name}` });
    const m = await this.compiler.ask({ type: 'load', lang }, ['ready', 'failed', 'crash']);
    if (m.type === 'ready') { this.ready = lang; return null; }
    this.drop();
    return { outcome: 'failed', message: m.message };
  }
  request(job) {
    if (job.lang !== 'java') {
      const main = /^[\w.-]+$/.test(job.name) ? job.name : LANGS[job.lang].main;
      return { type: 'compile', lang: job.lang, main, files: { ...job.files, [main]: job.code } };
    }
    if (job.sources) return { type: 'compile', sources: job.sources, main: job.main };
    // Java wants the file to be named after its public class.
    const name = job.code.replace(/\/\*[^]*?\*\/|\/\/.*/g, '').match(/\bpublic\s+(?:(?:final|abstract|sealed|non-sealed|strictfp)\s+)*(?:class|interface|enum|record)\s+(\w+)/)?.[1] ?? 'Main';
    return { type: 'compile', sources: { [name + '.java']: job.code }, main: null };
  }
  async run(job, on) {
    const problem = await (this.warming ??= this.warm(on, job.lang).finally(() => { this.warming = null; }));
    if (problem) return problem;
    const request = this.request(job), key = JSON.stringify(request);
    if (/\.(h|hpp|hh)$/.test(job.name)) return { outcome: 'failed', message: 'This is a header file. Open the .c or .cpp file that includes it, and run that.' };
    if (this.built?.key !== key) {
      on({ type: 'status', text: 'Compiling' });
      this.compiling = true;
      const m = await this.compiler.ask(request, ['program', 'errors', 'crash']);
      this.compiling = false;
      if (m.type === 'errors') {
        on({ type: 'out', stream: 'stderr', text: m.text });
        return { outcome: 'compile', status: 1, line: m.line };
      }
      if (m.type === 'crash') { this.drop(); return { outcome: 'failed', message: `The compiler stopped unexpectedly. Close other apps to free memory, then try again. (${m.message})` }; }
      this.built = { key, wasm: m.wasm, threads: m.threads, warnings: m.warnings, line: m.line };
    }
    if (this.built.warnings) on({ type: 'out', stream: 'warning', text: this.built.warnings });
    let ends = '';           // the last things written to stderr
    const program = this.program = this.spare ?? new Proc('exec');
    this.spare = null;
    const r = await program.ask({ kind: job.lang === 'java' ? 'java' : 'wasi', wasm: this.built.wasm, threads: this.built.threads, stdin: job.stdin }, ['done', 'crash', 'limit'],
      e => { if (e.stream === 'stderr') ends = (ends + e.text).slice(-2000); on(e); });
    program.kill();
    this.program = null;
    this.spare = new Proc('exec');
    if (r.type === 'limit') return { outcome: 'limit' };
    if (r.type === 'crash') return { outcome: 'failed', message: r.message };
    if (r.crash) on({ type: 'out', stream: 'stderr', text: r.crash + '\n' });
    const at = r.status ? ends.match(job.lang === 'java' ? /^\tat .*\(\w+\.java:(\d+)\)/m : /^[\w.-]+:(\d+):\d+: undefined behavior/m) : null;
    const hint = r.note === 'stuck' ? 'Some threads are still waiting, so on a computer this program would never end. Did you forget to call shutdown() on a pool, or are two threads waiting for each other?' : undefined;
    return { outcome: r.status ? 'error' : 'ok', status: r.status, line: at ? Number(at[1]) : 0, ms: r.ms, needsInput: r.needsInput, hint };
  }
  drop() { this.compiler?.kill(); this.compiler = null; this.ready = null; this.compiling = false; this.built = null; }
  stop() {
    this.program?.kill(); this.program = null;
    if (this.compiling || this.warming) this.drop();
  }
}

const engines = { python: new PythonEngine(), java: new CompiledEngine('java'), clang: new CompiledEngine('clang'), rust: new RustEngine() };
export const canRun = lang => !!engines[LANGS[lang].engine];

let current = null;
export const isRunning = () => !!current;

export async function run(job, on = () => {}) {
  if (current) stop();
  const lang = LANGS[job.lang], engine = engines[lang.engine];
  if (!engine) return { outcome: 'failed', message: `${lang.name} cannot run in this version of the app yet.` };
  if (!lang.online && !langReady(job.lang) && !navigator.onLine) {
    return { outcome: 'offline', message: `${lang.name} has not been downloaded to this phone yet, and you are offline.` };
  }
  let timer = 0;
  const task = current = {};
  const ended = new Promise(resolve => {
    task.end = outcome => { engine.stop(); resolve({ outcome }); };
  });
  const live = e => {
    if (current !== task) return;
    // The time limit covers the program itself, not loading or compiling.
    if (e.type === 'status' && e.text === 'Running' && job.limit) { clearTimeout(timer); timer = setTimeout(() => task.end('timeout'), job.limit * 1000); }
    on(e);
  };
  try {
    return await Promise.race([engine.run({ stdin: '', files: {}, ...job, name: job.name ?? lang.main }, live), ended]);
  } catch (e) {
    engine.stop();
    return { outcome: 'failed', message: String(e?.message ?? e) };
  } finally {
    clearTimeout(timer);
    if (current === task) current = null;
  }
}
export function stop() { current?.end('stopped'); }

// Loads a language in the background so the first Run is quicker.
export function warm(lang) {
  const engine = engines[LANGS[lang].engine];
  if (engine?.warm && langReady(lang) && !current) engine.warming ??= engine.warm(null, lang).catch(() => null).finally(() => { engine.warming = null; });
}
