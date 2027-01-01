// Makes array mistakes explain themselves. TeaVM throws ArrayIndexOutOfBoundsException without a text, so
// javac's classes get a check in front of every array access: it knows the index and the length.
const SIZE = { 3: 5, 4: 5, 5: 9, 6: 9, 7: 3, 8: 3, 9: 5, 10: 5, 11: 5, 12: 5, 15: 4, 16: 3, 17: 5, 18: 5, 19: 3, 20: 3 };
const LENGTH = new Uint8Array(202).fill(1);
for (const [n, l] of [[2, [16, 18, 169, 188, ...span(21, 25), ...span(54, 58)]], [3, [17, 19, 20, 132, ...span(153, 168), ...span(178, 184), 187, 189, 192, 193, 198, 199]], [4, [197]], [5, [185, 186, 200, 201]]]) for (const op of l) LENGTH[op] = n;
function span(a, b) { return Array.from({ length: b - a + 1 }, (_, i) => a + i); }
const two = x => [x >> 8 & 255, x & 255], four = x => [x >>> 24, x >> 16 & 255, x >> 8 & 255, x & 255];

/** types: a Set that collects what the class makes arrays of, for nameArrays() */
export function explainArrays(b, types = new Set()) {
  const v = new DataView(b.buffer, b.byteOffset, b.length), u2 = i => v.getUint16(i), s4 = i => v.getInt32(i), names = [], classes = [], uses = [], td = new TextDecoder();
  let n = u2(8), p = 10;
  for (let i = 1; i < n; i++) { const t = b[p]; if (t === 1) { const l = u2(p + 1); names[i] = td.decode(b.subarray(p + 3, p + 3 + l)); p += 3 + l; } else { if (t === 7) uses.push(classes[i] = u2(p + 1)); if (t === 12) uses.push(u2(p + 3)); p += SIZE[t]; if (t > 4 && t < 7) i++; } }
  for (const i of uses) for (const [d] of names[i].matchAll(/\[+(?:L[^;]+;|[BCDFIJSZ])/g)) itemsOf(d, types);
  const pool = [...b.subarray(10, p)], put = (...x) => { pool.push(...x); return n++; }, text = s => put(1, ...two(s.length), ...[...s].map(c => c.charCodeAt(0)));
  const owner = put(7, ...two(text("dryrun/Errors"))), call = (name, desc) => { const d = put(12, ...two(text(name)), ...two(text(desc))); return [0xb8, ...two(put(10, ...two(owner), ...two(d)))]; };
  const INDEX = [0x5c, 0x5f, 0xbe, ...call("check", "(II)V")], MAKE = [0x59, ...call("size", "(I)V")]; // dup2, swap, arraylength, check / dup, size
  const LOAD = INDEX, STORE = [0x5b, 0x57, ...INDEX, 0x5d, 0x58], STORE2 = [0x5e, 0x58, ...INDEX, 0x5e, 0x58]; // the value on top is moved out of the way and back
  const before = op => op >= 0x2e && op <= 0x35 ? LOAD : op === 0x50 || op === 0x52 ? STORE2 : op >= 0x4f && op <= 0x56 ? STORE : op === 188 || op === 189 ? MAKE : null;

  const out = [], copy = (a, z) => { for (let i = a; i < z; i++) out.push(b[i]); };
  const attrs = (p, f) => { const k = u2(p); copy(p, p + 2); p += 2; for (let i = 0; i < k; i++) { const end = p + 6 + s4(p + 2); if (!f?.(p, end)) copy(p, end); p = end; } return p; };
  const members = (p, f) => { const k = u2(p); copy(p, p + 2); p += 2; for (let i = 0; i < k; i++) { copy(p, p + 6); p = attrs(p + 6, f); } return p; };

  // javac's own loop for "for (x : array)" can't miss: a = array; n = a.length; i = 0; loop: if (i >= n) leave; x = a[i]
  const local = (q, base, short) => b[q] === base ? b[q + 1] : b[q] >= short && b[q] < short + 4 ? b[q] - short : -1;
  const forEach = (ins, start) => {
    const k = ins.length, at = j => start + ins[k - j][0]; if (k < 11 || b[at(3)] !== 162 || b[at(7)] !== 3 || b[at(9)] !== 190) return false;
    const i = local(at(1), 21, 26), a = local(at(2), 25, 42), n = local(at(4), 21, 26);
    return i >= 0 && a >= 0 && n >= 0 && local(at(5), 21, 26) === i && local(at(6), 54, 59) === i && local(at(8), 54, 59) === n && local(at(10), 25, 42) === a && local(at(11), 58, 75) === a;
  };
  const code = (at, end) => {
    if (names[u2(at)] !== "Code") return false;
    const start = at + 14, size = s4(at + 10), pos = new Map(), ins = []; let hit = false, to = 0;
    for (let i = 0; i < size;) {
      const q = start + i, op = b[q], pre = op >= 0x2e && op <= 0x35 && forEach(ins, start) ? [] : before(op) ?? []; let len = LENGTH[op], body = 0;
      if (op === 196) len = b[q + 1] === 132 ? 6 : 4;
      if (op === 170 || op === 171) { const a = (i + 4) & ~3; body = a; len = a - i + (op === 170 ? 12 + 4 * (s4(start + a + 8) - s4(start + a + 4) + 1) : 8 + 8 * s4(start + a + 4)); }
      if (pre.length) hit = true;
      if (op === 188) types.add("ZCFDBSIJ"[b[q + 1] - 4]); if (op === 189) { const c = names[classes[u2(q + 1)]]; types.add(c[0] === "[" ? c : `L${c};`); if (c[0] === "[") itemsOf(c, types); }
      pos.set(i, to); ins.push([i, op, len, pre, body]); to += pre.length; if (body) { const pad = ((to + 4) & ~3) - to; to += pad + len - (body - i); } else to += len; i += len;
    }
    pos.set(size, to); if (!hit || to > 65535) return false;
    const c = [];
    for (const [i, op, len, pre, body] of ins) {
      const q = start + i, here = pos.get(i), go = off => pos.get(i + off) - here; c.push(...pre);
      if (op >= 153 && op <= 168 || op === 198 || op === 199) { const d = go(v.getInt16(q + 1)); if (d !== (d << 16 >> 16)) return false; c.push(op, ...two(d)); }
      else if (op === 200 || op === 201) c.push(op, ...four(go(s4(q + 1))));
      else if (body) { c.push(op); while (c.length & 3) c.push(0); const a = start + body; c.push(...four(go(s4(a)))); if (op === 170) { const k = s4(a + 8) - s4(a + 4) + 1; c.push(...four(s4(a + 4)), ...four(s4(a + 8))); for (let j = 0; j < k; j++) c.push(...four(go(s4(a + 12 + 4 * j)))); } else { const k = s4(a + 4); c.push(...four(k)); for (let j = 0; j < k; j++) c.push(...four(s4(a + 8 + 8 * j)), ...four(go(s4(a + 12 + 8 * j)))); } }
      else for (let j = 0; j < len; j++) c.push(b[q + j]);
    }
    let q = start + size; const ex = u2(q), rest = [...two(ex)]; q += 2;
    for (let i = 0; i < ex; i++, q += 8) rest.push(...two(pos.get(u2(q))), ...two(pos.get(u2(q + 2))), ...two(pos.get(u2(q + 4))), b[q + 6], b[q + 7]);
    const lines = []; for (let k = u2(q), i = (q += 2, 0); i < k; i++) { const e = q + 6 + s4(q + 2); if (names[u2(q)] === "LineNumberTable") { const l = []; for (let j = q + 8; j < e; j += 4) l.push(...two(pos.get(u2(j))), b[j + 2], b[j + 3]); lines.push([b[q], b[q + 1], ...four(l.length + 2), b[q + 6], b[q + 7], ...l]); } q = e; }
    rest.push(...two(lines.length), ...lines.flat()); // the other tables describe positions that have moved, and TeaVM does without them
    out.push(b[at], b[at + 1], ...four(8 + c.length + rest.length), ...two(u2(at + 6) + 6), b[at + 8], b[at + 9], ...four(c.length)); for (const x of c) out.push(x); for (const x of rest) out.push(x);
    return true;
  };
  const top = p + 8 + 2 * u2(p + 6); copy(p, top); attrs(members(members(top), code));
  return Uint8Array.from([...b.subarray(0, 8), ...two(n), ...pool, ...out]);
}

const itemsOf = (d, types) => { while (d[0] === "[") types.add(d = d.slice(1)); }, BOX = { Z: "Boolean", C: "Character", F: "Float", D: "Double", B: "Byte", S: "Short", I: "Integer", J: "Long" };
/** TeaVM leaves out the names of classes that are only used as array items, so printing a String[] would show "null@1b2c".
    This class mentions them: dryrun.Names.mark() */
export function nameArrays(types) {
  const pool = [], ids = new Map(); let n = 1;
  const put = (...x) => { const k = x.join(); if (!ids.has(k)) { pool.push(...x); ids.set(k, n++); } return ids.get(k); }, text = s => { const u = new TextEncoder().encode(s); return put(1, ...two(u.length), ...u); };
  const cls = s => put(7, ...two(text(s))), ref = (tag, c, name, desc) => { const k = put(12, ...two(text(name)), ...two(text(desc))); return two(put(tag, ...two(cls(c)), ...two(k))); };
  const code = [...types].slice(0, 300).flatMap(t => [...(BOX[t] ? [0xb2, ...ref(9, "java/lang/" + BOX[t], "TYPE", "Ljava/lang/Class;")] : [0x13, ...two(cls(t[0] === "L" ? t.slice(1, -1) : t))]), 0xb8, ...ref(10, "dryrun/Errors", "name", "(Ljava/lang/Class;)V")]); code.push(0xb1);
  const head = [0, 0x31, ...two(cls("dryrun/Names")), ...two(cls("java/lang/Object")), 0, 0, 0, 0, 0, 1, 0, 9, ...two(text("mark")), ...two(text("()V")), 0, 1, ...two(text("Code")), ...four(code.length + 12), 0, 1, 0, 0, ...four(code.length), ...code, 0, 0, 0, 0, 0, 0];
  return Uint8Array.from([0xca, 0xfe, 0xba, 0xbe, 0, 0, 0, 52, ...two(n), ...pool, ...head]);
}
