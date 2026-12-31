// Settings: offline languages, backup, appearance.
import { h, icon, ask, toast, giveFile, pickFiles, sheet, clear } from '../dom.js';
import { state, save, makeBackup, readBackup, restoreBackup, dayKey } from '../store.js';
import { LANGS, ORDER, PACKS } from '../langs.js';
import { download, megabytes, onDownloads, packExists, packInfo, removePack } from '../downloads.js';
import { applySettings } from '../app.js';
import { progressBar } from './download.js';

function languageRow(pack) {
  const info = packInfo(pack);
  const row = h('li', { class: 'row' });
  const buttons = {
    none: () => h('button', { class: 'btn btn-small btn-go', onclick: start }, 'Download'),
    failed: () => h('button', { class: 'btn btn-small btn-go', onclick: start }, 'Try again'),
    update: () => h('button', { class: 'btn btn-small btn-go', onclick: start }, 'Update'),
    ready: () => h('button', { class: 'btn btn-small', onclick: remove }, 'Remove'),
  };
  async function start() { try { await download(pack); toast(`${PACKS[pack].name} now works offline.`); } catch { /* shown in the row */ } }
  async function remove() {
    const also = pack === 'clang' && packInfo('cpp')?.state === 'ready' ? ' C++ needs it too, so C++ will stop working offline.' : '';
    if (await ask({ title: `Remove ${PACKS[pack].name}?`, text: `This frees ${megabytes(info.size)}. Your files and progress stay. You need internet to download it again.${also}`, yes: 'Remove', danger: true })) await removePack(pack);
  }
  let bar = null;
  const draw = () => {
    const now = packInfo(pack);
    const text = { none: 'Not downloaded', failed: now.message, update: 'Works offline. A newer version is available.', ready: 'Works offline' }[now.state];
    if (now.state === 'busy') {
      if (bar) { bar.update(); return; }
      bar = progressBar([pack]);
      clear(row, h('div', { class: 'row-main' }, h('strong', {}, PACKS[pack].name), bar.el));
    } else {
      bar = null;
      const extra = pack === 'cpp' ? ', plus the C download' : '';
      clear(row, h('div', { class: 'row-main' }, h('strong', {}, PACKS[pack].name), h('span', { class: 'soft' }, `${megabytes(now.size)}${extra}`), h('span', { class: now.state === 'failed' ? 'problem' : now.state === 'none' ? 'soft' : 'good' }, text)), buttons[now.state]());
    }
  };
  draw();
  return { row, draw };
}

const choice = (label, options, value, pick) => {
  const group = h('div', { class: 'segments', role: 'group', 'aria-label': label });
  for (const [v, text] of options) group.append(h('button', { 'aria-pressed': String(v === value), onclick: e => { for (const b of group.children) b.setAttribute('aria-pressed', 'false'); e.currentTarget.setAttribute('aria-pressed', 'true'); pick(v); } }, text));
  return h('div', { class: 'setting' }, h('span', {}, label), group);
};
const toggle = (label, value, pick) => h('label', { class: 'setting' }, h('span', {}, label), h('input', { type: 'checkbox', class: 'switch', checked: value, onchange: e => pick(e.target.checked) }));

async function restore() {
  const [file] = await pickFiles();
  if (!file) return;
  let data;
  try { data = readBackup(await file.text()); } catch (e) { toast(e.message); return; }
  const done = Object.values(data.state.lessons ?? {}).filter(l => l.done).length;
  const finish = async mode => { s.close(); await restoreBackup(data, mode); applySettings(); toast('Backup restored.'); };
  const s = sheet({
    title: 'Restore this backup?',
    body: h('div', { class: 'stack' },
      h('p', {}, `Saved ${new Date(data.saved).toLocaleString()}. It has ${done} finished lessons, ${Object.keys(data.state.questions ?? {}).length} answered questions and ${data.files?.length ?? 0} files.`),
      h('button', { class: 'btn btn-go', onclick: () => finish('merge') }, 'Combine with what is here'),
      h('p', { class: 'soft' }, 'Keeps the furthest progress from both.'),
      h('button', { class: 'btn btn-danger', onclick: () => finish('replace') }, 'Replace everything here'),
      h('p', { class: 'soft' }, 'Deletes the progress and files on this phone first.')),
  });
}

