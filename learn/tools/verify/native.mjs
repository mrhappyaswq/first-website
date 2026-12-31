// Compiles and runs programs with the normal toolchains on this computer.
// run(job) -> { compiled, status, stdout, stderr, warnings }   job: { lang, code, stdin, sources, main, name, plain }
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { spawn, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const env = { ...process.env, NO_COLOR: '1', PYTHON_COLORS: '0', LC_ALL: 'C.UTF-8', ASAN_OPTIONS: 'detect_leaks=0:abort_on_error=0:color=never', UBSAN_OPTIONS: 'color=never:print_stacktrace=0' };
for (const k of ['JAVA_TOOL_OPTIONS', '_JAVA_OPTIONS']) delete env[k];
const work = fs.mkdtempSync(path.join(os.tmpdir(), 'learn-verify-'));
process.on('exit', () => fs.rmSync(work, { recursive: true, force: true }));
let n = 0;

function exec(cmd, args, { cwd, stdin = '', seconds = 20 } = {}) {
  return new Promise(ok => {
    const p = spawn(cmd, args, { cwd, env });
    let stdout = '', stderr = '';
    p.stdout.on('data', d => { stdout += d; if (stdout.length > 2e6) p.kill('SIGKILL'); });
    p.stderr.on('data', d => { stderr += d; });
    p.on('error', e => ok({ status: 127, stdout, stderr: String(e) }));
    p.stdin.on('error', () => {});
    p.stdin.end(stdin);
    const timer = setTimeout(() => { stderr += '\n(stopped after ' + seconds + ' s)'; p.kill('SIGKILL'); }, seconds * 1000);
    p.on('close', (code, signal) => { clearTimeout(timer); ok({ status: code ?? 128, signal, stdout, stderr }); });
  });
}

// Warm javac processes, each used by one job at a time.
const javacs = [], waiting = [];
function startJavac() {
  const dir = path.join(work, 'javac');
  if (!fs.existsSync(dir)) { fs.mkdirSync(dir); const r = spawnSync('javac', ['-d', dir, path.join(here, 'JavaCompiler.java')], { env }); if (r.status) throw new Error(String(r.stderr)); }
  const p = spawn('java', ['-XX:TieredStopAtLevel=1', '-cp', dir, 'JavaCompiler'], { env, stdio: ['pipe', 'pipe', 'inherit'] });
  p.unref(); p.stdin.unref?.(); p.stdout.unref?.();
  let text = '';
  const me = { ask: d => new Promise(ok => { me.answer = ok; p.stdout.ref?.(); p.stdin.write(d + '\n'); }) };
  p.stdout.on('data', d => { text += d; const i = text.indexOf('\n'); if (i >= 0) { const line = text.slice(0, i); text = text.slice(i + 1); p.stdout.unref?.(); me.answer(line); } });
  return me;
}
let started = 0;
async function javac(dir) {
  let me = javacs.pop();
  if (!me && started < 3) { started++; me = startJavac(); }
  me ??= await new Promise(ok => waiting.push(ok));
  const line = await me.ask(dir);
  const next = waiting.shift(); if (next) next(me); else javacs.push(me);
  const [state, b64] = line.split(' ');
  return { ok: state === 'ok', log: Buffer.from(b64 ?? '', 'base64').toString() };
}

export const WARN = ['-Wall', '-Wextra', '-Wno-unused-parameter'];
export async function run(job) {
  const dir = path.join(work, String(++n)); fs.mkdirSync(dir);
  const write = (name, text) => fs.writeFileSync(path.join(dir, name), text);
  try {
    if (job.lang === 'python') {
      write('main.py', job.code);
      const r = await exec('python3', ['-X', 'utf8', 'main.py'], { cwd: dir, stdin: job.stdin });
      return { ...r, compiled: !/^(SyntaxError|IndentationError|TabError)/m.test(r.stderr) || r.stdout !== '', warnings: /SyntaxWarning/.test(r.stderr) ? r.stderr : '' };
    }
    if (job.lang === 'java') {
      const cls = job.code?.replace(/\/\*[^]*?\*\/|\/\/.*/g, '').match(/\bpublic\s+(?:(?:final|abstract|sealed|non-sealed)\s+)*(?:class|interface|enum|record)\s+(\w+)/)?.[1] ?? 'Main';
      const sources = job.sources ?? { [cls + '.java']: job.code };
      for (const [k, v] of Object.entries(sources)) write(k, v);
      const c = await javac(dir);
      if (!c.ok) return { compiled: false, status: 1, stdout: '', stderr: c.log, warnings: '' };
      let main = job.main;
      if (!main) { const m = (job.code.match(/\b(?:class|record|enum|interface)\s+\w+|\bstatic\s+void\s+main\b/g) ?? []); const at = m.findIndex(x => /main/.test(x)); main = cls; if (at > 0 && !new RegExp(`class\\s+${cls}\\b[^]*static\\s+void\\s+main`).test(job.code)) main = m[at - 1].split(/\s+/)[1]; }
      const r = await exec('java', ['-XX:TieredStopAtLevel=1', '-Xshare:auto', '-Xss1m', '-cp', dir, main], { cwd: dir, stdin: job.stdin });
      return { ...r, compiled: true, warnings: c.log };
    }
    if (job.lang === 'rust') {
      write('main.rs', job.code);
      const c = await exec('rustc', ['--edition', '2024', '--crate-name', 'main', '-C', 'debuginfo=0', '--color', 'never', '-o', 'main', 'main.rs'], { cwd: dir, seconds: 60 });
      if (c.status) return { compiled: false, status: 1, stdout: '', stderr: c.stderr, warnings: '' };
      return { ...await exec('./main', [], { cwd: dir, stdin: job.stdin }), compiled: true, warnings: c.stderr };
    }
    const cpp = job.lang === 'cpp', file = cpp ? 'main.cpp' : 'main.c';
    write(file, job.code);
    const flags = [cpp ? '-std=c++20' : '-std=c17', ...WARN, ...(job.valgrind ? ['-O0', '-g'] : ['-fsanitize=address,undefined', '-fno-sanitize-recover=all']), '-fno-color-diagnostics', '-o', 'main', file, '-lm'];
    const c = await exec(cpp ? 'clang++' : 'clang', flags, { cwd: dir, seconds: 90 });
    if (c.status) return { compiled: false, status: 1, stdout: '', stderr: c.stderr, warnings: '' };
    const r = job.valgrind ? await exec('valgrind', ['-q', '--error-exitcode=99', './main'], { cwd: dir, stdin: job.stdin }) : await exec('./main', [], { cwd: dir, stdin: job.stdin });
    return { ...r, compiled: true, warnings: c.stderr };
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
}

export function versions() {
  const v = (cmd, ...a) => { const r = spawnSync(cmd, a, { env }); return String(r.stdout || r.stderr).split('\n')[0].trim(); };
  return { python: v('python3', '--version'), java: v('javac', '-version'), c: v('clang', '--version'), cpp: v('clang++', '--version'), rust: v('rustc', '--version') };
}
export const key = (job, version) => crypto.createHash('sha256').update(JSON.stringify([version, job.lang, job.code, job.stdin ?? '', job.sources ?? null, job.main ?? null, !!job.valgrind])).digest('hex');
