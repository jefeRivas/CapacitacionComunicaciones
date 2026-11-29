const assert = require('assert'); const crypto = require('crypto');
const repo = require('path').join(__dirname, '..', '..');
const { privateKey } = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 });
process.env.FIREBASE_SERVICE_ACCOUNT = JSON.stringify({ project_id: 'comunicaciones-ff4ae', client_email: 's@x.iam.gserviceaccount.com', private_key: privateKey.export({ type: 'pkcs8', format: 'pem' }) });
process.env.ADMIN_EMAILS = 'admin@iglesia.com';
const notify = require(repo + '/api/notify');
const pass = (n, x = '') => console.log('PASS ' + n + (x ? ' -> ' + x : ''));
let envios = [];
global.fetch = async (url, opt = {}) => {
  const J = (st, o) => ({ ok: st < 300, status: st, json: async () => o });
  if (url.includes('accounts:lookup')) { const t = JSON.parse(opt.body).idToken; return t === 'admin' ? J(200, { users: [{ email: 'admin@iglesia.com' }] }) : J(200, { users: [{ email: 'otro@x.com' }] }); }
  if (url.includes('oauth2')) return J(200, { access_token: 'AT' });
  if (url.includes('/dispositivos')) return J(200, { documents: [{ name: 'd/1', fields: { token: { stringValue: 't1' } } }, { name: 'd/2', fields: { token: { stringValue: 't2' } } }] });
  if (url.includes('messages:send')) { envios.push(JSON.parse(opt.body).message.data); return J(200, {}); }
  throw new Error('inesperado ' + url);
};
const llamar = async (tok, body, ahora) => { const real = Date.now; if (ahora) Date.now = () => ahora;
  const res = { setHeader() {}, json(o) { this.body = o; } };
  try { await notify({ method: 'POST', headers: { authorization: 'Bearer ' + tok }, body }, res); } finally { Date.now = real; } return res; };
const T = Date.parse('2026-11-15T00:00:00Z'); // sábado 14 nov 7:00 p. m. Colombia
const ev = { id: 'e1', titulo: 'Reunión de todo el equipo', fecha: '2026-11-14', hora: '19:00', descripcion: 'Salón 2' };
(async () => {
  let r = await llamar('admin', { tipo: 'evento', evento: ev }, T - 3 * 24 * 3600e3);
  assert.equal(r.statusCode, 200); assert.equal(r.body.enviados, 2);
  assert.equal(envios[0].title, '📅 Recordatorio: Reunión de todo el equipo'); assert(envios[0].body.startsWith('El sábado, 14 de noviembre a las 7:00'), envios[0].body);
  pass('evento en 3 días: envía a 2 dispositivos', envios[0].title + ' — ' + envios[0].body);
  envios = []; r = await llamar('admin', { tipo: 'evento', evento: ev }, T - 5 * 3600e3);
  assert(envios[0].body.startsWith('Hoy a las 7:00'), envios[0].body); pass('evento hoy', envios[0].body);
  envios = []; r = await llamar('admin', { tipo: 'evento', evento: ev }, T - 30 * 60e3);
  assert.equal(envios[0].title, '⏰ Reunión de todo el equipo'); assert(envios[0].body.startsWith('Empieza en 30 minutos'), envios[0].body); pass('evento en 30 min', envios[0].body);
  envios = []; r = await llamar('admin', JSON.stringify({ tipo: 'evento', evento: ev }), T + 60e3);
  assert.equal(r.statusCode, 400); assert.equal(envios.length, 0); pass('evento pasado: no envía', r.body.error);
  r = await llamar('admin', { tipo: 'evento', evento: { ...ev, hora: '' } }, T - 3600e3 * 5);
  assert.equal(r.statusCode, 400); assert.equal(envios.length, 0); pass('evento incompleto: no envía', r.body.error);
  r = await llamar('otro', { tipo: 'evento', evento: ev }, T - 3600e3 * 5);
  assert.equal(r.statusCode, 403); assert.equal(envios.length, 0); pass('quien no es administrador no puede enviar');
  r = await llamar('admin', { titulo: 'Semana 1' }); assert.equal(envios[0].title, '📅 Programación actualizada'); pass('el aviso de programación sigue igual');
})().catch(e => { console.error('FAIL', e); process.exit(1); });
