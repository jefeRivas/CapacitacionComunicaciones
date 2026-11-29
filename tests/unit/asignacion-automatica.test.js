// Prueba el algoritmo de asignación automática tal como está en src/main.js
const fs = require('fs'); const assert = require('assert');
const html = fs.readFileSync(require('path').join(__dirname, '..', '..', 'src', 'main.js'), 'utf8');
const ini = html.indexOf('function calcularAsignacion('), fin = html.indexOf('// Días servidos por cada miembro');
const calcularAsignacion = new Function(html.slice(ini, fin) + '; return calcularAsignacion;')();
const pass = (n, x = '') => console.log('PASS ' + n + (x ? ' -> ' + x : ''));

// Generador pseudoaleatorio reproducible
let semilla = 12345; const rnd = () => ((semilla = (semilla * 1103515245 + 12345) % 2147483648) / 2147483648);

// Escenario: roles y miembros con habilidades y días
function escenario(nMiembros, roles, probSkill, probDia) {
  const miembros = Array.from({ length: nMiembros }, (_, i) => ({ id: 'm' + i, skills: roles.filter(() => rnd() < probSkill), dias: [0, 1, 2].filter(() => rnd() < probDia) }));
  const slots = [], cand = [];
  roles.forEach((rol, r) => [0, 1, 2].forEach(d => { slots.push({ r, d }); cand.push(miembros.filter(m => m.skills.includes(rol) && m.dias.includes(d)).map(m => m.id)); }));
  return { miembros, slots, cand };
}
// ¿Cuántos puestos se pueden llenar como máximo respetando las reglas obligatorias? (búsqueda exhaustiva para casos pequeños)
function maximoPosible(slots, cand) {
  let mejor = 0; const usados = [new Set(), new Set(), new Set()], cuenta = {};
  (function go(i, llenos) {
    if (llenos + (slots.length - i) <= mejor) return;
    if (i === slots.length) { mejor = Math.max(mejor, llenos); return; }
    const d = slots[i].d;
    for (const id of cand[i]) if (!usados[d].has(id) && (cuenta[id] || 0) < 2) {
      usados[d].add(id); cuenta[id] = (cuenta[id] || 0) + 1; go(i + 1, llenos + 1); usados[d].delete(id); cuenta[id]--;
    }
    go(i + 1, llenos);
  })(0, 0);
  return mejor;
}
const ROLES = ['Cámaras', 'Sonido', 'Textos', 'Transmisión'];
let casos = 0, optimos = 0, peores = [];
for (let k = 0; k < 400; k++) {
  const n = 3 + Math.floor(rnd() * 9);
  const { slots, cand } = escenario(n, ROLES.slice(0, 2 + Math.floor(rnd() * 3)), 0.3 + rnd() * 0.5, 0.4 + rnd() * 0.6);
  const previo = {}; for (let i = 0; i < n; i++) previo['m' + i] = Math.floor(rnd() * 3);
  const res = calcularAsignacion(slots, cand, previo, 600, rnd);
  // Reglas obligatorias
  const cuenta = {};
  res.sel.forEach((id, i) => {
    if (!id) return;
    assert(cand[i].includes(id), 'asignó a alguien que no es candidato (habilidad/día/activo)');
    cuenta[id] = (cuenta[id] || 0) + 1;
  });
  for (let d = 0; d < 3; d++) { const ids = res.sel.filter((id, i) => id && slots[i].d === d); assert.equal(new Set(ids).size, ids.length, 'alguien quedó dos veces el mismo día'); }
  Object.values(cuenta).forEach(c => assert(c <= 2, 'alguien quedó los tres días'));
  // ¿Llenó todo lo posible?
  if (slots.length <= 12) { casos++; const max = maximoPosible(slots, cand); if (slots.length - res.vacios === max) optimos++; else peores.push(`${slots.length - res.vacios}/${max}`); }
}
pass('400 escenarios al azar: nunca asigna a alguien sin la habilidad, inactivo o no disponible ese día');
pass('nunca pone a alguien dos veces el mismo día');
pass('nunca pone a alguien los tres días');
pass(`llena el máximo de puestos posible en ${optimos} de ${casos} escenarios verificados por búsqueda exhaustiva`, peores.length ? 'diferencias: ' + peores.join(', ') : '');
assert(optimos / casos > 0.98);

// Regla preferente: semana anterior
{
  // 2 roles × 3 días = 6 puestos, 4 personas todas disponibles con ambas habilidades. A y B sirvieron 2 días la semana pasada.
  const ids = ['A', 'B', 'C', 'D']; const slots = [], cand = [];
  [0, 1].forEach(r => [0, 1, 2].forEach(d => { slots.push({ r, d }); cand.push(ids); }));
  let ok = 0;
  for (let t = 0; t < 50; t++) {
    const res = calcularAsignacion(slots, cand, { A: 2, B: 2, C: 0, D: 0 }, 600, rnd);
    const c = {}; res.sel.forEach(id => c[id] = (c[id] || 0) + 1);
    if ((c.A || 0) <= 1 && (c.B || 0) <= 1 && res.vacios === 0 && res.excepciones.length === 0) ok++;
  }
  assert.equal(ok, 50); pass('si hay opción, quien sirvió 2 días la semana anterior queda solo 1 día (50 de 50)');
}
{
  // Solo 3 personas para 6 puestos: alguien que repitió debe volver a quedar 2 días → se permite y se informa
  const ids = ['A', 'B', 'C']; const slots = [], cand = [];
  [0, 1].forEach(r => [0, 1, 2].forEach(d => { slots.push({ r, d }); cand.push(ids); }));
  const res = calcularAsignacion(slots, cand, { A: 2, B: 0, C: 0 }, 600, rnd);
  assert.equal(res.vacios, 0); assert.deepEqual(res.excepciones, ['A']);
  pass('si no hay otra opción, sí repite 2 días y lo informa', 'excepciones: ' + res.excepciones);
}
{
  // Reparto parejo: 6 puestos, 6 personas → cada una 1 vez
  const ids = ['A', 'B', 'C', 'D', 'E', 'F']; const slots = [], cand = [];
  [0, 1].forEach(r => [0, 1, 2].forEach(d => { slots.push({ r, d }); cand.push(ids); }));
  const res = calcularAsignacion(slots, cand, {}, 600, rnd);
  assert.equal(new Set(res.sel).size, 6); pass('reparte de forma pareja (6 puestos, 6 personas → 1 vez cada una)');
}
{
  // Sin nadie posible para un puesto → queda vacío, no inventa
  const res = calcularAsignacion([{ r: 0, d: 0 }, { r: 0, d: 1 }], [['A'], []], {}, 100, rnd);
  assert.deepEqual(res.sel, ['A', '']); assert.equal(res.vacios, 1); pass('si para un puesto no hay nadie, queda vacío');
}
{
  // Tiempo
  const { slots, cand } = escenario(30, ['a', 'b', 'c', 'd', 'e', 'f'], 0.5, 0.7);
  const t = Date.now(); calcularAsignacion(slots, cand, {}); pass('rápido con 30 miembros y 6 roles', (Date.now() - t) + ' ms');
}
