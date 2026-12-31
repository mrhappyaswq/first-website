// Small helpers for building the screens.
export function h(tag, props, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props ?? {})) {
    if (v == null || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'style' && typeof v === 'object') for (const [p, x] of Object.entries(v)) el.style.setProperty(p, x);
    else if (k in el && !['list', 'form', 'type'].includes(k) && typeof v !== 'string') el[k] = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  add(el, kids);
  return el;
}
export function add(el, kids) {
  for (const kid of kids.flat(Infinity)) if (kid != null && kid !== false) el.append(kid);
  return el;
}
export const clear = (el, ...kids) => { el.replaceChildren(); return add(el, kids); };

const ICONS = {
  today: '<path d="M10 6h10M10 12h10M10 18h7"/><path d="M3 8.6v6.8L7.4 12z" fill="currentColor"/>',
  learn: '<path d="M4 5.5c3-1 5.6-.7 8 1 2.4-1.7 5-2 8-1V18c-3-1-5.6-.7-8 1-2.4-1.7-5-2-8-1z"/><path d="M12 6.5V19"/>',
  practice: '<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="3.2" fill="currentColor"/>',
  code: '<rect x="3" y="4.5" width="18" height="15" rx="2.5"/><path d="M7 9.5l3 2.5-3 2.5M12.5 15H17"/>',
  gear: '<path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="17" r="2"/>',
  back: '<path d="M14.5 5l-7 7 7 7"/>', next: '<path d="M9.5 5l7 7-7 7"/>', down: '<path d="M6 9.5l6 6 6-6"/>',
  close: '<path d="M6 6l12 12M18 6L6 18"/>', more: '<g fill="currentColor" stroke="none"><circle cx="5" cy="12" r="1.8"/><circle cx="12" cy="12" r="1.8"/><circle cx="19" cy="12" r="1.8"/></g>',
  play: '<path d="M7 4.8v14.4L19 12z" fill="currentColor"/>', stop: '<rect x="6" y="6" width="12" height="12" rx="1.5" fill="currentColor"/>',
  check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>', cross: '<path d="M7 7l10 10M17 7L7 17"/>',
  plus: '<path d="M12 5v14M5 12h14"/>', trash: '<path d="M5 7h14M10 7V4.5h4V7M7 7l1 12.5h8L17 7"/>',
  open: '<path d="M13 5h6v6M19 5l-8 8M10 6H5v13h13v-5"/>', keyboard: '<rect x="3" y="4" width="18" height="11" rx="2"/><path d="M7 8h.01M11 8h.01M15 8h.01M8 11.5h8M9.5 18.5L12 21l2.5-2.5"/>',
  undo: '<path d="M8 5L4 9l4 4M4 9h9a6 6 0 010 12h-3"/>', redo: '<path d="M16 5l4 4-4 4M20 9h-9a6 6 0 000 12h3"/>', tab: '<path d="M4 12h12M12 8l4 4-4 4M20 7v10"/>',
  left: '<path d="M14.5 6l-6 6 6 6"/>', right: '<path d="M9.5 6l6 6-6 6"/>', share: '<path d="M12 14V4M8.5 7L12 3.5 15.5 7M6 11H5v9h14v-9h-1"/>',
  clock: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7v5l3.5 2"/>', flag: '<path d="M6 21V4h11l-2.5 4L17 12H6"/>', bulb: '<path d="M9 17.5h6M10 20.5h4M8 14a6 6 0 118 0c-.8.8-1 1.5-1 2H9c0-.5-.2-1.2-1-2z"/>',
};
export function icon(name, size = 24) {
  const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('width', size); s.setAttribute('height', size);
  s.setAttribute('aria-hidden', 'true'); s.setAttribute('class', 'icon');
  s.innerHTML = ICONS[name];
  return s;
}

