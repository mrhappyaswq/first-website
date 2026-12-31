// One question on screen: shows it, takes the answer, explains the result.
import { h, icon, clear } from './dom.js';
import { codePanel } from './snippets.js';
import { markdown, phrase, openButton, outputBlock } from './text.js';
import { isAccepted, sameAnswer, TYPES } from './format.js';
import { tryAnswer } from './check.js';
import { shuffle } from './progress.js';
import { LANGS } from './langs.js';
import { langReady } from './downloads.js';
import { state } from './store.js';

export const typeName = item => (item.type === 'compiles' && item.lang === 'python' ? 'Does this run?' : TYPES[item.type]);
const yesFirst = list => list.sort((a, b) => /^yes\b/i.test(b.text) - /^yes\b/i.test(a.text));

// mode: practice (explain at once), lesson (the same, inside a lesson), mock (no feedback)
// onAnswer({ ok, given }) is called when the answer counts. For mock, ok is null when you have to judge it yourself later.
export function questionView(item, { mode = 'practice', onAnswer, next, saved } = {}) {
  const output = item.type === 'output', title = item.id;
  let given = saved?.given ?? null, closed = false;
  const area = h('div', { class: 'answer-area' }), result = h('div', { class: 'result-area', 'aria-live': 'polite' }), bar = h('div', { class: 'action-bar' });
  const main = h('button', { class: 'btn btn-go', disabled: true, onclick: () => submit() }, mode === 'mock' ? 'Save answer' : 'Check');
  const ready = on => { main.disabled = !on; };

  // ---- The code above the answers
  let board = null, picked = null;
  const drawBoard = (code = item.code) => {
    const panel = codePanel(code, item.lang, {
      actions: [openButton(item.type === 'blank' && !closed ? code : code, item.lang, { title, stdin: item.input ?? '', expected: LANGS[item.lang].online ? item.output ?? (output && !item.outcome ? item.choices.find(c => c.right).text : null) : null })],
      onLine: item.type === 'bug' && !closed ? n => { picked = given = n; mark(); ready(true); } : null,
    });
    if (board) board.replaceWith(panel);
    board = panel;
  };
  const mark = () => board.querySelectorAll('.line').forEach((l, i) => {
    l.classList.toggle('breakpoint', i + 1 === picked);
    l.classList.toggle('right-line', closed && item.buglines.includes(i + 1));
    l.querySelector('.gutter').setAttribute?.('aria-pressed', String(i + 1 === picked));
  });
  if (item.code) drawBoard();

  // ---- The answer
  const options = item.choices && (saved?.order ? saved.order.map(i => item.choices[i]) : yesFirst(shuffle(item.choices)));
  let field = null;
  if (options) {
    const list = h('div', { class: 'choices', role: 'radiogroup', 'aria-label': 'Answers' }, options.map((c, i) => h('button', {
      class: 'choice' + (output ? ' mono' : ''), role: 'radio', 'aria-checked': 'false',
      onclick: () => { if (closed) return; given = item.choices.indexOf(c); [...list.children].forEach((b, j) => b.setAttribute('aria-checked', String(i === j))); ready(true); },
    }, h('span', { class: 'pad', 'aria-hidden': 'true' }), h('span', { class: 'choice-text' }, output ? c.text : phrase(c.text)))));
    area.append(list);
  } else if (item.type === 'blank' || item.type === 'recall') {
    field = h('input', { class: 'field mono', placeholder: item.type === 'blank' ? 'What goes in the blank?' : 'Type the code', autocapitalize: 'off', autocorrect: 'off', autocomplete: 'off', spellcheck: 'false', 'aria-label': 'Your answer', oninput: () => { given = field.value; ready(!!field.value.trim()); }, onkeydown: e => { if (e.key === 'Enter' && given?.trim()) { field.blur(); submit(); } } });
    if (given) field.value = given;
    area.append(field);
  } else if (item.type === 'bug') area.append(h('p', { class: 'soft' }, 'Tap the line that has the bug.'));
  else if (item.type === 'concept') {
    area.append(h('p', { class: 'soft' }, 'Say your answer out loud, as you would in an interview. Then compare.'));
    main.textContent = mode === 'mock' ? 'I have answered' : 'Show an answer'; ready(true);
  } else if (item.type === 'code') {
    const passed = state.solved?.[item.id];
    area.append(h('a', { class: 'btn btn-go', href: `#/solve/${item.id}${mode === 'mock' ? '/mock' : ''}` }, passed ? 'Open it again' : 'Solve it'));
    if (passed && mode !== 'mock') area.append(h('p', { class: 'good' }, 'Solved.'));
    main.hidden = true;
  }

  // ---- Checking
  async function submit() {
    if (closed) return;
    if (mode === 'mock') {
      const ok = item.type === 'concept' ? null : options ? item.choices[given].right : item.type === 'bug' ? item.buglines.includes(given) : isAccepted(item, given) || !!(langReady(item.lang) && !LANGS[item.lang].online && await tryAnswer(item, given));
      onAnswer?.({ ok, given }); main.textContent = 'Saved';
      return;
    }
    if (item.type === 'concept') { showConcept(); return; }
    let ok, note = '';
    if (options) ok = item.choices[given].right;
    else if (item.type === 'bug') ok = item.buglines.includes(given);
    else {
      ok = isAccepted(item, given);
      const known = item.wrong?.some(w => sameAnswer(w.text, given, item.lang));
      if (!ok && !known && !LANGS[item.lang].online && langReady(item.lang)) {
        main.disabled = true; main.textContent = 'Trying your answer\u2026';
        ok = !!await tryAnswer(item, given);
        if (ok) note = 'Yours is written differently from ours, but it gives the same result.';
      }
    }
    finish(ok, note);
  }

  function finish(ok, note) {
    closed = true;
    main.remove();
    if (options) [...area.querySelectorAll('.choice')].forEach((b, i) => { const c = options[i]; b.classList.toggle('is-right', c.right); b.classList.toggle('is-wrong', !c.right && item.choices.indexOf(c) === given); b.disabled = true; });
    if (field) field.disabled = true;
    if (item.type === 'bug') { drawBoard(); mark(); area.replaceChildren(); }
    if (item.type === 'blank') drawBoard(item.code.replace('____', ok && !options ? given : item.accept?.[0] ?? item.choices.find(c => c.right).text));
    explain(ok, note);
    onAnswer?.({ ok, given });
    if (next) bar.append(next(ok));
    result.scrollIntoView({ block: 'nearest', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  }

  function explain(ok, note = '') {
    const chosen = options && given != null ? item.choices[given] : null;
    const typed = String(given ?? ''), typedWrong = !ok && (item.wrong?.find(w => sameAnswer(w.text, typed, item.lang, true)) ?? item.wrong?.find(w => sameAnswer(w.text, typed, item.lang)));
    const others = options ? options.filter(c => !c.right && c !== chosen) : (item.wrong ?? []).filter(w => w !== typedWrong);
    const show = c => (output ? h('pre', { class: 'mini' }, c.text) : options ? h('div', { class: 'other-text' }, phrase(c.text)) : h('pre', { class: 'mini' }, c.text));
    clear(result,
      h('p', { class: 'verdict ' + (ok ? 'good' : 'bad') }, icon(ok ? 'check' : 'cross', 22), ok ? 'Correct' : 'Not quite'),
      note ? h('p', {}, note) : null,
      !ok && chosen ? h('div', { class: 'why-mine' }, h('h3', {}, 'About your answer'), markdown(chosen.why, item)) : null,
      typedWrong ? h('div', { class: 'why-mine' }, h('h3', {}, 'About your answer'), markdown(typedWrong.why, item)) : null,
      !ok && item.type === 'bug' ? h('p', {}, `The bug is in line ${item.buglines.join(' or ')}.`) : null,
      item.accept && !options ? h('div', {}, h('h3', {}, item.accept.length > 1 ? 'Accepted answers' : 'Answer'), item.accept.slice(0, 4).map(a => h('pre', { class: 'mini' }, a))) : null,
      !ok && field && !typedWrong && LANGS[item.lang].online ? tryOnline() : null,
      h('div', {}, h('h3', {}, 'Why'), markdown(item.explain, item)),
      item.type === 'bug' ? h('div', {}, h('h3', {}, 'Fixed program'), codePanel(item.fixed, item.lang, { actions: [openButton(item.fixed, item.lang, { title, stdin: item.input ?? '' })] }), outputBlock(item.output)) : null,
      others.length ? h('details', { open: true }, h('summary', {}, options ? 'Why the other answers are wrong' : 'Common wrong answers'), others.map(c => h('div', { class: 'other' }, show(c), markdown(c.why, item)))) : null,
      item.device ? h('p', { class: 'hint-text' }, `On this phone: ${item.device}`) : null);
  }
  const tryOnline = () => {
    const box = h('div', {}, h('button', { class: 'btn btn-small', onclick: async e => {
      e.currentTarget.disabled = true; e.currentTarget.textContent = 'Asking the Rust Playground\u2026';
      const works = await tryAnswer(item, given);
      clear(box, h('p', {}, works == null ? 'The Rust Playground could not be reached. This needs internet.' : works ? 'It works. Your answer is written differently from ours, but it gives the same result, so it counts as correct.' : 'It does not give the expected result.'));
      if (works) { clear(result.querySelector('.verdict'), icon('check', 22), 'Correct'); result.querySelector('.verdict').className = 'verdict good'; onAnswer?.({ ok: true, given, revised: true }); }
    } }, 'Check my answer by running it (needs internet)'));
    return box;
  };

  function showConcept() {
    main.remove();
    clear(result, h('div', {}, h('h3', {}, 'A good answer'), markdown(item.answer, item)),
      h('div', {}, h('h3', {}, 'Did you mention'), h('ul', { class: 'points' }, item.points.map(p => h('li', {}, h('label', {}, h('input', { type: 'checkbox' }), h('span', {}, phrase(p))))))));
    const judge = (text, ok, cls) => h('button', { class: 'btn ' + cls, onclick: () => {
      bar.replaceChildren(); closed = true;
      result.append(h('div', {}, h('h3', {}, 'How to approach it'), markdown(item.explain, item)),
        h('details', { open: true }, h('summary', {}, 'Weak answers'), item.wrong.map(w => h('div', { class: 'other' }, h('div', { class: 'other-text' }, phrase(w.text)), markdown(w.why, item)))));
      onAnswer?.({ ok, given: null });
      if (next) bar.append(next(ok));
    } }, text);
    bar.replaceChildren(judge('I missed something', false, ''), judge('I had it', true, 'btn-go'));
    result.scrollIntoView({ block: 'start', behavior: 'smooth' });
  }

  bar.append(main);
  const el = h('article', { class: `question ${mode}` },
    h('header', { class: 'question-head' }, h('h2', {}, typeName(item)), mode === 'lesson' ? null : h('p', { class: 'soft' }, h('span', { class: 'badge ' + item.lang }, LANGS[item.lang].badge), ` ${item.topic}, ${item.level}`)),
    item.title ? h('h3', { class: 'question-title' }, item.title) : null, markdown(item.prompt, item), board, area, result, bar);
  if (saved?.reveal) {          // the report after a mock interview
    closed = true; main.remove();
    if (options && given != null) [...area.querySelectorAll('.choice')].forEach((b, i) => { b.classList.toggle('is-right', options[i].right); b.classList.toggle('is-wrong', !options[i].right && item.choices.indexOf(options[i]) === given); b.disabled = true; });
    if (item.type === 'bug') { picked = given; drawBoard(); mark(); }
    if (item.type === 'concept') { closed = false; showConcept(); } else if (item.type !== 'code') explain(saved.ok);
  }
  return el;
}
