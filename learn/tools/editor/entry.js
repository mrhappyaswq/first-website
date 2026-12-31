// Source of lib/editor.js. Rebuild with: node tools/build-editor.mjs <folder with node_modules>
import { EditorState, Compartment, Prec, StateEffect, StateField } from '@codemirror/state';
import {
  EditorView, keymap, lineNumbers, highlightActiveLine, highlightActiveLineGutter, highlightSpecialChars, Decoration,
} from '@codemirror/view';
import {
  defaultKeymap, history, historyKeymap, indentWithTab, undo, redo, indentMore, indentLess, toggleComment,
  cursorCharLeft, cursorCharRight, cursorLineUp, cursorLineDown,
} from '@codemirror/commands';
import { indentOnInput, bracketMatching, indentUnit, syntaxHighlighting } from '@codemirror/language';
import { closeBrackets, closeBracketsKeymap, insertBracket, autocompletion, completionKeymap, completeAnyWord } from '@codemirror/autocomplete';
import { search, searchKeymap, openSearchPanel } from '@codemirror/search';
import { python } from '@codemirror/lang-python';
import { java, javaLanguage } from '@codemirror/lang-java';
import { cpp, cppLanguage } from '@codemirror/lang-cpp';
import { rust, rustLanguage } from '@codemirror/lang-rust';
import { classHighlighter, highlightCode } from '@lezer/highlight';

const words = (lang, list) => lang.data.of({ autocomplete: list.split(' ').map(label => ({ label, type: 'keyword' })) });
const anyWord = lang => lang.data.of({ autocomplete: completeAnyWord });

const C_WORDS = 'auto break case char const continue default do double else enum extern float for if inline int long register return short signed sizeof static struct switch typedef union unsigned void volatile while include define printf scanf malloc calloc realloc free strlen strcpy strcmp strcat fgets NULL size_t';
const CPP_WORDS = C_WORDS + ' bool class constexpr cout cin endl delete explicit false friend mutable namespace new noexcept nullptr operator override private protected public string template this throw true try catch typename using vector virtual push_back emplace_back unordered_map unique_ptr shared_ptr make_unique make_shared static_cast begin end size';
const JAVA_WORDS = 'abstract boolean break byte case catch char class continue default do double else enum extends final finally float for if implements import instanceof int interface long new null package private protected public record return sealed short static super switch this throw throws true false try void while var yield String System.out.println System.out.print List ArrayList Map HashMap Set HashSet Integer Double Scanner length';
const RUST_WORDS = 'as async await break const continue crate dyn else enum false fn for if impl in let loop match mod move mut pub ref return self Self static struct super trait true type unsafe use where while println! print! format! vec! String Vec Option Some None Result Ok Err Box HashMap iter collect unwrap expect clone';

const languages = {
  python: () => [python(), indentUnit.of('    ')],
  java: () => [java(), words(javaLanguage, JAVA_WORDS), anyWord(javaLanguage), indentUnit.of('  ')],
  c: () => [cpp(), words(cppLanguage, C_WORDS), anyWord(cppLanguage), indentUnit.of('  ')],
  cpp: () => [cpp(), words(cppLanguage, CPP_WORDS), anyWord(cppLanguage), indentUnit.of('  ')],
  rust: () => [rust(), words(rustLanguage, RUST_WORDS), anyWord(rustLanguage), indentUnit.of('    ')],
};

const parsers = {
  python: python().language.parser, java: javaLanguage.parser, c: cppLanguage.parser, cpp: cppLanguage.parser, rust: rustLanguage.parser,
};

// iPhone keyboards turn typed quotes and dashes into "smart" ones, which no compiler accepts.
const SMART = { '\u201c': '"', '\u201d': '"', '\u201e': '"', '\u2018': "'", '\u2019': "'", '\u201a': "'", '\u2013': '--', '\u2014': '--', '\u2026': '...', '\u00a0': ' ' };
const SMART_RE = /[\u201c\u201d\u201e\u2018\u2019\u201a\u2013\u2014\u2026\u00a0]/g;
export const plainPunctuation = s => s.replace(SMART_RE, c => SMART[c]);

const straighten = EditorState.transactionFilter.of(tr => {
  if (!tr.docChanged || !tr.isUserEvent('input.type')) return tr;
  let smart = false;
  tr.changes.iterChanges((a, b, c, d, text) => { if (SMART_RE.test(text.toString())) smart = true; SMART_RE.lastIndex = 0; });
  if (!smart) return tr;
  const changes = [];
  let end = 0, shift = 0;
  tr.changes.iterChanges((from, to, c, d, text) => {
    const insert = plainPunctuation(text.toString());
    changes.push({ from, to, insert });
    end = from + shift + insert.length;
    shift += insert.length - (to - from);
  });
  return { changes, selection: { anchor: end }, userEvent: 'input.type', scrollIntoView: true };
});

