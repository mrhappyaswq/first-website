// A stand-in for https://play.rust-lang.org/execute, for tests only. It runs the program with the local cargo and
// answers in the format defined in the Playground's own source (ui/src/public_http_api.rs).
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';

export async function execute(req) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'playground-'));
  fs.mkdirSync(path.join(dir, 'src'));
  fs.writeFileSync(path.join(dir, 'src/main.rs'), req.code);
  fs.writeFileSync(path.join(dir, 'Cargo.toml'), `[package]\nname = "playground"\nversion = "0.0.1"\nedition = "${req.edition}"\n`);
  const child = spawn('cargo', ['run', '--offline'], { cwd: dir, env: { ...process.env, CARGO_TARGET_DIR: path.join(dir, 'target') } });
  let stdout = '', stderr = '';
  child.stdout.on('data', d => { stdout += d; }); child.stderr.on('data', d => { stderr += d; });
  const killer = setTimeout(() => { spawn('pkill', ['-9', '-P', String(child.pid)]); child.kill('SIGKILL'); }, 10_000);
  const [code, signal] = await new Promise(ok => child.on('close', (c, s) => ok([c, s])));
  clearTimeout(killer);
  fs.rmSync(dir, { recursive: true, force: true });
  return { success: code === 0, exitDetail: code == null ? `Exited with signal 9 (${signal}): kill program` : `Exited with status ${code}`, stdout, stderr };
}

// Answers the app's requests in a Playwright page. `mode` lets a test pretend that the service is broken.
export async function fakePlayground(page, state = {}) {
  state.requests = [];
  await page.route('https://play.rust-lang.org/**', async route => {
    const headers = { 'access-control-allow-origin': '*', 'access-control-allow-headers': 'content-type' };
    if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 200, headers });
    state.requests.push(route.request().postDataJSON());
    if (state.mode === 'down') return route.abort('connectionrefused');
    if (state.mode === 'busy') return route.fulfill({ status: 429, headers, body: 'Too many requests' });
    if (state.mode === 'error') return route.fulfill({ status: 500, headers, json: { error: 'Unable to pull container' } });
    if (state.mode === 'html') return route.fulfill({ status: 502, headers, body: '<html>Bad gateway</html>' });
    return route.fulfill({ status: 200, headers, json: await execute(state.requests.at(-1)) });
  });
  return state;
}
