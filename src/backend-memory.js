// "Firebase de mentira" que vive en el navegador: solo para pruebas automáticas
// (build de pruebas, nunca se incluye en la versión publicada).
// Imita las reglas reales: el administrador escribe; el trabajador solo lee con la clave vigente.
const KEY = 'mem_cloud_v1';

const err = (kind, message = kind) => Object.assign(new Error(message), { kind });

export const newCloud = () => ({ config: null, workerToken: null, adminPassword: null, models: {}, groups: {}, products: {}, moves: {}, closings: {}, sessions: {}, workers: {}, privateWorkers: {} });

export class MemoryBackend {
  /**
   * Sin argumentos: la "nube" se guarda en el navegador (pruebas con el navegador).
   * Con `sharedCloud`: varios "teléfonos" comparten la misma nube en memoria (pruebas automáticas).
   */
  constructor(sharedCloud = null) {
    this.persist = !sharedCloud;
    const saved = this.persist ? localStorage.getItem(KEY) : null;
    this.cloud = sharedCloud ?? (saved ? JSON.parse(saved) : newCloud());
    this.user = this.persist ? JSON.parse(localStorage.getItem('mem_user') ?? 'null') : null; // {kind:'admin'|'worker', uid}
    if (sharedCloud) (sharedCloud.peers ??= []).push(this);
    this.dataListeners = new Set();
    this.configListeners = new Set();
    this.offline = false;
    this.writes = [];
  }

  save() {
    if (!this.persist) return;
    localStorage.setItem(KEY, JSON.stringify(this.cloud));
    localStorage.setItem('mem_user', JSON.stringify(this.user));
  }

  async ready() {}
  get uid() {
    return this.user?.uid ?? null;
  }

  isAdminSignedIn() {
    return this.user?.kind === 'admin';
  }
  isWorkerSignedIn() {
    return this.user?.kind === 'worker';
  }
  get adminPassword() {
    return this.cloud.adminPassword;
  }

  needOnline() {
    if (this.offline) throw err('no-connection');
  }

  async getConfig() {
    this.needOnline();
    return this.cloud.config ? { ...this.cloud.config } : null;
  }

  listenConfig(cb) {
    this.configListeners.add(cb);
    return () => this.configListeners.delete(cb);
  }

  notifyConfig() {
    if (this.cloud.config) for (const cb of [...this.configListeners]) cb({ ...this.cloud.config });
    for (const other of this.cloud.peers ?? []) if (other !== this && other.cloud.config) for (const cb of [...other.configListeners]) cb({ ...other.cloud.config });
  }

  async createOrSignInAdmin(pw) {
    this.needOnline();
    if (this.adminPassword && this.adminPassword !== pw) throw err('wrong-password');
    this.cloud.adminPassword = pw;
    this.user = { kind: 'admin', uid: 'admin' };
    this.save();
  }

  async signInAdmin(pw) {
    this.needOnline();
    if (this.adminPassword !== pw) throw err('wrong-password');
    this.user = { kind: 'admin', uid: 'admin' };
    this.save();
  }

  async isAdminPassword(pw) {
    return this.adminPassword === pw;
  }

  async verifyAdminPassword(pw) {
    this.needOnline();
    return this.adminPassword === pw;
  }

  async changeAdminPassword(current, next) {
    this.needOnline();
    if (this.adminPassword !== current) throw err('wrong-password');
    this.cloud.adminPassword = next;
    this.save();
  }

  async writeInitialConfig(token, salt, iterations) {
    this.needOnline();
    this.cloud.workerToken = token;
    this.cloud.config = { workerVersion: 1, workerSalt: salt, iterations };
    this.save();
  }

  async changeWorkerPassword(token, salt, iterations) {
    if (this.offline) return false;
    this.cloud.workerToken = token;
    this.cloud.config = { workerVersion: (this.cloud.config?.workerVersion ?? 1) + 1, workerSalt: salt, iterations };
    this.save();
    this.notifyConfig();
    this.notifyData(); // los trabajadores con la clave vieja dejan de poder leer
    return true;
  }

  async getWorkerToken() {
    this.needOnline();
    return this.cloud.workerToken;
  }

  /** ¿La sesión guardada sirve? (general: la clave actual; con usuario: clave igual y cuenta activa). */
  sessionOk(s) {
    if (s == null) return false;
    if (typeof s === 'string') return s === this.cloud.workerToken;
    return this.cloud.privateWorkers?.[s.worker]?.token === s.token && this.cloud.workers?.[s.worker]?.active === true;
  }

  async startWorkerSession(token, workerId = null) {
    this.needOnline();
    if (workerId) {
      if (!this.sessionOk({ worker: workerId, token })) throw err('permission-denied');
    } else if (token !== this.cloud.workerToken) throw err('permission-denied');
    const uid = this.user?.kind === 'worker' ? this.user.uid : `w${Math.random().toString(36).slice(2)}`;
    this.cloud.sessions[uid] = workerId ? { token, worker: workerId } : token;
    this.user = { kind: 'worker', uid };
    this.save();
  }

  // ---- Trabajadores con usuario
  async getWorker(id) {
    this.needOnline();
    return this.cloud.workers[id] ? structuredClone(this.cloud.workers[id]) : null;
  }

  listenWorker(id, cb) {
    this.workerListeners ??= new Set();
    const l = { id, cb };
    this.workerListeners.add(l);
    return () => this.workerListeners.delete(l);
  }

  notifyWorkers() {
    for (const b of [this, ...(this.cloud.peers ?? [])]) for (const l of [...(b.workerListeners ?? [])]) l.cb(this.cloud.workers[l.id] ? structuredClone(this.cloud.workers[l.id]) : null);
    this.notifyData();
  }

