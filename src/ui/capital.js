// Capital (solo administrador) de las categorías por capital (Case, Protectores…): el capital que pones, lo que subes
// (con su historial de fecha y hora) y la suma. Las ventas NO lo bajan.
import { h, clear, icon, appBar, bigButton, emptyState, openDialog, toast, confirmDialog } from './dom.js';
import { money, parseMoney, dayString, stockMap, CATEGORIES } from '../core/shop.js';
import { capitalReport, monthOf } from '../core/capital.js';


export function CapitalScreen(app) {
  const shop = app.shop;
  let month = monthOf(dayString());
  const host = h('div', { class: 'stack' });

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
        h('p', { class: 'small muted' }, 'Una sola bolsa de dinero para toda la categoría, sin contar piezas. Escribe cuánto capital tienes hoy. Lo que subas después se suma y queda en el historial; lo que se venda no lo baja.'),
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
        h('p', { class: 'small muted' }, 'Lo que pagaste por mercadería nueva de esta categoría (por ejemplo una compra de Q3,000). Se suma a su capital, queda en el historial con la fecha y la hora.'),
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
    if (await confirmDialog({ title: 'Borrar la compra', text: `${money(p.amount)}${p.note ? ` · ${p.note}` : ''}. El capital de la categoría baja ese monto.`, confirmText: 'Borrar' })) shop.deletePurchase(id).catch(() => {});
  }

  const stamp = (at, day) => (at ? new Date(at).toLocaleString('es', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : day);

  /** Una categoría por capital: su capital (lo que pones + lo que subes) y el historial de lo que subiste, con fecha y hora. */
  function card(c) {
    const cat = c.category === 'Sin categoría' ? '' : c.category;
    const history = Object.entries(shop.purchases).filter(([, p]) => (p.category || '') === cat).sort((a, b) => (b[1].at ?? 0) - (a[1].at ?? 0));
    return h(
      'div',
      { class: 'card step' },
      h('div', { class: 'row' }, h('div', { class: 'grow' }, h('b', { class: 'li-title' }, c.category), h('div', { class: 'small muted' }, 'Capital')), h('b', { class: 'price-big' }, money(c.capital))),
      h('div', { class: 'small muted' }, `Capital de hoy ${money(c.initial)} (desde ${c.since}) + capital subido ${money(c.purchases)}. Las ventas no lo bajan.`),
      h('div', { class: 'section-title' }, `Historial del capital subido (${history.length})`),
      history.length
        ? history.map(([id, p]) => h('div', { class: 'list-item compact' }, h('div', { class: 'grow' }, h('div', null, stamp(p.at, p.day)), p.note ? h('div', { class: 'small muted' }, p.note) : null), h('b', null, `+ ${money(p.amount)}`), h('button', { class: 'icon-btn', type: 'button', 'aria-label': 'Borrar capital subido', style: { color: 'var(--error)' }, onclick: () => removePurchase(id, p) }, icon('delete'))))
        : h('p', { class: 'small muted' }, 'Todavía no has subido capital.'),
      h('div', { class: 'row' }, bigButton('Subir capital', () => purchaseDialog(c.category), { small: true }), bigButton('Cambiar capital', () => poolDialog(c.category), { small: true, outline: true })),
    );
  }

  function render() {
    if (!shop.ready) return clear(host, h('div', { class: 'spinner' }));
    const r = report();
    clear(
      host,
      h(
        'div',
        { class: 'card step' },
        h('div', { class: 'step-title' }, 'Capital (Case y Protectores)'),
        h('div', { class: 'ov-total' }, h('span', null, 'Capital total'), h('b', { class: 'price-big' }, money(r.totals.capital))),
        h('p', { class: 'small muted' }, 'Es la suma del capital de cada categoría. Lo que se vende en Ventas del día no lo baja: solo cambia cuando pones o subes capital.'),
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
      h('main', { class: 'content' }, host),
    ),
    update: render,
  };
}
