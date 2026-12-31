// The IDE: files, editor, symbol keys, program input and console.
import { createEditor } from '../../lib/editor.js';
import { h, icon, sheet, ask, askText, toast, giveFile, pickFiles, clear, closeSheet } from '../dom.js';
import { state, save, files, countToday } from '../store.js';
import { LANGS, ORDER, langOf } from '../langs.js';
import { run, stop, isRunning, warm, canRun } from '../runner.js';
import { langReady, packExists } from '../downloads.js';
import { ensureLanguage } from './download.js';
import { makeConsole, describe } from '../console.js';
import { makeZip } from '../zip.js';

const KEYS = {
  python: ': ( ) [ ] " \' = _ , . # { } + - * / % < > ! \\ @ & |',
  java: '; ( ) { } [ ] " \' = < > . , + - * / % ! & | _ : ? @ \\',
  cpp: '; ( ) { } [ ] < > " \' = & * : , . + - / % ! | _ # ? ~ ^ \\',
  c: '; ( ) { } [ ] " \' = * & < > , . + - / % ! | _ # : ? ~ ^ \\',
  rust: '; ( ) { } & : < > " \' = ! , . | _ # [ ] * + - / % ? \\',
};

let ui = null;            // built once, then kept so the editor remembers its place
let file = null;          // the open file. file.scratch means it is a snippet that has not been edited yet
let pending = null;       // the file that still has to be saved, and its timer

export const runnable = () => ORDER.filter(id => canRun(id) && LANGS[id].packs.every(packExists));

// Saves at most 300 ms after a change, and at once when you switch files or leave the app.
function keep() {
  if (pending && pending.file !== file) flush();
  pending ??= { file, timer: setTimeout(flush, 300) };
}
async function flush() {
  const job = pending;
  if (!job) return;
  clearTimeout(job.timer); pending = null;
  const f = job.file;
  if (f.scratch) { delete f.scratch; f.name = await files.freeName(f.name); if (f === file) drawHead(); }
  f.updated = Date.now();
  if (f === file) state.recent.file = f.id;
  await files.put(f);
  save();
}
const saveNow = () => { keep(); return flush(); };
addEventListener('pagehide', flush);
document.addEventListener('visibilitychange', () => { if (document.hidden) flush(); });

function open(next) {
  flush();
  if (isRunning()) stop();
  file = next;
  ui.editor.set(file.code, file.lang);
  ui.input.value = file.stdin ?? '';
  ui.console.clear();
  if (!file.scratch) { state.recent.file = file.id; }
  state.settings.lastLang = file.lang;
  save();
  drawHead(); drawKeys(); drawInput(); showPanel('output');
  warm(file.lang);
}

// Opens code from a lesson or question. It becomes a saved file only if you change it.
export function openSnippet({ code, lang, title = 'snippet', stdin = '', expected = null }) {
  const stem = title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'snippet';
  const next = files.make(`${stem}.${LANGS[lang].ext}`, lang, code.replace(/\n*$/, '\n'), { stdin, expected, scratch: true });
  if (ui) open(next); else file = next;
  location.hash = '#/code';
}

function drawHead() {
  clear(ui.name, h('span', { class: 'badge ' + file.lang }, LANGS[file.lang].badge), h('span', { class: 'file-name' }, file.name), icon('down', 18));
}
function drawKeys() {
  const key = (label, act, extra = {}) => h('button', { class: 'key', onmousedown: e => e.preventDefault(), onclick: act, ...extra }, label);
  const cmd = (name, ic, label) => key(icon(ic, 20), () => ui.editor.command(name), { 'aria-label': label });
  clear(ui.keys,
    h('div', { class: 'keys-scroll' }, cmd('indent', 'tab', 'Indent'), cmd('left', 'left', 'Move left'), cmd('right', 'right', 'Move right'),
      KEYS[file.lang].split(' ').map(k => key(k, () => { ui.editor.type(k); })), cmd('undo', 'undo', 'Undo'), cmd('redo', 'redo', 'Redo')),
    key(icon('keyboard', 22), () => ui.editor.blur(), { class: 'key key-fixed', 'aria-label': 'Hide keyboard' }),
    key(icon('play', 20), () => { ui.editor.blur(); toggleRun(); }, { class: 'key key-fixed key-run', 'aria-label': 'Run' }));
}
function drawInput() {
  const online = LANGS[file.lang].online;
  ui.input.disabled = online;
  ui.inputNote.textContent = online
    ? 'The Rust Playground does not accept program input, so this box is off for Rust. Put test values in the code instead.'
    : 'Type what your program should read, one answer per line. It is handed over when the program asks.';
}
function showPanel(which) {
  ui.root.dataset.panel = which;
  for (const b of ui.tabs.children) b.setAttribute('aria-pressed', String(b.dataset.panel === which));
}
function drawRun(running) {
  ui.run.classList.toggle('btn-stop', running); ui.run.classList.toggle('btn-go', !running);
  clear(ui.run, icon(running ? 'stop' : 'play', 20), running ? 'Stop' : 'Run');
}

