import { h, add, rich, inline, icon, button, iconButton, paper, sheet, shuffle, plural, toast, tape } from "../ui.js";
import { questions, allQuestions, challenges, COURSES, KINDS, DIFFICULTY, program, display, ownLines } from "../content.js";
import { snippet, listing, miniEditor, run, ensurePack, resultPaper, mark, stop, running, straighten, openInEditor, LANGS } from "../code.js";
import { packState } from "../engines/pack.js";
import { settings, setSetting, answer, answered, due, solve, solved, draft, saveDraft, dropDraft } from "../store.js";
import { choices, block } from "./learn.js";
import { starter, judge, results, langsFor, fname, complaints } from "../harness.js";

/* ---- one question ---- */
const squash = (s, lang) => straighten(s).trim().replace(/;+$/, "").replace(/("(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*')|\s+/g, (m, q) => q ? (lang === "python" || lang === "general" ? '"' + q.slice(1, -1) + '"' : q) : " ").replace(/ ?([^\w"' ]) ?/g, "$1").trim();
const runLang = q => q.code?.lang && q.code.lang !== "text" ? q.code.lang : q.lang === "general" ? "python" : q.lang;
export const plainOptions = q => q.kind === "choice" || q.options.every(o => o.text.replace(/\\n/g, " ").length > 44 && !o.text.includes("\n"));

/** renders a question; quiet = don't reveal the answer (timed interview) */
export function questionCard(q, { onDone, quiet = false, heading = "h2" } = {}) {
  const lang = runLang(q), el = h("div.stack"), after = h("div.stack", { role: "status" }); let finished = false;
  const explain = (right, mine) => {
    if (finished) return; finished = true; answer(q.id, right);
    if (!quiet) { add(after, [h("p.verdict", { class: right ? "ok" : "no" }, right ? "Right." : "Not quite."), ...explanation(q)]); }
    onDone?.(right, mine);
  };
  add(el, rich(heading, q.text)); const why = explanation;
  if (q.kind === "bug") {
    const box = listing(lang, display(q.code.code), { lines: true, tap: (n, e) => { const ok = q.line.includes(n); [...box.children].forEach((c, i) => { c.disabled = true; if (!quiet && q.line.includes(i + 1)) c.classList.add("hit"); }); if (!ok || quiet) e.classList.add(quiet ? "hit" : "miss"); explain(ok, `Line ${n}`); } }); el.append(box, after); return el;
  }
  if (q.kind === "write") {
    const gap = h("span.gap", "_____"), input = h("input.mono", { type: "text", autocapitalize: "off", autocomplete: "off", autocorrect: "off", spellcheck: "false", enterkeyhint: "done", "aria-label": "Your code", placeholder: "Type the missing code" });
    input.oninput = () => { gap.textContent = straighten(input.value) || "_____"; gap.classList.toggle("full", !!input.value); };
    if (q.code) { el.append(listing(lang, display(q.code.code), { gap })); if (q.out !== undefined) add(el, [h("p.quiet.small", "It should print"), paper(q.out)]); }
    const status = h("p.quiet.small", { role: "status" }), go = h("button.btn.primary", { type: "submit" }, "Check");
    const form = h("form.stack", { onsubmit: async e => {
      e.preventDefault(); const mine = straighten(input.value).trim(); if (!mine || finished) return; input.blur();
      if (q.accept.some(a => squash(a, lang) === squash(mine, lang))) return end(true);
      const pack = LANGS[lang].pack, can = q.code && q.out !== undefined && (pack ? (await packState(pack)).ready : navigator.onLine);
      if (can) { go.disabled = true; status.textContent = "Trying your version…"; const code = q.code.code.replaceAll("___", mine), files = { [LANGS[lang].main]: program(lang, code, q.code.main) }, r = ownLines(await run({ lang, files, limit: 8000 }), lang, display(code), files); go.disabled = false; status.textContent = ""; if (!r.offline && !r.stopped) return end(r.ok && r.out.trimEnd() === q.out.trimEnd(), r); }
      end(false, null, true);
    } }, input, h("div.row", go, !quiet && button("I don’t know", () => end(false))), status);
    const end = (ok, r, unsure) => {
      const mine = straighten(input.value).trim(); form.remove(); if (quiet) return explain(ok, mine);
      const answerLine = [h("p.quiet.small", ok ? "The usual way to write it" : "One way to write it"), listing(lang, q.accept[0])];
      if (unsure) { const box = h("div.stack", h("p", "That’s not one of the usual answers. Compare it with this one:"), ...answerLine, h("div.row", button("Mine works too", () => { box.remove(); el.insertBefore(h("div.stack", ...answerLine), after); explain(true); }), button("Mine was wrong", () => { box.remove(); el.insertBefore(h("div.stack", ...answerLine), after); explain(false); }))); el.insertBefore(box, after); return; }
      add(el, []); el.insertBefore(h("div.stack", ...(r && !ok ? [h("p.quiet.small", "Yours gave"), resultPaper(r)] : []), ...answerLine), after); explain(ok);
    };
    el.append(form, after); return el;
  }
  if (q.code) el.append(listing(lang, display(q.code.code), { lines: display(q.code.code).split("\n").length > 7 }));
  if (q.kind === "concept") {
    const row = h("div.row", button("Show the answer", () => { row.replaceChildren(); add(after, [...why(q), h("p.quiet.small", "Did you have it?"), row]); add(row, [button("Yes, I knew it", () => grade(true), { kind: "primary" }), button("Not yet", () => grade(false))]); el.append(after); }, { kind: "primary" })), grade = ok => { row.replaceChildren(h("p.quiet", ok ? "Marked as known." : "It’ll come back in your review.")); if (!finished) { finished = true; answer(q.id, ok); onDone?.(ok); } };
    el.append(rich("p", "Say your answer out loud, then compare.", { class: "quiet" }), row); return el;
  }
  el.append(choices(quiet ? shuffle(q.options) : shuffle(q.options), (ok, o) => explain(ok, o.text), { plain: plainOptions(q), quiet }), after); return el;
}
function explanation(q) {
  const lang = runLang(q), out = q.why.map(b => b.type === "code" ? listing(b.lang, display(b.code)) : block(b));
  if (q.fix) out.push(h("p.quiet.small", "Fixed"), listing(lang, display(q.fix.code)));
  if (q.code && q.kind !== "write" && !q.code.flags.includes("norun") && LANGS[lang]) { const s = snippet({ ...q.code, in: q.in }, { showOut: false }); s.firstChild.remove(); out.push(s); }
  return out;
}

/* ---- choosing what to practise ---- */
const listWords = (items, max = 3) => items.length > max ? `${items.slice(0, max - 1).join(", ")} and ${items.length - max + 1} more` : items.length > 1 ? `${items.slice(0, -1).join(", ")} and ${items.at(-1)}` : items[0];
const KIND_WORDS = { output: "what’s the output", write: "write the line", bug: "find the bug", choice: "pick the answer", concept: "explain it" };
function pickMany(title, all, key, redraw) {
  return sheet(title, close => { const on = new Set(settings[key]); return [Object.entries(all).map(([k, name]) => h("label.pick", h("input", { type: "checkbox", checked: on.has(k), onchange: e => { e.target.checked ? on.add(k) : on.delete(k); } }), name)), h("div.row-end", button("All", () => { setSetting(key, Object.keys(all)); close(); }), button("Done", () => { setSetting(key, on.size ? Object.keys(all).filter(k => on.has(k)) : Object.keys(all)); close(); }, { kind: "primary" }))]; }).then(redraw);
}
const pickLevel = redraw => sheet("How hard?", close => [[0, "Any level"], [1, "Easy"], [2, "Medium"], [3, "Hard"]].map(([k, name]) => h("label.pick", h("input", { type: "radio", name: "lv", checked: settings.level === k, onchange: () => { setSetting("level", k); close(); } }), name))).then(redraw);
export function sentence(redraw) {
  const allL = settings.langs.length === Object.keys(COURSES).length, allK = settings.kinds.length === Object.keys(KINDS).length;
  return h("p.say", "Ask me ", h("button", { type: "button", onclick: () => pickMany("Kinds of question", KINDS, "kinds", redraw) }, allK ? "any kind of" : `“${listWords(settings.kinds.map(k => KIND_WORDS[k]), 2)}”`), settings.level ? " " : " ", "question about ", h("button", { type: "button", onclick: () => pickMany("Languages", COURSES, "langs", redraw) }, allL ? "everything" : listWords(settings.langs.map(l => COURSES[l]))), ", at ", h("button", { type: "button", onclick: () => pickLevel(redraw) }, settings.level ? `${DIFFICULTY[settings.level].toLowerCase()} level` : "any level"), ".");
}
const chosen = all => all.filter(q => settings.langs.includes(q.lang) && settings.kinds.includes(q.kind) && (!settings.level || q.level === settings.level));
/** unseen first, then longest ago */
const order = l => shuffle(l).sort((a, b) => (answered(a.id)?.last ?? 0) - (answered(b.id)?.last ?? 0));

let session = null;
const begin = (list, extra = {}) => { session = { list, at: 0, results: [], mine: [], started: Date.now(), ...extra }; if (location.hash === "#/practice/session") dispatchEvent(new HashChangeEvent("hashchange")); else location.hash = "#/practice/session"; };

export async function home() {
  const all = await allQuestions(), ch = await challenges(), el = h("div.view");
  const draw = () => {
    const pool = chosen(all), missed = due().filter(id => all.some(q => q.id === id)), seen = pool.filter(q => answered(q.id)).length;
    el.replaceChildren(h("div.top", h("h1", "Practice")), sentence(draw), h("p.quiet", { style: "margin:14px 0 16px" }, pool.length ? `${plural(pool.length, "question")}, ${seen} seen.` : "Nothing matches. Tap an underlined part to widen it."),
      button(`Start ${plural(Math.min(10, pool.length), "question")}`, () => begin(order(pool).slice(0, 10)), { kind: "primary wide", disabled: !pool.length }),
      h("section", { style: "margin-top:30px" }, h("div.list",
        h("button.item", { type: "button", disabled: !missed.length, onclick: () => begin(missed.slice(0, 20).map(id => all.find(q => q.id === id)), { review: true }) }, icon("undo"), h("span.grow", h("span.name", "Review what you missed"), h("small", missed.length ? `${plural(missed.length, "question")} ready` : "Nothing waiting. Missed questions come back here.")), missed.length > 0 && icon("next")),
        h("button.item", { type: "button", onclick: () => mock(all) }, icon("clock"), h("span.grow", h("span.name", "Timed interview"), h("small", "12 questions in 20 minutes, answers at the end")), icon("next")),
        h("a.item", { href: "#/practice/challenges" }, icon("code"), h("span.grow", h("span.name", "Coding challenges"), h("small", `${ch.filter(c => solved(c.id)).length} of ${ch.length} solved`)), icon("next")),
        h("a.item", { href: "#/practice/all" }, icon("search"), h("span.grow", h("span.name", "Browse every question"), h("small", `${all.length} questions`)), icon("next")))));
  };
  draw(); return el;
}
function mock(all) {
  const pool = all.filter(q => settings.langs.includes(q.lang) && q.kind !== "concept"), take = (k, n) => order(pool.filter(q => q.kind === k)).slice(0, n);
  let list = [...take("output", 5), ...take("write", 3), ...take("bug", 2), ...take("choice", 2)]; if (list.length < 12) list = [...list, ...order(pool.filter(q => !list.includes(q)))].slice(0, 12);
  sheet("Timed interview", close => [h("p", `${list.length} questions about ${listWords(settings.langs.map(l => COURSES[l]))}. You have 20 minutes, and you’ll see the answers at the end.`), h("div.row-end", button("Cancel", () => close()), button("Start the clock", () => close(true), { kind: "primary" }))]).then(ok => ok && begin(shuffle(list), { ends: Date.now() + 20 * 6e4 }));
}

export function sessionView() {
  const s = session; if (!s) { location.hash = "#/practice"; return h("div"); }
  const el = h("div.view"), count = h("span.quiet"), fill = h("i"), clock = h("span", { role: "timer", style: "font-weight:700" }), body = h("div"), foot = h("div", { style: "margin-top:26px" });
  const quit = async () => { if (s.at > 0 && s.at < s.list.length && s.ends) { const { confirm } = await import("../ui.js"); if (!await confirm("Leave the interview?", "Your answers so far are saved, but this interview will end.", "Leave")) return; } session = null; location.hash = "#/practice"; };
  el.append(h("div.top", iconButton("close", "Leave", quit), count, h("span", { style: "flex:1" }), clock), h("div.bar", { style: "margin:-8px 0 22px" }, fill), body, foot);
  let seen = false; const tick = () => { const left = s.ends - Date.now(); if (el.isConnected) seen = true; else if (seen) return clearInterval(s.tick); if (left <= 0 && s.at < s.list.length) return finish(true); clock.textContent = s.at < s.list.length ? `${Math.floor(left / 6e4)}:${String(Math.floor(left / 1e3) % 60).padStart(2, "0")}` : ""; };
  const show = () => {
    if (s.at >= s.list.length) return finish(); const q = s.list[s.at]; count.textContent = `${s.at + 1} of ${s.list.length}`; fill.style.width = `${s.at / s.list.length * 100}%`; foot.replaceChildren();
    body.replaceChildren(h("p.quiet.small", { style: "margin-bottom:6px" }, `${COURSES[q.lang]}, ${DIFFICULTY[q.level].toLowerCase()}`), questionCard(q, { quiet: !!s.ends, onDone: (ok, mine) => { s.results[s.at] = ok; if (!ok) s.mine[s.at] = mine; fill.style.width = `${(s.at + 1) / s.list.length * 100}%`; const n = button(s.at + 1 < s.list.length ? "Next question" : "See how you did", () => { stop(); s.at++; scrollTo(0, 0); show(); }, { kind: "primary wide" }); foot.replaceChildren(n); if (!s.ends) return; } }));
    if (s.ends && q.kind !== "concept") foot.append(button("Skip", () => { answer(q.id, false); s.results[s.at] = false; s.at++; scrollTo(0, 0); show(); }, { kind: "wide" }));
  };
  const finish = late => {
    clearInterval(s.tick); stop(); const left = s.list.length - s.results.length; s.at = s.list.length; const right = s.results.filter(Boolean).length, n = s.list.length, wrong = s.list.filter((_, i) => s.results[i] === false); fill.style.width = "100%"; count.textContent = ""; clock.textContent = "";
    body.replaceChildren(h("h1", `${right} of ${n} right`), h("p", { style: "margin:10px 0 22px" }, late && (left ? `Time’s up, with ${plural(left, "question")} to go. ` : "Time’s up. "), right === n ? "Nothing to go over. Try a harder level next." : wrong.length === 1 ? "The one you missed will come back in your review. Go over it now while it’s fresh:" : wrong.length ? `The ${wrong.length} you missed will come back in your review. Go over them now while they’re fresh:` : "Have a look at the ones you didn’t reach:"),
      h("div.list", (s.ends ? s.list : wrong).map(q => { const i = s.list.indexOf(q), d = h("details", h("summary.item", { style: "cursor:pointer" }, h("span.mark", { class: s.results[i] ? "on" : "" }, icon(s.results[i] ? "check" : "close")), h("span.grow", rich("span", q.text, { class: "name" }), h("small", `${COURSES[q.lang]}, ${q.topic}`)), icon("down"))); d.addEventListener("toggle", () => { if (d.open && d.children.length === 1) d.append(h("div.stack", { style: "padding:4px 0 20px" }, answerCard(q, s.mine[i]))); }); return d; })));
    foot.replaceChildren(h("div.row", button("Back to practice", () => { session = null; location.hash = "#/practice"; }, { kind: "primary" }), button("Go again", () => { const again = s.list; session = null; begin(order(again), s.ends ? { ends: Date.now() + 20 * 6e4 } : {}); }))); scrollTo(0, 0);
  };
  if (s.ends) { s.tick = setInterval(tick, 500); tick(); } show(); return el;
}
/** the question with its answer filled in, after a wrong answer of their own */
function answerCard(q, mine) {
  const lang = runLang(q), out = mine ? [h("p.quiet.small", "You answered"), q.kind === "write" ? listing(lang, mine) : q.kind === "bug" || plainOptions(q) ? rich("p", mine) : paper(mine), h("p.quiet.small", "The answer")] : [];
  if (q.kind === "bug") { const l = listing(lang, display(q.code.code), { lines: true }); [...l.children].forEach((c, i) => { if (q.line.includes(i + 1)) c.classList.add("hit"); }); out.push(l); } else if (q.code) out.push(listing(lang, display(q.kind === "write" ? q.code.code.replaceAll("___", q.accept[0]) : q.code.code)));
  if (q.options.length) out.push(plainOptions(q) ? rich("p", q.options.find(o => o.ok).text, { style: "font-weight:650" }) : paper(q.options.find(o => o.ok).text)); return [...out, ...explanation(q)];
}

export async function browse() {
  const all = await allQuestions(), el = h("div.view"), results_ = h("div"), input = h("input", { type: "search", placeholder: "Search, e.g. slice or HashMap", "aria-label": "Search questions", autocapitalize: "off" }); let head = h("div");
  const draw = () => {
    const words = input.value.toLowerCase().split(/\s+/).filter(Boolean), l = chosen(all).filter(q => words.every(w => `${q.text} ${q.topic} ${q.code?.code ?? ""} ${COURSES[q.lang]}`.toLowerCase().includes(w))), by = {};
    for (const q of l) (by[`${COURSES[q.lang]}: ${q.topic}`] ??= []).push(q); const n = sentence(draw); head.replaceWith(n); head = n;
    results_.replaceChildren(h("p.quiet", { style: "margin:14px 0" }, l.length ? plural(l.length, "question") : "No questions match. Try another word, or widen the choices above."), ...Object.entries(by).map(([t, x]) => h("section", h("h2", t), h("div.list", x.map(q => { const a = answered(q.id); return h("a.item", { href: `#/practice/q/${q.id}` }, h("span.mark", { class: a?.ok && a.box > 0 ? "on" : "" }, a?.ok && a.box > 0 && icon("check")), h("span.grow", rich("span", q.text === "What does this print?" ? (display(q.code.code).split("\n").findLast(x => x.trim() && !/^[}\])\s;]*$/.test(x)) ?? q.text).trim() : q.text, { class: "name", style: "font-weight:500" }), h("small", `${KINDS[q.kind]} ${DIFFICULTY[q.level]}`)), icon("next")); })))));
  };
  input.oninput = draw; add(el, [h("div.top", iconButton("back", "Practice", () => { location.hash = "#/practice"; }), h("h1", "Every question")), head, h("div", { style: "margin-top:16px" }, input), results_]); draw(); return el;
}
export async function single(id) {
  const all = await questions(id.split("-")[0]), q = all.find(x => x.id === id); if (!q) return browse();
  const foot = h("div", { style: "margin-top:26px" }), same = all.filter(x => x.topic === q.topic), next = same[(same.indexOf(q) + 1) % same.length];
  return h("div.view", h("div.top", iconButton("back", "Back", () => history.length > 1 ? history.back() : (location.hash = "#/practice/all")), h("span.quiet", `${COURSES[q.lang]}, ${q.topic}`)), questionCard(q, { onDone: () => next !== q && foot.append(button(`Another on ${q.topic}`, () => { location.replace(`#/practice/q/${next.id}`); }, { kind: "primary wide" })) }), foot);
}

