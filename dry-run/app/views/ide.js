// The Code screen: projects, files, editor and console.
import { h, add, rich, icon, button, iconButton, sheet, ask, confirm, toast, saveFile, pickFile, plural, messageLines, tidyCarets } from "../ui.js";
import { CM, extensions, keys, mark, run, stop, running, ensurePack, LANGS } from "../code.js";
import { ORDER, interactive, sendInput, endInput, warm } from "../engines/runner.js";
import { missingIncludes, blankOut } from "../wrap.js";
import { settings, setSetting, projects, getProject, putProject, deleteProject, newId } from "../store.js";
import { zip } from "../zip.js";
import { terminal, plainText } from "../terminal.js";

const SAMPLE = {
  python: 'name = input("What\'s your name? ")\nprint(f"Hello, {name}!")\n',
  c: '#include <stdio.h>\n\nint main(void) {\n    int n;\n    printf("Pick a number: ");\n    if (scanf("%d", &n) == 1) {\n        printf("%d doubled is %d\\n", n, n * 2);\n    }\n    return 0;\n}\n',
  cpp: '#include <iostream>\n#include <string>\n\nint main() {\n    std::string name;\n    std::cout << "What\'s your name? ";\n    std::getline(std::cin, name);\n    std::cout << "Hello, " << name << "!\\n";\n}\n',
  java: 'import java.util.Scanner;\n\npublic class Main {\n    public static void main(String[] args) {\n        Scanner in = new Scanner(System.in);\n        System.out.print("What\'s your name? ");\n        System.out.println("Hello, " + in.nextLine() + "!");\n    }\n}\n',
  rust: 'fn main() {\n    let name = "Rust";\n    println!("Hello, {name}!");\n}\n',
};
const READS = { python: /\binput\s*\(|\bstdin\b/, c: /\b(scanf|getchar|fgets|fgetc|getline)\b/, cpp: /\bcin\b|\bscanf\b/, java: /System\.in\b/, rust: /\bstdin\s*\(/ };
let P = null, view = null, file = null, saveTimer, dirty = null, states = {}, shown = null, edited = () => {};
const flush = async () => { clearTimeout(saveTimer); const p = dirty; dirty = null; if (p) await putProject(p).catch(() => toast("Couldn’t save: storage is full or blocked.")); };
const save = () => { dirty = P; clearTimeout(saveTimer); saveTimer = setTimeout(flush, 400); };
addEventListener("pagehide", flush); document.addEventListener("visibilitychange", () => { if (document.hidden) flush(); });
const create = async (lang, files, name) => { const n = name ?? (await uniqueName(LANGS[lang].name)); P = { id: newId(), name: n, lang, files: files ?? { [LANGS[lang].main]: SAMPLE[lang] } }; await putProject(P).catch(() => {}); setSetting("codeLang", lang); localStorage.setItem("dry-run-project", P.id); return P; };
async function uniqueName(base) { const have = new Set((await projects()).map(p => p.name)); if (!have.has(base)) return base; for (let i = 2; ; i++) if (!have.has(`${base} ${i}`)) return `${base} ${i}`; }

export async function ide() {
  await flush();
  const incoming = sessionStorage.getItem("dry-run-open");
  if (incoming) { sessionStorage.removeItem("dry-run-open"); const { lang, code } = JSON.parse(incoming), old = (await projects()).find(p => p.scratch && p.lang === lang); P = { id: old?.id ?? newId(), name: `Scratch ${LANGS[lang].name}`, lang, files: { [LANGS[lang].main]: code }, scratch: true }; await putProject(P).catch(() => {}); localStorage.setItem("dry-run-project", P.id); }
  else P = (P && await getProject(P.id)) ?? await getProject(localStorage.getItem("dry-run-project")) ?? (await projects())[0] ?? await create(settings.codeLang);
  file = P.files[P.open] !== undefined ? P.open : LANGS[P.lang].main in P.files ? LANGS[P.lang].main : Object.keys(P.files)[0];
  // coming back to the same project keeps the cursor and the undo history, as long as the text is still the same
  if (shown?.id === P.id && view) states[shown.file] = view.state; else states = {};
  for (const f of Object.keys(states)) if (states[f].doc.toString() !== P.files[f]) delete states[f];
  view?.destroy(); view = null;

  const el = h("div.ide"), name = h("span"), tabs = h("div.files", { role: "tablist", "aria-label": "Files" }), ed = h("div.ed"), goLabel = h("span", "Run"), go = h("button.btn.primary.slim", { type: "button", onclick: () => start() }, icon("play"), goLabel);
  const screen = h("div.paper", { "aria-live": "polite" }), scroll = h("div.scroll", screen), status = h("span", "Output"), meter = h("div.meter"), field = h("input.mono", { type: "text", "aria-label": "Input for the program", autocapitalize: "off", autocomplete: "off", autocorrect: "off", spellcheck: "false", enterkeyhint: "send", placeholder: "Type a line" });
  const stdin = h("form.stdin", { hidden: true, onsubmit: e => { e.preventDefault(); const t = field.value; field.value = ""; print(t + "\n", "typed"); sendInput(t + "\n"); } }, field, h("button.btn.slim.primary", { type: "submit" }, "Enter"), button("End", () => endInput(), { kind: "slim", title: "Signal end of input" }));
  const pre = h("textarea", { rows: 2, "aria-label": "Program input", placeholder: "This program reads input. Type it here first, one line per answer.", autocapitalize: "off", autocorrect: "off", spellcheck: "false", style: "margin:0;font:400 16px/1.4 var(--mono)" }), preBox = h("div.stdin", { hidden: true }, pre);
  const con = h("section.console", { "aria-label": "Program output" }, meter, h("div.console-top", h("button", { type: "button", onclick: () => con.classList.toggle("open"), "aria-label": "Show or hide output" }, h("span.fold", icon("hide")), status), iconButton("copy", "Copy output", () => { navigator.clipboard?.writeText(plainText(raw)).then(() => toast("Copied")); }), iconButton("trash", "Clear output", () => clear())), scroll, preBox, stdin);
  if (matchMedia("(min-width: 860px)").matches) con.classList.add("open");
  add(el, [h("div.ide-top", h("button.ide-name", { type: "button", onclick: projectSheet, "aria-label": "Projects" }, name, icon("down")), iconButton("search", "Find in file", () => CM.openSearchPanel(view)), go), tabs, ed, keys(() => view, P.lang), con]);

  /* console */
  const term = terminal(screen); let raw = ""; const clear = () => { raw = ""; term.end(); screen.replaceChildren(); };
  const pending = []; let frame = 0;
  const flushOut = () => { frame = 0; const stick = scroll.scrollHeight - scroll.scrollTop - scroll.clientHeight < 60; for (const [t, cls] of pending.splice(0)) term.write(t, cls); if (stick) scroll.scrollTop = scroll.scrollHeight; };
  const print = (t, cls) => { raw += t; pending.push([t, cls]); frame ||= requestAnimationFrame(flushOut); if (document.hidden) flushOut(); };
  const say = t => { flushOut(); term.end(); screen.append(h("span.ln.status", t)); raw += t + "\n"; scroll.scrollTop = scroll.scrollHeight; };

  const editorFor = f => states[f] ??= CM.EditorState.create({ doc: P.files[f], extensions: extensions(P.lang, t => { P.files[f] = t; save(); edited(); }) });
  const reads = () => { preBox.hidden = interactive() || P.lang === "rust" || !Object.values(P.files).some(t => READS[P.lang].test(blankOut(t))); }; edited = reads;
  const show = f => { if (view && file) states[file] = view.state; file = f; P.open = f; shown = { id: P.id, file: f }; if (!view) { view = new CM.EditorView({ state: editorFor(f), parent: ed }); view.dom.style.setProperty("--ed", settings.editorSize + "px"); } else view.setState(editorFor(f)); drawTabs(); };
  function drawTabs() { name.textContent = P.name; tabs.replaceChildren(...Object.keys(P.files).map(f => h("button", { type: "button", role: "tab", "aria-selected": String(f === file), onclick: () => f === file ? fileSheet(f) : show(f), title: f === file ? "Rename or delete" : f }, f)), h("button", { type: "button", "aria-label": "New file", onclick: addFile }, icon("plus"))); }
  async function addFile() { const e = LANGS[P.lang].ext, f = await ask("New file", "File name", "", "Create"); if (!f) return; const n = /\.\w+$/.test(f) ? f : `${f}.${e}`; if (P.files[n] !== undefined) return toast(`${n} already exists`); P.files[n] = P.lang === "java" && n.endsWith(".java") ? `public class ${n.slice(0, -5)} {\n\n}\n` : ""; save(); show(n); }
  async function fileSheet(f) {
    const act = await sheet(f, close => h("div.list", h("button.item", { type: "button", onclick: () => close("rename") }, "Rename"), h("button.item", { type: "button", onclick: () => close("save") }, "Download this file"), Object.keys(P.files).length > 1 && h("button.item", { type: "button", onclick: () => close("delete"), style: "color:var(--wrong)" }, "Delete")));
    if (act === "rename") { const n = await ask("Rename file", "File name", f); if (!n || n === f) return; if (P.files[n] !== undefined) return toast(`${n} already exists`); P.files = Object.fromEntries(Object.entries(P.files).map(([k, v]) => [k === f ? n : k, v])); states = {}; file = null; save(); show(n); }
    if (act === "save") saveFile(f, P.files[f]);
    if (act === "delete" && await confirm(`Delete ${f}?`, "This can’t be undone.", "Delete", "danger")) { delete P.files[f]; delete states[f]; file = null; save(); show(Object.keys(P.files)[0]); }
  }
  const reopen = async p => { P = p; localStorage.setItem("dry-run-project", p.id); location.replace("#/code?" + p.id); };
  async function projectSheet() {
    await flush(); await putProject(P).catch(() => {}); const all = await projects();
    const act = await sheet("Projects", close => [h("div.row", ORDER.map(l => button(`New ${LANGS[l].name}`, () => close({ make: l }), { kind: "slim" }))), h("div.list", { style: "margin-top:16px" }, all.map(p => h("button.item", { type: "button", onclick: () => close({ open: p }) }, h("span.grow", h("span.name", p.name), h("small", `${LANGS[p.lang].name}, ${plural(Object.keys(p.files).length, "file")}`)), p.id === P.id && icon("check")))),
      h("h3", { style: "margin-top:24px" }, P.name), h("div.row", button("Rename", () => close({ rename: 1 }), { kind: "slim" }), button("Duplicate", () => close({ copy: 1 }), { kind: "slim" }), button("Download", () => close({ save: 1 }), { kind: "slim" }), button("Add files from device", () => close({ load: 1 }), { kind: "slim" }), button("Delete", () => close({ del: 1 }), { kind: "slim danger" }))]);
    if (!act) return;
    if (act.make) reopen(await create(act.make)); if (act.open) reopen(act.open);
    if (act.rename) { const n = await ask("Rename project", "Project name", P.name); if (n) { P.name = n; delete P.scratch; save(); drawTabs(); } }
    if (act.copy) reopen(await create(P.lang, { ...P.files }, await uniqueName(P.name)));
    if (act.save) { const f = Object.entries(P.files); f.length === 1 ? saveFile(f[0][0], f[0][1]) : saveFile(`${P.name.replace(/[^\w -]/g, "")}.zip`, zip(P.files), "application/zip"); }
    if (act.load) { const l = await pickFile("", true); for (const f of l) { if (f.size > 2e6) { toast(`${f.name} is too big`); continue; } P.files[f.name] = await f.text(); delete states[f.name]; } if (l.length) { save(); file = null; show(l.at(-1).name); } }
    if (act.del && await confirm(`Delete ${P.name}?`, "All its files go too. This can’t be undone.", "Delete", "danger")) { clearTimeout(saveTimer); dirty = null; await deleteProject(P.id); P = null; reopen((await projects())[0] ?? await create(settings.codeLang)); }
  }

  async function start() {
    if (running()) return stop(); view.contentDOM.blur(); if (!await ensurePack(P.lang)) return;
    clear(); con.classList.add("open"); mark(view, []); go.replaceChildren(icon("stop"), "Stop"); go.classList.remove("primary");
    const lang = P.lang, needs = Object.values(P.files).some(t => READS[lang].test(blankOut(t))); if (lang === "rust" && needs) say("The online Rust Playground can’t take typed input, so reads will see an empty line.");
    const r = await run({ lang, files: { ...P.files }, ask: interactive(), stdin: interactive() ? "" : pre.value + (pre.value ? "\n" : ""), checks: settings.checks }, {
      onOut: (fd, t) => print(t, fd === 2 ? "err" : ""), onStatus: (s, f) => { status.textContent = s || "Output"; meter.style.width = f === undefined ? "0" : `${f * 100}%`; },
      onInput: w => { stdin.hidden = !w; con.classList.toggle("asking", w); status.textContent = w ? "Waiting for your input" : "Running…"; if (w) { flushOut(); field.focus(); scroll.scrollTop = scroll.scrollHeight; } },
    });
    go.replaceChildren(icon("play"), "Run"); go.classList.add("primary"); meter.style.width = "0"; if (!el.isConnected) return; flushOut();
    if (r.build) { const box = document.createDocumentFragment(); box.append(...messageLines(r.build)); term.end(); if (r.stage === "compile") { screen.append(box); raw += r.build; } else { screen.insertBefore(box, screen.firstChild); raw = r.build + raw; } }
    if (lang === "python" && r.err) { term.end(); tidyCarets(screen); }
    if (r.stage === "run" && lang === "cpp") for (const m of missingIncludes(P.files).slice(0, 4)) { say(`${m.file}:${m.line}: ${m.name} needs #include <${m.header}>. It worked here, but other compilers may refuse it.`); }
    if (r.crash) say(r.crash); if (r.note) say(r.note); for (const [f, b] of Object.entries(r.wrote ?? {})) { flushOut(); term.end(); screen.append(h("span.ln.status", `Wrote ${f}. `, h("a", { href: "#", onclick: e => { e.preventDefault(); P.files[f] = new TextDecoder().decode(b); delete states[f]; save(); if (file === f) file = null; show(f); } }, "Open it"))); }
    if (r.stage === "run" && !r.stopped) say(r.code ? `Finished with exit code ${r.code}${r.ms > 1000 ? ` after ${(r.ms / 1000).toFixed(1)} s` : ""}.` : raw || r.crash ? (r.ms > 1000 ? `Finished in ${(r.ms / 1000).toFixed(1)} s.` : "Finished.") : "Finished. It printed nothing.");
    const d = r.diagnostics.find(d => d.severity === "error" && P.files[d.file] !== undefined); if (d && d.file !== file) show(d.file); mark(view, r.diagnostics, file);
  }
  el.addEventListener("keydown", e => { if ((e.metaKey || e.ctrlKey) && e.key === "Enter") { e.preventDefault(); start(); } });
  show(file); reads(); setTimeout(() => el.isConnected && warm(P.lang), 600); return el;
}
