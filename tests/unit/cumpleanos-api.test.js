const assert = require('assert'); const crypto = require('crypto');
const repo = require('path').join(__dirname, '..', '..');
const { privateKey } = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 });
process.env.FIREBASE_SERVICE_ACCOUNT = JSON.stringify({ project_id: 'p', client_email: 's@x.iam.gserviceaccount.com', private_key: privateKey.export({ type: 'pkcs8', format: 'pem' }) });
process.env.ADMIN_EMAILS = 'admin@iglesia.com';
const g = require(repo + '/api/_lib/google');
const rec = require(repo + '/api/recordatorios');
const notify = require(repo + '/api/notify');
const pass = (n, x = '') => console.log('PASS ' + n + (x ? ' -> ' + x : ''));

const BASE = 'https://firestore.googleapis.com/v1/projects/p/databases/(default)/documents/';
const db = {}; let pushes = [];
const poner = (ruta, data) => { db[ruta] = { fields: g.aFirestore(data).mapValue.fields, v: 'x' }; };
global.fetch = async (url, opt = {}) => {
  const J = (st, o) => ({ ok: st < 300, status: st, json: async () => o });
  if (url.includes('accounts:lookup')) return JSON.parse(opt.body).idToken === 'admin' ? J(200, { users: [{ email: 'admin@iglesia.com' }] }) : J(400, {});
  if (url.includes('oauth2')) return J(200, { access_token: 'AT' });
  if (url.includes('messages:send')) { pushes.push(JSON.parse(opt.body).message); return J(200, {}); }
  const [ruta, q] = url.slice(BASE.length).split('?'); const m = opt.method || 'GET';
  if (m === 'GET' && ruta.endsWith('/dispositivos')) return J(200, { documents: [1, 2, 3].map(i => ({ name: 'd/' + i, fields: { token: { stringValue: 't' + i } } })) });
  if (m === 'GET') return db[ruta] ? J(200, { fields: db[ruta].fields, updateTime: 'v' }) : J(404, {});
  if (m === 'POST' && q && q.startsWith('documentId=')) { const id = ruta + '/' + decodeURIComponent(q.slice(11)); if (db[id]) return J(409, {}); db[id] = { fields: JSON.parse(opt.body).fields }; return J(200, {}); }
  throw new Error('inesperado ' + m + ' ' + url);
};
const EQ = 'artifacts/comunicaciones-app/public/data/config/equipo', SEM = 'artifacts/comunicaciones-app/public/data/config/semana';
poner(SEM, { titulo: 'S', eventos: [] });
poner(EQ, { miembros: [
  { id: 'm1', nombre: 'Jeferson Rivas', activo: true, cumple: '11-19' },
  { id: 'm2', nombre: 'Ana', activo: true, cumple: '11-20' },
  { id: 'm3', nombre: 'Luis', activo: false, cumple: '11-19' },
  { id: 'm4', nombre: 'Pedro', activo: true, cumple: '' }
] });
const llamarRec = async (ms) => { const real = Date.now; Date.now = () => ms; const res = { setHeader() {}, json(o) { this.body = o; } };
  try { await rec({ method: 'GET', headers: {} }, res); } finally { Date.now = real; } return res; };
