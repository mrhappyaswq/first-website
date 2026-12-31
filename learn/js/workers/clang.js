// Compiles C and C++ on the device with Clang (YoWASP build). The program itself runs in exec.js.
import { openFile, openBytes, openWasm } from './shared.js';

const post = (m, t) => self.postMessage(m, t);
let clang = null, cxxReady = false;
const trees = { usr: {} };

// The headers and libraries are stored as one file: a JSON list of names and sizes, then the contents back to back.
async function unpack(path, into) {
  const all = new Uint8Array(await (await openFile(path)).arrayBuffer());
  const n = new DataView(all.buffer).getUint32(0, true);
  let at = 4 + n;
  for (const [name, size] of JSON.parse(new TextDecoder().decode(all.subarray(4, at)))) {
    const parts = name.split('/'), last = parts.pop();
    let dir = into;
    for (const p of parts) dir = dir[p] ??= {};
    dir[last] = all.subarray(at, at + size); at += size;
  }
}
async function loadClang() {
  const [{ makeClang }, core, c2, c3, c4] = await Promise.all([
    import('../../runtimes/clang/clang.js'), openWasm('clang/llvm.core.wasm.gz'), openWasm('clang/llvm.core2.wasm'), openWasm('clang/llvm.core3.wasm'), openWasm('clang/llvm.core4.wasm'),
    unpack('clang/c-files.bin.gz', trees.usr),
  ]);
  return makeClang({ 'llvm.core.wasm': core, 'llvm.core2.wasm': c2, 'llvm.core3.wasm': c3, 'llvm.core4.wasm': c4 }, trees);
}
async function load(lang) {
  const tool = await (clang ??= loadClang());
  if (lang === 'cpp' && !cxxReady) { await unpack('clang/cpp-files.bin.gz', trees.usr); cxxReady = true; }
  return tool;
}

// Undefined behavior is caught and explained (see tools/cxx/ubcheck.c). System headers are left alone to keep compiling fast.
const COMMON = ['-O1', '-Wall', '-Wextra', '-Wno-unused-parameter', '-fno-color-diagnostics', '-fmessage-length=0',
  '-fsanitize=undefined', '-fno-sanitize=vptr,function', '-fno-sanitize-recover=all', '-fsanitize-ignorelist=/usr/ignore.txt',
  '-ftrivial-auto-var-init=pattern', '-lubcheck', '-Wl,--undefined=page_checks', ...['malloc', 'free', 'calloc', 'realloc', 'aligned_alloc'].flatMap(f => ['-Wl,--wrap=' + f, '-fno-builtin-' + f])];
const FLAGS = {
  c: ['clang', '-std=c17', ...COMMON],
  cpp: ['clang++', '-std=c++20', ...COMMON, '-fwasm-exceptions', '-lunwind', '-Wl,--wrap=__main_void'],
};
trees.usr['ignore.txt'] = new TextEncoder().encode('src:/usr/*\n');
const hasMain = files => Object.values(files).some(t => /\bmain\s*\(/.test(t.replace(/\/\*[^]*?\*\/|\/\/.*|"(?:[^"\\\n]|\\.)*"/g, '')));

self.onmessage = async ({ data }) => {
  const { type, lang } = data;
  if (type === 'load') {
    try { await load(lang); post({ type: 'ready' }); } catch (e) { clang = null; post({ type: 'failed', message: String(e?.message ?? e) }); }
    return;
  }
  // data: { lang, main: 'main.c', files: { name: text } }
  let log = '';
  const dec = new TextDecoder(), io = b => { if (b) log += dec.decode(b, { stream: true }); };
  try {
    const { runClang, Exit } = await load(lang);
    if (!hasMain({ main: data.files[data.main] })) return post({ type: 'errors', line: 0, text: 'There is no main function to start from. Every program needs one: int main() { ... }\n' });
    let result;
    try {
      result = await runClang([...FLAGS[lang], data.main, '-o', 'program.wasm'], { ...data.files }, { stdout: io, stderr: io });
    } catch (e) {
      if (!(e instanceof Exit)) throw e;
      log = log.replace(/^wasm-ld: error: (?:\S+\.o: )?(undefined symbol: .*)$/gm, 'error: $1 (used but never defined)').replace(/^clang(\+\+)?: error: linker command failed.*\n?/gm, '');
      const at = log.match(/^([^\s:]+):(\d+):\d+: (?:fatal )?error/m);
      return post({ type: 'errors', text: log, line: at?.[1] === data.main ? Number(at[2]) : 0 });
    }
    const wasm = result['program.wasm'];
    const own = wasm.slice();
    const warn = log.match(/^([^\s:]+):(\d+):\d+: warning/m);
    post({ type: 'program', wasm: own, warnings: log, line: warn ? Number(warn[2]) : 0 }, [own.buffer]);
  } catch (e) { post({ type: 'crash', message: String(e?.message ?? e) }); }
};
