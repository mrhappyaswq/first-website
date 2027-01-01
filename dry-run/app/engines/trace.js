// Finds the Java method and line for each frame of a JavaScript stack, using the tables TeaVM leaves in the module.
const LIBRARY = /^(?:javax?|jdk|sun|dryrun|org\.teavm|org\.threeten|org\.joda)\./;

function read(wasm) {
  let p = 8; const td = new TextDecoder(), at = {};
  const leb = () => { let r = 0, s = 0, b; do { b = wasm[p++]; r |= (b & 127) << s; s += 7; } while (b & 128); return r >>> 0; };
  const signed = () => { let r = 0, s = 0, b; do { b = wasm[p++]; r |= (b & 127) << s; s += 7; } while (b & 128); return s < 32 && b & 64 ? r | -1 << s : r; };
  const text = () => { const n = leb(); p += n; return td.decode(wasm.slice(p - n, p)); };
  while (p < wasm.length) { const id = wasm[p++], n = leb(), end = p + n; at[id || text()] = [p, end]; p = end; }
  const each = (name, f) => { const r = []; if (!at[name]) return r; p = at[name][0]; while (p < at[name][1]) r.push(f()); return r; };
  const str = each("teavm_str", text), files = each("teavm_file", () => { leb(); const n = leb(); return str[n >>> 1] + (n & 1 ? "." + str[leb()] : ""); });
  const pkgs = [""]; each("teavm_pkg", () => { const up = leb(); pkgs.push(pkgs[up] + str[leb()] + "."); });
  const classes = each("teavm_cls", () => pkgs[leb()] + str[leb()]), methods = each("teavm_mtd", () => ({ className: classes[leb()], method: str[leb()] }));
  // where each function's code is; the numbers in a stack count the imported functions first
  const type = () => { const b = wasm[p++]; if (b === 0x63 || b === 0x64) signed(); }, limits = () => { const f = wasm[p++]; leb(); if (f & 1) leb(); };
  const bodies = []; if (at[2]) { p = at[2][0]; for (let n = leb(); n--;) { text(); text(); const k = wasm[p++]; if (k === 0) { leb(); bodies.push(null); } else if (k === 1) { type(); limits(); } else if (k === 2) limits(); else if (k === 3) { type(); p++; } else { p++; leb(); } } }
  if (at[10]) { p = at[10][0]; for (let n = leb(); n--;) { const size = leb(); bodies.push([p, p + size]); p += size; } }
  // one run of events per function: entering and leaving inlined methods, and the line from each address on
  const runs = []; let addr = 0, line = 1, file = null, run = null; const saved = [], put = (kind, v) => run?.events.push([addr, kind, v]);
  each("teavm_line", () => {
    const c = wasm[p++];
    if (c === 0) { const m = methods[leb()]; if (run) saved.push([file, line]); else runs.push(run = { from: addr, to: addr, events: [] }); put("in", m); file = null; line = 1; }
    else if (c === 1) { if (saved.length) { put("out"); [file, line] = saved.pop(); } else { if (run) run.to = addr; run = null; file = null; line = 1; } }
    else if (c === 2) { line += signed(); put("line", [file, line]); }
    else if (c === 3) { file = files[leb() - 1] ?? null; line = 1; if (p < at.teavm_line[1] && wasm[p] === 2) { p++; line += signed(); } put("line", [file, line]); }
    else if (c === 4) addr += leb();
    else if (c >= 10) { addr += (c - 10) % 32; line += Math.floor((c - 10) / 32) - 3; put("line", [file, line]); }
  });
  return { bodies, runs };
}

/** a function that takes the text of a stack and returns [{className, method, file, line}], innermost first */
export function tracer(wasm) {
  let table = null;
  return (stack, thrown) => {
    table ??= read(wasm); const out = [];
    for (const m of stack.matchAll(/wasm-function\[(\d+)\](?::0x([\da-f]+))?/g)) {
      const body = table.bodies[m[1]], x = m[2] ? parseInt(m[2], 16) : null, run = table.runs.find(r => x === null ? body && r.from >= body[0] && r.from < body[1] : r.from <= x && x <= r.to);
      if (!run) continue;
      if (x === null) { out.push({ ...run.events[0][2], file: run.events.find(e => e[1] === "line")?.[2][0] ?? null, line: -1 }); continue; } // Safari gives no position
      const open = []; for (const [a, kind, v] of run.events) { if (a > x) break; if (kind === "in") open.push({ ...v, file: null, line: -1 }); else if (kind === "out") open.pop(); else [open.at(-1).file, open.at(-1).line] = v; }
      const f = open.at(-1); if (f && !f.file) [f.file, f.line] = run.events.find(e => e[0] > x && e[1] === "line")?.[2] ?? [null, -1]; // stopped before the method's first line
      out.push(...open.reverse());
    }
    // the exception's own constructors aren't part of its stack
    let cut = 0; if (thrown) for (let i = 0; i < out.length && (out[i].method === "<init>" || LIBRARY.test(out[i].className)); i++) if (out[i].className === thrown && out[i].method === "<init>") cut = i + 1;
    return out.slice(cut).filter(f => !LIBRARY.test(f.className) && !/\$lambda\$|^DryRun__$|\.DryRun__$/.test(f.className));
  };
}
