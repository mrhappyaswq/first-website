// The row of keys above the keyboard, with the symbols that are hard to reach on an iPhone.
import { h, icon } from './dom.js';

const KEYS = {
  python: ': ( ) [ ] " \' = _ , . # { } + - * / % < > ! \\ @ & |',
  java: '; ( ) { } [ ] " \' = < > . , + - * / % ! & | _ : ? @ \\',
  cpp: '; ( ) { } [ ] < > " \' = & * : , . + - / % ! | _ # ? ~ ^ \\',
  c: '; ( ) { } [ ] " \' = * & < > , . + - / % ! | _ # : ? ~ ^ \\',
  rust: '; ( ) { } & : < > " \' = ! , . | _ # [ ] * + - / % ? \\',
};

export function symbolKeys(lang, editor, run, runLabel = 'Run') {
  // Pressing a key must not take the focus away from the editor, or the keyboard would close.
  const key = (label, act, extra = {}) => h('button', { class: 'key', onmousedown: e => e.preventDefault(), onclick: act, ...extra }, label);
  const cmd = (name, ic, label) => key(icon(ic, 20), () => editor.command(name), { 'aria-label': label });
  return [
    h('div', { class: 'keys-scroll' }, cmd('indent', 'tab', 'Indent'), cmd('left', 'left', 'Move left'), cmd('right', 'right', 'Move right'),
      KEYS[lang].split(' ').map(k => key(k, () => editor.type(k))), cmd('undo', 'undo', 'Undo'), cmd('redo', 'redo', 'Redo')),
    key(icon('keyboard', 22), () => editor.blur(), { class: 'key key-fixed', 'aria-label': 'Hide keyboard' }),
    key(icon('play', 20), () => { editor.blur(); run(); }, { class: 'key key-fixed key-run', 'aria-label': runLabel }),
  ];
}
