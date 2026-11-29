// Firestore simulado para el módulo de Aportes: documentos sueltos y la colección "aportes" en vivo.
// Datos iniciales opcionales: window.__aportesInicial = { 'config': {...}, '2025': {...} } (antes de cargar la página).
export * from './real-firebase-firestore.js';
const C = 'artifacts/comunicaciones-app/public/data/', AP = C + 'aportes';
const store = window.__store = {
  [C + 'config/semana']: { titulo: 'Semana del 1 al 7', dias: ['Martes', 'Jueves', 'Domingo'], roles: [{ rol: 'Cámaras', icono: 'fa-video', personas: ['', '', ''], ids: ['', '', ''] }], notas: [] },
  [C + 'config/equipo']: { miembros: [{ id: 'm1', nombre: 'Ana', activo: true, skills: ['Cámaras'] }] }
};
Object.entries(window.__aportesInicial || {}).forEach(([id, d]) => { store[AP + '/' + id] = d; });
const copia = (v) => v === undefined ? undefined : JSON.parse(JSON.stringify(v));
const snap = (path) => ({ id: path.split('/').pop(), exists: () => !!store[path], data: () => copia(store[path]), metadata: { fromCache: false, hasPendingWrites: false } });
const subs = [];   // [ruta, tipo, cb]
const snapCol = (path) => {
  const docs = Object.keys(store).filter(p => p.startsWith(path + '/') && !p.slice(path.length + 1).includes('/')).sort().map(snap);
  return { docs, size: docs.length, empty: !docs.length, forEach: (f) => docs.forEach(f), metadata: { fromCache: false, hasPendingWrites: false } };
};
const avisar = (p) => subs.forEach(([r, t, cb]) => { if (t === 'document' && r === p) cb(snap(p)); if (t === 'collection' && p.startsWith(r + '/')) cb(snapCol(r)); });
window.__emit = (path, data) => { store[path] = data; avisar(path); };
export function onSnapshot(ref, a, b) {
  const cb = typeof a === 'function' ? a : b;
  const sub = [ref.path, ref.type, cb]; subs.push(sub);
  setTimeout(() => cb(ref.type === 'collection' ? snapCol(ref.path) : snap(ref.path)), 50);
  return () => { const i = subs.indexOf(sub); if (i >= 0) subs.splice(i, 1); };
}
window.__transacciones = 0;
export async function runTransaction(db, fn) {
  const sets = [];
  const r = await fn({ get: async (ref) => snap(ref.path), set: (ref, data, o) => sets.push([ref.path, copia(data), o]) });
  for (const [p, d, o] of sets) store[p] = o && o.merge ? { ...(store[p] || {}), ...d } : d;
  window.__transacciones++;
  sets.forEach(([p]) => avisar(p));
  return r;
}
