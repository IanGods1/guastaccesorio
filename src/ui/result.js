// Resultado de un modelo: pestañas Case / Vidrio templado (con las clases Normal, 9D y Privacy).
import { h, clear, icon, appBar, emptyState, noteBox, choiceRow, avatar } from './dom.js';
import { compatibilityFor, othersOf } from '../core/data.js';
import { VARIANTS, VARIANT_LABEL, VARIANT_FULL, TYPE_LABEL } from '../core/variants.js';

const lower1 = (s) => s.charAt(0).toLowerCase() + s.slice(1);

export function ResultScreen(app, modelId) {
  const isAdmin = app.auth.role === 'ADMIN';
  let tab = 'CASE';
  let variantChoice = null; // null = la primera clase que tenga datos

  const root = h('div', { class: 'screen' });

  function render() {
    const { data, ready } = { data: app.store.data, ready: app.store.ready };
    const model = data.models[modelId];
    const compat = compatibilityFor(data, modelId);

    const glassCount = (v) => othersOf(compat.GLASS.filter((g) => g.variant === v)).length;
    const variant = variantChoice ?? VARIANTS.find((v) => glassCount(v) > 0) ?? 'NORMAL';

    const groups = tab === 'GLASS' ? compat.GLASS.filter((g) => g.variant === variant) : compat.CASE;
    const others = othersOf(groups);
    const tabCount = (t) => othersOf(compat[t]).length;

    const tabs = h(
      'div',
      { class: 'tabs', role: 'tablist' },
      ['CASE', 'GLASS'].map((t) =>
        h(
          'button',
          { class: `tab${tab === t ? ' on' : ''}`, type: 'button', role: 'tab', 'aria-selected': String(tab === t), onclick: () => ((tab = t), render()) },
          TYPE_LABEL[t],
          tabCount(t) > 0 ? h('span', { class: 'tab-count' }, tabCount(t)) : null,
        ),
      ),
    );

    let variants = null;
    if (tab === 'GLASS' && ready && model) {
      variants = choiceRow({
        options: VARIANTS.map((v) => ({ value: v, label: VARIANT_LABEL[v] })),
        get: () => variant,
        onSelect: (v) => {
          variantChoice = v;
          render();
        },
        sublabel: (v) => {
          const n = glassCount(v);
          return n === 0 ? 'sin datos' : n === 1 ? '1 modelo' : `${n} modelos`;
        },
      }).el;
    }

    let content;
    if (!ready) content = h('div', { class: 'spinner', 'aria-label': 'Cargando' });
    else if (!model) content = emptyState('Este modelo ya no existe');
    else if (others.length === 0) {
      content = emptyState(
        'Sin compatibilidades registradas',
        tab === 'CASE' ? 'No hay otros modelos que usen el mismo case.' : `No hay otros modelos que usen el mismo ${lower1(VARIANT_FULL[variant])}.`,
      );
    } else {
      content = h(
        'div',
        { class: 'stack' },
        h('div', { class: 'section-title big' }, tab === 'CASE' ? 'El mismo case le queda a:' : `El mismo ${lower1(VARIANT_FULL[variant])} le queda a:`),
        groups
          .filter((g) => g.others.length > 0)
          .map((g) =>
            h(
              'div',
              { class: 'card variant' },
              h(
                'div',
                { class: 'group-head' },
                h('span', { class: 'group-ic' }, icon(tab === 'CASE' ? 'phone' : 'shield', 18)),
                h('div', { class: 'grow' }, g.name),
                isAdmin ? h('button', { class: 'icon-btn', type: 'button', 'aria-label': 'Editar grupo', onclick: () => app.router.go(`/group/${g.id}`) }, icon('edit')) : h('div', { style: { height: '12px' } }),
              ),
              g.others.map((m) =>
                h(
                  'button',
                  { class: 'list-item', type: 'button', onclick: () => app.router.go(`/m/${m.id}`) },
                  avatar(m.brand),
                  h('div', { class: 'grow' }, h('div', { class: 'li-title' }, m.name), h('div', { class: 'li-sub' }, m.brand)),
                  icon('chevron'),
                ),
              ),
              g.note ? noteBox(g.note) : null,
            ),
          ),
      );
    }

    const nCase = tabCount('CASE');
    const nGlass = tabCount('GLASS');
    clear(
      root,
      h(
        'div',
        { class: 'hero-wrap model-hero' },
        appBar({ title: 'Compatibilidad', onBack: () => app.router.back('/'), flat: true }),
        h(
          'div',
          { class: 'model-head' },
          model ? avatar(model.brand, 'xl') : null,
          h('div', { class: 'grow' }, h('h2', null, model?.name ?? 'Modelo'), model?.brand ? h('p', null, model.brand) : null),
        ),
        ready && model
          ? h(
              'div',
              { class: 'hero-pills' },
              h('span', { class: 'pill' }, icon('phone', 16), `${nCase} con el mismo case`),
              h('span', { class: 'pill' }, icon('shield', 16), `${nGlass} con el mismo vidrio`),
            )
          : null,
      ),
      tabs,
      h(
        'main',
        { class: 'content' },
        variants,
        content,
      ),
    );
  }

  render();
  return { el: root, update: render };
}
