// /api/peticiones: código del grupo, lista compartida y privacidad (el contenido no queda en la ruta pública).
const assert = require('assert'); const crypto = require('crypto');
const repo = require('path').join(__dirname, '..', '..');
const { privateKey } = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 });
process.env.FIREBASE_SERVICE_ACCOUNT = JSON.stringify({ project_id: 'p', client_email: 's@x.iam.gserviceaccount.com', private_key: privateKey.export({ type: 'pkcs8', format: 'pem' }) });
const g = require(repo + '/api/_lib/google');
const { hashCodigo } = require(repo + '/api/_lib/codigo-grupo');
const api = require(repo + '/api/peticiones');
const pass = (n, x = '') => console.log('PASS ' + n + (x ? ' -> ' + x : ''));

// ---- Firestore REST simulado (con versiones / precondiciones) ----
const BASE = 'https://firestore.googleapis.com/v1/projects/p/databases/(default)/documents/';
const db = {}; let reloj = 1000; let interferir = 0;
const leerFS = (ruta) => db[ruta] && g.desdeFirestore({ mapValue: { fields: db[ruta].fields } });
const escribirFS = (ruta, datos) => { db[ruta] = { fields: g.aFirestore(datos).mapValue.fields, v: 'v' + (++reloj) }; };
global.fetch = async (url, opt = {}) => {
  const J = (st, o) => ({ ok: st < 300, status: st, json: async () => o });
  if (url.includes('oauth2')) return J(200, { access_token: 'AT' });
  if (url.startsWith(BASE)) {
    const [ruta, q] = url.slice(BASE.length).split('?');
    const m = opt.method || 'GET';
    if (m === 'GET') return db[ruta] ? J(200, { fields: db[ruta].fields, updateTime: db[ruta].v }) : J(404, { error: { status: 'NOT_FOUND' } });
    if (m === 'PATCH') {
      if (interferir > 0 && db[ruta]) { interferir--; db[ruta] = { ...db[ruta], v: 'v' + (++reloj) }; }
      const params = new URLSearchParams(q || '');
      if (params.has('currentDocument.updateTime') && (!db[ruta] || db[ruta].v !== params.get('currentDocument.updateTime'))) return J(400, { error: { status: 'FAILED_PRECONDITION' } });
      if (params.get('currentDocument.exists') === 'false' && db[ruta]) return J(400, { error: { status: 'FAILED_PRECONDITION' } });
      db[ruta] = { fields: JSON.parse(opt.body).fields, v: 'v' + (++reloj) };
      return J(200, {});
    }
  }
  throw new Error('fetch inesperado ' + (opt.method || 'GET') + ' ' + url);
};
const PRIV_INV = 'artifacts/comunicaciones-app/privado/inventario';
const DATOS = 'artifacts/comunicaciones-app/privado/peticiones';
const VERSION = 'artifacts/comunicaciones-app/public/data/config/peticiones';
const llamar = async (body, ip = '1.1.1.1', method = 'POST') => {
  const res = { setHeader() {}, json(o) { this.body = o; } };
  await api({ method, headers: { 'x-forwarded-for': ip }, body }, res);
  return res;
};
(async () => {
  let r;
  r = await llamar({ accion: 'ver', codigo: 'abcd' }); assert.equal(r.statusCode, 409); assert.match(r.body.error, /aún no ha definido el código/);
  pass('sin código del grupo definido, avisa que el administrador debe definirlo');
  escribirFS(PRIV_INV, { codigoSal: 'sal', codigoHash: hashCodigo('sal', 'Culto24') });
  r = await llamar({ accion: 'ver', codigo: 'otro' }); assert.equal(r.statusCode, 403);
  r = await llamar({ accion: 'agregar', seccion: 'saludos', textos: ['Intruso'], codigo: '' }); assert.equal(r.statusCode, 403);
  assert(!db[DATOS]); pass('con un código incorrecto no se puede ver ni escribir');
  r = await llamar({ accion: 'ver', codigo: 'culto24' }, '2.2.2.2'); assert.equal(r.statusCode, 200);
  assert.deepEqual(r.body.datos, { version: 0, actualizado: 0, saludos: [], peticiones: [], anuncios: [] });
  pass('con el código correcto (sin importar mayúsculas) se ve la lista vacía');
  r = await llamar({ accion: 'ver', codigo: 'x' }, '1.1.1.1', 'GET'); assert.equal(r.statusCode, 405); pass('solo acepta POST');

  // --- Agregar, editar, quitar ---
  r = await llamar({ accion: 'agregar', seccion: 'saludos', textos: ['  Fernando   Garzón ', 'Mariana Mayo', 'x', ''], codigo: 'Culto24' }, '2.2.2.2');
  assert.equal(r.statusCode, 200); assert.deepEqual(r.body.datos.saludos.map(x => x.texto), ['Fernando Garzón', 'Mariana Mayo']);
  pass('agrega varios renglones de una vez, sin espacios de más y sin los vacíos o de una letra');
  r = await llamar({ accion: 'agregar', seccion: 'peticiones', texto: 'Diana Obregón pide oración, viaja hoy al Chocó.', codigo: 'Culto24' }, '2.2.2.2');
  const pid = r.body.datos.peticiones[0].id;
  r = await llamar({ accion: 'agregar', seccion: 'anuncios', textos: ['Reunión de líderes al terminar el culto.'], codigo: 'Culto24' }, '2.2.2.2');
  assert.equal(r.body.datos.version, 3); pass('cada cambio sube la versión', 'versión ' + r.body.datos.version);
  r = await llamar({ accion: 'editar', seccion: 'peticiones', id: pid, texto: 'Diana Obregón pide oración: viaja hoy al Chocó.', codigo: 'Culto24' }, '2.2.2.2');
  assert.equal(r.body.datos.peticiones[0].texto, 'Diana Obregón pide oración: viaja hoy al Chocó.'); pass('editar un renglón');
  r = await llamar({ accion: 'editar', seccion: 'peticiones', id: 'noexiste', texto: 'Hola', codigo: 'Culto24' }, '2.2.2.2'); assert.equal(r.statusCode, 404);
  r = await llamar({ accion: 'agregar', seccion: 'otra', textos: ['Hola'], codigo: 'Culto24' }, '2.2.2.2'); assert.equal(r.statusCode, 400);
  r = await llamar({ accion: 'borrarTodo', codigo: 'Culto24' }, '2.2.2.2'); assert.equal(r.statusCode, 400);
  pass('renglones o secciones que no existen y acciones desconocidas se rechazan');
  const sid = leerFS(DATOS).saludos[1].id;
  r = await llamar({ accion: 'quitar', seccion: 'saludos', id: sid, codigo: 'Culto24' }, '2.2.2.2');
  assert.deepEqual(r.body.datos.saludos.map(x => x.texto), ['Fernando Garzón']); pass('quitar un renglón');

  // --- Privacidad: el contenido está solo en la ruta privada; la pública tiene solo la versión ---
  const pub = leerFS(VERSION), priv = leerFS(DATOS);
  assert.deepEqual(Object.keys(pub).sort(), ['actualizado', 'version']); assert.equal(pub.version, priv.version);
  assert(!JSON.stringify(db[VERSION]).includes('Diana'));
  pass('la ruta pública solo tiene la versión (sin nombres ni peticiones)', JSON.stringify(pub));

  // --- Cambios al mismo tiempo ---
  interferir = 1;
  r = await llamar({ accion: 'agregar', seccion: 'saludos', textos: ['Juan Esteban Montoya'], codigo: 'Culto24' }, '2.2.2.2');
  assert.equal(r.statusCode, 200); assert.deepEqual(leerFS(DATOS).saludos.map(x => x.texto), ['Fernando Garzón', 'Juan Esteban Montoya']);
  pass('si otra persona escribe al mismo tiempo, se reintenta sin perder nada');

  // --- Límites ---
  r = await llamar({ accion: 'agregar', seccion: 'anuncios', textos: ['a'.repeat(500)], codigo: 'Culto24' }, '2.2.2.2');
  assert.equal(r.body.datos.anuncios[1].texto.length, 300); pass('cada renglón se recorta a 300 caracteres');
  r = await llamar({ accion: 'agregar', seccion: 'anuncios', textos: Array.from({ length: 60 }, (_, i) => 'Anuncio ' + i), codigo: 'Culto24' }, '2.2.2.2');
  assert.equal(r.statusCode, 200); assert.equal(r.body.datos.anuncios.length, 42);
  r = await llamar({ accion: 'agregar', seccion: 'anuncios', textos: Array.from({ length: 40 }, (_, i) => 'Otro ' + i), codigo: 'Culto24' }, '2.2.2.2');
  assert.equal(r.statusCode, 400); assert.equal(leerFS(DATOS).anuncios.length, 42);
  pass('máximo 40 renglones por envío y 80 por lista');

  // --- Empezar de nuevo ---
  r = await llamar({ accion: 'limpiar', codigo: 'Culto24' }, '2.2.2.2');
  assert.deepEqual([r.body.datos.saludos.length, r.body.datos.peticiones.length, r.body.datos.anuncios.length], [0, 0, 0]);
  assert.equal(leerFS(VERSION).version, r.body.datos.version); pass('empezar uno nuevo deja las tres listas vacías y avisa el cambio');

  // --- Bloqueo por intentos fallidos (compartido con el inventario) ---
  for (let i = 0; i < 5; i++) { r = await llamar({ accion: 'ver', codigo: 'malo' + i }, '9.9.9.9'); assert.equal(r.statusCode, 403); }
  r = await llamar({ accion: 'ver', codigo: 'Culto24' }, '9.9.9.9'); assert.equal(r.statusCode, 429);
  r = await llamar({ accion: 'ver', codigo: 'Culto24' }, '3.3.3.3'); assert.equal(r.statusCode, 200);
  pass('tras 5 códigos incorrectos esa conexión queda bloqueada 15 minutos; las demás siguen funcionando');
})().catch(e => { console.error('FAIL', e); process.exit(1); });
