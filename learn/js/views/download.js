// The sheet that offers a one-time language download, and the progress bar shared with Settings.
import { h, sheet } from '../dom.js';
import { LANGS, PACKS } from '../langs.js';
import { download, downloadSize, langReady, megabytes, missingPacks, onDownloads, packInfo } from '../downloads.js';

export function progressBar(packs) {
  const fill = h('span');
  const text = h('span', { class: 'progress-text' });
  const bar = h('div', { class: 'progress', role: 'progressbar', 'aria-label': 'Download', 'aria-valuemin': '0', 'aria-valuemax': '100' }, fill);
  const update = () => {
    const total = downloadSize(packs), done = packs.reduce((n, p) => n + (packInfo(p)?.done ?? 0), 0);
    const percent = total ? Math.floor(done / total * 100) : 0;
    fill.style.width = percent + '%'; bar.setAttribute('aria-valuenow', percent);
    text.textContent = `${megabytes(done)} of ${megabytes(total)}`;
  };
  update();
  return { el: h('div', { class: 'progress-row' }, bar, text), update };
}

// Resolves true once the language is ready to run offline.
export function ensureLanguage(lang, verb = 'run') {
  if (LANGS[lang].online || langReady(lang)) return Promise.resolve(true);
  const name = LANGS[lang].name, packs = missingPacks(lang);
  return new Promise(resolve => {
    let stopListening = () => {};
    const problem = h('p', { class: 'problem', role: 'alert' });
    const slot = h('div');
    const shared = lang === 'cpp' && packs.includes('clang') ? ' This includes the C compiler, which C++ needs.' : lang === 'cpp' ? ' It uses the C compiler you already have.' : '';
    const button = h('button', { class: 'btn btn-go', onclick: begin }, `Download and ${verb}`);
    async function begin() {
      problem.textContent = '';
      button.hidden = true;
      const bar = progressBar(packs);
      slot.replaceChildren(bar.el);
      stopListening = onDownloads(bar.update);
      try {
        for (const p of packs) await download(p);
        s.close();
      } catch (e) { problem.textContent = e.message; button.hidden = false; button.textContent = 'Try again'; slot.replaceChildren(); }
      stopListening();
    }
    const s = sheet({
      title: `Get ${name} for offline use`, onClose: () => { stopListening(); resolve(langReady(lang)); },
      body: h('div', { class: 'stack' },
        h('p', {}, `${name} needs a one-time download of ${megabytes(downloadSize(packs))}. After that it runs on this phone without internet.${shared}`),
        navigator.onLine ? null : h('p', { class: 'problem' }, 'You are offline right now, so the download cannot start yet.'),
        slot, problem, button),
    });
  });
}
export const packLabel = p => PACKS[p].name;
