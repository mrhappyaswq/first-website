// Showing, editing and running code.
import * as CM from "../vendor/editor/codemirror.js";
import { h, add, button, iconButton, icon, paper, messageLines, sheet, mb, toast } from "./ui.js";
import { settings } from "./store.js";
import { run, stop, running, LANGS } from "./engines/runner.js";
import { packState, PACKS } from "./engines/pack.js";
import { jobFor, display, program } from "./content.js";
import { terminal, plainText, special } from "./terminal.js";
export { CM };

const PARSER = { python: CM.pythonLanguage, c: CM.cppLanguage, cpp: CM.cppLanguage, java: CM.javaLanguage, rust: CM.rustLanguage };
/** code as highlighted lines; tap(n) makes each line a button */
export function listing(lang, code, { lines = false, tap, gap } = {}) {
  const box = h("pre", { class: "listing" + (lines ? " lines" : ""), translate: "no" }), tag = tap ? "button.cl" : "span.cl"; let line = h(tag), n = 1;
  const start = e => { if (tap) { const k = n; e.type = "button"; e.setAttribute("aria-label", `Line ${k}: ${code.split("\n")[k - 1].trim() || "blank"}`); e.onclick = () => tap(k, e); } };
  const text = code.replace(/\t/g, "    "); start(line);
  const put = (t, cls) => { for (const [i, p] of t.split("___").entries()) { if (i) line.append(gap ??= h("span.gap", "_____")); if (p) line.append(cls ? h("span", { class: cls }, p) : p); } };
  const next = () => { box.append(line); n++; line = h(tag); start(line); };
  if (PARSER[lang]) CM.highlightCode(text, PARSER[lang].parser.parse(text), CM.classHighlighter, put, next); else for (const [i, l] of text.split("\n").entries()) { if (i) next(); put(l); }
  box.append(line);
  text.split("\n").forEach((l, i) => { const w = /^ */.exec(l)[0].length, e = box.children[i]; if (!e) return; if (w) e.style.setProperty("--in", w + "ch"); if (!l) e.textContent = "\u200b"; });
  return box;
}

