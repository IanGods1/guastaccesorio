// Prueba de Capital (bolsas por categoría, compras, código de costo en letras) con la nube simulada.
// Uso:  npm run build:test && NODE_PATH=$(npm root -g) node e2e/capital.cjs [carpeta-de-capturas]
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
  const shot = async (n) => shots && (await page.waitForTimeout(450), page.screenshot({ path: path.join(shots, `capital-${n}.png`) }));
  const btn = (n, o) => page.getByRole('button', { name: n, ...o });
  const text = (t, o) => page.getByText(t, o);

  await page.goto(url);
  const pw = page.locator('input[type=password]');
  for (let i = 0; i < 4; i++) await pw.nth(i).fill(i < 2 ? 'admin-secreta' : 'trabajo-123');
  await btn('Crear contraseñas').click();
  await text('¿Qué modelo buscas?').waitFor();
  await page.evaluate(async () => {
    const s = window.__app.shop;
    await s.saveProduct({ name: 'Protector 9D', price: 20, category: 'Protectores', cost: 7 });
    await s.saveProduct({ name: 'Cargador', price: 50, category: 'Cargadores', cost: 30, initialStock: 20 });
  });

  // Código de costo en letras (30 = ES) y escribir el costo con letras
  await btn('Inventario', { exact: true }).click();
  await text(/costo ES/).waitFor();
  await text('Cargador', { exact: true }).click();
  await page.getByLabel('Precio de costo').fill('NS');
  await text('Ese código es Q80.').waitFor();
  await page.getByLabel('Precio de costo').fill('45');
  await text('Código de costo: XI').waitFor();
  await btn('Guardar').click();
  await text(/costo XI/).waitFor();
  await text('Cargador', { exact: true }).click();
  await page.getByLabel('Precio de costo').fill('ES');
  await btn('Guardar').click();
  await text(/costo ES/).waitFor();
  const stored = await page.evaluate(() => Object.values(window.__app.backend.cloud.costs).map((c) => c.cost).sort((a, b) => a - b));
  assert.deepEqual(stored, [7, 30]);
  log('el costo se muestra y se escribe con la clave SUMEXICANO (30 = ES, 45 = XI, NS = 80); el número queda solo para el administrador');
  await page.goBack();

  // Capital (solo Case/Protectores, "por capital")
  await page.evaluate(async () => { await window.__app.shop.saveProduct({ name: 'Case', price: 70, category: 'Protectores' }); });
  await btn('Capital').click();
  await text('Todavía no hay capital').waitFor();
  await btn('Agregar una categoría por capital').click();
  await page.getByLabel('Categoría').selectOption('Protectores');
  await page.getByLabel('Capital que tienes hoy').fill('20000');
  await btn('Guardar').click();
  await page.locator('.card', { hasText: 'Protectores' }).getByText('Q20,000.00').first().waitFor();
  assert.equal(await text('Cargadores').count(), 0); // lo de por productos no entra aquí
  log('la bolsa de Protectores se crea con el capital que tienes hoy (20,000) y solo aparecen las categorías por capital');

  // Subir capital: compra de 3,000
  await btn('Subir capital').click();
  await page.getByLabel('Monto de la compra').fill('3000');
  await btn('Subir capital', { exact: true }).last().click();
  await page.locator('.card', { hasText: 'Protectores' }).getByText('Q23,000.00').first().waitFor();
  log('"Subir capital" suma una compra de Q3,000 (23,000)');

  // Vender un Case: se pide el costo en letras de la pieza
  await page.goto(url + '#/sales');
  const pick = async (q, n) => { await page.getByLabel('Buscar producto').fill(q); await page.locator('.results').getByText(n, { exact: true }).click(); };
  const sell = async (qty, price, code) => {
    await pick('case', 'Case');
    await page.getByLabel('Cantidad').fill(String(qty));
    await page.getByLabel('Precio de cada uno').fill(String(price));
    if (code !== null) await page.getByLabel('Costo en letras').fill(code);
    await btn('Anotar venta').click();
  };
  await sell(5, 70, '');
  await text('Escribe el costo en letras que trae la pieza').waitFor();
  await page.getByLabel('Costo en letras').fill('ZZ');
  await btn('Anotar venta').click();
  await text('Ese costo en letras no es válido').waitFor();
  await page.getByLabel('Costo en letras').fill('ui'); // se convierte a mayúsculas
  await btn('Anotar venta').click();
  await text('Costo: UI').waitFor();
  await btn('Sí, anotar').click();
  await text('5 × Case', { exact: true }).waitFor();
  await text(/costo UI/).first().waitFor();
  await sell(3, 40, 'MI');
  await btn('Sí, anotar').click();
  await text('3 × Case', { exact: true }).waitFor();
  const coded = await page.evaluate(() => Object.values(window.__app.backend.cloud.moves).filter((m) => m.kind === 'sale').map((m) => [m.qty, m.price, m.costCode]).sort());
  assert.deepEqual(coded, [[3, 40, 'MI'], [5, 70, 'UI']]);
  log('al vender un Case se escribe el costo en letras (UI) y el precio al que se vendió; queda guardado con la venta');

  // El capital baja por el costo (5 × Q15 + 3 × Q25 = Q150), no por lo cobrado
  await page.goto(url + '#/capital');
  await page.locator('.card', { hasText: 'Protectores' }).getByText('Q22,850.00').first().waitFor();
  await text('Q470.00').first().waitFor(); // dinero que entró: 350 + 120
  await text('Q320.00').first().waitFor(); // ganancia: 470 − 150
  await text('UI').first().waitFor();
  await page.locator('.list-item', { hasText: 'UI' }).getByText('costo Q75.00').waitFor();
  await page.locator('.list-item', { hasText: 'MI' }).getByText('costo Q75.00').waitFor();
  await shot('1-capital');
  log('el capital queda en 22,850 (23,000 − 150 de costo); se ve lo vendido por costo en letras, el dinero que entró y la ganancia');

  // El trabajador vende un Case con su costo en letras y no ve Capital
  await page.evaluate(() => { const c = localStorage.getItem('mem_cloud_v1'); localStorage.clear(); localStorage.setItem('mem_cloud_v1', c); });
  await page.goto(url);
  await page.reload();
  await page.locator('input[type=password]').fill('trabajo-123');
  await btn('Entrar').click();
  await text('¿Qué modelo buscas?').waitFor();
  assert.equal(await btn('Capital').count(), 0);
  await btn('Ventas del día').click();
  await btn('Caja 2 · Carros eléctricos').click();
  await btn('Sí, Caja 2').click();
  await pick('case', 'Case');
  await page.getByLabel('Precio de cada uno').fill('100');
  await page.getByLabel('Costo en letras').fill('AS');
  await btn('Anotar venta').click();
  await btn('Sí, anotar').click();
  await text('1 × Case', { exact: true }).first().waitFor();
  const w = await page.evaluate(() => Object.values(window.__app.backend.cloud.moves).filter((m) => m.by === 'worker').map((m) => [m.caja, m.costCode]));
  assert.deepEqual(w, [['2', 'AS']]);
  await page.goto(url + '#/capital');
  await page.reload();
  await text('¿Qué modelo buscas?').waitFor(); // la pantalla no existe para el trabajador
  log('el trabajador vende con el costo en letras y no tiene Capital');

  assert.deepEqual(errs, [], errs.join('\n'));
  log('sin errores en la consola\n\nTODO BIEN');
  await browser.close();
  server.close();
})().catch((e) => { console.error('\nFALLÓ:', e.message); server.close(); process.exit(1); });
