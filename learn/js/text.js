// Turns the small markdown used in lessons into page elements. Code gets highlighting and an "Open in IDE" button.
import { h } from './dom.js';
import { codePanel, boardButton } from './snippets.js';
import { wrap } from './harness.js';
import { openSnippet } from './views/code.js';

export function inline(text) {
  const out = [];
  for (const [i, part] of text.split(/`([^`]+)`/).entries()) {
    if (i % 2) { out.push(h('code', {}, part)); continue; }
    let at = 0;
    for (const m of part.matchAll(/\*\*(\S(?:[^*]*\S)?)\*\*|(^|[\s(])\*(\S(?:[^*]*\S)?)\*(?=[\s).,:;!?]|$)/g)) {
      out.push(part.slice(at, m.index) + (m[2] ?? ''));
      out.push(m[1] != null ? h('strong', {}, inline(m[1])) : h('em', {}, m[3]));
      at = m.index + m[0].length;
    }
    out.push(part.slice(at));
  }
  return out.filter(x => x !== '');
}
// Bold text may contain code: **`x`** arrives here split around the backticks, so join it first.
const rich = text => {
  const out = [];
  let rest = text, m;
  while ((m = rest.match(/\*\*((?:`[^`]*`|[^*`])+)\*\*/))) { out.push(...inline(rest.slice(0, m.index)), h('strong', {}, inline(m[1]))); rest = rest.slice(m.index + m[0].length); }
  return [...out, ...inline(rest)];
};

export const outputBlock = (text, label = 'Output') => h('figure', { class: 'output' }, h('figcaption', {}, label), h('pre', {}, text === '' ? h('em', {}, 'nothing') : text));
export const openButton = (code, lang, extra = {}) => boardButton('open', 'Open in IDE', () => openSnippet({ code: wrap(code, lang), lang, ...extra }));

export function markdown(text, { lang, title } = {}) {
  const lines = (text ?? '').split('\n'), out = [];
  let i = 0;
  const isBlock = l => /^(```|### |[-*] |\d+\. |\|)/.test(l);
  while (i < lines.length) {
    const line = lines[i];
    if (!line.trim()) { i++; continue; }
    if (line.startsWith('```')) {
      const kind = line.slice(3).trim(), body = [];
      for (i++; i < lines.length && !lines[i].startsWith('```'); i++) body.push(lines[i]);
      i++;
      const code = body.join('\n');
      if (kind === 'text') out.push(h('pre', { class: 'plain', tabindex: '0' }, code));
      else if (kind === 'output') out.push(outputBlock(code));
      else out.push(codePanel(code, lang, { actions: [kind ? h('span', { class: 'board-note' }, kind === 'ub' ? 'Undefined behavior' : 'This gives an error') : null, openButton(code, lang, { title })] }));
    } else if (line.startsWith('### ')) { out.push(h('h3', {}, rich(line.slice(4)))); i++; } else if (/^([-*]|\d+\.) /.test(line)) {
      const ordered = /^\d/.test(line), items = [];
      while (i < lines.length && (/^([-*]|\d+\.) /.test(lines[i]) || (/^\s{2,}\S/.test(lines[i]) && items.length))) {
        if (/^\s/.test(lines[i])) items[items.length - 1] += ' ' + lines[i].trim(); else items.push(lines[i].replace(/^([-*]|\d+\.) /, ''));
        i++;
      }
      out.push(h(ordered ? 'ol' : 'ul', { class: 'list' }, items.map(x => h('li', {}, rich(x)))));
    } else if (line.startsWith('|')) {
      const rows = [];
      for (; i < lines.length && lines[i].startsWith('|'); i++) if (!/^\|[\s:|-]+\|?$/.test(lines[i])) rows.push(lines[i].replace(/^\||\|\s*$/g, '').split(/(?<!\\)\|/).map(c => c.replace(/\\\|/g, '|').trim()));
      const [head, ...rest] = rows;
      out.push(h('div', { class: 'table-scroll', tabindex: '0' }, h('table', {}, h('thead', {}, h('tr', {}, head.map(c => h('th', {}, rich(c))))), h('tbody', {}, rest.map(r => h('tr', {}, r.map(c => h('td', {}, rich(c)))))))));
    } else {
      const para = [line];
      for (i++; i < lines.length && lines[i].trim() && !isBlock(lines[i]); i++) para.push(lines[i]);
      out.push(h('p', {}, rich(para.join(' '))));
    }
  }
  return h('div', { class: 'prose' }, out);
}
export const phrase = text => rich(text.replace(/\n/g, ' '));
