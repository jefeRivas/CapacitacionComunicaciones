const assert = require('assert'); const crypto = require('crypto');
const repo = require('path').join(__dirname, '..', '..');
const { privateKey } = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 });
process.env.FIREBASE_SERVICE_ACCOUNT = JSON.stringify({ project_id: 'p', client_email: 's@x.iam.gserviceaccount.com', private_key: privateKey.export({ type: 'pkcs8', format: 'pem' }) });
process.env.ADMIN_EMAILS = 'admin@iglesia.com';
const g = require(repo + '/api/_lib/google');
const inv = require(repo + '/api/inventario');
const pass = (n, x = '') => console.log('PASS ' + n + (x ? ' -> ' + x : ''));

// ---- Firestore REST simulado (con versiones / precondiciones) ----
const BASE = 'https://firestore.googleapis.com/v1/projects/p/databases/(default)/documents/';
const db = {}; let reloj = 1000; let interferir = 0; const pushes = [];
const doc = (ruta) => db[ruta];
const leerFS = (ruta) => db[ruta] && g.desdeFirestore({ mapValue: { fields: db[ruta].fields } });
global.fetch = async (url, opt = {}) => {
  const J = (st, o) => ({ ok: st < 300, status: st, json: async () => o });
  if (url.includes('accounts:lookup')) { const t = JSON.parse(opt.body).idToken; return t === 'admin' ? J(200, { users: [{ email: 'admin@iglesia.com' }] }) : t === 'otro' ? J(200, { users: [{ email: 'otro@x.com' }] }) : J(400, {}); }
  if (url.includes('oauth2')) return J(200, { access_token: 'AT' });
  if (url.includes('messages:send')) { const m = JSON.parse(opt.body).message; pushes.push(m); return m.token === 'tok-vencido' ? J(404, { error: { status: 'NOT_FOUND' } }) : J(200, {}); }
  if (url.startsWith(BASE)) {
    const [ruta, q] = url.slice(BASE.length).split('?');
    const m = opt.method || 'GET';
    if (m === 'GET') return db[ruta] ? J(200, { fields: db[ruta].fields, updateTime: db[ruta].v }) : J(404, { error: { status: 'NOT_FOUND' } });
    if (m === 'DELETE') { delete db[ruta]; return J(200, {}); }
    if (m === 'PATCH') {
      // Simula que otra persona escribe justo antes (para probar los reintentos)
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
const INV = 'artifacts/comunicaciones-app/public/data/config/inventario';
const PRIV = 'artifacts/comunicaciones-app/privado/inventario';
const llamar = async (body, tok, ip = '1.1.1.1') => {
  const res = { setHeader() {}, json(o) { this.body = o; } };
  await inv({ method: 'POST', headers: { ...(tok ? { authorization: 'Bearer ' + tok } : {}), 'x-forwarded-for': ip }, body }, res);
  return res;
};
(async () => {
  let r;
  // --- Permisos ---
  r = await llamar({ accion: 'guardarEquipo', equipo: { nombre: 'X' } }); assert.equal(r.statusCode, 401);
  r = await llamar({ accion: 'guardarEquipo', equipo: { nombre: 'X' } }, 'otro'); assert.equal(r.statusCode, 403);
  r = await llamar({ accion: 'cambiarCodigo', codigo: 'abcd' }, 'otro'); assert.equal(r.statusCode, 403);
  assert(!doc(INV) && !doc(PRIV)); pass('sin sesión de administrador no se puede agregar, editar ni cambiar el código');
  r = await llamar({ accion: 'hackear' }, 'admin'); assert.equal(r.statusCode, 400); pass('acciones desconocidas se rechazan');

  // --- Equipos ---
  r = await llamar({ accion: 'guardarEquipo', equipo: { nombre: '  Cámara Sony  ', codigo: 'cam-01', categoria: 'Cámaras', marca: 'Sony', referencia: 'HXR-NX100', fechaIngreso: '2024-03-15', estado: 'bueno', enUso: true, cantidad: '1', observaciones: 'Con estuche', ubicacion: 'Cabina', serie: 'S123' } }, 'admin');
  assert.equal(r.statusCode, 200); const cam = r.body.equipo;
  let d = leerFS(INV);
  assert.equal(d.equipos.length, 1); assert.equal(d.equipos[0].nombre, 'Cámara Sony'); assert.equal(d.equipos[0].codigo, 'CAM-01'); assert.equal(d.equipos[0].enUso, true); assert.equal(d.equipos[0].cantidad, 1);
  pass('agregar equipo: guarda todos los campos limpios', JSON.stringify(d.equipos[0]).slice(0, 160) + '…');
  r = await llamar({ accion: 'guardarEquipo', equipo: { nombre: 'Micrófono Shure', codigo: 'MIC-01', categoria: 'Audio / Micrófonos', cantidad: 4, estado: 'raro', fechaIngreso: '' } }, 'admin');
  const mic = r.body.equipo; assert.equal(mic.estado, 'bueno'); assert.equal(mic.cantidad, 4); pass('estado desconocido queda como "Bueno"; cantidad se respeta');
  r = await llamar({ accion: 'guardarEquipo', equipo: { nombre: 'Otra', codigo: 'cam-01' } }, 'admin'); assert.equal(r.statusCode, 409); pass('no permite dos equipos con el mismo código', r.body.error);
  r = await llamar({ accion: 'guardarEquipo', equipo: { nombre: '' } }, 'admin'); assert.equal(r.statusCode, 400); pass('nombre obligatorio', r.body.error);
  r = await llamar({ accion: 'guardarEquipo', equipo: { nombre: 'X', fechaIngreso: '2024-13-45' } }, 'admin'); assert.equal(r.statusCode, 400); pass('fecha inválida se rechaza');
  r = await llamar({ accion: 'guardarEquipo', equipo: { ...cam, enUso: false, observaciones: 'Sin estuche' } }, 'admin');
  d = leerFS(INV); assert.equal(d.equipos.length, 2); assert.equal(d.equipos[0].enUso, false); assert.equal(d.equipos[0].observaciones, 'Sin estuche'); assert.equal(d.equipos[0].creado, cam.creado);
  pass('modificar equipo: actualiza sin duplicar y conserva la fecha de creación');

  // --- Código del grupo ---
  r = await llamar({ accion: 'reportar', equipoId: cam.id, autor: 'Ana', texto: 'Cargador no sirve', codigo: '1234' });
  assert.equal(r.statusCode, 409); pass('sin código definido no se puede reportar', r.body.error);
  r = await llamar({ accion: 'cambiarCodigo', codigo: '12 3' }, 'admin'); assert.equal(r.statusCode, 400); pass('el código debe ser de 4 a 12 letras/números', r.body.error);
  r = await llamar({ accion: 'cambiarCodigo', codigo: 'Iglesia2026' }, 'admin'); assert.equal(r.statusCode, 200);
  const priv = leerFS(PRIV); assert(priv.codigoHash && !JSON.stringify(priv).includes('Iglesia2026'));
  assert(!JSON.stringify(leerFS(INV)).includes('Iglesia2026'));
  pass('el código se guarda cifrado y en un lugar privado (no en el inventario público)');
  r = await llamar({ accion: 'estado', dispositivoId: '' }, 'admin'); assert.equal(r.body.codigoDefinido, true); pass('el administrador puede ver si el código está definido');

  // --- Reportar ---
  r = await llamar({ accion: 'reportar', equipoId: cam.id, autor: 'Ana', texto: 'Cargador no sirve', codigo: 'otro' });
  assert.equal(r.statusCode, 403); pass('código incorrecto: no reporta', r.body.error);
  r = await llamar({ accion: 'reportar', equipoId: cam.id, autor: 'Ana', texto: 'Cargador no sirve', codigo: 'IGLESIA2026' });
  assert.equal(r.statusCode, 200, JSON.stringify(r.body));
  d = leerFS(INV); const rep = d.reportes[0];
  assert.equal(d.reportes.length, 1); assert.equal(rep.autor, 'Ana'); assert.equal(rep.texto, 'Cargador no sirve'); assert.equal(rep.estado, 'abierto');
  assert.equal(d.equipos.find(e => e.id === cam.id).estado, 'novedad');
  pass('reporte registrado (el código no distingue mayúsculas) y el equipo pasa a "Con novedad"');
  r = await llamar({ accion: 'reportar', equipoId: cam.id, autor: 'A', texto: 'x', codigo: 'Iglesia2026' }); assert.equal(r.statusCode, 400); pass('valida nombre y descripción', r.body.error);
  r = await llamar({ accion: 'reportar', equipoId: 'noexiste', autor: 'Ana', texto: 'algo pasa', codigo: 'Iglesia2026' }); assert.equal(r.statusCode, 404); pass('equipo inexistente');
  // equipo en estado malo no cambia a novedad
  await llamar({ accion: 'guardarEquipo', equipo: { ...mic, estado: 'malo' } }, 'admin');
  await llamar({ accion: 'reportar', equipoId: mic.id, autor: 'Luis', texto: 'Sigue sin sonar', codigo: 'Iglesia2026' });
  assert.equal(leerFS(INV).equipos.find(e => e.id === mic.id).estado, 'malo'); pass('si el equipo ya está "Malo", sigue en "Malo" al reportar');

  // --- Bloqueo por intentos fallidos ---
  for (let i = 0; i < 5; i++) { r = await llamar({ accion: 'reportar', equipoId: cam.id, autor: 'Xavi', texto: 'prueba', codigo: 'mal' + i }, null, '9.9.9.9'); assert.equal(r.statusCode, 403); }
  r = await llamar({ accion: 'reportar', equipoId: cam.id, autor: 'Xavi', texto: 'prueba', codigo: 'Iglesia2026' }, null, '9.9.9.9');
  assert.equal(r.statusCode, 429); pass('tras 5 códigos incorrectos se bloquea esa conexión 15 minutos', r.body.error);
  r = await llamar({ accion: 'reportar', equipoId: cam.id, autor: 'Sara', texto: 'Lente sucio', codigo: 'Iglesia2026' }, null, '2.2.2.2');
  assert.equal(r.statusCode, 200); pass('las demás personas pueden seguir reportando');
  await llamar({ accion: 'cambiarCodigo', codigo: 'Nuevo123' }, 'admin');
  r = await llamar({ accion: 'reportar', equipoId: cam.id, autor: 'Ana', texto: 'otra cosa', codigo: 'Iglesia2026' }, null, '3.3.3.3');
  assert.equal(r.statusCode, 403); pass('al cambiar el código, el anterior deja de servir');
  r = await llamar({ accion: 'reportar', equipoId: cam.id, autor: 'Ana', texto: 'otra cosa', codigo: 'Nuevo123' }, null, '9.9.9.9');
  assert.equal(r.statusCode, 200); pass('cambiar el código también desbloquea');

  // --- Resolver / eliminar reportes ---
  d = leerFS(INV); const abiertosCam = d.reportes.filter(x => x.equipoId === cam.id && x.estado === 'abierto');
  r = await llamar({ accion: 'resolverReporte', reporteId: rep.id, nota: 'Se compró cargador nuevo', estadoFinal: 'bueno' }, 'admin');
  d = leerFS(INV); const res1 = d.reportes.find(x => x.id === rep.id);
  assert.equal(res1.estado, 'resuelto'); assert.equal(res1.nota, 'Se compró cargador nuevo'); assert.equal(res1.resueltoPor, 'admin@iglesia.com'); assert(res1.resuelto);
  assert.equal(d.equipos.find(e => e.id === cam.id).estado, 'bueno');
  pass('resolver: queda en el historial con nota y fecha, y el equipo toma el estado elegido', `${abiertosCam.length} abiertos antes`);
  r = await llamar({ accion: 'resolverReporte', reporteId: rep.id }, 'otro'); assert.equal(r.statusCode, 403); pass('solo el administrador resuelve');
  const otro = d.reportes.find(x => x.estado === 'abierto');
  await llamar({ accion: 'eliminarReporte', reporteId: otro.id }, 'admin');
  assert(!leerFS(INV).reportes.some(x => x.id === otro.id)); pass('el administrador puede borrar un reporte falso');

  // --- Concurrencia: otra escritura en medio → reintenta sin perder datos ---
  interferir = 2;
  r = await llamar({ accion: 'reportar', equipoId: mic.id, autor: 'Ana', texto: 'Pila agotada', codigo: 'Nuevo123' }, null, '4.4.4.4');
  assert.equal(r.statusCode, 200); assert(leerFS(INV).reportes.some(x => x.texto === 'Pila agotada'));
  pass('si alguien escribe al mismo tiempo, se reintenta y no se pierde nada');

  // --- Avisos al administrador ---
  const DISP = 'artifacts/comunicaciones-app/public/data/dispositivos/';
  const idA = 'a'.repeat(40), idB = 'b'.repeat(40);
  r = await llamar({ accion: 'registrarAvisos', dispositivoId: idA }, 'admin'); assert.equal(r.statusCode, 404); pass('para recibir avisos, primero hay que activar la campana', r.body.error);
  db[DISP + idA] = { fields: g.aFirestore({ token: 'tok-admin' }).mapValue.fields, v: 'x' };
  db[DISP + idB] = { fields: g.aFirestore({ token: 'tok-vencido' }).mapValue.fields, v: 'y' };
  r = await llamar({ accion: 'registrarAvisos', dispositivoId: idA }, 'admin'); assert.equal(r.statusCode, 200);
  await llamar({ accion: 'registrarAvisos', dispositivoId: idB }, 'admin');
  r = await llamar({ accion: 'estado', dispositivoId: idA }, 'admin'); assert.equal(r.body.avisosEnEsteDispositivo, true);
  pushes.length = 0;
  r = await llamar({ accion: 'reportar', equipoId: cam.id, autor: 'Luis', texto: 'Batería no carga', codigo: 'Nuevo123' }, null, '5.5.5.5');
  assert.equal(r.body.avisados, 1); assert.equal(pushes.length, 2);
  assert.equal(pushes[0].data.title, '🛠️ Novedad: CAM-01 · Cámara Sony'); assert.equal(pushes[0].data.body, 'Luis: Batería no carga'); assert.equal(pushes[0].data.url, '/?inventario=1');
  assert.deepEqual(leerFS(PRIV).adminDispositivos, [idA]); assert(!db[DISP + idB]);
  pass('al reportar se avisa SOLO a los celulares del administrador; los vencidos se limpian', pushes[0].data.title + ' — ' + pushes[0].data.body);

  // --- Eliminar equipo (y sus reportes) ---
  await llamar({ accion: 'eliminarEquipo', id: mic.id }, 'admin');
  d = leerFS(INV); assert(!d.equipos.some(e => e.id === mic.id) && !d.reportes.some(x => x.equipoId === mic.id)); pass('eliminar equipo borra también sus reportes');

  // --- Poda de historial ---
  const muchos = Array.from({ length: 400 }, (_, i) => ({ id: 'r' + i, estado: 'resuelto', resuelto: i, fecha: i })).concat([{ id: 'ab', estado: 'abierto', fecha: 1 }]);
  const podados = inv.podarReportes(muchos); assert.equal(podados.length, 301); assert(podados.some(x => x.id === 'ab')); assert(podados.some(x => x.id === 'r399') && !podados.some(x => x.id === 'r0'));
  pass('el historial guarda todos los abiertos y los 300 resueltos más recientes');
})().catch(e => { console.error('FAIL', e); process.exit(1); });
