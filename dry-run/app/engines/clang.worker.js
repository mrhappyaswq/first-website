// C and C++: Clang and LLD compiled to WebAssembly.
import { open, bytes, untar } from "./pack.js";
import { DIRS } from "./packs.js";
const D = DIRS.clang;
let app, Exit, sys, pch, pchHeader;

const ready = (async () => {
  const load = async n => { try { return await WebAssembly.compileStreaming(await open(n, "application/wasm")); } catch { return WebAssembly.compile(await bytes(n)); } };
  const [mod, core, small, tar, p] = await Promise.all([import(new URL("../../" + D + "llvm.js", import.meta.url).href), load(D + "llvm.bin"), bytes(D + "llvm-small.bin"), bytes(D + "sysroot.bin"), bytes(D + "std.bin")]);
  const s = untar(small), modules = { "llvm.core.wasm": core };
  for (const n of ["llvm.core2.wasm", "llvm.core3.wasm", "llvm.core4.wasm"]) modules[n] = await WebAssembly.compile(s[n]);
  sys = untar(tar).sys; pch = p; pchHeader = sys["std.h"]; delete sys["std.h"]; Exit = mod.Exit;
  app = new mod.Application({ modules: async () => modules, filesystem: async () => ({ sys }), totalSize: 0 }, mod.instantiate, "llvm");
})();

async function tool(args, files) {
  let log = ""; const td = new TextDecoder(), w = b => { if (b) log += td.decode(b, { stream: true }); };
  try { return { files: await app.run(args, files, { stdout: w, stderr: w, decodeASCII: false, fetchProgress() {} }), log, ok: true }; }
  catch (e) { if (!(e instanceof Exit)) throw e; return { files: e.files, log, ok: false }; }
}

