// Shared by the browser tests: an iPhone-sized Chromium, a local server, and tiny assertion helpers.
import { createRequire } from 'node:module';
import { serve } from '../serve.mjs';
const { chromium, devices } = createRequire('/opt/node22/lib/node_modules/')('playwright');

export async function phone({ dark = false, onRequest, device = 'iPhone 13', scale } = {}) {
  const site = await serve(0, { onRequest });
  const browser = await chromium.launch();
  const { defaultBrowserType, ...like } = devices[device];
  const context = await browser.newContext({ ...like, ...(scale ? { deviceScaleFactor: scale } : {}), colorScheme: dark ? 'dark' : 'light' });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push('pageerror: ' + e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
  return { site, browser, context, page, errors, close: async () => { await browser.close(); site.server.closeAllConnections?.(); site.server.close(); } };
}

let failures = 0, passes = 0;
export function check(name, ok, detail = '') {
  if (ok) passes++; else failures++;
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${ok || !detail ? '' : '\n     ' + String(detail).slice(0, 1500)}`);
}
export const finish = () => { console.log(`${passes} passed, ${failures} failed`); process.exitCode = failures ? 1 : 0; };

// Waits for the console under the editor to show a final result, then returns its text.
export async function result(page, timeout = 120_000) {
  await page.waitForFunction(() => document.querySelector('.ide .console-foot .result'), null, { timeout });
  return page.evaluate(() => ({ text: document.querySelector('.ide .console-text').innerText, foot: document.querySelector('.ide .console-foot').innerText }));
}
export async function setCode(page, code) {
  await page.evaluate(c => { const v = document.querySelector('.cm-content').cmTile?.view ?? document.querySelector('.cm-content').cmView?.view; v.dispatch({ changes: { from: 0, to: v.state.doc.length, insert: c }, userEvent: 'input' }); }, code);
}
