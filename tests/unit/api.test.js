const crypto = require('crypto'); const assert = require('assert');
const repo = require('path').join(__dirname, '..', '..');
const { publicKey, privateKey } = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 });
const sa = { project_id: 'comunicaciones-ff4ae', client_email: 'svc@x.iam.gserviceaccount.com', private_key: privateKey.export({ type: 'pkcs8', format: 'pem' }) };
process.env.FIREBASE_SERVICE_ACCOUNT = JSON.stringify(sa);
process.env.ADMIN_EMAILS = 'admin@iglesia.com, otro@iglesia.com';
const g = require(repo + '/api/_lib/google');
const notify = require(repo + '/api/notify');
const pass = (n) => console.log('PASS ' + n);

// JWT firmado correctamente
const jwt = g.firmarJWT(g.leerCuentaServicio(), 'scope');
const [h, c, s] = jwt.split('.');
assert(crypto.createVerify('RSA-SHA256').update(h + '.' + c).verify(publicKey, Buffer.from(s, 'base64url')));
assert.equal(JSON.parse(Buffer.from(c, 'base64url')).iss, sa.client_email);
pass('JWT de la cuenta de servicio firmado y verificable');
// también acepta la cuenta en base64 y con \n escapados
process.env.FIREBASE_SERVICE_ACCOUNT = Buffer.from(JSON.stringify({ ...sa, private_key: sa.private_key.replace(/\n/g, '\\n') })).toString('base64');
assert(g.leerCuentaServicio().private_key.includes('\n-----END')); pass('acepta la cuenta de servicio en JSON o base64');
process.env.FIREBASE_SERVICE_ACCOUNT = JSON.stringify(sa);

let llamadas = [];
const devs = ['tokA', 'tokVENCIDO', 'tokC'];
global.fetch = async (url, opt = {}) => {
  llamadas.push({ url, opt });
  const J = (status, o) => ({ ok: status < 300, status, json: async () => o });
  if (url.includes('accounts:lookup')) {
    const t = JSON.parse(opt.body).idToken;
    return t === 'ok-admin' ? J(200, { users: [{ email: 'Admin@Iglesia.com' }] }) : t === 'ok-user' ? J(200, { users: [{ email: 'alguien@x.com' }] }) : J(400, { error: { message: 'INVALID_ID_TOKEN' } });
  }
  if (url.includes('oauth2.googleapis.com/token')) return J(200, { access_token: 'AT' });
  if (url.includes('/documents/artifacts/comunicaciones-app/public/data/dispositivos') && (!opt.method || opt.method === 'GET'))
    return J(200, { documents: devs.map((t, i) => ({ name: 'projects/p/databases/(default)/documents/artifacts/comunicaciones-app/public/data/dispositivos/d' + i, fields: { token: { stringValue: t } } })) });
  if (url.includes('messages:send')) {
    const m = JSON.parse(opt.body).message;
    if (m.token === 'tokVENCIDO') return J(404, { error: { status: 'NOT_FOUND', details: [{ errorCode: 'UNREGISTERED' }] } });
    return J(200, { name: 'ok' });
  }
  if (opt.method === 'DELETE') return J(200, {});
  throw new Error('fetch inesperado ' + url);
};
const llamar = async (method, auth, body) => {
  const res = { headers: {}, setHeader(k, v) { this.headers[k] = v; }, json(o) { this.body = o; } };
  await notify({ method, headers: auth ? { authorization: 'Bearer ' + auth } : {}, body }, res);
  return res;
};
(async () => {
  let r = await llamar('GET'); assert.equal(r.statusCode, 405); pass('rechaza métodos distintos a POST');
  r = await llamar('POST'); assert.equal(r.statusCode, 401); pass('sin sesión -> 401');
  r = await llamar('POST', 'falso'); assert.equal(r.statusCode, 401); pass('sesión inválida -> 401');
  r = await llamar('POST', 'ok-user'); assert.equal(r.statusCode, 403); pass('usuario que no es administrador -> 403 (no envía nada)');
  assert(!llamadas.some(l => l.url.includes('messages:send')));
  llamadas = [];
  r = await llamar('POST', 'ok-admin', JSON.stringify({ titulo: 'Semana del 10 al 16' }));
  assert.equal(r.statusCode, 200); assert.deepEqual(r.body, { ok: true, total: 3, enviados: 2, eliminados: 1, fallidos: 0 });
  pass('administrador -> envía a 2 dispositivos y elimina 1 vencido');
  const env = llamadas.filter(l => l.url.includes('messages:send')).map(l => JSON.parse(l.opt.body).message);
  assert.equal(env[0].data.title, '📅 Programación actualizada');
  assert(env[0].data.body.startsWith('Semana del 10 al 16.'));
  assert.equal(env[0].webpush.notification.tag, 'programacion');
  pass('contenido del aviso: "' + env[0].data.title + ' — ' + env[0].data.body + '"');
  assert(llamadas.some(l => l.opt.method === 'DELETE' && l.url.endsWith('/dispositivos/d1'))); pass('borra solo el dispositivo vencido');
  delete process.env.FIREBASE_SERVICE_ACCOUNT;
  r = await llamar('POST', 'ok-admin', {}); assert.equal(r.statusCode, 500); assert(/FIREBASE_SERVICE_ACCOUNT/.test(r.body.error)); pass('sin configurar en Vercel -> mensaje claro: ' + r.body.error);
  const pc = require(repo + '/api/push-config'); const rr = { setHeader() {}, json(o) { this.body = o; } };
  process.env.FIREBASE_VAPID_KEY = ' BKey '; pc({}, rr); assert.equal(rr.body.vapidKey, 'BKey'); pass('/api/push-config entrega la clave pública');
})().catch(e => { console.error('FAIL', e); process.exit(1); });
