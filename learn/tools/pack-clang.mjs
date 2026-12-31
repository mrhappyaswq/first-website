// Packs Clang, the C headers and libraries, and the C++ library.
// Sources: the @yowasp/clang npm package, and the folder made by build-cxx-runtime.mjs.
import fs from 'node:fs';
import path from 'node:path';

function* tar(buffer) {
  const text = (at, n) => { const s = buffer.subarray(at, at + n); const e = s.indexOf(0); return s.subarray(0, e < 0 ? n : e).toString(); };
  for (let at = 0; at < buffer.length - 512;) {
    const name = text(at, 100); if (!name) break;
    const size = parseInt(text(at + 124, 12), 8) || 0;
    if (buffer[at + 156] !== 53) yield [name.replace(/^\.?\//, ''), buffer.subarray(at + 512, at + 512 + size)];
    at += 512 + Math.ceil(size / 512) * 512;
  }
}
// Headers for other processors and languages are never used here.
const UNUSED = /^include\/(?!(c\+\+|wasm32|stddef|stdarg|stdint|stdbool|stdalign|stdnoreturn|stdatomic|float|limits|iso646|inttypes|tgmath|unwind|varargs|wasm_simd128|module\.modulemap|__stddef|__stdarg|__float|stdckdint|stdcountof|stdmbit))/;
const CXX = /^(include\/c\+\+|lib\/wasm32-wasip1\/libc\+\+|share\/libc\+\+)/;
const SKIP = /c\+\+\/v1\/(__cxx03|experimental|ext)\/|^share\/|libclang_rt\.profile|\.so$|modules\.json$|libc\+\+experimental/;

const bundle = files => {
  const list = Buffer.from(JSON.stringify(files.map(([n, d]) => [n, d.length])));
  const head = Buffer.alloc(4); head.writeUInt32LE(list.length);
  return Buffer.concat([head, list, ...files.map(f => f[1])]);
};

export default ([pkg, cxx], { put, pack, read }) => {
  const entries = [...tar(read(pkg, 'gen/llvm-resources.tar'))].filter(([n]) => !UNUSED.test(n) && !SKIP.test(n)).sort((a, b) => (a[0] < b[0] ? -1 : 1));
  const c = entries.filter(([n]) => !CXX.test(n));
  const cpp = entries.filter(([n]) => CXX.test(n) && !/libc\+\+(abi)?\.a$/.test(n));
  // Turn on libc++'s own checks, so v[10] on a short vector explains itself instead of reading random memory.
  const site = cpp.find(([n]) => n.endsWith('/__config_site'));
  const checked = String(site[1]).replace(/(HARDENING_MODE_DEFAULT) 2/, '$1 16').replace(/(ASSERTION_SEMANTIC_DEFAULT) 2/, '$1 32');
  if (checked.match(/DEFAULT (16|32)/g)?.length !== 2) throw new Error('__config_site changed');
  site[1] = Buffer.from(checked);
  c.push(['lib/wasm32-wasip1/libubcheck.a', read(cxx, 'libubcheck.a')]);
  for (const lib of ['libc++.a', 'libc++abi.a', 'libunwind.a']) cpp.push([`lib/wasm32-wasip1/${lib}`, read(cxx, lib)]);
  // The published bundle downloads its own files. Here the app hands them over, already unpacked.
  let js = String(read(pkg, 'gen/bundle.js'));
  const swap = (from, to) => { if (!js.includes(from)) throw new Error('bundle.js changed: ' + from.slice(0, 60)); js = js.replace(from, () => to); };
  swap('// lib/api.js\nvar llvm = new Application(llvm_resources_exports, instantiate, "yowasp-llvm");\nvar runLLVM = llvm.run.bind(llvm);',
    '// lib/api.js\nvar runLLVM;');
  const a = js.indexOf('var modules = async (fetch3)'), b = js.indexOf('// gen/llvm.js', a);
  js = js.slice(0, a) + 'var modules, filesystem, totalSize = 0;\n\n' + js.slice(b);
  const end = js.lastIndexOf('var commands = {');
  js = '// Made by tools/pack-clang.mjs from @yowasp/clang (ISC and Apache 2.0). Do not edit.\n' + js.slice(0, end) + `export function makeClang(coreModules, files) {
  const llvm = new Application({ totalSize: 0, modules: async () => coreModules, filesystem: async () => files }, instantiate, "yowasp-llvm");
  runLLVM = llvm.run.bind(llvm);
  return { runClang: (args, input, options) => runClang(args, input, { fetchProgress() {}, ...options }), runLLVM, Exit };
}
`;
  const version = JSON.parse(read(pkg, 'package.json')).version.split('-').at(-1);
  pack('clang', `22.1.6-${version}`, [
    put('clang/clang.js', js), put('clang/llvm.core.wasm', read(pkg, 'gen/llvm.core.wasm'), true),
    ...[2, 3, 4].map(i => put(`clang/llvm.core${i}.wasm`, read(pkg, `gen/llvm.core${i}.wasm`))),
    put('clang/c-files.bin', bundle(c), true),
  ]);
  pack('cpp', `22.1.6-${version}-eh1`, [put('clang/cpp-files.bin', bundle(cpp), true)]);
  console.log(c.length, 'C files,', cpp.length, 'C++ files');
};
