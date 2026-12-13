// Peticiones: dos dispositivos a la vez (computador que escribe y celular que envía), con el código del grupo,
// cambios en vivo, formato de WhatsApp, copiar, imagen y empezar una lista nueva.
// /api/peticiones se simula aquí (las reglas del servidor se prueban en tests/unit/peticiones-api.test.js).
const path = require('path'); const fs = require('fs');
const H = path.join(__dirname, '..', 'helpers'), NM = path.join(__dirname, '..', 'node_modules'), OUT = path.join(__dirname, '..', 'salida');
fs.mkdirSync(OUT, { recursive: true });
const { chromium } = require('playwright');
const sdk = NM + '/firebase/';
const pass = (n, ok, x = '') => console.log((ok ? 'PASS ' : 'FAIL ') + n + (x ? ' -> ' + x : ''));
const VERSION = 'artifacts/comunicaciones-app/public/data/config/peticiones';

// ---- Servidor simulado: una sola lista compartida por todos los dispositivos ----
const servidor = { version: 0, actualizado: 0, saludos: [], peticiones: [], anuncios: [] };
let nId = 0; const paginas = [];
async function avisarCambio() {   // como el servidor real: cambia la versión pública y todos la escuchan en vivo
  for (const p of paginas) await p.evaluate(([ruta, v]) => window.__emit(ruta, { version: v, actualizado: Date.now() }), [VERSION, servidor.version]).catch(() => {});
}
async function api(route) {
  const b = JSON.parse(route.request().postData());
  const responder = (st, o) => route.fulfill({ status: st, contentType: 'application/json', body: JSON.stringify(o) });
  if (String(b.codigo || '').toLowerCase() !== 'culto24') return responder(403, { error: 'El código del grupo no es correcto.' });
  const datos = () => ({ version: servidor.version, actualizado: servidor.actualizado, saludos: servidor.saludos, peticiones: servidor.peticiones, anuncios: servidor.anuncios });
  if (b.accion === 'ver') return responder(200, { ok: true, datos: datos() });
  if (b.accion === 'agregar') servidor[b.seccion].push(...b.textos.map(t => ({ id: 'r' + (++nId), texto: t })));
  else if (b.accion === 'editar') servidor[b.seccion] = servidor[b.seccion].map(x => x.id === b.id ? { ...x, texto: b.texto } : x);
  else if (b.accion === 'quitar') servidor[b.seccion] = servidor[b.seccion].filter(x => x.id !== b.id);
  else if (b.accion === 'limpiar') { servidor.saludos = []; servidor.peticiones = []; servidor.anuncios = []; }
  else return responder(400, { error: 'Acción no válida.' });
  servidor.version++; servidor.actualizado = Date.now();
  await responder(200, { ok: true, datos: datos() });
  setTimeout(avisarCambio, 50);
}