const EH = ["-target-feature", "+exception-handling", "-target-feature", "+multivalue", "-target-feature", "+reference-types", "-exception-model=wasm", "-mllvm", "-wasm-enable-eh", "-mllvm", "-wasm-use-legacy-eh=false"];
const COMMON = ["-triple", "wasm32-unknown-wasip1", "-O1", "-disable-free", "-clear-ast-before-backend"];
const CODEGEN = ["-mrelocation-model", "static", "-mframe-pointer=none", "-ffp-contract=on", "-fno-rounding-math", "-mconstructor-aliases", "-target-cpu", "generic", "-fvisibility=hidden"];
// Checked builds leave the program's own functions unoptimised, so bugs aren't optimised away before they show.
const UB = "null,array-bounds,signed-integer-overflow,integer-divide-by-zero,shift-base,shift-exponent,vla-bound,bool,pointer-overflow,nonnull-attribute";
const CHECKS = ["-fsanitize=" + UB + ",return,unreachable", "-fsanitize-recover=" + UB, "-fsanitize-ignorelist=/sys/ignore.txt"];
const WRAP = ["malloc", "free", "calloc", "realloc", "aligned_alloc", "posix_memalign"].map(f => "--wrap=" + f);
// WASI has no signals, process ids or file mappings; the C library can imitate them
const EMULATED = ["signal", "process-clocks", "getpid", "mman"];
// setjmp and longjmp are built on exceptions, which C otherwise does without
const JUMPS = ["-mllvm", "-wasm-enable-sjlj"], C_JUMPS = [...EH.filter((x, i) => x !== "-wasm-enable-eh" && EH[i + 1] !== "-wasm-enable-eh"), ...JUMPS];
// long double has 128 bits here, and support for printing it makes every other decimal number print five times slower
const LONG_DOUBLE = /\blong\s+double\b|%[-+ #0-9.*]*L[aefgAEFG]|(?:\d\.\d*|\.\d+|\d[eE][-+]?\d+)(?:[eE][-+]?\d+)?[lL]\b|\bLDBL_|\b(?:strtold|stold|get_money|put_money)\b|\b(?:a?(?:sin|cos|tan)h?|atan2|sqrt|cbrt|pow|hypot|exp2?|expm1|log(?:2|10|1p|b)?|fabs|fm(?:a|od|in|ax)|floor|ceil|trunc|round|rint|nearbyint|remainder|erf|erfc|[lt]gamma)l\s*\(/;
const isC = f => f.endsWith(".c");
function cc1(src, checks, jumps) {
  const c = isC(src);
  return [c ? "clang" : "clang++", "-cc1", ...COMMON, "-main-file-name", c ? src : "main.cpp", ...CODEGEN,
    ...(c ? (jumps ? C_JUMPS : []) : [...EH, ...(jumps ? JUMPS : []), "-fcxx-exceptions", "-fexceptions", "-internal-isystem", "/sys/cxx"]),
    "-internal-isystem", "/sys/clang", "-internal-isystem", "/sys/c",
    ...EMULATED.map(x => "-D_WASI_EMULATED_" + x.toUpperCase().replace("-", "_")),
    "-Wall", "-Wextra", "-Wno-unused-parameter", ...(checks ? CHECKS : []), "-std=" + (c ? "gnu17" : "c++23"), "-ferror-limit", "19", "-fgnuc-version=4.2.1",
    ...(c ? [] : ["-D_LIBCPP_HARDENING_MODE=_LIBCPP_HARDENING_MODE_EXTENSIVE", "-disable-llvm-verifier", "-include-pch", "std.pch"]), ...(checks ? ["-include", "/sys/checked.h"] : []),
    "-emit-obj", "-o", src + ".o", "-x", c ? "c" : "c++", src];
}

async function build(files, checks) {
  const te = new TextEncoder(), tree = {};
  for (const [k, v] of Object.entries(files)) tree[k] = typeof v === "string" ? te.encode(v) : v;
  const srcs = Object.keys(files).filter(f => /\.(c|cc|cpp|cxx)$/.test(f));
  if (!srcs.length) return { ok: false, log: "There's no .c or .cpp file to compile.\n" };
  const objs = {}, has = re => Object.values(files).some(t => re.test(t)), jumps = has(/\blongjmp\b/); let log = "", ok = true;
  for (const s of srcs) {
    const r = await tool(cc1(s, checks, jumps), isC(s) ? { ...tree } : { ...tree, "std.pch": pch, "std.h": pchHeader });
    log += r.log; ok &&= r.ok; if (r.ok) objs[s + ".o"] = r.files[s + ".o"];
  }
  if (!ok) return { ok, log };
  const cpp = srcs.some(s => !isC(s));
  const r = await tool(["wasm-ld", "-m", "wasm32", "-L/sys/lib", cpp ? "/sys/lib/crt1-cpp.o" : "/sys/lib/crt1-command.o", ...Object.keys(objs),
    ...(checks ? [...WRAP, "/sys/lib/checks.o", ...(cpp ? ["/sys/lib/checks-new.o"] : [])] : []),
    "--wrap=pthread_create", "--start-lib", "/sys/lib/host.o", ...(cpp ? ["/sys/lib/format.o", "/sys/lib/regex.o"] : []), "--end-lib", ...(cpp ? ["-lunwind", "-lc++", "-lc++abi"] : []),
    ...(jumps ? ["-lsetjmp"] : []), ...EMULATED.map(x => "-lwasi-emulated-" + x), ...(has(LONG_DOUBLE) ? ["-lc-printscan-long-double"] : []), "-lc", "/sys/lib/libclang_rt.builtins.a",
    "-z", "stack-size=8388608", "--stack-first", "--strip-debug", "--export=fflush", "-o", "a.wasm"], objs);
  return { ok: r.ok, log: log + r.log, wasm: r.ok ? r.files["a.wasm"].slice() : undefined };
}

let last = Promise.resolve(); // one build at a time
onmessage = ({ data }) => { last = last.then(() => answer(data)); };
async function answer({ id, files, checks = true }) {
  try {
    await ready;
    if (!files) return postMessage({ id, ok: true });
    const r = await build(files, checks);
    postMessage({ id, ...r }, r.wasm ? [r.wasm.buffer] : []);
  } catch (e) { postMessage({ id, crash: e instanceof RangeError ? "The compiler ran out of stack space on this program." : String(e?.message || e) }); }
}