async function reset() {
  if (!await ask({ title: 'Erase progress?', text: 'This clears finished lessons, answers, streak and mock interviews on this phone. Your files stay. Export a backup first if you might want it back.', yes: 'Erase progress', danger: true })) return;
  for (const k of ['lessons', 'questions', 'days', 'solved', 'drafts']) state[k] = {};
  state.mocks = []; state.daily = state.session = state.mock = null; state.recent.lesson = null;
  save(true); toast('Progress erased.');
}

export async function render() {
  const rows = Object.keys(PACKS).filter(packExists).map(languageRow);
  const stop = onDownloads(() => rows.forEach(r => r.draw()));
  const space = h('p', { class: 'soft' });
  navigator.storage?.estimate?.().then(({ usage }) => { if (usage) space.textContent = `The app is using ${megabytes(usage)} on this phone.`; });
  const s = state.settings;
  const set = (k, v) => { s[k] = v; save(); applySettings(); dispatchEvent(new CustomEvent('settings')); };
  const el = h('div', { class: 'page' },
    h('header', { class: 'page-head' }, h('a', { class: 'icon-btn', href: '#/today', 'aria-label': 'Back' }, icon('back')), h('h1', {}, 'Settings')),
    h('section', {}, h('h2', {}, 'Languages you study'),
      h('p', { class: 'soft' }, 'Today and the daily set use these.'),
      h('div', { class: 'chips', role: 'group', 'aria-label': 'Languages you study' }, ORDER.map(id => h('button', { class: 'chip', 'aria-pressed': String(s.langs.includes(id)), onclick: e => { const on = !s.langs.includes(id); if (!on && s.langs.length === 1) { toast('Keep at least one language.'); return; } s.langs = ORDER.filter(l => (l === id ? on : s.langs.includes(l))); e.currentTarget.setAttribute('aria-pressed', String(on)); if (state.daily && !state.daily.done && state.session?.kind !== 'daily') state.daily = null; save(); } }, LANGS[id].name)))),
    h('section', {}, h('h2', {}, 'Languages on this phone'),
      h('ul', { class: 'rows' }, rows.map(r => r.row),
        h('li', { class: 'row' }, h('div', { class: 'row-main' }, h('strong', {}, 'Rust'), h('span', {}, 'Needs internet'), h('span', { class: 'soft' }, 'Rust programs run on the Rust Playground website. Your code is sent there only when you press Run or Check. Lessons and questions work offline.')))),
      space),
    h('section', {}, h('h2', {}, 'Backup'),
      h('p', {}, 'Your progress and files live only on this phone. Export a backup now and then, and keep it in Files or iCloud Drive.'),
      h('div', { class: 'stack' },
        h('button', { class: 'btn', onclick: async () => giveFile(`breakpoint-backup-${dayKey()}.json`, await makeBackup(), 'application/json') }, 'Export backup'),
        h('button', { class: 'btn', onclick: restore }, 'Import backup'))),
    h('section', {}, h('h2', {}, 'Appearance'),
      choice('Theme', [['auto', 'Auto'], ['light', 'Light'], ['dark', 'Dark']], s.theme, v => set('theme', v)),
      choice('Code size', [[13, 'S'], [15, 'M'], [17, 'L'], [20, 'XL']], s.codeSize, v => set('codeSize', v)),
      toggle('Wrap long lines in the editor', s.wrap, v => set('wrap', v)),
      toggle('Suggest words while typing', s.suggest, v => set('suggest', v))),
    h('section', {}, h('h2', {}, 'About'),
      h('p', {}, 'Breakpoint combines an editor, lessons and interview practice. It has no account, no ads and no tracking.'),
      h('details', {}, h('summary', {}, 'What each language can do here'), Object.values(LANGS).map(l => h('div', {}, h('h3', {}, l.name), h('ul', {}, l.notes.map(n => h('li', {}, n)))))),
      h('details', {}, h('summary', {}, 'Open source parts'), h('ul', {},
        h('li', {}, 'Pyodide (MPL 2.0) and CPython (PSF licence)'), h('li', {}, 'YoWASP Clang, LLVM (Apache 2.0) and wasi-libc'),
        h('li', {}, 'TeaVM and teavm-javac (Apache 2.0), OpenJDK javac (GPL 2 with Classpath Exception)'),
        h('li', {}, 'CodeMirror and Lezer (MIT)'), h('li', {}, 'Atkinson Hyperlegible fonts (SIL Open Font License)'))),
      h('button', { class: 'btn btn-quiet-danger', onclick: reset }, 'Erase progress')));
  return { el, title: 'Settings', tab: 'today', leave: stop };
}