async function dispositivo(b, vp, nombre) {
  const ctx = await b.newContext({ viewport: vp, acceptDownloads: true });
  await ctx.route('https://www.gstatic.com/firebasejs/11.6.1/*', r => { const n = new URL(r.request().url()).pathname.split('/').pop();
    if (n === 'firebase-firestore.js') return r.fulfill({ contentType: 'text/javascript', body: fs.readFileSync(H + '/fs-mock-inv.js') });
    if (n === 'firebase-auth.js') return r.fulfill({ contentType: 'text/javascript', body: fs.readFileSync(H + '/auth-mock-anon.js') });
    r.fulfill({ contentType: 'text/javascript', body: fs.readFileSync(sdk + n.replace('real-', '')) }); });
  await require(H + '/cdn.js')(ctx);
  await ctx.route('**/api/peticiones', api);
  await ctx.route(/^https:\/\/wa\.me\//, r => r.fulfill({ contentType: 'text/html', body: '<p>WhatsApp</p>' }));   // sin salir a internet
  await ctx.route(/youtube\.com|ytimg/, r => r.fulfill({ contentType: 'text/html', body: '<p>video</p>' }));
  const page = await ctx.newPage(); page.nombre = nombre; page.errs = []; page.on('pageerror', e => page.errs.push(e.message));
  page.dialogos = []; page.on('dialog', d => { page.dialogos.push(d.message()); d.accept(); });
  await page.goto('http://localhost:8770/', { waitUntil: 'load' }); await page.waitForTimeout(1200);
  await page.evaluate(() => { document.querySelectorAll('.open').forEach(e => e.classList.remove('open')); document.body.classList.remove('overflow-hidden'); });
  paginas.push(page);
  return { ctx, page };
}
const alerta = async (page) => { const t = await page.textContent('#alert-title'); await page.evaluate(() => document.getElementById('alert-modal').classList.remove('open')); return t; };
const lista = (page, sec) => page.$$eval(`#pet-${sec} [data-renglon]`, ls => ls.map(l => l.innerText.replace(/\s+/g, ' ').replace(/^–\s*/, '').trim()));

(async () => {
  const b = await chromium.launch({ channel: 'chromium' });
  const pc = await dispositivo(b, { width: 1280, height: 900 }, 'computador');
  const cel = await dispositivo(b, { width: 390, height: 844 }, 'celular');
  const A = pc.page, C = cel.page;

  // --- Acceso con el código del grupo ---
  await A.click('.tab-btn[data-target="peticiones"]'); await A.waitForTimeout(300);
  pass('la pestaña Peticiones está en el menú del computador', await A.isVisible('#peticiones'));
  pass('sin código, pide el código del grupo', await A.isVisible('#pet-codigo') && !(await A.isVisible('#pet-saludos')));
  await A.fill('#pet-codigo-input', 'equivocado'); await A.click('#pet-entrar'); await A.waitForTimeout(400);
  pass('con un código incorrecto no entra', (await alerta(A)) === 'No se pudo entrar' && await A.isVisible('#pet-codigo'));
  await A.fill('#pet-codigo-input', 'Culto24'); await A.press('#pet-codigo-input', 'Enter'); await A.waitForTimeout(500);
  pass('con el código correcto muestra las tres listas', await A.isVisible('#pet-saludos') && await A.isVisible('#pet-peticiones') && await A.isVisible('#pet-anuncios'));
  pass('indica que está en vivo', (await A.textContent('#pet-estado')).includes('En vivo'));
  pass('el código queda guardado en el dispositivo', (await A.evaluate(() => localStorage.getItem('inv_codigo'))) === 'Culto24');

  await C.click('.bn-btn[data-target="more"]'); await C.click('.more-tile[data-target="peticiones"]'); await C.waitForTimeout(300);
  pass('en el celular está en el menú «Más»', await C.isVisible('#peticiones') && await C.isVisible('#pet-codigo'));
  await C.fill('#pet-codigo-input', 'culto24'); await C.click('#pet-entrar'); await C.waitForTimeout(500);
  pass('el celular entra con el mismo código (sin importar mayúsculas)', await C.isVisible('#pet-enviar'));

  // --- Escribir en el computador, ver en el celular ---
  await A.fill('#pet-saludos .pet-nuevo', 'Fernando Garzon'); await A.press('#pet-saludos .pet-nuevo', 'Enter'); await A.waitForTimeout(500);
  pass('Enter agrega el renglón y limpia el campo', (await lista(A, 'saludos')).join() === 'Fernando Garzon' && (await A.inputValue('#pet-saludos .pet-nuevo')) === '');
  pass('el celular lo ve al instante, sin recargar', (await lista(C, 'saludos')).join() === 'Fernando Garzon');
  const mensaje = '*Saludos:*\n- Mariana Mayo\n- Juan Esteban Montoya\n\n*Peticiones:*\n- Diana obregon pide oración, viaja hoy al departamento del Chocó.\n- Orar por Abigail Hoyos que está de cumpleaños\n\n*Anuncios:*\n- Reunión de líderes inmediatamente termine el culto.';
  await A.fill('#pet-peticiones .pet-nuevo', mensaje); await A.click('#pet-peticiones .pet-agregar'); await A.waitForTimeout(800);
  pass('pegar un mensaje completo reparte cada renglón en su lista', (await lista(A, 'saludos')).length === 3 && (await lista(A, 'peticiones')).length === 2 && (await lista(A, 'anuncios')).length === 1, JSON.stringify([await lista(A, 'saludos'), await lista(A, 'anuncios')]));
  const esperado = '*Saludos:*\n- Fernando Garzon\n- Mariana Mayo\n- Juan Esteban Montoya\n\n*Peticiones:*\n- Diana obregon pide oración, viaja hoy al departamento del Chocó.\n- Orar por Abigail Hoyos que está de cumpleaños\n\n*Anuncios:*\n- Reunión de líderes inmediatamente termine el culto.';
  pass('el celular muestra el mensaje listo con el formato de WhatsApp', (await C.textContent('#pet-texto')) === esperado, JSON.stringify(await C.textContent('#pet-texto')));

  // --- Corregir y quitar desde cualquiera ---
  await C.click('#pet-peticiones [data-renglon] >> nth=1 >> .pet-editar-btn'); await C.waitForTimeout(150);
  await C.fill('#pet-peticiones .pet-editar', 'Orar por Abigail Hoyos, está de cumpleaños hoy'); await C.press('#pet-peticiones .pet-editar', 'Enter'); await C.waitForTimeout(500);
  pass('corregir un renglón desde el celular se ve en el computador', (await lista(A, 'peticiones'))[1] === 'Orar por Abigail Hoyos, está de cumpleaños hoy', (await lista(A, 'peticiones')).join(' | '));
  await A.click('#pet-saludos [data-renglon]:has-text("Mariana Mayo") .pet-quitar'); await A.waitForTimeout(500);
  pass('quitar un renglón en el computador se ve en el celular', (await lista(C, 'saludos')).join() === 'Fernando Garzon,Juan Esteban Montoya');

  // --- Enviar ---
  const [pop] = await Promise.all([A.waitForEvent('popup'), A.click('#pet-whatsapp')]);
  const urlWA = decodeURIComponent(pop.url().split('text=')[1] || '');
  pass('«Enviar por WhatsApp» abre WhatsApp con el mensaje escrito', pop.url().startsWith('https://wa.me/?text=') && urlWA.startsWith('*Saludos:*\n- Fernando Garzon') && urlWA.includes('*Anuncios:*'), pop.url().slice(0, 80));
  await pop.close().catch(() => {});
  await pc.ctx.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: 'http://localhost:8770' });
  await A.click('#pet-copiar'); await A.waitForTimeout(300);
  pass('copiar el texto', (await alerta(A)) === 'Texto copiado' && (await A.evaluate(() => navigator.clipboard.readText())) === (await A.textContent('#pet-texto')));
  const [img] = await Promise.all([A.waitForEvent('download'), A.click('#pet-imagen')]);
  pass('la imagen se descarga con la fecha', /^peticiones-\d{4}-\d{2}-\d{2}\.png$/.test(img.suggestedFilename()), img.suggestedFilename());
  await img.saveAs(OUT + '/peticiones.png');
  await A.screenshot({ path: OUT + '/peticiones-computador.png', fullPage: true });
  await C.screenshot({ path: OUT + '/peticiones-celular.png', fullPage: true });

  // --- Recargar y empezar una lista nueva ---
  await A.reload({ waitUntil: 'load' }); await A.waitForTimeout(1200);
  await A.evaluate(() => { document.querySelectorAll('.open').forEach(e => e.classList.remove('open')); window.openTab('peticiones'); }); await A.waitForTimeout(600);
  pass('al recargar no vuelve a pedir el código y la lista sigue', !(await A.isVisible('#pet-codigo')) && (await lista(A, 'saludos')).length === 2);
  await A.click('#pet-limpiar'); await A.waitForTimeout(600);
  pass('empezar una lista nueva pide confirmación', A.dialogos.pop().includes('¿Empezar una lista nueva?'));
  pass('y deja todo vacío en ambos dispositivos', (await lista(A, 'saludos')).length === 0 && (await lista(C, 'peticiones')).length === 0 && (await C.textContent('#pet-enviar')).includes('aquí aparece el mensaje'));
  pass('sin errores de JavaScript', A.errs.length === 0 && C.errs.length === 0, A.errs.concat(C.errs).join(' | '));
  await pc.ctx.close(); await cel.ctx.close(); await b.close();
})().catch(e => { console.error('FAIL', e); process.exit(1); });
