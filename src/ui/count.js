// Hacer inventario: una lista APARTE del inventario de la tienda. Escribes el producto, cuántos hay y su
// costo y se agrega a la lista (lo del mismo nombre se suma). Al terminar se manda por WhatsApp.
// NO cambia las existencias de la tienda. El conteo se guarda solo en este teléfono.
import { h, clear, icon, appBar, bigButton, emptyState, openDialog, toast, confirmDialog } from './dom.js';
import { money, parseMoney, searchProducts } from '../core/shop.js';
import { normalizeCode } from '../core/barcode.js';
import { hhmm, emptyCount, addItem, editItem, setCount, removeFromCount, removeEntry, countLines, editLine, extraKey, migrateLegacy, countRows, countTotals, whatsappText, whatsappUrl, normalizePhone } from '../core/count.js';
import { openScanner, scanButton } from './scanner.js';
import { durableGet, durableSet } from './durable.js';

/**
 * Al tocar el campo se vacía (lo que escribas reemplaza el valor) y el valor de antes queda como guía; si lo dejas
 * vacío, vuelve. Así no hay que borrar ni se junta "1" con "1" (11). Antes se seleccionaba el texto, pero en Android
 * eso abre una barra flotante de "Traducir / Cortar / Copiar" que tapa los campos de abajo.
 */
function replaceOnFocus(input) {
  let prev = input.value;
  input.addEventListener('focus', () => {
    prev = input.value;
    input.placeholder = prev || input.placeholder;
    input.value = '';
  });
  input.addEventListener('blur', () => {
    if (input.value.trim() === '') input.value = prev;
  });
}

/** Total de todo lo contado, al final de la lista: unidades y cantidad × costo de cada renglón. */
function totalCard(t) {
  return h('div', { class: 'card total-card' }, h('div', null, h('div', { class: 'total-t' }, 'Total del inventario'), h('div', { class: 'small muted' }, `${t.products} ${t.products === 1 ? 'producto' : 'productos'} · ${t.units} ${t.units === 1 ? 'unidad' : 'unidades'}`)), h('b', { class: 'total-v' }, money(t.value)));
}

const KEY = 'gc_count_v1';
const DEFAULT_PRODUCT = 'Case'; // casi todo lo que se cuenta son cases: sale escrito y, si se deja vacío, se usa
/** Botones rápidos: un toque pone el producto sin escribirlo. El último que se tocó se queda puesto para seguir contando. */
const QUICK = [
  { name: 'Case', icon: 'phone' },
  { name: 'Vidrios', icon: 'shield' },
  { name: 'Audio', icon: 'headset' },
  { name: 'Gorras', icon: 'cap' },
  { name: 'Cargadores', icon: 'bolt' },
  { name: 'Cables', icon: 'usb' },
];
const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;

