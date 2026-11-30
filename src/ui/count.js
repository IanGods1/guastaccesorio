// Hacer inventario: buscar o escanear cada producto, escribir cuántos hay (se suma solo), y al terminar
// ver el resultado y mandarlo por WhatsApp. El conteo se guarda en este teléfono mientras no se termine.
import { h, clear, icon, appBar, bigButton, emptyState, openDialog, toast, confirmDialog } from './dom.js';
import { money, parseMoney, stockMap, searchProducts, NO_CATEGORY } from '../core/shop.js';
import { nextBarcode } from '../core/barcode.js';
import { normalize } from '../core/text.js';
import { normalizeCode } from '../core/barcode.js';
import { emptyCount, addToCount, addExtra, extraKey, editExtra, setCount, removeFromCount, isExtra, countRows, countTotals, uncountedProducts, whatsappText, whatsappUrl, normalizePhone } from '../core/count.js';
import { openScanner, scanButton } from './scanner.js';

const KEY = 'gc_count_v1';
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
  let count = parse(app.storage.getItem(KEY)) ?? parse(app.storage.getItem(KEY + '_bak')) ?? emptyCount(); // la copia por si el archivo principal se dañó
  const save = () => {
    const json = JSON.stringify(count);
    app.storage.setItem(KEY + '_bak', app.storage.getItem(KEY) ?? json); // copia de la versión anterior
    app.storage.setItem(KEY, json);
  };
  window.addEventListener('pagehide', save);
  navigator.storage?.persist?.().catch(() => {}); // pide al navegador que no borre este conteo para liberar espacio
  const resumed = Object.keys(count.items).length;
  const state = { productId: '', phase: 'count' };

  const search = h('input', {
    class: 'input', type: 'search', placeholder: 'Nombre, precio, código', autocomplete: 'off', 'aria-label': 'Buscar producto',
    oninput: () => renderPicker(),
    onkeydown: (e) => {
      if (e.key !== 'Enter') return;
      e.preventDefault();
      onEnter(search.value.trim());
    },
  });
  const qty = h('input', { class: 'input qty', type: 'text', inputmode: 'numeric', value: '1', 'aria-label': 'Cantidad contada', onkeydown: (e) => e.key === 'Enter' && (e.preventDefault(), addCounted()) });
  const waNumber = h('input', { class: 'input', type: 'tel', inputmode: 'tel', placeholder: 'Número de WhatsApp (opcional)', value: app.storage.getItem('gc_wa_number') ?? '', autocomplete: 'off', 'aria-label': 'Número de WhatsApp' });
  const pickerHost = h('div', { class: 'stack' });
  const listHost = h('div', { class: 'stack' });
  const main = h('main', { class: 'content' });

  const stocks = () => stockMap(shop.moves);

  function choose(p) {
    state.productId = p.id;
    search.value = '';
    qty.value = '1';
    renderPicker();
    qty.focus();
    qty.select();
  }

  function onEnter(raw) {
    if (!raw) return;
    const byCode = shop.byBarcode(normalizeCode(raw) ?? raw);
    if (byCode) return choose(byCode);
    const found = searchProducts(shop.productList(), raw);
    if (found.length === 1) return choose(found[0]);
    toast(found.length ? 'Toca el producto de la lista' : `No hay productos con "${raw}"`);
  }

  function addCounted() {
    const p = shop.products[state.productId];
    const n = /^\d{1,5}$/.test(qty.value.trim()) ? Number(qty.value.trim()) : 0;
    if (!p) return toast('Elige el producto');
    if (n < 1) return toast('Escribe cuántos hay (1 o más)');
    count = addToCount(count, p.id, n);
    save();
    toast(`${p.name}: ${count.items[p.id]} contados`);
    state.productId = '';
    qty.value = '1';
    renderPicker();
    renderList();
    search.focus();
  }

  /** Cámara: cada lectura suma 1 al producto (se puede seguir escaneando). */
  function camera() {
    openScanner({
      title: 'Escanear para contar',
      continuous: true,
      hint: 'Cada lectura suma 1. Para contar varios, escribe la cantidad en la lista.',
      onCode: (raw) => {
        const p = shop.byBarcode(normalizeCode(raw) ?? raw);
        if (!p) return `No existe el código ${raw}`;
        count = addToCount(count, p.id, 1);
        save();
        renderList();
        return `${p.name} · ${count.items[p.id]}`;
      },
    });
  }

  /** Producto que no está registrado: se apunta con su nombre, precio y cuántos hay. */
  function newProductDialog(prefill = '') {
    const name = h('input', { class: 'input', value: prefill, placeholder: 'Nombre del producto', autocapitalize: 'sentences', 'aria-label': 'Nombre del producto nuevo' });
    const price = h('input', { class: 'input', inputmode: 'decimal', placeholder: 'ej. 50 o 49.50', 'aria-label': 'Precio del producto nuevo' });
    const qtyN = h('input', { class: 'input qty', inputmode: 'numeric', value: '1', 'aria-label': 'Cuántos hay del producto nuevo' });
    const error = h('p', { class: 'error-text' });
    const save1 = (close, again) => {
      const n = name.value.replace(/\s+/g, ' ').trim();
      const pr = parseMoney(price.value);
      const q = /^\d{1,5}$/.test(qtyN.value.trim()) ? Number(qtyN.value.trim()) : 0;
      if (!n) return void (error.textContent = 'Escribe el nombre.');
      if (pr === null) return void (error.textContent = 'Escribe el precio, por ejemplo 50 o 49.50.');
      if (q < 1) return void (error.textContent = 'Escribe cuántos hay (1 o más).');
      const registered = shop.productList().find((p) => normalize(p.name) === normalize(n));
      if (registered) return void (error.textContent = `"${registered.name}" ya está registrado. Búscalo en el buscador y súmalo ahí.`);
      count = addExtra(count, { name: n, price: pr, qty: q });
      save();
      close();
      toast(`${count.extras[extraKey(n)].name}: ${count.items[extraKey(n)]} contados (producto nuevo)`);
      renderPicker();
      renderList();
      if (again) newProductDialog();
      else (search.focus(), listHost.scrollIntoView?.({ behavior: 'smooth', block: 'start' }));
    };
    openDialog({
      title: 'Producto nuevo (no registrado)',
      body: [
        h('p', { class: 'small muted' }, 'Apúntalo con su precio y cuántos hay. Se suma a la lista de lo contado y, al terminar, el administrador puede registrarlo en el inventario.'),
        h('label', { class: 'field' }, h('span', { class: 'field-label' }, 'Nombre'), name),
        h('div', { class: 'row' }, h('label', { class: 'field grow' }, h('span', { class: 'field-label' }, 'Precio (Q)'), price), h('label', { class: 'field grow' }, h('span', { class: 'field-label' }, 'Cuántos hay'), qtyN)),
        error,
      ],
      actions: [{ label: 'Cancelar' }, { label: 'Guardar y agregar otro', onClick: (close) => save1(close, true) }, { label: 'Guardar', onClick: (close) => save1(close, false) }],
    });
    setTimeout(() => (name.value ? price : name).focus(), 60);
  }

  function editRow(r) {
    if (r.isNew) return editNewRow(r);
    const input = h('input', { class: 'input qty', type: 'text', inputmode: 'numeric', value: String(r.counted), 'aria-label': 'Cantidad exacta' });
    const error = h('p', { class: 'error-text' });
    openDialog({
      title: r.name,
      body: [h('p', { class: 'small muted' }, `En el sistema hay ${r.system}. Escribe la cantidad exacta contada (0 para quitarlo de la lista).`), input, error],
      actions: [
        { label: 'Cancelar' },
        {
          label: 'Guardar',
          onClick: (close) => {
            if (!/^\d{1,5}$/.test(input.value.trim())) return void (error.textContent = 'Escribe un número entero.');
            count = setCount(count, r.id, Number(input.value.trim()));
            save();
            close();
            renderList();
          },
        },
      ],
    });
    setTimeout(() => (input.focus(), input.select()), 60);
  }

  function editNewRow(r) {
    const name = h('input', { class: 'input', value: r.name, 'aria-label': 'Nombre', autocapitalize: 'sentences' });
    const price = h('input', { class: 'input', inputmode: 'decimal', value: String(r.price ?? ''), 'aria-label': 'Precio' });
    const q = h('input', { class: 'input qty', inputmode: 'numeric', value: String(r.counted), 'aria-label': 'Cantidad exacta' });
    const error = h('p', { class: 'error-text' });
    openDialog({
      title: `${r.name} (producto nuevo)`,
      body: [h('label', { class: 'field' }, h('span', { class: 'field-label' }, 'Nombre'), name), h('div', { class: 'row' }, h('label', { class: 'field grow' }, h('span', { class: 'field-label' }, 'Precio (Q)'), price), h('label', { class: 'field grow' }, h('span', { class: 'field-label' }, 'Cuántos hay (0 para quitarlo)'), q)), error],
      actions: [
        { label: 'Cancelar' },
        {
          label: 'Guardar',
          onClick: (close) => {
            const n = name.value.replace(/\s+/g, ' ').trim();
            const pr = parseMoney(price.value);
            if (!/^\d{1,5}$/.test(q.value.trim())) return void (error.textContent = 'Escribe un número entero.');
            if (Number(q.value.trim()) === 0) count = removeFromCount(count, r.id);
            else {
              if (!n || pr === null) return void (error.textContent = 'Escribe el nombre y el precio.');
              count = setCount(editExtra(count, r.id, { name: n, price: pr }), extraKey(n), Number(q.value.trim()));
            }
            save();
            close();
            renderList();
          },
        },
      ],
    });
  }

  function renderPicker() {
    const st = stocks();
    const chosen = shop.products[state.productId];
    if (state.productId && !chosen) state.productId = '';
    const q = search.value.trim();
    const found = searchProducts(shop.productList(), q).slice(0, 12);
    clear(
      pickerHost,
      chosen
        ? h(
            'div',
            { class: 'card step' },
            h('div', { class: 'row' }, h('div', { class: 'grow' }, h('div', { class: 'li-title' }, chosen.name), h('div', { class: 'li-sub' }, `${chosen.category || NO_CATEGORY} · ${money(chosen.price)} · en el sistema ${st[chosen.id] ?? 0}${count.items[chosen.id] ? ` · ya contaste ${count.items[chosen.id]}` : ''}`)), h('button', { class: 'link-btn', type: 'button', onclick: () => ((state.productId = ''), renderPicker(), search.focus()) }, 'Cambiar')),
            h('label', { class: 'field' }, h('span', { class: 'field-label' }, 'Cuántos hay (se suma a lo ya contado)'), qty),
            bigButton('Sumar', addCounted, { icon: 'add' }),
          )
        : null,
      !chosen && q
        ? found.length
          ? h('div', { class: 'card results' }, found.map((p) => h('button', { class: 'list-item', type: 'button', onclick: () => choose(p) }, h('div', { class: 'grow' }, h('div', { class: 'li-title' }, p.name), h('div', { class: 'li-sub' }, `${p.category || NO_CATEGORY} · sistema ${st[p.id] ?? 0}${count.items[p.id] ? ` · contados ${count.items[p.id]}` : ''}`)), h('b', null, money(p.price)))))
          : h('div', { class: 'stack' }, h('p', { class: 'muted small center' }, `No hay productos con "${q}"`), bigButton(`Agregar "${q}" como producto nuevo`, () => newProductDialog(q), { icon: 'add', small: true }))
        : !chosen && !shop.productList().length
          ? h('p', { class: 'muted small center' }, shop.ready ? 'Todavía no hay productos. El administrador los agrega en Inventario.' : 'Cargando productos…')
          : null,
    );
  }

  function renderList() {
    const rows = countRows(count, shop.products, stocks());
    const t = countTotals(rows);
    const sub = main.parentElement?.querySelector('.appbar-title .as');
    if (sub) sub.textContent = `${plural(t.units, 'unidad', 'unidades')} · ${plural(t.products, 'producto', 'productos')}`;
    clear(
      listHost,
      rows.length
        ? [
            h('div', { class: 'section-title' }, `Lo contado (${plural(t.products, 'producto', 'productos')} · ${plural(t.units, 'unidad', 'unidades')})`),
            h('div', { class: 'card' }, rows.map((r) => h('button', { class: 'list-item', type: 'button', onclick: () => editRow(r) }, h('div', { class: 'grow' }, h('div', { class: 'li-title' }, r.name), h('div', { class: 'li-sub' }, r.isNew ? `Producto nuevo · ${money(r.price)}` : `En el sistema: ${r.system}`)), h('b', { class: 'price-big' }, String(r.counted)), icon('edit')))),
            bigButton('Terminar y ver el resultado', () => ((state.phase = 'result'), render()), { icon: 'check' }),
            bigButton('Empezar de cero', async () => (await confirmDialog({ title: 'Empezar de cero', text: 'Se borra todo lo contado hasta ahora. ¿Seguro?', confirmText: 'Borrar' })) && ((count = emptyCount()), save(), renderList()), { outline: true, danger: true, small: true }),
          ]
        : emptyState('Todavía no has contado nada', 'Busca un producto o escanea su código, escribe cuántos hay y toca Sumar.'),
    );
  }

  function renderResult() {
    const st = stocks();
    const rows = countRows(count, shop.products, st);
    const t = countTotals(rows);
    const uncounted = uncountedProducts(count, shop.productList(), st);
    const text = whatsappText({ rows, uncounted });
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
    const adjust = async () => {
      const diffs = rows.filter((r) => r.diff !== 0 && !r.gone);
      if (!diffs.length) return toast('No hay diferencias que ajustar');
      const ok = await confirmDialog({ title: 'Ajustar el inventario', text: `El inventario de ${plural(diffs.length, 'producto', 'productos')} cambiará a lo que contaste. Los productos que no contaste no se tocan. ¿Seguro?`, confirmText: 'Sí, ajustar' });
      if (!ok) return;
      for (const r of diffs) shop.addStock({ id: r.id, name: r.name }, r.diff, 'admin').catch(() => {});
      toast(`Inventario ajustado (${plural(diffs.length, 'producto', 'productos')})`);
    };
    const registerNew = async () => {
      const news = rows.filter((r) => r.isNew);
      const taken = new Set(shop.productList().map((p) => normalize(p.name)));
      const todo = news.filter((r) => !taken.has(normalize(r.name)));
      if (!todo.length) return toast('Esos productos ya están registrados');
      const ok = await confirmDialog({ title: 'Registrar los productos nuevos', text: `Se agregarán ${plural(todo.length, 'producto', 'productos')} al inventario con el precio y la cantidad que apuntaste (${todo.map((r) => `${r.name} × ${r.counted}`).join(', ')}). ¿Seguro?`, confirmText: 'Sí, registrar' });
      if (!ok) return;
      const used = shop.barcodes();
      for (const r of todo) {
        const code = nextBarcode(used);
        used.push(code);
        shop.saveProduct({ name: r.name, price: r.price, barcode: code, initialStock: r.counted }).catch(() => {});
        count = removeFromCount(count, r.id);
      }
      save();
      toast(`Registrados en el inventario: ${plural(todo.length, 'producto', 'productos')}`, 5000);
      renderResult();
    };
    clear(
      main,
      h(
        'div',
        { class: 'card step' },
        h('div', { class: 'step-title' }, 'Resultado del inventario'),
        h('div', { class: 'ov-total' }, h('span', null, 'Productos contados'), h('b', null, String(t.products))),
        h('div', { class: 'ov-total' }, h('span', null, 'Unidades contadas'), h('b', null, String(t.units))),
        h('div', { class: 'ov-total' }, h('span', null, 'Con diferencia'), h('b', null, String(t.different))),
        t.news ? h('div', { class: 'ov-total' }, h('span', null, 'Productos nuevos (sin registrar)'), h('b', null, String(t.news))) : null,
      ),
      h(
        'div',
        { class: 'card' },
        [...rows].sort((a, b) => a.name.localeCompare(b.name, 'es')).map((r) =>
          h('div', { class: 'list-item compact' }, h('div', { class: 'grow' }, r.name, r.isNew ? h('span', { class: 'small muted' }, `  nuevo · ${money(r.price)}`) : r.diff !== 0 ? h('span', { class: 'small muted' }, `  sistema ${r.system}`) : null), r.isNew ? h('span', { class: 'stock ok' }, 'nuevo') : r.diff !== 0 ? h('span', { class: `stock ${r.diff < 0 ? 'out' : 'low'}` }, r.diff > 0 ? `+${r.diff}` : String(r.diff)) : h('span', { class: 'small muted' }, 'igual'), h('b', null, String(r.counted))),
        ),
      ),
      uncounted.length ? h('details', { class: 'card step' }, h('summary', null, `Sin contar (${uncounted.length})`), h('p', { class: 'small muted' }, uncounted.map((p) => p.name).join(', '))) : null,
      h('div', { class: 'card step' }, h('label', { class: 'field' }, h('span', { class: 'field-label' }, 'Enviar a este WhatsApp'), waNumber), bigButton('Enviar por WhatsApp', send, { icon: 'phone' }), bigButton('Copiar el resultado', copy, { outline: true, small: true })),
      isAdmin && t.news ? bigButton(`Registrar los ${t.news} productos nuevos en el inventario`, registerNew, { outline: true, icon: 'add' }) : null,
      isAdmin ? bigButton('Ajustar existencias a lo contado', adjust, { outline: true, icon: 'edit' }) : null,
      bigButton('Seguir contando', () => ((state.phase = 'count'), render()), { outline: true }),
      bigButton('Empezar un inventario nuevo', async () => (await confirmDialog({ title: 'Inventario nuevo', text: 'Se borra el conteo actual. Manda el resultado antes si lo necesitas. ¿Seguro?', confirmText: 'Empezar de cero' })) && ((count = emptyCount()), save(), (state.phase = 'count'), render()), { outline: true, danger: true, small: true }),
    );
  }

  function render() {
    if (state.phase === 'result') return renderResult();
    clear(
      main,
      h('div', { class: 'card step' }, h('div', { class: 'step-title' }, 'Buscar o escanear el producto'), h('div', { class: 'search-row' }, search, scanButton(camera)), h('p', { class: 'small muted' }, 'Por nombre, precio o código de barras.'), bigButton('Producto nuevo (no está registrado)', () => newProductDialog(), { icon: 'add', outline: true, small: true })),
      pickerHost,
      listHost,
      h('p', { class: 'muted small center' }, '✓ Se guarda solo en este teléfono: si se apaga o se reinicia, tu inventario sigue aquí.'),
    );
    renderPicker();
    renderList();
  }

  if (resumed) setTimeout(() => toast(`Sigues con tu inventario: ${resumed} producto${resumed === 1 ? '' : 's'} contado${resumed === 1 ? '' : 's'}`, 5000), 300);
  const bar = appBar({ title: 'Hacer inventario', subtitle: 'Cuenta lo que hay', onBack: () => app.router.back('/') });
  const el = h('div', { class: 'screen' }, bar, main);
  render();
  return { el, update: () => (state.phase === 'count' ? (renderPicker(), renderList()) : renderResult()) };
}