  async saveWorker(id, publicDoc, token) {
    this.needOnline();
    if (!this.isAdminSignedIn()) throw err('permission-denied');
    this.cloud.workers[id] = structuredClone(publicDoc);
    this.cloud.privateWorkers[id] = { token };
    this.save();
    this.notifyWorkers();
  }

  async getPrivateWorkerToken(id) {
    this.needOnline();
    if (!this.isAdminSignedIn()) throw err('permission-denied');
    return this.cloud.privateWorkers[id]?.token ?? null;
  }

  async deleteWorker(id) {
    this.needOnline();
    if (!this.isAdminSignedIn()) throw err('permission-denied');
    delete this.cloud.workers[id];
    delete this.cloud.privateWorkers[id];
    this.save();
    this.notifyWorkers();
  }

  async signOut() {
    this.user = null;
    this.save();
  }

  canRead() {
    if (this.user?.kind === 'admin') return true;
    if (this.user?.kind === 'worker') return this.sessionOk(this.cloud.sessions[this.user.uid]);
    return false;
  }

  listen({ onModels, onGroups, onProducts, onMoves, onClosings, onCosts, onCapitals, onPurchases, onWorkers, onTotals, onError }) {
    const l = { onModels, onGroups, onProducts, onMoves, onClosings, onCosts, onCapitals, onPurchases, onWorkers, onTotals, onError };
    this.dataListeners.add(l);
    queueMicrotask(() => this.notifyOne(l));
    return () => this.dataListeners.delete(l);
  }

  notifyOne(l) {
    if (!this.canRead()) return l.onError(err('permission-denied'));
    for (const [cb, col] of [[l.onModels, 'models'], [l.onGroups, 'groups'], [l.onProducts, 'products'], [l.onMoves, 'moves'], [l.onClosings, 'closings'], [l.onCosts, 'costs'], [l.onCapitals, 'capital'], [l.onPurchases, 'purchases'], [l.onWorkers, 'workers'], [l.onTotals, 'inventory_totals']]) {
      if (['costs', 'capital', 'purchases', 'workers', 'inventory_totals'].includes(col) && !this.isAdminSignedIn()) continue; // solo los lee el administrador
      if (cb) cb(structuredClone(this.cloud[col] ?? {}));
    }
  }

  notifyData() {
    for (const l of [...this.dataListeners]) this.notifyOne(l);
    for (const other of this.cloud.peers ?? []) if (other !== this) for (const l of [...other.dataListeners]) other.notifyOne(l);
  }

  /** Imita las reglas de Firestore: el trabajador solo puede ANOTAR ventas y CERRAR el día (nunca editar ni borrar). */
  allowed(w) {
    if (w.col === 'barcodes' && w.doc !== null && w.id in (this.cloud.barcodes ?? {})) return false; // el código ya existe: la nube lo rechaza
    if (this.isAdminSignedIn()) return true;
    if (!this.canRead() || this.user?.kind !== 'worker') return false;
    const col = this.cloud[w.col] ?? {};
    const d = w.doc;
    if (w.col === 'inventory_totals') {
      return d !== null && w.id === this.user.uid && Object.keys(d).every((k) => ['who', 'products', 'units', 'value', 'at'].includes(k)) && typeof d.who === 'string' && d.who.length <= 40 && Number.isInteger(d.products) && d.products >= 0 && Number.isInteger(d.units) && d.units >= 0 && typeof d.value === 'number' && d.value >= 0 && Number.isInteger(d.at);
    }
    if (d === null || w.id in col) return false; // no borra ni edita
    if (w.col === 'moves') {
      const keys = ['productId', 'productName', 'kind', 'qty', 'price', 'caja', 'day', 'by', 'at', 'costCode', 'worker', 'workerName'];
      const sess = this.cloud.sessions[this.user.uid];
      const myWorker = typeof sess === 'object' && sess ? sess.worker : '';
      return Object.keys(d).every((k) => keys.includes(k)) && (d.worker === undefined || d.worker === myWorker) && (d.workerName === undefined || (typeof d.workerName === 'string' && d.workerName.length <= 40)) && (d.costCode === undefined || (typeof d.costCode === 'string' && /^[A-Za-z.]{1,12}$/.test(d.costCode))) && d.kind === 'sale' && d.by === 'worker' && Number.isInteger(d.qty) && d.qty > 0 && d.qty <= 1000 && typeof d.price === 'number' && d.price >= 0 && ['1', '2'].includes(d.caja) && typeof d.day === 'string' && d.day.length === 10 && !((`${d.day}_${d.caja}`) in (this.cloud.closings ?? {}));
    }
    if (w.col === 'closings') {
      const keys = ['day', 'caja', 'fondo', 'sold', 'count', 'by', 'at', 'worker', 'workerName'];
      const sess2 = this.cloud.sessions[this.user.uid];
      const myWorker2 = typeof sess2 === 'object' && sess2 ? sess2.worker : '';
      return Object.keys(d).every((k) => keys.includes(k)) && (d.worker === undefined || d.worker === myWorker2) && w.id === `${d.day}_${d.caja}` && typeof d.fondo === 'number' && d.fondo >= 0 && d.by === 'worker';
    }
    return false;
  }

  async commit(writes) {
    if (!writes.every((w) => this.allowed(w))) throw err('permission-denied');
    for (const w of writes) {
      this.writes.push(w);
      this.cloud[w.col] ??= {};
      if (w.doc === null) delete this.cloud[w.col][w.id];
      else this.cloud[w.col][w.id] = structuredClone(w.doc);
    }
    this.save();
    this.notifyData();
  }
}
