// Copia local de productos, movimientos y cierres + escritura. Observable, como Store.
import { nextBarcode } from './barcode.js';
import { encodeCost } from './costcode.js';
import { capitalId, averageCost } from './capital.js';
import { dayString, stockOf } from './shop.js';
import { saleDoc, stockDoc, closingDoc, closingId, newId, parseCajas } from './shop.js';

export class ShopStore {
  constructor(backend) {
    this.backend = backend;
    this.products = {};
    this.moves = {};
    this.closings = {};
    this.costs = {}; // solo el administrador la recibe: { productId: { cost } }
    this.workers = {}; // idem: trabajadores con usuario { usuario: {name, active, version} }
    this.capitals = {}; // idem: categorías por capital { id: {category, initial, since, pct} }
    this.totals = {}; // idem: último total de Hacer inventario de cada teléfono { uid: {who, products, units, value, at} }
    this.purchases = {}; // idem: compras { id: {category, amount, day, ...} }
    this.loaded = { products: false, moves: false, closings: false };
    this.listeners = new Set();
    this.onWriteError = null;
  }

  get ready() {
    return this.loaded.products && this.loaded.moves && this.loaded.closings;
  }

  subscribe(fn) {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  emit() {
    for (const fn of [...this.listeners]) fn();
  }

  setProducts(docs) {
    this.products = Object.fromEntries(Object.entries(docs).map(([id, d]) => [id, { id, name: String(d.name ?? ''), price: Number(d.price ?? 0), cajas: parseCajas(d.cajas), give: Number(d.give) > 0 ? Number(d.give) : 0, costCode: typeof d.costCode === 'string' ? d.costCode : '', pool: d.pool === true, barcode: typeof d.barcode === 'string' ? d.barcode : '', category: typeof d.category === 'string' ? d.category : '' }]));
    this.loaded.products = true;
    this.emit();
  }

  setMoves(docs) {
    this.moves = docs;
    this.loaded.moves = true;
    this.emit();
  }

  setWorkers(docs) {
    this.workers = docs;
    this.emit();
  }

  setTotals(docs) {
    this.totals = docs;
    this.emit();
  }

  /** Sube SOLO el último total del inventario de este teléfono (se sobrescribe; no se sube ninguna línea). */
  saveCountTotal({ who, products, units, value }) {
    const id = this.backend.uid;
    if (!id) return Promise.resolve('sin-sesion');
    // Sin avisos emergentes: devuelve null si se guardó, o el motivo del error (la pantalla lo muestra en una línea pequeña).
    return Promise.resolve(this.backend.commit([{ col: 'inventory_totals', id, doc: { who: String(who || 'Trabajador').slice(0, 40), products, units, value, at: Date.now() } }])).then(() => null, (e) => e?.kind ?? e?.code ?? String(e?.message ?? e)); // eslint-disable-line
  }

  removeCountTotal(id) {
    return this.write([{ col: 'inventory_totals', id, doc: null }]);
  }

  setCapitals(docs) {
    this.capitals = docs;
    this.emit();
  }

  setPurchases(docs) {
    this.purchases = docs;
    this.emit();
  }

  setCosts(docs) {
    this.costs = docs;
    this.emit();
  }

  /** Precio de costo de un producto (0 si no se ha anotado o si no eres administrador). */
  costOf(id) {
    return Number(this.costs[id]?.cost) > 0 ? Number(this.costs[id].cost) : 0;
  }

  setClosings(docs) {
    this.closings = docs;
    this.loaded.closings = true;
    this.emit();
  }

  reset() {
    this.products = {};
    this.moves = {};
    this.closings = {};
    this.costs = {};
    this.capitals = {};
    this.purchases = {};
    this.workers = {};
    this.totals = {};
    this.loaded = { products: false, moves: false, closings: false };
    this.emit();
  }

  /** Productos ordenados por nombre. */
  productList() {
    return Object.values(this.products).sort((a, b) => a.name.localeCompare(b.name, 'es'));
  }

  write(writes) {
    return Promise.resolve(this.backend.commit(writes)).catch((e) => {
      this.onWriteError?.(e);
      throw e;
    });
  }

  // Trabajadores y administrador
  recordSale(args) {
    const id = newId();
    return this.write([{ col: 'moves', id, doc: saleDoc(args) }]);
  }

  closeDay(args) {
    return this.write([{ col: 'closings', id: closingId(args.day, args.caja), doc: closingDoc(args) }]);
  }

  // Solo administrador
  /** Todos los códigos de barras que ya existen. */
  barcodes() {
    return Object.values(this.products).map((p) => p.barcode).filter(Boolean);
  }

  /** Producto que tiene ese código (o undefined). */
  byBarcode(code) {
    return Object.values(this.products).find((p) => p.barcode && p.barcode === code);
  }

  /**
   * Guarda un producto. `barcode` es el código nuevo ('' = sin código). Si cambia, se registra el nuevo en
   * "barcodes" (la nube rechaza un código repetido) y se libera el anterior.
   */
  saveProduct({ id = null, name, price, cajas = ['1', '2'], category = '', give = 0, cost = 0, pool = false, initialStock = 0, barcode = '', by = 'admin' }) {
    const pid = id ?? newId();
    const old = id ? (this.products[id]?.barcode ?? '') : '';
    const writes = [{ col: 'products', id: pid, doc: { name: name.trim(), price, cajas: parseCajas(cajas), ...(category ? { category } : {}), ...(give > 0 ? { give } : {}), ...(cost > 0 ? { costCode: encodeCost(cost) } : {}), ...(pool ? { pool: true } : {}), ...(barcode ? { barcode } : {}) } }];
    // El costo va aparte y solo lo lee el administrador.
    if (cost > 0) writes.push({ col: 'costs', id: pid, doc: { cost } });
    else if (id && this.costs[id]) writes.push({ col: 'costs', id: pid, doc: null });
    if (barcode && barcode !== old) writes.push({ col: 'barcodes', id: barcode, doc: { productId: pid } });
    if (old && old !== barcode) writes.push({ col: 'barcodes', id: old, doc: null });
    if (!id && initialStock > 0) writes.push({ col: 'moves', id: newId(), doc: stockDoc({ product: { id: pid, name: name.trim() }, qty: initialStock, kind: 'in', by }) });
    return this.write(writes);
  }

  addStock(product, qty, by = 'admin') {
    return this.write([{ col: 'moves', id: newId(), doc: stockDoc({ product, qty, kind: qty >= 0 ? 'in' : 'adjust', by }) }]);
  }

  deleteProduct(id) {
    const code = this.products[id]?.barcode;
    return this.write([{ col: 'products', id, doc: null }, ...(this.costs[id] ? [{ col: 'costs', id, doc: null }] : []), ...(code ? [{ col: 'barcodes', id: code, doc: null }] : [])]);
  }

  /** Pone el código de costo (letras) a los productos que tienen costo anotado y todavía no lo tienen. Devuelve cuántos. */
  assignMissingCostCodes() {
    const writes = Object.values(this.products)
      .filter((p) => !p.costCode && this.costOf(p.id) > 0)
      .map((p) => ({ col: 'products', id: p.id, doc: this.productDoc(p, { costCode: encodeCost(this.costOf(p.id)) }) }));
    return writes.length ? this.write(writes).then(() => writes.length) : Promise.resolve(0);
  }

  /** Documento completo de un producto (se guarda entero), con cambios. */
  productDoc(p, changes = {}) {
    const q = { ...p, ...changes };
    return { name: q.name, price: q.price, cajas: q.cajas, ...(q.category ? { category: q.category } : {}), ...(q.give > 0 ? { give: q.give } : {}), ...(q.costCode ? { costCode: q.costCode } : {}), ...(q.pool ? { pool: true } : {}), ...(q.barcode ? { barcode: q.barcode } : {}) };
  }

  // ---------------------------------------------------------------- Capital (solo administrador)

  /**
   * Categoría POR CAPITAL: el capital que tienes hoy (desde hoy se va restando lo que se venda) y, si quieres,
   * el % de costo para las ventas de productos sin costo. También marca sus productos (para no contar piezas).
   */
  saveCapital({ category, initial, pct = 0 }) {
    const id = capitalId(category);
    const writes = [{ col: 'capital', id, doc: { category, mode: 'pool', initial, since: dayString(), ...(pct > 0 ? { pct } : {}) } }];
    for (const p of Object.values(this.products)) if ((p.category || '') === category && !p.pool) writes.push({ col: 'products', id: p.id, doc: this.productDoc(p, { pool: true }) });
    return this.write(writes);
  }

  /** La categoría vuelve a llevarse por productos (existencias × costo). */
  removeCapital(category) {
    const writes = [{ col: 'capital', id: capitalId(category), doc: null }];
    for (const p of Object.values(this.products)) if ((p.category || '') === category && p.pool) writes.push({ col: 'products', id: p.id, doc: this.productDoc(p, { pool: false }) });
    return this.write(writes);
  }

  /** Compra de mercadería de una categoría (suma a su capital si es por capital; cuenta en las compras del mes). */
  addPurchase({ category, amount, note = '', day = dayString(), productId = '', units = 0 }) {
    return this.write([{ col: 'purchases', id: newId(), doc: { category, amount, note, day, at: Date.now(), ...(productId ? { productId } : {}), ...(units ? { units } : {}) } }]);
  }

  deletePurchase(id) {
    return this.write([{ col: 'purchases', id, doc: null }]);
  }

  /**
   * Compra de un producto: llegaron `units` piezas y pagaste `paid` en total. Suma las existencias, actualiza el
   * costo (promedio con lo que ya había) y anota la compra.
   */
  registerProductPurchase(product, units, paid) {
    const stock = stockOf(product.id, this.moves);
    const cost = averageCost({ stock, cost: this.costOf(product.id), units, paid });
    const writes = [
      { col: 'moves', id: newId(), doc: stockDoc({ product, qty: units, kind: 'in', by: 'admin' }) },
      { col: 'products', id: product.id, doc: this.productDoc(product, { costCode: encodeCost(cost) }) },
      { col: 'costs', id: product.id, doc: { cost } },
      { col: 'purchases', id: newId(), doc: { category: product.category || '', amount: paid, note: product.name, day: dayString(), at: Date.now(), productId: product.id, units } },
    ];
    return this.write(writes).then(() => cost);
  }

  /** Cuántos productos todavía no tienen código. */
  missingBarcodes() {
    return Object.values(this.products).filter((p) => !p.barcode);
  }

  /** Le pone un código interno único a cada producto que no tiene. Devuelve cuántos. */
  assignMissingBarcodes() {
    const used = this.barcodes();
    const writes = [];
    for (const p of this.missingBarcodes().sort((a, b) => a.name.localeCompare(b.name, 'es'))) {
      const code = nextBarcode(used);
      used.push(code);
      writes.push({ col: 'products', id: p.id, doc: { name: p.name, price: p.price, cajas: p.cajas, ...(p.category ? { category: p.category } : {}), ...(p.give > 0 ? { give: p.give } : {}), ...(p.costCode ? { costCode: p.costCode } : {}), ...(p.pool ? { pool: true } : {}), barcode: code } });
      writes.push({ col: 'barcodes', id: code, doc: { productId: p.id } });
    }
    return writes.length ? this.write(writes).then(() => writes.length / 2) : Promise.resolve(0);
  }

  deleteMove(id) {
    return this.write([{ col: 'moves', id, doc: null }]);
  }

  reopenDay(day, caja) {
    return this.write([{ col: 'closings', id: closingId(day, caja), doc: null }]);
  }
}
