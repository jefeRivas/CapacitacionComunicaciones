require('../helpers/fecha.js');
const path = require('path');
const H = path.join(__dirname, '..', 'helpers'), NM = path.join(__dirname, '..', 'node_modules'), OUT = path.join(__dirname, '..', 'salida');
require('fs').mkdirSync(OUT, { recursive: true });
// Prueba de punta a punta: administrador y miembro usando la app real, con la función real /api/inventario
// conectada a un Firestore simulado compartido.
const { chromium } = require('playwright'); const fs = require('fs'); const crypto = require('crypto'); const assert = require('assert');
const REPO = path.join(__dirname, '..', '..'), sdk = NM + '/firebase/';
const XLSX = require(path.join(NM, 'xlsx'));
const pass = (n, ok, x = '') => { console.log((ok ? 'PASS ' : 'FAIL ') + n + (x ? ' -> ' + x : '')); if (!ok) process.exitCode = 1; };

// ---- Servidor: función real + Firestore simulado ----
const { privateKey } = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 });
process.env.FIREBASE_SERVICE_ACCOUNT = JSON.stringify({ project_id: 'p', client_email: 's@x.iam.gserviceaccount.com', private_key: privateKey.export({ type: 'pkcs8', format: 'pem' }) });
process.env.ADMIN_EMAILS = 'admin@iglesia.com';
const g = require(REPO + '/api/_lib/google');
const api = require(REPO + '/api/inventario');
const BASE = 'https://firestore.googleapis.com/v1/projects/p/databases/(default)/documents/';
const db = {}; let ver = 0; const pushes = [];
global.fetch = async (url, opt = {}) => {
  const J = (st, o) => ({ ok: st < 300, status: st, json: async () => o });
  if (url.includes('accounts:lookup')) return JSON.parse(opt.body).idToken === 'ID-TOKEN-ADMIN' ? J(200, { users: [{ email: 'admin@iglesia.com' }] }) : J(400, {});
  if (url.includes('oauth2')) return J(200, { access_token: 'AT' });
  if (url.includes('messages:send')) { pushes.push(JSON.parse(opt.body).message); return J(200, {}); }
  const [ruta, q] = url.slice(BASE.length).split('?'); const m = opt.method || 'GET';
  if (m === 'GET') return db[ruta] ? J(200, { fields: db[ruta].fields, updateTime: db[ruta].v }) : J(404, {});
  if (m === 'DELETE') { delete db[ruta]; return J(200, {}); }
  const p = new URLSearchParams(q || '');
  if (p.has('currentDocument.updateTime') && (!db[ruta] || db[ruta].v !== p.get('currentDocument.updateTime'))) return J(400, { error: { status: 'FAILED_PRECONDITION' } });
  db[ruta] = { fields: JSON.parse(opt.body).fields, v: 'v' + (++ver) }; return J(200, {});
};
const INV = 'artifacts/comunicaciones-app/public/data/config/inventario';
const leerInv = () => db[INV] ? g.desdeFirestore({ mapValue: { fields: db[INV].fields } }) : null;
const paginas = [];
async function rutaApi(route) {
  const req = route.request();
  const res = { headers: {}, setHeader() {}, json(o) { this.body = o; } };
  await api({ method: req.method(), headers: { ...req.headers(), 'x-forwarded-for': '7.7.7.7' }, body: req.postData() }, res);
  // Firestore "en vivo": se avisa a todas las páginas abiertas
  const d = leerInv(); if (d) for (const pg of paginas) await pg.evaluate(([p, x]) => window.__emit && window.__emit(p, x), [INV, d]).catch(() => {});
  route.fulfill({ status: res.statusCode || 200, contentType: 'application/json', body: JSON.stringify(res.body) });
}
async function abrir(b, vp, authFile, extra = {}) {
  const ctx = await b.newContext({ viewport: vp, acceptDownloads: true, ...extra });
  await require(H + '/cdn.js')(ctx);
  // La herramienta de Excel viene incluida en la app: si intentara descargarse de internet, la prueba lo bloquea
  await ctx.route(/cdnjs\.cloudflare\.com\/ajax\/libs\/xlsx/, r => r.abort());
  await ctx.route('https://www.gstatic.com/firebasejs/11.6.1/*', r => { const n = new URL(r.request().url()).pathname.split('/').pop();
    if (n === 'firebase-firestore.js') return r.fulfill({ contentType: 'text/javascript', body: fs.readFileSync(H + '/fs-mock-inv.js') });
    if (n === 'firebase-auth.js') return r.fulfill({ contentType: 'text/javascript', body: fs.readFileSync(H + '/' + authFile) });
    r.fulfill({ contentType: 'text/javascript', body: fs.readFileSync(sdk + n.replace('real-', '')) }); });
  await ctx.route('**/api/inventario', rutaApi);
  await ctx.route(/\/api\/(recordatorios|notify)/, r => r.fulfill({ contentType: 'application/json', body: '{"ok":true}' }));
  const page = await ctx.newPage(); page.errs = []; page.on('pageerror', e => page.errs.push(e.message));
  page.on('dialog', d => d.accept());
  await page.goto('http://localhost:8771/', { waitUntil: 'load' }); await page.waitForTimeout(1200);
  await page.evaluate(() => { document.querySelectorAll('.open').forEach(e => e.classList.remove('open')); document.body.classList.remove('overflow-hidden'); });
  paginas.push(page);
  return { ctx, page };
}
const tarjetas = (page) => page.$$eval('#inv-lista article', as => as.map(a => a.innerText.replace(/\s+/g, ' ').trim()));

