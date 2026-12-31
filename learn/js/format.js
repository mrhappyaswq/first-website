// Reads the lesson and question files in content/. The app and tools/verify.mjs share this parser.
//
// A file is a list of records. "=== kind id" starts a record, "key: value" lines follow, then sections that start
// with "--- name". Everything up to the next "--- " or "=== " line belongs to the section, exactly as written.
// To start a content line with those characters, put a backslash in front. Text before the first record is ignored.
// The full guide with examples is tools/AUTHORING.md.

export function parseRecords(text, file = '') {
  const records = [];
  let rec = null, section = null, buf = [];
  const close = () => {
    if (!section) return;
    const body = buf.join('\n').replace(/^\n+|\s+$/g, '');
    if (section === 'hint') (rec.hint ??= []).push(body);
    else if (section in rec.s) throw new Error(`${file}:${rec.line} ${rec.id}: section "${section}" appears twice`);
    else rec.s[section] = body;
    section = null; buf = [];
  };
  text.replace(/\r\n?/g, '\n').split('\n').forEach((line, i) => {
    let m;
    if ((m = line.match(/^=== (\w+)\s+([\w-]+)\s*$/))) {
      close();
      rec = { kind: m[1], id: m[2], line: i + 1, file, s: {} };
      records.push(rec);
    } else if (line.startsWith('=== ')) throw new Error(`${file}:${i + 1} cannot read "${line}". Write: === kind id`);
    else if (!rec) return;
    else if ((m = line.match(/^--- ([a-z]+)\s*$/))) { close(); section = m[1]; }
    else if (section) buf.push(line.replace(/^\\(---|===) /, '$1 '));
    else if (line.trim()) {
      m = line.match(/^([a-z]+):\s*(.*?)\s*$/);
      if (!m) throw new Error(`${file}:${i + 1} ${rec.id}: expected "key: value" or "--- section", found "${line}"`);
      rec[m[1]] = m[2];
    }
  });
  close();
  return records;
}

// "( ) wrong", "(x) right", more lines, ":: why it is wrong"
export function parseChoices(text) {
  const out = [];
  let why = false;
  for (const line of text.split('\n')) {
    const m = line.match(/^\((x| )\) ?(.*)$/);
    if (m) { out.push({ right: m[1] === 'x', text: [m[2]], why: [] }); why = false; continue; }
    const last = out.at(-1);
    if (!last) { if (line.trim()) throw new Error(`choices must start with "( ) " or "(x) ", found "${line}"`); continue; }
    if (line.startsWith(':: ')) { why = true; last.why.push(line.slice(3)); } else (why ? last.why : last.text).push(line);
  }
  return out.map(c => ({ right: c.right, text: c.text.join('\n').trimEnd(), why: c.why.join('\n').trim() }));
}

// Typical wrong answers for typed questions: the answer, then ":: why it is wrong"
export function parseWrong(text) {
  const out = [];
  let cur = null;
  for (const line of text.split('\n')) {
    if (line.startsWith(':: ')) { if (!cur) throw new Error('":: " needs a wrong answer above it'); cur.why.push(line.slice(3)); cur.done = true; } else if (cur?.done && line.startsWith('   ')) cur.why.push(line.trim());
    else if (line.trim() || (cur && !cur.done)) { if (!cur || cur.done) out.push(cur = { text: [], why: [] }); cur.text.push(line); }
  }
  return out.map(w => ({ text: w.text.join('\n').trim(), why: w.why.join('\n').trim() }));
}

// "@ name" starts a test. "< line" is program input, "=> line" is expected output, everything else is test code.
export function parseTests(text) {
  const out = [];
  for (const line of text.split('\n')) {
    if (line.startsWith('@ ')) { out.push({ name: line.slice(2).trim(), code: [], input: [], expect: [] }); continue; }
    const t = out.at(-1);
    if (!t) { if (line.trim()) throw new Error(`tests must start with "@ name", found "${line}"`); continue; }
    if (line === '<' || line.startsWith('< ')) t.input.push(line.slice(2));
    else if (line === '=>' || line.startsWith('=> ')) t.expect.push(line.slice(3));
    else t.code.push(line);
  }
  return out.map(t => ({ name: t.name, code: t.code.join('\n').trim(), input: t.input.length ? t.input.join('\n') + '\n' : '', expect: t.expect.join('\n') }));
}

