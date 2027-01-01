// Everything the app remembers. Settings live in localStorage (needed before first paint);
// progress and projects live in IndexedDB.
const open = () => new Promise((ok, no) => {
  const r = indexedDB.open("dry-run", 1);
  r.onupgradeneeded = () => { r.result.createObjectStore("kv"); r.result.createObjectStore("projects", { keyPath: "id" }); };
  r.onsuccess = () => { r.result.onclose = () => { dbp = null; }; r.result.onversionchange = () => { r.result.close(); dbp = null; }; ok(r.result); }; r.onerror = () => no(r.error);
});
let dbp; const db = () => (dbp ??= open());
const once = async (store, mode, f) => { const d = await db(); return new Promise((ok, no) => { const t = d.transaction(store, mode), r = f(t.objectStore(store)); t.oncomplete = () => ok(r?.result); t.onerror = t.onabort = () => no(t.error); }); };
// an iPhone can drop the connection while the app is in the background, so a failure gets one try with a new one
const tx = async (...a) => { try { return await once(...a); } catch { dbp = null; return once(...a); } };

export const settings = Object.assign({ theme: "auto", editorSize: 15, checks: true, langs: ["python"], kinds: ["output", "write", "bug", "choice", "concept"], level: 0, codeLang: "python", challengeLang: "python", vim: false }, read("dry-run-settings"));
function read(k) { try { return JSON.parse(localStorage.getItem(k)) ?? {}; } catch { return {}; } }
export function setSetting(k, v) { settings[k] = v; try { localStorage.setItem("dry-run-settings", JSON.stringify(settings)); } catch { /* storage is full or blocked: keep going without it */ } }

const EMPTY = () => ({ lessons: {}, q: {}, challenges: {}, last: null, days: {} });
export let progress = EMPTY();
let timer;
const save = () => { clearTimeout(timer); timer = setTimeout(flush, 250); };
export const flush = () => { clearTimeout(timer); return tx("kv", "readwrite", s => s.put(progress, "progress")).catch(() => {}); };
export async function load() { try { progress = Object.assign(EMPTY(), await tx("kv", "readonly", s => s.get("progress"))); } catch { /* private mode: progress lasts until the app closes */ } navigator.storage?.persist?.().catch(() => {}); }
addEventListener("pagehide", flush); document.addEventListener("visibilitychange", () => { if (document.hidden) flush(); });

const DAY = 864e5, today = () => new Date().toLocaleDateString("sv");
const active = () => { progress.days[today()] = (progress.days[today()] ?? 0) + 1; };
export const lessonDone = key => !!progress.lessons[key];
export function markLesson(key, on = true) { if (on) { progress.lessons[key] ??= Date.now(); active(); } else delete progress.lessons[key]; save(); }
export function visitLesson(key) { progress.last = key; save(); }

// Spaced repetition: a missed question comes back the same day, then after longer and longer gaps.
const GAPS = [0, 1, 3, 7, 16, 35];
export function answer(id, right) {
  const s = progress.q[id] ?? { n: 0, ok: 0, box: 0 }, first = !s.n;
  s.n++; if (right) s.ok++; else s.missed = true;
  s.box = right ? Math.min((first ? 2 : s.box) + 1, 5) : 0; s.last = Date.now(); s.due = Date.now() + (right ? GAPS[s.box] * DAY : 6e4);
  progress.q[id] = s; active(); save();
}
export const answered = id => progress.q[id];
export const due = () => Object.entries(progress.q).filter(([, s]) => s.missed && s.due <= Date.now()).sort((a, b) => a[1].due - b[1].due).map(([id]) => id);
export function solve(id, lang) { (progress.challenges[id] ??= {})[lang] ??= Date.now(); active(); save(); }
export const solved = id => progress.challenges[id];
export const saveDraft = (key, text) => { (progress.drafts ??= {})[key] = text; save(); };
export const draft = key => progress.drafts?.[key];
export const dropDraft = key => { if (progress.drafts) delete progress.drafts[key]; save(); };
/** days in a row up to today (or yesterday, so an unfinished day doesn't show as broken) */
export function streak() { let n = 0, d = new Date(); const key = x => x.toLocaleDateString("sv"); if (!progress.days[key(d)]) d.setDate(d.getDate() - 1); while (progress.days[key(d)]) { n++; d.setDate(d.getDate() - 1); } return n; }

export const projects = () => tx("projects", "readonly", s => s.getAll()).then(l => l.sort((a, b) => b.updated - a.updated)).catch(() => []);
export const getProject = id => tx("projects", "readonly", s => s.get(id)).catch(() => null);
export const putProject = p => tx("projects", "readwrite", s => s.put({ ...p, updated: Date.now() }));
export const deleteProject = id => tx("projects", "readwrite", s => s.delete(id));
export const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

export async function exportAll() { return JSON.stringify({ app: "dry-run", version: 1, saved: new Date().toISOString(), settings, progress, projects: await projects() }); }
export async function importAll(text) {
  const d = JSON.parse(text); if (d.app !== "dry-run") throw new Error("That file isn't a Dry Run backup.");
  for (const [k, v] of Object.entries(d.settings ?? {})) if (k in settings && typeof v === typeof settings[k] && Array.isArray(v) === Array.isArray(settings[k])) setSetting(k, v);
  progress = Object.assign(EMPTY(), d.progress); await flush(); for (const p of d.projects ?? []) await putProject(p);
}
export async function resetProgress() { progress = EMPTY(); await flush(); }
