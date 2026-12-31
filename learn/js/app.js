// Starts the app and moves between screens. Addresses look like #/code or #/learn/python.
import { h, icon, add, clear, toast, closeSheet } from './dom.js';
import { openStore, state, save, storageProblem } from './store.js';
import { initDownloads } from './downloads.js';
import * as today from './views/today.js';
import * as code from './views/code.js';
import * as settings from './views/settings.js';
import * as learn from './views/learn.js';
import * as lesson from './views/lesson.js';
import * as solve from './views/solve.js';
import * as practice from './views/practice.js';
import * as mock from './views/mock.js';

const TABS = [
  { id: 'today', name: 'Today', icon: 'today', view: today },
  { id: 'learn', name: 'Learn', icon: 'learn', view: learn },
  { id: 'practice', name: 'Practice', icon: 'practice', view: practice },
  { id: 'code', name: 'Code', icon: 'code', view: code },
];
const EXTRA = { settings, lesson, solve, mock, question: { render: practice.renderQuestion }, session: { render: practice.renderSession } };

const view = h('main', { id: 'view', tabindex: '-1' });
const bar = h('nav', { class: 'tabs', 'aria-label': 'Main' }, TABS.map(t =>
  h('a', { href: '#/' + t.id, 'data-tab': t.id }, icon(t.icon), h('span', {}, t.name))));
const places = new Map();        // remembers how far each screen was scrolled
let leave = null, here = '';

export const go = hash => { location.hash = hash; };

async function show() {
  const hash = location.hash.replace(/^#\/?/, '') || 'today';
  const [name, ...rest] = hash.split('/').map(decodeURIComponent);
  const tab = TABS.find(t => t.id === name);
  const screen = tab?.view ?? EXTRA[name] ?? today;
  if (here) places.set(here, view.scrollTop);
  closeSheet();
  leave?.(); leave = null; here = hash;
  let page;
  try { page = await screen.render(rest); } catch (e) {
    console.error(e);
    page = { el: h('div', { class: 'page' }, h('header', { class: 'page-head' }, h('h1', {}, 'This page did not load')), h('p', {}, e.message), h('a', { class: 'btn', href: '#/today' }, 'Go to Today')), title: 'Problem' };
  }
  if (!page) return;                                     // the screen moved on by itself
  if (here !== hash) { page.leave?.(); return; }         // another screen was opened meanwhile
  document.body.dataset.screen = name;
  view.className = page.fill ? 'fill' : '';
  clear(view, page.el);
  document.title = page.title ? `${page.title} - Breakpoint` : 'Breakpoint';
  const active = page.tab ?? tab?.id ?? 'today';
  for (const a of bar.children) if (a.dataset.tab === active) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
  view.scrollTop = page.keepScroll === false ? 0 : places.get(hash) ?? 0;
  leave = page.leave ?? null;
  page.shown?.();
}

export function applySettings() {
  const { theme, codeSize } = state.settings;
  if (theme === 'auto') delete document.documentElement.dataset.theme; else document.documentElement.dataset.theme = theme;
  document.documentElement.style.setProperty('--code-size', codeSize + 'px');
  const dark = theme === 'dark' || (theme === 'auto' && matchMedia('(prefers-color-scheme: dark)').matches);
  document.querySelector('meta[name=theme-color]').content = dark ? '#0b2019' : '#f1f6f1';
}

// Keeps the layout inside the part of the screen the keyboard leaves free.
function watchKeyboard() {
  const vv = window.visualViewport;
  if (!vv) return;
  const fit = () => {
    const hidden = window.innerHeight - vv.height;
    const open = hidden > 120 && vv.scale < 1.05;
    document.documentElement.style.setProperty('--visible', vv.height + 'px');
    document.documentElement.style.setProperty('--shift', vv.offsetTop + 'px');
    const was = document.body.classList.contains('typing');
    document.body.classList.toggle('typing', open);
    if (was !== open) dispatchEvent(new CustomEvent('keyboard', { detail: open }));
  };
  vv.addEventListener('resize', fit); vv.addEventListener('scroll', fit); fit();
}

async function serviceWorker() {
  if (!('serviceWorker' in navigator)) return;
  const reg = await navigator.serviceWorker.register('sw.js');
  let reloading = false;
  const offer = w => toast('A new version is ready.', { label: 'Restart', run: () => { reloading = true; w.postMessage('activate'); } });
  if (reg.waiting && navigator.serviceWorker.controller) offer(reg.waiting);
  reg.addEventListener('updatefound', () => {
    const w = reg.installing;
    w?.addEventListener('statechange', () => { if (w.state === 'installed' && navigator.serviceWorker.controller) offer(w); });
  });
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (reloading) location.reload(); });
}

export async function start() {
  await openStore();
  applySettings();
  matchMedia('(prefers-color-scheme: dark)').addEventListener('change', applySettings);
  add(clear(document.getElementById('app')), [view, bar]);
  watchKeyboard();
  await initDownloads();
  addEventListener('hashchange', show);
  await show();
  if (storageProblem) toast(storageProblem);
  serviceWorker().catch(e => console.warn('offline support', e));
}
export { state, save };
