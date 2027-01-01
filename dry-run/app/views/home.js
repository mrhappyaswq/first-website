import { h, add, rich, icon, button, iconButton, tape, plural, shuffle } from "../ui.js";
import { COURSES, lessons, allQuestions, questions } from "../content.js";
import { settings, progress, lessonDone, answered, due, streak } from "../store.js";
import { questionCard } from "./practice.js";
import { stop } from "../code.js";

export async function home() {
  const all = await allQuestions(), courses = await Promise.all(Object.keys(COURSES).map(async c => [c, await lessons(c)]));
  const pool = () => { const l = all.filter(q => q.kind === "output" && settings.langs.includes(q.lang)), base = l.length ? l : all.filter(q => q.kind === "output"); const easy = Object.keys(progress.q).length < 8 ? base.filter(q => q.level === 1) : base; return shuffle(easy.length ? easy : base).sort((a, b) => (answered(a.id)?.last ?? 0) - (answered(b.id)?.last ?? 0)); };
  const hero = h("section"), ask = q => { hero.replaceChildren(questionCard(q, { heading: "h1", onDone: () => hero.append(h("div.row", { style: "margin-top:18px" }, button("Another one", () => { stop(); ask(pool().find(x => x !== q) ?? q); hero.scrollIntoView({ block: "start" }); }, { kind: "primary" }), h("a.btn", { href: "#/practice" }, "More practice"))) }), h("p.quiet.small", { style: "margin-top:14px" }, `${COURSES[q.lang]}. `, h("a", { href: "#/practice" }, "Change languages"))); };
  ask(pool()[0]);
  const last = progress.last && courses.find(([c]) => c === progress.last.split("/")[0]), cur = last && (last[1].find(l => l.key === progress.last && !lessonDone(l.key)) ?? last[1].find(l => !lessonDone(l.key))), missed = due().filter(id => all.some(q => q.id === id)).length, days = streak();
  return h("div.view.home", h("div.top", h("h2.wordmark", { style: "flex:1;font-size:25px" }, "Dry Run"), h("a.icon-btn", { href: "#/settings", "aria-label": "Settings" }, icon("gear"))), hero,
    h("aside", { style: "margin-top:38px" },
      h("section", h("h2", cur ? "Pick up where you left off" : "Start learning"), h("div.list",
        cur ? h("a.item", { href: `#/learn/${cur.key}` }, h("span.grow", h("span.name", cur.title), h("small", `${COURSES[cur.course]}, lesson ${cur.n}`)), icon("next")) : h("a.item", { href: `#/learn/${settings.langs[0]}` }, h("span.grow", h("span.name", `${COURSES[settings.langs[0]]} from the beginning`), h("small", "Or choose another language under Learn")), icon("next")),
        missed ? h("a.item", { href: "#/practice" }, h("span.grow", h("span.name", `${plural(missed, "question")} to review`), h("small", "Ones you missed that are due again")), icon("next")) : null)),
      h("section", h("h2", "Your lessons"), h("div.stack", courses.map(([c, l]) => h("a", { href: `#/learn/${c}`, style: "display:block;color:inherit;text-decoration:none" }, h("div", { style: "display:flex;justify-content:space-between;margin-bottom:5px" }, h("span", { style: "font-weight:600" }, COURSES[c]), h("span.quiet.small", `${l.filter(x => lessonDone(x.key)).length} of ${l.length}`)), tape(l, x => lessonDone(x.key), "")))), days > 1 && h("p.quiet", { style: "margin-top:20px" }, `You’ve practised ${days} days in a row.`))));
}
