// Loads lessons and questions, one language at a time, and keeps them in memory.
import { parseRecords, build } from './format.js';
import { ORDER } from './langs.js';

const BASE = new URL('../content/', import.meta.url);
let indexing = null;
const loading = {};
export const loadIndex = () => (indexing ??= fetch(new URL('index.json', BASE)).then(r => r.json()));

export function load(lang) {
  return (loading[lang] ??= (async () => {
    const index = (await loadIndex())[lang];
    const read = async file => build(parseRecords(await (await fetch(new URL(file, BASE))).text(), file), lang);
    const parts = await Promise.all([...index.lessons, ...index.questions].map(read));
    const lessons = parts.flatMap(p => p.lessons), questions = parts.flatMap(p => p.questions);
    const byId = new Map();
    for (const l of lessons) { byId.set(l.id, l); for (const x of [...l.quiz, l.exercise]) if (x) byId.set(x.id, x); }
    for (const x of questions) byId.set(x.id, x);
    return { lang, topics: index.topics, lessons, questions, byId };
  })().catch(e => { delete loading[lang]; throw e; }));
}
export const loadMany = async langs => Object.fromEntries((await Promise.all(langs.map(load))).map(d => [d.lang, d]));

const PREFIX = { py: 'python', java: 'java', cpp: 'cpp', c: 'c', rust: 'rust' };
export const langOfId = id => PREFIX[id.split('-')[0]];
export async function find(id) { const lang = langOfId(id); return lang ? (await load(lang)).byId.get(id) ?? null : null; }
export const allLangs = ORDER;
