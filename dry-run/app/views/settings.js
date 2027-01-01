import { h, add, button, iconButton, confirm, toast, mb, saveFile, pickFile, plural } from "../ui.js";
import { PACKS, packState, fetchPack, dropPack } from "../engines/pack.js";
import { settings, setSetting, exportAll, importAll, resetProgress } from "../store.js";
import { release } from "../engines/runner.js";
import { applyTheme } from "../theme.js";

export async function settingsView() {
  const packs = h("div.list"), using = h("p.quiet.small", { style: "margin-top:10px" });
  const drawPacks = async () => { await drawList(); const est = await navigator.storage?.estimate?.().catch(() => null); using.textContent = est?.usage ? `Using ${mb(est.usage)} in total.` : ""; };
  const drawList = async () => packs.replaceChildren(...await Promise.all(Object.entries(PACKS).map(async ([id, p]) => {
    const st = await packState(id), note = h("small", st.ready ? "Saved on this device" : `${mb(p.size)} download`);
    const act = st.ready ? button("Remove", async () => { if (!await confirm(`Remove ${p.name}?`, `This frees ${mb(p.size)}. You can download it again whenever you’re online.`, "Remove", "danger")) return; release(); await dropPack(id); drawPacks(); }, { kind: "slim" })
      : button("Download", async () => { act.disabled = true; try { await fetchPack(id, (d, t) => { note.textContent = `${mb(d)} of ${mb(t)}`; }); toast(`${p.name} now works offline`); } catch (e) { toast(e.message === "offline" ? "No connection. Try again when you’re online." : e.message); } drawPacks(); }, { kind: "slim primary" });
    return h("div.item", h("span.grow", h("span.name", p.name), note), act);
  })), h("div.item", h("span.grow", h("span.name", "Rust"), h("small", "Runs on the online Rust Playground, so your code is sent there when you press Run"))));
  await drawPacks();
  const choice = (label, key, opts, after) => h("label.item", h("span.grow.name", label), h("select.btn.slim", { onchange: e => { const v = opts.find(o => String(o[0]) === e.target.value)[0]; setSetting(key, v); after?.(); } }, opts.map(([v, t]) => h("option", { value: v, selected: settings[key] === v }, t))));
  const wide = matchMedia("(min-width: 860px)").matches, standalone = matchMedia("(display-mode: standalone)").matches || navigator.standalone;
  return h("div.view", h("div.top", !wide && iconButton("back", "Home", () => { location.hash = "#/"; }), h("h1", "Settings")),
    h("section", h("h2", "Languages on this device"), h("p.quiet", { style: "margin-bottom:12px" }, "Download a language once and it runs without a connection. Lessons and questions are always saved."), packs, using),
    h("section", h("h2", "Look and feel"), h("div.list", choice("Appearance", "theme", [["auto", "Match the device"], ["light", "Light"], ["dark", "Dark"]], applyTheme), choice("Code size", "editorSize", [[13, "Small"], [15, "Medium"], [17, "Large"], [20, "Extra large"]]), h("label.item", h("span.grow", h("span.name", "Check C and C++ programs as they run"), h("small", "Reports bad indexes, null pointers, overflow and leaked memory. Turn off for full speed.")), h("input", { type: "checkbox", checked: settings.checks, style: "width:24px;height:24px;accent-color:var(--ribbon)", onchange: e => setSetting("checks", e.target.checked) })))),
    h("section", h("h2", "Your data"), h("p.quiet", { style: "margin-bottom:12px" }, "Progress and projects stay on this device. Save a backup before you switch phones or delete the app."), h("div.row",
      button("Save a backup", async () => saveFile(`dry-run-backup-${new Date().toLocaleDateString("sv")}.json`, await exportAll(), "application/json")),
      button("Restore a backup", async () => { const [f] = await pickFile(".json,application/json"); if (!f) return; try { await importAll(await f.text()); applyTheme(); toast("Backup restored"); } catch (e) { toast(e instanceof SyntaxError ? "That file isn’t a Dry Run backup." : e.message); } }),
      button("Reset progress", async () => { if (await confirm("Reset your progress?", "Finished lessons, answers and drafts will be cleared. Your projects stay. This can’t be undone.", "Reset", "danger")) { await resetProgress(); toast("Progress cleared"); } }, { kind: "danger" }))),
    !standalone && h("section", h("h2", "Put it on your phone"), h("p", "On an iPhone, open this page in Safari, tap Share, then Add to Home Screen. Open it once from the Home Screen while you’re online, then download the languages you want above.")),
    h("section", h("h2", "About"), h("p", "Dry running means tracing a program by hand to work out what it does. This app runs C and C++ with Clang, Python with Pyodide and Java with TeaVM’s javac, all on your device. "), h("p", { style: "margin-top:10px" }, h("a", { href: "licenses.html" }, "Licences for the software inside"))));
}
