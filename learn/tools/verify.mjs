#!/usr/bin/env node
// Checks every lesson and question: runs each example, solution and answer with a real compiler or interpreter and
// compares the stored result with the actual one. Also checks the format, so mistakes show up before they reach the app.
//
//   node learn/tools/verify.mjs                      everything, with the toolchains on this computer
//   node learn/tools/verify.mjs --lang python,c      some languages
//   node learn/tools/verify.mjs --only py-b01        ids that start with this
//   node learn/tools/verify.mjs --device             also through the app's own engines in a headless browser (not Rust)
//   node learn/tools/verify.mjs --counts             only print how much content there is
//   --fresh   ignore the saved results of earlier runs     --quiet   only print problems and totals
// Needs: python3, a JDK (25), clang and clang++, rustc. For undefined behavior also valgrind. For --device: Playwright.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseRecords, build, sameOutput, tidyOutput, sameAnswer, LEVELS, DIFFICULTIES, TYPES } from '../js/format.js';
import { planTests, readTests, wrap, isProgram } from '../js/harness.js';
import * as native from './verify/native.mjs';

const args = process.argv.slice(2), has = f => args.includes(f), val = f => (args.includes(f) ? args[args.indexOf(f) + 1] : null);
const root = val('--root') ?? path.join(path.dirname(fileURLToPath(import.meta.url)), '../content');
const index = JSON.parse(fs.readFileSync(path.join(root, 'index.json'), 'utf8'));
const langs = val('--lang')?.split(',') ?? Object.keys(index);
const only = val('--only')?.split(',');
const problems = [], notes = [], count = {};
const bad = (item, text) => problems.push(`${item.file}:${item.line} ${item.id}: ${text}`);
const note = (item, text) => notes.push(`${item.file}:${item.line} ${item.id}: ${text}`);
const clip = (s, n = 700) => { s = String(s ?? ''); return s.length > n ? s.slice(0, n) + ' ...' : s; };
const show = s => '\n      | ' + clip(tidyOutput(s)).split('\n').join('\n      | ');

// ---- Collect everything that has to run. Each check: { item, what, job, test(result) -> problem text or '' }
const checks = [];
const need = (item, what, job, test, extra = {}) => checks.push({ item, what, job, test, ...extra });
const UB_WARNING = /-W(unsequenced|sequence-point|uninitialized|sometimes-uninitialized|conditional-uninitialized|return-stack-address|return-local-addr|dangling|array-bounds|shift-|integer-overflow|division-by-zero|return-type|format|strict-aliasing|null-dereference|writable-strings|free-nonheap|delete-non|infinite-recursion|fortify-source|undefined)/;
const isUB = r => /runtime error:|AddressSanitizer|undefined behavior/.test(r.stderr);

const expectOutput = (want, clean) => r => {
  if (!r.compiled) return 'does not compile:' + show(r.stderr);
  if (isUB(r)) return 'has undefined behavior or a memory error:' + show(r.stderr);
  if (r.status) return `ended with exit code ${r.status}:` + show(r.stderr) + (r.stdout ? '\n      printed:' + show(r.stdout) : '');
  if (want != null && !sameOutput(r.stdout, want)) return 'prints something else.\n      stored:' + show(want) + '\n      actual:' + show(r.stdout);
  if (clean && r.warnings?.trim() && !r.device) return 'the compiler gives a warning:' + show(r.warnings);
  return '';
};
const expectFailure = (outcome, match, before) => r => {
  const words = match && !new RegExp(match).test(r.stderr) ? `the message does not match /${match}/:` + show(r.stderr) : '';
  if (outcome === 'compile-error') return r.compiled ? 'should not compile, but it does' : words;
  if (!r.compiled) return 'should compile and fail while running, but it does not compile:' + show(r.stderr);
  if (!r.status) return 'should fail while running, but it finishes normally and prints:' + show(r.stdout);
  if (before != null && !sameOutput(r.stdout, before)) return 'prints something else before it fails.\n      stored:' + show(before) + '\n      actual:' + show(r.stdout);
  return words;
};
const outcomeCheck = (item, what, code, want) => {
  const job = { lang: item.lang, code, stdin: item.input ? item.input + '\n' : '' }, o = item.outcome ?? 'ok';
  if (o === 'ok') need(item, what, job, expectOutput(want));
  else if (o === 'undefined') {
    if (!['c', 'cpp'].includes(item.lang)) bad(item, 'only C and C++ have undefined behavior');
    need(item, what, job, r => (!r.compiled ? 'should compile:' + show(r.stderr) : isUB(r) || UB_WARNING.test(r.warnings ?? '') || item.proof ? '' : 'RETRY'), { undefined: true });
  } else if (['compile-error', 'runtime-error'].includes(o)) need(item, what, job, expectFailure(o, item.match, want), { fails: true });
  else bad(item, `outcome must be ok, compile-error, runtime-error or undefined, not "${o}"`);
};