const co = (s) => Date.parse(s + '-05:00');   // hora de Colombia
(async () => {
  // Funciones puras
  assert.deepEqual(rec.cumpleanerosDe([{ id: 'a', nombre: 'Bis', cumple: '02-29' }], '2027-02-28').map(m => m.id), ['a']);
  assert.deepEqual(rec.cumpleanerosDe([{ id: 'a', nombre: 'Bis', cumple: '02-29' }], '2028-02-28').map(m => m.id), []);
  assert.deepEqual(rec.cumpleanerosDe([{ id: 'a', nombre: 'Bis', cumple: '02-29' }], '2028-02-29').map(m => m.id), ['a']);
  pass('29 de febrero: el 28 en años no bisiestos, el 29 en bisiestos');
  const a1 = rec.armarAvisoCumple(['Jeferson Rivas'], '2026-11-19');
  assert.equal(a1.title, '🎂 ¡Hoy está de cumpleaños Jeferson Rivas!');
  pass('mensaje (una persona)', a1.title + ' — ' + a1.body);
  const a2 = rec.armarAvisoCumple(['Jeferson Rivas', 'Luis'], '2026-11-19');
  assert.equal(a2.title, '🎂 ¡Hoy están de cumpleaños Jeferson Rivas y Luis!'); assert(a2.body.includes('escríbeles') && a2.body.includes('sus vidas'));
  pass('mensaje (varias personas)', a2.title + ' — ' + a2.body);
  assert(a1.body.length < 200 && a2.title.length <= 120); pass('el mensaje cabe completo en la notificación');

  // Antes de las 11:00
  let r = await llamarRec(co('2026-11-19T10:59:00'));
  assert.equal(pushes.length, 0); pass('a las 10:59 a. m. todavía no se envía', JSON.stringify(r.body));
  // 11:00 → se envía (incluye inactivo)
  r = await llamarRec(co('2026-11-19T11:00:30'));
  assert.equal(pushes.length, 3); assert.equal(pushes[0].data.title, '🎂 ¡Hoy están de cumpleaños Jeferson Rivas y Luis!');
  pass('a las 11:00 a. m. se envía a todos los dispositivos, incluyendo al miembro inactivo', JSON.stringify(r.body.enviados));
  // Llamadas repetidas el mismo día (GitHub, la app, Vercel) → no repite
  r = await llamarRec(co('2026-11-19T11:10:00')); r = await llamarRec(co('2026-11-19T16:40:00'));
  assert.equal(pushes.length, 3); pass('no se repite aunque se revise varias veces el mismo día');
  // Al día siguiente: Ana (si el disparador llega tarde, se envía igual)
  r = await llamarRec(co('2026-11-20T08:00:00')); assert.equal(pushes.length, 3); pass('al día siguiente antes de las 11:00 no envía');
  r = await llamarRec(co('2026-11-20T15:20:00'));
  assert.equal(pushes.length, 6); assert.equal(pushes[3].data.title, '🎂 ¡Hoy está de cumpleaños Ana!');
  pass('si el disparador llega tarde (3:20 p. m.), la felicitación sale igual ese día', pushes[3].data.title);
  r = await llamarRec(co('2026-11-21T11:30:00')); assert.equal(pushes.length, 6); pass('días sin cumpleaños: no envía nada');
  // Al año siguiente vuelve a enviarse
  r = await llamarRec(co('2027-11-19T11:05:00')); assert.equal(pushes.length, 9); pass('el año siguiente se vuelve a felicitar');

  // Manual: antes de las 11, luego la automática no repite
  pushes = [];
  poner(EQ, { miembros: [{ id: 'm9', nombre: 'Sofía', activo: true, cumple: '12-03' }] });
  const res = { setHeader() {}, json(o) { this.body = o; } };
  const real = Date.now; Date.now = () => co('2026-12-03T08:15:00');
  await notify({ method: 'POST', headers: { authorization: 'Bearer admin' }, body: { tipo: 'cumple', miembros: [{ id: 'm9', nombre: 'Sofía' }] } }, res);
  Date.now = real;
  assert.equal(res.statusCode, 200); assert.equal(pushes.length, 3); assert.equal(pushes[0].data.title, '🎂 ¡Hoy está de cumpleaños Sofía!');
  pass('botón manual: envía la felicitación en ese momento (8:15 a. m.)', JSON.stringify(res.body));
  r = await llamarRec(co('2026-12-03T11:02:00')); assert.equal(pushes.length, 3);
  pass('después de enviarla a mano, la automática de las 11:00 no se repite');
  const res2 = { setHeader() {}, json(o) { this.body = o; } };
  await notify({ method: 'POST', headers: { authorization: 'Bearer otro' }, body: { tipo: 'cumple', miembros: [{ id: 'm9', nombre: 'Sofía' }] } }, res2);
  assert.equal(res2.statusCode, 401); pass('solo el administrador puede enviarla a mano');
  const res3 = { setHeader() {}, json(o) { this.body = o; } };
  await notify({ method: 'POST', headers: { authorization: 'Bearer admin' }, body: { tipo: 'cumple', miembros: [] } }, res3);
  assert.equal(res3.statusCode, 400); pass('sin cumpleañeros no envía', res3.body.error);
})().catch(e => { console.error('FAIL', e); process.exit(1); });
