// Prueba de trabajadores con usuario y contraseña: crear, entrar, vender con su nombre y desactivar.
// Uso:  npm run build:test && NODE_PATH=$(npm root -g) node e2e/workers.cjs [carpeta-de-capturas]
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
  const shot = async (n) => shots && (await page.waitForTimeout(450), page.screenshot({ path: path.join(shots, `trabajadores-${n}.png`) }));
  const btn = (n, o) => page.getByRole('button', { name: n, ...o });
  const text = (t, o) => page.getByText(t, o);
  const newPhone = async () => {
    await page.evaluate(() => { const c = localStorage.getItem('mem_cloud_v1'); localStorage.clear(); localStorage.setItem('mem_cloud_v1', c); });
    await page.goto(url);
    await page.reload();
  };

  // Administrador
  await page.goto(url);
  const pw = page.locator('input[type=password]');
  for (let i = 0; i < 4; i++) await pw.nth(i).fill(i < 2 ? 'admin-secreta' : 'trabajo-123');
  await btn('Crear contraseñas').click();
  await text('¿Qué modelo buscas?').waitFor();
  await page.evaluate(async () => { await window.__app.shop.saveProduct({ name: 'Cargador', price: 50, cost: 30, initialStock: 10 }); });
  await btn('Trabajadores', { exact: true }).click();
  await text('Todavía no hay trabajadores con usuario').waitFor();
  await btn('Agregar trabajador').click();
  await page.getByLabel('Trabajador', { exact: true }).fill('Ana López');
  assert.equal(await page.getByLabel('Usuario del trabajador').inputValue(), 'ana'); // el usuario se propone solo
  await page.getByLabel('Contraseña del trabajador').fill('123');
  await btn('Agregar', { exact: true }).click();
  await text('al menos 6 caracteres').waitFor();
  await page.getByLabel('Contraseña del trabajador').fill('ana-clave1');
  await btn('Agregar', { exact: true }).click();
  await text('Usuario: ana').first().waitFor();
  await text('Activo').waitFor();
  await shot('1-lista');
  log('el administrador agrega un trabajador con nombre, usuario y contraseña');

  // Ese trabajador entra con su usuario
  await newPhone();
  await text('Usuario', { exact: true }).waitFor();
  await page.locator('input[type=password]').fill('mala-clave');
  await page.getByLabel('Usuario', { exact: true }).fill('ana');
  await btn('Entrar').click();
  await text('Usuario o contraseña incorrectos').waitFor();
  await page.locator('input[type=password]').fill('ana-clave1');
  await btn('Entrar').click();
  await text('¿Qué modelo buscas?').waitFor();
  assert.equal(await btn('Trabajadores', { exact: true }).count(), 0); // no administra trabajadores
  await btn('Ventas del día').click();
  await btn('Caja 1 · Accesorios').click();
  await btn('Sí, Caja 1').click();
  await page.getByLabel('Buscar producto').fill('carg');
  await page.locator('.results').getByText('Cargador', { exact: true }).click();
  await btn('Anotar venta').click();
  await btn('Sí, anotar').click();
  await text(/· Ana López/).first().waitFor();
  const sale = await page.evaluate(() => Object.values(window.__app.backend.cloud.moves).filter((m) => m.kind === 'sale').map((m) => [m.worker, m.workerName]));
  assert.deepEqual(sale, [['ana', 'Ana López']]);
  await shot('2-venta');
  log('entra con su usuario y su contraseña (la incorrecta se rechaza) y su venta lleva su nombre');

  // El administrador ve quién vendió
  await newPhone();
  await page.locator('input[type=password]').fill('admin-secreta');
  await btn('Entrar').click();
  await text('¿Qué modelo buscas?').waitFor();
  await btn('Historial', { exact: true }).click();
  await text('Por quién vendió').waitFor();
  await text('Ana López').first().waitFor();
  log('el Historial muestra las ventas por trabajador');

  // Desactivar: el trabajador pierde el acceso
  await page.goto(url + '#/workers');
  await btn('Desactivar', { exact: true }).click();
  await btn('Desactivar', { exact: true }).last().click();
  await text('Desactivado').first().waitFor();
  await newPhone();
  await page.locator('input[type=password]').fill('ana-clave1');
  await page.getByLabel('Usuario', { exact: true }).fill('ana');
  await btn('Entrar').click();
  await text('Usuario o contraseña incorrectos').waitFor();
  log('un trabajador desactivado ya no puede entrar');

  assert.deepEqual(errs, [], errs.join('\n'));
  log('sin errores en la consola\n\nTODO BIEN');
  await browser.close();
  server.close();
})().catch((e) => { console.error('\nFALLÓ:', e.message); server.close(); process.exit(1); });