// The line an error message points at.
const setMark = StateEffect.define();
const markField = StateField.define({
  create: () => Decoration.none,
  update(deco, tr) {
    deco = deco.map(tr.changes);
    for (const e of tr.effects) if (e.is(setMark)) {
      deco = e.value == null ? Decoration.none
        : Decoration.set([Decoration.line({ class: 'cm-fault' }).range(tr.state.doc.line(e.value).from)]);
    }
    if (tr.docChanged && tr.isUserEvent('input')) deco = Decoration.none;
    return deco;
  },
  provide: f => EditorView.decorations.from(f),
});

export function createEditor({ parent, doc = '', lang = 'python', wrap = true, suggest = true, onChange, onRun, onSave }) {
  const langC = new Compartment(), wrapC = new Compartment(), suggestC = new Compartment();
  const suggestion = on => (on ? autocompletion({ maxRenderedOptions: 6, icons: false }) : []);
  const makeState = (text, l) => EditorState.create({
    doc: text,
    extensions: [
      Prec.highest(keymap.of([
        { key: 'Mod-Enter', run: () => { onRun?.(); return true; } },
        { key: 'Mod-s', run: () => { onSave?.(); return true; }, preventDefault: true },
      ])),
      lineNumbers(), highlightActiveLineGutter(), highlightActiveLine(), highlightSpecialChars(), history(),
      indentOnInput(), bracketMatching(), closeBrackets(), search({ top: true }), straighten, markField,
      suggestC.of(suggestion(cfg.suggest)), langC.of(languages[l]()), wrapC.of(cfg.wrap ? EditorView.lineWrapping : []),
      syntaxHighlighting(classHighlighter),
      keymap.of([...closeBracketsKeymap, ...defaultKeymap, ...historyKeymap, ...completionKeymap, ...searchKeymap, indentWithTab]),
      EditorView.contentAttributes.of({
        autocapitalize: 'off', autocorrect: 'off', autocomplete: 'off', spellcheck: 'false', 'data-gramm': 'false',
        enterkeyhint: 'enter', 'aria-label': 'Code editor',
      }),
      EditorView.updateListener.of(u => { if (u.docChanged) onChange?.(u.state.doc.toString()); }),
    ],
  });
  const cfg = { wrap, suggest };
  let current = lang;
  const view = new EditorView({ parent, state: makeState(doc, lang) });
  const commands = {
    undo, redo, indent: indentMore, outdent: indentLess, comment: toggleComment, find: openSearchPanel,
    left: cursorCharLeft, right: cursorCharRight, up: cursorLineUp, down: cursorLineDown,
  };
  return {
    view,
    get lang() { return current; },
    get: () => view.state.doc.toString(),
    // Loading another file starts a fresh undo history.
    set(text, l = current) { current = l; view.setState(makeState(text, l)); },
    replace(text) { view.dispatch({ changes: { from: 0, to: view.state.doc.length, insert: text }, userEvent: 'input.paste' }); },
    setLang(l) { current = l; view.dispatch({ effects: langC.reconfigure(languages[l]()) }); },
    setWrap(on) { cfg.wrap = on; view.dispatch({ effects: wrapC.reconfigure(on ? EditorView.lineWrapping : []) }); },
    setSuggest(on) { cfg.suggest = on; view.dispatch({ effects: suggestC.reconfigure(suggestion(on)) }); },
    // Types text as if it came from the keyboard: brackets and quotes open in pairs and close over each other.
    type(text) {
      const pair = text.length === 1 && insertBracket(view.state, text);
      view.dispatch(pair || view.state.replaceSelection(text), { scrollIntoView: true, userEvent: 'input' });
    },
    command(name) { commands[name](view); view.focus(); },
    mark(line) {
      const n = line == null ? null : Math.max(1, Math.min(line, view.state.doc.lines));
      const spec = { effects: setMark.of(n) };
      if (n != null) { spec.selection = { anchor: view.state.doc.line(n).from }; spec.scrollIntoView = true; }
      view.dispatch(spec);
    },
    focus: () => view.focus(),
    blur: () => view.contentDOM.blur(),
    reveal() { view.dispatch({ effects: EditorView.scrollIntoView(view.state.selection.main.head, { y: 'nearest', yMargin: 24 }) }); },
    destroy: () => view.destroy(),
  };
}

// For read-only snippets: one array per line, each item is [text, cssClasses].
export function highlightLines(code, lang) {
  const parser = parsers[lang];
  if (!parser) return code.split('\n').map(t => [[t, '']]);
  const lines = [[]];
  highlightCode(code, parser.parse(code), classHighlighter, (text, cls) => lines[lines.length - 1].push([text, cls]), () => lines.push([]));
  return lines;
}
