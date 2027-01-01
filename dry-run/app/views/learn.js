import { h, add, rich, inline, icon, button, iconButton, paper, tape, plural, toast } from "../ui.js";
import { lessons, COURSES, LEVELS, parseBlocks, exercise, ownLines } from "../content.js";
import { snippet, listing, miniEditor, run, ensurePack, resultPaper, openInEditor, mark, stop, running, LANGS } from "../code.js";
import { lessonDone, markLesson, visitLesson, draft, saveDraft } from "../store.js";

export async function courses() {
  const all = await Promise.all(Object.keys(COURSES).map(async c => [c, await lessons(c)]));
  return h("div.view", h("div.top", h("h1", "Learn")), h("div.list", all.map(([c, l]) => {
    const done = l.filter(x => lessonDone(x.key)).length;
    return h("a.item", { href: `#/learn/${c}` }, h("span.grow", h("span.name", COURSES[c]), h("small", done ? `${done} of ${l.length} lessons done` : `${l.length} lessons`), h("div", { style: "margin-top:7px" }, tape(l, x => lessonDone(x.key), `${done} of ${l.length} done`))), icon("next"));
  })));
}

export async function course(c) {
  const l = await lessons(c), groups = Object.keys(LEVELS).map(k => [k, l.filter(x => x.level === k)]).filter(([, x]) => x.length), next = l.find(x => !lessonDone(x.key));
  return h("div.view", h("div.top", iconButton("back", "All courses", () => { location.hash = "#/learn"; }), h("h1", COURSES[c])),
    next && h("a.btn.primary.wide", { href: `#/learn/${next.key}` }, l.some(x => lessonDone(x.key)) ? `Continue: ${next.title}` : `Start: ${next.title}`),
    h("div", { style: "height:26px" }), groups.map(([k, x]) => h("section", h("h2", LEVELS[k]), x[0].about && rich("p", x[0].about, { class: "quiet", style: "margin-bottom:12px" }),
      h("div.list", x.map(y => h("a.item", { href: `#/learn/${y.key}` }, h("span.mark", { class: lessonDone(y.key) ? "on" : "", role: "img", "aria-label": lessonDone(y.key) ? "Done" : "Not done" }, lessonDone(y.key) && icon("check")), h("span.grow", h("span.name", { style: "font-weight:550" }, y.title))))))));
}

/** multiple choice, used by quick checks and the question screens */
export function choices(options, onPick, { plain = false, quiet = false } = {}) {
  const box = h("div.options"), list = options.map(o => {
    const b = paper(o.text, { tag: "button", type: "button", cls: plain ? "plain" : "" }); if (plain) b.querySelectorAll(".ln").forEach(l => { l.innerHTML = inline(l.textContent); });
    b.onclick = () => { list.forEach(([e, x]) => { e.disabled = true; if (quiet) { if (e === b) e.append(h("span.tag", { style: "background:var(--ribbon);color:var(--on-ribbon)" }, "Your pick")); else e.classList.add("rest"); } else if (x.ok) { e.classList.add("ok"); e.append(h("span.tag", e === b ? "Right" : "Answer")); } else if (e === b) { e.classList.add("no"); e.append(h("span.tag", "Your pick")); } else e.classList.add("rest"); }); onPick(o.ok, o, box); };
    box.append(b); return [b, o];
  });
  return box;
}

