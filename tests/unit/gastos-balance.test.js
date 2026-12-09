// Balance de aportes y gastos del año (src/aportes/calculo.ts): cuánto entró, cuánto se gastó y qué tiene cada persona.
const assert = require('assert');
const { balanceAnio, gastosValidos, numGasto } = require('../../src/aportes/calculo.ts');
const pass = (n, x = '') => console.log('PASS ' + n + (x ? ' -> ' + x : ''));
const meses = (pagados) => Array.from({ length: 12 }, (_, i) => i < pagados ? { p: 10000, t: 10000 } : { p: 0, t: 0 });

const anio = {
  anio: 2026,
  hermanos: [
    { id: 'h1', nombre: 'Ana', inicio: 0, meses: meses(3), saldo: 5000 },    // 35.000
    { id: 'h2', nombre: 'Luis', inicio: 0, meses: meses(2), saldo: 0 }        // 20.000
  ],
  abonos: [
    { id: 'a1', tipo: 'abono', hid: 'h1', nombre: 'Ana', fecha: '2026-02-01', monto: 25000, recibio: 'Maritza', anulado: false },
    { id: 'a2', tipo: 'abono', hid: 'h2', nombre: 'Luis', fecha: '2026-02-02', monto: 10000, recibio: 'Jeferson', anulado: false },
    { id: 'a3', tipo: 'abono', hid: 'h2', nombre: 'Luis', fecha: '2026-02-03', monto: 30000, recibio: 'Jeferson', anulado: true },
    { id: 's1', tipo: 'saldo', hid: 'h1', nombre: 'Ana', fecha: '2026-01-01', monto: 10000, meses: 1, anulado: false }
  ],
  gastos: [
    { id: 'g1', n: 1, tipo: 'equipo', descripcion: 'Cable HDMI', monto: 18000, fecha: '2026-03-01', pagadoPor: 'Maritza', registrado: '', anulado: false },
    { id: 'g2', n: 2, tipo: 'servicio', descripcion: 'Reparación', monto: 50000, fecha: '2026-03-02', pagadoPor: 'Jeferson', registrado: '', anulado: true },
    { id: 'g3', n: 3, tipo: 'servicio', descripcion: 'Internet', monto: 12000, fecha: '2026-03-03', pagadoPor: 'Jeferson', registrado: '', anulado: false }
  ]
};

const b = balanceAnio(anio, ['Maritza', 'Jeferson', 'Pedro']);
assert.equal(b.aportado, 55000);
assert.equal(b.gastado, 30000);
assert.equal(b.disponible, 25000);
pass('balance: aportado 55.000 − gastado 30.000 = disponible 25.000 (el gasto anulado no resta)');

assert.deepEqual(b.porPersona.map(p => [p.nombre, p.recibido, p.gastado, p.enMano]), [
  ['Jeferson', 10000, 12000, -2000], ['Maritza', 25000, 18000, 7000], ['Pedro', 0, 0, 0]
]);
pass('cada persona: lo que recibió menos lo que pagó (sin abonos anulados ni el saldo del año anterior)', JSON.stringify(b.porPersona.map(p => p.nombre + ' ' + p.enMano)));

assert.equal(b.sinRegistro, 20000);
pass('aportes sin registro de quién los recibió (Excel / año anterior): 55.000 − 35.000 registrados');

const vacio = balanceAnio(null, []);
assert.deepEqual([vacio.aportado, vacio.gastado, vacio.disponible, vacio.porPersona.length], [0, 0, 0, 0]);
assert.equal(balanceAnio({ anio: 2026, hermanos: [], abonos: [] }).gastado, 0);
pass('sin datos o sin gastos guardados (años anteriores a esta función) el balance funciona');

assert.deepEqual(gastosValidos(anio).map(g => g.id), ['g1', 'g3']);
assert.equal(numGasto(7), 'G-0007');
pass('números de gasto y gastos válidos');

const { estadoHermano } = require('../../src/aportes/calculo.ts');
const h = (inicio, pagados, parcial = 0) => ({ inicio, meses: Array.from({ length: 12 }, (_, i) => i < pagados ? { p: 10000, t: 10000 } : i === pagados && parcial ? { p: parcial, t: 10000 } : { p: 0, t: 0 }) });
assert.deepEqual(estadoHermano(h(0, 11), 10000, 10), { alDia: true, debe: 0 });     // pagó hasta noviembre, estamos en noviembre
assert.deepEqual(estadoHermano(h(0, 12), 10000, 10), { alDia: true, debe: 0 });     // adelantado
assert.deepEqual(estadoHermano(h(0, 9), 10000, 10), { alDia: false, debe: 2 });     // pagó hasta septiembre: debe octubre y noviembre
assert.deepEqual(estadoHermano(h(0, 9, 5000), 10000, 10), { alDia: false, debe: 2 }); // octubre a medias sigue pendiente
assert.deepEqual(estadoHermano({ inicio: 11, meses: h(0, 0).meses }, 10000, 10), { alDia: true, debe: 0 });   // empieza en diciembre
assert.deepEqual(estadoHermano({ inicio: 8, meses: h(0, 0).meses }, 10000, 10), { alDia: false, debe: 3 });  // empezó en septiembre, nada pagado
pass('al día y meses que debe (hasta el mes actual, desde que empieza a aportar; un mes a medias cuenta como pendiente)');
