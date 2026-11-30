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

  // Capital
  await btn('Capital').click();
  await text('Capital de la tienda').waitFor();
  await page.locator('.card', { hasText: 'Cargadores' }).getByText('Q600.00').first().waitFor();
  await btn('Agregar una categoría por capital').click();
  await page.getByLabel('Categoría').selectOption('Protectores');
  await page.getByLabel('Capital que tienes hoy').fill('20000');
  await page.getByLabel('Porcentaje de costo').fill('35');
  await btn('Guardar').click();
  await page.locator('.card', { hasText: 'Protectores' }).getByText('Q20,000.00').first().waitFor();
  await text('Por capital').first().waitFor();
  await text('Q20,600.00').first().waitFor(); // capital total = 20000 + 600
  log('el capital total suma las bolsas por capital y las existencias × costo (20,000 + 600)');

  // Compra de 700 en protectores
  await page.locator('.card', { hasText: 'Protectores' }).getByRole('button', { name: 'Anotar compra' }).click();
  await page.getByLabel('Monto de la compra').fill('700');
  await btn('Anotar compra', { exact: true }).last().click();
  await page.locator('.card', { hasText: 'Protectores' }).getByText('Q20,700.00').first().waitFor();
  log('una compra de Q700 sube el capital de la bolsa a 20,700');

  // Se vende: 100 protectores a Q20 (costo 7 → 700) y 1 cargador a Q50
  await page.evaluate(async () => {
    const s = window.__app.shop;
    const day = new Date();
    const d = `${day.getFullYear()}-${String(day.getMonth() + 1).padStart(2, '0')}-${String(day.getDate()).padStart(2, '0')}`;
    const prot = Object.values(s.products).find((p) => p.name === 'Protector 9D');
    const carg = Object.values(s.products).find((p) => p.name === 'Cargador');
    await s.recordSale({ product: prot, qty: 100, price: 20, caja: '1', day: d, by: 'admin' });
    await s.recordSale({ product: carg, qty: 1, price: 50, caja: '1', day: d, by: 'admin' });
  });
  await page.locator('.card', { hasText: 'Protectores' }).getByText('Q20,000.00').first().waitFor(); // 20,700 − 700
  await page.locator('.card', { hasText: 'Cargadores' }).getByText('Q570.00').first().waitFor(); // 19 × 30
  await text('Q2,050.00').first().waitFor(); // ventas del mes: 2000 + 50
  await shot('1-capital');
  log('al vender, la bolsa baja por el COSTO de lo vendido (no por el precio) y las ventas suman aparte');

  // Compra de un producto por piezas: 10 piezas por Q320 → costo promedio
  await page.goBack();
  await btn('Inventario', { exact: true }).click();
  await text('Cargador', { exact: true }).click();
  await btn('Anotar compra de este producto').click();
  await page.getByLabel('Piezas que llegaron').fill('10');
  await page.getByLabel('Total pagado').fill('320');
  await text(/Costo por pieza: Q30\.69/).waitFor();
  await btn('Anotar compra', { exact: true }).last().click();
  await text('Compra anotada. Costo por pieza: Q30.69').waitFor();
  const stock = await page.evaluate(() => { const s = window.__app.shop; const c = Object.values(s.products).find((p) => p.name === 'Cargador'); return [Object.values(s.moves).filter((m) => m.productId === c.id).reduce((t, m) => t + (m.kind === 'sale' ? -m.qty : m.qty), 0), s.costOf(c.id), c.costCode]; });
  assert.deepEqual(stock, [29, 30.69, 'ES.CO']);
  log('una compra por piezas suma existencias, actualiza el costo con el promedio (30.69 = ES.CO) y anota la compra');

  // Productos por capital no cuentan piezas
  await page.goto(url + '#/sales');
  await page.getByLabel('Buscar producto').fill('protec');
  await page.locator('.results').getByText('Protector 9D', { exact: true }).waitFor();
  assert.equal(await page.locator('.results').getByText(/quedan/).count(), 1 - 1); // sin "quedan" en los de la bolsa
  log('los productos de una categoría por capital no muestran piezas');

  // El trabajador no ve Capital pero sí el código de costo
  await page.evaluate(() => { const c = localStorage.getItem('mem_cloud_v1'); localStorage.clear(); localStorage.setItem('mem_cloud_v1', c); });
  await page.goto(url);
  await page.reload();
  await page.locator('input[type=password]').fill('trabajo-123');
  await btn('Entrar').click();
  await text('¿Qué modelo buscas?').waitFor();
  assert.equal(await btn('Capital').count(), 0);
  await page.goto(url + '#/capital');
  await page.reload();
  await text('¿Qué modelo buscas?').waitFor(); // la pantalla no existe para el trabajador
  await page.goto(url + '#/prices');
  await text('Costo ES.CO').waitFor();
  assert.equal(await text(/Costo Q|gana/).count(), 0);
  log('el trabajador no tiene Capital, y ve el costo solo en letras');

  assert.deepEqual(errs, [], errs.join('\n'));
  log('sin errores en la consola\n\nTODO BIEN');
  await browser.close();
  server.close();
})().catch((e) => { console.error('\nFALLÓ:', e.message); server.close(); process.exit(1); });
