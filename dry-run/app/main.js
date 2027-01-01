// Start-up, navigation and the phone keyboard.
import { h, icon, button, toast } from "./ui.js";
import { load } from "./store.js";
import { applyTheme } from "./theme.js";

const app = document.getElementById("app"), tabs = document.querySelector(".tabs"), root = document.documentElement;
const NAV = [["", "home", "Home"], ["learn", "learn", "Learn"], ["practice", "practice", "Practice"], ["code", "code", "Code"]];
const links = NAV.map(([r, ic, label]) => h("a", { href: `#/${r}`, "data-r": r }, icon(ic), h("span", label)));
tabs.append(h("span.brand.wordmark", "Dry Run"), ...links, h("a.set", { href: "#/settings", "data-r": "settings" }, icon("gear"), h("span", "Settings")));

const view = { home: () => import("./views/home.js"), learn: () => import("./views/learn.js"), practice: () => import("./views/practice.js"), ide: () => import("./views/ide.js"), settings: () => import("./views/settings.js") };
async function screen([a, b, c]) {
  if (a === "learn") { const v = await view.learn(); return c ? v.lesson(b, c) : b ? v.course(b) : v.courses(); }
  if (a === "practice") { const v = await view.practice(); return b === "session" ? v.sessionView() : b === "all" ? v.browse() : b === "q" ? v.single(c) : b === "challenges" ? v.challengeList() : b === "challenge" ? v.challenge(c) : v.home(); }
  if (a === "code") return (await view.ide()).ide(); if (a === "settings") return (await view.settings()).settingsView(); return (await view.home()).home();
}
const scrolls = {}; let now = null, turn = 0, back = false;
addEventListener("popstate", () => { back = true; });
async function route() {
  const hash = location.hash || "#/", mine = ++turn, parts = hash.slice(2).split("?")[0].split("/").map(decodeURIComponent), was = back; back = false;
  if (now !== null) scrolls[now] = scrollY; const from = now; now = hash;
  const { stop } = await import("./code.js"); if (from !== null) stop();
  let el; try { el = await screen(parts); } catch (e) { console.error(e); el = h("div.view", h("h1", "This screen didn’t load"), h("p", { style: "margin:12px 0" }, navigator.onLine ? "Something went wrong. Try again." : "You’re offline and this part isn’t saved yet. Connect once and it will be."), button("Try again", route, { kind: "primary" })); }
  if (mine !== turn) return; app.replaceChildren(el);
  for (const a of tabs.querySelectorAll("a")) { const on = a.dataset.r === (parts[0] ?? ""); on ? a.setAttribute("aria-current", "page") : a.removeAttribute("aria-current"); }
  const title = el.querySelector?.("h1")?.textContent; document.title = title && parts[0] ? `${title} | Dry Run` : { session: "Practice | Dry Run" }[parts[1]] ?? "Dry Run";
  scrollTo(0, was && scrolls[hash] ? scrolls[hash] : 0); if (from !== null && parts[0] !== "code") app.focus({ preventScroll: true });
}
addEventListener("hashchange", route);
// tapping the current tab again goes to its top
tabs.addEventListener("click", e => { const a = e.target.closest("a"); if (a && a.getAttribute("href") === location.hash) { e.preventDefault(); scrollTo({ top: 0, behavior: "smooth" }); } });

// The phone keyboard covers the page instead of resizing it: track what's really visible.
const vv = window.visualViewport;
if (vv) { let t; const fit = () => { cancelAnimationFrame(t); t = requestAnimationFrame(() => { const kb = innerHeight - vv.height > 140 && vv.scale < 1.05; root.classList.toggle("kb", kb && matchMedia("(pointer: coarse)").matches); root.style.setProperty("--vh", `${vv.height}px`); root.style.setProperty("--vt", `${kb ? vv.offsetTop : 0}px`); }); }; vv.addEventListener("resize", fit); vv.addEventListener("scroll", fit); fit(); }

// The service worker makes the app work offline and switches on the isolation that typed input needs.
async function offline() {
  const sw = navigator.serviceWorker; if (!sw) return;
  const seen = k => { const had = sessionStorage.getItem(k); sessionStorage.setItem(k, "1"); return had; }, change = new Promise(r => { sw.addEventListener("controllerchange", r, { once: true }); });
  const idle = () => !document.querySelector(".cm-focused, dialog[open]");
  try {
    const reg = await sw.register(new URL("../sw.js", import.meta.url));
    if (reg.waiting && sw.controller && idle()) { reg.waiting.postMessage("update"); await change; return location.reload(); } // fetched while the app was open last time
    reg.addEventListener("updatefound", () => { const w = reg.installing; w?.addEventListener("statechange", () => { if (w.state === "installed" && sw.controller) toast("Dry Run was updated. It’ll be ready next time you open it."); }); });
    await sw.ready;
    if (!crossOriginIsolated && !seen("dry-run-iso")) { if (!sw.controller) await Promise.race([change, new Promise(r => setTimeout(r, 3000))]); if (idle() && now !== "#/code") location.reload(); }
  } catch (e) { console.warn("offline mode unavailable", e); }
}
applyTheme(); await load(); await route(); offline();
