// Prueba de ventas, inventario y cierre de caja (administrador y trabajador) con la nube simulada.
// Uso:  npm run build:test && NODE_PATH=$(npm root -g) node e2e/shop.cjs [carpeta-de-capturas]
const { chromium } = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path'), assert = require('assert/strict');
const root = path.join(__dirname, '..', 'dist-test');
const shots = process.argv[2];
if (shots) fs.mkdirSync(shots, { recursive: true });
const mime = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json' };
const server = http.createServer((q, r) => {
  const u = q.url.split('?')[0];
  const f = path.join(root, u === '/' ? 'index.html' : u);
  fs.readFile(f, (e, d) => (e ? r.writeHead(404).end() : r.writeHead(200, { 'content-type': mime[path.extname(f)] || 'application/octet-stream' }).end(d)));
});
const log = (m) => console.log(`  ✓ ${m}`);
(async () => {
  await new Promise((r) => server.listen(0, r));
  const url = `http://localhost:${server.address().port}/`;
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  const errs = [];
  page.on('pageerror', (e) => errs.push(e.message));
  page.on('console', (m) => m.type() === 'error' && errs.push(m.text()));
  const shot = async (n) => shots && (await page.waitForTimeout(450), page.screenshot({ path: path.join(shots, `ventas-${n}.png`) }));
  const btn = (n, o) => page.getByRole('button', { name: n, ...o });
  const text = (t, o) => page.getByText(t, o);
  const pickProduct = async (q, name) => {
    await page.getByLabel('Buscar producto').fill(q);
    await page.locator('.results').getByText(name, { exact: true }).click();
  };
  const cloud = () => page.evaluate(() => window.__app.backend.cloud);

  // --- Administrador: crea contraseñas y productos
  await page.goto(url);
  const pw = page.locator('input[type=password]');
  for (let i = 0; i < 4; i++) await pw.nth(i).fill(i < 2 ? 'admin-secreta' : 'trabajo-123');
  await btn('Crear contraseñas').click();
  await text('¿Qué modelo buscas?').waitFor();
  await btn('Inventario', { exact: true }).click();
  await text('Todavía no hay productos').waitFor();
  for (const [name, price, stock] of [['Ventilador', '120', '20'], ['Cargador', '50', '20']]) {
    await btn('Agregar producto').click();
    await page.getByPlaceholder('ej. Ventilador').fill(name);
    await page.getByPlaceholder('ej. 120 o 49.50').fill(price);
    if (name === 'Ventilador') {
      await page.getByPlaceholder('ej. 80, o en letras: NS').fill('80');
      await page.getByPlaceholder('ej. 100 (lo más bajo que se da)').fill('100');
    }
    await page.getByPlaceholder('ej. 20').fill(stock);
    await btn('Guardar').click();
    await text(name, { exact: true }).waitFor();
  }
  // Categorías: una de la lista y una nueva
  await text('Cargador', { exact: true }).click();
  await page.getByLabel('Categoría').selectOption('Cargadores');
  await btn('Guardar').click();
  await text('Cargadores · Q50.00').waitFor();
  await text('Ventilador', { exact: true }).click();
  await page.getByLabel('Categoría').selectOption({ label: 'Otra categoría…' });
  await page.getByPlaceholder('Escribe la categoría nueva').fill('Ventiladores');
  await btn('Guardar').click();
  await text('Ventiladores · Q120.00').waitFor();
  await btn('Ventiladores', { exact: true }).click();
  assert.equal(await text('Cargador', { exact: true }).count(), 0);
  await btn('Todas', { exact: true }).click();
  await page.getByLabel('Buscar en el inventario').or(page.getByPlaceholder('Buscar en el inventario')).first().fill('50');
  await text('Cargador', { exact: true }).waitFor(); // buscar por precio
  await page.getByLabel('Buscar en el inventario').fill('');
  log('categorías (de la lista y nuevas), filtro por categoría y búsqueda por precio en el inventario');
  await text('20 en existencia').first().waitFor();
  await shot('1-inventario-admin');
  assert.equal(Object.keys((await cloud()).products).length, 2);
  log('el administrador agrega productos con precio y existencias');

  // Códigos de barras únicos y automáticos
  const prods = Object.values((await cloud()).products);
  const codes = prods.map((p) => p.barcode);
  assert.ok(codes.every((c) => /^2\d{12}$/.test(c)) && new Set(codes).size === 2);
  assert.deepEqual(Object.keys((await cloud()).barcodes).sort(), [...codes].sort());
  await text('Ventilador', { exact: true }).click();
  await page.getByLabel('Código de barras (único)').or(page.locator('input[inputmode=numeric]').nth(1)).first();
  const bcInput = page.locator('.dialog input[placeholder="Se genera solo"]');
  await bcInput.fill(prods.find((p) => p.name === 'Cargador').barcode);
  await btn('Guardar').click();
  await text('Ese código ya lo tiene "Cargador"').waitFor();
  await btn('Cancelar').click();
  await shot('1b-codigos');
  log('cada producto recibe un código único y no deja repetirlo');

  // Etiquetas
  await btn('Etiquetas para imprimir').click();
  await text('Compartir / guardar imagen').first().waitFor();
  assert.equal(await page.locator('canvas').count(), 2);
  await shot('1c-etiquetas');
  log('las etiquetas se dibujan con su código de barras');
  await page.goBack();


  // --- Trabajador
  await page.goto(url + '#/settings');
  await btn('Cerrar sesión').first().click();
  await page.locator('.dialog').getByRole('button', { name: 'Cerrar sesión' }).click();
  await page.locator('input[type=password]').fill('trabajo-123');
  await btn('Entrar').click();
  await text('¿Qué modelo buscas?').waitFor();
  assert.equal(await btn('Agregar producto').count(), 0);
  await btn('Ventas del día').click();
  // Cada trabajador usa una sola caja: la elige la primera vez y queda fija
  await text('¿En qué caja trabajas con este teléfono?').waitFor();
  await btn('Caja 1 · Accesorios').click();
  await btn('Sí, Caja 1').click();
  await text('Anotar una venta · Caja 1').waitFor();
  await text('Este teléfono vende en la Caja 1').waitFor();
  assert.equal(await btn(/^Caja 2/).count(), 0); // no puede pasarse a la otra caja
  log('el trabajador elige su caja la primera vez y queda fija en ese teléfono');
  const searchBox = page.getByLabel('Buscar producto');
  await searchBox.fill('zzz');
  await btn('Vender sin registrar').waitFor(); // sin resultados: se puede vender igual, sin registrarlo
  await searchBox.fill('50'); // por precio
  await page.locator('.results').getByText('Cargador', { exact: true }).waitFor();
  await searchBox.fill('120');
  await page.locator('.results').getByText('Ventilador', { exact: true }).waitFor();
  log('en Ventas se busca por nombre y por precio; cada caja muestra su nombre');
  await searchBox.fill('0000000000000');
  await searchBox.press('Enter');
  await text('No hay productos con').first().waitFor();
  await searchBox.fill(prods.find((p) => p.name === 'Cargador').barcode);
  await searchBox.press('Enter'); // lector de códigos
  await text('Cargadores · Q50.00 · quedan 20').waitFor();
  assert.equal(await page.getByLabel('Precio de cada uno').inputValue(), '50');
  await page.getByRole('button', { name: 'Cambiar', exact: true }).click();
  log('un código escaneado elige el producto');
  await pickProduct('ventil', 'Ventilador');
  assert.equal(await page.getByLabel('Precio de cada uno').inputValue(), '120');
  await btn('Anotar venta').click();
  await text('1 × Ventilador a Q120.00 = Q120.00').waitFor();
  await btn('Sí, anotar').click();
  await text('1 × Ventilador', { exact: true }).waitFor();
  await pickProduct('ventil', 'Ventilador');
  await page.getByLabel('Cantidad').fill('2');
  await page.getByLabel('Precio de cada uno').fill('45');
  await btn('Anotar venta').click();
  await text('por debajo de lo más bajo que se puede dar (Q100.00)').waitFor(); // avisa si baja del precio para dar
  await btn('Sí, anotar').click();
  await text('2 × Ventilador', { exact: true }).waitFor();
  await text('Q210.00').first().waitFor();
  await shot('2-caja1');
  const moves = Object.values((await cloud()).moves).filter((m) => m.kind === 'sale');
  assert.equal(moves.length, 2);
  assert.ok(moves.every((m) => m.caja === '1' && m.by === 'worker'));
  assert.equal(await page.locator('[aria-label="Borrar venta"]').count(), 0); // el trabajador no puede borrar
  log('el trabajador anota ventas (con confirmación) y no puede borrarlas');

  // Cantidad mayor al inventario: avisa
  await pickProduct('ventil', 'Ventilador');
  await page.getByLabel('Cantidad').fill('30');
  await btn('Anotar venta').click();
  await text('solo hay 17').waitFor();
  await btn('Cancelar').click();
  log('avisa si se quiere vender más de lo que hay');

  // Venta de algo SIN registrar (solo en la venta del día) y venta rápida de Case (con costo en letras, para el capital)
  await page.getByLabel('Buscar producto').fill('Funda rara');
  await btn('Vender sin registrar').click();
  await text('Sin registrar · solo se ve en la venta del día').waitFor();
  await page.getByLabel('Precio de cada uno').fill('15');
  await btn('Anotar venta').click();
  await text('1 × Funda rara a Q15.00 = Q15.00').waitFor();
  await btn('Sí, anotar').click();
  await text('1 × Funda rara', { exact: true }).waitFor();
  await btn('Vender Case').click();
  await page.getByLabel('Precio de cada uno').fill('30');
  await btn('Anotar venta').click();
  await page.waitForTimeout(500);
  assert.equal(await page.locator('.dialog').count(), 0); // sin el costo en letras no pide confirmar: el Case siempre lleva el costo
  await page.getByLabel('Costo en letras').fill('UI');
  await btn('Anotar venta').click();
  await text('1 × Case a Q30.00 = Q30.00').waitFor();
  await btn('Sí, anotar').click();
  await text('1 × Case', { exact: true }).waitFor();
  const extra = Object.values((await cloud()).moves).filter((m) => m.kind === 'sale' && m.productId.startsWith('libre:'));
  assert.deepEqual(extra.map((m) => [m.productId, m.productName, m.costCode ?? null]).sort(), [['libre:case', 'Case', 'UI'], ['libre:funda-rara', 'Funda rara', null]]);
  log('si el producto no está registrado se vende igual (solo en la venta del día) y "Case" se vende rápido con su costo en letras');

  // Cierre del día con fondo
  await btn('Guardar la cuenta de la Caja 1').click();
  await page.getByLabel('Fondo que dejas en la caja').fill('abc');
  await btn('Guardar cuenta', { exact: true }).click();
  await text('Escribe el fondo').waitFor();
  await page.getByLabel('Fondo que dejas en la caja').fill('300');
  await btn('Guardar cuenta', { exact: true }).click();
  await text('Cuenta de la Caja 1 guardada ✓').waitFor();
  assert.equal(await btn('Anotar venta').count(), 0);
  assert.equal(await btn('Reabrir esta cuenta (quedar libre otra vez)').count(), 0);
  await shot('3-cerrada');
  const closing = Object.values((await cloud()).closings)[0];
  assert.deepEqual([closing.caja, closing.fondo, closing.sold, closing.by], ['1', 300, 255, 'worker']);
  log('cierra el día con el fondo y la caja queda bloqueada');

  // Este teléfono no puede vender en la Caja 2; solo el administrador cambia la caja del teléfono
  assert.equal(await text('Anotar una venta · Caja 2').count(), 0);
  await btn('Cambiar caja').click();
  await page.getByLabel('Contraseña de administrador').fill('mala-clave');
  await btn('Continuar').click();
  await text('Contraseña incorrecta.').waitFor();
  await page.getByLabel('Contraseña de administrador').fill('admin-secreta');
  await btn('Continuar').click();
  await text('¿En qué caja trabajas con este teléfono?').waitFor();
  await btn('Caja 2 · Carros eléctricos').click();
  await btn('Sí, Caja 2').click();
  await text('Anotar una venta · Caja 2').waitFor();
  log('solo el administrador (con su contraseña) cambia la caja de un teléfono');
  await pickProduct('carga', 'Cargador');
  await page.getByLabel('Cantidad').fill('1');
  await btn('Anotar venta').click();
  await btn('Sí, anotar').click();
  await text('1 × Cargador', { exact: true }).first().waitFor();
  await text('Fondo Q300.00 · guardada ✓').waitFor();
  // Abajo salen las ventas de las DOS cajas
  await text('Ventas del día de las dos cajas').waitFor();
  assert.equal(await page.locator('.both-head').count(), 2);
  await text('Cuenta guardada ✓ · fondo Q300.00 · ya está en el Historial').waitFor();
  assert.ok(!(await page.locator('.both-head').nth(0).locator('xpath=..').innerText()).includes('2 × Ventilador')); // la cuenta guardada sale del apartado de ventas
  assert.ok((await page.locator('.both-head').nth(1).locator('xpath=..').innerText()).includes('1 × Cargador'));
  await shot('3b-dos-cajas');
  log('la cuenta guardada deja limpia su caja y abajo se ven las dos cajas');

  // Historial: lo guardado aparece ahí (el trabajador solo mira)
  await btn('Ver el historial de cuentas').click();
  await text('Historial de cuentas').first().waitFor();
  await page.locator('.section-title.big', { hasText: 'Hoy' }).waitFor();
  await text('2 × Ventilador').first().waitFor();
  await text('Cuenta guardada ✓ · fondo Q300.00').first().waitFor();
  assert.equal(await page.locator('[aria-label="Borrar venta"]').count(), 0);
  assert.equal(await btn(/Reabrir/).count(), 0);
  await shot('3c-historial');
  await btn(/Día anterior/).click();
  await page.locator('.section-title.big', { hasText: 'Ayer' }).waitFor();
  await text('No hay ventas ese día').waitFor();
  await page.goBack();
  log('el Historial muestra las cuentas guardadas por día y el trabajador no puede borrar ni reabrir');
  log('la Caja 2 sigue abierta y ve el cierre de la Caja 1');

  // Inventario del trabajador: solo lectura, con lo vendido
  await page.goto(url + '#/inventory');
  await text('19 en existencia').waitFor();
  await text('17 en existencia').waitFor();
  assert.equal(await btn('Agregar producto').count(), 0);
  await shot('4-inventario-trabajador');
  log('el inventario baja con las ventas (19 y 17) y es de solo lectura para el trabajador');

  // Pantalla de precios (para decir "a cómo sale")
  await page.goto(url + '#/prices');
  await text('Ventilador', { exact: true }).waitFor();
  await text('Q120.00').waitFor();
  await text('Para dar: Q100.00').waitFor(); // el trabajador ve el precio para dar
  await text('Costo NS').waitFor(); // ve el costo en código de letras (80 = NS)
  assert.equal(await text(/Costo Q/).count(), 0); // pero no el número
  assert.equal(await text(/gana/).count(), 0);
  await page.getByLabel('Buscar precio').fill('50');
  await text('Cargador', { exact: true }).waitFor();
  assert.equal(await text('Ventilador', { exact: true }).count(), 0);
  await page.getByLabel('Buscar precio').fill('');
  await btn('Ventiladores', { exact: true }).click();
  assert.equal(await text('Cargador', { exact: true }).count(), 0);
  await shot('4b-precios');
  log('Precios: se busca por nombre, precio o categoría');

  // --- Administrador revisa y corrige
  // otro teléfono: se conserva solo la "nube" simulada
  await page.evaluate(() => { const c = localStorage.getItem('mem_cloud_v1'); localStorage.clear(); localStorage.setItem('mem_cloud_v1', c); });
  await page.goto(url);
  await page.reload();
  const adminPw = page.locator('input[type=password]');
  await adminPw.fill('admin-secreta');
  await btn('Entrar').click();
  await text('¿Qué modelo buscas?').waitFor();
  await btn('Ventas del día').click();
  await text('Total vendido').waitFor();
  await text('Q305.00').first().waitFor();
  await text('Lo que se vendió (las dos cajas)').waitFor();
  await text('Ganancia aproximada').waitFor(); // el administrador ve su ganancia (venta − costo)
  await page.goto(url + '#/prices');
  await text('Costo NS · gana Q40.00').waitFor();
  await shot('5-admin');

  // Historial como administrador: puede borrar una venta y reabrir (liberar) una cuenta guardada
  await page.goto(url + '#/history');
  await text('Cuenta guardada ✓ · fondo Q300.00').first().waitFor();
  assert.ok((await page.locator('[aria-label="Borrar venta"]').count()) >= 2);
  await btn(/Reabrir esta cuenta/).click();
  await btn('Reabrir', { exact: true }).click();
  await text('Sin guardar').first().waitFor();
  assert.equal(Object.keys((await cloud()).closings).length, 0);
  await page.locator('[aria-label="Borrar venta"]').first().click();
  await btn('Borrar', { exact: true }).click();
  await page.waitForTimeout(300);
  assert.equal(Object.values((await cloud()).moves).filter((m) => m.kind === 'sale').length, 4);
  log('el administrador puede borrar una venta y reabrir una cuenta (queda libre otra vez) desde el Historial');

  assert.deepEqual(errs, [], errs.join('\n'));
  log('sin errores en la consola\n\nTODO BIEN');
  await browser.close();
  server.close();
})().catch((e) => { console.error('\nFALLÓ:', e.message); server.close(); process.exit(1); });
