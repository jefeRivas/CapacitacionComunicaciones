export * from './real-firebase-firestore.js';
const store = window.__store = {
  'artifacts/comunicaciones-app/public/data/config/semana': { titulo: 'Semana del 10 al 16', dias: ['Martes 10', 'Jueves 12', 'Domingo 15'], roles: [{ rol: 'Cámaras', icono: 'fa-video', personas: ['', 'Ana', ''], ids: ['', 'm1', ''] }, { rol: 'Sonido', icono: 'fa-sliders', personas: ['', '', ''], ids: ['', '', ''] }], notas: [{ conIcono: true, texto: 'Llegar 30 minutos antes.' }] },
  'artifacts/comunicaciones-app/public/data/config/equipo': { miembros: [{ id: 'm1', nombre: 'Ana', activo: true, skills: ['Cámaras'], dias: ['martes', 'jueves', 'domingo'] }, { id: 'm2', nombre: 'Luis', activo: true, skills: ['Cámaras', 'Sonido'], dias: ['domingo'] }, { id: 'm3', nombre: 'Pedro', activo: true, skills: ['Cámaras', 'Sonido'] }] }
};
const subs = [];
const snap = (path) => ({ id: path.split('/').pop(), exists: () => !!store[path], data: () => store[path] && JSON.parse(JSON.stringify(store[path])), metadata: { fromCache: false, hasPendingWrites: false } });
export function onSnapshot(ref, a, b, c) {
  const cb = typeof a === 'function' ? a : b;
  if (ref.type === 'document') { subs.push([ref.path, cb]); setTimeout(() => cb(snap(ref.path)), 50); }
  return () => {};
}
export async function runTransaction(db, fn) {
  const sets = [];
  const r = await fn({ get: async (ref) => snap(ref.path), set: (ref, data, o) => sets.push([ref.path, data, o]) });
  for (const [p, d, o] of sets) store[p] = o && o.merge ? { ...(store[p] || {}), ...JSON.parse(JSON.stringify(d)) } : d;
  subs.forEach(([p, cb]) => sets.some(s => s[0] === p) && cb(snap(p)));
  return r;
}
