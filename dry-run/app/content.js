// Loads and parses the lesson and question files. The format is described in content/README.md.
import { program, display } from "./wrap.js";
import { LANGS } from "./engines/runner.js";
export { program, display };

const FENCE_LANG = { py: "python", python: "python", c: "c", cpp: "cpp", java: "java", rs: "rust", rust: "rust", text: "text", sh: "text" };
const unesc = s => s.replace(/\\(n|t|\\|s)/g, (_, c) => ({ n: "\n", t: "\t", "\\": "\\", s: " " })[c]);

/** text -> [{type, ...}] blocks */
export function parseBlocks(text) {
  const out = [], lines = text.split("\n"); let para = [], list = null, quiz = null, ex = null;
  const flush = () => { if (para.length) out.push({ type: "p", text: para.join(" ") }); para = []; list = null; };
  for (let i = 0; i < lines.length; i++) {
    const l = lines[i], f = /^```(\w+)\s*(.*)$/.exec(l);
    if (f) {
      const body = []; while (++i < lines.length && lines[i] !== "```") body.push(lines[i]);
      const code = body.join("\n"), kind = f[1], flags = f[2].split(/\s+/).filter(Boolean);
      if (["out", "err", "in"].includes(kind)) { flush(); const last = [...out].reverse().find(b => b.type === "code"); if (last) last[kind] = code; continue; }
      if (ex && ["start", "solution", "test"].includes(kind)) { ex[kind] = code; if (flags.length) ex.flags = flags; continue; }
      if (ex && kind === "expect") { ex.expect = code + "\n"; continue; }
      if (quiz && FENCE_LANG[kind]) { (quiz.why ? quiz : quiz).code = { type: "code", lang: FENCE_LANG[kind], code, flags, main: flags.includes("main") }; continue; }
      flush(); out.push({ type: "code", lang: FENCE_LANG[kind] ?? "text", code, flags, main: flags.includes("main") }); continue;
    }
    let m;
    if ((m = /^### (.*)/.exec(l))) { flush(); quiz = ex = null; out.push({ type: "h", text: m[1] }); }
    else if ((m = /^\? (.*)/.exec(l))) { flush(); ex = null; quiz = { type: "quiz", text: m[1], options: [], why: "" }; out.push(quiz); }
    else if ((m = /^! (.*)/.exec(l))) { flush(); quiz = null; ex = { type: "exercise", title: m[1], text: [] }; out.push(ex); }
    else if (quiz && (m = /^([-=]) (.*)/.exec(l))) quiz.options.push({ text: unesc(m[2]), ok: m[1] === "=" });
    else if (quiz && (m = /^> ?(.*)/.exec(l))) quiz.why += (quiz.why ? " " : "") + m[1];
    else if (!quiz && !ex && (m = /^(?:- |(\d+)\. )(.*)/.exec(l))) { const type = m[1] ? "ol" : "ul"; if (para.length) flush(); if (list?.type !== type) out.push(list = { type, items: [] }); list.items.push(m[2]); }
    else if (!quiz && !ex && list && (m = /^ {2,3}(\S.*)/.exec(l))) list.items[list.items.length - 1] += " " + m[1];
    else if (!quiz && !ex && (m = /^\| (.*) \|$/.exec(l))) { if (para.length) flush(); let t = out.at(-1); if (t?.type !== "table") out.push(t = { type: "table", rows: [] }); t.rows.push(` ${m[1]} `.split(/ \|(?= )/).map(c => c.trim().replace(/\\\|/g, "|"))); list = null; }
    else if (!quiz && !ex && (m = /^> (.*)/.exec(l))) { flush(); const t = out.at(-1); if (t?.type === "quote") t.text += " " + m[1]; else out.push({ type: "quote", text: m[1] }); }
    else if (!l.trim()) { if (!ex) flush(); else if (ex.text.length && ex.text.at(-1) !== "") ex.text.push(""); quiz = quiz && quiz.why ? null : quiz; }
    else if (ex) ex.text.push(l);
    else { list = null; para.push(l); }
  }
  flush();
  for (const b of out) if (b.type === "exercise") b.text = b.text.join("\n").trim().split(/\n\n+/).map(p => p.replace(/\n/g, " "));
  return out;
}

export function parseLessons(text, course) {
  const lessons = []; let level = null, cur = null;
  for (const l of text.replace(/\r/g, "").split("\n")) {
    let m;
    if ((m = /^# (\w+)\s*(.*)/.exec(l)) && !cur?.fence) { level = { id: m[1], about: m[2] }; cur = null; continue; }
    if ((m = /^== (\S+) (.*)/.exec(l)) && !cur?.fence) { cur = { id: m[1], key: `${course}/${m[1]}`, course, title: m[2], level: level.id, about: level.about, lines: [], fence: false }; lessons.push(cur); continue; }
    if (!cur) continue;
    if (/^```/.test(l)) cur.fence = !cur.fence;
    cur.lines.push(l);
  }
  lessons.forEach((x, i) => { x.n = i + 1; x.src = x.lines.join("\n"); delete x.lines; delete x.fence; });
  return lessons;
}

const KIND = new Set(["output", "write", "bug", "choice", "concept"]);
export function parseQuestions(text, course) {
  const out = []; let q = null, fence = null, why = null;
  const done = () => { if (q) { q.text = q.text.join("\n").trim(); q.why = q.why.filter(b => b.type !== "p" || b.text); delete q.fenceWhy; } };
  for (const l of text.replace(/\r/g, "").split("\n")) {
    let m;
    if (fence) { if (l === "```") { fence.code = fence.code.join("\n"); if (["out", "err", "in"].includes(fence.kind)) q[fence.kind] = fence.code; fence = null; } else fence.code.push(l); continue; }
    if ((m = /^== (.*)/.exec(l))) {
      done(); const [id, kind, level, topic] = m[1].split("|").map(s => s.trim());
      if (!KIND.has(kind)) throw new Error(`${course}/${id}: unknown kind ${kind}`);
      q = { id: `${course}-${id}`, lang: course, kind, level: +level, topic, text: [], options: [], accept: [], why: [], code: null }; out.push(q); why = null; continue;
    }
    if (!q) continue;
    if ((m = /^```(\w+)\s*(.*)$/.exec(l))) {
      const flags = m[2].split(/\s+/).filter(Boolean); fence = { type: "code", kind: m[1], lang: FENCE_LANG[m[1]] ?? "text", code: [], flags, main: flags.includes("main") };
      if (["out", "err", "in"].includes(m[1])) { /* attached above */ } else if (m[1] === "fix") { fence.lang = q.code.lang; fence.main = q.code.main; q.fix = fence; } else if (!q.why.length && !q.code) q.code = fence; else q.why.push(fence);
      continue;
    }
    if ((m = /^= (.*)/.exec(l))) { if (q.kind === "write") q.accept.push(unesc(m[1])); else if (q.kind === "bug" && m[1][0] === "@") q.line = m[1].slice(1).split(",").map(Number); else q.options.push({ text: unesc(m[1]), ok: true }); }
    else if ((m = /^~ (.*)/.exec(l))) q.accept.push(unesc(m[1]));
    else if ((m = /^- (.*)/.exec(l)) && !q.why.length) q.options.push({ text: unesc(m[1]), ok: false });
    else if ((m = /^> ?(.*)/.exec(l))) { const last = q.why.at(-1), li = /^(?:- |(\d+)\. )(.*)/.exec(m[1]); if (li) { const type = li[1] ? "ol" : "ul"; if (last?.type === type) last.items.push(li[2]); else q.why.push({ type, items: [li[2]] }); } else if (!m[1]) q.why.push({ type: "p", text: "" }); else if (last?.type === "p" && last.text) last.text += " " + m[1]; else if (last?.type === "p") last.text = m[1]; else q.why.push({ type: "p", text: m[1] }); }
    else if (!q.why.length) q.text.push(l);
  }
  done();
  for (const x of out) if (!x.text) x.text = x.kind === "output" ? "What does this print?" : x.text;
  return out;
}

/** "== id | level | topics | title" blocks for coding challenges */
export function parseChallenges(text) {
  const out = []; let c = null, fence = null;
  for (const l of text.replace(/\r/g, "").split("\n")) {
    let m;
    if (fence) { if (l === "```") { c.solutions[fence.lang] = fence.code.join("\n"); fence = null; } else fence.code.push(l); continue; }
    if ((m = /^== (.*)/.exec(l))) { const [id, level, topic, title] = m[1].split("|").map(s => s.trim()); c = { id, level: +level, topic, title, text: [], tests: [], solutions: {}, hints: [], flags: [], why: "" }; out.push(c); continue; }
    if (!c) continue;
    if ((m = /^sig (\w+)\((.*)\) -> (.*)$/.exec(l))) { c.sig = { name: m[1], params: m[2] ? m[2].split(", ").map(p => { const [n, t] = p.split(": "); return { name: n, type: t }; }) : [], ret: m[3].trim() }; }
    else if ((m = /^flags (.*)/.exec(l))) c.flags = m[1].split(" ");
    else if ((m = /^test (.*) => (.*)$/.exec(l))) c.tests.push({ args: JSON.parse(`[${m[1]}]`), want: JSON.parse(m[2]) });
    else if ((m = /^hint (.*)/.exec(l))) c.hints.push(m[1]);
    else if ((m = /^> ?(.*)/.exec(l))) c.why += (c.why ? " " : "") + m[1];
    else if ((m = /^```(\w+)/.exec(l))) fence = { lang: FENCE_LANG[m[1]], code: [] };
    else c.text.push(l);
  }
  for (const x of out) x.text = x.text.join("\n").trim().split(/\n\n+/).map(p => p.replace(/\n/g, " "));
  return out;
}

export const COURSES = { python: "Python", c: "C", cpp: "C++", java: "Java", rust: "Rust", general: "Interview skills" };
export const LEVELS = { beginner: "Beginner", intermediate: "Intermediate", advanced: "Advanced", expert: "Expert" };
export const KINDS = { output: "What’s the output?", write: "Write the line", bug: "Find the bug", choice: "Pick the answer", concept: "Explain it" };
export const DIFFICULTY = { 1: "Easy", 2: "Medium", 3: "Hard" };

const cache = {}, root = new URL("../content/", import.meta.url);
const text = p => (cache[p] ??= fetch(new URL(p, root)).then(r => { if (!r.ok) throw new Error(`Couldn't load ${p}`); return r.text(); }).catch(e => { delete cache[p]; throw e; }));
export const lessons = c => (cache["L" + c] ??= text(`${c}/lessons.txt`).then(t => parseLessons(t, c)));
export const questions = c => (cache["Q" + c] ??= text(`${c}/questions.txt`).then(t => parseQuestions(t, c)));
export const challenges = () => (cache.C ??= text("challenges.txt").then(parseChallenges));
export const allQuestions = async () => (await Promise.all(Object.keys(COURSES).map(questions))).flat();

/** the job that runs a code block */
export function jobFor(b, extra = {}) {
  const L = LANGS[b.lang]; return { lang: b.lang, files: { [L.main]: program(b.lang, b.code, b.main) }, stdin: b.in ? b.in + "\n" : "", frames: !b.main, ...extra }; // the page shows a fragment, so line numbers of the whole program would mislead
}

/** Exercises and challenges run inside a bigger program. This turns its line numbers into those of the code on the page. */
export function ownLines(r, lang, mine, files) {
  if (!r) return r;
  if (lang === "python") { // their code comes first, so only the calls that follow it have to go
    const n = mine.split("\n").length; return { ...r, err: r.err.replace(/^  File "main\.py", line (\d+), in .*\n(?: {4}.*\n)*/gm, (m, l) => +l > n ? "" : m), diagnostics: r.diagnostics.filter(d => d.line <= n) };
  }
  const whole = Object.values(files)[0].split("\n"), bare = whole.map(l => l.trim()), at = new Map(); let p = 0;
  mine.split("\n").forEach((l, i) => { const t = l.trim(), n = t ? bare.indexOf(t, p) : -1; if (n >= 0) { at.set(n + 1, { line: i + 1, by: whole[n].search(/\S/) - l.search(/\S/) }); p = n + 1; } });
  const fix = s => s.replace(/\b((?:src\/)?main\.(?:c|cpp|rs)):(\d+)(?::(\d+))?/g, (m, f, l, c) => { const o = at.get(+l); return o ? `${f}:${o.line}${c ? ":" + Math.max(1, c - o.by) : ""}` : "the test code"; })
    .replace(/^Main\.java:(\d+):/gm, (m, l) => at.has(+l) ? `Main.java:${at.get(+l).line}:` : "the test code:")
    .replace(/^\tat .*\(Main\.java:(\d+)\)\n?/gm, (m, l) => at.has(+l) ? m.replace(/:\d+\)/, `:${at.get(+l).line})`) : "")
    .replace(/^( *)(\d+)(?= \|)/gm, (m, s, l) => String(at.get(+l)?.line ?? "").padStart(m.length));
  return { ...r, build: fix(r.build), err: fix(r.err), diagnostics: r.diagnostics.filter(d => at.has(d.line)).map(d => { const o = at.get(d.line); return { ...d, line: o.line, col: Math.max(1, (d.col || 1) - o.by) }; }) };
}

/* ---- exercises: "expr => expected" tests ---- */
const SHOW = {
  python: t => `print(repr(${t}))`, java: t => `System.out.println(${t});`, cpp: t => `std::cout << (${t}) << "\\n";`, rust: t => `println!("{:?}", ${t});`, c: t => `SHOW(${t});`,
};
const C_SHOW = '#define SHOW(x) printf(_Generic((x), char *: "%s\\n", const char *: "%s\\n", double: "%g\\n", float: "%g\\n", long: "%ld\\n", unsigned long: "%lu\\n", long long: "%lld\\n", unsigned: "%u\\n", char: "%c\\n", default: "%d\\n"), (x))';
export function exercise(lang, ex, user) {
  if (!ex.test) return { files: { [LANGS[lang].main]: program(lang, user, ex.flags?.includes("main")) }, expect: ex.expect, stdin: ex.in };
  // a test is "call => result"; lines without => before it, or anything before ";; ", are set-up
  const rows = []; let pre = [];
  for (const l of ex.test.split("\n")) {
    if (!l.includes(" => ")) { if (l) pre.push(l); continue; }
    const at = l.lastIndexOf(" => "), left = l.slice(0, at), cut = left.indexOf(";; "); if (cut > 0) pre.push(left.slice(0, cut));
    rows.push({ setup: pre.join("\n") || undefined, call: cut >= 0 ? left.slice(cut + 3) : left, want: unesc(l.slice(at + 4)) }); pre = [];
  }
  const setup = s => s.split("\n").map(l => lang === "python" || /[;{]\s*$/.test(l) ? l : l + ";").join("\n") + "\n";
  const body = rows.map(r => (r.setup ? setup(r.setup) : "") + SHOW[lang](r.call)).join("\n");
  let code;
  if (lang === "python") code = user.replace(/\s+$/, "") + "\n\n\nif __name__ == \"__main__\":\n" + body.split("\n").map(l => "    " + l).join("\n") + "\n";
  else if (lang === "c") code = program("c", user.replace(/^---$/gm, "") + "\n\n" + C_SHOW + "\n---\n" + body, true);
  else if (lang === "cpp") code = program("cpp", user + "\n---\nstd::cout << std::boolalpha;\n" + body, true);
  else code = program(lang, user + "\n---\n" + body, true);
  return { files: { [LANGS[lang].main]: code }, rows };
}
