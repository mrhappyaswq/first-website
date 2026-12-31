// Runs Rust on the Rust Playground (https://play.rust-lang.org). Rust is the only language that needs internet.
// Code is sent only from run(), which is only called when you press Run or Check.
// The service has no field for program input, so the app says so instead of pretending.
const URL_EXECUTE = 'https://play.rust-lang.org/execute';
const WAIT = 45_000;

// Lines that cargo prints about its own work, not about your program.
const CARGO = /^\s+(Compiling|Finished|Running|Downloading|Downloaded|Updating|Locking|Blocking|Adding|Fresh|Dirty) .*$\n?/gm;
export const tidy = text => text
  .replace(/\u001b\[[0-9;]*m/g, '')
  .replace(CARGO, '')
  .replace(/^(error|warning): (could not compile `playground`|`playground` \(bin "playground"\) generated).*$\n?/gm, '')
  .replace(/^\n+/, '');

const reply = (outcome, message) => ({ outcome, message });
const OFFLINE = 'Rust runs on the Rust Playground website, which needs internet. Connect and press Run again.';

export class RustEngine {
  async run(job, on) {
    if (!navigator.onLine) return reply('offline', OFFLINE);
    on({ type: 'status', text: 'Waiting for the Rust Playground' });
    const control = this.control = new AbortController();
    let slow = false;
    const timer = setTimeout(() => { slow = true; control.abort(); }, WAIT);
    const start = performance.now();
    let res, data;
    try {
      res = await fetch(URL_EXECUTE, {
        method: 'POST', headers: { 'content-type': 'application/json' }, signal: control.signal, credentials: 'omit', referrerPolicy: 'no-referrer',
        body: JSON.stringify({ channel: 'stable', mode: 'debug', edition: '2024', crateType: 'bin', tests: false, backtrace: false, code: job.code }),
      });
      data = await res.json().catch(() => null);
    } catch {
      if (slow) return reply('failed', 'The Rust Playground did not answer within 45 seconds. It may be busy. Try again in a minute.');
      if (control.signal.aborted) return reply('stopped');
      if (!navigator.onLine) return reply('offline', OFFLINE);
      return reply('failed', 'The Rust Playground could not be reached. Your connection may be weak, or the service may be down. Try again in a minute.');
    } finally { clearTimeout(timer); }
    if (res.status === 429) return reply('failed', 'The Rust Playground is getting too many requests. Wait a minute, then try again.');
    if (data?.error) return reply('failed', `The Rust Playground reported a problem: ${String(data.error).slice(0, 300)}`);
    if (!res.ok || typeof data?.stdout !== 'string') return reply('failed', `The Rust Playground is not working right now (status ${res.status}). Try again later.`);

    const err = data.stderr ?? '';
    if (data.stdout) on({ type: 'out', stream: 'stdout', text: data.stdout });
    const shown = tidy(err);
    if (shown.trim()) on({ type: 'out', stream: 'stderr', text: shown });
    const ms = performance.now() - start;
    if (data.success) return { outcome: 'ok', status: 0, ms };
    // Cargo uses exit status 101 both for "did not compile" and for a panic, so look at what it said.
    const compile = /could not compile `playground`/.test(err);
    const line = Number((compile ? err.match(/^error(?:\[E\d+\])?:.*\n\s*--> src\/main\.rs:(\d+)/m) : err.match(/panicked at src\/main\.rs:(\d+)/))?.[1] ?? 0);
    if (compile) return { outcome: 'compile', status: 1, line, ms };
    const status = Number(data.exitDetail?.match(/status (\d+)/)?.[1] ?? 1);
    const killed = /signal/.test(data.exitDetail ?? '');
    return {
      outcome: 'error', status, line, ms,
      message: killed ? `The Rust Playground stopped the program (${data.exitDetail.replace(/^Exited with /, '')})` : status === 101 ? 'The program panicked' : undefined,
      hint: killed ? 'It allows about 10 seconds and 512 MB per run. Look for a loop that never ends.' : undefined,
    };
  }
  stop() { this.control?.abort(); }
}
