// Home screen: where you left off, today's questions, your streak and what needs work.
import { h, icon } from '../dom.js';
import { loadMany } from '../content.js';
import { LANGS, ORDER } from '../langs.js';
import { state, save, dayKey, shiftDay, practised, streak } from '../store.js';
import { nextLesson, lessonDone, weakTopics, dueIds } from '../progress.js';
import { startDaily, startReview, startSession } from './practice.js';
import { freshFirst } from '../progress.js';

function choose() {                 // first visit
  const picked = new Set();
  const go = h('button', { class: 'btn btn-go', disabled: true, onclick: () => { state.settings.langs = ORDER.filter(l => picked.has(l)); state.settings.learnLang = state.settings.langs[0]; save(); document.getElementById('view').scrollTop = 0; dispatchEvent(new HashChangeEvent('hashchange')); } }, 'Start');
  return h('div', { class: 'page' }, h('header', { class: 'page-head' }, h('h1', {}, 'What do you want to learn?')),
    h('p', {}, 'Choose one or more. You can change this later in Settings, and every language stays available.'),
    h('ul', { class: 'pick-langs' }, ORDER.map(id => h('li', {}, h('button', { class: 'lang-pick', 'aria-pressed': 'false', onclick: e => { const on = !picked.has(id); if (on) picked.add(id); else picked.delete(id); e.currentTarget.setAttribute('aria-pressed', String(on)); go.disabled = !picked.size; } }, h('span', { class: 'badge ' + id }, LANGS[id].badge), h('strong', {}, LANGS[id].name), h('span', { class: 'soft' }, LANGS[id].online ? 'Running code needs internet' : 'Works offline'), icon('check', 20))))),
    h('p', { class: 'soft' }, 'New to programming? Python is a good first language.'), go);
}

export async function render() {
  const langs = state.settings.langs;
  if (!langs.length) return { el: choose(), title: 'Welcome' };
  const today = dayKey(), data = await loadMany(langs);
  const recent = state.recent.lesson, current = ORDER.find(l => state.recent.lessons?.[l] === recent && langs.includes(l)) ?? langs[0];
  const lesson = nextLesson(state, data[current].lessons, recent) ?? langs.map(l => nextLesson(state, data[l].lessons)).find(Boolean);
  const questions = Object.values(data).flatMap(d => d.questions);
  const weak = weakTopics(state, questions), due = dueIds(state, today).length, days = streak();
  const daily = state.daily?.day === today ? state.daily : null, s = state.session?.kind === 'daily' && state.session.day === today ? state.session : null;
  const monday = shiftDay(today, -((new Date().getDay() + 6) % 7));
  const week = Array.from({ length: 7 }, (_, i) => shiftDay(monday, i));
  const names = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
  const el = h('div', { class: 'page' },
    h('header', { class: 'page-head' }, h('h1', {}, 'Today'), h('a', { class: 'icon-btn', href: '#/settings', 'aria-label': 'Settings' }, icon('gear'))),
    lesson ? h('a', { class: 'here', href: `#/lesson/${lesson.id}` }, h('span', { class: 'here-mark' }, icon('play', 18)), h('span', { class: 'here-text' }, h('strong', {}, lesson.title), h('span', {}, `${state.lessons[lesson.id]?.opened ? 'Continue' : 'Next'} in ${LANGS[lesson.lang].name}, about ${lesson.minutes} minutes`)))
      : h('p', {}, 'You have finished every lesson in your languages. Practice keeps it fresh.'),
    h('section', { class: 'today-daily' }, h('h2', {}, 'Daily set'),
      daily?.done ? h('p', { class: 'good' }, icon('check', 20), ' Done for today. A new set comes tomorrow.')
        : [h('p', {}, '10 questions picked for you: missed ones that are due, weak topics, and something new.'), h('button', { class: 'btn btn-go', onclick: startDaily }, s ? `Continue at question ${s.at + 1}` : 'Start daily set')],
      due ? h('button', { class: 'btn', onclick: startReview }, `Review ${due} missed question${due === 1 ? '' : 's'}`) : null),
    h('section', {}, h('h2', {}, days ? `${days}-day streak` : 'No streak yet'),
      h('ol', { class: 'week' }, week.map((d, i) => h('li', { class: (practised(d) ? 'on' : '') + (d === today ? ' now' : ''), 'aria-label': `${names[i]}: ${practised(d) ? 'practised' : d > today ? 'still to come' : 'no practice'}` }, h('span', { 'aria-hidden': 'true' }, names[i][0])))),
      days ? null : h('p', { class: 'soft' }, 'Answer a question or finish a lesson to start one.')),
    h('section', {}, h('h2', {}, 'Weak topics'), weak.length ? h('ul', { class: 'weak' }, weak.map(w => h('li', {}, h('button', { onclick: () => startSession('custom', w.topic, freshFirst(state, questions.filter(x => x.lang === w.lang && x.topic === w.topic && x.type !== 'code')).slice(0, 10).map(x => x.id)) }, h('span', { class: 'breakpoint-dot', 'aria-hidden': 'true' }), h('span', { class: 'row-main' }, h('strong', {}, w.topic), h('span', { class: 'soft' }, `${LANGS[w.lang].name}, ${Math.round(w.rate * 100)}% right lately`)), h('span', { class: 'go-text' }, 'Practise')))))
      : h('p', { class: 'soft' }, 'They show up here once you have answered at least 3 questions on a topic.')),
    h('section', {}, h('h2', {}, 'Progress'), h('ul', { class: 'bars' }, langs.map(l => { const d = data[l], done = d.lessons.filter(x => lessonDone(state, x.id)).length, seen = d.questions.filter(x => state.questions[x.id]).length; return h('li', {}, h('a', { href: `#/learn/${l}` }, h('span', { class: 'badge ' + l }, LANGS[l].badge), h('span', { class: 'row-main' }, h('strong', {}, LANGS[l].name), h('span', { class: 'progress' }, h('span', { style: { width: `${d.lessons.length ? done / d.lessons.length * 100 : 0}%` } })), h('span', { class: 'soft' }, `${done} of ${d.lessons.length} lessons, ${seen} of ${d.questions.length} questions`)))); }))));
  return { el, title: 'Today' };
}
