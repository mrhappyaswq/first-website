// Rebuilds the C++ runtime (libunwind, libc++abi, libc++) WITH exceptions, for the on-device C++ compiler.
//
// Why: @yowasp/clang ships a libc++ that was built without exceptions, so "throw", "catch" and even
// std::vector::at() fail to link. This script compiles the matching LLVM sources with that very same
// clang, using WebAssembly exception handling (supported by Safari 15.2+).
//
// Usage: node build-cxx-runtime.mjs <yowasp-package-dir> <llvm-project-dir> <out-dir>
// It also builds cxx/ubcheck.c, which explains undefined behavior in plain words.
//   <llvm-project-dir> must be a checkout of the tag that `clang --version` reports (see NOTES.md).
import fs from 'node:fs';
import path from 'node:path';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import os from 'node:os';

const EH = ['-fwasm-exceptions'];
const OPT = ['-O2', '-DNDEBUG'];

const CXX_SOURCES = `algorithm any bind call_once charconv chrono error_category exception expected
 filesystem/filesystem_clock filesystem/filesystem_error filesystem/path functional hash memory memory_resource
 new_handler new_helpers optional print random_shuffle ryu/d2fixed ryu/d2s ryu/f2s stdexcept string system_error
 typeinfo valarray variant vector verbose_abort atomic barrier condition_variable_destructor condition_variable
 future mutex_destructor mutex shared_mutex thread random fstream ios ios.instantiations iostream locale ostream
 regex strstream filesystem/directory_entry filesystem/directory_iterator filesystem/operations`.trim().split(/\s+/);

const ABI_SOURCES = `cxa_aux_runtime cxa_default_handlers cxa_demangle cxa_exception_storage cxa_guard cxa_handlers
 cxa_vector cxa_virtual stdlib_exception stdlib_stdexcept stdlib_typeinfo abort_message fallback_malloc
 private_typeinfo stdlib_new_delete cxa_exception cxa_personality cxa_thread_atexit`.trim().split(/\s+/);

function readTree(dir) {
  const out = {};
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) out[e.name] = readTree(p);
    else if (e.isFile()) out[e.name] = new Uint8Array(fs.readFileSync(p));
  }
  return out;
}

