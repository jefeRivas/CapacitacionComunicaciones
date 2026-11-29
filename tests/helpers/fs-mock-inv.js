export * from './real-firebase-firestore.js';
const store = window.__store = {
  'artifacts/comunicaciones-app/public/data/config/semana': { titulo: 'Semana del 3 al 9', dias: ['Martes 4', 'Jueves 6', 'Domingo 9'],
    roles: [
      { rol: 'Cámaras', icono: 'fa-video', personas: ['Carlos', 'Ana', 'Carlos'], ids: ['m4', 'm1', 'm4'] },
      { rol: 'Sonido', icono: 'fa-sliders', personas: ['Luis', 'Pedro', 'Sofía'], ids: ['m2', 'm3', 'm5'] },
      { rol: 'Transmisión', icono: 'fa-satellite-dish', personas: ['Marta', '', 'Juan'], ids: ['m6', '', 'm7'] },
      { rol: 'Textos', icono: 'fa-font', personas: ['', '', ''], ids: ['', '', ''] }
    ], notas: [] },
  'artifacts/comunicaciones-app/public/data/config/equipo': { miembros: [
    { id: 'm1', nombre: 'Ana', activo: true, skills: ['Cámaras', 'Textos'], dias: ['martes', 'jueves', 'domingo'] },
    { id: 'm2', nombre: 'Luis', activo: true, skills: ['Sonido'], dias: ['domingo', 'martes'] },
    { id: 'm3', nombre: 'Pedro', activo: true, skills: ['Cámaras', 'Sonido'] },
    { id: 'm4', nombre: 'Carlos', activo: true, skills: ['Cámaras', 'Transmisión', 'Textos'], dias: ['martes', 'jueves', 'domingo'] },
    { id: 'm5', nombre: 'Sofía', activo: true, skills: ['Sonido', 'Textos'], dias: ['jueves', 'domingo'] },
    { id: 'm6', nombre: 'Marta', activo: true, skills: ['Transmisión', 'Cámaras'], dias: ['martes', 'jueves'] },
    { id: 'm7', nombre: 'Juan', activo: true, skills: ['Transmisión', 'Textos'], dias: ['domingo', 'jueves', 'martes'] },
    { id: 'm8', nombre: 'Rosa', activo: false, skills: ['Cámaras', 'Sonido', 'Transmisión', 'Textos'], dias: ['martes', 'jueves', 'domingo'] },
    { id: 'm9', nombre: 'Daniel', activo: true, skills: ['Textos', 'Cámaras'], dias: ['domingo'] }
  ] }
};
const subs = [];
const snap = (path) => ({ id: path.split('/').pop(), exists: () => !!store[path], data: () => store[path] && JSON.parse(JSON.stringify(store[path])), metadata: { fromCache: false, hasPendingWrites: false } });
window.__emit = (path, data) => { store[path] = data; subs.forEach(([p, cb]) => p === path && cb(snap(path))); };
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
