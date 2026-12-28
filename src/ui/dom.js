// Utilidades para construir la interfaz sin librerías.

/** h('div', {class: 'x', onclick: fn}, 'texto', otroNodo, [lista]) */
export function h(tag, props, ...children) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props ?? {})) {
    if (v == null || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2).toLowerCase(), v);
    else if (k === 'value' || k === 'checked' || k === 'disabled' || k === 'selected') el[k] = v;
    else if (k === 'style' && typeof v === 'object') Object.assign(el.style, v);
    else el.setAttribute(k, v === true ? '' : String(v));
  }
  // Sin sugerencias de autorrelleno (contactos, códigos del correo, contraseñas) en campos de texto.
  if (tag === 'input' || tag === 'textarea') {
    const type = (el.getAttribute('type') ?? 'text').toLowerCase();
    if (!['password', 'checkbox', 'radio', 'file', 'hidden', 'range'].includes(type)) {
      if (!el.hasAttribute('autocomplete')) el.setAttribute('autocomplete', 'off');
      el.setAttribute('data-lpignore', 'true');
      el.setAttribute('data-1p-ignore', '');
      el.setAttribute('data-form-type', 'other');
    }
  }
  append(el, children);
  return el;
}

function append(el, children) {
  for (const c of children.flat(Infinity)) {
    if (c == null || c === false) continue;
    el.append(c instanceof Node ? c : document.createTextNode(String(c)));
  }
}

export const clear = (el, ...children) => {
  el.replaceChildren();
  append(el, children);
  return el;
};

