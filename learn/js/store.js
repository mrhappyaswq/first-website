// Everything you do is saved on this device, in IndexedDB. Nothing is sent anywhere.
const DB = 'learn-app', VERSION = 1;
let db = null, timer = 0;
const listeners = new Set();

const DEFAULTS = {
  settings: { theme: 'auto', codeSize: 15, wrap: true, suggest: true, langs: [], lastLang: 'python' },
  lessons: {},    // lesson id -> { opened, done, quiz: {quizId: true|false}, exercise: 'passed', code }
  questions: {},  // question id -> { n, right, last, ok, hist, box, due }
  days: {},       // 'YYYY-MM-DD' -> { q: questions answered, l: lessons finished, r: programs run }
  daily: null,    // { day, ids, done }
  solved: {},     // coding problem or exercise id -> when all its tests passed
  drafts: {},     // coding problem or exercise id -> your code so far
  session: null,  // the practice set you are in the middle of
  mock: null,     // the mock interview you are in the middle of
  mocks: [],      // finished mock interviews
  recent: { file: null, lesson: null },
};
export const state = structuredClone(DEFAULTS);
export let storageProblem = '';

const wait = req => new Promise((ok, no) => { req.onsuccess = () => ok(req.result); req.onerror = () => no(req.error); });
const store = (name, mode = 'readonly') => db.transaction(name, mode).objectStore(name);
const memoryFiles = new Map();

function fill(target, source) {
  for (const [k, v] of Object.entries(source ?? {})) {
    if (v && typeof v === 'object' && !Array.isArray(v) && target[k] && typeof target[k] === 'object' && !Array.isArray(target[k])) fill(target[k], v);
    else target[k] = v;
  }
}

export async function openStore() {
  try {
    const req = indexedDB.open(DB, VERSION);
    req.onupgradeneeded = () => { req.result.createObjectStore('kv'); req.result.createObjectStore('files', { keyPath: 'id' }); };
    db = await wait(req);
    fill(state, await wait(store('kv').get('state')));
    navigator.storage?.persist?.().catch(() => {});
  } catch (e) {
    storageProblem = 'This browser is not letting the app save. Progress and files will be lost when you close it.';
    console.warn('storage', e);
  }
}

export function onChange(fn) { listeners.add(fn); return () => listeners.delete(fn); }

// Writes at most 250 ms after the first change, even while more changes keep coming.
export function save(now = false) {
  const write = () => { clearTimeout(timer); timer = 0; if (db) store('kv', 'readwrite').put(structuredClone(state), 'state'); };
  if (now) write(); else timer ||= setTimeout(write, 250);
  for (const fn of listeners) fn();
}
addEventListener('pagehide', () => save(true));
document.addEventListener('visibilitychange', () => { if (document.hidden) save(true); });

export const files = {
  async list() {
    const all = db ? await wait(store('files').getAll()) : [...memoryFiles.values()];
    return all.sort((a, b) => b.updated - a.updated);
  },
  async get(id) { return (db ? await wait(store('files').get(id)) : memoryFiles.get(id)) ?? null; },
  async put(file) {
    if (db) await wait(store('files', 'readwrite').put(file)); else memoryFiles.set(file.id, file);
    return file;
  },
  async remove(id) { if (db) await wait(store('files', 'readwrite').delete(id)); else memoryFiles.delete(id); },
  make(name, lang, code = '', extra = {}) {
    return { id: crypto.randomUUID?.() ?? String(Date.now() + Math.random()), name, lang, code, stdin: '', created: Date.now(), updated: Date.now(), ...extra };
  },
  // Adds a number when the name is taken: notes.py, notes-2.py, ...
  async freeName(name) {
    const taken = new Set((await files.list()).map(f => f.name));
    if (!taken.has(name)) return name;
    const dot = name.lastIndexOf('.'), stem = dot > 0 ? name.slice(0, dot) : name, ext = dot > 0 ? name.slice(dot) : '';
    for (let i = 2; ; i++) if (!taken.has(`${stem}-${i}${ext}`)) return `${stem}-${i}${ext}`;
  },
};

// ---- Days and streaks. Days follow the phone's own clock.
export const dayKey = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
export const shiftDay = (key, n) => { const [y, m, d] = key.split('-').map(Number); return dayKey(new Date(y, m - 1, d + n, 12)); };

export function countToday(what, n = 1) {
  const day = state.days[dayKey()] ??= { q: 0, l: 0, r: 0 };
  day[what] = (day[what] ?? 0) + n;
  save();
}
export const practised = key => { const d = state.days[key]; return !!d && (d.q > 0 || d.l > 0); };
export function streak(today = dayKey()) {
  let n = 0, day = practised(today) ? today : shiftDay(today, -1);
  while (practised(day)) { n++; day = shiftDay(day, -1); }
  return n;
}

// ---- Backup
export async function makeBackup() {
  return JSON.stringify({ app: 'learn-app', format: 1, saved: new Date().toISOString(), state, files: await files.list() }, null, 1);
}
export function readBackup(text) {
  let data;
  try { data = JSON.parse(text); } catch { throw new Error('This file is not a backup from this app. It could not be read as JSON.'); }
  if (data?.app !== 'learn-app' || !data.state) throw new Error('This file is not a backup from this app.');
  if (data.format > 1) throw new Error('This backup was made by a newer version of the app. Update the app first.');
  return data;
}
// Merge keeps the furthest progress from both sides. Replace throws away what is on the device.
export async function restoreBackup(data, mode) {
  const incoming = structuredClone(DEFAULTS);
  fill(incoming, data.state);
  if (mode === 'replace') {
    for (const k of Object.keys(DEFAULTS)) state[k] = incoming[k];
    for (const f of await files.list()) await files.remove(f.id);
    for (const f of data.files ?? []) await files.put(f);
  } else {
    for (const [id, theirs] of Object.entries(incoming.lessons)) {
      const mine = state.lessons[id];
      state.lessons[id] = mine ? { ...theirs, ...mine, done: mine.done ?? theirs.done, exercise: mine.exercise ?? theirs.exercise, quiz: { ...theirs.quiz, ...mine.quiz } } : theirs;
    }
    for (const [id, theirs] of Object.entries(incoming.questions)) {
      const mine = state.questions[id];
      if (!mine || (theirs.last ?? 0) > (mine.last ?? 0)) state.questions[id] = theirs;
    }
    for (const [day, theirs] of Object.entries(incoming.days)) {
      const mine = state.days[day] ?? {};
      state.days[day] = { q: Math.max(mine.q ?? 0, theirs.q ?? 0), l: Math.max(mine.l ?? 0, theirs.l ?? 0), r: Math.max(mine.r ?? 0, theirs.r ?? 0) };
    }
    for (const [id, when] of Object.entries(incoming.solved)) state.solved[id] ??= when;
    for (const [id, code] of Object.entries(incoming.drafts)) state.drafts[id] ??= code;
    const seen = new Set(state.mocks.map(m => m.at));
    state.mocks = [...state.mocks, ...incoming.mocks.filter(m => !seen.has(m.at))].sort((a, b) => a.at - b.at);
    const here = await files.list();
    for (const f of data.files ?? []) {
      const same = here.find(x => x.id === f.id);
      if (same?.code === f.code) continue;
      await files.put(same ? { ...f, id: files.make('', '').id, name: await files.freeName(f.name) } : { ...f, name: await files.freeName(f.name) });
    }
  }
  save(true);
}
