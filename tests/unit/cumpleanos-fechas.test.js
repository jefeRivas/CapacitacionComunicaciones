// Lógica de fechas de cumpleaños, extraída tal cual de src/main.js
const fs = require('fs'); const assert = require('assert');
const html = fs.readFileSync(require('path').join(__dirname, '..', '..', 'src', 'main.js'), 'utf8');
const ini = html.indexOf('// ---- Cumpleaños (fecha'), fin = html.indexOf('// Vista previa en Configurar');
const sinTildes = (t) => String(t || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const f = new Function('sinTildes', html.slice(ini, fin) + '; return { cumpleValido, sumarDias, lunesDe, fechaLarga, cumpleanosDeSemana };')(sinTildes);
const pass = (n, x = '') => console.log('PASS ' + n + (x ? ' -> ' + x : ''));
const m = (nombre, cumple, activo = true) => ({ nombre, cumple, activo });
const sinId = (l) => l.map(({ nombre, fecha }) => ({ nombre, fecha }));

assert.equal(f.lunesDe('2026-11-19'), '2026-11-16'); // jueves → lunes 16
assert.equal(f.lunesDe('2026-11-16'), '2026-11-16'); // lunes → el mismo
assert.equal(f.lunesDe('2026-11-22'), '2026-11-16'); // domingo → lunes anterior (la semana termina el domingo)
assert.equal(f.lunesDe('2026-11-23'), '2026-11-23');
pass('la semana va de lunes a domingo (el domingo pertenece a la semana que empezó el lunes anterior)');

const eq = [m('Ana', '11-26'), m('Luis', '11-30'), m('Carlos', '11-23'), m('Sofía', '11-29'), m('Rosa', '11-25', false), m('Pedro', ''), m('Juan', '11-22')];
const r = sinId(f.cumpleanosDeSemana('2026-11-23', eq));
assert.deepEqual(r, [{ nombre: 'Carlos', fecha: '2026-11-23' }, { nombre: 'Rosa', fecha: '2026-11-25' }, { nombre: 'Ana', fecha: '2026-11-26' }, { nombre: 'Sofía', fecha: '2026-11-29' }]);
pass('semana 23–29 nov: incluye lunes y domingo; excluye el día antes y el día después y a quien no tiene fecha; INCLUYE a los inactivos', r.map(x => x.nombre + ' ' + x.fecha).join(', '));

const r2 = f.cumpleanosDeSemana('2026-12-28', [m('Año nuevo', '01-01'), m('Fin de año', '12-31'), m('Enero 4', '01-04'), m('Enero 5', '01-05')]);
assert.deepEqual(r2.map(x => x.fecha), ['2026-12-31', '2027-01-01', '2027-01-03'].slice(0, 2).concat([]).concat(r2.length === 3 ? ['2027-01-03'] : []));
assert.deepEqual(r2.map(x => x.nombre), ['Fin de año', 'Año nuevo']);
pass('semana que cruza el año (28 dic – 3 ene) funciona', r2.map(x => x.nombre + ' ' + x.fecha).join(', '));

assert.deepEqual(sinId(f.cumpleanosDeSemana('2027-02-22', [m('Bisiesto', '02-29')])), [{ nombre: 'Bisiesto', fecha: '2027-02-28' }]);
assert.deepEqual(sinId(f.cumpleanosDeSemana('2028-02-28', [m('Bisiesto', '02-29')])), [{ nombre: 'Bisiesto', fecha: '2028-02-29' }]);
pass('29 de febrero: se celebra el 28 en años no bisiestos y el 29 en bisiestos');

assert(f.cumpleValido('02-29') && f.cumpleValido('12-31') && !f.cumpleValido('02-30') && !f.cumpleValido('04-31') && !f.cumpleValido('13-01') && !f.cumpleValido('') && !f.cumpleValido('1-5'));
pass('solo acepta fechas válidas (no 30 de febrero ni 31 de abril)');
assert.equal(f.fechaLarga('2026-11-26'), 'jueves, 26 de noviembre');
pass('texto de la fecha', f.fechaLarga('2026-11-26'));
