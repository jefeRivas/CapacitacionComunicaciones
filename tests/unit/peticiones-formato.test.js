// Formato de WhatsApp y lectura de textos pegados (src/peticiones/formato.ts)
const assert = require('assert');
const { textoWhatsApp, interpretarTexto } = require('../../src/peticiones/formato.ts');
const pass = (n, x = '') => console.log('PASS ' + n + (x ? ' -> ' + x : ''));
const r = (...t) => t.map((texto, i) => ({ id: 'i' + i, texto }));

const t = textoWhatsApp({ saludos: r('Fernando Garzon', 'Mariana Mayo'), peticiones: r('Juan Esteban Montoya pide oracion por su salud.'), anuncios: r('Reunión de líderes inmediatamente termine el culto.') });
assert.equal(t, '*Saludos:*\n- Fernando Garzon\n- Mariana Mayo\n\n*Peticiones:*\n- Juan Esteban Montoya pide oracion por su salud.\n\n*Anuncios:*\n- Reunión de líderes inmediatamente termine el culto.');
pass('texto de WhatsApp con el formato del equipo (negrillas y guiones)');
assert.equal(textoWhatsApp({ saludos: [], peticiones: r('Orar por Abigail'), anuncios: [] }), '*Peticiones:*\n- Orar por Abigail');
assert.equal(textoWhatsApp({ saludos: [], peticiones: [], anuncios: [] }), '');
pass('las listas vacías no aparecen');

const mensaje = `*Saludos:*
- Fernando Garzon
- Mariana Mayo

*Peticiones:* 
- Diana obregon pide oración, viaja hoy al departamento del Chocó.
• La hermana Dinora pide oración por su familia

*Anuncios:*
1. Reunión de líderes inmediatamente termine el culto.
2) Se invita a evangelismo en el parque Bicentenario.`;
const p = interpretarTexto(mensaje, 'saludos');
assert.deepEqual(p.saludos, ['Fernando Garzon', 'Mariana Mayo']);
assert.deepEqual(p.peticiones, ['Diana obregon pide oración, viaja hoy al departamento del Chocó.', 'La hermana Dinora pide oración por su familia']);
assert.deepEqual(p.anuncios, ['Reunión de líderes inmediatamente termine el culto.', 'Se invita a evangelismo en el parque Bicentenario.']);
pass('pegar un mensaje completo de WhatsApp reparte cada renglón en su lista (sin guiones, viñetas ni números)');

assert.deepEqual(interpretarTexto('Ana Pérez\n\n  - Luis Gómez  \n-\nx', 'peticiones'), { saludos: [], peticiones: ['Ana Pérez', 'Luis Gómez'], anuncios: [] });
pass('sin títulos, cada línea va a la lista donde se escribió; se ignoran líneas vacías o de una letra');
assert.deepEqual(interpretarTexto('Saludos de parte de la iglesia de Cali', 'anuncios').anuncios, ['Saludos de parte de la iglesia de Cali']);
pass('una línea que empieza con «Saludos …» no se confunde con un título');