const PATHS = {
  bolt: 'M7 2v11h3v9l7-12h-4l4-8z',
  usb: 'M15 7v4h1v2h-3V5h2l-3-4-3 4h2v8H8v-2.07c.7-.37 1.2-1.08 1.2-1.93 0-1.21-.99-2.2-2.2-2.2-1.21 0-2.2.99-2.2 2.2 0 .85.5 1.56 1.2 1.93V13c0 1.11.89 2 2 2h3v3.05c-.71.37-1.2 1.1-1.2 1.95 0 1.22.99 2.2 2.2 2.2 1.21 0 2.2-.98 2.2-2.2 0-.85-.49-1.58-1.2-1.95V15h3c1.11 0 2-.89 2-2v-2h1V7h-4z',
  headset: 'M12 1a9 9 0 0 0-9 9v7c0 1.66 1.34 3 3 3h3v-8H5v-2c0-3.87 3.13-7 7-7s7 3.13 7 7v2h-4v8h3c1.66 0 3-1.34 3-3v-7a9 9 0 0 0-9-9z',
  cap: 'M12 6C7.03 6 3 9.58 3 14v1h11.5l7.5 1.5V15c0-.55-.45-1-1-1h-.04C20.47 9.52 16.67 6 12 6zm-9 10.5V18h19v-1.5z',
  shield: 'M12 1L3 5v6c0 5.55 3.84 10.74 9 12 5.16-1.26 9-6.45 9-12V5l-9-4zm-2 16l-4-4 1.41-1.41L10 14.17l6.59-6.59L18 9l-8 8z',
  layers: 'M11.99 18.54l-7.37-5.73L3 14.07l9 7 9-7-1.63-1.27-7.38 5.74zM12 16l7.36-5.73L21 9l-9-7-9 7 1.63 1.27L12 16z',
  grid: 'M4 8h4V4H4v4zm6 12h4v-4h-4v4zm-6 0h4v-4H4v4zm0-6h4v-4H4v4zm6 0h4v-4h-4v4zm6-10v4h4V4h-4zm-6 4h4V4h-4v4zm6 6h4v-4h-4v4zm0 6h4v-4h-4v4z',
  back: 'M20 11H7.83l5.59-5.59L12 4l-8 8 8 8 1.41-1.41L7.83 13H20v-2z',
  settings:
    'M19.14 12.94c.04-.3.06-.61.06-.94 0-.32-.02-.64-.07-.94l2.03-1.58c.18-.14.23-.41.12-.61l-1.92-3.32c-.12-.22-.37-.29-.59-.22l-2.39.96c-.5-.38-1.03-.7-1.62-.94l-.36-2.54c-.04-.24-.24-.41-.48-.41h-3.84c-.24 0-.43.17-.47.41l-.36 2.54c-.59.24-1.13.57-1.62.94l-2.39-.96c-.22-.08-.47 0-.59.22L2.74 8.87c-.12.21-.08.47.12.61l2.03 1.58c-.05.3-.09.63-.09.94s.02.64.07.94l-2.03 1.58c-.18.14-.23.41-.12.61l1.92 3.32c.12.22.37.29.59.22l2.39-.96c.5.38 1.03.7 1.62.94l.36 2.54c.05.24.24.41.48.41h3.84c.24 0 .44-.17.47-.41l.36-2.54c.59-.24 1.13-.56 1.62-.94l2.39.96c.22.08.47 0 .59-.22l1.92-3.32c.12-.22.07-.47-.12-.61l-2.01-1.58zM12 15.6c-1.98 0-3.6-1.62-3.6-3.6s1.62-3.6 3.6-3.6 3.6 1.62 3.6 3.6-1.62 3.6-3.6 3.6z',
  search:
    'M15.5 14h-.79l-.28-.27A6.471 6.471 0 0 0 16 9.5 6.5 6.5 0 1 0 9.5 16c1.61 0 3.09-.59 4.23-1.57l.27.28v.79l5 4.99L20.49 19l-4.99-5zm-6 0C7.01 14 5 11.99 5 9.5S7.01 5 9.5 5 14 7.01 14 9.5 11.99 14 9.5 14z',
  close: 'M19 6.41L17.59 5 12 10.59 6.41 5 5 6.41 10.59 12 5 17.59 6.41 19 12 13.41 17.59 19 19 17.59 13.41 12z',
  add: 'M19 13h-6v6h-2v-6H5v-2h6V5h2v6h6v2z',
  delete: 'M6 19c0 1.1.9 2 2 2h8c1.1 0 2-.9 2-2V7H6v12zM19 4h-3.5l-1-1h-5l-1 1H5v2h14V4z',
  edit: 'M3 17.25V21h3.75L17.81 9.94l-3.75-3.75L3 17.25zM20.71 7.04c.39-.39.39-1.02 0-1.41l-2.34-2.34c-.39-.39-1.02-.39-1.41 0l-1.83 1.83 3.75 3.75 1.83-1.83z',
  chevron: 'M10 6L8.59 7.41 13.17 12l-4.58 4.59L10 18l6-6z',
  phone: 'M17 1.01L7 1c-1.1 0-2 .9-2 2v18c0 1.1.9 2 2 2h10c1.1 0 2-.9 2-2V3c0-1.1-.9-1.99-2-1.99zM17 19H7V5h10v14z',
  cart: 'M7 18c-1.1 0-1.99.9-1.99 2S5.9 22 7 22s2-.9 2-2-.9-2-2-2zM1 2v2h2l3.6 7.59-1.35 2.45c-.16.28-.25.61-.25.96 0 1.1.9 2 2 2h12v-2H7.42c-.14 0-.25-.11-.25-.25l.03-.12.9-1.63h7.45c.75 0 1.41-.41 1.75-1.03l3.58-6.49c.08-.14.12-.31.12-.48 0-.55-.45-1-1-1H5.21l-.94-2H1zm16 16c-1.1 0-1.99.9-1.99 2s.89 2 1.99 2 2-.9 2-2-.9-2-2-2z',
  box: 'M20 2H4c-1 0-2 .9-2 2v3.01c0 .72.43 1.34 1 1.69V20c0 1.1 1.1 2 2 2h14c.9 0 2-.9 2-2V8.7c.57-.35 1-.97 1-1.69V4c0-1.1-1-2-2-2zm-5 12H9v-2h6v2zm5-7H4V4l16-.02V7z',
  barcode: 'M2 4h2v16H2zm4 0h1v16H6zm3 0h3v16H9zm5 0h1v16h-1zm3 0h2v16h-2zm4 0h1v16h-1z',
  money: 'M11.8 10.9c-2.27-.59-3-1.2-3-2.15 0-1.09 1.01-1.85 2.7-1.85 1.78 0 2.44.85 2.5 2.1h2.21c-.07-1.72-1.12-3.3-3.21-3.81V3h-3v2.16c-1.94.42-3.5 1.68-3.5 3.61 0 2.31 1.91 3.46 4.7 4.13 2.5.6 3 1.48 3 2.41 0 .69-.49 1.79-2.7 1.79-2.06 0-2.87-.92-2.98-2.1h-2.2c.12 2.19 1.76 3.42 3.68 3.83V21h3v-2.15c1.95-.37 3.5-1.5 3.5-3.55 0-2.84-2.43-3.81-4.7-4.4z',
  star: 'M12 17.27L18.18 21l-1.64-7.03L22 9.24l-7.19-.61L12 2 9.19 8.63 2 9.24l5.46 4.73L5.82 21z',
  list: 'M3 13h2v-2H3v2zm0 4h2v-2H3v2zm0-8h2V7H3v2zm4 4h14v-2H7v2zm0 4h14v-2H7v2zM7 7v2h14V7H7z',
  lock: 'M18 8h-1V6c0-2.76-2.24-5-5-5S7 3.24 7 6v2H6c-1.1 0-2 .9-2 2v10c0 1.1.9 2 2 2h12c1.1 0 2-.9 2-2V10c0-1.1-.9-2-2-2zm-6 9c-1.1 0-2-.9-2-2s.9-2 2-2 2 .9 2 2-.9 2-2 2zm3.1-9H8.9V6c0-1.71 1.39-3.1 3.1-3.1 1.71 0 3.1 1.39 3.1 3.1v2z',
  info: 'M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm1 15h-2v-6h2v6zm0-8h-2V7h2v2z',
  warning: 'M1 21h22L12 2 1 21zm12-3h-2v-2h2v2zm0-4h-2v-4h2v4z',
  check: 'M9 16.17L4.83 12l-1.42 1.41L9 19 21 7l-1.41-1.41z',
  paste: 'M19 2h-4.18C14.4.84 13.3 0 12 0c-1.3 0-2.4.84-2.82 2H5c-1.1 0-2 .9-2 2v16c0 1.1.9 2 2 2h14c1.1 0 2-.9 2-2V4c0-1.1-.9-2-2-2zm-7 0c.55 0 1 .45 1 1s-.45 1-1 1-1-.45-1-1 .45-1 1-1zm7 18H5V4h2v3h10V4h2v16z',
  palette:
    'M12 3c-4.97 0-9 4.03-9 9s4.03 9 9 9c.83 0 1.5-.67 1.5-1.5 0-.39-.15-.74-.39-1.01-.23-.26-.38-.61-.38-.99 0-.83.67-1.5 1.5-1.5H16c2.76 0 5-2.24 5-5 0-4.42-4.03-8-9-8zm-5.5 9c-.83 0-1.5-.67-1.5-1.5S5.67 9 6.5 9 8 9.67 8 10.5 7.33 12 6.5 12zm3-4C8.67 8 8 7.33 8 6.5S8.67 5 9.5 5s1.5.67 1.5 1.5S10.33 8 9.5 8zm5 0c-.83 0-1.5-.67-1.5-1.5S13.67 5 14.5 5s1.5.67 1.5 1.5S15.33 8 14.5 8zm3 4c-.83 0-1.5-.67-1.5-1.5S16.67 9 17.5 9s1.5.67 1.5 1.5-.67 1.5-1.5 1.5z',
};