/* ---- coding challenges ---- */
export async function challengeList() {
  const all = await challenges(); return h("div.view", h("div.top", iconButton("back", "Practice", () => { location.hash = "#/practice"; }), h("h1", "Coding challenges")), h("p.quiet", { style: "margin-bottom:18px" }, "Write a function, run it against the tests, then compare with a worked answer. Do each one in any language."),
    [1, 2, 3].map(l => [l, all.filter(c => c.level === l)]).filter(([, x]) => x.length).map(([l, x]) => h("section", h("h2", DIFFICULTY[l]), h("div.list", x.map(c => h("a.item", { href: `#/practice/challenge/${c.id}` }, h("span.mark", { class: solved(c.id) ? "on" : "" }, solved(c.id) && icon("check")), h("span.grow", h("span.name", { style: "font-weight:600" }, c.title), h("small", c.topic + (solved(c.id) ? `. Solved in ${Object.keys(solved(c.id)).map(k => LANGS[k].name).join(", ")}` : ""))), icon("next")))))));
}
/** a value the way the language writes it */
const show = (v, lang) => Array.isArray(v) ? `[${v.map(x => show(x, lang)).join(", ")}]` : lang === "python" && (v === null || typeof v === "boolean") ? { null: "None", true: "True", false: "False" }[v] : JSON.stringify(v) ?? "null";
export async function challenge(id) {
  const c = (await challenges()).find(x => x.id === id); if (!c) return challengeList();
  const langs = langsFor(c); let lang = langs.includes(settings.challengeLang) ? settings.challengeLang : langs[0]; const slot = h("div.stack"), samples = h("div.stack"), args = t => c.sig.params.map((p, i) => `${p.name} = ${show(t.args[i], lang)}`).join(", ");
  const mount = () => {
    samples.replaceChildren(...c.tests.slice(0, 2).map(t => h("p", h("code", args(t)), " gives ", h("code", show(t.want, lang)))));
    const key = `ch/${id}/${lang}`, ed = miniEditor(lang, draft(key) ?? starter(c, lang), t => saveDraft(key, t)), out = h("div.stack", { role: "status" }), sol = h("div.stack");
    const go = button("Run the tests", async () => {
      if (running()?.owner === ed) return stop(); const mine = ed.code, f = fname(c, lang); if (!new RegExp(`\\b${f}\\b`).test(mine)) return out.replaceChildren(h("p.verdict.no", "There’s nothing to test yet."), h("p", "The tests call a function named ", h("code", f), ". Give yours that name."));
      if (!await ensurePack(lang)) return; const label = go.querySelector("span"), job = judge(c, lang, mine), p = run(job, { onStatus: s => { label.textContent = s || "Run the tests"; } }); const j = running(); if (j) j.owner = ed;
      const r = ownLines(await p, lang, mine, job.files); label.textContent = "Run the tests"; if (ed.code === mine) mark(ed.view, r.diagnostics); out.replaceChildren(); if (!r.ran && r.stage !== "run") return add(out, [h("p.verdict.no", r.offline ? "Couldn’t run it." : "It doesn’t compile yet."), resultPaper(r)]);
      const { tests, printed } = results(c, r.out), ok = tests.filter(t => t.ok).length, at = tests.findIndex(t => !t.ran), err = complaints(c, r.err), fault = (r.crash || err) && resultPaper({ ...r, err, out: "", build: "" });
      if (at === 0 && /^(Syntax|Indentation|Tab)Error:/m.test(err)) return add(out, [h("p.verdict.no", "There’s a syntax error."), fault]);
      const right = ok === tests.length, unsafe = right && /(runtime|memory) error:/.test(err), all = right && !unsafe; if (all) solve(c.id, lang);
      add(out, [h("p.verdict", { class: all ? "ok" : "no" }, all ? `All ${tests.length} tests pass.` : unsafe ? "The answers are right, but something went wrong on the way." : at >= 0 ? `It stopped on test ${at + 1} of ${tests.length}.` : `${ok} of ${tests.length} tests pass.`), all && c.why && rich("p", c.why), fault, h("div", tests.map((t, i) => h("details.case", { class: t.ok ? "ok" : "no", open: !t.ok && tests.findIndex(x => !x.ok) === i }, h("summary", h("span.st", t.ok ? "Pass" : t.ran ? "Fail" : i === at ? "Stopped" : "Not run"), h("code", show(t.args, lang).slice(1, -1).slice(0, 60))), h("dl", h("dt", "Input"), h("dd", args(t)), h("dt", "Expected"), h("dd", show(t.want, lang)), t.ran && [h("dt", "Yours"), h("dd", show(t.got, lang))])))), printed && [h("p.quiet.small", "Your program printed"), paper(printed)]]);
    }, { kind: "primary" });
    const text = c.solutions[lang] ? "Show an answer" : "Show a Python answer", tog = button(text, () => { if (sol.childElementCount) { sol.replaceChildren(); tog.querySelector("span").textContent = text; } else { const l = c.solutions[lang] ? lang : "python"; add(sol, [listing(l, c.solutions[l]), c.why && rich("p", c.why)]); tog.querySelector("span").textContent = "Hide the answer"; } });
    let hint = 0; const hints = h("div.stack"), hb = c.hints.length ? button("Hint", () => { if (hint < c.hints.length) hints.append(rich("p", c.hints[hint++])); if (hint >= c.hints.length) hb.disabled = true; }) : null;
    const pick = h("select", { "aria-label": "Language", class: "btn slim", onchange: e => { stop(); lang = e.target.value; setSetting("challengeLang", lang); mount(); } }, langs.map(l => h("option", { value: l, selected: l === lang }, LANGS[l].name)));
    slot.replaceChildren(h("div.row", pick, button("Start over", () => { dropDraft(key); mount(); }, { kind: "slim" })), ed.el, h("div.row", go, hb, tog), hints, out, sol);
  };
  mount();
  return h("div.view", h("div.top", iconButton("back", "Challenges", () => { location.hash = "#/practice/challenges"; }), h("span.quiet", `${DIFFICULTY[c.level]}, ${c.topic}`)), h("div.prose", h("h1", c.title), c.text.map(p => p.startsWith("- ") ? h("ul", p.slice(2).split(/ - /).map(i => rich("li", i))) : rich("p", p)), samples), h("div", { style: "height:20px" }), slot);
}