// ---- Sheets slide up from the bottom, within thumb reach.
let openSheet = null;
export function sheet({ title, body, onClose, full = false }) {
  openSheet?.close();
  const before = document.activeElement;
  const close = () => {
    if (!wrap.isConnected) return;
    wrap.remove(); removeEventListener('keydown', esc); openSheet = null;
    before?.focus?.({ preventScroll: true }); onClose?.();
  };
  const esc = e => { if (e.key === 'Escape') close(); };
  const panel = h('div', { class: 'sheet' + (full ? ' sheet-full' : ''), role: 'dialog', 'aria-modal': 'true', 'aria-label': title, tabindex: '-1' },
    h('header', { class: 'sheet-head' }, h('h2', {}, title), h('button', { class: 'icon-btn', 'aria-label': 'Close', onclick: close }, icon('close'))),
    h('div', { class: 'sheet-body' }, body));
  const wrap = h('div', { class: 'sheet-wrap', onclick: e => { if (e.target === wrap) close(); } }, panel);
  document.body.append(wrap);
  addEventListener('keydown', esc);
  panel.focus({ preventScroll: true });
  return (openSheet = { close, panel });
}
export const closeSheet = () => openSheet?.close();

export function ask({ title, text, yes, danger = false, no = 'Cancel' }) {
  return new Promise(resolve => {
    let answer = false;
    const s = sheet({
      title, onClose: () => resolve(answer),
      body: [text && h('p', {}, text), h('div', { class: 'stack' },
        h('button', { class: 'btn ' + (danger ? 'btn-danger' : 'btn-go'), onclick: () => { answer = true; s.close(); } }, yes),
        h('button', { class: 'btn', onclick: () => s.close() }, no))],
    });
  });
}
export function askText({ title, label, value = '', yes = 'Save', check }) {
  return new Promise(resolve => {
    let answer = null;
    const problem = h('p', { class: 'problem', role: 'alert' });
    const field = h('input', { class: 'field mono', value, autocapitalize: 'off', autocorrect: 'off', autocomplete: 'off', spellcheck: 'false', 'aria-label': label });
    const submit = e => {
      e.preventDefault();
      const wrong = check?.(field.value.trim());
      if (wrong) { problem.textContent = wrong; return; }
      answer = field.value.trim(); s.close();
    };
    const s = sheet({ title, onClose: () => resolve(answer), body: h('form', { class: 'stack', onsubmit: submit }, h('label', {}, label, field), problem, h('button', { class: 'btn btn-go', type: 'submit' }, yes)) });
    field.value = value; field.focus();
    const dot = value.lastIndexOf('.');
    field.setSelectionRange(0, dot > 0 ? dot : value.length);
  });
}

let toastTimer = 0;
export function toast(text, action) {
  document.querySelector('.toast')?.remove();
  clearTimeout(toastTimer);
  const t = h('div', { class: 'toast', role: 'status' }, h('span', {}, text),
    action && h('button', { onclick: () => { t.remove(); action.run(); } }, action.label));
  document.body.append(t);
  toastTimer = setTimeout(() => t.remove(), action ? 8000 : 3200);
}

// ---- Saving a file out of the app. On iPhone this opens the share sheet, which has "Save to Files".
export async function giveFile(name, data, type = 'text/plain') {
  const blob = data instanceof Blob ? data : new Blob([data], { type });
  const file = new File([blob], name, { type: blob.type || type });
  if (matchMedia('(pointer: coarse)').matches && navigator.canShare?.({ files: [file] })) {
    try { await navigator.share({ files: [file] }); return; } catch (e) { if (e.name === 'AbortError') return; }
  }
  const url = URL.createObjectURL(blob);
  const a = h('a', { href: url, download: name });
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}
export function pickFiles({ accept = '', multiple = false } = {}) {
  return new Promise(resolve => {
    const input = h('input', { type: 'file', accept, multiple, style: { display: 'none' } });
    input.addEventListener('change', () => { resolve([...input.files]); input.remove(); });
    input.addEventListener('cancel', () => { resolve([]); input.remove(); });
    document.body.append(input); input.click();
  });
}
