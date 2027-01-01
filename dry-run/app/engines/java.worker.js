// Java: OpenJDK's javac plus TeaVM, both compiled to WebAssembly.
import { bytes, raw } from "./pack.js";
import { explainArrays, nameArrays } from "./arrays.js";
import { DIRS } from "./packs.js";
const D = DIRS.java;
let compiler, diags = [];

const ready = (async () => {
  const [rt, wasm, sdk, lib] = await Promise.all([import(new URL("../../" + D + "runtime.js", import.meta.url).href), bytes(D + "compiler.bin"), raw(D + "sdk.bin"), raw(D + "classlib.bin")]); // these two stay gzipped: the compiler unpacks them itself
  compiler = (await rt.load(wasm)).exports.createCompiler();
  compiler.setSdk(new Int8Array(sdk.buffer, sdk.byteOffset, sdk.length)); compiler.setTeaVMClasslib(new Int8Array(lib.buffer, lib.byteOffset, lib.length));
  compiler.onDiagnostic(d => diags.push({ tool: d.type, severity: d.severity, file: d.fileName, line: d.lineNumber, col: d.type === "javac" ? d.columnNumber : 0, message: d.message }));
})();
const THREADS = /\b(Thread|Runnable|synchronized|concurrent|Timer|wait|notify|notifyAll|TimeUnit)\b/;
const blank = s => s.replace(/"""[\s\S]*?"""|"(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*'|\/\/[^\n]*|\/\*[\s\S]*?\*\//g, m => m.replace(/[^\n]/g, " "));

/** finds main and says how to call it: {pkg, call} */
function findMain(files) {
  for (const [name, text] of Object.entries(files)) {
    const src = blank(text), m = /(\bstatic\s+)?(?:(?:public|final|synchronized)\s+)*(\bstatic\s+)?(?:(?:public|final)\s+)*void\s+main\s*\(([^)]*)\)/.exec(src);
    if (!m) continue;
    let depth = 0, cls = null, at = 0;
    for (const t of src.slice(0, m.index).matchAll(/[{}]|\b(?:class|record|enum|interface)\s+(\w+)/g)) {
      if (t[0] === "{") depth++; else if (t[0] === "}") depth--; else if (depth === at) cls = t[1];
    }
    const pkg = /^\s*package\s+([\w.]+)\s*;/m.exec(src)?.[1] ?? "", arg = m[3].trim() ? "a" : "";
    if (depth === 0) return { implicit: name, call: (m[1] || m[2] ? "Main" : "new Main()") + `.main(${arg})`, pkg };
    return { pkg, call: (m[1] || m[2] ? cls : `new ${cls}()`) + `.main(${arg})` };
  }
  return null;
}
// TeaVM's clone() of int[], double[] and so on fails unless some method clones an array it was given
const CLONE = /\.\s*clone\s*\(\s*\)/, PRIMS = ["int", "long", "double", "float", "short", "byte", "char", "boolean"];
const KEEP = PRIMS.map(t => `static ${t}[] keep(${t}[] a) { return a.clone(); }`).join(" "), KEPT = `if (${PRIMS.map(t => `keep(new ${t}[1]).length`).join(" + ")} == 0) return; `;
const REPORT = `catch (Throwable t) { System.out.flush(); System.err.print("Exception in thread \\"main\\" "); t.printStackTrace(); }`;
const IMPLICIT = "import java.io.*; import java.math.*; import java.time.*; import java.util.*; import java.util.concurrent.*; import java.util.function.*; import java.util.regex.*; import java.util.stream.*; ";

async function build(files, checks = true) {
  files = { ...files };
  for (const k of Object.keys(files)) if (!k.endsWith(".java")) delete files[k];
  if (!Object.keys(files).length) return { ok: false, diags: [{ severity: "error", message: "There's no .java file to compile." }] };
  const main = findMain(files);
  if (!main) return { ok: false, diags: [{ severity: "error", file: Object.keys(files)[0], line: 1, message: "No main method found. Java starts at: public static void main(String[] args)" }] };
  if (main.implicit) { // a file with a bare main(): wrap it in a class without moving any lines
    const lines = files[main.implicit].split("\n"); let i = 0;
    lines.forEach((l, n) => { if (/^\s*import\s/.test(l)) i = n + 1; });
    if (i < lines.length) lines[i] = IMPLICIT + "final class Main { " + lines[i];
    files[main.implicit] = lines.join("\n") + "\n}";
  }
  compiler.clearSourceFiles(); compiler.clearOutputFiles(); diags = [];
  for (const [k, v] of Object.entries(files)) compiler.addSourceFile(k, v);
  const clones = Object.values(files).some(s => CLONE.test(blank(s)));
  const dir = main.pkg ? main.pkg.replaceAll(".", "/") + "/" : "";
  compiler.addSourceFile(dir + "DryRun__.java", `${main.pkg ? `package ${main.pkg}; ` : ""}final class DryRun__ { ${clones ? KEEP : ""} public static void main(String[] a) { dryrun.Names.mark(); ${clones ? KEPT : ""}try { ${main.call}; } ${REPORT} System.err.print(java.util.concurrent.Pause.openPools > 0 ? '\ue001' : '\ue000'); } }`);
  compiler.addSourceFile("dryrun/Names.java", "package dryrun; public class Names { public static void mark() {} }"); // filled in below
  const mine = () => diags.filter(d => !d.file?.endsWith("DryRun__.java"));
  if (!compiler.compile()) return { ok: false, diags: mine().length ? mine() : diags };
  if (checks) {
    const types = new Set(), put = (n, b) => compiler.addOutputClassFile(n, new Int8Array(b.buffer));
    for (const n of [...compiler.listOutputFiles()]) if (n.endsWith(".class")) { const c = compiler.getOutputFile(n); put(n, explainArrays(new Uint8Array(c.buffer, c.byteOffset, c.length), types)); }
    put("dryrun/Names.class", nameArrays(types));
  }
  const threads = Object.values(files).some(s => THREADS.test(blank(s)));
  const ok = await compiler.generateWebAssembly({ outputName: "app", mainClass: (main.pkg ? main.pkg + "." : "") + "DryRun__", asyncEnabled: threads, assertionsRemoved: true }); // assertions are off unless a JVM is started with -ea
  if (!ok) return { ok: false, diags: diags.map(d => d.tool === "teavm" ? { ...d, message: explain(d) } : d) };
  return { ok: true, diags: mine(), wasm: new Uint8Array(compiler.getWebAssemblyOutputFile("app.wasm")).slice() };
}
const explain = d => /was not found/.test(d.message) ? "This uses a library class or method that the in-app Java doesn't include. It would work in a normal JDK." : d.message;

let last = Promise.resolve(); // one build at a time
onmessage = ({ data }) => { last = last.then(() => answer(data)); };
async function answer({ id, files, checks }) {
  try {
    await ready;
    if (!files) return postMessage({ id, ok: true });
    const r = await build(files, checks !== "off");
    postMessage({ id, ...r }, r.wasm ? [r.wasm.buffer] : []);
  } catch (e) { postMessage({ id, crash: e instanceof RangeError ? "The compiler ran out of stack space on this program." : String(e?.message || e) }); }
}
