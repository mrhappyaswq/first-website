// Rust runs on the official Rust Playground, so it needs a connection.
const URL_ = "https://play.rust-lang.org/execute";
export async function runRust(code, { signal, mode = "debug" } = {}) {
  let r;
  try {
    r = await fetch(URL_, { method: "POST", signal, headers: { "Content-Type": "application/json" }, referrerPolicy: "no-referrer", credentials: "omit",
      body: JSON.stringify({ channel: "stable", mode, edition: "2024", crateType: "bin", tests: false, backtrace: false, code }) });
  } catch (e) { if (e.name === "AbortError") throw e; return { offline: true }; }
  if (r.status === 429) return { busy: "The Rust Playground is limiting requests right now. Wait a minute and run it again." };
  const j = await r.json().catch(() => null);
  if (!j || j.error) return { busy: j?.error ?? `The Rust Playground isn't answering properly (${r.status}). Try again shortly.` };
  // cargo's own chatter isn't interesting; compiler messages are
  const lines = j.stderr.split("\n"), run = lines.findIndex(l => /^\s+Running `/.test(l));
  const skip = /^\s*(Compiling playground|Finished `|Running `|Compiling |Downloading |Downloaded )/;
  const build = (run < 0 ? lines : lines.slice(0, run)).filter(l => !skip.test(l)).join("\n").replace(/^\n+|\s+$/g, "");
  const err = run < 0 ? "" : lines.slice(run + 1).join("\n").replace(/note: run with `RUST_BACKTRACE=1`[^\n]*\n?/g, "");
  const diagnostics = [...build.matchAll(/^(error|warning)(?:\[\w+\])?: ([^\n]*)\n(?:[^\n]*\n)??\s*--> src\/main\.rs:(\d+):(\d+)/gm)]
    .map(m => ({ severity: m[1], message: m[2], file: "main.rs", line: +m[3], col: +m[4] }));
  return { compiled: run >= 0, build: build.replaceAll("src/main.rs", "main.rs"), out: j.stdout, err, diagnostics, code: j.success ? 0 : +(/status (\d+)/.exec(j.exitDetail)?.[1] ?? 1), detail: j.exitDetail };
}
