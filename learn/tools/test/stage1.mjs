// Browser test: app shell, IDE and offline Python.   node learn/tools/test/stage1.mjs
import { phone, check, finish, result, setCode } from './common.mjs';

const p = await phone();
const { page, context } = p;
await page.goto(p.site.url + '#/code');
await page.waitForSelector('.cm-content');
const runButton = page.locator('.btn-run');
const run = async code => { if (code != null) await setCode(page, code); await runButton.click(); return result(page); };

// First run offers the download
await runButton.click();
await page.waitForSelector('.sheet');
check('first run offers a download with its size', (await page.innerText('.sheet')).includes('7.4 MB'));
await page.click('.sheet .btn-go');
let r = await result(page);
check('hello world', r.text.trim() === 'Hello, world!' && r.foot.includes('Finished'), JSON.stringify(r));

r = await run('import sys\nprint(sys.version.split()[0])\nprint(sum(x*x for x in range(10)))');
check('runs Python 3.14', /^3\.14\.\d+\n285/.test(r.text), r.text);

r = await run('def f(x):\n    return 1 / x\n\nprint("before")\nf(0)');
check('error shows a clean traceback', r.text.includes('before') && r.text.includes('line 5, in <module>') && r.text.includes('ZeroDivisionError: division by zero') && !r.text.includes('_pyodide') && !r.text.includes('_bp_main'), r.text);
check('error offers its line', r.foot.includes('Go to line 2'), r.foot);

r = await run('print("ok")\nif True\n    print(1)');
check('syntax error shows its line', r.text.includes('SyntaxError') && r.text.includes('line 2') && r.foot.includes('Go to line 2'), r.text + r.foot);

// Program input
await page.click('[data-panel=input]');
await page.fill('.input-box', 'Sam\n41');
r = await run('name = input("Name? ")\nage = int(input("Age? "))\nprint(f"{name} is {age + 1}")');
check('program input is read and echoed', r.text.includes('Name? Sam\nAge? 41\nSam is 42'), JSON.stringify(r.text));
r = await run('input()\ninput()\ninput()');
check('running out of input is explained', r.text.includes('EOFError') && r.foot.includes('asked for more input'), r.foot);

// Runs do not leak into each other
r = await run('leak = 1\nprint("set")');
r = await run('print("leak" in globals())');
check('each run starts clean', r.text.trim() === 'False', r.text);

r = await run('import sys, io, os\nsys.stdout = io.StringIO()\nos.chdir("/")');
r = await run('import os\nprint("visible", os.getcwd())');
check('a program cannot break the next one', r.text.trim() === 'visible /home/user', r.text);

r = await run('import asyncio\nasync def work(n, t):\n    await asyncio.sleep(t)\n    print("done", n)\n    return n\nasync def main():\n    return await asyncio.gather(work(1, .05), work(2, .01))\nprint(asyncio.run(main()))\nprint("after")');
check('asyncio.run waits for its result', r.text.trim() === 'done 2\ndone 1\n[1, 2]\nafter', r.text);

r = await run('import sys\nsys.exit(3)');
check('exit code is shown', r.foot.includes('exit code 3'), r.foot);

// Stop and runaway programs
await setCode(page, 'n = 0\nwhile True:\n    n += 1');
await runButton.click();
await page.waitForFunction(() => document.querySelector('.btn-run').innerText.includes('Stop'));
await page.waitForTimeout(700);
await runButton.click();
r = await result(page);
check('Stop ends an endless loop', r.foot.includes('Stopped'), r.foot);
r = await run('while True:\n    print("spam")');
check('endless printing is cut off', r.foot.includes('printed too much'), r.foot);
r = await run('print("still works")');
check('runs again after being stopped', r.text.trim() === 'still works', r.text);

// Typing: smart quotes, auto-indent, symbol keys
await setCode(page, '');
await page.click('.cm-content');
await page.keyboard.insertText('print(\u201chi\u201d)');
check('smart quotes become plain quotes', (await page.innerText('.cm-content')).includes('print("hi")'), await page.innerText('.cm-content'));
await page.evaluate(() => document.body.classList.add('typing'));
await setCode(page, '');
for (const k of ['(', ')', ':']) await page.locator('.keys .key', { hasText: new RegExp('^\\' + k + '$') }).click();
check('symbol keys type and close brackets', (await page.innerText('.cm-content')).trim() === '():', await page.innerText('.cm-content'));
await page.evaluate(() => document.body.classList.remove('typing'));

// Files survive a restart
await setCode(page, 'print("kept")');
await page.waitForTimeout(600);
await page.reload();
await page.waitForSelector('.cm-content');
check('file is saved and reopened', (await page.innerText('.cm-content')).includes('print("kept")'));

// Importing another saved file
await page.evaluate(async () => { const { files } = await import('./js/store.js'); await files.put(files.make('helper.py', 'python', 'def double(x):\n    return 2 * x\n')); });
r = await run('from helper import double\nprint(double(21))');
check('can import another saved Python file', r.text.trim() === '42', r.text);

// Import, export, rename through the real screens
await page.click('.file-button');
await page.waitForSelector('.file-list');
const [chooser] = await Promise.all([page.waitForEvent('filechooser'), page.click('.sheet >> text=Import')]);
await chooser.setFiles({ name: 'imported.py', mimeType: 'text/x-python', buffer: Buffer.from('print("from a file")\r\n') });
await page.waitForFunction(() => document.querySelector('.file-button').innerText.includes('imported.py'));
r = await run();
check('imports a file', r.text.trim() === 'from a file', r.text);
await page.evaluate(() => { navigator.canShare = undefined; });
await page.click('[aria-label="File actions"]');
const [dl] = await Promise.all([page.waitForEvent('download'), page.click('.sheet >> text=Export file')]);
check('exports a file', dl.suggestedFilename() === 'imported.py');
await page.click('.file-button'); await page.waitForSelector('.file-list');
const [zip] = await Promise.all([page.waitForEvent('download'), page.click('.sheet >> text=Export all')]);
check('exports all files as a zip', zip.suggestedFilename() === 'breakpoint-files.zip');
await zip.saveAs('/tmp/bp-files.zip');
await page.click('.sheet [aria-label=Close]');

// Offline: wait for the service worker, cut the network, reload, run
await page.waitForFunction(() => navigator.serviceWorker.controller);
await context.setOffline(true);
p.site.server.closeAllConnections(); await new Promise(ok => p.site.server.close(ok));     // the server is really gone
await page.reload();
await page.waitForSelector('.cm-content');
check('app opens offline', true);
r = await run('import json, random, collections\nprint(json.dumps({"offline": True}))');
check('Python runs offline', r.text.trim() === '{"offline": true}', r.text + r.foot);
await page.goto(p.site.url + '#/settings');
await page.waitForSelector('.rows');
check('settings show Python as offline', (await page.innerText('.rows')).includes('Works offline'));
check('no unexpected page errors', p.errors.length === 0, p.errors.join('\n'));
await p.browser.close();
finish();
