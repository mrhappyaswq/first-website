// Interview practice: choose questions, work through a set, browse single questions.
import { h, icon, clear, sheet, ask } from '../dom.js';
import { find, loadMany } from '../content.js';
import { LANGS, ORDER } from '../langs.js';
import { state, save, countToday, dayKey, shiftDay } from '../store.js';
import { DIFFICULTIES, TYPES } from '../format.js';
import { questionView, typeName } from '../question.js';
import { recordAnswer, dueIds, matches, freshFirst, dailySet, mix } from '../progress.js';

const filter = () => (state.settings.filter ??= { langs: [], topics: [], levels: [], types: [] });
const langsFor = f => (f.langs.length ? f.langs : state.settings.langs.length ? state.settings.langs : ORDER);

// ---- Starting a set
export function startSession(kind, title, ids) {
  state.session = { kind, title, ids, at: 0, results: {} };
  save(); location.hash = '#/session';
}
export async function startDaily() {
  const today = dayKey();
  if (state.daily?.day !== today) state.daily = { day: today, ids: dailySet(state, await loadMany(langsFor({ langs: [] })), today), done: false };
  if (state.session?.kind === 'daily' && state.session.day === today && !state.daily.done) { location.hash = '#/session'; return; }
  startSession('daily', 'Daily set', state.daily.ids);
  state.session.day = today; save();
}
export const startReview = () => startSession('review', 'Review', dueIds(state, dayKey()).slice(0, 20));

// ---- The Practice tab
const chips = (label, options, chosen, change) => h('div', { class: 'chips', role: 'group', 'aria-label': label }, options.map(([v, text]) => h('button', {
  class: 'chip', 'aria-pressed': String(chosen.includes(v)), onclick: e => { const i = chosen.indexOf(v); if (i < 0) chosen.push(v); else chosen.splice(i, 1); e.currentTarget.setAttribute('aria-pressed', String(i < 0)); save(); change(); },
}, text)));

export async function render() {
  const f = filter();
  const due = dueIds(state, dayKey()).length;
  const count = h('p', { class: 'soft', role: 'status' }), start = h('div', { class: 'button-row' }), list = h('div'), topicButton = h('button', { class: 'btn', onclick: topicSheet });
  let found = [], data = {}, shown = 0;
  async function update() {
    data = await loadMany(langsFor(f));
    const topics = new Set(Object.values(data).flatMap(d => d.topics));
    for (const t of [...f.topics]) if (!topics.has(t)) f.topics.splice(f.topics.indexOf(t), 1);
    found = Object.values(data).flatMap(d => d.questions).filter(matches({ ...f, langs: langsFor(f) }));
    topicButton.textContent = f.topics.length ? `Topics: ${f.topics.length === 1 ? f.topics[0] : f.topics.length + ' chosen'}` : 'All topics';
    const fresh = found.filter(x => !state.questions[x.id]).length;
    count.textContent = found.length ? `${found.length} questions match, ${fresh} you have not seen.` : 'No questions match. Remove a filter.';
    const go = n => h('button', { class: 'btn ' + (n === 10 ? 'btn-go' : ''), disabled: !found.length, onclick: () => startSession('custom', 'Practice', mix(freshFirst(state, found), n, x => x.type).map(x => x.id)) }, n === 10 ? 'Start 10 questions' : String(n));
    clear(start, go(10), found.length > 10 ? go(20) : null, found.length > 20 ? go(50) : null);
    shown = 0; clear(list); more();
  }
  function topicSheet() {
    const topics = [...new Set(Object.values(data).flatMap(d => d.topics))], questions = Object.values(data).flatMap(d => d.questions);
    sheet({ title: 'Topics', full: true, onClose: update, body: [h('p', { class: 'soft' }, 'Choose one or more. Choose none for all topics.'), chips('Topics', topics.map(t => [t, `${t} (${questions.filter(x => x.topic === t).length})`]), f.topics, () => {}), h('button', { class: 'btn btn-go', onclick: () => document.querySelector('.sheet [aria-label=Close]').click() }, 'Done')] });
  }
  const mark = x => { const q = state.questions[x.id]; return !q ? h('span', { class: 'dot', title: 'New' }) : h('span', { class: q.ok ? 'good' : 'bad' }, icon(q.ok ? 'check' : 'cross', 16)); };
  function more() {
    list.querySelector('.more')?.remove();
    const part = found.slice(shown, shown + 30); shown += part.length;
    let ul = list.querySelector('ul'); if (!ul) list.append(ul = h('ul', { class: 'question-list' }));
    for (const x of part) ul.append(h('li', {}, h('a', { class: 'question-row', href: `#/question/${x.id}` }, mark(x), h('span', { class: 'badge ' + x.lang }, LANGS[x.lang].badge), h('span', { class: 'row-main' }, h('strong', {}, x.title ?? x.topic), h('span', { class: 'soft' }, `${x.title ? x.topic : typeName(x)}, ${x.level}`)))));
    if (shown < found.length) list.append(h('button', { class: 'btn more', onclick: more }, 'Show more'));
  }
  const s = state.session, open = s && s.at < s.ids.length && s.kind !== 'daily';
  const el = h('div', { class: 'page' },
    h('header', { class: 'page-head' }, h('h1', {}, 'Practice')),
    open ? h('a', { class: 'here', href: '#/session' }, h('span', { class: 'here-mark' }, icon('play', 18)), h('span', { class: 'here-text' }, h('strong', {}, `Continue: ${s.title}`), h('span', {}, `Question ${s.at + 1} of ${s.ids.length}`))) : null,
    h('section', { class: 'stack' },
      h('button', { class: 'btn', disabled: !due, onclick: startReview }, due ? `Review ${due} missed question${due === 1 ? '' : 's'}` : 'Nothing to review today'),
      h('a', { class: 'btn', href: '#/mock' }, icon('clock', 20), state.mock ? 'Continue the mock interview' : 'Mock interview')),
    h('section', {}, h('h2', {}, 'Choose questions'),
      chips('Languages', ORDER.map(id => [id, LANGS[id].name]), f.langs, update),
      chips('Difficulty', DIFFICULTIES.map(d => [d, d[0].toUpperCase() + d.slice(1)]), f.levels, update),
      chips('Question types', Object.entries(TYPES), f.types, update), topicButton, count, start),
    h('section', {}, h('h2', {}, 'All matching questions'), list));
  await update();
  return { el, title: 'Practice', tab: 'practice' };
}