// Turns raw records into the objects the app uses. Quizzes and exercises join the lesson above them.
export function build(records, lang) {
  const lessons = [], questions = [];
  for (const r of records) {
    try {
      const item = { id: r.id, kind: r.kind, lang, file: r.file, line: r.line };
      for (const [k, v] of Object.entries(r)) if (!['s', 'hint', 'kind', 'id', 'file', 'line'].includes(k)) item[k] = v;
      Object.assign(item, r.s);
      if (r.hint) item.hints = r.hint;
      if (item.choices) item.choices = parseChoices(item.choices);
      if (item.wrong) item.wrong = parseWrong(item.wrong);
      if (item.accept) item.accept = item.accept.split('\n').map(x => x.trim()).filter(Boolean);
      if (item.points) item.points = item.points.split('\n').map(x => x.replace(/^[*-] /, '').trim()).filter(Boolean);
      if (item.tests) item.tests = parseTests(item.tests);
      if (item.bugline) item.buglines = item.bugline.split(',').map(Number);
      if (r.kind === 'lesson') { item.quiz = []; lessons.push(item); } else if (r.kind === 'question') questions.push(item);
      else if (r.kind === 'quiz' || r.kind === 'exercise') {
        const lesson = lessons.at(-1);
        if (!lesson) throw new Error('it needs a lesson above it');
        item.topic ??= lesson.topic; item.lesson = lesson.id;
        if (r.kind === 'quiz') lesson.quiz.push(item);
        else { item.type = 'code'; if (lesson.exercise) throw new Error('a lesson has only one exercise'); lesson.exercise = item; }
      } else throw new Error(`unknown kind "${r.kind}"`);
    } catch (e) { throw new Error(`${r.file}:${r.line} ${r.id}: ${e.message}`); }
  }
  return { lessons, questions };
}

export const LEVELS = ['beginner', 'intermediate', 'advanced', 'expert'];
export const DIFFICULTIES = ['easy', 'medium', 'hard'];
export const TYPES = {
  output: 'What is the output?', compiles: 'Does this compile?', bug: 'Find the bug', blank: 'Fill in the blank',
  recall: 'Syntax recall', mcq: 'Multiple choice', concept: 'Explain it', code: 'Coding problem',
};

// Compares typed answers: smart punctuation, outer spaces and spacing around symbols do not matter.
export function sameAnswer(a, b, lang, exact = false) {
  const tidy = s => {
    s = s.replace(/[\u201c\u201d\u201e]/g, '"').replace(/[\u2018\u2019\u201a]/g, "'").replace(/[\u2013\u2014]/g, '--').replace(/\u2026/g, '...').replace(/\u00a0/g, ' ').trim();
    if (lang === 'python') s = s.replace(/'([^'"\\]*)'/g, '"$1"');
    // Spaces inside quotes count, spaces next to symbols do not.
    s = s.split(/("(?:[^"\\]|\\.)*")/).map((p, i) => (i % 2 ? p : p.replace(/\s+/g, ' ').replace(/ ?([^\w\s]) ?/g, '$1'))).join('');
    return (exact ? s : s.replace(/;$/, '')).trim();
  };
  return tidy(a) === tidy(b);
}

// Is a typed answer one of the accepted ones? A listed wrong answer always wins, so even a semicolon can be the point
// of a question. In Rust an extra semicolon on the last line of a block throws the value away, so it counts there too.
export function isAccepted(item, typed) {
  if (item.wrong?.some(w => sameAnswer(w.text, typed, item.lang, true))) return false;
  const after = (item.type === 'blank' ? item.code?.split('____') : item.check?.split('@@'))?.[1] ?? '';
  const last = item.lang === 'rust' && /^[ \t]*\n\s*\}/.test(after), ends = s => /;\s*$/.test(s);
  return item.accept.some(a => sameAnswer(a, typed, item.lang) && !(last && ends(typed) && !ends(a)));
}

// Compares program output: spaces at line ends and blank lines at the end do not matter.
export const tidyOutput = s => String(s ?? '').replace(/\r\n?/g, '\n').split('\n').map(l => l.trimEnd()).join('\n').trimEnd();
export const sameOutput = (a, b) => tidyOutput(a) === tidyOutput(b);
