// The output area under the editor, also used by lessons and coding problems.
import { h, icon, clear } from './dom.js';
import { LANGS } from './langs.js';

export function makeConsole() {
  const text = h('div', { class: 'console-text' });
  const foot = h('div', { class: 'console-foot' });
  const el = h('div', { class: 'console', role: 'log', 'aria-live': 'polite', tabindex: '0' }, text, foot);
  let last = null, stick = true;
  el.addEventListener('scroll', () => { stick = el.scrollHeight - el.scrollTop - el.clientHeight < 30; });
  const follow = () => { if (stick) el.scrollTop = el.scrollHeight; };
  return {
    el,
    clear() { clear(text); clear(foot); last = null; stick = true; },
    status(s) { clear(foot, h('span', { class: 'working' }, s + '\u2026')); follow(); },
    write(stream, s) {
      if (!last || last.dataset.stream !== stream) { last = h('span', { class: stream, 'data-stream': stream }); text.append(last); }
      last.append(s);
      follow();
    },
    finish(info, { line, onLine } = {}) {
      clear(foot, h('span', { class: 'result ' + info.tone }, info.text),
        line && onLine ? h('button', { class: 'line-link', onclick: () => onLine(line) }, `Go to line ${line}`, icon('next', 16)) : null,
        info.hint ? h('p', { class: 'hint-text' }, info.hint) : null,
        info.saved != null ? h('div', { class: 'saved-output' }, h('p', {}, 'Saved output from when this example was tested:'), h('pre', {}, info.saved)) : null);
      follow();
    },
  };
}

const seconds = ms => (ms < 1 ? 'less than 1 ms' : ms < 1000 ? `${Math.round(ms)} ms` : `${(ms / 1000).toFixed(1)} s`);

// Turns a run result into words.
export function describe(r, job = {}) {
  const lang = LANGS[job.lang]?.name ?? 'This language';
  const input = r.needsInput ? 'Your program asked for more input than there was. Add lines in the Input tab, then run again.' : '';
  switch (r.outcome) {
    case 'ok': return { tone: 'good', text: `Finished in ${seconds(r.ms ?? 0)}`, hint: r.hint };
    case 'error': return { tone: 'bad', text: r.message ?? `The program ended with an error${r.status > 1 ? ` (exit code ${r.status})` : ''}`, hint: input || r.hint };
    case 'compile': return { tone: 'bad', text: 'This did not compile', hint: r.hint };
    case 'stopped': return { tone: '', text: 'Stopped' };
    case 'timeout': return { tone: 'bad', text: 'Stopped: it ran too long', hint: 'Look for a loop that never ends.' };
    case 'limit': return { tone: 'bad', text: 'Stopped: it printed too much', hint: 'The app stops a program after 200,000 characters of output. Look for a loop that never ends.' };
    case 'offline': return { tone: 'bad', text: 'You are offline', hint: r.message, saved: job.expected };
    default: return { tone: 'bad', text: `${lang} could not run`, hint: r.message, saved: LANGS[job.lang]?.online ? job.expected : null };
  }
}
