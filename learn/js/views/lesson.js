// One lesson: explanation, example, common mistakes, quick quiz, exercise.
import { h, icon, clear, toast } from '../dom.js';
import { find, load } from '../content.js';
import { LANGS } from '../langs.js';
import { state, save, countToday, dayKey, shiftDay } from '../store.js';
import { markdown, openButton, outputBlock } from '../text.js';
import { codePanel, boardButton } from '../snippets.js';
import { questionView } from '../question.js';
import { recordAnswer } from '../progress.js';
import { run, stop, isRunning, warm } from '../runner.js';
import { ensureLanguage } from './download.js';
import { makeConsole, describe } from '../console.js';
import { langReady } from '../downloads.js';

// The example with its stored output. Run replaces the stored output with a live one.
export function example(l) {
  const box = h('div', {}, outputBlock(l.output ?? '', l.input ? 'Output with the input shown below' : 'Output'));
  const live = makeConsole();
  const runButton = boardButton('play', 'Run', async () => {
    if (isRunning()) { stop(); return; }
    if (!LANGS[l.lang].online && !langReady(l.lang) && !await ensureLanguage(l.lang)) return;
    clear(box, live.el); live.clear();
    runButton.replaceChildren(icon('stop', 18), 'Stop');
    const r = await run({ lang: l.lang, code: l.example, stdin: l.input ? l.input + '\n' : '', limit: 20 }, e => (e.type === 'status' ? live.status(e.text) : live.write(e.stream, e.text)));
    runButton.replaceChildren(icon('play', 18), 'Run again');
    live.finish(describe(r, { lang: l.lang, expected: l.output }));
  });
  return h('div', { class: 'stack-tight' }, codePanel(l.example, l.lang, { actions: [runButton, openButton(l.example, l.lang, { title: l.title, stdin: l.input ? l.input + '\n' : '', expected: LANGS[l.lang].online ? l.output : null })] }),
    l.input ? h('div', {}, outputBlock(l.input, 'Program input')) : null, box);
}

export async function render([id]) {
  const l = await find(id);
  if (!l || l.kind !== 'lesson') return { el: h('div', { class: 'page' }, h('header', { class: 'page-head' }, h('h1', {}, 'Lesson not found')), h('a', { class: 'btn', href: '#/learn' }, 'Back to all lessons')), title: 'Not found', tab: 'learn' };
  const { lessons } = await load(l.lang);
  const mine = state.lessons[l.id] ??= {};
  mine.opened ??= Date.now();
  state.recent.lesson = l.id; (state.recent.lessons ??= {})[l.lang] = l.id;
  save(); warm(l.lang);
  const next = lessons[lessons.indexOf(l) + 1];
  const end = h('div', { class: 'stack' });
  const drawEnd = () => {
    const passed = !!state.solved[l.exercise.id];
    clear(end, mine.done
      ? [h('p', { class: 'good' }, icon('check', 20), ' Lesson finished'), next ? h('a', { class: 'btn btn-go', href: `#/lesson/${next.id}` }, `Next: ${next.title}`) : h('a', { class: 'btn btn-go', href: `#/learn/${l.lang}` }, 'Back to all lessons')]
      : h('button', { class: 'btn ' + (passed ? 'btn-go' : ''), onclick: () => { mine.done = Date.now(); countToday('l'); drawEnd(); toast('Lesson finished.'); } }, passed ? 'Finish lesson' : 'Finish without the exercise'));
  };
  drawEnd();
  const quiz = l.quiz.map(x => questionView(x, {
    mode: 'lesson', onAnswer: ({ ok, revised }) => {
      (mine.quiz ??= {})[x.id] = ok;
      if (!revised) { countToday('q'); if (!ok) recordAnswer(state, x.id, ok, dayKey(), shiftDay); }
      save();
    },
  }));
  const done = !!state.solved[l.exercise.id];
  const el = h('div', { class: 'page lesson' },
    h('header', { class: 'page-head' }, h('a', { class: 'icon-btn', href: `#/learn/${l.lang}`, 'aria-label': 'All lessons' }, icon('back')), h('h1', {}, l.title)),
    h('p', { class: 'soft lesson-meta' }, h('span', { class: 'badge ' + l.lang }, LANGS[l.lang].badge), ` ${l.level[0].toUpperCase() + l.level.slice(1)}, about ${l.minutes} minutes`),
    markdown(l.explain, l),
    h('section', {}, h('h2', {}, 'Example'), example(l), l.note ? h('div', { class: 'aside' }, markdown(l.note, l)) : null, l.device ? h('p', { class: 'hint-text' }, `On this phone: ${l.device}`) : null),
    h('section', {}, h('h2', {}, 'Common mistakes'), markdown(l.mistakes, l)),
    h('section', {}, h('h2', {}, 'Quick quiz'), quiz),
    h('section', {}, h('h2', {}, 'Exercise'), h('div', { class: 'task-card' }, h('h3', {}, l.exercise.title), markdown(l.exercise.prompt, l), done ? h('p', { class: 'good' }, 'Solved.') : null,
      h('a', { class: 'btn btn-go', href: `#/solve/${l.exercise.id}` }, done ? 'Open it again' : 'Start the exercise'))),
    h('section', {}, end));
  return { el, title: l.title, tab: 'learn' };
}