async function toggleRun() {
  if (isRunning()) { stop(); return; }
  showPanel('output');
  const job = file, lang = LANGS[job.lang];
  if (!lang.online && !langReady(job.lang) && !await ensureLanguage(job.lang)) return;
  ui.editor.mark(null);
  ui.console.clear();
  drawRun(true);
  countToday('r');
  const others = Object.fromEntries((await files.list()).filter(f => f.id !== job.id && f.lang === job.lang).map(f => [f.name, f.code]));
  const result = await run({ lang: job.lang, code: job.code, stdin: job.stdin ?? '', name: job.name, files: others }, e => {
    if (e.type === 'status') ui.console.status(e.text); else ui.console.write(e.stream, e.text);
  });
  if (file !== job) { drawRun(isRunning()); return; }
  drawRun(false);
  ui.console.finish(describe(result, job), { line: result.line, onLine: n => { ui.editor.mark(n); } });
  if (result.line) ui.editor.mark(result.line);
}

// ---- Files
async function filesSheet() {
  const all = await files.list();
  const row = f => h('li', {}, h('button', { class: 'file-row', 'aria-current': f.id === file.id ? 'true' : null, onclick: () => { closeSheet(); open(f); } },
    h('span', { class: 'badge ' + f.lang }, LANGS[f.lang].badge), h('span', { class: 'file-name' }, f.name), h('span', { class: 'soft' }, when(f.updated))));
  sheet({
    title: 'Files', full: true, body: [
      h('div', { class: 'button-row' },
        h('button', { class: 'btn btn-go', onclick: newSheet }, icon('plus', 18), 'New file'),
        h('button', { class: 'btn', onclick: importFiles }, 'Import'),
        all.length ? h('button', { class: 'btn', onclick: () => giveFile('breakpoint-files.zip', makeZip(all.map(f => ({ name: f.name, text: f.code })))) }, 'Export all') : null),
      all.length ? h('ul', { class: 'file-list' }, all.map(row)) : h('p', { class: 'soft' }, 'No saved files yet. A file is saved as soon as you change it.')],
  });
}
function when(t) {
  const d = new Date(t), today = new Date();
  return d.toDateString() === today.toDateString() ? d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) : d.toLocaleDateString([], { month: 'short', day: 'numeric' });
}
function newSheet() {
  sheet({
    title: 'New file', body: h('ul', { class: 'file-list' }, runnable().map(id => h('li', {}, h('button', {
      class: 'file-row', onclick: async () => {
        closeSheet();
        const next = files.make(await files.freeName(`${LANGS[id].main.split('.')[0]}.${LANGS[id].ext}`), id, LANGS[id].hello);
        await files.put(next); open(next);
      },
    }, h('span', { class: 'badge ' + id }, LANGS[id].badge), h('span', { class: 'file-name' }, LANGS[id].name), h('span', { class: 'soft' }, LANGS[id].online ? 'Needs internet' : langReady(id) ? 'Works offline' : 'Download needed')))) ),
  });
}
async function importFiles() {
  const picked = await pickFiles({ multiple: true });
  if (!picked.length) return;
  let last = null; const skipped = [];
  for (const f of picked) {
    const lang = langOf(f.name);
    if (!lang || f.size > 1_000_000) { skipped.push(f.name); continue; }
    last = files.make(await files.freeName(f.name), lang, (await f.text()).replace(/\r\n?/g, '\n'));
    await files.put(last);
  }
  closeSheet();
  if (last) open(last);
  if (skipped.length) toast(`Skipped ${skipped.join(', ')}. Only .py, .java, .cpp, .c, .h and .rs files under 1 MB can be opened.`);
}
const badName = lang => name => {
  if (!name) return 'Type a name.';
  if (/[\/\\:*?"<>|]/.test(name)) return 'A name cannot contain / \\ : * ? " < > |';
  if (langOf(name) !== lang) return `Keep the ending .${LANGS[lang].ext} so the app knows this is ${LANGS[lang].name}.`;
  return '';
};
function menuSheet() {
  const item = (text, act, cls = '') => h('li', {}, h('button', { class: 'menu-row ' + cls, onclick: () => { closeSheet(); act(); } }, text));
  sheet({
    title: file.name, body: [h('ul', { class: 'menu' },
      item('Rename', async () => {
        const name = await askText({ title: 'Rename file', label: 'File name', value: file.name, check: badName(file.lang) });
        if (name && name !== file.name) { file.name = await files.freeName(name); await saveNow(); drawHead(); }
      }),
      item('Duplicate', async () => { const copy = files.make(await files.freeName(file.name), file.lang, file.code, { stdin: file.stdin }); await files.put(copy); open(copy); toast(`Opened ${copy.name}.`); }),
      item('Export file', () => giveFile(file.name, file.code)),
      item('Find and replace', () => ui.editor.command('find')),
      item('Comment or uncomment lines', () => ui.editor.command('comment')),
      item('Delete file', async () => {
        if (!await ask({ title: `Delete ${file.name}?`, text: 'This cannot be undone.', yes: 'Delete', danger: true })) return;
        clearTimeout(pending?.timer); pending = null;
        await files.remove(file.id); open((await files.list())[0] ?? starter());
      }, 'danger')),
      h('div', { class: 'note' }, h('h3', {}, `${LANGS[file.lang].name} in this app`), h('ul', {}, LANGS[file.lang].notes.map(n => h('li', {}, n))))],
  });
}

const starter = () => {
  const choices = runnable(), id = choices.includes(state.settings.lastLang) ? state.settings.lastLang : choices[0] ?? 'python';
  return files.make(`hello.${LANGS[id].ext}`, id, LANGS[id].hello, { scratch: true });
};

function build() {
  ui = {};
  ui.name = h('button', { class: 'file-button', onclick: filesSheet, 'aria-label': 'Files' });
  ui.host = h('div', { class: 'editor-host' });
  ui.keys = h('div', { class: 'keys', role: 'toolbar', 'aria-label': 'Symbols' });
  ui.run = h('button', { class: 'btn btn-go btn-run', onclick: toggleRun });
  ui.console = makeConsole();
  ui.input = h('textarea', { class: 'input-box mono', autocapitalize: 'off', autocorrect: 'off', spellcheck: 'false', 'aria-label': 'Program input', oninput: () => { file.stdin = ui.input.value; keep(); } });
  ui.inputNote = h('p', { class: 'soft' });
  ui.tabs = h('div', { class: 'segments', role: 'group', 'aria-label': 'Panel' },
    h('button', { 'data-panel': 'output', onclick: () => showPanel('output') }, 'Output'), h('button', { 'data-panel': 'input', onclick: () => showPanel('input') }, 'Input'));
  ui.bar = h('div', { class: 'run-bar' }, h('div', { class: 'grip', 'aria-hidden': 'true' }), ui.tabs, ui.run);
  ui.root = h('div', { class: 'ide' },
    h('header', { class: 'ide-head' }, ui.name, h('button', { class: 'icon-btn', 'aria-label': 'File actions', onclick: menuSheet }, icon('more'))),
    ui.host, ui.keys, ui.bar,
    h('div', { class: 'panel' }, h('div', { class: 'panel-output' }, ui.console.el), h('div', { class: 'panel-input' }, ui.inputNote, ui.input)));
  dragToResize(ui.bar);
  const s = state.settings;
  ui.editor = createEditor({ parent: ui.host, lang: 'python', wrap: s.wrap, suggest: s.suggest, onRun: toggleRun, onSave: () => saveNow().then(() => toast('Saved.')), onChange: text => { file.code = text; keep(); } });
  addEventListener('settings', () => { ui.editor.setWrap(s.wrap); ui.editor.setSuggest(s.suggest); });
  addEventListener('keyboard', () => requestAnimationFrame(() => ui.editor.reveal()));
  drawRun(false);
}

function dragToResize(bar) {
  let from = null;
  bar.addEventListener('pointerdown', e => { if (!e.target.closest('button')) { from = { y: e.clientY, h: ui.root.querySelector('.panel').offsetHeight }; bar.setPointerCapture(e.pointerId); } });
  bar.addEventListener('pointermove', e => { if (from) ui.root.style.setProperty('--panel', Math.max(60, Math.min(ui.root.offsetHeight - 180, from.h + from.y - e.clientY)) + 'px'); });
  for (const end of ['pointerup', 'pointercancel']) bar.addEventListener(end, () => { from = null; });
}

export async function render() {
  if (!ui) {
    const first = file;
    build();
    open(first ?? (state.recent.file && await files.get(state.recent.file)) ?? (await files.list())[0] ?? starter());
  }
  return { el: ui.root, title: file.name, fill: true, shown: () => { ui.editor.view.requestMeasure(); } };
}
