// Runs programs. Each language has an "engine"; this file picks the right one and gives them all the same shape.
//
// run(job, on) -> result
//   job:    { lang, code, stdin, name, files, limit }      limit is in seconds
//   on:     called with { type: 'status', text } and { type: 'out', stream, text }
//   result: { outcome, status, line, ms, needsInput, message }
//   outcome: ok | error (the program failed) | compile (did not compile) | stopped | timeout | limit | offline | failed
import { LANGS } from './langs.js';
import { langReady } from './downloads.js';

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

const engines = { python: new PythonEngine() };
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
  if (engine?.warm && langReady(lang) && !current) engine.warming ??= engine.warm().catch(() => null).finally(() => { engine.warming = null; });
}
