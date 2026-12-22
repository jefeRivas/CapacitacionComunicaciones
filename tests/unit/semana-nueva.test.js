// Título y fechas de la semana nueva, tal cual está en src/programacion/semana-nueva.ts
const assert = require('assert');
const s = require('../../src/programacion/semana-nueva.ts');
const pass = (n, x = '') => console.log('PASS ' + n + (x ? ' -> ' + x : ''));
assert.equal(s.tituloSemana('2026-12-21'), 'Programación semana del 21 al 27 de diciembre');
assert.deepEqual(s.diasSemana('2026-12-21'), ['Martes 22', 'Jueves 24', 'Domingo 27']);
pass('título y días de una semana normal');
assert.equal(s.tituloSemana('2026-12-28'), 'Programación semana del 28 de diciembre al 3 de enero');
assert.deepEqual(s.diasSemana('2026-12-28'), ['Martes 29', 'Jueves 31', 'Domingo 3']);
assert.equal(s.tituloSemana('2028-02-28'), 'Programación semana del 28 de febrero al 5 de marzo');
assert.deepEqual(s.diasSemana('2028-02-28'), ['Martes 29', 'Jueves 2', 'Domingo 5']);
pass('semana que cambia de mes o de año, y año bisiesto');
for (const [t, ok] of [['Programación semana del 21 al 27 de diciembre', true], ['Programación semana del 21 al 27 de diciembre.', true], ['Semana del 22 al 27', true], ['PROGRAMACIÓN SEMANA 21 - 27 DICIEMBRE', true],
  ['Programación semana del 14 al 20 de diciembre', false], ['Semana del 21 al 27 de septiembre', false], ['Semana del 27 al 21', false], ['Semana santa', false], ['', false]])
  assert.equal(s.esDeLaSemana(t, '2026-12-21'), ok, t);
assert.equal(s.esDeLaSemana('Programación semana del 28 de diciembre al 3 de enero', '2026-12-28'), true);
pass('reconoce si el título ya es de la semana, también escrito a mano');
assert.equal(s.semanaPropuesta('2026-12-23', 'Semana del 14 al 20'), '2026-12-21');
assert.equal(s.semanaPropuesta('2026-12-23', 'Semana del 21 al 27'), '2026-12-28');
assert.equal(s.semanaPropuesta('2026-12-27', 'Semana del 21 al 27'), '2026-12-28');
assert.equal(s.semanaPropuesta('2026-12-21', 'Semana del 14 al 20'), '2026-12-21');
pass('el botón propone la semana actual, o la siguiente si ya está hecha; el domingo, la que empieza mañana');
