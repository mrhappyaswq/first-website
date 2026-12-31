// Runs programs through the app's own engines in a real (headless) browser. Used by tests and by verify.mjs --device.
import { createRequire } from 'node:module';
import { serve } from './serve.mjs';
const { chromium } = createRequire('/opt/node22/lib/node_modules/')('playwright');

export async function openDevice(pages = 1) {
  const site = await serve(0);
  const browser = await chromium.launch();
  const context = await browser.newContext({ serviceWorkers: 'block' });
  const idle = [], waiting = [];
  for (let i = 0; i < pages; i++) {
    const page = await context.newPage();
    await page.goto(site.url + 'icons/');          // any page of this site will do: only the modules are needed
    await page.evaluate(async () => { window.runner = await import('/learn/js/runner.js'); });
    idle.push(page);
  }
  const release = page => { const next = waiting.shift(); if (next) next(page); else idle.push(page); };
  return {
    // job: { lang, code, stdin, sources, main, limit } -> { outcome, status, stdout, stderr, ms }
    async run(job) {
      const page = idle.pop() ?? await new Promise(ok => waiting.push(ok));
      try {
        return await page.evaluate(async j => {
          const text = { stdout: '', stderr: '', warning: '', echo: '' };
          const r = await window.runner.run(j, e => { if (e.type === 'out') text[e.stream] += e.text; });
          return { ...r, ...text };
        }, { limit: 20, ...job });
      } finally { release(page); }
    },
    close: async () => { await browser.close(); site.server.closeAllConnections?.(); site.server.close(); },
  };
}
