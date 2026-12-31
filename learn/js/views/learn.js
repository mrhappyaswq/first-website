// The lesson list. It looks like a program listing: one line per lesson, gold marks the line you are on.
import { h, icon } from '../dom.js';
import { load } from '../content.js';
import { LANGS, ORDER } from '../langs.js';
import { state, save } from '../store.js';
import { LEVELS } from '../format.js';
import { lessonDone, nextLesson } from '../progress.js';

const NAMES = { beginner: 'Beginner', intermediate: 'Intermediate', advanced: 'Advanced', expert: 'Expert' };

export async function render([chosen]) {
  const lang = ORDER.includes(chosen) ? chosen : state.settings.learnLang ?? state.settings.langs[0] ?? 'python';
  if (state.settings.learnLang !== lang) { state.settings.learnLang = lang; save(); }
  const { lessons } = await load(lang);
  const next = nextLesson(state, lessons, state.recent.lessons?.[lang]);
  let line = 0;
  const row = l => {
    line++;
    const done = lessonDone(state, l.id), here = l === next;
    return h('li', {}, h('a', { class: 'listing-row' + (here ? ' is-here' : '') + (done ? ' is-done' : ''), href: `#/lesson/${l.id}` },
      h('span', { class: 'listing-gutter' }, here ? icon('play', 16) : done ? icon('check', 18) : String(line)),
      h('span', { class: 'listing-text' }, h('strong', {}, l.title), h('span', {}, l.summary)),
      done ? h('span', { class: 'sr' }, 'Finished') : null));
  };
  const el = h('div', { class: 'page' },
    h('header', { class: 'page-head' }, h('h1', {}, 'Learn')),
    h('nav', { class: 'segments wide', 'aria-label': 'Language' }, ORDER.map(id => h('a', { href: `#/learn/${id}`, 'aria-current': id === lang ? 'true' : null }, LANGS[id].name))),
    LEVELS.map(level => {
      const own = lessons.filter(l => l.level === level);
      if (!own.length) return null;
      const done = own.filter(l => lessonDone(state, l.id)).length;
      return h('section', { class: 'level' }, h('div', { class: 'level-head' }, h('h2', {}, NAMES[level]), h('span', { class: 'soft' }, done === own.length ? 'All done' : `${done} of ${own.length} done`)), h('ol', { class: 'listing' }, own.map(row)));
    }));
  return { el, title: 'Learn', tab: 'learn', shown: () => { if (!chosen || chosen !== lang) history.replaceState(null, '', `#/learn/${lang}`); } };
}
