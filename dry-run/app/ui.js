// Small DOM helpers and the pieces every screen shares.
export function h(tag, props, ...kids) {
  const [name, ...cls] = tag.split("."), e = document.createElement(name || "div"); if (cls.length) e.className = cls.join(" ");
  if (props && (typeof props !== "object" || props.nodeType || Array.isArray(props))) { kids.unshift(props); props = null; }
  for (const [k, v] of Object.entries(props ?? {})) {
    if (v === undefined || v === null || v === false) continue;
    if (k.startsWith("on")) e.addEventListener(k.slice(2), v); else if (k === "class") e.className += (e.className ? " " : "") + v; else if (k === "html") e.innerHTML = v; else if (k === "value") e.value = v; else e.setAttribute(k, v === true ? "" : v);
  }
  add(e, kids); return e;
}
export const add = (e, kids) => { for (const k of [kids].flat(9)) if (k !== null && k !== undefined && k !== false) e.append(k.nodeType ? k : String(k)); return e; };
const esc = s => s.replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
/** `code`, **bold**, *italic* and [text](#/route) */
export const inline = s => esc(s).split(/(`[^`]+`)/).map(p => /^`.+`$/.test(p) ? `<code>${p.slice(1, -1)}</code>` : p.replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>").replace(/(^|[\s(])\*([^*\s][^*]*)\*/g, "$1<em>$2</em>").replace(/\[([^\]]+)\]\((#[^)\s]+|https:[^)\s]+)\)/g, '<a href="$2">$1</a>')).join("");
export const rich = (tag, s, props = {}) => h(tag, { ...props, html: inline(s) });

const P = {
  home: "M4 11.5 12 5l8 6.5M6.5 10v9h11v-9", learn: "M12 7c-2-1.6-4.6-2-8-2v13c3.4 0 6 .4 8 2 2-1.6 4.600-2 8-2V5c-3.400 0-6 .4-8 2Zm0 0v13", practice: "M5 5h14v11h-8l-4 3.500V16H5zM9.500 9.200c.3-1.400 1.300-2 2.600-2 1.400 0 2.500.8 2.500 2.100 0 1.700-2.400 1.700-2.400 3.200M12.200 14v.1", code: "m8.500 7.500-5 4.500 5 4.500M15.500 7.500l5 4.500-5 4.500M13.500 5l-3 14",
  gear: "M12 15.200a3.200 3.200 0 1 0 0-6.400 3.200 3.200 0 0 0 0 6.400ZM19.400 13.800l1.600 1.300-1.900 3.200-1.900-.8c-.5.4-1 .7-1.600.9l-.3 2.100h-3.700l-.3-2.100c-.6-.2-1.100-.5-1.600-.9l-1.900.8-1.900-3.200 1.600-1.300a6.500 6.500 0 0 1 0-1.900L5.900 10.600l1.900-3.200 1.900.8c.5-.4 1-.7 1.600-.9l.3-2.100h3.700l.3 2.100c.6.2 1.100.5 1.600.9l1.900-.8 1.900 3.200-1.600 1.300c.1.600.1 1.300 0 1.900Z",
  back: "m14.500 5.500-6.500 6.500 6.500 6.500", next: "m9.500 5.500 6.500 6.500-6.500 6.500", close: "m6 6 12 12M18 6 6 18", play: "M8 5.500v13l10.500-6.500z", stop: "M7 7h10v10H7z", plus: "M12 5v14M5 12h14", check: "m5 12.500 4.500 4.500L19 7.500", more: "M6 12h.01M12 12h.01M18 12h.01", down: "m6 9.500 6 6 6-6", copy: "M9 9h10v11H9zM5 15V4h10", trash: "M5 7h14M10 7V4.500h4V7M7 7l.8 12.500h8.400L17 7", undo: "M9 7 4.500 11.500 9 16M5 11.500h9a5 5 0 0 1 0 10h-2", redo: "m15 7 4.500 4.500L15 16M19 11.500h-9a5 5 0 0 0 0 10h2", share: "M12 15V4M8 7.500 12 3.500l4 4M6 11.500v8.500h12v-8.500", search: "M11 17.500a6.500 6.500 0 1 0 0-13 6.500 6.500 0 0 0 0 13ZM16 16l4.500 4.500", folder: "M3.500 18.500v-13h6l2 2.500h9v10.500z", clock: "M12 20.500a8.500 8.500 0 1 0 0-17 8.500 8.500 0 0 0 0 17ZM12 7.500V12l3 2", hide: "M7 14.500 12 9.500l5 5",
};
export const icon = (n, label) => { const s = document.createElementNS("http://www.w3.org/2000/svg", "svg"); s.setAttribute("viewBox", "0 0 24 24"); s.setAttribute("class", "icon"); if (label) { s.setAttribute("role", "img"); s.setAttribute("aria-label", label); } else s.setAttribute("aria-hidden", "true"); s.innerHTML = `<path d="${P[n]}"${["play", "stop"].includes(n) ? ' fill="currentColor" stroke-linejoin="round"' : ""}/>`; return s; };
export const button = (label, onclick, { kind = "", icon: ic, ...p } = {}) => h("button", { type: "button", class: "btn " + kind, onclick, ...p }, ic && icon(ic), label && h("span", label));
export const iconButton = (ic, label, onclick, p = {}) => h("button", { type: "button", class: "icon-btn", "aria-label": label, title: label, onclick, ...p }, icon(ic));

/** output, printed on striped paper: one stripe per line so lines are easy to count */
export function paper(text, { cls = "", tag = "div", ...p } = {}) {
  const e = h(tag, { class: "paper " + cls, ...p }); fillPaper(e, text); return e;
}
export function fillPaper(e, text) {
  const lines = text.replace(/\n$/, "").split("\n");
  e.replaceChildren(...lines.map(l => l[0] === "!" ? h("span.ln.status", l.slice(1).trim()) : h("span.ln", l === "" ? "\u200b" : l)));
}

// source lines quoted by a compiler, with a pointer under them: these keep their columns and scroll sideways
const BAR = /^( *\d* )([|+~-])(?: (.*))?$/, CARET = /^\s*[~^][~^\s]*$/;
function excerpt(rows, cls) {
  const from = l => l.search(/\S/), p = rows.map(l => BAR.exec(l));
  if (p.every(Boolean)) { const code = p.map(m => m[3] ?? ""), cut = Math.min(...code.filter(c => c.trim()).map(from)), n = Math.max(...p.map(m => m[1].trim().length)); rows = p.map((m, i) => `${m[1].trim().padStart(n)} ${m[2]} ${code[i].slice(cut)}`); }
  else { const cut = Math.max(0, Math.min(...rows.map(from)) - 4); rows = rows.map(l => l.slice(cut)); }
  const text = h("span", rows.join("\n")), e = h("span.ln.src", { class: cls }, text), at = Math.max(...rows.map(l => l.search(/\^/)));
  if (at > 0) requestAnimationFrame(() => { const ch = text.offsetWidth / Math.max(...rows.map(l => l.length)), x = (at + 3) * ch - e.clientWidth; if (x > 0) e.scrollLeft = x; });
  return e;
}
/** lines of a compiler's or interpreter's messages */
export function messageLines(text, cls = "err") {
  const l = text.replace(/\n$/, "").split("\n"), out = [];
  for (let i = 0; i < l.length;) {
    let j = i; while (j < l.length && BAR.test(l[j])) j++; if (j === i && l[i].trim() && CARET.test(l[i + 1] ?? "")) j = i + 2;
    if (j > i) { out.push(excerpt(l.slice(i, j), cls)); i = j; } else out.push(h("span.ln", { class: cls }, l[i++] || "\u200b"));
  }
  return out;
}
/** the same for lines that were printed one by one */
export function tidyCarets(box) {
  for (const e of [...box.children].slice(-300)) { const up = e.previousElementSibling; if (CARET.test(e.textContent) && up?.textContent.trim() && e.querySelector(".err") && !up.matches(".src, .status")) { const x = excerpt([up.textContent, e.textContent], "err"); up.remove(); e.replaceWith(x); } }
}

/** bottom sheet on phones, dialog on larger screens; resolves with whatever close(value) gets */
export function sheet(title, build) {
  return new Promise(resolve => {
    const d = h("dialog.sheet", { "aria-label": title }); let value;
    const close = v => { value = v; d.close(); };
    d.addEventListener("close", () => { d.remove(); resolve(value); }); d.addEventListener("click", e => { if (e.target === d) close(); });
    add(d, h("div.sheet-in", h("div.sheet-top", h("h2", title), iconButton("close", "Close", () => close())), build(close))); document.body.append(d); d.showModal();
    if (!d.querySelector("[autofocus]")) d.querySelector(".sheet-top .icon-btn").blur();
  });
}
export const confirm = (title, text, yes, kind = "primary") => sheet(title, close => [rich("p", text), h("div.row-end", button("Cancel", () => close(false)), button(yes, () => close(true), { kind }))]);
export const ask = (title, label, value = "", yes = "Save") => sheet(title, close => {
  const i = h("input", { type: "text", value, autocapitalize: "off", autocomplete: "off", autocorrect: "off", spellcheck: "false", autofocus: true, id: "ask" });
  return h("form", { onsubmit: e => { e.preventDefault(); if (i.value.trim()) close(i.value.trim()); } }, h("label.field", { for: "ask" }, label, i), h("div.row-end", button("Cancel", () => close()), h("button.btn.primary", { type: "submit" }, yes)));
});
let toastTimer; export function toast(text) { const t = document.getElementById("toast"); t.textContent = text; t.classList.add("on"); clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove("on"), Math.max(2600, text.length * 75)); }
export const mb = n => n < 1e6 ? `${Math.max(1, Math.round(n / 1e3))} KB` : `${(n / 1e6).toFixed(n < 1e7 ? 1 : 0)} MB`;
/** one punched hole per item, filled when done */
export const tape = (items, done, label) => h("div.tape", { role: "img", "aria-label": label }, items.map(x => h("i", { class: done(x) ? "on" : "" })));
export async function saveFile(name, data, type = "text/plain") {
  const file = new File([data], name, { type });
  if (/iPhone|iPad/.test(navigator.userAgent) && navigator.canShare?.({ files: [file] })) { try { await navigator.share({ files: [file] }); return; } catch (e) { if (e.name === "AbortError") return; } }
  const a = h("a", { href: URL.createObjectURL(file), download: name }); document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}
export const pickFile = (accept, multiple) => new Promise(r => { const i = h("input", { type: "file", accept, multiple }); i.onchange = () => r([...i.files]); i.oncancel = () => r([]); i.click(); });
export const shuffle = a => { a = [...a]; for (let i = a.length; i > 1;) { const j = Math.floor(Math.random() * i--); [a[i], a[j]] = [a[j], a[i]]; } return a; };
export const plural = (n, one, many = one + "s") => `${n} ${n === 1 ? one : many}`;
