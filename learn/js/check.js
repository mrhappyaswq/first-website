// Runs the tests of an exercise against your code, with the same harness the content checker uses.
import { planTests, readTests, wrap } from './harness.js';
import { sameOutput, tidyOutput } from './format.js';
import { run } from './runner.js';
import { langReady } from './downloads.js';
import { LANGS } from './langs.js';

// -> { results: [{ name, ok, code, input, expect, got, error }] } or { problem } or { broken: text, line }
export async function checkCode(item, code, onStatus = () => {}) {
  const results = item.tests.map(t => ({ ...t, ok: false, got: '', error: 'This test did not run.' }));
  for (const part of planTests(item.lang, code, item.tests)) {
    let stdout = '', stderr = '';
    const r = await run({ name: LANGS[item.lang].main, limit: 10, ...part.job }, e => {
      if (e.type === 'status') onStatus(e.text); else if (e.stream === 'stdout') stdout += e.text; else if (e.stream === 'stderr') stderr += e.text;
    });
    if (['offline', 'failed', 'stopped'].includes(r.outcome)) return { problem: r };
    const unreadable = item.lang === 'python' && (part.marked ? r.status === 9 : /^(SyntaxError|IndentationError|TabError)/m.test(stderr));
    if (r.outcome === 'compile' || unreadable) {
      const inTests = /^(Tests\.java|tests\.c(pp)?):/m.test(stderr) && !/^(Main\.java|main\.c(pp)?):\d+(:\d+)?: error/m.test(stderr);
      const at = part.marked && item.lang === 'python' ? Number(stderr.match(/File "main\.py", line (\d+)(?![^]*File "main\.py")/)?.[1] ?? 0) : r.line;
      return { broken: stderr, line: inTests ? 0 : at, hint: inTests ? 'The tests could not use your code. Keep the names, parameters and return types from the starter code.' : '' };
    }
    for (const t of readTests(part, stdout)) {
      const x = results[t.i];
      x.got = tidyOutput(t.got);
      x.error = r.outcome === 'timeout' ? 'Stopped after 10 seconds. Look for a loop that never ends.' : r.outcome === 'limit' ? 'It printed too much. Look for a loop that never ends.'
        : t.error || ((t.missing || t.cut || (!part.marked && r.status)) ? stderr.trim() || 'The program stopped before this test finished.' : '');
      x.ok = !x.error && sameOutput(t.got, x.expect);
    }
  }
  return { results };
}

// Typed answers can be right in ways nobody listed. If the language is on this phone, try the answer for real.
export async function tryAnswer(item, typed) {
  const source = item.type === 'blank' ? item.code : item.check, mark = item.type === 'blank' ? '____' : '@@';
  if (!source || !typed.trim() || !(LANGS[item.lang].online ? navigator.onLine : langReady(item.lang))) return null;
  let stdout = '';
  const r = await run({ lang: item.lang, name: LANGS[item.lang].main, limit: 5, code: wrap(source.split(mark).join(typed), item.lang) }, e => { if (e.stream === 'stdout') stdout += e.text; });
  if (['offline', 'failed', 'stopped'].includes(r.outcome)) return null;
  return r.outcome === 'ok' && sameOutput(stdout, item.output);
}
