// Python: CPython compiled to WebAssembly (Pyodide). One interpreter, a clean slate for every run.
import { open, abs } from "./pack.js";
import { DIRS } from "./packs.js";
import { Stdio, OutputLimit } from "./stdio.js";
const D = DIRS.python;
let py, harness, io, stopped = false;

const ready = (async () => {
  // Pyodide asks for its files by name; hand it our saved copies
  const real = self.fetch.bind(self);
  self.fetch = (u, o) => {
    const url = String(u?.url ?? u);
    if (url.endsWith("pyodide.asm.wasm")) return open(D + "pyodide.asm.wasm.bin", "application/wasm");
    if (url.startsWith(abs(D))) return open(D + url.slice(abs(D).length).split("?")[0], url.endsWith(".json") ? "application/json" : "application/octet-stream");
    return real(u, o);
  };
  const { loadPyodide } = await import(abs(D + "pyodide.mjs"));
  py = await loadPyodide({ indexURL: abs(D) });
  py.setStdout({ write: b => { emit(1, b); return b.length; }, isatty: true });
  py.setStderr({ write: b => { emit(2, b); return b.length; }, isatty: true });
  py.setStdin({ stdin: () => { const l = io.readLine(); return l === null ? undefined : l + "\n"; }, isatty: false });
  py.runPython(HARNESS); harness = py.globals.get("_dryrun");
})();
function emit(fd, b) {
  if (stopped) return;
  try { io.bytes(fd, b); } catch (e) { if (!(e instanceof OutputLimit)) throw e; stopped = true; interrupt(); }
}
let irq = null; const interrupt = () => { if (irq) irq[0] = 2; };

