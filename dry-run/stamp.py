"""Writes the list of app files and a version into sw.js, next to this script.
Run it after changing anything here: it is how installed copies notice an update."""
import hashlib, json, pathlib, re
app = pathlib.Path(__file__).resolve().parent
skip = re.compile(r"^(sw\.js|stamp\.py|vendor/(?!editor/)|.*README.*|\.|CNAME)")
files = sorted(p.relative_to(app).as_posix() for p in app.rglob("*") if p.is_file())
files = [f for f in files if not skip.match(f)]
h = hashlib.sha256()
for f in files: h.update(f.encode()); h.update((app / f).read_bytes())
sw = app / "sw.js"; s = sw.read_text(encoding="utf-8")
s = re.sub(r'const VERSION = "[^"]*";', f'const VERSION = "{h.hexdigest()[:10]}";', s)
s = re.sub(r"const FILES = \[[^\]]*\];", lambda m: "const FILES = " + json.dumps(files) + ";", s)
sw.write_text(s, encoding="utf-8", newline="\n")
print(len(files), "files,", round(sum((app / f).stat().st_size for f in files) / 1e6, 2), "MB, version", h.hexdigest()[:10])