export function CountScreen(app) {
  const shop = app.shop;
  const isAdmin = app.auth.role === 'ADMIN';
  // El conteo se guarda en el teléfono en cada cambio: se conserva si se apaga, se reinicia o se cierra la app.
  const parse = (raw) => {
    try {
      const c = JSON.parse(raw ?? 'null');
      return c && typeof c.items === 'object' && Array.isArray(c.order) ? { extras: {}, ...c } : null;
    } catch {
      return null;
    }
  };
  let count = parse(app.storage.getItem(KEY)) ?? parse(app.storage.getItem(KEY + '_bak')) ?? emptyCount(); // la copia, por si el archivo principal se dañó
  const save = () => {
    count = { ...count, updatedAt: Date.now() };
    const json = JSON.stringify(count);
    app.storage.setItem(KEY + '_bak', app.storage.getItem(KEY) ?? json);
    app.storage.setItem(KEY, json);
    durableSet(KEY, { json, at: count.updatedAt }); // segunda copia, que no se pierde aunque se cierre la app de golpe
    uploadTotal();
  };
  /** Sube a la nube SOLO el último total (no las líneas), un momento después de cada cambio. Si el conteo queda vacío no se sube,
   *  para que el administrador conserve el último total aunque el trabajador borre. */
  let totalTimer = null;
  const cloudNote = h('p', { class: 'small muted', role: 'status' });
  const hm = () => new Date().toLocaleTimeString('es', { hour: '2-digit', minute: '2-digit' });
  const uploadTotal = () => {
    clearTimeout(totalTimer);
    totalTimer = setTimeout(() => {
      const t = countTotals(countRows(count));
      if (!(t.units > 0)) return;
      cloudNote.textContent = '☁ Subiendo el total a la nube…';
      shop.saveCountTotal({ who: app.auth.workerInfo?.name ?? (isAdmin ? 'Administrador' : 'Trabajador'), products: t.products, units: t.units, value: t.value }).then((bad) => {
        cloudNote.textContent = bad ? `☁ No se pudo subir el total a la nube (${bad === 'permission-denied' ? 'sin permiso: falta publicar las reglas de Firebase' : bad === 'no-connection' ? 'sin internet' : bad}).` : `☁ Total guardado en la nube a las ${hm()}`;
      });
    }, 700);
  };
  window.addEventListener('pagehide', save);
  document.addEventListener('visibilitychange', () => document.hidden && save());
  navigator.storage?.persist?.().catch(() => {}); // pide al navegador que no lo borre
  const resumed = Object.keys(count.items).length;
  // Si la segunda copia (IndexedDB) es más reciente que la de localStorage, se usa esa.
  durableGet(KEY).then((rec) => {
    const c = rec ? parse(rec.json) : null;
    if (c && (c.updatedAt ?? 0) > (count.updatedAt ?? 0)) {
      count = c;
      app.storage.setItem(KEY, rec.json);
      state.phase === 'count' ? renderList() : renderResult();
      toast('Se recuperó tu inventario guardado', 4000);
    }
  });
  const state = { phase: 'count' };

  const costOf = (p) => (isAdmin ? shop.costOf(p.id) : 0);
  /** Si el conteo viene de la versión anterior (con productos de la tienda), se convierte cuando carguen. */
  const migrate = () => {
    if (count.order.some((id) => !String(id).startsWith('n:')) && shop.ready) {
      count = migrateLegacy(count, shop.products, (id) => (shop.products[id] ? costOf(shop.products[id]) : 0));
      save();
    }
  };

  // --- Campos (sin las palabras "nombre"/"código": el iPhone las confunde con contactos o códigos de verificación)
  let typed = false; // las sugerencias de la tienda solo salen cuando el usuario escribe
  let current = app.storage.getItem('gc_count_quick') ?? DEFAULT_PRODUCT; // el botón rápido elegido (vuelve a él después de Agregar)
  if (!QUICK.some((o) => o.name === current)) current = DEFAULT_PRODUCT;
  const quickHost = h('div', { class: 'quick-picks', role: 'group', 'aria-label': 'Atajos rápidos' });
  const renderQuick = () =>
    clear(
      quickHost,
      QUICK.map((o) => {
        const on = name.value.trim().toLowerCase() === o.name.toLowerCase();
        return h(
          'button',
          { class: `quick${on ? ' on' : ''}`, type: 'button', 'aria-pressed': String(on), onclick: () => pickQuick(o.name) },
          icon(on ? 'check' : o.icon, 16),
          h('span', null, o.name),
        );
      }),
    );
  function pickQuick(n) {
    current = n;
    app.storage.setItem('gc_count_quick', n);
    name.value = n;
    typed = false;
    renderSuggest();
    renderQuick();
    qty.focus();
  }
  const name = h('input', { class: 'input', value: current, placeholder: 'Ej. Case, funda, cargador', autocapitalize: 'sentences', 'aria-label': 'Producto', oninput: () => ((typed = true), renderSuggest(), renderQuick()), onkeydown: (e) => e.key === 'Enter' && (e.preventDefault(), onEnter(name.value.trim())) });
  const qty = h('input', { class: 'input qty', inputmode: 'numeric', value: '0', 'aria-label': 'Cuántos hay', onkeydown: (e) => e.key === 'Enter' && (e.preventDefault(), cost.focus()) });
  replaceOnFocus(name);
  replaceOnFocus(qty);
  const cost = h('input', { class: 'input', inputmode: 'decimal', placeholder: '0.00', 'aria-label': 'Costo', onkeydown: (e) => e.key === 'Enter' && (e.preventDefault(), add()) });
  const waNumber = h('input', { class: 'input', type: 'tel', inputmode: 'tel', placeholder: 'WhatsApp (opcional)', value: app.storage.getItem('gc_wa_number') ?? '', 'aria-label': 'Número de WhatsApp' });
  const suggestHost = h('div', { class: 'stack' });
  const listHost = h('div', { class: 'stack' });
  const main = h('main', { class: 'content' });

  /** Un producto de la tienda rellena el producto y el costo (solo rellena: no se cambia nada en la tienda). */
  function fill(p) {
    name.value = p.name;
    typed = false;
    renderQuick();
    const c = costOf(p);
    cost.value = c ? String(c) : '';
    renderSuggest();
    qty.focus();
  }

  function onEnter(raw) {
    if (!raw) return;
    const byCode = shop.byBarcode(normalizeCode(raw) ?? raw);
    if (byCode) return fill(byCode);
    cost.focus();
  }

  function add() {
    const n = name.value.replace(/\s+/g, ' ').trim() || DEFAULT_PRODUCT; // vacío = Case
    let q = /^\d{1,5}$/.test(qty.value.trim()) ? Number(qty.value.trim()) : 0;
    const c = cost.value.trim() === '' ? 0 : parseMoney(cost.value);
    if (!n) return toast('Escribe el producto');
    if (q < 1 && c > 0) q = 1; // solo el costo (se te olvidó uno): cuenta como 1 pieza, sin escribir la cantidad
    if (q < 1) return toast('Escribe cuántos hay, o solo el costo');
    if (c === null) return toast('El costo no es válido. Escribe un número, por ejemplo 20 o 19.50');
    count = addItem(count, { name: n, cost: c, qty: q });
    save();
    const row = countRows(count).find((x) => x.id === extraKey(n));
    // Confirma lo que se agregó y el total exacto del renglón, para ver al instante si el costo o la cantidad no eran los esperados.
    toast(c > 0 ? `${row.name}: +${q} a ${money(c)} = ${money(q * c)}. Total de ${row.name}: ${row.counted} = ${money(row.subtotal)}` : `${row.name}: ${row.counted} en la lista`, 6000);
    name.value = current;
    typed = false;
    qty.value = '0';
    cost.value = '';
    renderSuggest();
    renderQuick();
    renderList();
    qty.focus(); // lo siguiente casi siempre es la cantidad (el producto vuelve al botón rápido elegido, Case al principio)
  }

  /** Cámara: cada lectura suma 1 al producto de la tienda con ese código. */
  function camera() {
    openScanner({
      title: 'Escanear para contar',
      continuous: true,
      hint: 'Cada lectura suma 1. Para contar varios, cambia la cantidad en la lista.',
      onCode: (raw) => {
        const p = shop.byBarcode(normalizeCode(raw) ?? raw);
        if (!p) return `No existe el código ${raw}`;
        count = addItem(count, { name: p.name, cost: costOf(p) || (count.extras[extraKey(p.name)]?.price ?? 0), qty: 1 });
        save();
        renderList();
        return `${p.name} · ${count.items[extraKey(p.name)]}`;
      },
    });
  }

  function editRow(r) {
    const nm = h('input', { class: 'input', value: r.name, 'aria-label': 'Producto', autocapitalize: 'sentences' });
    const orig = r.mixed ? '' : r.cost ? String(r.cost) : '';
    const cs = h('input', { class: 'input', inputmode: 'decimal', value: orig, placeholder: r.mixed ? 'Varios' : '0.00', 'aria-label': 'Costo de todas las piezas' });
    const q = h('input', { class: 'input qty', inputmode: 'numeric', value: String(r.counted), 'aria-label': 'Cantidad exacta' });
    replaceOnFocus(q);
    const nc = h('input', { class: 'input', inputmode: 'decimal', placeholder: 'Costo Q', 'aria-label': 'Costo nuevo' });
    const nq = h('input', { class: 'input qty', inputmode: 'numeric', placeholder: '1', 'aria-label': 'Cantidad del costo nuevo' });
    const error = h('p', { class: 'error-text' });
    const preview = h('p', { class: 'small bold' });
    /** Antes de agregar, se ve cómo quedaría: piezas y total del renglón. */
    const showPreview = () => {
      const c = parseMoney(nc.value);
      const k = nq.value.trim() === '' ? 1 : /^\d{1,5}$/.test(nq.value.trim()) ? Number(nq.value.trim()) : 0;
      preview.textContent = c && c > 0 && k > 0 ? `Quedaría: ${r.counted + k} ${r.counted + k === 1 ? 'pieza' : 'piezas'} = ${money(r.subtotal + k * c)} (se suman ${k} × ${money(c)} = ${money(k * c)})` : '';
    };
    nc.addEventListener('input', showPreview);
    nq.addEventListener('input', showPreview);
    let closeDialog = () => {};

    /** Otro costo para este producto, sin tocar lo ya contado: sin cantidad cuenta como 1 pieza. */
    const addNewCost = () => {
      const c = parseMoney(nc.value);
      if (c === null || c <= 0) return void (error.textContent = 'Escribe el costo nuevo, por ejemplo 35.');
      const k = nq.value.trim() === '' ? 1 : /^\d{1,5}$/.test(nq.value.trim()) ? Number(nq.value.trim()) : 0;
      if (k < 1) return void (error.textContent = 'La cantidad debe ser 1 o más (o déjala vacía).');
      count = addItem(count, { name: r.name, cost: c, qty: k });
      save();
      closeDialog();
      renderList();
      toast(`${r.name}: +${k} a ${money(c)}`);
    };

    /** Borra solo UNA cantidad que se agregó mal (se resta del total); el resto se queda. */
    const removeAdd = async (i, a) => {
      const ok = await confirmDialog({ title: 'Borrar esta cantidad', text: `${a.q > 0 ? '+' : ''}${a.q}${a.cost ? ` a ${money(a.cost)} = ${money(a.q * a.cost)}` : ''}. Se resta del total de ${r.name}.`, confirmText: 'Borrar' });
      if (!ok) return;
      count = removeEntry(count, r.id, i);
      save();
      closeDialog();
      renderList();
      toast('Cantidad borrada');
      const next = countRows(count).find((x) => x.id === r.id);
      if (next) editRow(next); // se vuelve a abrir con lo que quedó
    };
    const history = r.adds?.length
      ? h(
          'div',
          { class: 'adds' },
          h('div', { class: 'field-label' }, 'Lo que se fue agregando (con el bote borras una cantidad)'),
          r.adds.map((a, i) =>
            h('div', { class: 'add-row' }, h('span', { class: 'tm' }, a.old ? 'antes' : hhmm(a.at)), h('span', { class: 'grow' }, `${a.q > 0 ? '+' : ''}${a.q}${a.cost ? ` a ${money(a.cost)} = ${money(a.q * a.cost)}` : ''}`), h('button', { class: 'icon-btn', type: 'button', 'aria-label': `Borrar ${a.q > 0 ? '+' : ''}${a.q}${a.cost ? ` a ${money(a.cost)}` : ''}`, style: { color: 'var(--error)' }, onclick: () => removeAdd(i, a) }, icon('delete'))),
          ),
        )
      : null;
    closeDialog = openDialog({
      title: r.name,
      body: [
        history,
        h('div', { class: 'newcost' }, h('div', { class: 'field-label' }, 'Agregar otro costo (cuenta como 1 si no pones cantidad)'), h('div', { class: 'count-row' }, h('label', { class: 'field' }, nc), h('label', { class: 'field' }, nq), h('button', { class: 'btn count-add', type: 'button', 'aria-label': 'Agregar costo nuevo', onclick: addNewCost }, icon('add', 22), 'Agregar')), preview),
        h('label', { class: 'field' }, h('span', { class: 'field-label' }, 'Producto'), nm),
        h('div', { class: 'row' }, h('label', { class: 'field grow' }, h('span', { class: 'field-label' }, r.mixed ? 'Costo de todas (varios)' : 'Costo (Q)'), cs), h('label', { class: 'field grow' }, h('span', { class: 'field-label' }, 'Cuántos hay (0 = quitar)'), q)),
        h('button', { class: 'text-btn danger', type: 'button', 'aria-label': 'Quitar este producto', onclick: async () => (await confirmDialog({ title: 'Quitar este producto', text: `Se quita ${r.name} de la lista (${r.counted} piezas, ${money(r.subtotal)}).`, confirmText: 'Quitar' })) && ((count = removeFromCount(count, r.id)), save(), closeDialog(), renderList(), toast('Producto quitado')) }, 'Quitar este producto de la lista'),
        error,
      ],
      actions: [
        { label: 'Cancelar' },
        {
          label: 'Guardar',
          onClick: (close) => {
            if (!/^\d{1,5}$/.test(q.value.trim())) return void (error.textContent = 'Escribe un número entero.');
            const nn = nm.value.replace(/\s+/g, ' ').trim();
            const changedCost = cs.value.trim() !== orig; // solo si lo cambiaste se le pone ese costo a todas las piezas
            const cc = !changedCost ? undefined : cs.value.trim() === '' ? 0 : parseMoney(cs.value);
            if (Number(q.value.trim()) === 0) count = removeFromCount(count, r.id);
            else {
              if (!nn) return void (error.textContent = 'Escribe el producto.');
              if (cc === null) return void (error.textContent = 'El costo no es válido.');
              count = setCount(editItem(count, r.id, { name: nn, cost: cc }), extraKey(nn), Number(q.value.trim()));
            }
            save();
            close();
            renderList();
          },
        },
      ],
    });
  }

  /** Corregir o borrar UNA línea (cantidad × costo) de la lista. */
  function editLineDialog(ln) {
    const nm = h('input', { class: 'input', value: ln.name, 'aria-label': 'Producto', autocapitalize: 'sentences' });
    const q = h('input', { class: 'input qty', inputmode: 'numeric', value: String(ln.q), 'aria-label': 'Cantidad de esta línea' });
    const cs = h('input', { class: 'input', inputmode: 'decimal', value: ln.cost ? String(ln.cost) : '', placeholder: '0.00', 'aria-label': 'Costo de esta línea' });
    replaceOnFocus(q);
    const error = h('p', { class: 'error-text' });
    const nc = h('input', { class: 'input', inputmode: 'decimal', placeholder: 'Costo Q', 'aria-label': 'Costo de otra pieza' });
    const nq = h('input', { class: 'input qty', inputmode: 'numeric', placeholder: '1', 'aria-label': 'Cantidad de otra pieza' });
    let closeDialog = () => {};
    /** Se me olvidó una pieza: otra línea del mismo producto (sin cantidad cuenta como 1). */
    const addMore = () => {
      const c = parseMoney(nc.value);
      if (c === null || c <= 0) return void (error.textContent = 'Escribe el costo de la pieza, por ejemplo 25.');
      const k = nq.value.trim() === '' ? 1 : /^\d{1,5}$/.test(nq.value.trim()) ? Number(nq.value.trim()) : 0;
      if (k < 1) return void (error.textContent = 'La cantidad debe ser 1 o más (o déjala vacía).');
      count = addItem(count, { name: ln.name, cost: c, qty: k });
      save();
      closeDialog();
      renderList();
      toast(`${ln.name}: +${k} a ${money(c)} = ${money(k * c)}`);
    };
    closeDialog = openDialog({
      title: `${ln.q} × ${money(ln.cost)} · ${ln.name}`,
      body: [
        h('div', { class: 'newcost' }, h('div', { class: 'field-label' }, `Agregar otra pieza de ${ln.name} (cantidad vacía = 1)`), h('div', { class: 'count-row' }, h('label', { class: 'field' }, nc), h('label', { class: 'field' }, nq), h('button', { class: 'btn count-add', type: 'button', 'aria-label': 'Agregar otra pieza', onclick: addMore }, icon('add', 22), 'Agregar'))),
        h('div', { class: 'row' }, h('label', { class: 'field grow' }, h('span', { class: 'field-label' }, 'Cantidad'), q), h('label', { class: 'field grow' }, h('span', { class: 'field-label' }, 'Costo (Q)'), cs)),
        h('label', { class: 'field' }, h('span', { class: 'field-label' }, 'Producto'), nm),
        h('button', { class: 'text-btn', type: 'button', onclick: () => { const r = countRows(count).find((x) => x.id === ln.id); if (r) { closeDialog(); editRow(r); } } }, 'Ver y editar todo este producto'),
        h('button', { class: 'text-btn danger', type: 'button', 'aria-label': 'Borrar esta línea', onclick: async () => { if (await confirmDialog({ title: 'Borrar esta línea', text: `${ln.q} × ${money(ln.cost)} = ${money(ln.sub)} de ${ln.name}. Se resta del total.`, confirmText: 'Borrar' })) { count = removeEntry(count, ln.id, ln.index); save(); closeDialog(); renderList(); toast('Línea borrada'); } } }, 'Borrar esta línea'),
        error,
      ],
      actions: [
        { label: 'Cancelar' },
        {
          label: 'Guardar',
          onClick: (close) => {
            if (!/^\d{1,5}$/.test(q.value.trim()) || Number(q.value.trim()) < 1) return void (error.textContent = 'Escribe la cantidad (1 o más).');
            const nn = nm.value.replace(/\s+/g, ' ').trim();
            if (!nn) return void (error.textContent = 'Escribe el producto.');
            const cc = cs.value.trim() === '' ? 0 : parseMoney(cs.value);
            if (cc === null) return void (error.textContent = 'El costo no es válido.');
            count = editLine(count, ln.id, ln.index, { name: nn, q: Number(q.value.trim()), cost: cc });
            save();
            close();
            renderList();
          },
        },
      ],
    });
  }

  /** Sugerencias de la tienda mientras escribes (por nombre, precio o código): solo para rellenar. */
  function renderSuggest() {
    const q = typed ? name.value.trim() : '';
    const found = q ? searchProducts(shop.productList(), q).filter((p) => p.name.trim().toLowerCase() !== q.toLowerCase()).slice(0, 5) : [];
    clear(suggestHost, found.length ? h('div', { class: 'card results' }, found.map((p) => h('button', { class: 'list-item', type: 'button', onclick: () => fill(p) }, h('div', { class: 'grow' }, h('div', { class: 'li-title' }, p.name), h('div', { class: 'li-sub' }, `${p.category || 'Sin categoría'} · precio ${money(p.price)}`)), icon('chevron')))) : null);
  }

  function renderList() {
    migrate();
    const rows = countRows(count);
    const t = countTotals(rows);
    const sub = main.parentElement?.querySelector('.appbar-title .as');
    if (sub) sub.textContent = `${plural(t.units, 'unidad', 'unidades')} · ${plural(t.products, 'producto', 'productos')}${t.value ? ` · ${money(t.value)}` : ''}`;
    const cloudTotals = isAdmin
      ? Object.entries(shop.totals ?? {}).sort((a, b) => (b[1].at ?? 0) - (a[1].at ?? 0))
      : [];
    clear(
      listHost,
      rows.length ? cloudNote : null,
      cloudTotals.length ? cloudTotalsCard(cloudTotals) : null,
      rows.length
        ? [
            h('div', { class: 'section-title' }, `Tu lista (${plural(t.products, 'producto', 'productos')} · ${plural(t.units, 'unidad', 'unidades')}${t.value ? ` · ${money(t.value)}` : ''})`),
            h('div', { class: 'card count-list' }, countLines(count).map((ln) => h('button', { class: 'list-item', type: 'button', onclick: () => editLineDialog(ln) }, h('div', { class: 'grow' }, h('div', { class: 'li-title' }, ln.name), h('div', { class: 'li-sub' }, `${ln.q} × ${money(ln.cost)} = ${money(ln.sub)}`, ln.old ? null : h('span', { class: 'tm', title: 'Hora en que se agregó' }, ` · ${hhmm(ln.at)}`))), h('b', { class: 'price-big' }, String(ln.q)), icon('edit')))),
            totalCard(t),
            bigButton('Terminar y ver el resultado', () => ((state.phase = 'result'), render()), { icon: 'check' }),
            bigButton('Empezar de cero', async () => (await confirmDialog({ title: 'Empezar de cero', text: 'Se borra todo lo contado hasta ahora. ¿Seguro?', confirmText: 'Borrar' })) && ((count = emptyCount()), save(), renderList()), { outline: true, danger: true, small: true }),
          ]
        : emptyState('Tu lista está vacía', 'Escribe el producto, cuántos hay y su costo, y toca Agregar.'),
    );
  }

  /** Solo administrador: el último total que subió cada teléfono a la nube. */
  function cloudTotalsCard(entries) {
    return h(
      'div',
      { class: 'card' },
      h('div', { class: 'section-title' }, 'Últimos totales subidos a la nube'),
      entries.map(([id, d]) =>
        h('div', { class: 'list-item compact' }, h('div', { class: 'grow' }, h('b', null, d.who || 'Trabajador'), h('div', { class: 'small muted' }, `${plural(d.units, 'unidad', 'unidades')} · ${plural(d.products, 'producto', 'productos')} · ${new Date(d.at).toLocaleString('es', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}`)), h('b', null, money(d.value)), h('button', { class: 'icon-btn', type: 'button', 'aria-label': `Quitar el total de ${d.who}`, style: { color: 'var(--error)' }, onclick: async () => (await confirmDialog({ title: 'Quitar este total', text: `Se quita de la nube el total de ${d.who}.`, confirmText: 'Quitar' })) && shop.removeCountTotal(id) }, icon('delete'))),
      ),
    );
  }

  function renderResult() {
    migrate();
    const rows = countRows(count);
    const t = countTotals(rows);
    const text = whatsappText({ rows });
    const send = () => {
      const n = normalizePhone(waNumber.value);
      if (waNumber.value.trim() && !n) return toast('El número de WhatsApp no parece válido. Escríbelo con código de país, ej. 502 5555 1234', 6000);
      app.storage.setItem('gc_wa_number', n);
      window.open(whatsappUrl(text, n), '_blank', 'noopener');
    };
    const copy = async () => {
      try {
        await navigator.clipboard.writeText(text);
        toast('Resultado copiado');
      } catch {
        toast('No se pudo copiar', 4000);
      }
    };
    clear(
      main,
      h('div', { class: 'card step' }, h('div', { class: 'step-title' }, 'Resultado del inventario'), h('div', { class: 'ov-total' }, h('span', null, 'Productos'), h('b', null, String(t.products))), h('div', { class: 'ov-total' }, h('span', null, 'Unidades'), h('b', null, String(t.units))), t.value ? h('div', { class: 'ov-total' }, h('span', null, 'Total (cantidad × costo)'), h('b', null, money(t.value))) : null),
      h('div', { class: 'card' }, [...rows].sort((a, b) => a.name.localeCompare(b.name, 'es')).map((r) => h('div', { class: 'list-item compact' }, h('div', { class: 'grow' }, r.name, r.mixed ? h('span', { class: 'small muted' }, `  ${r.costGroups.map((g) => `${money(g.cost)}×${g.qty}`).join(' + ')}`) : r.cost ? h('span', { class: 'small muted' }, `  ${money(r.cost)} c/u`) : null, r.lastAt ? h('span', { class: 'tm' }, `  ${hhmm(r.lastAt)}`) : null), r.cost || r.mixed ? h('span', { class: 'small muted' }, money(r.subtotal)) : null, h('b', null, String(r.counted))))),
      totalCard(t),
      h('div', { class: 'card step' }, h('label', { class: 'field' }, h('span', { class: 'field-label' }, 'Enviar a este WhatsApp'), waNumber), bigButton('Enviar por WhatsApp', send, { icon: 'phone' }), bigButton('Copiar el resultado', copy, { outline: true, small: true })),
      bigButton('Seguir contando', () => ((state.phase = 'count'), render()), { outline: true }),
      bigButton('Empezar un inventario nuevo', async () => (await confirmDialog({ title: 'Inventario nuevo', text: 'Se borra el conteo actual. Manda el resultado antes si lo necesitas. ¿Seguro?', confirmText: 'Empezar de cero' })) && ((count = emptyCount()), save(), (state.phase = 'count'), render()), { outline: true, danger: true, small: true }),
    );
  }

  function render() {
    if (state.phase === 'result') return renderResult();
    clear(
      main,
      // Todo en poco espacio: buscador + escáner arriba; cantidad, costo y Agregar en una sola fila.
      h(
        'div',
        { class: 'card count-form' },
        quickHost,
        h('div', { class: 'search-row' }, name, scanButton(camera)),
        suggestHost,
        h(
          'div',
          { class: 'count-row' },
          h('label', { class: 'field' }, h('span', { class: 'field-label' }, 'Cuántos hay'), qty),
          h('label', { class: 'field' }, h('span', { class: 'field-label' }, 'Costo (Q)'), cost),
          h('button', { class: 'btn count-add', type: 'button', 'aria-label': 'Agregar a la lista', onclick: add }, icon('add', 22), 'Agregar'),
        ),
      ),
      listHost,
      h('p', { class: 'muted small center' }, 'Si se te olvidó un producto, escribe solo su costo y toca Agregar: cuenta como 1. Esta lista es solo para hacer el inventario: no cambia las existencias de la tienda. ✓ Se guarda sola en este teléfono: si se apaga o se reinicia, tu inventario sigue aquí.'),
    );
    renderSuggest();
    renderQuick();
    renderList();
  }

  if (resumed) setTimeout(() => toast(`Sigues con tu inventario: ${plural(resumed, 'producto', 'productos')}`, 5000), 300);
  const bar = appBar({ title: 'Hacer inventario', subtitle: 'Cuenta lo que hay', onBack: () => app.router.back('/') });
  const el = h('div', { class: 'screen' }, bar, main);
  render();
  return { el, update: () => (state.phase === 'count' ? renderList() : renderResult()) };
}
