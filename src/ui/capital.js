// Capital (solo administrador): cuánto tienes invertido por categoría, lo vendido, lo comprado y la ganancia del mes.
import { h, clear, icon, appBar, bigButton, emptyState, openDialog, toast, confirmDialog } from './dom.js';
import { money, parseMoney, dayString, stockMap, CATEGORIES } from '../core/shop.js';
import { capitalReport, monthOf, shiftMonth } from '../core/capital.js';

const fmtMonth = (m) => new Date(m + '-15T12:00:00').toLocaleDateString('es', { month: 'long', year: 'numeric' });
const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;

export function CapitalScreen(app) {
  const shop = app.shop;
  let month = monthOf(dayString());
  const host = h('div', { class: 'stack' });
  const title = h('div', { class: 'section-title big center' });

  const report = () => capitalReport({ products: shop.products, moves: shop.moves, costOf: (id) => shop.costOf(id), stocks: stockMap(shop.moves), capitals: shop.capitals, purchases: shop.purchases, month });
  const categoriesAvailable = () => [...new Set([...CATEGORIES, ...Object.values(shop.products).map((p) => p.category).filter(Boolean), ...Object.values(shop.capitals).map((c) => c.category)])];

  /** Poner o cambiar el capital de una categoría POR CAPITAL (la bolsa). */
  function poolDialog(category = '') {
    const existing = category ? shop.capitals[Object.keys(shop.capitals).find((k) => shop.capitals[k].category === category)] : null;
    const cats = categoriesAvailable();
    const sel = h('select', { class: 'input', 'aria-label': 'Categoría' }, cats.map((c) => h('option', { value: c }, c)));
    sel.value = category || cats[0];
    sel.disabled = !!category;
    const amount = h('input', { class: 'input', inputmode: 'decimal', placeholder: 'ej. 20000', 'aria-label': 'Capital que tienes hoy', value: existing ? String(report().categories.find((c) => c.category === category)?.capital ?? '') : '' });
    const pct = h('input', { class: 'input', inputmode: 'decimal', placeholder: 'ej. 35 (opcional)', 'aria-label': 'Porcentaje de costo', value: existing?.pct ? String(existing.pct) : '' });
    const error = h('p', { class: 'error-text' });
    openDialog({
      title: category ? `Capital de ${category}` : 'Categoría por capital',
      body: [
        h('p', { class: 'small muted' }, 'Una sola bolsa de dinero para toda la categoría, sin contar piezas. Escribe cuánto capital tienes hoy: desde hoy se le resta el costo de lo que se venda y se le suman las compras.'),
        h('label', { class: 'field' }, h('span', { class: 'field-label' }, 'Categoría'), sel),
        h('label', { class: 'field' }, h('span', { class: 'field-label' }, 'Capital que tienes hoy (Q)'), amount),
        h('label', { class: 'field' }, h('span', { class: 'field-label' }, '% de costo cuando el producto no tiene costo'), pct, h('p', { class: 'small muted' }, 'Por ejemplo 35: si se vende algo a Q20, se restan Q7 de la bolsa. Si los productos ya tienen su costo, se usa ese.')),
        error,
      ],
      actions: [
        { label: 'Cancelar' },
        existing ? { label: 'Quitar bolsa', danger: true, onClick: async (close) => (close(), (await confirmDialog({ title: 'Quitar la bolsa', text: `${category} volverá a llevarse por productos (existencias × costo). ¿Seguro?`, confirmText: 'Quitar' })) && (shop.removeCapital(category).catch(() => {}), toast('Bolsa quitada'))) } : null,
        {
          label: 'Guardar',
          onClick: (close) => {
            const a = parseMoney(amount.value);
            const p = pct.value.trim() === '' ? 0 : parseMoney(pct.value);
            if (a === null) return void (error.textContent = 'Escribe el capital, por ejemplo 20000.');
            if (p === null || p > 100) return void (error.textContent = 'El porcentaje debe ser un número entre 0 y 100.');
            shop.saveCapital({ category: sel.value, initial: a, pct: p }).catch(() => {});
            close();
            toast('Capital guardado');
          },
        },
      ].filter(Boolean),
    });
  }

  /** Compra de mercadería para una categoría por capital. */
  function purchaseDialog(category) {
    const amount = h('input', { class: 'input', inputmode: 'decimal', placeholder: 'ej. 700', 'aria-label': 'Monto de la compra' });
    const note = h('input', { class: 'input', placeholder: 'ej. Protectores 9D', 'aria-label': 'Detalle de la compra' });
    const error = h('p', { class: 'error-text' });
    openDialog({
      title: `Compra de ${category}`,
      body: [
        h('p', { class: 'small muted' }, 'Lo que pagaste por mercadería de esta categoría. Se suma a su capital.'),
        h('label', { class: 'field' }, h('span', { class: 'field-label' }, 'Monto (Q)'), amount),
        h('label', { class: 'field' }, h('span', { class: 'field-label' }, 'Detalle (opcional)'), note),
        error,
      ],
      actions: [
        { label: 'Cancelar' },
        {
          label: 'Anotar compra',
          onClick: (close) => {
            const a = parseMoney(amount.value);
            if (a === null || a <= 0) return void (error.textContent = 'Escribe cuánto pagaste, por ejemplo 700.');
            shop.addPurchase({ category, amount: a, note: note.value.trim() }).catch(() => {});
            close();
            toast(`Compra anotada: ${money(a)}`);
          },
        },
      ],
    });
    setTimeout(() => amount.focus(), 60);
  }

  async function removePurchase(id, p) {
    if (await confirmDialog({ title: 'Borrar la compra', text: `${money(p.amount)}${p.note ? ` · ${p.note}` : ''}. El capital de la categoría baja ese monto (si la compra era de una bolsa).`, confirmText: 'Borrar' })) shop.deletePurchase(id).catch(() => {});
  }

  function card(c) {
    const pool = c.mode === 'pool';
    const monthPurchases = Object.entries(shop.purchases).filter(([, p]) => (p.category || '') === (c.category === 'Sin categoría' ? '' : c.category) && monthOf(p.day) === month).sort((a, b) => b[1].at - a[1].at);
    return h(
      'div',
      { class: 'card step' },
      h('div', { class: 'row' }, h('div', { class: 'grow' }, h('b', { class: 'li-title' }, c.category), h('span', { class: `badge${pool ? '' : ' glass'}`, style: { marginLeft: '8px' } }, pool ? 'Por capital' : 'Por productos')), h('b', { class: 'price-big' }, money(c.capital))),
      pool
        ? h('div', { class: 'small muted' }, `Capital de hoy ${money(c.initial)} (desde ${c.since}) + compras ${money(c.purchases)} − costo de lo vendido ${money(c.cogs)}`)
        : h('div', { class: 'small muted' }, `${plural(c.products, 'producto', 'productos')} · existencias × costo`),
      h('div', { class: 'ov-total' }, h('span', null, 'Este mes vendido'), h('b', null, money(c.month.income))),
      h('div', { class: 'ov-total' }, h('span', null, 'Costo de lo vendido'), h('b', null, money(c.month.cogs))),
      h('div', { class: 'ov-total' }, h('span', null, 'Ganancia'), h('b', null, money(c.month.profit))),
      c.month.purchases ? h('div', { class: 'ov-total' }, h('span', null, 'Compras del mes'), h('b', null, money(c.month.purchases))) : null,
      c.month.unknown ? h('p', { class: 'warn' }, `${plural(c.month.unknown, 'venta', 'ventas')} sin costo (${c.unknownProducts.slice(0, 4).join(', ')}${c.unknownProducts.length > 4 ? '…' : ''}). ${pool ? 'Ponles costo o un % de costo.' : 'Ponles su costo en Inventario.'}`) : null,
      monthPurchases.length ? h('details', null, h('summary', { class: 'small' }, `Compras de ${fmtMonth(month)} (${monthPurchases.length})`), monthPurchases.map(([id, p]) => h('div', { class: 'list-item compact' }, h('div', { class: 'grow' }, `${p.day}${p.note ? ` · ${p.note}` : ''}${p.units ? ` · ${p.units} pzas` : ''}`), h('b', null, money(p.amount)), h('button', { class: 'icon-btn', type: 'button', 'aria-label': 'Borrar compra', style: { color: 'var(--error)' }, onclick: () => removePurchase(id, p) }, icon('delete'))))) : null,
      pool
        ? h('div', { class: 'row' }, bigButton('Anotar compra', () => purchaseDialog(c.category), { small: true, outline: true }), bigButton('Cambiar capital', () => poolDialog(c.category), { small: true, outline: true }))
        : h('div', { class: 'row' }, bigButton('Llevar por capital', () => poolDialog(c.category), { small: true, outline: true }), bigButton('Ver productos', () => app.router.go('/inventory'), { small: true, outline: true })),
    );
  }

  function render() {
    clear(title, fmtMonth(month));
    if (!shop.ready) return clear(host, h('div', { class: 'spinner' }));
    const r = report();
    clear(
      host,
      h(
        'div',
        { class: 'card step' },
        h('div', { class: 'step-title' }, 'Capital de la tienda'),
        h('div', { class: 'ov-total' }, h('span', null, 'Capital total'), h('b', { class: 'price-big' }, money(r.totals.capital))),
        h('p', { class: 'small muted' }, 'Bolsas por capital + existencias × costo de lo demás.'),
        h('div', { class: 'section-title' }, `Resumen de ${fmtMonth(month)}`),
        h('div', { class: 'ov-total' }, h('span', null, 'Ventas (dinero que entró)'), h('b', null, money(r.totals.month.income))),
        h('div', { class: 'ov-total' }, h('span', null, 'Costo de lo vendido'), h('b', null, money(r.totals.month.cogs))),
        h('div', { class: 'ov-total' }, h('span', null, 'Ganancia'), h('b', null, money(r.totals.month.profit))),
        h('div', { class: 'ov-total' }, h('span', null, 'Compras de mercadería'), h('b', null, money(r.totals.month.purchases))),
        r.totals.month.unknown ? h('p', { class: 'warn' }, `${plural(r.totals.month.unknown, 'venta', 'ventas')} sin costo: la ganancia puede salir de más. Revisa cada categoría.`) : null,
      ),
      r.categories.length ? r.categories.map(card) : emptyState('Todavía no hay datos', 'Agrega una categoría por capital o ponles costo a tus productos.'),
      bigButton('Agregar una categoría por capital', () => poolDialog(''), { icon: 'add' }),
    );
  }

  render();
  return {
    el: h(
      'div',
      { class: 'screen' },
      appBar({ title: 'Capital', subtitle: 'Lo que tienes invertido', onBack: () => app.router.back('/') }),
      h('main', { class: 'content' }, h('div', { class: 'row' }, bigButton('‹ Mes anterior', () => ((month = shiftMonth(month, -1)), render()), { outline: true, small: true }), bigButton('Mes siguiente ›', () => ((month = shiftMonth(month, 1) > monthOf(dayString()) ? month : shiftMonth(month, 1)), render()), { outline: true, small: true })), title, host),
    ),
    update: render,
  };
}
