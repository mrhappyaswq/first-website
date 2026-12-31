// Runs one finished WebAssembly program: Java (from TeaVM) or C and C++ (WASI). Stop ends this worker.
import { Output, Input } from './shared.js';
import { runWasi } from './wasi.js';

const post = m => self.postMessage(m);
const out = new Output(post);

async function runJava(wasm, input, threads) {
  const { load } = await import('../../runtimes/java/compiler.wasm-runtime.js');
  let pending = 0, settle, over = false;
  const end = new Promise(ok => { settle = ok; });
  const finish = (status, note) => { if (!over) { over = true; settle({ status, note }); } };
  let line = new Uint8Array(0), at = 0;
  const encoder = new TextEncoder();
  // Every thread is waiting and no timer is left: on a computer this program would hang.
  const stuck = () => { if (!over && pending === 0) finish(1, 'stuck'); };
  const app = await load(wasm, {
    onExit: status => finish(status),
    installImports(o) {
      // Characters arrive as UTF-16 units, so pairs such as emoji are joined by the output buffer.
      o.teavmConsole.putcharStdout = c => out.write('stdout', String.fromCharCode(c));
      o.teavmConsole.putcharStderr = c => out.write('stderr', String.fromCharCode(c));
      o.teavmConsole.getcharStdin = () => {
        if (at >= line.length) { const next = input.next(); if (next == null) return -1; line = encoder.encode(next); at = 0; }
        return line[at++];
      };
      o.teavm.takeStackTrace = () => ({ getStack: () => [] });
      const { offer, kill } = o.teavmAsync, live = new Set();
      o.teavmAsync.offer = (event, run, time) => {
        pending++;
        const id = offer(event, e => { live.delete(id); pending--; try { run(e); } catch (err) { fail(err); } setTimeout(stuck); }, time);
        live.add(id);
        return id;
      };
      o.teavmAsync.kill = id => { if (live.delete(id)) pending--; kill(id); };
    },
  });
  function fail(e) {
    if (over || app?.killedWithCode != null) return;
    const text = String(e?.message ?? e);
    if (e instanceof RangeError || /call stack/i.test(text)) out.write('stderr', 'Exception in thread "main" java.lang.StackOverflowError\n');
    else if (/array is too large|invalid array/i.test(text)) out.write('stderr', 'Exception in thread "main" java.lang.NegativeArraySizeException (or an array too large for this phone)\n');
    else if (/memory|allocation/i.test(text)) out.write('stderr', 'Exception in thread "main" java.lang.OutOfMemoryError\n');
    else out.write('stderr', `The program crashed: ${text}\n`);
    finish(1);
  }
  const start = performance.now();
  try { app.exports.main([]); } catch (e) { fail(e); }
  if (threads) setTimeout(stuck);              // the launcher calls System.exit() once every thread has ended
  else finish(0);
  const result = await end;
  return { ...result, ms: performance.now() - start };
}

self.onmessage = async ({ data }) => {
  const input = new Input(data.stdin, line => out.write('echo', line));
  post({ type: 'status', text: 'Running' });
  try {
    const r = await (data.kind === 'java' ? runJava(data.wasm, input, data.threads) : runWasi(data.wasm, input, out));
    out.flush();
    post({ type: 'done', needsInput: input.ranOut, ...r });
  } catch (e) { out.flush(); post({ type: 'crash', message: String(e?.message ?? e) }); }
};
