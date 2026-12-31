// What to study next: finished lessons, review of missed questions, weak topics, the daily set and mock interviews.
// Plain functions over the saved state, so they can be tested without a browser (tools/test/progress.mjs).

const GAPS = [1, 3, 7, 16, 35];          // days until a missed question comes back, longer after every right answer

export function recordAnswer(state, id, ok, today, shift) {
  const q = state.questions[id] ??= { n: 0, right: 0, hist: [] };
  q.n++; if (ok) q.right++;
  q.last = Date.now(); q.ok = ok;
  q.hist = [...(q.hist ?? []), ok ? 1 : 0].slice(-5);
  if (!ok) { q.box = 0; q.due = shift(today, GAPS[0]); }
  else if (q.box != null) {
    q.box++;
    if (q.box >= GAPS.length) { delete q.box; delete q.due; } else q.due = shift(today, GAPS[q.box]);
  }
  return q;
}
export const dueIds = (state, today) => Object.entries(state.questions).filter(([, q]) => q.due && q.due <= today).sort((a, b) => (a[1].due < b[1].due ? -1 : 1)).map(([id]) => id);

// A topic is weak when at least 3 of its questions were answered and fewer than 3 in 4 recent answers were right.
export function topicStats(state, questions) {
  const stats = new Map();
  for (const x of questions) {
    const q = state.questions[x.id];
    if (!q?.hist?.length) continue;
    const key = x.lang + '|' + x.topic, s = stats.get(key) ?? { lang: x.lang, topic: x.topic, answers: 0, right: 0, questions: 0 };
    const recent = q.hist.slice(-3);
    s.answers += recent.length; s.right += recent.reduce((a, b) => a + b, 0); s.questions++;
    stats.set(key, s);
  }
  return [...stats.values()].map(s => ({ ...s, rate: s.right / s.answers }));
}
export const weakTopics = (state, questions, max = 3) => topicStats(state, questions).filter(s => s.questions >= 3 && s.rate < 0.75).sort((a, b) => a.rate - b.rate || b.answers - a.answers).slice(0, max);

// ---- Choosing questions
export function seeded(text) {               // the same text always gives the same "random" numbers
  let h = 1779033703 ^ text.length;
  for (const c of text) { h = Math.imul(h ^ c.charCodeAt(0), 3432918353); h = (h << 13) | (h >>> 19); }
  return () => { h = Math.imul(h ^ (h >>> 16), 2246822507); h = Math.imul(h ^ (h >>> 13), 3266489909); return ((h ^= h >>> 16) >>> 0) / 4294967296; };
}
export function shuffle(list, random = Math.random) {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}
// New questions first, then the ones seen longest ago.
export const freshFirst = (state, list, random) => shuffle(list, random).sort((a, b) => (state.questions[a.id]?.last ?? 0) - (state.questions[b.id]?.last ?? 0));

export function matches(filter) {
  return x => (!filter.langs?.length || filter.langs.includes(x.lang)) && (!filter.topics?.length || filter.topics.includes(x.topic))
    && (!filter.levels?.length || filter.levels.includes(x.level)) && (!filter.types?.length || filter.types.includes(x.type));
}
// Takes items in turn from groups, so that no single topic or type takes over.
export function mix(list, count, group) {
  const groups = new Map();
  for (const x of list) { const k = group(x); if (!groups.has(k)) groups.set(k, []); groups.get(k).push(x); }
  const out = [], queues = [...groups.values()];
  while (out.length < count && queues.some(q => q.length)) for (const q of queues) if (q.length && out.length < count) out.push(q.shift());
  return out;
}

// How hard new questions should be, from the lessons finished in that language.
export function readyLevels(state, lessons) {
  const done = lessons.filter(l => state.lessons[l.id]?.done);
  const reach = done.some(l => l.level === 'advanced' || l.level === 'expert') ? 3 : done.some(l => l.level === 'intermediate') ? 2 : 1;
  return ['easy', 'medium', 'hard'].slice(0, reach);
}

// 10 questions a day: up to 4 due for review, up to 3 from weak topics, the rest new. The same all day.
export function dailySet(state, data, today, size = 10) {
  const random = seeded(today + Object.keys(data).join());
  const all = Object.values(data).flatMap(d => d.questions).filter(x => x.type !== 'code'), byId = new Map(all.map(x => [x.id, x]));
  const picked = new Set();
  const take = (list, n) => { for (const x of list) { if (n <= 0 || picked.size >= size) break; if (!picked.has(x.id)) { picked.add(x.id); n--; } } };
  take(dueIds(state, today).map(id => byId.get(id)).filter(Boolean), 4);
  const weak = weakTopics(state, all).map(w => w.lang + '|' + w.topic);
  take(freshFirst(state, all.filter(x => weak.includes(x.lang + '|' + x.topic)), random), 3);
  const fits = Object.values(data).flatMap(d => { const levels = readyLevels(state, d.lessons); return d.questions.filter(x => x.type !== 'code' && levels.includes(x.level)); });
  const unseen = fits.filter(x => !state.questions[x.id]);
  take(mix(shuffle(unseen, random), size * 3, x => x.lang + x.type), size);
  take(freshFirst(state, all, random), size);
  return [...picked];
}

// ---- Mock interviews
export const MOCKS = { 15: { quick: 8, concept: 1, code: 0 }, 30: { quick: 10, concept: 2, code: 1 }, 45: { quick: 12, concept: 3, code: 2 } };
export function mockSet(state, questions, minutes, levels, random = Math.random) {
  const plan = MOCKS[minutes], pool = freshFirst(state, questions.filter(x => !levels.length || levels.includes(x.level)), random);
  const quick = mix(pool.filter(x => !['concept', 'code'].includes(x.type)), plan.quick, x => x.type);
  return [...shuffle(quick, random), ...pool.filter(x => x.type === 'concept').slice(0, plan.concept), ...pool.filter(x => x.type === 'code').slice(0, plan.code)].map(x => x.id);
}

// ---- Lessons
export const lessonDone = (state, id) => !!state.lessons[id]?.done;
export function nextLesson(state, lessons, recentId) {
  const at = lessons.findIndex(l => l.id === recentId);
  if (at >= 0 && !lessonDone(state, recentId)) return lessons[at];
  return lessons.slice(at + 1).find(l => !lessonDone(state, l.id)) ?? lessons.find(l => !lessonDone(state, l.id)) ?? null;
}
