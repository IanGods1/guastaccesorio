// Capital (solo administrador) de las categorías por capital (Case, Protectores…): cuánto capital queda, cuánto se
// vendió (por el costo en letras que pone quien vende), el capital que subes y la ganancia del mes.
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
    const amount = h('input', { class: 'input', inputmode: 'decimal', placeholder: 'ej. 3000', 'aria-label': 'Monto de la compra' });
    const note = h('input', { class: 'input', placeholder: 'ej. Protectores 9D', 'aria-label': 'Detalle de la compra' });
    const error = h('p', { class: 'error-text' });
    openDialog({
      title: `Subir capital de ${category}`,
      body: [
        h('p', { class: 'small muted' }, 'Lo que pagaste por mercadería nueva de esta categoría (por ejemplo una compra de Q3,000). Se suma a su capital.'),
        h('label', { class: 'field' }, h('span', { class: 'field-label' }, 'Cuánto subes al capital (Q)'), amount),
        h('label', { class: 'field' }, h('span', { class: 'field-label' }, 'Detalle (opcional)'), note),
        error,
      ],
      actions: [
        { label: 'Cancelar' },
        {
          label: 'Subir capital',
          onClick: (close) => {
            const a = parseMoney(amount.value);
            if (a === null || a <= 0) return void (error.textContent = 'Escribe cuánto subes, por ejemplo 3000.');
            shop.addPurchase({ category, amount: a, note: note.value.trim() }).catch(() => {});
            close();
            toast(`Capital subido: ${money(a)}`);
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
    const monthPurchases = Object.entries(shop.purchases).filter(([, p]) => (p.category || '') === (c.category === 'Sin categoría' ? '' : c.category) && monthOf(p.day) === month).sort((a, b) => b[1].at - a[1].at);
    return h(
      'div',
      { class: 'card step' },
      h('div', { class: 'row' }, h('div', { class: 'grow' }, h('b', { class: 'li-title' }, c.category), h('div', { class: 'small muted' }, 'Capital que queda')), h('b', { class: 'price-big' }, money(c.capital))),
      h('div', { class: 'small muted' }, `Capital de hoy ${money(c.initial)} (desde ${c.since}) + capital subido ${money(c.purchases)} − costo de lo vendido ${money(c.cogs)}`),
      h('div', { class: 'section-title' }, `Lo que se vendió en ${fmtMonth(month)}`),
      h('div', { class: 'ov-total' }, h('span', null, `Capital vendido (${plural(c.month.sales, 'pieza', 'piezas')})`), h('b', null, money(c.month.cogs))),
      c.sold.qty ? h('div', { class: 'ov-total' }, h('span', null, `Vendido desde siempre (${plural(c.sold.qty, 'pieza', 'piezas')})`), h('b', null, `${money(c.sold.income)} · costo ${money(c.sold.cogs)}`)) : null,
      h('div', { class: 'ov-total' }, h('span', null, 'Dinero que entró'), h('b', null, money(c.month.income))),
      h('div', { class: 'ov-total' }, h('span', null, 'Ganancia'), h('b', null, money(c.month.profit))),
      c.month.purchases ? h('div', { class: 'ov-total' }, h('span', null, 'Capital subido este mes'), h('b', null, money(c.month.purchases))) : null,
      c.byCode.length ? h('details', { open: true }, h('summary', { class: 'small' }, 'Por costo en letras'), c.byCode.map((x) => h('div', { class: 'list-item compact' }, h('div', { class: 'grow' }, h('b', null, x.code), `  × ${x.qty}`), h('span', { class: 'small muted' }, `vendido ${money(x.income)}`), h('b', null, `costo ${money(x.cost)}`)))) : null,
      c.byWorker.length ? h('details', null, h('summary', { class: 'small' }, 'Por trabajador'), c.byWorker.map((x) => h('div', { class: 'list-item compact' }, h('div', { class: 'grow' }, x.name, h('span', { class: 'muted small' }, `  ${plural(x.qty, 'pieza', 'piezas')}`)), h('span', { class: 'small muted' }, `vendido ${money(x.income)}`), h('b', null, `capital ${money(x.cost)}`)))) : null,
      c.byCaja.length ? h('details', null, h('summary', { class: 'small' }, 'Por caja'), c.byCaja.map((x) => h('div', { class: 'list-item compact' }, h('div', { class: 'grow' }, `Caja ${x.caja}`, h('span', { class: 'muted small' }, `  ${plural(x.qty, 'pieza', 'piezas')}`)), h('span', { class: 'small muted' }, `vendido ${money(x.income)}`), h('b', null, `costo ${money(x.cost)}`)))) : null,
      c.month.unknown ? h('p', { class: 'warn' }, `${plural(c.month.unknown, 'pieza', 'piezas')} se vendieron sin costo en letras (${c.unknownProducts.slice(0, 4).join(', ')}${c.unknownProducts.length > 4 ? '…' : ''}). Su costo se tomó del producto o del porcentaje; si no hay, no se restó.`) : null,
      monthPurchases.length ? h('details', null, h('summary', { class: 'small' }, `Capital subido en ${fmtMonth(month)} (${monthPurchases.length})`), monthPurchases.map(([id, p]) => h('div', { class: 'list-item compact' }, h('div', { class: 'grow' }, `${p.day}${p.note ? ` · ${p.note}` : ''}`), h('b', null, money(p.amount)), h('button', { class: 'icon-btn', type: 'button', 'aria-label': 'Borrar capital subido', style: { color: 'var(--error)' }, onclick: () => removePurchase(id, p) }, icon('delete'))))) : null,
      h('div', { class: 'row' }, bigButton('Subir capital', () => purchaseDialog(c.category), { small: true }), bigButton('Cambiar capital', () => poolDialog(c.category), { small: true, outline: true })),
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
        h('div', { class: 'step-title' }, 'Capital (Case y Protectores)'),
        h('div', { class: 'ov-total' }, h('span', null, 'Capital que queda'), h('b', { class: 'price-big' }, money(r.totals.capital))),
        h('p', { class: 'small muted' }, 'Solo las categorías por capital. El resto se controla por productos en Inventario.'),
        h('div', { class: 'section-title' }, `Resumen de ${fmtMonth(month)}`),
        h('div', { class: 'ov-total' }, h('span', null, 'Dinero que entró'), h('b', null, money(r.totals.month.income))),
        h('div', { class: 'ov-total' }, h('span', null, 'Capital vendido (costo)'), h('b', null, money(r.totals.month.cogs))),
        h('div', { class: 'ov-total' }, h('span', null, 'Ganancia'), h('b', null, money(r.totals.month.profit))),
        h('div', { class: 'ov-total' }, h('span', null, 'Capital subido'), h('b', null, money(r.totals.month.purchases))),
        r.totals.month.unknown ? h('p', { class: 'warn' }, `${plural(r.totals.month.unknown, 'pieza', 'piezas')} vendidas sin costo en letras: la ganancia puede salir de más.`) : null,
      ),
      r.categories.length ? r.categories.map(card) : emptyState('Todavía no hay capital', 'Agrega Case o Protectores con el capital que tienes hoy.'),
      bigButton('Agregar una categoría por capital', () => poolDialog(''), { icon: 'add' }),
    );
  }

  render();
  return {
    el: h(
      'div',
      { class: 'screen' },
      appBar({ title: 'Capital', subtitle: 'Case y Protectores', onBack: () => app.router.back('/') }),
      h('main', { class: 'content' }, h('div', { class: 'row' }, bigButton('‹ Mes anterior', () => ((month = shiftMonth(month, -1)), render()), { outline: true, small: true }), bigButton('Mes siguiente ›', () => ((month = shiftMonth(month, 1) > monthOf(dayString()) ? month : shiftMonth(month, 1)), render()), { outline: true, small: true })), title, host),
    ),
    update: render,
  };
}
