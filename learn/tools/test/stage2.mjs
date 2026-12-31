// Browser test: Java, C and C++ through the real screens, then offline.   node learn/tools/test/stage2.mjs
import { phone, check, finish, result, setCode } from './common.mjs';

const p = await phone();
const { page, context } = p;
const newFile = async lang => {
  const before = await page.innerText('.file-button');
  await page.click('.file-button'); await page.click('.sheet >> text=New file');
  await page.click(`.sheet .file-row:has(.badge.${lang})`);
  await page.waitForFunction(b => document.querySelector('.file-button').innerText !== b, before);
};
const run = async (code, input) => {
  if (code != null) await setCode(page, code);
  if (input != null) { await page.click('[data-panel=input]'); await page.fill('.input-box', input); }
  await page.click('.btn-run'); return result(page);
};
const download = async (size, extra) => {
  await page.click('.btn-run'); await page.waitForSelector('.sheet .btn-go');
  const text = await page.innerText('.sheet');
  check(`download sheet says ${size}`, text.includes(size) && (!extra || text.includes(extra)), text);
  await page.click('.sheet .btn-go');
  return result(page);
};
await page.goto(p.site.url + '#/code'); await page.waitForSelector('.cm-content');

// Java
await newFile('java');
let r = await download('4.6 MB');
check('Java: hello world', r.text.trim() === 'Hello, world!', r.text + r.foot);
r = await run('import java.util.*;\n\npublic class Greeter {\n  public static void main(String[] args) {\n    Scanner in = new Scanner(System.in);\n    System.out.print("Name? ");\n    String name = in.nextLine();\n    System.out.println("Hi " + name);\n    int[] a = new int[2];\n    a[name.length()] = 1;\n  }\n}\n', 'Sam');
check('Java: reads input, names the file after the class, explains the crash', r.text.includes('Name? Sam\nHi Sam') && r.text.includes('Index 3 out of bounds for length 2') && r.text.includes('at Greeter.main(Greeter.java:10)') && r.foot.includes('Go to line 10'), r.text + r.foot);
r = await run('public class Main {\n  public static void main(String[] args) {\n    int x = 5\n  }\n}\n');
check('Java: compile error with line', r.text.includes("';' expected") && r.foot.includes('did not compile') && r.foot.includes('Go to line 3'), r.text + r.foot);
await setCode(page, 'public class Main {\n  public static void main(String[] args) {\n    while (true) { }\n  }\n}\n');
await page.click('.btn-run');
await page.waitForFunction(() => document.querySelector('.console-foot').innerText.includes('Running'), null, { timeout: 60_000 });
await page.waitForTimeout(300); await page.click('.btn-run');
r = await result(page);
check('Java: Stop ends an endless loop', r.foot.includes('Stopped'), r.foot);

// C++ brings the C compiler with it
await newFile('cpp');
r = await download('25 MB', 'includes the C compiler');
check('C++: hello world', r.text.trim() === 'Hello, world!', r.text + r.foot);
r = await run('#include <iostream>\n#include <vector>\n#include <stdexcept>\nint main() {\n  std::vector<int> v{1, 2, 3};\n  int i;\n  std::cin >> i;\n  try { std::cout << v.at(i) << "\\n"; }\n  catch (const std::out_of_range&) { std::cout << "out of range\\n"; }\n  std::cout << v[i];\n}\n', '7');
check('C++: exceptions work, bad index is explained', r.text.includes('out of range') && r.text.includes('vector[] index out of bounds'), r.text + r.foot);

// C needs nothing more
await newFile('c');
r = await run();
check('C: ready without another download', r.text.trim() === 'Hello, world!', r.text + r.foot);
r = await run('#include <stdio.h>\n#include <limits.h>\nint main(void) {\n  int n;\n  printf("n? ");\n  scanf("%d", &n);\n  printf("%d\\n", n * 2);\n  int big = INT_MAX;\n  big += n;\n  printf("%d\\n", big);\n}\n', '21');
check('C: undefined behavior stops the program with its line', r.text.includes('n? 21\n42') && r.text.includes('integer overflow: 2147483647 + 21 does not fit in \'int\'') && r.foot.includes('Go to line 9'), r.text + r.foot);
r = await run('#include <stdio.h>\nint main(void) {\n  printf("%d\\n", 1.5);\n}\n');
check('C: compiler warnings are shown', r.text.includes("warning: format specifies type 'int'"), r.text);

// Offline
await page.waitForFunction(() => navigator.serviceWorker.controller);
await context.setOffline(true);
p.site.server.closeAllConnections(); await new Promise(ok => p.site.server.close(ok));
await page.reload(); await page.waitForSelector('.file-button .file-name');
check('the last edit survived a sudden reload', (await page.innerText('.cm-content')).includes('1.5') && await page.locator('.file-button .badge.c').count() === 1, await page.innerText('.file-button'));
r = await run('#include <stdio.h>\nint main(void) { puts("c offline"); }\n');
check('C runs offline', r.text.includes('c offline'), r.text + r.foot);
await newFile('cpp'); r = await run('#include <iostream>\n#include <map>\nint main() { std::map<int, int> m{{1, 2}}; std::cout << "cpp offline " << m[1]; }\n');
check('C++ runs offline', r.text.includes('cpp offline 2'), r.text + r.foot);
await newFile('java'); r = await run('public class Main { public static void main(String[] a) { System.out.println("java offline"); } }');
check('Java runs offline', r.text.includes('java offline'), r.text + r.foot);
await newFile('python'); await page.click('.btn-run'); await page.waitForSelector('.sheet');
check('a missing language says why it cannot download', (await page.innerText('.sheet')).includes('You are offline'));
await page.click('.sheet .btn-go'); await page.waitForFunction(() => document.querySelector('.sheet [role=alert]')?.textContent);
check('download failure is explained', (await page.innerText('.sheet')).includes('needs internet'), await page.innerText('.sheet'));
await page.click('.sheet [aria-label=Close]');

// Removing C also takes C++ offline support away, and says so
await page.evaluate(() => { location.hash = '#/settings'; }); await page.waitForSelector('.rows');
await page.click('.row:has(strong:text-is("C")) button'); await page.waitForSelector('.sheet');
check('removing C warns about C++', (await page.innerText('.sheet')).includes('C++ needs it too'));
await page.click('.sheet .btn-danger');
await page.waitForFunction(() => [...document.querySelectorAll('.row')].some(x => x.innerText.startsWith('C\n') && x.innerText.includes('Not downloaded')));
check('C is removed', true);
const odd = p.errors.filter(e => !/Failed to load resource|ERR_|net::/.test(e));
check('no unexpected page errors', odd.length === 0, odd.join('\n'));
await p.browser.close(); finish();