export function icon(name, size = 24) {
  const span = document.createElement('span');
  span.className = 'icon';
  span.innerHTML = `<svg viewBox="0 0 24 24" width="${size}" height="${size}" aria-hidden="true" fill="currentColor"><path d="${PATHS[name]}"/></svg>`;
  return span;
}

// ---------------------------------------------------------------- Marca y logo

const BRAND_COLORS = {
  Apple: '#4b5563', Samsung: '#1d4ed8', Xiaomi: '#ea580c', Motorola: '#0284c7', Huawei: '#dc2626',
  Honor: '#0e7490', Google: '#16a34a', OnePlus: '#be123c', Oppo: '#15803d', Realme: '#a16207',
  Vivo: '#2563eb', Nokia: '#0369a1', Sony: '#374151', LG: '#b91c1c', ZTE: '#0e7490',
  Infinix: '#047857', Tecno: '#4f46e5', Alcatel: '#7c3aed', TCL: '#c2410c', Nothing: '#525252',
};

/** Color propio de cada marca (para las que no están en la lista, uno fijo según su nombre). */
export function brandColor(brand) {
  if (BRAND_COLORS[brand]) return BRAND_COLORS[brand];
  let hash = 0;
  for (const ch of String(brand ?? '')) hash = (hash * 31 + ch.charCodeAt(0)) % 360;
  return `hsl(${hash} 45% 38%)`;
}

/** Círculo con la inicial de la marca. */
export function avatar(brand, size = '') {
  const text = brand && brand !== 'Otras' ? brand.charAt(0).toUpperCase() : '?';
  return h('span', { class: `avatar${size ? ` ${size}` : ''}`, style: { background: brandColor(brand) }, 'aria-hidden': 'true' }, text);
}

/** Logo: dos teléfonos con una marca de verificación. Usa los colores del tema. */
export function logo(size = 40) {
  const span = document.createElement('span');
  span.className = 'icon';
  span.innerHTML =
    `<svg viewBox="0 0 64 64" width="${size}" height="${size}" aria-hidden="true">` +
    '<rect x="2" y="2" width="60" height="60" rx="18" fill="rgba(255,255,255,0.14)"/>' +
    '<rect x="25" y="13" width="23" height="38" rx="5" fill="#fff" fill-opacity="0.5"/>' +
    '<rect x="17" y="17" width="23" height="38" rx="5" fill="#fff"/>' +
    '<circle cx="22" cy="22" r="2" fill="#0a2343"/>' +
    '<path d="M22 38l5 5 9-11" fill="none" stroke="#2f80ed" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/>' +
    '</svg>';
  return span;
}

