// Packs the language runtimes into ../runtimes and writes packs.json (sizes and checksums used by the downloader).
//
// Usage: node build-runtimes.mjs <part> <source folder...>
//   python <pyodide npm package dir>
//   clang  <@yowasp/clang npm package dir> <folder with libc++.a, libc++abi.a, libunwind.a from build-cxx-runtime.mjs>
//   java   <unzipped teavm-javac dist folder> <folder with extra Java classes, see java-extras>
// Large binaries are stored gzipped, so every file stays far below GitHub's 100 MB limit and downloads are smaller.
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '../runtimes');
const packsFile = path.join(root, 'packs.json');
const packs = fs.existsSync(packsFile) ? JSON.parse(fs.readFileSync(packsFile, 'utf8')) : {};

export function put(rel, data, gzip = false) {
  const file = path.join(root, rel + (gzip ? '.gz' : ''));
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, gzip ? zlib.gzipSync(data, { level: 9 }) : data);
  return path.relative(root, file);
}

export function pack(name, version, rels) {
  const files = rels.map(rel => {
    const data = fs.readFileSync(path.join(root, rel));
    return { path: rel, size: data.length, sha256: crypto.createHash('sha256').update(data).digest('hex') };
  });
  packs[name] = { version, size: files.reduce((a, f) => a + f.size, 0), files };
  fs.writeFileSync(packsFile, JSON.stringify(packs, null, 1) + '\n');
  console.log(name, version, (packs[name].size / 1e6).toFixed(1) + ' MB', rels.length, 'files');
}

const [, , part, ...src] = process.argv;
const read = (...p) => fs.readFileSync(path.join(...p));

if (part === 'python') {
  const v = JSON.parse(read(src[0], 'package.json')).version;
  pack('python', v, [
    put('python/pyodide.mjs', String(read(src[0], 'pyodide.mjs')).replace(/\n?\/\/# sourceMappingURL=.*\s*$/, '\n')),
    put('python/pyodide.asm.mjs', read(src[0], 'pyodide.asm.mjs')),
    put('python/pyodide.asm.wasm', read(src[0], 'pyodide.asm.wasm'), true),
    put('python/python_stdlib.zip', read(src[0], 'python_stdlib.zip')),
  ]);
} else if (part === 'clang' || part === 'java') {
  const { default: build } = await import(`./pack-${part}.mjs`);
  await build(src, { put, pack, read });
} else {
  console.error('part must be python, clang or java'); process.exit(2);
}
