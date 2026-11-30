// Inventario: existencias de cada producto (entradas − ventas). Todos lo ven en tiempo real;
// solo el administrador agrega productos, existencias y cambia precios.
import { h, clear, icon, appBar, emptyState, openDialog, toast, confirmDialog, bigButton } from './dom.js';
import { money, parseMoney, stockMap, dayString, daySales, byProduct, searchProducts, categoriesIn, NO_CATEGORY } from '../core/shop.js';
import { normalize } from '../core/text.js';
import { nextBarcode, normalizeCode } from '../core/barcode.js';
import { encodeCost, decodeCost, looksLikeCode } from '../core/costcode.js';
import { capitalId, averageCost } from '../core/capital.js';

/** El costo se puede escribir en número (80) o en el código de letras (NS). */
const parseCostInput = (text) => (looksLikeCode(text) ? decodeCost(text) : parseMoney(text));

export function InventoryScreen(app) {
  const shop = app.shop;
  const isAdmin = app.auth.role === 'ADMIN';
  let filter = '';
  let view = ''; // categoría elegida ('' = todas)
  const chips = h('div', { class: 'brand-filter' });
  const adminHost = h('div', { class: 'stack' });
  const noCode = () => Object.values(shop.products).filter((p) => !p.costCode && shop.costOf(p.id) > 0).length;
  const list = h('div', { class: 'stack' });
  const input = h('input', { class: 'input', type: 'search', placeholder: 'Buscar producto o precio', autocomplete: 'off', 'aria-label': 'Buscar en el inventario', oninput: (e) => ((filter = e.target.value), render()) });

  const int = (t) => (/^-?\d{1,5}$/.test(String(t).trim()) ? Number(t) : null);

  /** Llegó mercadería de este producto: piezas y cuánto se pagó. Suma existencias y actualiza el costo (promedio). */
  function purchaseDialog(product) {
    const units = h('input', { class: 'input qty', inputmode: 'numeric', placeholder: 'ej. 10', 'aria-label': 'Piezas que llegaron' });
    const paid = h('input', { class: 'input', inputmode: 'decimal', placeholder: 'ej. 320', 'aria-label': 'Total pagado' });
    const hint = h('p', { class: 'small muted' });
    const error = h('p', { class: 'error-text' });
    const upd = () => {
      const u = /^\d{1,5}$/.test(units.value.trim()) ? Number(units.value.trim()) : 0;
      const p = parseMoney(paid.value);
      const stock = stockMap(shop.moves)[product.id] ?? 0;
      hint.textContent = u > 0 && p ? `Costo por pieza: ${money(averageCost({ stock, cost: shop.costOf(product.id), units: u, paid: p }))} (promedio con lo que ya había) · código ${encodeCost(averageCost({ stock, cost: shop.costOf(product.id), units: u, paid: p }))}` : '';
    };
    units.addEventListener('input', upd);
    paid.addEventListener('input', upd);
    openDialog({
      title: `Compra de ${product.name}`,
      body: [h('p', { class: 'small muted' }, 'Suma las piezas al inventario, actualiza el costo con el promedio y anota la compra.'), h('div', { class: 'row' }, h('label', { class: 'field grow' }, h('span', { class: 'field-label' }, 'Piezas'), units), h('label', { class: 'field grow' }, h('span', { class: 'field-label' }, 'Total pagado (Q)'), paid)), hint, error],
      actions: [
        { label: 'Cancelar' },
        {
          label: 'Anotar compra',
          onClick: async (close) => {
            const u = /^\d{1,5}$/.test(units.value.trim()) ? Number(units.value.trim()) : 0;
            const p = parseMoney(paid.value);
            if (u < 1) return void (error.textContent = 'Escribe cuántas piezas llegaron.');
            if (p === null || p <= 0) return void (error.textContent = 'Escribe cuánto pagaste en total, por ejemplo 320.');
            close();
            shop.registerProductPurchase(product, u, p).then((c) => toast(`Compra anotada. Costo por pieza: ${money(c)}`, 5000)).catch(() => {});
          },
        },
      ],
    });
    setTimeout(() => units.focus(), 60);
  }

  function productDialog(product) {
    const name = h('input', { class: 'input', value: product?.name ?? '', placeholder: 'ej. Ventilador', autocapitalize: 'sentences' });
    const price = h('input', { class: 'input', value: product ? String(product.price) : '', inputmode: 'decimal', placeholder: 'ej. 120 o 49.50' });
    const cost = h('input', { class: 'input', value: product && shop.costOf(product.id) ? String(shop.costOf(product.id)) : '', inputmode: 'decimal', placeholder: 'ej. 80, o en letras: NS', 'aria-label': 'Precio de costo' });
    const costHint = h('p', { class: 'small muted' });
    const showHint = () => {
      const t = cost.value.trim();
      const n = t === '' ? 0 : parseCostInput(t);
      costHint.textContent = n === null ? 'No se entiende ese costo.' : n > 0 ? (looksLikeCode(t) ? `Ese código es Q${n}.` : `Código de costo: ${encodeCost(n)}`) : 'El código de letras es lo que verá el trabajador.';
    };
    cost.addEventListener('input', showHint);
    setTimeout(showHint, 0);
    const give = h('input', { class: 'input', value: product?.give ? String(product.give) : '', inputmode: 'decimal', placeholder: 'ej. 100 (lo más bajo que se da)' });
    const stock = h('input', { class: 'input', value: '', inputmode: 'numeric', placeholder: product ? 'ej. 10 (suma) o -2 (resta)' : 'ej. 20' });
    // Código de barras: se genera solo y único; se puede escribir o escanear uno de fábrica.
    const code = h('input', { class: 'input', value: product?.barcode || nextBarcode(shop.barcodes()), inputmode: 'numeric', placeholder: 'Se genera solo', autocomplete: 'off' });
    // Categoría: una de la lista, ninguna, o una nueva que se escribe.
    const cats = categoriesIn(shop.products);
    const OTHER = '__otra__';
    const catSelect = h('select', { class: 'input', 'aria-label': 'Categoría', onchange: () => (catOther.hidden = catSelect.value !== OTHER) },
      h('option', { value: '' }, NO_CATEGORY),
      cats.map((c) => h('option', { value: c }, c)),
      h('option', { value: OTHER }, 'Otra categoría…'),
    );
    const catOther = h('input', { class: 'input', placeholder: 'Escribe la categoría nueva', hidden: true, autocapitalize: 'sentences' });
    catSelect.value = product?.category && cats.includes(product.category) ? product.category : product?.category ? OTHER : '';
    if (catSelect.value === OTHER) (catOther.value = product.category), (catOther.hidden = false);
    const error = h('p', { class: 'error-text' });
    const left = product ? (stockMap(shop.moves)[product.id] ?? 0) : 0;
    let close0 = null;
    close0 = openDialog({
      title: product ? product.name : 'Agregar producto',
      body: [
        h('label', { class: 'field' }, h('span', { class: 'field-label' }, 'Nombre'), name),
        h('label', { class: 'field' }, h('span', { class: 'field-label' }, 'Precio de costo (Q o código de letras)'), cost, costHint),
        h('label', { class: 'field' }, h('span', { class: 'field-label' }, 'Precio de venta (Q) · a cómo sale'), price),
        h('label', { class: 'field' }, h('span', { class: 'field-label' }, 'Precio para dar (Q) · lo más bajo que se puede dar'), give),
        h('div', { class: 'field' }, h('span', { class: 'field-label' }, 'Categoría'), catSelect, catOther),
        h('div', { class: 'field' }, h('span', { class: 'field-label' }, 'Código de barras (único)'), code, h('p', { class: 'small muted' }, 'Ya viene uno libre. Si el producto trae código de fábrica, escríbelo o escanéalo aquí. Déjalo vacío para no usar código.')),
        h('label', { class: 'field' }, h('span', { class: 'field-label' }, product ? `Cambiar existencias (ahora hay ${left})` : 'Cuántos hay en existencia'), stock),
        product && !product.pool ? bigButton('Anotar compra de este producto', () => (close0?.(), purchaseDialog(product)), { outline: true, small: true, icon: 'add' }) : null,
        product ? h('p', { class: 'small muted' }, 'Escribe cuántos llegaron para sumarlos, o un número negativo para restar (por ejemplo, si se dañaron). Déjalo vacío si no cambia.') : null,
        error,
      ],
      actions: [
        { label: 'Cancelar' },
        product ? { label: 'Eliminar', danger: true, onClick: async (close) => (close(), (await confirmDialog({ title: 'Eliminar producto', text: `¿Eliminar "${product.name}"? Las ventas ya anotadas se conservan.` })) && (shop.deleteProduct(product.id).catch(() => {}), toast('Producto eliminado'))) } : null,
        {
          label: 'Guardar',
          onClick: (close) => {
            const n = name.value.trim();
            const pr = parseMoney(price.value);
            const st = stock.value.trim() === '' ? 0 : int(stock.value);
            if (!n) return void (error.textContent = 'Escribe el nombre.');
            if (pr === null) return void (error.textContent = 'Escribe el precio, por ejemplo 50 o 49.50.');
            if (st === null) return void (error.textContent = 'Las existencias deben ser un número entero.');
            const category = catSelect.value === OTHER ? catOther.value.trim().replace(/\s+/g, ' ') : catSelect.value;
            if (catSelect.value === OTHER && !category) return void (error.textContent = 'Escribe el nombre de la categoría.');
            const costN = cost.value.trim() === '' ? 0 : parseCostInput(cost.value);
            const giveN = give.value.trim() === '' ? 0 : parseMoney(give.value);
            if (costN === null) return void (error.textContent = 'El costo no es válido. Escribe un número (80 o 79.50) o su código de letras (NS).');
            if (giveN === null) return void (error.textContent = 'El precio para dar no es válido. Escribe un número, por ejemplo 100.');
            if (giveN > pr) return void (error.textContent = 'El precio para dar no puede ser mayor que el precio de venta.');
            const raw = code.value.trim();
            const bc = raw === '' ? '' : normalizeCode(raw);
            if (bc === null) return void (error.textContent = 'El código no es válido: debe ser EAN-13 (13 dígitos) o UPC-A (12 dígitos) con su dígito verificador.');
            if (bc && Object.values(shop.products).some((p) => p.barcode === bc && p.id !== product?.id)) return void (error.textContent = `Ese código ya lo tiene "${shop.byBarcode(bc).name}". Cada producto necesita uno distinto.`);
            if (!product && Object.values(shop.products).some((p) => normalize(p.name) === normalize(n))) return void (error.textContent = 'Ya existe un producto con ese nombre.');
            if (product) {
              shop.saveProduct({ id: product.id, name: n, price: pr, category, give: giveN, cost: costN, pool: !!shop.capitals[capitalId(category)], barcode: bc }).catch(() => {});
              if (st !== 0) shop.addStock({ id: product.id, name: n }, st).catch(() => {});
            } else shop.saveProduct({ name: n, price: pr, category, give: giveN, cost: costN, pool: !!shop.capitals[capitalId(category)], barcode: bc, initialStock: Math.max(0, st) }).catch(() => {});
            close();
            toast(product ? 'Producto actualizado' : 'Producto agregado');
          },
        },
      ].filter(Boolean),
    });
    setTimeout(() => name.focus(), 60);
  }

  function render() {
    if (!shop.ready) return clear(list, h('div', { class: 'spinner' }), h('p', { class: 'muted small center' }, 'Cargando… Si no carga, falta publicar las reglas nuevas de Firebase (archivo firestore.rules).'));
    const stocks = stockMap(shop.moves);
    const today = byProduct(daySales(shop.moves, dayString()).sales);
    const soldToday = Object.fromEntries(today.map((p) => [p.productId, p.qty]));
    const everything = shop.productList();
    const missing = shop.missingBarcodes().length;
    clear(
      adminHost,
      isAdmin && noCode() ? bigButton(`Poner código de costo a ${noCode()} producto${noCode() === 1 ? '' : 's'}`, async () => toast(`Códigos de costo puestos: ${await shop.assignMissingCostCodes().catch(() => 0)}`), { icon: 'add', small: true }) : null,
      isAdmin && missing ? bigButton(`Generar códigos que faltan (${missing})`, async () => (toast(`Códigos generados: ${await shop.assignMissingBarcodes().catch(() => 0)}`)), { icon: 'add', small: true }) : null,
      isAdmin && everything.length ? bigButton('Etiquetas para imprimir', () => app.router.go('/labels'), { icon: 'list', small: true, outline: true }) : null,
    );
    const used = new Set(everything.map((p) => p.category || NO_CATEGORY));
    const catList = [...categoriesIn(shop.products).filter((c) => used.has(c)), ...(used.has(NO_CATEGORY) ? [NO_CATEGORY] : [])];
    if (view && !catList.includes(view)) view = '';
    clear(chips, [['', 'Todas'], ...catList.map((c) => [c, c])].map(([v, label]) => h('button', { class: `chip${v === view ? ' on' : ''}`, type: 'button', onclick: () => ((view = v), render()) }, label)));
    const all = view ? searchProducts(everything, '', { category: view }) : everything;
    const items = searchProducts(all, filter);
    if (items.length === 0) {
      return clear(list, emptyState(all.length ? 'No se encontró ese producto' : 'Todavía no hay productos', isAdmin && !all.length ? 'Agrega el primero con el botón de abajo.' : null));
    }
    const worth = all.reduce((s, p) => s + Math.max(0, stocks[p.id] ?? 0) * p.price, 0);
    const atCost = all.reduce((s, p) => s + Math.max(0, stocks[p.id] ?? 0) * shop.costOf(p.id), 0);
    clear(
      list,
      isAdmin ? h('p', { class: 'muted small center' }, `${all.length} productos · valor a la venta ${money(worth)}${atCost ? ` · a costo ${money(atCost)}` : ''}`) : null,
      h(
        'div',
        { class: 'card' },
        items.map((p) => {
          const n = stocks[p.id] ?? 0;
          const cls = n <= 0 ? 'out' : n <= 3 ? 'low' : 'ok';
          return h(
            isAdmin ? 'button' : 'div',
            { class: 'list-item', type: isAdmin ? 'button' : undefined, onclick: isAdmin ? () => productDialog(p) : undefined },
            h('div', { class: 'grow' }, h('div', { class: 'li-title' }, p.name), h('div', { class: 'li-sub' }, `${p.category || NO_CATEGORY} · ${money(p.price)}${p.give ? ` (dar ${money(p.give)})` : ''}${p.costCode ? ` · costo ${p.costCode}` : ''}${p.barcode ? ` · ${p.barcode}` : ''}${soldToday[p.id] ? ` · hoy se vendieron ${soldToday[p.id]}` : ''}`)),
            p.pool ? h('span', { class: 'badge glass' }, 'Por capital') : h('span', { class: `stock ${cls}` }, n <= 0 ? 'Agotado' : `${n} en existencia`),
            isAdmin ? icon('chevron') : null,
          );
        }),
      ),
    );
  }

  render();
  return {
    el: h(
      'div',
      { class: 'screen' },
      appBar({ title: 'Inventario', subtitle: 'Lo que hay en existencia', onBack: () => app.router.back('/') }),
      h('main', { class: `content${isAdmin ? ' with-fab' : ''}` }, input, chips, adminHost, list),
      isAdmin ? h('button', { class: 'btn fab', type: 'button', onclick: () => productDialog(null) }, icon('add', 22), 'Agregar producto') : null,
    ),
    update: render,
  };
}
