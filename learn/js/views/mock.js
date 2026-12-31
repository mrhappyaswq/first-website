// A timed mock interview: no feedback until the end, then a report.
import { h, icon, clear, ask } from '../dom.js';
import { find, load } from '../content.js';
import { LANGS, ORDER } from '../langs.js';
import { state, save, countToday, dayKey, shiftDay } from '../store.js';
import { questionView, typeName } from '../question.js';
import { mockSet, recordAnswer, MOCKS } from '../progress.js';

const LEVELS = [['all', 'Mixed', []], ['easier', 'Easy and medium', ['easy', 'medium']], ['harder', 'Medium and hard', ['medium', 'hard']]];
const pick = (label, options, value, set) => { const box = h('div', { class: 'chips', role: 'group', 'aria-label': label }, options.map(([v, text]) => h('button', { class: 'chip', 'aria-pressed': String(v === value), onclick: e => { for (const b of box.children) b.setAttribute('aria-pressed', 'false'); e.currentTarget.setAttribute('aria-pressed', 'true'); set(v); } }, text))); return box; };

export async function render([at]) {
  if (at != null && state.mocks[at]) return report(state.mocks[at], Number(at));
  if (state.mock) return state.mock.ends <= Date.now() ? finish() : interview();
  return setup();
}
function setup() {
  let lang = state.settings.langs[0] ?? 'python', minutes = 30, level = 'all';
  const about = h('p', { class: 'soft' });
  const tell = () => { const p = MOCKS[minutes]; about.textContent = `${p.quick} quick questions, ${p.concept} to explain out loud${p.code ? `, ${p.code} coding problem${p.code > 1 ? 's' : ''}` : ''}. You see the answers when the time is up or when you finish.`; };
  tell();
  const el = h('div', { class: 'page' },
    h('header', { class: 'page-head' }, h('a', { class: 'icon-btn', href: '#/practice', 'aria-label': 'Back' }, icon('back')), h('h1', {}, 'Mock interview')),
    h('section', {}, h('h2', {}, 'Language'), pick('Language', ORDER.map(id => [id, LANGS[id].name]), lang, v => { lang = v; })),
    h('section', {}, h('h2', {}, 'Length'), pick('Length', [[15, '15 minutes'], [30, '30 minutes'], [45, '45 minutes']], minutes, v => { minutes = v; tell(); }), about),
    h('section', {}, h('h2', {}, 'Difficulty'), pick('Difficulty', LEVELS, level, v => { level = v; })),
    h('section', { class: 'stack' }, h('button', { class: 'btn btn-go', onclick: async () => {
      const { questions } = await load(lang);
      state.mock = { lang, minutes, level, started: Date.now(), ends: Date.now() + minutes * 60_000, ids: mockSet(state, questions, minutes, LEVELS.find(l => l[0] === level)[2]), at: 0, answers: {} };
      save(true); again();
    } }, 'Start the clock')),
    state.mocks.length ? h('section', {}, h('h2', {}, 'Earlier interviews'), h('ul', { class: 'question-list' }, state.mocks.map((m, i) => h('li', {}, h('a', { class: 'question-row', href: `#/mock/${i}` }, h('span', { class: 'badge ' + m.lang }, LANGS[m.lang].badge), h('span', { class: 'row-main' }, h('strong', {}, `${m.right} of ${m.total} right`), h('span', { class: 'soft' }, `${new Date(m.at).toLocaleDateString()}, ${m.minutes} minutes`))))).reverse())) : null);
  return { el, title: 'Mock interview', tab: 'practice' };
}
const again = () => dispatchEvent(new HashChangeEvent('hashchange'));
const clock = ms => { const s = Math.max(0, Math.ceil(ms / 1000)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };

export function answerFromMock(id, answer) { if (state.mock?.ids.includes(id)) { state.mock.answers[id] = answer; save(); } }

async function interview() {
  const m = state.mock, item = await find(m.ids[m.at]);
  if (!item) { m.ids.splice(m.at, 1); save(); return m.ids.length ? interview() : finish(); }
  const time = h('span', { class: 'mock-time', role: 'timer' });
  const go = n => { m.at = n; save(); again(); };
  const strip = h('nav', { class: 'mock-strip', 'aria-label': 'Questions' });
  const drawStrip = () => clear(strip, m.ids.map((id, i) => h('button', { 'aria-current': i === m.at ? 'true' : null, class: m.answers[id] ? 'answered' : '', 'aria-label': `Question ${i + 1}${m.answers[id] ? ', answered' : ''}`, onclick: () => go(i) }, String(i + 1))));
  const forward = h('button', { class: 'btn', onclick: () => (m.at + 1 < m.ids.length ? go(m.at + 1) : end()) }, m.at + 1 < m.ids.length ? 'Next' : 'Finish');
  const end = async () => { const open = m.ids.filter(id => !m.answers[id]).length; if (await ask({ title: 'Finish the interview?', text: open ? `${open} question${open === 1 ? ' has' : 's have'} no answer yet. They count as missed.` : 'All questions are answered.', yes: 'Finish' })) { await finish(true); } };
  const old = m.answers[item.id];
  const view = questionView(item, { mode: 'mock', saved: old ? { given: old.given } : null, onAnswer: r => { m.answers[item.id] = r; save(); drawStrip(); forward.classList.add('btn-go'); } });
  if (old) view.querySelector('.question-head').append(h('p', { class: 'good' }, 'Answered. You can still change it.'));
  view.querySelector('.action-bar').append(forward);
  drawStrip();
  const tick = () => { const left = m.ends - Date.now(); time.textContent = clock(left); time.classList.toggle('bad', left < 60_000); if (left <= 0) { clearInterval(timer); finish(true); } };
  const timer = setInterval(tick, 500); tick();
  const el = h('div', { class: 'page session' }, h('header', { class: 'session-head' }, h('span', { class: 'soft' }, icon('clock', 20)), time, h('span', { class: 'grow' }), h('button', { class: 'btn btn-small', onclick: end }, 'Finish')), strip, view);
  return { el, title: 'Mock interview', tab: 'practice', keepScroll: false, leave: () => clearInterval(timer) };
}

async function finish(move = false) {
  const m = state.mock;
  if (!m) return setup();
  const results = m.ids.map(id => ({ id, ok: m.answers[id]?.ok ?? (m.answers[id] ? null : false), given: m.answers[id]?.given ?? null, answered: !!m.answers[id] }));
  for (const r of results) if (r.ok != null) { recordAnswer(state, r.id, r.ok, dayKey(), shiftDay); if (r.answered) countToday('q'); }
  state.mocks.push({ at: Date.now(), lang: m.lang, minutes: m.minutes, used: Math.min(Date.now(), m.ends) - m.started, results, total: results.length, right: results.filter(r => r.ok).length });
  state.mocks = state.mocks.slice(-30);
  state.mock = null; save(true);
  if (move) { location.hash = `#/mock/${state.mocks.length - 1}`; return null; }
  return report(state.mocks.at(-1), state.mocks.length - 1);
}

async function report(m) {
  const items = (await Promise.all(m.results.map(async r => ({ r, item: await find(r.id) })))).filter(x => x.item);
  const score = h('p', { class: 'score' }), hint = h('p', { class: 'soft' });
  const draw = () => { m.right = m.results.filter(r => r.ok).length; const open = m.results.filter(r => r.ok == null).length; score.textContent = `${m.right} of ${m.total} right`; hint.textContent = open ? `${open} answer${open === 1 ? '' : 's'} below still need${open === 1 ? 's' : ''} your own judgement.` : `Time used: ${clock(m.used)}.`; };
  draw();
  const topics = new Map();
  for (const { r, item } of items) { const t = topics.get(item.topic) ?? [0, 0]; t[1]++; if (r.ok) t[0]++; topics.set(item.topic, t); }
  const missed = [...topics].filter(([, [a, b]]) => a < b).map(([t]) => t);
  const el = h('div', { class: 'page' },
    h('header', { class: 'page-head' }, h('a', { class: 'icon-btn', href: '#/practice', 'aria-label': 'Back' }, icon('back')), h('h1', {}, 'Interview report')), score, hint,
    missed.length ? h('p', {}, h('strong', {}, 'Study next: '), missed.join(', '), '. Missed questions come back in Review.') : null,
    h('section', {}, items.map(({ r, item }, i) => {
      const box = h('details', { class: 'report-item' }, h('summary', {}, h('span', { class: r.ok ? 'good' : r.ok == null ? 'soft' : 'bad' }, icon(r.ok ? 'check' : r.ok == null ? 'more' : 'cross', 18)), h('span', { class: 'row-main' }, h('strong', {}, `${i + 1}. ${item.title ?? typeName(item)}`), h('span', { class: 'soft' }, `${item.topic}, ${item.level}${r.answered ? '' : ', no answer'}`))));
      box.addEventListener('toggle', () => { if (box.open && box.children.length === 1) box.append(questionView(item, { mode: 'review', saved: { given: r.given, ok: r.ok, reveal: true }, onAnswer: a => { if (r.ok == null) { r.ok = a.ok; recordAnswer(state, r.id, a.ok, dayKey(), shiftDay); countToday('q'); draw(); save(); } } }), item.type === 'code' && r.given ? h('p', {}, r.given) : ''); });
      return box;
    })),
    h('section', {}, h('a', { class: 'btn btn-go', href: '#/practice' }, 'Done')));
  return { el, title: 'Interview report', tab: 'practice' };
}