// ---------------------------------------------------------------- Componentes

export function appBar({ title, subtitle, onBack, actions = [], flat = false, withLogo = false }) {
  return h(
    'header',
    { class: `appbar${flat ? ' flat' : ''}` },
    withLogo ? h('div', { class: 'appbar-logo' }, logo(38)) : null,
    onBack ? h('button', { class: 'icon-btn', 'aria-label': 'Volver', onclick: onBack }, icon('back')) : null,
    h('div', { class: 'appbar-title' }, h('div', { class: 'at' }, title), subtitle ? h('div', { class: 'as' }, subtitle) : null),
    ...actions,
  );
}

export function bigButton(text, onclick, { icon: ic, outline, danger, disabled, small } = {}) {
  return h(
    'button',
    { class: `btn${outline ? ' outline' : ''}${danger ? ' danger' : ''}${small ? ' small' : ''}`, onclick, disabled: !!disabled, type: 'button' },
    ic ? icon(ic, 22) : null,
    text,
  );
}

export function emptyState(text, detail) {
  return h('div', { class: 'empty' }, icon('info', 44), h('div', { class: 'empty-t' }, text), detail ? h('div', { class: 'empty-d' }, detail) : null);
}

export function noteBox(note) {
  return h('div', { class: 'note' }, icon('info', 20), h('span', null, `Nota: ${note}`));
}

/** Fila de botones grandes para elegir una opción. Devuelve {el, refresh}. */
export function choiceRow({ options, get, onSelect, sublabel }) {
  const el = h('div', { class: 'choice' });
  const refresh = () => {
    clear(
      el,
      options.map((o) =>
        h(
          'button',
          { type: 'button', class: `btn choice-btn${o.value === get() ? '' : ' outline'}`, onclick: () => onSelect(o.value) },
          h('span', { class: 'cl' }, o.label),
          sublabel ? h('span', { class: 'cs' }, sublabel(o.value) ?? '') : null,
        ),
      ),
    );
  };
  refresh();
  return { el, refresh };
}

/** Campo de contraseña con botón para mostrarla u ocultarla. */
export function passwordField({ label, value = '', onInput, onEnter, autocomplete = 'off', autofocus } = {}) {
  const input = h('input', {
    class: 'input',
    type: 'password',
    value,
    autocomplete,
    autocapitalize: 'none',
    spellcheck: 'false',
    placeholder: ' ',
    oninput: (e) => onInput?.(e.target.value),
    onkeydown: (e) => {
      if (e.key === 'Enter') onEnter?.();
    },
  });
  const toggle = h('button', { type: 'button', class: 'link-btn', onclick: () => {
    const show = input.type === 'password';
    input.type = show ? 'text' : 'password';
    toggle.textContent = show ? 'Ocultar' : 'Mostrar';
  } }, 'Mostrar');
  const el = h('label', { class: 'field' }, h('span', { class: 'field-label' }, label), h('span', { class: 'field-row' }, input, toggle));
  if (autofocus) queueMicrotask(() => input.focus());
  return { el, input };
}

// ---------------------------------------------------------------- Avisos y cuadros de diálogo

export function toast(message, ms = 3500) {
  const box = document.getElementById('toasts');
  const t = h('div', { class: 'toast', role: 'status' }, message);
  box.append(t);
  setTimeout(() => t.classList.add('out'), ms);
  setTimeout(() => t.remove(), ms + 400);
}

/** Cuadro de diálogo. Devuelve una función para cerrarlo. */
export function openDialog({ title, body, actions = [], onClose }) {
  const overlay = document.getElementById('overlay');
  const close = () => {
    backdrop.remove();
    onClose?.();
  };
  const backdrop = h(
    'div',
    { class: 'backdrop', onclick: (e) => e.target === backdrop && close() },
    h(
      'div',
      { class: 'dialog', role: 'dialog', 'aria-modal': 'true' },
      title ? h('h2', { class: 'dialog-title' }, title) : null,
      h('div', { class: 'dialog-body' }, body),
      actions.length
        ? h(
            'div',
            { class: 'dialog-actions' },
            actions.map((a) =>
              h('button', { type: 'button', class: `text-btn${a.danger ? ' danger' : ''}`, onclick: () => (a.onClick ? a.onClick(close) : close()) }, a.label),
            ),
          )
        : null,
    ),
  );
  overlay.append(backdrop);
  return close;
}

export function confirmDialog({ title, text, confirmText = 'Eliminar' }) {
  return new Promise((resolve) => {
    openDialog({
      title,
      body: h('p', null, text),
      onClose: () => resolve(false),
      actions: [
        { label: 'Cancelar' },
        {
          label: confirmText,
          danger: true,
          onClick: (close) => {
            resolve(true);
            close();
          },
        },
      ],
    });
  });
}
