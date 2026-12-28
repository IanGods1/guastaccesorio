// Prueba de "Hacer inventario": buscar, sumar, resultado, WhatsApp y escaneo con la cámara (cámara simulada).
// Uso:  npm run build:test && NODE_PATH=$(npm root -g) node e2e/count.cjs [carpeta-de-capturas]   (necesita ffmpeg)
const { chromium } = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path'), os = require('os'), assert = require('assert/strict');
const { execFileSync } = require('child_process');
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
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'count-'));

async function setup(page, url) {
  await page.goto(url);
  const pw = page.locator('input[type=password]');
  for (let i = 0; i < 4; i++) await pw.nth(i).fill(i < 2 ? 'admin-secreta' : 'trabajo-123');
  await page.getByRole('button', { name: 'Crear contraseñas' }).click();
  await page.getByText('¿Qué modelo buscas?').waitFor();
  await page.evaluate(async () => {
    const s = window.__app.shop;
    await s.saveProduct({ name: 'Cargador', price: 50, category: 'Cargadores', barcode: '2000000000022', initialStock: 19 });
    await s.saveProduct({ name: 'Ventilador', price: 120, category: 'Otros', barcode: '2000000000039', initialStock: 5 });
    await s.saveProduct({ name: 'Gorra', price: 35, initialStock: 3 });
  });
}