function quiz(b) {
  const el = h("div.box", rich("h3", b.text)); if (b.code) el.append(listing(b.code.lang, b.code.code.replace(/^---$/m, "").trimEnd()));
  const plain = !b.options.every(o => o.text.length < 60 && !/ [a-z]+ [a-z]+ /.test(o.text.replace(/`/g, ""))) || b.options.some(o => o.text.includes("`"));
  el.append(choices(b.options, ok => add(el, [h("p.verdict", { class: ok ? "ok" : "no", role: "status" }, ok ? "Right." : "Not quite."), b.why && rich("p", b.why)]), { plain })); return el;
}

function exerciseBox(lang, b, key) {
  const start = b.start ?? "", ed = miniEditor(lang, draft(key) ?? start, t => saveDraft(key, t)), out = h("div.stack", { role: "status" });
  const check = button("Check", async () => {
    if (running()?.owner === ed) return stop(); if (!await ensurePack(lang)) return;
    const label = check.querySelector("span"), mine = ed.code, x = exercise(lang, b, mine), p = run({ lang, files: x.files, stdin: x.stdin ? x.stdin + "\n" : "", limit: 10000 }, { onStatus: s => { label.textContent = s || "Check"; } }); const j = running(); if (j) j.owner = ed;
    const r = ownLines(await p, lang, mine, x.files); label.textContent = "Check"; if (ed.code === mine) mark(ed.view, r.diagnostics); out.replaceChildren();
    const norm = s => s.replace(/[ \t]+$/gm, "").replace(/\n+$/, "");
    if (r.stage !== "run" || (r.crash && !r.out)) return add(out, [h("p.verdict.no", r.offline ? "Couldn’t run it." : "It doesn’t run yet."), resultPaper(r)]);
    if (r.code && r.err && !x.rows) return add(out, [h("p.verdict.no", /^(Syntax|Indentation|Tab)Error:/m.test(r.err) ? "There’s a syntax error." : "It stopped with an error."), resultPaper(r)]);
    if (x.rows) {
      const got = r.out.replace(/\n$/, "").split("\n"), n = x.rows.length, mine = got.slice(-n), bad = x.rows.map((w, i) => ({ ...w, got: got.length >= n ? mine[i] : got[i] })).filter(w => w.got !== w.want);
      if (!bad.length && !r.crash) return done(); add(out, [h("p.verdict.no", bad.length === n ? "Not yet." : `${n - bad.length} of ${n} right so far.`), bad.slice(0, 3).map(w => h("p", h("code", w.call), " should give ", h("code", w.want), w.got === undefined ? ", but the program stopped before that." : [", yours gave ", h("code", w.got || "nothing"), "."])), r.err && resultPaper({ ...r, out: "" })]);
    } else if (norm(r.out) === norm(x.expect) && !r.crash) done(); else add(out, [h("p.verdict.no", "Not yet."), h("p", "It should print:"), paper(x.expect), h("p", "Yours printed:"), resultPaper(r)]);
  }, { kind: "primary" });
  const done = () => { out.replaceChildren(h("p.verdict.ok", "That’s right.")); };
  const show = button("Show an answer", () => { if (sol.childElementCount) sol.replaceChildren(); else sol.append(listing(lang, b.solution)); show.querySelector("span").textContent = sol.childElementCount ? "Hide the answer" : "Show an answer"; }), sol = h("div");
  return h("div.box", h("h3", b.title), b.text.map(p => rich("p", p)), ed.el, h("div.row", check, show, button("Start over", () => { ed.code = start; out.replaceChildren(); }, { kind: "" })), out, sol);
}

export function block(b, lang, key) {
  if (b.type === "p") return rich("p", b.text); if (b.type === "h") return rich("h3", b.text); if (b.type === "ul" || b.type === "ol") return h(b.type, b.items.map(i => rich("li", i))); if (b.type === "quote") return rich("blockquote", b.text);
  if (b.type === "table") return h("table", b.rows.map(r => h("tr", r.map(c => rich("td", c))))); if (b.type === "code") return b.lang === "text" ? paper(b.code) : snippet(b);
  if (b.type === "quiz") return quiz(b); if (b.type === "exercise") return exerciseBox(lang, b, key);
}

export async function lesson(c, id) {
  const all = await lessons(c), i = all.findIndex(x => x.id === id), l = all[i]; if (!l) return course(c);
  visitLesson(l.key); const next = all[i + 1], lang = c === "general" ? "python" : c, foot = h("div.stack", { style: "margin-top:36px" });
  const finish = () => { markLesson(l.key); if (next) location.hash = `#/learn/${next.key}`; else { location.hash = `#/learn/${c}`; toast(`That’s the whole ${COURSES[c]} course.`); } };
  foot.append(button(next ? `Next: ${next.title}` : "Finish the course", finish, { kind: "primary wide" }));
  if (lessonDone(l.key)) foot.append(h("p.quiet.small", "You’ve finished this lesson. ", h("a", { href: "#", onclick: e => { e.preventDefault(); markLesson(l.key, false); toast("Marked as not done"); e.target.parentNode.remove(); } }, "Mark it as not done")));
  let n = 0; return h("div.view", h("div.top", iconButton("back", COURSES[c], () => { location.hash = `#/learn/${c}`; }), h("span.quiet", `${COURSES[c]} ${l.n} of ${all.length}`)),
    h("article.prose", h("h1", l.title), parseBlocks(l.src).map(b => block(b, lang, `${l.key}/${b.type === "exercise" ? n++ : ""}`))), foot);
}
