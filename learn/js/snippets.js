// Read-only code panels with highlighting, line numbers and an "Open in IDE" button.
import { highlightLines } from '../lib/editor.js';
import { h, icon } from './dom.js';

export function codePanel(code, lang, { actions = [], label, onLine, wrap = false } = {}) {
  const lines = highlightLines(code.replace(/\n+$/, ''), lang);
  const list = h('ol', { class: 'code-lines' + (wrap ? ' wrap' : '') });
  lines.forEach((parts, i) => {
    const text = h('code', {}, parts.map(([t, cls]) => (cls ? h('span', { class: cls }, t) : t)));
    if (!parts.length) text.append('\u200b');
    const n = i + 1;
    list.append(onLine
      ? h('li', { class: 'line pick' }, h('button', { class: 'gutter', 'aria-label': `Line ${n}`, 'aria-pressed': 'false', onclick: () => onLine(n) }, String(n)), h('span', { class: 'src', onclick: () => onLine(n) }, text))
      : h('li', { class: 'line' }, h('span', { class: 'gutter', 'aria-hidden': 'true' }, String(n)), h('span', { class: 'src' }, text)));
  });
  return h('figure', { class: 'board', 'aria-label': label ?? 'Code' },
    h('div', { class: 'code-scroll', tabindex: '0' }, list),
    actions.length ? h('figcaption', { class: 'board-actions' }, actions) : null);
}
export const boardButton = (name, text, onclick, extra = '') => h('button', { class: 'board-btn ' + extra, onclick }, icon(name, 18), h('span', {}, text));