(async () => {
  await new Promise((r) => server.listen(0, r));
  const url = `http://localhost:${server.address().port}/`;

  // 1) Se dibuja la etiqueta del cargador y se convierte en el "video" de la cámara simulada
  const b0 = await chromium.launch();
  const p0 = await b0.newPage({ viewport: { width: 390, height: 844 } });
  await setup(p0, url);
  await p0.evaluate(() => localStorage.setItem('gc_label_size', '60x40'));
  await p0.goto(url + '#/labels');
  await p0.locator('canvas').first().waitFor();
  const dataUrl = await p0.evaluate(() => [...document.querySelectorAll('canvas')].map((c) => c.toDataURL('image/png'))[0]);
  await b0.close();
  const png = path.join(tmp, 'etiqueta.png');
  fs.writeFileSync(png, Buffer.from(dataUrl.split(',')[1], 'base64'));
  const mjpeg = path.join(tmp, 'camara.y4m');
  execFileSync('ffmpeg', ['-v', 'error', '-y', '-loop', '1', '-i', png, '-t', '4', '-r', '10', '-vf', 'scale=640:480:force_original_aspect_ratio=decrease,pad=640:480:(ow-iw)/2:(oh-ih)/2:white', '-pix_fmt', 'yuv420p', '-f', 'yuv4mpegpipe', mjpeg]);

  // 2) La prueba, con la cámara simulada
  const browser = await chromium.launch({ args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', `--use-file-for-fake-video-capture=${mjpeg}`] });
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, permissions: ['camera', 'clipboard-read', 'clipboard-write'] });
  const page = await context.newPage();
  const errs = [];
  page.on('pageerror', (e) => errs.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); if (m.type() === 'warning') console.log('WARN', m.text()); });
  const shot = async (n) => shots && (await page.waitForTimeout(450), page.screenshot({ path: path.join(shots, `inventario-${n}.png`) }));
  const btn = (n, o) => page.getByRole('button', { name: n, ...o });
  const text = (t, o) => page.getByText(t, o);
  await page.addInitScript(() => { window.__opened = []; window.open = (u) => (window.__opened.push(u), null); });
  await setup(page, url);

  const stocks = () => page.evaluate(() => { const s = window.__app.shop; const st = {}; for (const m of Object.values(s.moves)) st[m.productId] = (st[m.productId] ?? 0) + (m.kind === 'sale' ? -m.qty : m.qty); return Object.values(s.products).map((p) => [p.name, st[p.id]]).sort(); });
  const before = await stocks();

  await btn('Hacer inventario').click();
  await text('Esta lista es solo para hacer el inventario').waitFor();
  assert.ok(await btn('Escanear').count());
  await shot('1-inicio');
  log('"Hacer inventario" es una lista aparte: producto, cuántos hay y costo');

  const product = page.getByLabel('Producto');
  const qty = page.getByLabel('Cuántos hay', { exact: true });
  const cost = page.getByLabel('Costo', { exact: true });
  const addItem = async (n, q, c) => { await product.fill(n); await qty.fill(String(q)); await cost.fill(String(c)); await btn('Agregar a la lista').click(); };
  assert.equal(await product.inputValue(), 'Case'); // el producto empieza en Case
  await qty.fill('5');
  await cost.fill('20');
  await btn('Agregar a la lista').click(); // sin tocar el producto: se agrega Case
  await text('Case: +5 a Q20.00 = Q100.00. Total de Case: 5 = Q100.00').waitFor(); // confirma lo agregado y el total exacto
  assert.equal(await product.inputValue(), 'Case'); // y vuelve a quedar en Case
  await product.fill(''); // vacío: también se toma como Case
  await qty.fill('3');
  await cost.fill('22');
  await btn('Agregar a la lista').click();
  await text('Case: +3 a Q22.00 = Q66.00. Total de Case: 8 = Q166.00').waitFor(); // el mismo nombre: se suma (5 + 3 = 8)
  log('el producto empieza en "Case" y, si se deja vacío, se agrega como Case');
  // Botones rápidos: un toque pone el producto sin escribirlo; el campo sigue para escribir a mano.
  for (const n of ['Gorras', 'Audio', 'Vidrios', 'Cargadores', 'Cables']) {
    await btn(n, { exact: true }).click();
    assert.equal(await product.inputValue(), n);
    assert.equal(await btn(n, { exact: true }).getAttribute('aria-pressed'), 'true');
  }
  await btn('Case', { exact: true }).click();
  assert.equal(await product.inputValue(), 'Case');
  log('botones rápidos Case, Vidrios, Audio, Gorras, Cargadores y Cables ponen el producto con un toque');
  await addItem('Funda', 2, 15);
  await text('Tu lista (2 productos · 10 unidades · Q196.00)').waitFor(); // Case: 5 × Q20 + 3 × Q22 = Q166, Funda: Q30
  const totalBox = await page.locator('.total-card').innerText(); // el total de todo, al final de la lista
  assert.match(totalBox, /Total del inventario/);
  assert.match(totalBox, /2 productos · 10 unidades/);
  assert.match(totalBox, /Q196\.00/);
  assert.ok((await page.locator('.count-list').boundingBox()).y < (await page.locator('.total-card').boundingBox()).y, 'el total va debajo de la lista');
  const times = await page.locator('.count-list .tm').allInnerTexts();
  assert.ok(times.length >= 2 && times.every((t) => /\d\d:\d\d/.test(t)), 'cada producto muestra la hora en que se agregó: ' + times);
  // La lista muestra UNA LÍNEA por cada cantidad agregada (cantidad × costo), no un solo total
  const lines = page.locator('.count-list .list-item');
  assert.equal(await lines.count(), 3, 'una línea por cada vez que se agregó (Case 5, Case 3, Funda 2)');
  await page.locator('.list-item', { hasText: '5 × Q20.00 = Q100.00' }).waitFor();
  await page.locator('.list-item', { hasText: '3 × Q22.00 = Q66.00' }).waitFor();
  await page.locator('.list-item', { hasText: '2 × Q15.00 = Q30.00' }).waitFor();
  // corregir solo una línea: Case 3 a Q22 -> 4 a Q22, y volver a dejarla
  await page.locator('.list-item', { hasText: '3 × Q22.00 = Q66.00' }).click();
  await page.getByLabel('Cantidad de esta línea').fill('4');
  await btn('Guardar').click();
  await text('Tu lista (2 productos · 11 unidades · Q218.00)').waitFor();
  await page.locator('.list-item', { hasText: '4 × Q22.00 = Q88.00' }).click();
  await page.getByLabel('Cantidad de esta línea').fill('3');
  await btn('Guardar').click();
  await text('Tu lista (2 productos · 10 unidades · Q196.00)').waitFor();
  // desde una línea se agrega otra pieza que se olvidó (sin cantidad = 1)
  await page.locator('.list-item', { hasText: '5 × Q20.00 = Q100.00' }).click();
  await page.getByLabel('Costo de otra pieza').fill('25');
  await btn('Agregar otra pieza').click();
  await page.locator('.list-item', { hasText: '1 × Q25.00 = Q25.00' }).waitFor();
  await text('Tu lista (2 productos · 11 unidades · Q221.00)').waitFor();
  await page.locator('.list-item', { hasText: '1 × Q25.00 = Q25.00' }).click();
  await btn('Borrar esta línea').click();
  await btn('Borrar', { exact: true }).click();
  await text('Tu lista (2 productos · 10 unidades · Q196.00)').waitFor();
  await page.locator('.list-item', { hasText: '5 × Q20.00 = Q100.00' }).click();
  await btn('Ver y editar todo este producto').click(); // el detalle de todo el producto
  await page.locator('.add-row', { hasText: '+5 a Q20.00 = Q100.00' }).waitFor(); // cada cantidad con su hora y su costo
  await page.locator('.add-row', { hasText: '+3 a Q22.00 = Q66.00' }).waitFor();
  assert.match(await page.locator('.add-row .tm').first().innerText(), /\d\d:\d\d/);
  await shot('2c-editar');
  await btn('Cancelar').click();
  log('cada producto muestra la hora y el minuto en que se agregó, y el detalle muestra cada cantidad con su hora');
  await shot('2-lista');
  log('se escribe el producto, cuántos hay y el costo; sube a la lista y lo del mismo nombre se suma (5 + 3 = 8; cada cantidad con su costo: Q166)');

  // Los productos de la tienda solo ayudan a rellenar (por nombre o por precio)
  await product.fill('carg');
  await page.locator('.results').getByText('Cargador', { exact: true }).click();
  assert.equal(await product.inputValue(), 'Cargador');
  await qty.fill('4');
  await btn('Agregar a la lista').click();
  await text('Cargador: 4 en la lista').waitFor();
  await product.fill('120');
  await page.locator('.results').getByText('Ventilador', { exact: true }).waitFor();
  await product.fill('');
  log('al escribir sugiere productos de la tienda (por nombre o precio) solo para rellenar');

  // La cámara suma 1 al producto de la tienda con ese código
  await btn('Escanear').click();
  await text(/Cargador · 5/).waitFor({ timeout: 30000 });
  await shot('3-camara');
  await btn('Listo').click();
  await text(/Tu lista \(3 productos · 15 unidades/).waitFor();
  log('el escáner con la cámara lee el código de barras y suma 1');

  // Corregir un renglón
  await page.locator('.list-item', { hasText: '2 × Q15.00 = Q30.00' }).click();
  await btn('Ver y editar todo este producto').click();
  await page.getByLabel('Cantidad exacta').fill('4');
  await btn('Guardar').click();
  await text(/Tu lista \(3 productos · 17 unidades/).waitFor();

  // Resultado y WhatsApp
  await btn('Terminar y ver el resultado').click();
  await text('Resultado del inventario').waitFor();
  assert.match(await page.locator('.total-card').innerText(), /Total del inventario[\s\S]*Q/); // y el total también al final del resultado
  assert.equal(await btn(/Ajustar existencias|Registrar los/).count(), 0); // no toca el inventario de la tienda
  await shot('4-resultado');
  await page.getByLabel('Número de WhatsApp').fill('+502 5555 1234');
  await btn('Enviar por WhatsApp').click();
  const opened = await page.evaluate(() => window.__opened);
  assert.equal(opened.length, 1);
  assert.match(opened[0], /^https:\/\/wa\.me\/50255551234\?text=/);
  const msg = decodeURIComponent(opened[0].split('?text=')[1]);
  assert.match(msg, /Productos: 3 · Unidades: 17 · Total: \*Q/);
  assert.match(msg, /• Case: \*8\* = Q166 \(Q20×5 \+ Q22×3\)/);
  assert.match(msg, /• Funda: \*4\* × Q15 = Q60/);
  assert.match(msg, /• Cargador: \*5\*/);
  log('el resultado se envía por WhatsApp con cada producto, cuántos hay, el costo y el total');

  // Nada cambió en el inventario de la tienda
  assert.deepEqual(await stocks(), before);
  log('el inventario de la tienda no cambió (no se guardó nada ahí)');

  // El conteo se guarda aunque se cierre la app o se reinicie el teléfono
  await page.reload();
  await text('Tu lista (3 productos · 17 unidades').waitFor();
  await text('Sigues con tu inventario').waitFor();
  log('el conteo queda guardado en el teléfono');
  // Aunque se pierda la copia de localStorage (cierre brusco de la app), la segunda copia (IndexedDB) lo recupera
  await page.evaluate(() => {
    localStorage.removeItem('gc_count_v1');
    localStorage.removeItem('gc_count_v1_bak');
    const orig = Storage.prototype.setItem; // simula que la copia de localStorage no alcanzó a escribirse
    Storage.prototype.setItem = function (k, v) { return String(k).startsWith('gc_count') ? undefined : orig.call(this, k, v); };
  });
  await page.reload();
  await text('Tu lista (3 productos · 17 unidades').waitFor();
  await text('Se recuperó tu inventario guardado').waitFor();
  log('si se pierde la copia principal, el inventario se recupera de la copia duradera (IndexedDB)');
  await btn('Empezar de cero').click();
  await btn('Borrar', { exact: true }).click();
  await text('Tu lista está vacía').waitFor();

  // También lo usa el trabajador
  await page.evaluate(() => { const c = localStorage.getItem('mem_cloud_v1'); localStorage.clear(); localStorage.setItem('mem_cloud_v1', c); });
  await page.goto(url);
  await page.reload();
  await page.locator('input[type=password]').fill('trabajo-123');
  await btn('Entrar').click();
  await text('¿Qué modelo buscas?').waitFor();
  await btn('Hacer inventario').click();
  await text('Esta lista es solo para hacer el inventario').waitFor();
  assert.ok(await btn('Escanear').count());
  await product.fill('Gorra azul');
  await qty.fill('6');
  await cost.fill('25');
  await btn('Agregar a la lista').click();
  await text('Gorra azul: +6 a Q25.00 = Q150.00. Total de Gorra azul: 6 = Q150.00').waitFor();
  await product.fill('Funda nueva'); // solo el costo, sin cantidad: cuenta como 1
  await qty.fill('0');
  await cost.fill('18');
  await btn('Agregar a la lista').click();
  await text('Funda nueva: +1 a Q18.00 = Q18.00. Total de Funda nueva: 1 = Q18.00').waitFor();
  // Agregar otro costo a ese producto desde el detalle, sin poner cantidad: cuenta como 1 pieza
  await page.locator('.list-item', { hasText: 'Funda nueva' }).first().click();
  await btn('Ver y editar todo este producto').click();
  const dlgTop = await page.locator('.dialog').boundingBox();
  assert.ok(dlgTop.y < 300, 'la ventana de editar sale arriba, no abajo (y=' + dlgTop.y + ')');
  await page.getByLabel('Costo nuevo', { exact: true }).fill('20');
  await text('Quedaría: 2 piezas = Q38.00 (se suman 1 × Q20.00 = Q20.00)').waitFor(); // ve cómo quedaría antes de agregar
  await btn('Agregar costo nuevo').click();
  await text('Funda nueva: +1 a Q20.00').waitFor();
  await page.locator('.list-item', { hasText: '1 × Q18.00 = Q18.00' }).waitFor(); await page.locator('.list-item', { hasText: '1 × Q20.00 = Q20.00' }).waitFor(); await page.locator('.total-card', { hasText: 'Q' }).waitFor();
  // Borrar solo una cantidad que no estaba bien (+1 a Q20) desde el detalle: el resto se queda
  await page.locator('.list-item', { hasText: 'Funda nueva' }).first().click();
  await btn('Ver y editar todo este producto').click();
  await page.getByRole('button', { name: 'Borrar +1 a Q20.00' }).click();
  await text('Se resta del total de Funda nueva').waitFor();
  await btn('Borrar', { exact: true }).click();
  await text('Cantidad borrada').waitFor();
  await page.locator('.add-row', { hasText: '+1 a Q18.00' }).waitFor(); // se vuelve a abrir con lo que quedó
  assert.equal(await page.locator('.add-row').count(), 1);
  await btn('Cancelar').click();
  await page.locator('.list-item', { hasText: 'Funda nueva' }).waitFor();
  assert.ok(!(await page.locator('.list-item', { hasText: 'Funda nueva' }).innerText()).includes('Q20.00'));
  // se vuelve a agregar para seguir con el resto de la prueba
  await page.locator('.list-item', { hasText: 'Funda nueva' }).first().click();
  await btn('Ver y editar todo este producto').click();
  await page.getByLabel('Costo nuevo', { exact: true }).fill('20');
  await btn('Agregar costo nuevo').click();
  await page.locator('.list-item', { hasText: '1 × Q18.00 = Q18.00' }).waitFor(); await page.locator('.list-item', { hasText: '1 × Q20.00 = Q20.00' }).waitFor(); await page.locator('.total-card', { hasText: 'Q' }).waitFor();
  log('el trabajador puede borrar una cantidad que no estaba bien (el resto se queda) y quitar un producto de su lista');
  log('en el detalle de un producto se agrega otro costo sin poner cantidad (cuenta como 1) y la ventana sale arriba');
  await qty.fill('0'); // ni cantidad ni costo: no agrega nada
  await cost.fill('');
  await btn('Agregar a la lista').click();
  await text('Escribe cuántos hay, o solo el costo').waitFor();
  log('con solo el costo (sin cantidad) se agrega 1 pieza; sin cantidad ni costo no se agrega nada');
  await product.fill('carg');
  await page.locator('.results').getByText('Cargador', { exact: true }).click();
  assert.equal(await cost.inputValue(), ''); // el costo de la tienda no llega al trabajador
  await qty.fill('2');
  await cost.fill('30');
  await btn('Agregar a la lista').click();
  await btn('Terminar y ver el resultado').click();
  await text('Resultado del inventario').waitFor();
  await btn('Enviar por WhatsApp').click();
  const opened2 = await page.evaluate(() => window.__opened);
  const msg2 = decodeURIComponent(opened2.at(-1).split('?text=')[1]);
  assert.match(msg2, /Gorra azul: \*6\* × Q25 = Q150/);
  assert.match(msg2, /Funda nueva: \*2\* = Q38 \(Q18×1 \+ Q20×1\)/);
  assert.deepEqual(await stocks(), before); // y tampoco toca el inventario de la tienda
  log('el trabajador también puede hacer inventario (lista, resultado y WhatsApp) sin tocar la tienda');

  // Solo el ÚLTIMO TOTAL se sube a la nube (no las líneas) y se conserva aunque el trabajador borre todo
  await page.waitForTimeout(1200);
  const cloudTot = () => page.evaluate(() => Object.values(window.__app.backend.cloud.inventory_totals ?? {}).filter((d) => d.who === 'Trabajador'));
  let tot = await cloudTot();
  assert.equal(tot.length, 1);
  assert.deepEqual(Object.keys(tot[0]).sort(), ['at', 'products', 'units', 'value', 'who']); // solo totales, ninguna línea
  assert.equal(tot[0].units, 10); // Gorra 6 + Funda 2 + Cargador 2
  assert.equal(tot[0].value, 248);
  await btn('Empezar un inventario nuevo').click();
  await btn('Empezar de cero').click();
  await text('Tu lista está vacía').waitFor();
  await page.waitForTimeout(1200);
  tot = await cloudTot();
  assert.equal(tot[0].units, 10, 'si el trabajador borra todo, en la nube queda el último total');
  log('el último total (solo totales) se sube a la nube en cada cambio y se conserva aunque el trabajador borre todo');

  assert.deepEqual(errs, [], errs.join('\n'));
  log('sin errores en la consola\n\nTODO BIEN');
  await browser.close();
  server.close();
})().catch((e) => { console.error('\nFALLÓ:', e.message); server.close(); process.exit(1); });