(async () => {
  const b = await chromium.launch({ channel: 'chromium' });
  for (const [vista, vp] of [['movil', { width: 390, height: 844 }], ['escritorio', { width: 1280, height: 900 }]]) {
    console.log('===== ' + vista);
    for (const k of Object.keys(db)) delete db[k]; paginas.length = 0; pushes.length = 0;
    const A = await abrir(b, vp, 'auth-mock.js');           // administrador
    const M = await abrir(b, vp, 'auth-mock-anon.js');      // miembro sin sesión
    const adm = A.page, mie = M.page;

    // --- Navegación ---
    if (vista === 'movil') { await adm.click('#bottom-nav [data-target="more"], #bottom-nav button:has-text("Más")'); await adm.waitForTimeout(300); await adm.click('.more-tile[data-target="inventario"]'); }
    else await adm.click('#main-nav [data-target="inventario"]');
    await adm.waitForTimeout(300);
    pass('la sección Inventario se abre desde el menú', await adm.isVisible('#inventario'));
    pass('administrador: ve la barra de administración y el inventario vacío', await adm.isVisible('#inv-admin-bar') && (await adm.textContent('#inv-vacio')).includes('Agregar equipo'));
    await mie.evaluate(() => window.openTab('inventario')); await mie.waitForTimeout(200);
    pass('miembro: no ve la barra de administración, sí el enlace "Administrar"', !(await mie.isVisible('#inv-admin-bar')) && await mie.isVisible('#inv-login-btn'));

    // --- Agregar equipos ---
    await adm.click('#inv-admin-bar button:has-text("Agregar equipo")'); await adm.waitForFunction(() => document.activeElement.id === 'inv-nombre'); await adm.waitForTimeout(200);
    pass('el código se sugiere solo según la categoría', (await adm.inputValue('#inv-codigo')) === 'CAM-01');
    await adm.fill('#inv-nombre', 'Cámara Sony'); await adm.fill('#inv-marca', 'Sony'); await adm.fill('#inv-referencia', 'HXR-NX100');
    await adm.fill('#inv-serie', 'S-998877'); await adm.fill('#inv-ubicacion', 'Cabina'); await adm.fill('#inv-fecha', '2024-03-15');
    await adm.fill('#inv-observaciones', 'Incluye estuche y 2 baterías');
    await adm.screenshot({ path: `${OUT}/inv-form-${vista}.png` });
    await adm.click('#inv-guardar-btn'); await adm.waitForTimeout(600);
    let t = await tarjetas(adm);
    pass('equipo agregado y visible con sus datos', t.length === 1 && ['CAM-01', 'Cámara Sony', 'Sony · HXR-NX100', 'Cabina', 'Ingreso 15/03/2024', 'Serie S-998877', 'Bueno', 'En uso', 'Incluye estuche'].every(x => t[0].includes(x)), t[0]);
    await adm.click('#inv-admin-bar button:has-text("Agregar equipo")'); await adm.waitForFunction(() => document.activeElement.id === 'inv-nombre'); await adm.waitForTimeout(200);
    await adm.selectOption('#inv-categoria', 'Audio / Micrófonos');
    pass('al cambiar la categoría cambia el código sugerido', (await adm.inputValue('#inv-codigo')) === 'MIC-01');
    await adm.fill('#inv-nombre', 'Micrófono inalámbrico Shure'); await adm.fill('#inv-marca', 'Shure'); await adm.fill('#inv-cantidad', '4');
    await adm.click('#inv-estado-opciones label:has-text("Malo")'); await adm.uncheck('#inv-enuso');
    await adm.click('#inv-guardar-btn'); await adm.waitForTimeout(600);
    await adm.click('#inv-admin-bar button:has-text("Agregar equipo")'); await adm.waitForFunction(() => document.activeElement.id === 'inv-nombre'); await adm.selectOption('#inv-categoria', 'Energía / Plantas');
    await adm.fill('#inv-nombre', 'Planta de sonido'); await adm.fill('#inv-ubicacion', 'Cabina'); await adm.click('#inv-guardar-btn'); await adm.waitForTimeout(600);
    t = await tarjetas(adm);
    pass('3 equipos; ordenados con los malos primero', t.length === 3 && t[0].includes('Micrófono inalámbrico Shure × 4') && t[0].includes('Malo') && t[0].includes('Sin usar'), t.map(x => x.slice(0, 40)).join(' | '));
    t = await tarjetas(mie);
    pass('el miembro ve los cambios en vivo', t.length === 3);

    // --- Validación y edición ---
    await adm.click('#inv-admin-bar button:has-text("Agregar equipo")'); await adm.waitForFunction(() => document.activeElement.id === 'inv-nombre'); await adm.fill('#inv-nombre', 'Otra cámara'); await adm.fill('#inv-codigo', 'cam-01');
    await adm.click('#inv-guardar-btn'); await adm.waitForTimeout(500);
    pass('código repetido: avisa y no guarda', (await adm.textContent('#alert-msg')).includes('CAM-01') && (await tarjetas(adm)).length === 3);
    await adm.evaluate(() => { document.getElementById('alert-modal').classList.remove('open'); window.cerrarModalInv('inv-equipo-modal'); });
    const idCam = leerInv().equipos.find(e => e.codigo === 'CAM-01').id;
    await adm.click(`[data-acc="editar"][data-id="${idCam}"]`); await adm.waitForTimeout(200);
    pass('editar carga los datos del equipo', (await adm.inputValue('#inv-nombre')) === 'Cámara Sony' && (await adm.inputValue('#inv-codigo')) === 'CAM-01');
    await adm.fill('#inv-observaciones', 'Incluye estuche, 2 baterías y trípode'); await adm.click('#inv-guardar-btn'); await adm.waitForTimeout(600);
    pass('editar guarda los cambios', leerInv().equipos.find(e => e.id === idCam).observaciones.includes('trípode') && leerInv().equipos.length === 3);
    await adm.click(`[data-acc="uso"][data-id="${idCam}"]`); await adm.waitForTimeout(600);
    pass('interruptor "En uso" cambia al instante', leerInv().equipos.find(e => e.id === idCam).enUso === false);
    await adm.click(`[data-acc="uso"][data-id="${idCam}"]`); await adm.waitForTimeout(600);

    // --- Filtros ---
    await adm.click('#inv-resumen [data-chip="malo"]'); await adm.waitForTimeout(200);
    t = await tarjetas(adm); pass('filtro por estado (recuadro "Malo")', t.length === 1 && t[0].includes('Shure'));
    await adm.click('#inv-resumen [data-chip=""]'); await adm.fill('#inv-buscar', 'cabina'); await adm.waitForTimeout(200);
    t = await tarjetas(adm); pass('búsqueda por texto (ubicación "cabina")', t.length === 2);
    await adm.fill('#inv-buscar', ''); await adm.selectOption('#inv-f-uso', 'no'); await adm.waitForTimeout(200);
    t = await tarjetas(adm); pass('filtro "Sin usar"', t.length === 1 && t[0].includes('Shure'));
    await adm.selectOption('#inv-f-uso', ''); await adm.waitForTimeout(200);
    const resumen = (await adm.$$eval('#inv-resumen [data-chip]', bs => bs.map(x => x.innerText.replace(/\s+/g, ' ')))).join(' | ');
    pass('resumen con totales', resumen === 'Equipos 3 | Bueno 2 | Con novedad 0 | Malo 1 | En uso 2', resumen);
    await adm.screenshot({ path: `${OUT}/inv-admin-${vista}.png`, fullPage: vista === 'escritorio' });

    // --- Código del grupo (Configurar → Equipo) ---
    await M.page.click(`[data-acc="reportar"][data-id="${idCam}"]`); await mie.waitForTimeout(200);
    await mie.selectOption('#inv-rep-autor', 'Ana'); await mie.fill('#inv-rep-texto', 'Cargador no sirve'); await mie.fill('#inv-rep-codigo', '1234');
    await mie.click('#inv-rep-btn'); await mie.waitForTimeout(500);
    pass('sin código definido: el miembro recibe un mensaje claro', (await mie.textContent('#alert-msg')).includes('aún no ha definido el código'));
    await mie.evaluate(() => document.getElementById('alert-modal').classList.remove('open'));
    await adm.click('button[title="Configurar Programación"]'); await adm.waitForTimeout(400); await adm.click('#admin-tab-equipo'); await adm.waitForTimeout(600);
    pass('Configurar muestra que aún no hay código', (await adm.textContent('#cfg-inv-codigo-estado')).includes('Aún no hay código'));
    await adm.fill('#cfg-inv-codigo', 'Gracia26'); await adm.click('#cfg-inv-codigo-btn'); await adm.waitForTimeout(800);
    pass('el administrador define el código desde Configurar', (await adm.textContent('#alert-title')) === 'Código guardado' && (await adm.textContent('#cfg-inv-codigo-estado')).includes('Hay un código'));
    await adm.evaluate(() => { document.querySelectorAll('.open').forEach(e => e.classList.remove('open')); document.body.classList.remove('overflow-hidden'); window.openTab('inventario'); });

    // --- Reportar novedad (miembro) ---
    await mie.fill('#inv-rep-codigo', 'malo'); await mie.click('#inv-rep-btn'); await mie.waitForTimeout(500);
    pass('código incorrecto: no se registra', (await mie.textContent('#alert-msg')).includes('no es correcto') && !leerInv().reportes.length);
    await mie.evaluate(() => document.getElementById('alert-modal').classList.remove('open'));
    await mie.fill('#inv-rep-codigo', 'gracia26'); await mie.click('#inv-rep-btn'); await mie.waitForTimeout(700);
    pass('reporte enviado con el código correcto', (await mie.textContent('#alert-title')) === '¡Reporte enviado!', await mie.textContent('#alert-msg'));
    await mie.evaluate(() => document.getElementById('alert-modal').classList.remove('open'));
    t = await tarjetas(mie); const tCam = t.find(x => x.includes('Cámara Sony'));
    pass('todos ven la novedad y el equipo pasa a "Con novedad"', tCam.includes('Con novedad') && /novedades abiertas \(1\)/i.test(tCam) && tCam.includes('Cargador no sirve') && tCam.includes('Ana'), tCam);
    pass('el miembro no ve botones de resolver/borrar', !tCam.includes('Resuelta') && !tCam.includes('Borrar'));
    await mie.locator(`[data-acc="reportar"][data-id="${idCam}"]`).scrollIntoViewIfNeeded();
    await mie.screenshot({ path: `${OUT}/inv-miembro-${vista}.png` });
    await mie.click(`[data-acc="reportar"][data-id="${idCam}"]`); await mie.waitForTimeout(200);
    pass('la próxima vez recuerda su nombre y el código', (await mie.inputValue('#inv-rep-autor')) === 'Ana' && (await mie.inputValue('#inv-rep-codigo')) === 'gracia26');
    await mie.selectOption('#inv-rep-autor', '__otro');
    pass('"Otra persona…" permite escribir el nombre', await mie.isVisible('#inv-rep-autor-otro'));
    await mie.fill('#inv-rep-autor-otro', 'Visitante Juan'); await mie.fill('#inv-rep-texto', 'Lente rayado'); await mie.click('#inv-rep-btn'); await mie.waitForTimeout(700);
    await mie.evaluate(() => document.getElementById('alert-modal').classList.remove('open'));

    // --- Resolver (administrador) ---
    t = await tarjetas(adm); pass('el administrador ve 2 novedades abiertas', t.find(x => x.includes('Cámara Sony')).toLowerCase().includes('novedades abiertas (2)'));
    const rep = leerInv().reportes.find(r => r.texto === 'Cargador no sirve');
    await adm.click(`[data-acc="resolver"][data-id="${rep.id}"]`); await adm.waitForTimeout(200);
    pass('al resolver con otra novedad abierta, sugiere dejarlo "Con novedad"', (await adm.inputValue('#inv-res-estado')) === 'novedad' && await adm.isVisible('#inv-res-aviso'));
    await adm.fill('#inv-res-nota', 'Se compró cargador nuevo'); await adm.click('#inv-res-btn'); await adm.waitForTimeout(700);
    const rep2 = leerInv().reportes.find(r => r.texto === 'Lente rayado');
    await adm.click(`[data-acc="resolver"][data-id="${rep2.id}"]`); await adm.waitForTimeout(200);
    pass('con la última novedad sugiere "Bueno"', (await adm.inputValue('#inv-res-estado')) === 'bueno');
    await adm.click('#inv-res-btn'); await adm.waitForTimeout(700);
    t = await tarjetas(mie); const tCam2 = t.find(x => x.includes('Cámara Sony'));
    pass('resuelto: el equipo vuelve a "Bueno" y la novedad pasa al historial', tCam2.includes('Bueno') && !/novedades abiertas/i.test(tCam2) && tCam2.includes('Historial de novedades (2)'), tCam2);
    await mie.click('#inv-lista details summary >> nth=0'); await mie.waitForTimeout(200);
    pass('el historial muestra la nota de solución', (await tarjetas(mie)).join().includes('Se compró cargador nuevo'));

    // --- Exportar a Excel ---
    const [descarga] = await Promise.all([adm.waitForEvent('download', { timeout: 15000 }), adm.click('#inv-admin-bar button:has-text("Excel")')]);
    const ruta = `${OUT}/inv-${vista}.xlsx`; await descarga.saveAs(ruta);
    const libro = XLSX.readFile(ruta); const filas = XLSX.utils.sheet_to_json(libro.Sheets['Equipos']);
    pass('Excel: una sola hoja "Equipos" (sin novedades)', libro.SheetNames.join() === 'Equipos', descarga.suggestedFilename());
    pass('Excel: columnas y datos correctos', filas.length === 3 && Object.keys(filas[0]).join(',') === 'Código,Nombre,Categoría,Marca,Referencia,N.º de serie,Ubicación,Cantidad,Fecha de ingreso,Estado,En uso,Observaciones'
      && filas[0]['Código'] === 'CAM-01' && filas[0]['Estado'] === 'Bueno' && filas[0]['En uso'] === 'Sí' && filas[0]['Fecha de ingreso'] === '15/03/2024' && filas.find(f => f['Código'] === 'MIC-01')['Cantidad'] === 4,
      JSON.stringify(filas[0]));

    // --- PDF / Imprimir ---
    await adm.evaluate(() => { window.print = () => { window.__impreso = document.body.classList.contains('imprimiendo-inv'); }; });
    await adm.click('#inv-admin-bar button:has-text("PDF")'); await adm.waitForTimeout(300);
    const imp = await adm.evaluate(() => ({ ok: window.__impreso, filas: document.querySelectorAll('#inv-print tbody tr').length, txt: document.getElementById('inv-print').innerText }));
    pass('PDF: prepara el informe con todos los equipos y abre la impresión', imp.ok === true && imp.filas === 3 && imp.txt.includes('Inventario de equipos') && imp.txt.includes('Total: 3'), imp.filas + ' filas');
    if (vista === 'escritorio') {
      await adm.evaluate(() => document.body.classList.add('imprimiendo-inv'));
      await adm.pdf({ path: `${OUT}/inventario.pdf`, format: 'A4', landscape: true, printBackground: true });
      await adm.evaluate(() => document.body.classList.remove('imprimiendo-inv'));
      pass('PDF generado', fs.statSync(`${OUT}/inventario.pdf`).size > 5000);
    }

    // --- Avisos al administrador ---
    const idDisp = 'c'.repeat(40);
    db['artifacts/comunicaciones-app/public/data/dispositivos/' + idDisp] = { fields: g.aFirestore({ token: 'tok-admin' }).mapValue.fields, v: 'z' };
    await adm.evaluate((id) => { localStorage.setItem('push_dispositivo_id', id); }, idDisp);
    await adm.context().grantPermissions(['notifications']);
    await adm.evaluate(() => window.activarAvisosInv && null);
    await adm.reload({ waitUntil: 'load' }); await adm.waitForTimeout(1500);
    await adm.evaluate(() => { document.querySelectorAll('.open').forEach(e => e.classList.remove('open')); window.openTab('inventario'); });
    pass('el administrador ve la opción "Recibir avisos aquí"', (await adm.textContent('#inv-avisos')).includes('no recibe avisos'));
    await adm.click('#inv-avisos button'); await adm.waitForTimeout(800);
    pass('activa los avisos de novedades en su celular', (await adm.textContent('#alert-title')) === 'Avisos activados' && (await adm.textContent('#inv-avisos')).includes('Recibes en este celular'));
    pushes.length = 0;
    await mie.click(`[data-acc="reportar"][data-id="${idCam}"]`); await mie.waitForTimeout(200);
    await mie.selectOption('#inv-rep-autor', 'Luis'); await mie.fill('#inv-rep-texto', 'No enciende'); await mie.click('#inv-rep-btn'); await mie.waitForTimeout(700);
    pass('al reportar, al administrador le llega la notificación', pushes.length === 1 && pushes[0].token === 'tok-admin' && pushes[0].data.title === '🛠️ Novedad: CAM-01 · Cámara Sony' && pushes[0].data.body === 'Luis: No enciende', pushes[0] && pushes[0].data.title);

    // --- Eliminar ---
    const idMic = leerInv().equipos.find(e => e.codigo === 'MIC-01').id;
    await adm.evaluate(() => document.getElementById('alert-modal').classList.remove('open'));
    await adm.click(`[data-acc="eliminar"][data-id="${idMic}"]`); await adm.waitForTimeout(700);
    pass('eliminar equipo', (await tarjetas(mie)).length === 2 && !leerInv().equipos.some(e => e.id === idMic));

    pass('sin errores de JavaScript (administrador)', adm.errs.length === 0, adm.errs.join(' | '));
    pass('sin errores de JavaScript (miembro)', mie.errs.length === 0, mie.errs.join(' | '));
    await A.ctx.close(); await M.ctx.close();
  }

  // --- Al tocar la notificación se abre el Inventario (no la programación) ---
  paginas.length = 0;
  const C = await b.newContext({ viewport: { width: 390, height: 844 } }); await require(H + '/cdn.js')(C);
  await C.route('https://www.gstatic.com/firebasejs/11.6.1/*', r => { const n = new URL(r.request().url()).pathname.split('/').pop();
    if (n === 'firebase-firestore.js') return r.fulfill({ contentType: 'text/javascript', body: fs.readFileSync(H + '/fs-mock-inv.js') });
    if (n === 'firebase-auth.js') return r.fulfill({ contentType: 'text/javascript', body: fs.readFileSync(H + '/auth-mock-anon.js') });
    r.fulfill({ contentType: 'text/javascript', body: fs.readFileSync(sdk + n.replace('real-', '')) }); });
  await C.route(/\/api\//, r => r.fulfill({ contentType: 'application/json', body: '{"ok":true}' }));
  const pc = await C.newPage();
  await pc.goto('http://localhost:8771/?inventario=1', { waitUntil: 'load' }); await pc.waitForTimeout(1500);
  pass('abrir la app desde el aviso (?inventario=1) muestra el Inventario', await pc.isVisible('#inventario') && !(await pc.$eval('#weekly-modal', e => e.classList.contains('open'))));
  await pc.goto('http://localhost:8771/', { waitUntil: 'load' }); await pc.waitForTimeout(1500);
  pass('abrir la app normal sigue mostrando la programación', await pc.$eval('#weekly-modal', e => e.classList.contains('open')));
  await b.close();
})().catch(e => { console.error('FAIL', e); process.exit(1); });
