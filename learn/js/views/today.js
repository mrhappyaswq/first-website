// Home screen.
import { h, icon } from '../dom.js';
import { files } from '../store.js';
import { LANGS } from '../langs.js';

export async function render() {
  const recent = (await files.list()).slice(0, 5);
  const el = h('div', { class: 'page' },
    h('header', { class: 'page-head' }, h('h1', {}, 'Today'), h('a', { class: 'icon-btn', href: '#/settings', 'aria-label': 'Settings' }, icon('gear'))),
    h('a', { class: 'here', href: '#/code' }, h('span', { class: 'here-mark' }, icon('play', 18)), h('span', { class: 'here-text' }, h('strong', {}, recent[0] ? recent[0].name : 'Write your first program'), h('span', {}, recent[0] ? 'Continue in the editor' : 'Open the editor and press Run'))),
    recent.length > 1 ? h('section', {}, h('h2', {}, 'Recent files'), h('ul', { class: 'file-list' }, recent.slice(1).map(f => h('li', {}, h('a', { class: 'file-row', href: '#/code' }, h('span', { class: 'badge ' + f.lang }, LANGS[f.lang].badge), h('span', { class: 'file-name' }, f.name)))))) : null);
  return { el, title: 'Today' };
}