const HARNESS = String.raw`
def _dryrun_setup():
    import sys, os, time, traceback, types, asyncio, selectors, linecache, io, builtins, atexit, contextvars, gc, logging, signal, warnings, getpass, re, errno
    HOME = "/home/pyodide"

    class _Selector(selectors._BaseSelectorImpl):
        def select(self, timeout=None):
            if timeout and timeout > 0: time.sleep(timeout)
            return []

    class _Loop(asyncio.base_events.BaseEventLoop):
        """An event loop that really blocks, so asyncio.run() behaves like it does on a desktop."""
        def __init__(self):
            super().__init__()
            self._selector = _Selector()
        def _process_events(self, events): pass
        def _write_to_self(self): pass

    class _Policy(asyncio.events._BaseDefaultEventLoopPolicy): _loop_factory = _Loop
    asyncio.run = asyncio.runners.run

    def input_(prompt="", /):
        sys.stdout.write(str(prompt)); sys.stdout.flush()
        line = sys.stdin.readline()
        if not line: raise EOFError("EOF when reading a line")
        return line.rstrip("\n")
    builtins.input = input_
    def getpass_(prompt="Password: ", stream=None, *, echo_char=None): return input_(prompt)
    getpass.getpass = getpass_

    def system(command):
        word = re.match(r"\s*(\w*)", command)[1]
        if word in ("cls", "clear"): sys.stdout.write("\x1b[H\x1b[2J"); return 0
        if word in ("pause", "color", "title", "chcp", "mode", "stty", ""): return 0
        sys.stdout.flush(); print(f'os.system("{command}") was skipped: there is no shell in this app.', file=sys.stderr); return -1
    def leave(status): raise SystemExit(status)
    os.system, os._exit = system, leave
    os.environ["PYTHON_COLORS"] = "0"

    exits = []  # functions to call when the program ends; the interpreter itself stays
    def register(func, /, *args, **kwargs): exits.append((func, args, kwargs)); return func
    def unregister(func): exits[:] = [x for x in exits if x[0] != func]
    atexit.register, atexit.unregister = register, unregister

    # All programs share one interpreter, so whatever a program changes has to be put back before the next one runs.
    base = set(sys.modules)
    kept = [(n, m, dict(vars(m))) for n, m in sys.modules.items() if type(m) is types.ModuleType and n.split(".")[0] not in ("sys", "__main__", "js", "pyodide", "_pyodide", "_pyodide_core", "pyodide_js")]
    known = dict(vars(builtins)); environ = dict(os.environ); lists = [(x, x[:]) for x in (sys.path, sys.meta_path, sys.path_hooks)]
    hooks = {n: getattr(sys, n) for n in ("stdin", "stdout", "stderr", "displayhook", "excepthook", "unraisablehook", "breakpointhook")}
    loggers = set(logging.root.manager.loggerDict)

    def borrowed(module):
        """did the program put something of its own into a library module, such as a fake function for a test?"""
        return any(type(v) in (types.FunctionType, type) and v.__module__ == "__main__" for v in list(vars(module).values()))

    def clean():
        builtins.__dict__.update(known)  # first, because everything below needs them
        sys.settrace(None); sys.setprofile(None); sys.setrecursionlimit(1000); sys.set_int_max_str_digits(4300); gc.enable()
        signal.signal(signal.SIGINT, signal.default_int_handler)
        for n, v in hooks.items(): setattr(sys, n, v)
        for n in ("tracebacklimit", "last_exc", "last_type", "last_value", "last_traceback"):
            if hasattr(sys, n): delattr(sys, n)
        for x, was in lists: x[:] = was
        if dict(os.environ) != environ: os.environ.clear(); os.environ.update(environ)
        for n, m, was in kept:
            d = vars(m)
            for k in [k for k in d if k not in was and sys.modules.get(f"{n}.{k}") is not d[k]]: del d[k]
            for k, v in was.items():
                if d.get(k, kept) is not v: d[k] = v
        for n in [n for n in sys.modules if n not in base]:
            m = sys.modules[n]
            if (getattr(m, "__file__", None) or "").startswith(HOME) or type(m) is types.ModuleType and borrowed(m): del sys.modules[n]
        if "random" in sys.modules: sys.modules["random"].seed()
        named = logging.root.manager.loggerDict
        for l in [logging.root, *named.values()]:
            if isinstance(l, logging.Logger):
                for h in l.handlers:
                    try: h.close()
                    except Exception: pass
                l.handlers.clear(); l.filters.clear(); l.disabled = False; l.propagate = True; l.level = 0
        for n in set(named) - loggers: del named[n]
        logging.disable(0); logging.root.setLevel(logging.WARNING)

    NET = {errno.EHOSTUNREACH, errno.ENETUNREACH, errno.ECONNREFUSED, errno.ENOTCONN}
    def hint(e, tb):
        """a plain word about things that exist in Python but not inside a web app"""
        text, name = str(e), getattr(e, "name", None) or ""; top = name.split(".")[0]
        if isinstance(e, ModuleNotFoundError) and text == f"No module named '{name}'":
            if top in ("_multiprocessing", "_posixsubprocess"): return "Python in this app can’t start other processes."
            if top in sys.stdlib_module_names: return f"{top} comes with Python on a computer, but it can’t work inside this app."
            return f"There’s no {top}.py in this project, and this app only has Python’s own standard library."
        if isinstance(e, (OSError, RuntimeError)) and (isinstance(e, BlockingIOError) or getattr(e, "errno", None) in NET or any(re.search(r"/(socket|ssl|http/client|urllib/request|asyncio/streams)\.py$", f.filename) for f in traceback.extract_tb(tb))): return "Programs in this app can’t use the network."
        if "can't start new thread" in text: return "Python in this app can’t start threads. asyncio does work."
        if "does not support processes" in text: return "Python in this app can’t start other programs."
        if type(e).__name__ == "ZoneInfoNotFoundError": return "This app has no list of the world’s time zones. datetime.timezone.utc and fixed offsets do work."

    def go(files, entry, argv):
        for root, dirs, names in os.walk(HOME, topdown=False):
            for n in names: os.unlink(os.path.join(root, n))
            for d in dirs: os.rmdir(os.path.join(root, d))
        os.chdir(HOME); before = {}
        for name, text in files.items():
            path = os.path.join(HOME, name); os.makedirs(os.path.dirname(path), exist_ok=True)
            with open(path, "w", newline="") as f: f.write(text)
            before[name] = text
        if HOME not in sys.path: sys.path.insert(0, HOME)
        import importlib; importlib.invalidate_caches(); linecache.clearcache(); exits.clear()
        main = types.ModuleType("__main__"); main.__file__ = entry; saved = sys.modules["__main__"]
        sys.modules["__main__"] = main; sys.argv = [entry, *argv]
        code, where, note, tb = 0, None, None, None
        host = asyncio._get_running_loop(), asyncio.events._event_loop_policy; asyncio._set_running_loop(None); asyncio.events._event_loop_policy = _Policy()  # the page has a loop of its own
        sys.setrecursionlimit(1000)
        try:
            try:
                with warnings.catch_warnings(): contextvars.Context().run(exec, compile(files[entry], entry, "exec", dont_inherit=True), main.__dict__)
            finally:
                try: sys.stdout.flush()
                except Exception: pass
        except SystemExit as e:
            code = e.code if isinstance(e.code, int) else 0 if e.code is None else 1
            if e.code is not None and not isinstance(e.code, int): print(e.code, file=sys.stderr)
        except KeyboardInterrupt: code, where = -2, None
        except BaseException as e:
            builtins.__dict__.update(known)
            code = 1; tb = e.__traceback__; note = hint(e, tb)
            while tb and tb.tb_frame.f_code.co_filename.startswith("<"): tb = tb.tb_next
            for name in files: linecache.cache[name] = (len(files[name]), None, files[name].splitlines(True), name)
            if sys.excepthook is hooks["excepthook"]: sys.stderr.write("".join(traceback.format_exception(type(e), e, tb)).replace(HOME + "/", ""))
            else:
                try: sys.excepthook(type(e), e, tb)
                except Exception: traceback.print_exc()
            if isinstance(e, SyntaxError) and e.filename in files: where = (e.filename, e.lineno or 1, e.offset or 1, f"{type(e).__name__}: {e.msg}", (e.end_offset or 0) if e.end_lineno == e.lineno else 0)
            else:
                for f in traceback.extract_tb(tb):
                    n = f.filename.removeprefix(HOME + "/")
                    if n in files: where = (n, f.lineno, 0 if f.colno is None else f.colno + 1, "".join(traceback.format_exception_only(type(e), e)).strip().splitlines()[-1], f.end_colno + 1 if f.end_colno is not None and f.end_lineno == f.lineno else 0)
        finally: sys.modules["__main__"] = saved
        # the end of a program: atexit functions, newest first, and then whatever objects are left get deleted
        try:
            while exits and code != -2:
                f, a, k = exits.pop()
                try: f(*a, **k)
                except SystemExit: pass
                except Exception: print(f"Exception ignored in atexit callback {f!r}:", file=sys.stderr); traceback.print_exc()
            for n in [n for n, m in sys.modules.items() if (getattr(m, "__file__", None) or "").startswith(HOME)]: del sys.modules[n]
            main = tb = f = a = k = None; gc.collect()
            try: sys.stdout.flush(); sys.stderr.flush()
            except Exception: pass
        except KeyboardInterrupt: code, where = -2, None
        clean(); gc.collect(); asyncio._set_running_loop(host[0]); asyncio.events._event_loop_policy = host[1]
        closed = any(x.closed for x in (sys.stdin, sys.stdout, sys.stderr)); wrote = {}
        if not closed: sys.stdout.flush(); sys.stderr.flush()
        for root, dirs, names in os.walk(HOME):
            dirs[:] = [d for d in dirs if d != "__pycache__"]
            for n in names:
                p = os.path.join(root, n); rel = os.path.relpath(p, HOME)
                with open(p, "rb") as f: data = f.read()
                if before.get(rel, "").encode() != data: wrote[rel] = data
        return code, where, wrote, note, closed
    gc.collect(); gc.freeze()
    return go
_dryrun = _dryrun_setup()
del _dryrun_setup
`;

