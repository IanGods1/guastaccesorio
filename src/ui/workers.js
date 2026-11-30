// Trabajadores con usuario y contraseña propios (solo administrador): agregar, cambiar contraseña,
// desactivar y eliminar. Cada uno entra con su usuario y su contraseña, y sus ventas llevan su nombre.
import { h, clear, icon, appBar, bigButton, emptyState, openDialog, toast, confirmDialog } from './dom.js';
import { normalizeUsername, validateUsername, MIN_USER } from '../core/workers.js';
import { MIN_PASSWORD_LENGTH } from '../auth.js';

export function WorkersScreen(app) {
  const shop = app.shop;
  const host = h('div', { class: 'stack' });

  const say = (res) => toast(res.message, 6000);

  function addDialog() {
    const name = h('input', { class: 'input', placeholder: 'Ej. Ana López', autocapitalize: 'words', 'aria-label': 'Trabajador' });
    const user = h('input', { class: 'input', placeholder: 'Ej. ana', autocapitalize: 'none', autocorrect: 'off', spellcheck: 'false', 'aria-label': 'Usuario del trabajador' });
    const hint = h('p', { class: 'small muted' }, `Solo letras, números, punto o guion (mínimo ${MIN_USER}).`);
    const pw = h('input', { class: 'input', type: 'text', placeholder: `Mínimo ${MIN_PASSWORD_LENGTH} caracteres`, autocapitalize: 'none', autocorrect: 'off', spellcheck: 'false', 'aria-label': 'Contraseña del trabajador' });
    const error = h('p', { class: 'error-text' });
    name.addEventListener('input', () => {
      if (!user.dataset.touched) user.value = normalizeUsername(name.value.split(' ')[0]);
    });
    user.addEventListener('input', () => {
      user.dataset.touched = '1';
      hint.textContent = user.value ? `Entrará con el usuario: ${normalizeUsername(user.value)}` : `Solo letras, números, punto o guion (mínimo ${MIN_USER}).`;
    });
    openDialog({
      title: 'Agregar trabajador',
      body: [
        h('label', { class: 'field' }, h('span', { class: 'field-label' }, 'Nombre'), name),
        h('label', { class: 'field' }, h('span', { class: 'field-label' }, 'Usuario'), user, hint),
        h('label', { class: 'field' }, h('span', { class: 'field-label' }, 'Contraseña'), pw, h('p', { class: 'small muted' }, 'La ves aquí para pasársela al trabajador. Él entra con su usuario y esta contraseña.')),
        error,
      ],
      actions: [
        { label: 'Cancelar' },
        {
          label: 'Agregar',
          onClick: async (close) => {
            error.textContent = '';
            const res = await app.auth.addWorker({ name: name.value, username: user.value, password: pw.value });
            if (!res.ok) return void (error.textContent = res.message);
            close();
            say(res);
          },
        },
      ],
    });
    setTimeout(() => name.focus(), 60);
  }

  function passwordDialog(id, w) {
    const pw = h('input', { class: 'input', type: 'text', placeholder: `Mínimo ${MIN_PASSWORD_LENGTH} caracteres`, autocapitalize: 'none', autocorrect: 'off', spellcheck: 'false', 'aria-label': 'Contraseña nueva' });
    const error = h('p', { class: 'error-text' });
    openDialog({
      title: `Nueva contraseña de ${w.name}`,
      body: [h('p', { class: 'small muted' }, 'Se cerrará su sesión en sus teléfonos y tendrá que entrar con la contraseña nueva.'), pw, error],
      actions: [
        { label: 'Cancelar' },
        {
          label: 'Cambiar',
          onClick: async (close) => {
            const res = await app.auth.changeNamedWorkerPassword(id, pw.value);
            if (!res.ok) return void (error.textContent = res.message);
            close();
            say(res);
          },
        },
      ],
    });
    setTimeout(() => pw.focus(), 60);
  }

  async function toggle(id, w) {
    if (w.active) {
      const ok = await confirmDialog({ title: 'Desactivar trabajador', text: `${w.name} ya no podrá entrar y se cerrará su sesión. Sus ventas anotadas se conservan.`, confirmText: 'Desactivar' });
      if (!ok) return;
    }
    say(await app.auth.setWorkerActive(id, !w.active));
  }

  async function remove(id, w) {
    const ok = await confirmDialog({ title: 'Eliminar trabajador', text: `¿Eliminar a ${w.name}? No podrá volver a entrar. Sus ventas anotadas se conservan.`, confirmText: 'Eliminar' });
    if (ok) say(await app.auth.removeWorker(id));
  }

  function render() {
    const entries = Object.entries(shop.workers).sort((a, b) => a[1].name.localeCompare(b[1].name, 'es'));
    clear(
      host,
      h('p', { class: 'muted small' }, 'Cada trabajador entra con su usuario y su contraseña, y sus ventas llevan su nombre. La contraseña general de trabajadores (en Configuración) sigue funcionando para quien no tenga usuario.'),
      entries.length
        ? entries.map(([id, w]) =>
            h(
              'div',
              { class: 'card step' },
              h('div', { class: 'row' }, h('div', { class: 'grow' }, h('b', { class: 'li-title' }, w.name), h('div', { class: 'small muted' }, `Usuario: ${id}`)), h('span', { class: `stock ${w.active ? 'ok' : 'out'}` }, w.active ? 'Activo' : 'Desactivado')),
              h('div', { class: 'row' }, bigButton('Cambiar contraseña', () => passwordDialog(id, w), { small: true, outline: true }), bigButton(w.active ? 'Desactivar' : 'Activar', () => toggle(id, w), { small: true, outline: true })),
              bigButton('Eliminar', () => remove(id, w), { small: true, outline: true, danger: true }),
            ),
          )
        : emptyState('Todavía no hay trabajadores con usuario', 'Agrega el primero con el botón de abajo.'),
      bigButton('Agregar trabajador', addDialog, { icon: 'add' }),
    );
  }

  render();
  return { el: h('div', { class: 'screen' }, appBar({ title: 'Trabajadores', subtitle: 'Usuario y contraseña de cada uno', onBack: () => app.router.back('/') }), h('main', { class: 'content' }, host)), update: render };
}