// Code fences inside texts. After ``` may come: text, error, ub, output (the output of the fence before it).
function fences(item, text, where) {
  const re = /^```(\w*)\n([^]*?)^```\s*$/gm;
  let last = null;
  if (((text ?? '').match(/^```/gm) ?? []).length % 2) bad(item, `${where}: a code fence is not closed`);
  for (const [, info, body] of (text ?? '').matchAll(re)) {
    const code = body.trimEnd();
    if (info === 'text') continue;
    if (info === 'output') {
      if (!last) bad(item, `${where}: an output fence must follow a code fence`); else last.test = expectOutput(code);
      continue;
    }
    const job = { lang: item.lang, code: wrap(code, item.lang) };
    if (info === 'error') { need(item, `${where}: fence marked error`, job, r => (r.compiled && !r.status ? 'should fail, but it runs:' + show(code) : ''), { fails: true }); last = null; } else if (info === 'ub') need(item, `${where}: fence marked ub`, job, r => (r.compiled ? '' : 'should compile:' + show(r.stderr)), { undefined: true });
    else if (info === '') { need(item, `${where}: code fence`, job, r => { const p = expectOutput(null)(r); return p && p + '\n      in:' + show(code); }); last = checks.at(-1); } else bad(item, `${where}: unknown fence type "${info}"`);
    for (const l of code.split('\n')) if (l.length > 66) note(item, `${where}: a code line has ${l.length} characters, hard to read on a phone: ${l.trim().slice(0, 40)}...`);
  }
}
const lines = (item, name, code, max = 60) => { for (const l of (code ?? '').split('\n')) if (l.length > max) note(item, `${name}: a line has ${l.length} characters (aim for 46): ${l.trim().slice(0, 40)}...`); };
const mustHave = (item, ...keys) => { for (const k of keys) if (!item[k] || !item[k].length) bad(item, `needs "${k}"`); };
const plain = (item, text, where) => {
  for (const m of (text ?? '').matchAll(/[\u201c\u201d\u2018\u2019]/g)) { bad(item, `${where}: use straight quotes, found ${m[0]}`); break; }
};

function choices(item) {
  if (item.choices.length < 2 || item.choices.length > 6) bad(item, `has ${item.choices.length} choices, use 2 to 6 (4 is best)`);
  const right = item.choices.filter(c => c.right);
  if (right.length !== 1) bad(item, `needs exactly one right choice, has ${right.length}`);
  for (const c of item.choices) {
    if (!c.text.trim()) bad(item, 'has an empty choice');
    if (!c.right && c.why.length < 15) bad(item, `wrong choice "${clip(c.text, 40)}" needs ":: " and a reason`);
    plain(item, c.text + c.why, 'choices');
  }
  const seen = new Set(item.choices.map(c => tidyOutput(c.text)));
  if (seen.size !== item.choices.length) bad(item, 'has two identical choices');
  return right[0];
}

function codeTask(item) {
  mustHave(item, 'title', 'prompt', 'starter', 'hints', 'solution', 'tests');
  if (!item.tests || !item.solution || !item.starter) return;
  if (item.kind === 'question' || item.lesson) { if (item.hints?.length < 2) bad(item, 'needs at least 2 hints'); if (item.tests.length < 3 && item.tests.some(t => t.code)) bad(item, 'needs at least 3 tests'); }
  for (const t of item.tests) {
    if (!t.expect && !/nothing/i.test(t.name)) bad(item, `test "${t.name}" expects no output. Say "nothing" in its name if that is right`);
    if (item.lang === 'rust' && t.input) bad(item, `test "${t.name}" uses program input, which the Rust Playground cannot give`);
  }
  if (tidyOutput(item.starter) === tidyOutput(item.solution)) bad(item, 'starter and solution are the same');
  lines(item, 'solution', item.solution);
  const judge = (code, run, r) => {
    if (!r.compiled) return ['does not compile:' + show(r.stderr)];
    if (r.status && run.marked) return ['the test program failed:' + show(r.stderr)];
    if (isUB(r)) return ['has undefined behavior:' + show(r.stderr)];
    return readTests(run, r.stdout).map((t, i) => {
      const want = run.tests[i];
      if (t.missing || t.cut) return `test "${want.name}" did not finish:` + show(r.stderr);
      if (t.error) return `test "${want.name}" failed with ${t.error}`;
      if (!run.marked && r.status) return `test "${want.name}" ended with exit code ${r.status}:` + show(r.stderr);
      return sameOutput(t.got, want.expect) ? '' : `test "${want.name}" is not met.\n      expected:` + show(want.expect) + '\n      got:' + show(t.got);
    });
  };
  for (const run of planTests(item.lang, item.solution, item.tests)) need(item, 'solution', run.job, r => judge(item.solution, run, r).filter(Boolean).join('\n    ') || (r.compiled && !r.device && !run.marked && r.warnings?.trim() ? 'the solution gives a compiler warning:' + show(r.warnings) : ''));
  if (item.example) need(item, 'example in the task', { lang: item.lang, code: item.example }, expectOutput(item.output));
  // The starter must not already pass, or the tests check nothing.
  const runs = planTests(item.lang, item.starter, item.tests);
  const state = { left: runs.length, passed: true };
  for (const run of runs) need(item, 'starter', run.job, r => {
    if (judge(item.starter, run, r).some(Boolean)) state.passed = false;
    if (!r.compiled && !/starter/.test(item.allow ?? '')) return 'the starter code should compile:' + show(r.stderr);
    return --state.left === 0 && state.passed ? 'the starter code already passes every test' : '';
  }, { nativeOnly: true });
}

function question(item, inLesson) {
  if (!TYPES[item.type]) { bad(item, `unknown type "${item.type}". Use: ${Object.keys(TYPES).join(', ')}`); return; }
  if (!inLesson) {
    if (!DIFFICULTIES.includes(item.level)) bad(item, `level must be ${DIFFICULTIES.join(', ')}`);
    if (!index[item.lang].topics.includes(item.topic)) bad(item, `topic "${item.topic}" is not in content/index.json`);
  }
  mustHave(item, 'prompt', ...(item.kind === 'exercise' ? [] : ['explain']));
  if (!inLesson && (item.explain ?? '').length < 60) bad(item, 'the explanation is too short to teach anything');
  for (const [k, v] of [['prompt', item.prompt], ['explain', item.explain], ['answer', item.answer], ...(item.hints ?? []).map((h, i) => [`hint ${i + 1}`, h]), ...(item.type === 'output' ? [] : (item.choices ?? []).map(c => ['choices', c.text])), ...(item.choices ?? []).map(c => ['choices', c.why])]) { fences(item, v, k); plain(item, v, k); }
  if (item.code) { lines(item, 'code', item.code); plain(item, item.code, 'code'); }
  if (item.type === 'code') return codeTask(item);
  if (item.type === 'output') {
    mustHave(item, 'code', 'choices'); if (!item.choices || !item.code) return;
    const right = choices(item); if (!right) return;
    const o = item.outcome ?? 'ok', want = item.output ?? (o === 'ok' ? right.text : null);
    if (o === 'undefined' && !/undefined behaviou?r/i.test(right.text)) bad(item, 'the right choice must say "Undefined behavior"');
    if (o === 'ok' && item.choices.some(c => !c.right && sameOutput(c.text, want))) bad(item, 'a wrong choice shows the real output');
    outcomeCheck(item, 'code', item.code, want);
  } else if (item.type === 'compiles') {
    mustHave(item, 'code', 'choices', 'outcome'); if (!item.choices || !item.code || !item.outcome) return;
    const right = choices(item); if (!right) return;
    if (/^yes\b/i.test(right.text) !== (item.outcome === 'ok')) bad(item, 'the right choice must start with "Yes" when outcome is ok and with "No" otherwise');
    outcomeCheck(item, 'code', item.code, item.output ?? null);
  } else if (item.type === 'bug') {
    mustHave(item, 'code', 'fixed', 'buglines'); if (!item.fixed || !item.code || !item.buglines) return;
    if (item.output == null) { bad(item, 'needs "output", what the fixed program prints'); return; }
    const a = item.code.split('\n'), b = item.fixed.split('\n');
    if (item.buglines.some(l => !(l >= 1 && l <= a.length) || !a[l - 1].trim())) bad(item, 'bugline points outside the code or at an empty line');
    else if (!item.buglines.some(l => !b.includes(a[l - 1])) && a.length <= b.length + 1) bad(item, `line ${item.buglines} is still in the fixed program, so it cannot be the bug`);
    need(item, 'fixed program', { lang: item.lang, code: item.fixed, stdin: item.input ? item.input + '\n' : '' }, expectOutput(item.output, true));
    if (item.outcome) outcomeCheck(item, 'code with the bug', item.code, item.actual ?? null);
    else need(item, 'code with the bug', { lang: item.lang, code: item.code, stdin: item.input ? item.input + '\n' : '' }, r => (!r.compiled ? 'the buggy code does not compile. If that is the bug, add "outcome: compile-error":' + show(r.stderr) : isUB(r) ? 'the buggy code has undefined behavior. Add "outcome: undefined"' : r.status ? 'the buggy code crashes. Add "outcome: runtime-error"' : sameOutput(r.stdout, item.output) ? 'the buggy code prints the right output, so there is no visible bug' : item.actual != null && !sameOutput(r.stdout, item.actual) ? '"actual" differs from what the buggy code prints:' + show(r.stdout) : ''));
  } else if (item.type === 'blank' || item.type === 'recall') {
    const field = item.type === 'blank' ? 'code' : 'check', mark = item.type === 'blank' ? '____' : '@@';
    mustHave(item, field); if (!item[field]) return;
    if (item.output == null) { bad(item, 'needs "output"'); return; }
    if (item.type === 'blank' && item.code.split(mark).length !== 2) bad(item, 'code needs exactly one ____');
    if (!item[field].includes(mark)) bad(item, `"${field}" must contain ${mark}`);
    const fill = x => wrap(item[field].split(mark).join(x), item.lang);
    let right = item.accept ?? [], wrong = item.wrong ?? [];
    if (item.choices) { const c = choices(item); right = [c?.text ?? '']; wrong = item.choices.filter(x => !x.right); } else mustHave(item, 'accept', 'wrong');
    for (const x of right) need(item, `answer "${clip(x, 50)}"`, { lang: item.lang, code: fill(x) }, expectOutput(item.output));
    for (const w of wrong) {
      if ((w.why ?? '').length < 15) bad(item, `wrong answer "${clip(w.text, 40)}" needs ":: " and a reason`);
      if (right.some(x => sameAnswer(x, w.text, item.lang, true))) bad(item, `"${w.text}" is listed as right and wrong`);
      need(item, `wrong answer "${clip(w.text, 50)}"`, { lang: item.lang, code: fill(w.text) }, r => (r.compiled && !r.status && !isUB(r) && sameOutput(r.stdout, item.output) && !/same result/i.test(w.why) ? 'gives the right output, so it is not wrong. If it is only bad style, say "same result" in the reason' : ''), { fails: true });
    }
  } else if (item.type === 'mcq') {
    mustHave(item, 'choices'); if (item.choices) choices(item);
    if (item.code) outcomeCheck(item, 'code', item.code, item.verify ? null : item.output ?? null);
    if (item.verify) need(item, 'verify', { lang: item.lang, code: wrap(item.verify, item.lang) }, expectOutput(item.output ?? null));
  } else if (item.type === 'concept') {
    mustHave(item, 'answer', 'points', 'wrong');
    if (item.points?.length < 2) bad(item, 'needs at least 2 points');
    for (const w of item.wrong ?? []) if (w.why.length < 15) bad(item, `weak answer "${clip(w.text, 40)}" needs ":: " and a reason`);
    if (item.verify) need(item, 'verify', { lang: item.lang, code: wrap(item.verify, item.lang) }, expectOutput(item.output ?? null));
  }
}

function lesson(l) {
  mustHave(l, 'title', 'summary', 'topic', 'minutes', 'explain', 'example', 'mistakes', 'quiz');
  if (!l.exercise) bad(l, 'needs an exercise');
  if (!LEVELS.includes(l.level)) bad(l, `level must be ${LEVELS.join(', ')}`);
  if (!index[l.lang].topics.includes(l.topic)) bad(l, `topic "${l.topic}" is not in content/index.json`);
  for (const k of ['explain', 'mistakes', 'note']) { fences(l, l[k], k); plain(l, l[k], k); }
  if (l.example) { lines(l, 'example', l.example); if (!isProgram(l.example, l.lang)) bad(l, 'the example must be a whole program'); if (l.output == null && l.outcome !== 'runtime-error') bad(l, 'needs "output"'); else if (l.outcome) outcomeCheck(l, 'example', l.example, l.output ?? null); else need(l, 'example', { lang: l.lang, code: l.example, stdin: l.input ? l.input + '\n' : '' }, expectOutput(l.output, true)); }
  if (l.quiz.length < 2) bad(l, 'needs at least 2 quiz questions');
  for (const x of l.quiz) question(x, true);
  if (l.exercise) question(l.exercise, true);
}

const ids = new Map(), codes = new Map();
for (const lang of langs) {
  const c = count[lang] = { lessons: {}, questions: 0, types: {}, levels: {}, topics: {} };
  for (const file of [...index[lang].lessons, ...index[lang].questions]) {
    let data;
    try { data = build(parseRecords(fs.readFileSync(path.join(root, file), 'utf8'), file), lang); } catch (e) { problems.push(e.message); continue; }
    for (const l of data.lessons) { c.lessons[l.level] = (c.lessons[l.level] ?? 0) + 1; }
    for (const x of data.questions) { c.questions++; for (const [k, f] of [['types', x.type], ['levels', x.level], ['topics', x.topic]]) c[k][f] = (c[k][f] ?? 0) + 1; }
    for (const item of [...data.lessons.flatMap(l => [l, ...l.quiz, l.exercise].filter(Boolean)), ...data.questions]) {
      if (ids.has(item.id)) bad(item, `the id is already used in ${ids.get(item.id)}`); ids.set(item.id, item.file);
      if (item.code && item.kind === 'question' && !['code', 'blank'].includes(item.type)) { const k = lang + item.code.replace(/\s+/g, ' '); if (codes.has(k)) bad(item, `has the same code as ${codes.get(k)}`); codes.set(k, item.id); }
    }
    if (has('--counts')) continue;
    const pick = x => !only || only.some(o => x.id.startsWith(o));
    for (const l of data.lessons) if (pick(l)) lesson(l);
    for (const x of data.questions) if (pick(x)) question(x, false);
  }
}

// ---- Run
const version = native.versions();
const cacheFile = path.join(os.tmpdir(), 'learn-verify-cache.json');
let cache = {};
if (!has('--fresh')) try { cache = JSON.parse(fs.readFileSync(cacheFile, 'utf8')); } catch { /* first run */ }
const fresh = {};
const start = Date.now();
let ran = 0;
async function result(job) {
  const k = native.key(job, version[job.lang]);
  if (cache[k]) return cache[k];
  if (fresh[k]) return fresh[k];
  ran++;
  const p = native.run(job).then(r => { const small = { compiled: r.compiled, status: r.status, stdout: r.stdout.slice(0, 20000), stderr: r.stderr.slice(0, 6000), warnings: (r.warnings ?? '').slice(0, 4000) }; fresh[k] = small; return small; });
  return (fresh[k] = p);
}
async function pool(list, size, fn) { let i = 0; await Promise.all(Array.from({ length: size }, async () => { while (i < list.length) await fn(list[i++]); })); }
if (!has('--counts')) {
  await pool(checks, Number(val('--jobs') ?? os.cpus().length), async c => {
    const r = await result(c.job);
    let p = c.test(r);
    if (p === 'RETRY') { const v = await result({ ...c.job, valgrind: true }); p = v.status === 99 || /uninitialised|Invalid (read|write|free)/.test(v.stderr) ? '' : 'no tool can confirm the undefined behavior. Check it by hand, then add "proof: <why it is undefined>"'; }
    if (p) bad(c.item, `${c.what} ${p}`);
  });
  let old = {}; try { old = JSON.parse(fs.readFileSync(cacheFile, 'utf8')); } catch { /* none */ }
  for (const k of Object.keys(fresh)) old[k] = await fresh[k];
  const tmp = cacheFile + process.pid; fs.writeFileSync(tmp, JSON.stringify(old)); fs.renameSync(tmp, cacheFile);
}
let deviceRuns = 0;
if (has('--device')) {
  const { openDevice } = await import('./device.mjs');
  const device = await openDevice(Number(val('--pages') ?? 3));
  await pool(checks.filter(c => c.job.lang !== 'rust' && !c.nativeOnly), Number(val('--pages') ?? 3), async c => {
    const r = await device.run({ name: { c: 'main.c', cpp: 'main.cpp', python: 'main.py', java: 'Main.java' }[c.job.lang], ...c.job });
    deviceRuns++;
    if (r.outcome === 'failed') { bad(c.item, `[phone] ${c.what} could not run: ${r.message}`); return; }
    const view = { compiled: r.outcome !== 'compile' && !/^(SyntaxError|IndentationError)/m.test(r.stderr), status: r.outcome === 'ok' ? 0 : r.status || 1, stdout: r.stdout, stderr: r.stderr, warnings: r.warning, device: true };
    if (c.undefined) { if (view.status === 0 && !/warning:/.test(r.warning)) note(c.item, `[phone] ${c.what}: undefined behavior is not noticed on the phone, prints ${JSON.stringify(clip(r.stdout, 60))}`); return; }
    const p = c.test(view);
    if (p) (c.item.device ? note : bad)(c.item, `[phone] ${c.what} ${p}`);
    else if (/Memory leak/.test(r.warning) && !/leak/i.test(JSON.stringify([c.item.explain, c.item.device]))) bad(c.item, `[phone] ${c.what} leaks memory: ${r.warning.match(/Memory leak.*/)[0]}`);
  });
  await device.close();
}

// ---- Report
if (!has('--quiet')) {
  for (const [lang, c] of Object.entries(count)) {
    const l = LEVELS.map(x => `${x} ${c.lessons[x] ?? 0}`).join(', ');
    console.log(`${lang.padEnd(7)} lessons: ${l}   questions: ${c.questions} (${Object.entries(c.levels).map(([k, v]) => `${k} ${v}`).join(', ')}; ${Object.entries(c.types).map(([k, v]) => `${k} ${v}`).join(', ')})`);
    if (has('--topics')) console.log('        ' + Object.entries(c.topics).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k} ${v}`).join(', '));
  }
}
if (has('--notes')) for (const x of notes) console.log('note  ' + x);
for (const x of problems) console.log('PROBLEM  ' + x);
if (!has('--counts')) console.log(`${checks.length} checks, ${ran} programs run (others reused from the last run)${deviceRuns ? `, ${deviceRuns} in the app` : ''}, ${((Date.now() - start) / 1000).toFixed(0)} s. ${problems.length ? problems.length + ' problems' : 'All good.'}${notes.length && !has('--notes') ? ` ${notes.length} notes (--notes shows them)` : ''}`);
process.exit(problems.length ? 1 : 0);
