// Compiles Java on the device: OpenJDK's javac, then TeaVM turns the classes into a WebAssembly program.
// The finished program runs in a separate worker (exec.js), so Stop never throws away the loaded compiler.
import { openBytes, openWasm, openFile } from './shared.js';

const post = (m, t) => self.postMessage(m, t);
let ready = null, notes = [];

async function load() {
  const { load: loadModule } = await import('../../runtimes/java/compiler.wasm-runtime.js');
  const [bytes, sdk, lib, extras] = await Promise.all([
    openFile('java/compiler.wasm.gz', 'application/wasm').then(r => r.arrayBuffer()),
    openBytes('java/compile-classlib-teavm.bin'), openBytes('java/runtime-classlib-teavm.bin'), openBytes('java/extras.jar'),
  ]);
  const compiler = (await loadModule(new Uint8Array(bytes))).exports.createCompiler();
  const signed = b => new Int8Array(b.buffer, b.byteOffset, b.byteLength);
  compiler.setSdk(signed(sdk));
  compiler.setTeaVMClasslib(signed(lib));
  compiler.addJarFile(signed(extras));
  compiler.onDiagnostic(d => notes.push({
    type: d.type, severity: d.severity, file: d.fileName, line: d.lineNumber, column: d.columnNumber ?? 0, message: d.message,
  }));
  return compiler;
}

// Prints an uncaught exception the way the java command does. When the program uses threads, it also waits for them,
// because a Java program ends only when its last non-daemon thread has ended.
const THREADS = /\b(Thread|Runnable|Executors?|ExecutorService|CompletableFuture|Timer|synchronized|wait|ForkJoinPool)\b/;
const launcher = (main, threads) => `public class BpLaunch {
  public static void main(String[] args) ${threads ? 'throws Exception ' : ''}{
    int code = 0;
    try { ${main}.main(args); }
    catch (Throwable e) { System.out.flush(); System.err.print("Exception in thread \\"main\\" "); e.printStackTrace(); code = 1; }
    ${threads ? 'synchronized (Thread.class) { while (Thread.activeCount() > 1) Thread.class.wait(); }\n    System.exit(code);' : 'if (code != 0) System.exit(code);'}
  }
}
`;

function report(sources) {
  return notes.filter(n => n.severity === 'error').map(n => {
    const text = sources[n.file]?.split('\n')[n.line - 1];
    const lines = n.message.split('\n');
    const where = n.line > 0 ? `${n.file}:${n.line}: error: ` : 'error: ';
    const pointer = text != null && n.column > 0 ? `${text}\n${text.slice(0, n.column - 1).replace(/[^\t]/g, ' ')}^` : text;
    return [where + lines[0], pointer, ...lines.slice(1)].filter(x => x != null).join('\n');
  }).join('\n') + '\n';
}

self.onmessage = async ({ data }) => {
  if (data.type === 'load') {
    ready ??= load();
    try { await ready; post({ type: 'ready' }); } catch (e) { ready = null; post({ type: 'failed', message: String(e?.message ?? e) }); }
    return;
  }
  // data: { sources: { 'Main.java': text }, main: 'Main' or null }
  try {
    const c = await (ready ??= load());
    const compile = sources => {
      notes = []; c.clearSourceFiles(); c.clearOutputFiles();
      for (const [name, text] of Object.entries(sources)) c.addSourceFile(name, text);
      return c.compile();
    };
    if (!compile(data.sources)) return post({ type: 'errors', text: report(data.sources), line: notes.find(n => n.severity === 'error')?.line ?? 0, file: notes.find(n => n.severity === 'error')?.file });
    let main = data.main;
    if (!main) {
      const found = [...c.detectMainClasses()];
      if (!found.length) return post({ type: 'errors', line: 0, text: 'There is no main method to start from. Add this to one of your classes:\n\n  public static void main(String[] args) {\n  }\n' });
      main = found.includes('Main') ? 'Main' : found[0];
    }
    const threads = Object.values(data.sources).some(s => THREADS.test(s));
    if (main.includes('.')) return post({ type: 'errors', line: 0, text: 'Remove the "package" line at the top. This app runs single files without a package.\n' });
    if (!compile({ ...data.sources, 'BpLaunch.java': launcher(main, threads) })) return post({ type: 'errors', text: report(data.sources), line: 0 });
    c.trackLines('(BpLaunch|Tests)(\\$.*)?\\.class');        // so that an exception can say which line it came from
    const ok = await c.generateWebAssembly({ outputName: 'app', mainClass: 'BpLaunch', obfuscated: true });
    if (!ok) {
      const missing = notes.filter(n => n.type === 'teavm' && n.severity === 'error').map(n => n.message);
      return post({ type: 'errors', line: 0, text: `This program uses part of the Java library that is not available on this phone:\n${[...new Set(missing)].slice(0, 8).map(m => '  ' + m).join('\n')}\n` });
    }
    const wasm = new Uint8Array(c.getWebAssemblyOutputFile('app.wasm'));
    post({ type: 'program', wasm, threads }, [wasm.buffer]);
  } catch (e) { post({ type: 'crash', message: String(e?.message ?? e) }); }
};
