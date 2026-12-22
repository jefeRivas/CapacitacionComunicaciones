// Los lunes, Configurar prepara sola la semana nueva y cambiaría lo que revisan las pruebas de otras funciones.
// Si hoy es lunes en Colombia, esas pruebas corren como si fuera martes (en Node y en el navegador; ver cdn.js).
// La función de los lunes tiene su propia prueba: e2e/nueva-semana.test.js
const Real = Date, UN_DIA = 86400000;
if (new Real().toLocaleDateString('en-US', { timeZone: 'America/Bogota', weekday: 'short' }) === 'Mon') {
  global.__CORRER_FECHA = UN_DIA;
  global.Date = class extends Real { constructor(...a) { if (a.length) super(...a); else super(Real.now() + UN_DIA); } static now() { return Real.now() + UN_DIA; } };
}