// ---- One question by itself
export async function renderQuestion([id]) {
  const item = await find(id);
  if (!item) return { el: h('div', { class: 'page' }, h('header', { class: 'page-head' }, h('h1', {}, 'Question not found')), h('a', { class: 'btn', href: '#/practice' }, 'Go to Practice')), title: 'Not found', tab: 'practice' };
  const view = questionView(item, { onAnswer: r => record(id, r), next: () => h('a', { class: 'btn btn-go', href: '#/practice' }, 'Done') });
  return { el: h('div', { class: 'page' }, h('header', { class: 'page-head' }, h('a', { class: 'icon-btn', href: '#/practice', 'aria-label': 'Back' }, icon('back'))), view), title: typeName(item), tab: 'practice', keepScroll: false };
}
function record(id, { ok, revised }) {
  if (revised) { const q = state.questions[id]; if (q) { q.right++; q.ok = true; q.hist[q.hist.length - 1] = 1; delete q.box; delete q.due; } } else { recordAnswer(state, id, ok, dayKey(), shiftDay); countToday('q'); }
  save();
}

// ---- Working through a set
export function answerFromSolve(id, ok) {
  const s = state.session;
  if (s?.ids[s.at] === id) { s.results[id] = ok; save(); }
}
export async function renderSession() {
  const s = state.session;
  if (!s) return render();
  if (s.at >= s.ids.length) return summary(s);
  const id = s.ids[s.at], item = await find(id);
  if (!item) { s.ids.splice(s.at, 1); save(); return renderSession(); }       // the question was removed in an update
  const forward = () => { s.at++; save(); if (s.at >= s.ids.length && s.kind === 'daily') state.daily.done = true; save(); dispatchEvent(new HashChangeEvent('hashchange')); };
  const nextButton = () => h('button', { class: 'btn btn-go', onclick: forward }, s.at + 1 < s.ids.length ? 'Next question' : 'See the result');
  const view = questionView(item, { onAnswer: r => { s.results[id] = r.ok; record(id, r); }, next: nextButton });
  if (item.type === 'code') view.querySelector('.action-bar').append(h('button', { class: 'btn ' + (s.results[id] != null ? 'btn-go' : ''), onclick: forward }, s.results[id] != null ? 'Next question' : 'Skip'));
  const el = h('div', { class: 'page session' },
    h('header', { class: 'session-head' }, h('button', { class: 'icon-btn', 'aria-label': 'Stop practising', onclick: async () => { if (s.at === 0 && !Object.keys(s.results).length) { state.session = null; save(); location.hash = '#/practice'; } else if (await ask({ title: 'Stop this set?', text: 'Your answers so far are saved. You can continue the set later.', yes: 'Stop for now', no: 'Keep going' })) location.hash = s.kind === 'daily' ? '#/today' : '#/practice'; } }, icon('close')),
      h('div', { class: 'progress', role: 'progressbar', 'aria-label': 'Progress', 'aria-valuemin': '0', 'aria-valuemax': String(s.ids.length), 'aria-valuenow': String(s.at) }, h('span', { style: { width: `${s.at / s.ids.length * 100}%` } })), h('span', { class: 'progress-text' }, `${s.at + 1} of ${s.ids.length}`)), view);
  return { el, title: s.title, tab: s.kind === 'daily' ? 'today' : 'practice', keepScroll: false };
}
async function summary(s) {
  const answered = s.ids.filter(id => s.results[id] != null), right = answered.filter(id => s.results[id]).length;
  const items = await Promise.all(s.ids.map(find));
  const missed = items.filter(x => x && s.results[x.id] === false);
  const close = to => { state.session = null; save(); location.hash = to; };
  const el = h('div', { class: 'page' },
    h('header', { class: 'page-head' }, h('h1', {}, s.title)),
    h('p', { class: 'score' }, `${right} of ${answered.length} right`),
    h('p', {}, !answered.length ? 'You skipped every question.' : right === answered.length ? 'Everything right. Harder questions are waiting in Practice.' : 'The questions you missed come back tomorrow, and then again after longer breaks.'),
    missed.length ? h('section', {}, h('h2', {}, 'Look at these again'), h('ul', { class: 'question-list' }, missed.map(x => h('li', {}, h('a', { class: 'question-row', href: `#/question/${x.id}` }, h('span', { class: 'bad' }, icon('cross', 16)), h('span', { class: 'badge ' + x.lang }, LANGS[x.lang].badge), h('span', { class: 'row-main' }, h('strong', {}, x.title ?? typeName(x)), h('span', { class: 'soft' }, `${x.topic}, ${x.level}`))))))) : null,
    h('section', { class: 'stack' }, h('button', { class: 'btn btn-go', onclick: () => close('#/today') }, 'Done'), h('button', { class: 'btn', onclick: () => close('#/practice') }, 'Practise more')));
  return { el, title: 'Result', tab: 'practice', keepScroll: false };
}
