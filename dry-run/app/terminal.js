// Shows a program's output as it arrives. Colours, \r and the usual cursor codes work as in a real terminal.
import { h } from "./ui.js";
const TOKEN = /\x1b\[[?>=]?([\d;:]*)[ -/]*([@-~])|\x1b\][^\x07\x1b]*(?:\x07|\x1b\\)|\x1b[()#%].|\x1b([^[\]])|[\n\r\b\f\v]|[\x00-\x08\x0e-\x1f]|[^\x00-\x08\x0a-\x1f]+/g;
const CUT = /(?:\x1b(?:\[[\d;:?>=]*|\][^\x07\x1b]*)?|[\ud800-\udbff])$/; // a code or character whose rest hasn't arrived yet
export const special = s => /[\x00-\x08\x0b-\x1f]/.test(s);
/** the same text without colours and overwritten parts, for copying */
export const plainText = s => special(s) ? s.replace(/\x1b\[[?>=]?[\d;:]*[ -/]*[@-~]|\x1b\][^\x07\x1b]*(?:\x07|\x1b\\)|\x1b[()#%]?.?|[\x00-\x07\x0e-\x1f]/g, "").replace(/^.*\r(?=[^\r\n])/gm, "").replace(/\r/g, "") : s;
const SCREEN = 24, STYLES = { 1: "t-bold", 2: "t-dim", 3: "t-italic", 4: "t-under", 7: "t-swap", 9: "t-strike" };
/** the nearest of the eight basic colours, so that text stays readable on paper in both themes */
const basic = (r, g, b) => { const m = Math.max(r, g, b); return m < 70 ? 0 : Math.min(r, g, b) < 200 && m - Math.min(r, g, b) < 30 ? 8 : (r > m * 0.6) + 2 * (g > m * 0.6) + 4 * (b > m * 0.6); };
const level = n => n ? 55 + 40 * n : 0;
const from256 = n => n < 8 ? n : n < 16 ? n - 8 || 8 : n > 231 ? basic(...Array(3).fill(8 + 10 * (n - 232))) : basic(level(Math.floor((n - 16) / 36)), level(Math.floor((n - 16) / 6) % 6), level((n - 16) % 6));

export function terminal(box, max = 4000) {
  let rows = [], y = 0, x = -1, pen = {}, ink = "", rest = "", mark = [0, 0]; const changed = new Set(); // x = -1: after the last character
  const row = () => { while (rows.length <= y) { const el = h("span.ln", "\u200b"); box.append(el); rows.push({ el, cells: null, used: false }); } return rows[y]; };
  /** a line that gets overwritten is kept as [character, style] pairs */
  const cells = r => { changed.add(r); return r.cells ??= r.used ? [...r.el.childNodes].flatMap(n => [...n.textContent].map(c => [c, n.className ?? ""])) : []; };
  const column = () => x < 0 ? cells(row()).length : x, top = () => Math.max(0, rows.length - SCREEN);
  const draw = r => { const kids = []; let t = "", k = ""; for (const [c, cls] of [...r.cells, ["", null]]) { if (cls !== k) { if (t) kids.push(k ? h("span", { class: k }, t) : t); t = ""; k = cls; } t += c; } r.used = kids.length > 0; r.el.replaceChildren(...(r.used ? kids : ["\u200b"])); };
  function put(t, cls) {
    const r = row();
    if (!r.cells && (x < 0 || !x && !r.used)) { if (!r.used) r.el.textContent = ""; r.used = true; r.el.append(cls ? h("span", { class: cls }, t) : t); x = -1; return; }
    const c = cells(r); if (x < 0) x = c.length; while (c.length < x) c.push([" ", ""]); for (const ch of t) c[x++] = [ch, cls];
  }
  const drop = n => { for (const r of rows.splice(n)) { r.el.remove(); changed.delete(r); } };
  function style(codes) {
    for (let i = 0; i < codes.length; i++) {
      const n = codes[i], set = (c, k) => { pen[c] = c + k; };
      if (!n) pen = {}; else if (STYLES[n]) pen[n] = STYLES[n]; else if (n === 22) pen[1] = pen[2] = ""; else if (n > 22 && n < 30) pen[n - 20] = "";
      else if (n === 39) pen.f = ""; else if (n === 49) pen.g = "";
      else if (n === 38 || n === 48) { const c = n === 38 ? "f" : "g"; if (codes[i + 1] === 5) { set(c, from256(codes[i + 2] ?? 7)); i += 2; } else { set(c, basic(...[2, 3, 4].map(k => codes[i + k] ?? 0))); i += 4; } }
      else if (n >= 30 && n < 48) set(n < 40 ? "f" : "g", n % 10); else if (n >= 90 && n < 108) set(n < 100 ? "f" : "g", n % 10 || 8);
    }
    ink = Object.values(pen).filter(Boolean).join(" ");
  }
  function code(p, f) {
    const a = p.split(/[;:]/).map(Number), n = a[0] || 1;
    if (f === "m") style(a);
    else if (f === "J") { if (a[0] > 1) { drop(0); y = 0; x = -1; } else if (!a[0] && rows[y]) { cells(rows[y]).length = Math.min(rows[y].cells.length, column()); drop(y + 1); } }
    else if (f === "K") { const c = cells(row()); if (!a[0]) c.length = Math.min(c.length, column()); else if (a[0] === 2) { x = column(); c.length = 0; } else for (let i = 0, e = Math.min(c.length, column() + 1); i < e; i++) c[i] = [" ", ""]; }
    else if (f === "H" || f === "f") { y = top() + n - 1; x = (a[1] || 1) - 1; } else if (f === "d") { const c = column(); y = top() + n - 1; x = c; }
    else if (f === "A") { const c = column(); y = Math.max(top(), y - n); x = c; } else if (f === "B") { const c = column(); y += n; x = c; }
    else if (f === "E") { y += n; x = 0; } else if (f === "F") { y = Math.max(top(), y - n); x = 0; }
    else if (f === "C") x = column() + n; else if (f === "D") x = Math.max(0, column() - n); else if (f === "G") x = n - 1;
    else if (f === "s") mark = [column(), y - top()]; else if (f === "u") { x = mark[0]; y = top() + mark[1]; }
  }
  return {
    write(text, cls = "") {
      text = rest + text; rest = CUT.exec(text)?.[0] ?? ""; if (rest) text = text.slice(0, -rest.length);
      for (const m of text.matchAll(TOKEN)) {
        const t = m[0], c = t[0];
        if (c === "\n" || c === "\f" || c === "\v") { row(); y++; x = 0; } else if (c === "\r") x = 0; else if (c === "\b") x = Math.max(0, column() - 1);
        else if (c === "\x1b") { if (m[2]) code(m[1], m[2]); else if (m[3] === "c") { code("2", "J"); pen = {}; ink = ""; } else if (m[3] === "7") code("", "s"); else if (m[3] === "8") code("", "u"); }
        else if (c >= " " || c === "\t") put(t, cls && ink ? cls + " " + ink : cls || ink);
      }
      if (y > rows.length + SCREEN) y = rows.length + SCREEN; // a cursor sent far below the output
      for (const r of changed) draw(r); changed.clear();
      while (rows.length > max) { rows.shift().el.remove(); y--; }
    },
    /** whatever comes next starts on a new line */
    end() { rows = []; y = 0; x = -1; pen = {}; ink = rest = ""; },
  };
}