onmessage = async ({ data }) => {
  const { id, files, entry, args, interrupt: buf } = data;
  try {
    await ready;
    if (!files) return postMessage({ id, type: "loaded" });
    io = new Stdio(data); stopped = false;
    irq = buf ? new Uint8Array(buf) : new Uint8Array(1); irq[0] = 0; py.setInterruptBuffer(irq);
    postMessage({ id, type: "start" }); const t = performance.now(), f = py.toPy(files), a = py.toPy(args ?? []);
    const r = harness(f, entry, a), [code, where, wrote, note, closed] = r.toJs({ dict_converter: Object.fromEntries }); r.destroy(); f.destroy(); a.destroy();
    io.flush();
    postMessage({ id, type: "exit", code: stopped ? null : code, wrote, note, dead: closed, ms: performance.now() - t,
      crash: stopped ? "Stopped: the program printed more than 400,000 characters. Check for a loop that never ends." : code === -2 ? "Stopped." : null,
      diagnostics: where ? [{ file: where[0], line: where[1], col: where[2], endCol: where[4], severity: "error", message: where[3] }] : [] });
  } catch (e) { io?.flush(); postMessage({ id, type: "exit", code: null, dead: true, crash: "Python stopped unexpectedly: " + String(e?.message || e).split("\n").at(-2) }); }
};
