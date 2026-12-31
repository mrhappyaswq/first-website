// Runs Python on the device with Pyodide.
import { openFile, Output, Input } from './shared.js';

const post = m => self.postMessage(m);
const out = new Output(post);
let ready = null, input = new Input('');

const SETUP = `
import sys, os, asyncio, linecache, traceback, time, builtins
os.makedirs('/home/user', exist_ok=True)
os.chdir('/home/user')
sys.path.insert(0, '/home/user')
sys.set_int_max_str_digits(20000)

class _Selector:
    # Stands in for the operating system: there are no sockets here, only timers.
    def select(self, timeout):
        if timeout is None:
            raise RuntimeError('every task is waiting for something that never happens')
        if timeout > 0:
            time.sleep(timeout)
        return []

class _Loop(asyncio.BaseEventLoop):
    # A plain event loop, so asyncio.run() waits for its result like it does on a computer.
    def __init__(self):
        super().__init__()
        self._selector = _Selector()
    def _process_events(self, events):
        pass
    def _write_to_self(self):
        pass

def _run(main, *, debug=None, loop_factory=None):
    if not asyncio.iscoroutine(main):
        raise ValueError('a coroutine was expected, got ' + repr(main))
    page_loop = asyncio.events._get_running_loop()
    asyncio.events._set_running_loop(None)
    loop = _Loop()
    try:
        asyncio.events.set_event_loop(loop)
        return loop.run_until_complete(main)
    finally:
        try:
            for t in asyncio.all_tasks(loop):
                t.cancel()
            loop.run_until_complete(loop.shutdown_asyncgens())
        finally:
            loop.close()
            asyncio.events._set_running_loop(page_loop)
asyncio.run = _run

_recursion = sys.getrecursionlimit()

def _bp_main(code, name):
    # The interpreter stays loaded between runs, so undo what the last program may have changed.
    sys.stdout, sys.stderr, sys.stdin = sys.__stdout__, sys.__stderr__, sys.__stdin__
    sys.setrecursionlimit(_recursion)
    sys.settrace(None)
    os.chdir('/home/user')
    asyncio.run = _run
    for key, mod in list(sys.modules.items()):
        if str(getattr(mod, '__file__', '') or '').startswith('/home/user/'):
            del sys.modules[key]
    linecache.clearcache()
    linecache.cache[name] = (len(code), None, code.splitlines(True), name)
    space = {'__name__': '__main__', '__builtins__': builtins, '__file__': name, '__doc__': None}
    status, line = 0, 0
    try:
        try:
            exec(compile(code, name, 'exec'), space)
        except SystemExit as e:
            if e.code is None or isinstance(e.code, int):
                status = e.code or 0
            else:
                print(e.code, file=sys.stderr)
                status = 1
        except BaseException as e:
            status = 1
            tb = e.__traceback__
            while tb and tb.tb_frame.f_code.co_filename != name:
                tb = tb.tb_next
            if isinstance(e, SyntaxError) and e.filename == name:
                line = e.lineno or 0
            t = tb
            while t:
                if t.tb_frame.f_code.co_filename == name:
                    line = t.tb_lineno
                t = t.tb_next
            sys.stdout.flush()
            traceback.print_exception(type(e), e, tb)
    finally:
        for s in (sys.stdout, sys.stderr):
            try:
                s.flush()
            except Exception:
                pass
        space.clear()
    return [status, line]
`;

async function load() {
  const [{ loadPyodide }] = await Promise.all([import('../../runtimes/python/pyodide.mjs')]);
  const realFetch = self.fetch;
  // The WebAssembly file is stored compressed, so its request is answered from the .gz copy.
  self.fetch = (url, opts) => (String(url?.url ?? url).endsWith('pyodide.asm.wasm')
    ? openFile('python/pyodide.asm.wasm.gz', 'application/wasm') : realFetch(url, opts));
  const py = await loadPyodide({
    indexURL: new URL('../../runtimes/python/', import.meta.url).href,
    lockFileContents: { info: { abi_version: '2026_0', arch: 'wasm32', platform: 'emscripten_5_0_3', python: '3.14.2' }, packages: {} },
    packageBaseUrl: new URL('../../runtimes/python/', import.meta.url).href,
    env: { HOME: '/home/user', NO_COLOR: '1', PYTHON_COLORS: '0', PYTHONDONTWRITEBYTECODE: '1' },
  });
  self.fetch = realFetch;
  py.setStdin({ stdin: () => input.next(), isatty: false });
  py.setStdout({ write: b => { out.bytes('stdout', b); return b.length; }, isatty: true });
  py.setStderr({ write: b => { out.bytes('stderr', b); return b.length; }, isatty: true });
  py.runPython(SETUP);
  return py;
}

self.onmessage = async ({ data }) => {
  if (data.type === 'load') {
    ready ??= load();
    try { await ready; post({ type: 'ready' }); } catch (e) { ready = null; post({ type: 'failed', message: String(e?.message ?? e) }); }
    return;
  }
  if (data.type !== 'run') return;
  try {
    const py = await (ready ??= load());
    out.reset();
    input = new Input(data.stdin, line => { out.write('echo', line); });
    for (const [name, text] of Object.entries(data.files ?? {})) py.FS.writeFile('/home/user/' + name, text);
    const main = py.globals.get('_bp_main');
    const start = performance.now();
    let status = 1, line = 0;
    const r = main(data.code, data.name ?? 'main.py');
    [status, line] = r.toJs(); r.destroy(); main.destroy();
    out.flush();
    post({ type: 'done', status, line, ms: performance.now() - start, needsInput: input.ranOut });
  } catch (e) {
    out.flush();
    post({ type: 'crash', message: String(e?.message ?? e) });
  }
};
