// JavaScript exceptions can be caught by C++ and Java programs; WebAssembly traps can't.
// So leaving a program for good goes through a tiny module that traps.
const code = new Uint8Array([0, 97, 115, 109, 1, 0, 0, 0, 1, 8, 2, 96, 1, 127, 0, 96, 0, 0, 2, 7, 1, 1, 104, 1, 110, 0, 0, 3, 3, 2, 0, 1, 7, 9, 2, 1, 101, 0, 1, 1, 116, 0, 2, 10, 13, 2, 7, 0, 32, 0, 16, 0, 0, 11, 3, 0, 0, 11]);
const module = new WebAssembly.Module(code);
/** {exit(code): calls note(code) and traps, trap(): just traps} */
export function trapper(note) { const x = new WebAssembly.Instance(module, { h: { n: note } }).exports; return { exit: x.e, trap: x.t }; }