const LANG = { python: CM.python, c: CM.cpp, cpp: CM.cpp, java: CM.java, rust: CM.rust };
const style = CM.HighlightStyle.define([
  { tag: [CM.tags.keyword, CM.tags.modifier, CM.tags.controlKeyword, CM.tags.operatorKeyword, CM.tags.definitionKeyword, CM.tags.moduleKeyword], color: "var(--k)", fontWeight: "600" }, { tag: [CM.tags.string, CM.tags.special(CM.tags.string), CM.tags.character], color: "var(--s)" }, { tag: [CM.tags.number, CM.tags.bool, CM.tags.null], color: "var(--n)" }, { tag: CM.tags.comment, color: "var(--c)", fontStyle: "italic" }, { tag: [CM.tags.typeName, CM.tags.className, CM.tags.namespace, CM.tags.meta, CM.tags.macroName], color: "var(--t)" },
]);
// iPhones turn straight quotes and dashes into typographic ones; code never wants that
const FIX = { "\u201c": '"', "\u201d": '"', "\u201e": '"', "\u2018": "'", "\u2019": "'", "\u2014": "--", "\u2013": "-", "\u2026": "...", "\u00a0": " " };
export const straighten = s => s.replace(/[\u201c\u201d\u201e\u2018\u2019\u2014\u2013\u2026\u00a0]/g, c => FIX[c]);
const plain = CM.EditorState.transactionFilter.of(tr => {
  if (!tr.isUserEvent("input")) return tr; let hit = false; const changes = [];
  tr.changes.iterChanges((a, b, c, d, t) => { const s = t.toString(), f = straighten(s); if (f !== s) hit = true; changes.push({ from: a, to: b, insert: f }); });
  return hit ? { changes, selection: undefined, userEvent: "input", scrollIntoView: true } : tr;
});
export const langCompartment = () => new CM.Compartment();
export function extensions(lang, onChange) {
  const unit = "    ";
  return [CM.lineNumbers(), CM.highlightActiveLineGutter(), CM.highlightSpecialChars(), CM.history(), CM.drawSelection(), CM.indentOnInput(), CM.bracketMatching(), CM.closeBrackets(), CM.autocompletion({ activateOnTyping: true, maxRenderedOptions: 30 }), CM.highlightActiveLine(), CM.highlightSelectionMatches(), CM.search({ top: true }), CM.EditorState.allowMultipleSelections.of(true), CM.indentUnit.of(unit), CM.EditorState.tabSize.of(4),
    CM.keymap.of([...CM.closeBracketsKeymap, ...CM.defaultKeymap, ...CM.searchKeymap, ...CM.historyKeymap, ...CM.completionKeymap, ...CM.lintKeymap, CM.indentWithTab]), CM.syntaxHighlighting(style), LANG[lang](), CM.lintGutter(), plain,
    CM.EditorView.contentAttributes.of({ autocorrect: "off", autocapitalize: "off", spellcheck: "false", translate: "no", "aria-label": "Code editor" }), CM.EditorView.updateListener.of(u => { if (u.docChanged) onChange?.(u.state.doc.toString(), u); })];
}
/** small editor for exercises and challenges */
export function miniEditor(lang, doc, onChange) {
  const view = new CM.EditorView({ state: CM.EditorState.create({ doc, extensions: [extensions(lang, onChange), CM.EditorView.lineWrapping] }) });
  const box = h("div.mini", view.dom); view.dom.style.setProperty("--ed", settings.editorSize + "px");
  return { el: h("div", box, keys(() => view, lang)), view, get code() { return view.state.doc.toString(); }, set code(v) { view.dispatch({ changes: { from: 0, to: view.state.doc.length, insert: v } }); } };
}
export function mark(view, diagnostics, file) {
  const doc = view.state.doc, list = [];
  for (const d of diagnostics) { if (d.file && file && d.file !== file) continue; if (!d.line || d.line > doc.lines) continue; const l = doc.line(d.line), from = Math.min(l.to, l.from + (d.col ? d.col - 1 : Math.max(0, l.text.search(/\S/)))), w = !d.col ? l.length : d.endCol > d.col ? d.endCol - d.col : /^\w+/.exec(doc.sliceString(from, l.to))?.[0].length ?? 1; list.push({ from, to: Math.min(l.to, from + w), severity: d.severity === "warning" ? "warning" : "error", message: d.message }); }
  view.dispatch(CM.setDiagnostics(view.state, list.sort((a, b) => a.from - b.from)));
}
// the row of symbols above the phone keyboard
const KEYS = { all: "()[]{}<>=\"':;,.+-*/%&|!_#\\", python: "():[]=\"'_{}.,#+-*/%<>!&|\\@", rust: "(){}&:;=<>\"'!?.,|[]_*-+/#%" };
export function keys(view, lang) {
  const ins = s => { const v = view(), r = v.state.selection.main, open = { "(": ")", "[": "]", "{": "}", '"': '"' }[s]; if (open && r.empty) { const nx = v.state.sliceDoc(r.from, r.from + 1); const pair = !nx || /[\s)\]},;]/.test(nx); if (s === '"' && nx === '"') { v.dispatch({ selection: { anchor: r.from + 1 } }); return; } v.dispatch({ changes: { from: r.from, insert: pair ? s + open : s }, selection: { anchor: r.from + 1 }, userEvent: "input.type", scrollIntoView: true }); } else { if (/[)\]}]/.test(s) && v.state.sliceDoc(r.from, r.from + 1) === s) { v.dispatch({ selection: { anchor: r.from + 1 } }); return; } v.dispatch(v.state.replaceSelection(s), { scrollIntoView: true, userEvent: "input.type" }); } };
  const key = (label, act, aria) => h("button", { type: "button", tabindex: "-1", "aria-label": aria, onpointerdown: e => e.preventDefault(), onclick: () => { act(); view().focus(); } }, label);
  return h("div.keys", { role: "toolbar", "aria-label": "Symbols" }, key("⇥", () => { const v = view(); v.state.selection.main.empty ? v.dispatch(v.state.replaceSelection("    ")) : CM.indentMore(v); }, "Indent"), key(icon("undo"), () => CM.undo(view()), "Undo"), key(icon("back"), () => CM.cursorCharLeft(view()), "Move left"), key(icon("next"), () => CM.cursorCharRight(view()), "Move right"),
    [...(KEYS[lang] ?? KEYS.all)].map(s => key(s, () => ins(s))), key(icon("redo"), () => CM.redo(view()), "Redo"));
}

