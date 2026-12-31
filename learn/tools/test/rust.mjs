// Browser test: Rust through a stand-in for the Playground.   node learn/tools/test/rust.mjs
import { phone, check, finish, result, setCode } from './common.mjs';
import { fakePlayground } from './playground.mjs';

const p = await phone();
const { page, context } = p;
const service = await fakePlayground(page);
await page.goto(p.site.url + '#/code');
await page.waitForSelector('.cm-content');
await page.click('.file-button'); await page.click('.sheet >> text=New file'); await page.click('.sheet .file-row:has(.badge.rust)');
await page.waitForFunction(() => document.querySelector('.file-button').innerText.includes('.rs'));
check('opening and editing sends nothing', service.requests.length === 0);
const run = async code => { if (code) await setCode(page, code); await page.click('.btn-run'); return result(page); };

let r = await run();
check('hello world, without cargo noise', r.text.trim() === 'Hello, world!' && r.foot.includes('Finished'), JSON.stringify(r));
const sent = service.requests[0];
check('request has exactly the documented fields', JSON.stringify(Object.keys(sent).sort()) === '["backtrace","channel","code","crateType","edition","mode","tests"]' && sent.edition === '2024', JSON.stringify(sent));

r = await run('fn main() {\n    let s = String::from("a");\n    let t = s;\n    println!("{s} {t}");\n}');
check('compile error keeps the compiler message', r.text.includes('error[E0382]') && r.foot.includes('did not compile') && r.foot.includes('Go to line 4') && !r.text.includes('Compiling'), r.text + r.foot);
r = await run('fn main() {\n    let v = vec![1, 2, 3];\n    let i = v.len();\n    println!("before");\n    println!("{}", v[i]);\n}');
check('panic is explained', r.text.includes('before') && r.text.includes('index out of bounds') && r.foot.includes('panicked') && r.foot.includes('Go to line 5'), r.text + r.foot);

await page.click('[data-panel=input]');
check('program input is off and says why', await page.locator('.input-box').isDisabled() && (await page.innerText('.panel-input')).includes('does not accept program input'));

for (const [mode, words] of [['busy', 'too many requests'], ['down', 'could not be reached'], ['error', 'Unable to pull container'], ['html', 'not working right now (status 502)']]) {
  service.mode = mode; r = await run();
  check(`service problem is clear: ${mode}`, r.foot.includes(words), r.foot);
}
service.mode = null;
const before = service.requests.length;
await context.setOffline(true);
r = await run();
check('offline message, nothing sent', r.foot.includes('You are offline') && r.foot.includes('needs internet') && service.requests.length === before, r.foot);
await page.evaluate(async () => { const { openSnippet } = await import('./js/views/code.js'); openSnippet({ code: 'fn main() { println!("7"); }', lang: 'rust', title: 'Example', expected: '7' }); });
r = await run();
check('offline shows the saved output', r.foot.includes('Saved output') && r.foot.trim().endsWith('7'), r.foot);
await context.setOffline(false);
await setCode(page, 'fn main() { loop {} }');
await page.click('.btn-run'); await page.waitForTimeout(400); await page.click('.btn-run');
r = await result(page);
check('Stop cancels the request', r.foot.includes('Stopped'), r.foot);
const odd = p.errors.filter(e => !/Failed to load resource|ERR_|net::/.test(e));
check('no unexpected page errors', odd.length === 0, odd.join('\n'));
await p.close(); finish();