if (isMainThread) {
  const [, , pkg, llvm, out] = process.argv;
  if (!out) { console.error('usage: build-cxx-runtime.mjs <yowasp-package-dir> <llvm-project-dir> <out-dir>'); process.exit(2); }
  const jobs = [];
  for (const s of CXX_SOURCES) jobs.push({
    lib: 'c++', obj: `cxx_${s.replace(/\W/g, '_')}.o`,
    args: ['clang++', '-std=c++26', ...OPT, ...EH, '-w', '-nostdinc++', '-isystem', '/usr/include/c++/v1',
      '-I', 'libcxx/src', '-I', 'libcxxabi/include', '-I', 'libc', '-I', 'libc/include', '-D_LIBCPP_BUILDING_LIBRARY', '-DLIBCXX_BUILDING_LIBCXXABI',
      '-D_LIBCPP_REMOVE_TRANSITIVE_INCLUDES', '-DLIBC_NAMESPACE=__llvm_libc_common_utils',
      '-fvisibility=hidden', '-fvisibility-inlines-hidden', '-fsized-deallocation', '-c', `libcxx/src/${s}.cpp`],
  });
  for (const s of ABI_SOURCES) jobs.push({
    lib: 'c++abi', obj: `abi_${s}.o`,
    args: ['clang++', '-std=c++26', ...OPT, ...EH, '-w', '-nostdinc++', '-isystem', '/usr/include/c++/v1',
      '-I', 'libcxxabi/include', '-I', 'libcxxabi/src', '-I', 'libcxx/src', '-I', 'libunwind/include',
      '-D_LIBCXXABI_BUILDING_LIBRARY', '-D_LIBCPP_BUILDING_LIBRARY', '-DLIBCXXABI_USE_LLVM_UNWINDER=1', '-fstrict-aliasing',
      '-fvisibility=hidden', '-fvisibility-inlines-hidden', '-c', `libcxxabi/src/${s}.cpp`],
  });
  jobs.push({
    lib: 'unwind', obj: 'Unwind-wasm.o',
    args: ['clang', '-std=c17', ...OPT, ...EH, '-w', '-I', 'libunwind/include', '-I', 'libunwind/src',
      '-D_LIBUNWIND_IS_NATIVE_ONLY', '-D_LIBUNWIND_HAS_NO_THREADS', '-D_LIBUNWIND_HIDE_SYMBOLS', '-c', 'libunwind/src/Unwind-wasm.c'],
  });
  jobs.push({ lib: 'unwind', obj: 'cpp_exception.o', args: ['clang', ...EH, '-c', '__cpp_exception.S'] });       // the tag that C++ throws
  jobs.push({ lib: 'ubcheck', obj: 'ubcheck.o', args: ['clang', '-std=c17', ...OPT, '-Wall', '-c', 'ubcheck.c'] });
  jobs.push({ lib: 'unwind', obj: 'main_wrap.o', args: ['clang++', '-std=c++20', ...OPT, ...EH, '-c', 'main_wrap.cpp'] });
  jobs.find(j => j.obj === 'cxx_verbose_abort.o').args.splice(-1, 1, 'verbose_abort.cpp');                       // our wording
  if (process.env.ONLY) jobs.splice(0, jobs.length, ...jobs.filter(j => j.obj.match(process.env.ONLY)));
  const objs = { 'c++': {}, 'c++abi': {}, unwind: {}, ubcheck: {} };
  const failed = [];
  let next = 0, done = 0;
  await Promise.all(Array.from({ length: Math.min(os.cpus().length, 4) }, () => new Promise((resolve, reject) => {
    const w = new Worker(new URL(import.meta.url), { workerData: { pkg: path.resolve(pkg), llvm: path.resolve(llvm) } });
    const give = () => { if (next < jobs.length) w.postMessage(jobs[next++]); else { w.terminate(); resolve(); } };
    w.on('message', m => {
      if (m.ready) return give();
      done++;
      if (m.error) { failed.push(m.obj); console.log(`FAIL ${m.obj}\n${m.error.slice(0, 3000)}`); }
      else { objs[m.lib][m.obj] = m.data; console.log(`${done}/${jobs.length} ${m.obj} ${m.data.length}`); }
      give();
    });
    w.on('error', reject);
  })));
  if (failed.length) { console.error('failed:', failed.join(' ')); process.exit(1); }
  for (const lib of Object.keys(objs)) if (!Object.keys(objs[lib]).length) delete objs[lib];
  const { runLLVM } = await import(path.resolve(pkg, 'gen/bundle.js'));
  fs.mkdirSync(out, { recursive: true });
  for (const [lib, files] of Object.entries(objs)) {
    const name = `lib${lib}.a`;
    const res = await runLLVM(['ar', 'crsD', name, ...Object.keys(files).sort()], files, { fetchProgress() {} });
    fs.writeFileSync(path.join(out, name), res[name]);
    console.log(name, res[name].length);
  }
} else {
  const { runClang } = await import(path.join(workerData.pkg, 'gen/bundle.js'));
  const src = {
    libcxx: { src: readTree(path.join(workerData.llvm, 'libcxx/src')) },
    libcxxabi: { src: readTree(path.join(workerData.llvm, 'libcxxabi/src')), include: readTree(path.join(workerData.llvm, 'libcxxabi/include')) },
    libunwind: { src: readTree(path.join(workerData.llvm, 'libunwind/src')), include: readTree(path.join(workerData.llvm, 'libunwind/include')) },
    libc: { shared: readTree(path.join(workerData.llvm, 'libc/shared')), src: readTree(path.join(workerData.llvm, 'libc/src')),
      include: readTree(path.join(workerData.llvm, 'libc/include')), hdr: readTree(path.join(workerData.llvm, 'libc/hdr')) },
    '__cpp_exception.S': new Uint8Array(fs.readFileSync(path.join(workerData.llvm, 'compiler-rt/lib/builtins/wasm/__cpp_exception.S'))),
    'ubcheck.c': new Uint8Array(fs.readFileSync(new URL('cxx/ubcheck.c', import.meta.url))),
    'main_wrap.cpp': new Uint8Array(fs.readFileSync(new URL('cxx/main_wrap.cpp', import.meta.url))),
    'verbose_abort.cpp': new Uint8Array(fs.readFileSync(new URL('cxx/verbose_abort.cpp', import.meta.url))),
  };
  // Two small source fixes: WASI has no copy_file_range(), and the compiler's virtual files cannot resolve "../".
  const edit = (dir, name, fn) => { dir[name] = new TextEncoder().encode(fn(new TextDecoder().decode(dir[name]))); };
  edit(src.libcxx.src.filesystem, 'operations.cpp', t => t.replace('|| _LIBCPP_HAS_MUSL_LIBC ||', '||'));
  (function walk(dir) {
    for (const [k, v] of Object.entries(dir)) {
      if (!(v instanceof Uint8Array)) walk(v);
      else if (k.endsWith('.h')) edit(dir, k, t => t.replace(/#\s*include "\.\.\/llvm-libc-/g, '#include "llvm-libc-'));
    }
  })(src.libc.include);
  const dec = new TextDecoder();
  parentPort.on('message', async job => {
    let log = '';
    const io = b => { if (b) log += dec.decode(b); };
    try {
      const res = await runClang([...job.args, '-o', job.obj], structuredClone(src), { stdout: io, stderr: io, fetchProgress() {} });
      parentPort.postMessage({ lib: job.lib, obj: job.obj, data: res[job.obj] });
    } catch (e) { parentPort.postMessage({ lib: job.lib, obj: job.obj, error: log + '\n' + (e.stack || e) }); }
  });
  parentPort.postMessage({ ready: true });
}