/** asks before the first big download; false = the person said no */
export async function ensurePack(lang) {
  const id = LANGS[lang].pack; if (!id || !globalThis.caches) return true;
  const st = await packState(id); if (st.ready) return true;
  return !!await sheet(`Get ${PACKS[id].name}`, close => [h("p", `Running ${LANGS[lang].name} needs a one-time ${mb(st.total - st.bytes)} download. After that it works without a connection.`), h("div.row-end", button("Not now", () => close(false)), button("Download and run", () => close(true), { kind: "primary" }))]);
}

/** prints a finished run on paper */
export function resultPaper(r, { build = true } = {}) {
  const p = paper(""), rows = []; const line = (t, c) => { for (const l of t.replace(/\n$/, "").split("\n")) rows.push(h("span.ln", c ? { class: c } : null, l || "\u200b")); };
  if (r.build && (build || !r.ok)) rows.push(...messageLines(r.build)); if (r.out && special(r.out)) { const box = h("div"); terminal(box).write(r.out); rows.push(...box.children); } else if (r.out) line(r.out);
  if (r.err) rows.push(...messageLines(plainText(r.err)));
  if (r.crash) rows.push(h("span.ln.status", r.crash)); if (r.note) rows.push(h("span.ln.status", r.note)); if (!rows.length) rows.push(h("span.ln.status", "It ran and printed nothing."));
  p.replaceChildren(...rows); return p;
}
export const openInEditor = (lang, code) => { sessionStorage.setItem("dry-run-open", JSON.stringify({ lang, code })); location.hash = "#/code"; };

/** a code block with its output and buttons to run it or take it to the editor */
export function snippet(b, { showOut = true } = {}) {
  const el = h("div.snippet"), out = h("div"); el.append(listing(b.lang, display(b.code)));
  const expected = () => { const t = [b.out, b.err && b.err.split("\n").map(l => l).join("\n")].filter(x => x !== undefined).join("\n"); if (b.out !== undefined || b.err !== undefined) { const p = paper(b.out ?? ""); if (b.out === undefined) p.replaceChildren(); if (b.err) p.append(...messageLines(b.err)); out.replaceChildren(p); } return t; };
  if (showOut) expected(); el.append(out);
  if (LANGS[b.lang] && !b.flags?.includes("norun")) {
    const go = button("Run", async () => {
      if (running()?.owner === el) return stop(); if (!await ensurePack(b.lang)) return;
      const label = go.querySelector("span"), was = label.textContent; go.disabled = false;
      const p = run(jobFor(b, { limit: 15000 }), { onStatus: s => { label.textContent = s || was; } }); const j = running(); if (j) j.owner = el;
      const r = await p; label.textContent = "Run again"; out.replaceChildren(resultPaper(r, { build: false }));
    }, { icon: "play", kind: "slim" });
    el.append(h("div.tools", go, button("Edit", () => openInEditor(b.lang, program(b.lang, b.code, b.main)), { kind: "slim" })));
  }
  return el;
}
export { run, stop, running, LANGS, toast, add, iconButton };
