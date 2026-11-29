const assert = require('assert'); const crypto = require('crypto');
const repo = require('path').join(__dirname, '..', '..');
const { privateKey } = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 });
process.env.FIREBASE_SERVICE_ACCOUNT = JSON.stringify({ project_id: 'comunicaciones-ff4ae', client_email: 's@x.iam.gserviceaccount.com', private_key: privateKey.export({ type: 'pkcs8', format: 'pem' }) });
const rec = require(repo + '/api/recordatorios');
const pass = (n, x = '') => console.log('PASS ' + n + (x ? ' -> ' + x : ''));
const H = 3600e3, M = 60e3;
// Evento: viernes 14 nov 2026 a las 19:00 hora Colombia = 2026-11-15T00:00:00Z
const ev = { id: 'e1', titulo: 'Reunión de oración', fecha: '2026-11-14', hora: '19:00', descripcion: 'Salón 2' };
const T = Date.parse('2026-11-15T00:00:00Z');
assert.equal(rec.inicioEvento(ev), T); pass('7:00 p. m. de Colombia se interpreta como 00:00 UTC (UTC-5)');
const tipos = (ahora) => rec.pendientes([ev], ahora).map(p => p.tipo).join(',');
assert.equal(tipos(T - 25 * H), ''); pass('25 h antes: nada todavía');
assert.equal(tipos(T - 24 * H), '24h'); pass('24 h antes: recordatorio de 24 h');
assert.equal(tipos(T - 24 * H + 15 * M), '24h'); pass('si GitHub se retrasa 15 min, igual se envía');
assert.equal(tipos(T - 3 * H - 1), '24h'); assert.equal(tipos(T - 3 * H), ''); pass('ventana de 24 h termina 3 h antes (evento creado tarde también recibe aviso "Hoy")');
assert.equal(tipos(T - 61 * M), ''); pass('entre 3 h y 1 h antes: nada');
assert.equal(tipos(T - 60 * M), '1h'); assert.equal(tipos(T - 1), '1h'); pass('desde 60 min antes hasta la hora: recordatorio de 1 h');
assert.equal(tipos(T), ''); assert.equal(tipos(T + H), ''); pass('después de empezar: nada');
assert.equal(rec.pendientes([{ id: 'x', titulo: '', fecha: '2026-11-14', hora: '19:00' }, { id: 'y', titulo: 'a', fecha: '', hora: '' }, null], T - H).length, 0); pass('ignora eventos incompletos');
const a24 = rec.armarAviso(ev, '24h', T, T - 24 * H);
assert.equal(a24.title, '📅 Recordatorio: Reunión de oración'); assert(/^Mañana sábado, 14 de noviembre a las 7:00 p\. ?m\. Salón 2$/.test(a24.body), a24.body);
pass('texto 24 h', a24.title + ' — ' + a24.body);
const aHoy = rec.armarAviso(ev, '24h', T, T - 5 * H); assert(aHoy.body.startsWith('Hoy a las 7:00'), aHoy.body); pass('texto si se creó el mismo día', aHoy.body);
const a1 = rec.armarAviso(ev, '1h', T, T - 58 * M); assert.equal(a1.title, '⏰ Reunión de oración'); assert(a1.body.startsWith('Empieza en 1 hora (7:00'), a1.body); pass('texto 1 h', a1.title + ' — ' + a1.body);
const a1b = rec.armarAviso(ev, '1h', T, T - 47 * M); assert(a1b.body.startsWith('Empieza en 47 minutos'), a1b.body); pass('texto 1 h con retraso', a1b.body);
// Medianoche: evento a las 00:30 → el día cambia correctamente
const evN = { id: 'n', titulo: 'Vigilia', fecha: '2026-11-15', hora: '00:30' }; const TN = rec.inicioEvento(evN);
assert(rec.armarAviso(evN, '24h', TN, TN - 24 * H).body.startsWith('Mañana domingo, 15 de noviembre a las 12:30 a. m.'), rec.armarAviso(evN, '24h', TN, TN - 24 * H).body); pass('eventos a medianoche usan el día correcto');

// Flujo completo con Firestore/FCM simulados
const marcas = new Set(); let envios = [];
const fv = (o) => ({ mapValue: { fields: Object.fromEntries(Object.entries(o).map(([k, v]) => [k, { stringValue: v }])) } });
global.fetch = async (url, opt = {}) => {
  const J = (st, o) => ({ ok: st < 300, status: st, json: async () => o });
  if (url.includes('oauth2')) return J(200, { access_token: 'AT' });
  if (url.endsWith('/config/semana')) return J(200, { fields: { titulo: { stringValue: 'S' }, eventos: { arrayValue: { values: [fv(ev), fv({ id: 'e2', titulo: 'Otro', fecha: '2026-12-24', hora: '20:00' })] } } } });
  if (url.includes('/recordatorios?documentId=')) { const id = decodeURIComponent(url.split('documentId=')[1]); if (marcas.has(id)) return J(409, { error: { status: 'ALREADY_EXISTS' } }); marcas.add(id); return J(200, {}); }
  if (url.includes('/dispositivos')) return J(200, { documents: [{ name: 'd/1', fields: { token: { stringValue: 'tok1' } } }, { name: 'd/2', fields: { token: { stringValue: 'tok2' } } }] });
  if (url.includes('messages:send')) { envios.push(JSON.parse(opt.body).message); return J(200, {}); }
  throw new Error('fetch inesperado ' + url);
};
const llamar = async (ahora) => { const real = Date.now; Date.now = () => ahora; const res = { setHeader() {}, json(o) { this.body = o; } };
  try { await rec({ method: 'POST', headers: {} }, res); } finally { Date.now = real; } return res; };
(async () => {
  let r = await llamar(T - 24 * H + 5 * M);
  assert.equal(r.statusCode, 200); assert.equal(r.body.enviados.length, 1); assert.equal(envios.length, 2);
  pass('ejecución a las 24 h: envía 1 recordatorio a 2 dispositivos', JSON.stringify(r.body));
  r = await llamar(T - 24 * H + 15 * M); assert.equal(r.body.enviados.length, 0); assert.equal(envios.length, 2); pass('siguiente ejecución (10 min después): no repite');
  r = await llamar(T - 50 * M); assert.equal(r.body.enviados[0].tipo, '1h'); assert.equal(envios.length, 4); pass('ejecución a 50 min: envía el de 1 h');
  r = await llamar(T - 40 * M); assert.equal(envios.length, 4); pass('no repite el de 1 h');
  assert.equal(envios[0].data.tag, 'evento-e1'); assert.equal(envios[0].data.url, '/?programacion=1'); pass('el aviso abre la programación y reemplaza al anterior del mismo evento');
  // Si el administrador cambia la hora, se programan recordatorios nuevos
  ev.hora = '20:00'; r = await llamar(T + H - 50 * M); assert.equal(r.body.enviados.length, 1); pass('si cambia la hora del evento, se envía el recordatorio de la nueva hora');
  r = await llamar(T - 50 * M); pass('responde aunque no haya nada pendiente', JSON.stringify(r.body));
  const r2 = { setHeader() {}, json(o) { this.body = o; } }; await rec({ method: 'DELETE' }, r2); assert.equal(r2.statusCode, 405); pass('rechaza métodos no permitidos');
})().catch(e => { console.error('FAIL', e); process.exit(1); });
