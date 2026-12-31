// Workspace for exercises and coding problems: the task, an editor, tests, hints and the solution.
import { createEditor } from '../../lib/editor.js';
import { h, icon, clear, ask, toast } from '../dom.js';
import { find } from '../content.js';
import { LANGS } from '../langs.js';
import { state, save, countToday, dayKey, shiftDay } from '../store.js';
import { markdown, openButton } from '../text.js';
import { codePanel } from '../snippets.js';
import { checkCode } from '../check.js';
import { stop, isRunning, warm } from '../runner.js';
import { recordAnswer } from '../progress.js';
import { ensureLanguage } from './download.js';
import { describe } from '../console.js';
import { symbolKeys } from '../keys.js';
import { answerFromSolve } from './practice.js';
import { answerFromMock } from './mock.js';


const testDetails = t => [
  t.code ? h('div', {}, h('span', { class: 'soft' }, 'Test code'), h('pre', { class: 'mini' }, t.code)) : null,
  t.input ? h('div', {}, h('span', { class: 'soft' }, 'Program input'), h('pre', { class: 'mini' }, t.input.trimEnd())) : null,
  h('div', {}, h('span', { class: 'soft' }, 'Expected'), h('pre', { class: 'mini' }, t.expect || '(nothing)'))];

export async function render([id, from]) {
  const item = await find(id);
  if (!item?.tests) return { el: h('div', { class: 'page' }, h('header', { class: 'page-head' }, h('h1', {}, 'Problem not found')), h('a', { class: 'btn', href: '#/practice' }, 'Go to Practice')), title: 'Not found', tab: 'practice' };
  const mock = from === 'mock', back = item.lesson ? `#/lesson/${item.lesson}` : mock ? '#/mock' : state.session?.ids.includes(id) ? '#/session' : `#/question/${id}`;
  let tries = 0, sawSolution = false, code = state.drafts[id] ?? item.starter + '\n';
  warm(item.lang);

  const host = h('div', { class: 'editor-host' }), keys = h('div', { class: 'keys', role: 'toolbar', 'aria-label': 'Symbols' }), panel = h('div', { class: 'test-panel', role: 'status' }), checkBtn = h('button', { class: 'btn btn-go btn-run', onclick: check });
  const setButton = busy => clear(checkBtn, icon(busy ? 'stop' : 'check', 20), busy ? 'Stop' : 'Check');
  setButton(false);
  const tabs = h('div', { class: 'segments', role: 'group', 'aria-label': 'View' }, ['task', 'code'].map(v => h('button', { 'data-view': v, onclick: () => show(v) }, v === 'task' ? 'Task' : 'Code')));
  const show = v => { el.dataset.view = v; for (const b of tabs.children) b.setAttribute('aria-pressed', String(b.dataset.view === v)); if (v === 'code') editor.view.requestMeasure(); };

  // ---- Task side
  let hintsShown = 0;
  const hints = h('div', { class: 'stack-tight' }), solution = h('div', { class: 'stack-tight' });
  const drawHints = () => clear(hints, item.hints.slice(0, hintsShown).map((x, i) => h('div', { class: 'aside' }, h('h3', {}, `Hint ${i + 1}`), markdown(x, item))),
    hintsShown < item.hints.length ? h('button', { class: 'btn', onclick: () => { hintsShown++; drawHints(); } }, icon('bulb', 20), hintsShown ? 'Next hint' : 'Show a hint') : null);
  const drawSolution = () => clear(solution, sawSolution || state.solved[id]
    ? [h('h2', {}, 'Our solution'), codePanel(item.solution, item.lang, { actions: [openButton(item.solution, item.lang, { title: item.title })] }), item.explain ? markdown(item.explain, item) : null]
    : h('button', { class: 'btn', onclick: async () => { if (await ask({ title: 'Show the solution?', text: tries ? 'Reading it is fine. Try to write it again from memory afterwards.' : 'You will learn more if you try first, even if it does not work.', yes: 'Show solution' })) { sawSolution = true; drawSolution(); } } }, 'Show the solution'));
  drawHints(); drawSolution();
  const task = h('div', { class: 'solve-task' }, markdown(item.prompt, item), mock ? null : hints,
    h('details', {}, h('summary', {}, `What the tests check (${item.tests.length})`), item.tests.map(t => h('div', { class: 'other' }, h('strong', {}, t.name), testDetails(t)))),
    LANGS[item.lang].online ? h('p', { class: 'soft' }, 'Checking needs internet. Your code is sent to the Rust Playground when you press Check.') : null, mock ? null : solution,
    h('button', { class: 'btn btn-quiet-danger', onclick: async () => { if (await ask({ title: 'Start over?', text: 'Your code for this task is replaced by the starting code.', yes: 'Start over', danger: true })) { editor.replace(item.starter + '\n'); show('code'); } } }, 'Start over'));

  // ---- Checking
  async function check() {
    if (isRunning()) { stop(); return; }
    show('code'); editor.blur(); editor.mark(null);
    if (!LANGS[item.lang].online && !await ensureLanguage(item.lang, 'check')) return;
    setButton(true); tries++;
    clear(panel, h('p', { class: 'working' }, 'Checking\u2026')); el.classList.add('has-results');
    const r = await checkCode(item, code, s => clear(panel, h('p', { class: 'working' }, s + '\u2026')));
    setButton(false);
    if (r.problem) { const d = describe(r.problem, { lang: item.lang }); clear(panel, h('p', { class: 'result ' + d.tone }, d.text), d.hint ? h('p', { class: 'hint-text' }, d.hint) : null, r.problem.outcome === 'offline' ? h('p', { class: 'hint-text' }, 'Your code is saved. You can check it when you are online again.') : null); return; }
    if (r.broken != null) { clear(panel, h('p', { class: 'result bad' }, 'Your code does not run yet'), r.hint ? h('p', { class: 'hint-text' }, r.hint) : null, h('pre', { class: 'console-text stderr' }, r.broken), r.line ? h('button', { class: 'line-link', onclick: () => editor.mark(r.line) }, `Go to line ${r.line}`, icon('next', 16)) : null); if (r.line) editor.mark(r.line); return; }
    const good = r.results.filter(t => t.ok).length, all = good === r.results.length;
    clear(panel, h('p', { class: 'result ' + (all ? 'good' : 'bad') }, all ? 'All tests passed' : `${good} of ${r.results.length} tests passed`),
      all && !mock ? h('div', { class: 'button-row' }, h('a', { class: 'btn btn-go btn-small', href: back }, item.lesson ? 'Back to the lesson' : 'Continue'), h('button', { class: 'btn btn-small', onclick: () => { show('task'); solution.scrollIntoView(); } }, 'Compare with our solution')) : null,
      all && mock ? h('a', { class: 'btn btn-go btn-small', href: back }, 'Back to the interview') : null,
      r.results.map(t => h('details', { class: 'test', open: !t.ok && t === r.results.find(x => !x.ok) }, h('summary', {}, icon(t.ok ? 'check' : 'cross', 18), t.name), testDetails(t),
        t.ok ? null : h('div', {}, h('span', { class: 'soft' }, 'Your result'), h('pre', { class: 'mini' }, [t.got, t.error].filter(Boolean).join('\n') || '(nothing)')))));
    panel.scrollTop = 0;
    if (mock) { answerFromMock(id, { ok: all, given: `${good} of ${r.results.length} tests passed` }); return; }
    if (all && !state.solved[id]) {
      state.solved[id] = Date.now(); countToday('q');
      if (!item.lesson) { recordAnswer(state, id, !sawSolution, dayKey(), shiftDay); answerFromSolve(id, !sawSolution); }
      save(); drawSolution();
    }
  }

  const el = h('div', { class: 'ide solve', 'data-view': 'task' },
    h('header', { class: 'ide-head' }, h('a', { class: 'icon-btn', href: back, 'aria-label': 'Back' }, icon('back')), h('h1', { class: 'solve-title' }, item.title), h('span', { class: 'badge ' + item.lang }, LANGS[item.lang].badge)),
    task, h('div', { class: 'solve-code' }, host, keys, panel), h('div', { class: 'run-bar' }, tabs, checkBtn));
  const s = state.settings;
  const editor = createEditor({ parent: host, doc: code, lang: item.lang, wrap: s.wrap, suggest: s.suggest, onRun: check, onSave: () => toast('Saved.'), onChange: t => { code = t; state.drafts[id] = t; save(); } });
  clear(keys, symbolKeys(item.lang, editor, check, 'Check'));
  const reveal = () => requestAnimationFrame(() => editor.reveal());
  addEventListener('keyboard', reveal);
  show(state.drafts[id] ? 'code' : 'task');
  return { el, title: item.title, fill: true, tab: item.lesson ? 'learn' : 'practice', leave: () => { removeEventListener('keyboard', reveal); if (isRunning()) stop(); editor.destroy(); } };
}
