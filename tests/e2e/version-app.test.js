require('../helpers/fecha.js');
const path = require('path');
const H = path.join(__dirname, '..', 'helpers'), NM = path.join(__dirname, '..', 'node_modules'), OUT = path.join(__dirname, '..', 'salida');
require('fs').mkdirSync(OUT, { recursive: true });
// Protección contra copias viejas de la app
const { chromium } = require('playwright'); const fs = require('fs');
const sdk = NM + '/firebase/';
const pass = (n, ok, x = '') => { console.log((ok ? 'PASS ' : 'FAIL ') + n + (x ? ' -> ' + x : '')); if (!ok) process.exitCode = 1; };
const EQ = 'artifacts/comunicaciones-app/public/data/config/equipo';
(async () => {
  const b = await chromium.launch({ channel: 'chromium' });
  async function abrir(versiones) {
    const ctx = await b.newContext({ viewport: { width: 390, height: 844 } });
    await require(H + '/cdn.js')(ctx);
    await ctx.route('https://www.gstatic.com/firebasejs/11.6.1/*', r => { const n = new URL(r.request().url()).pathname.split('/').pop();
      if (n === 'firebase-firestore.js') return r.fulfill({ contentType: 'text/javascript', body: fs.readFileSync(H + '/fs-mock-inv.js') });
      if (n === 'firebase-auth.js') return r.fulfill({ contentType: 'text/javascript', body: fs.readFileSync(H + '/auth-mock.js') });
      r.fulfill({ contentType: 'text/javascript', body: fs.readFileSync(sdk + n.replace('real-', '')) }); });
    const estado = { version: versiones, llamadas: 0 };
    await ctx.route('**/api/version', r => { estado.llamadas++; const v = estado.version; if (v === 'error') return r.fulfill({ status: 500, body: '' }); r.fulfill({ contentType: 'application/json', body: JSON.stringify({ version: v }) }); });
    await ctx.route(/\/api\/(recordatorios|inventario|notify|push-config)/, r => r.fulfill({ contentType: 'application/json', body: '{"ok":true}' }));
    const page = await ctx.newPage(); page.errs = []; page.on('pageerror', e => page.errs.push(e.message)); page.on('dialog', d => d.accept());
    page.cargas = 0; page.on('load', () => page.cargas++);
    await page.goto('http://localhost:8770/', { waitUntil: 'load' }); await page.waitForTimeout(1500);
    // equipo con un dato que esta versión "no conoce" (para probar que se conserva)
    await page.evaluate(([p]) => { const e = window.__store[p]; window.__emit(p, { ...e, miembros: e.miembros.map((m, i) => i === 0 ? { ...m, cumple: '03-14', datoFuturo: 'telefono 300' } : m) }); }, [EQ]);
    await page.waitForTimeout(200);
    return { ctx, page, estado };
  }
  const abrirConfig = async (page) => { await page.evaluate(() => { document.querySelectorAll('.open').forEach(e => e.classList.remove('open')); document.body.classList.remove('overflow-hidden'); }); await page.click('button[title="Configurar Programación"]'); await page.waitForTimeout(400); };

  // 1) Misma versión: guarda normal y conserva datos desconocidos
  let { ctx, page, estado } = await abrir('v1');
  await abrirConfig(page);
  await page.fill('#cfg-titulo', 'Semana nueva');
  await page.click('button:has-text("Guardar Cambios")'); await page.waitForTimeout(1200);
  pass('con la versión al día, guarda normalmente', (await page.textContent('#alert-title')).includes('Guardada') && (await page.evaluate(() => window.__store['artifacts/comunicaciones-app/public/data/config/semana'].titulo)) === 'Semana nueva');
  let m0 = await page.evaluate((p) => window.__store[p].miembros[0], EQ);
  pass('al guardar se conservan los datos del miembro que esta versión no maneja', m0.datoFuturo === 'telefono 300' && m0.cumple === '03-14', JSON.stringify(m0));
  // Borrar a propósito un cumpleaños sí se respeta
  await abrirConfig(page); await page.click('#admin-tab-equipo'); await page.waitForTimeout(200);
  await page.click('#cfg-equipo-container [data-m="0"] .m-cumple-quitar'); await page.waitForTimeout(100);
  await page.click('button:has-text("Guardar Cambios")'); await page.waitForTimeout(1200);
  m0 = await page.evaluate((p) => window.__store[p].miembros[0], EQ);
  pass('si quitas un cumpleaños a propósito, sí se borra', m0.cumple === '' && m0.datoFuturo === 'telefono 300', JSON.stringify(m0));
  pass('sin errores de JavaScript', page.errs.length === 0, page.errs.join(' | '));
  await ctx.close();

  // 2) Copia vieja: se publicó una versión nueva mientras la app estaba abierta
  ({ ctx, page, estado } = await abrir('v1'));
  await abrirConfig(page);
  estado.version = 'v2';   // se publica una versión nueva
  const antes = await page.evaluate(() => JSON.stringify(window.__store));
  await page.fill('#cfg-titulo', 'Cambio desde copia vieja');
  await page.click('button:has-text("Guardar Cambios")'); await page.waitForTimeout(800);
  const t = await page.textContent('#alert-title'), msg = await page.textContent('#alert-msg');
  pass('copia desactualizada: NO guarda y avisa', t.includes('versión nueva') && (await page.evaluate(() => JSON.stringify(window.__store))) === antes, msg);
  const cargasAntes = page.cargas;
  await page.waitForTimeout(4500);
  pass('y se recarga sola para quedar actualizada', page.cargas > cargasAntes);
  await ctx.close();

  // 3) Si no se puede consultar la versión (sin conexión / error), no bloquea el guardado
  ({ ctx, page, estado } = await abrir('error'));
  await abrirConfig(page);
  await page.fill('#cfg-titulo', 'Guardado sin consultar versión');
  await page.click('button:has-text("Guardar Cambios")'); await page.waitForTimeout(1200);
  pass('si no se puede consultar la versión, guarda normalmente (no bloquea)', (await page.textContent('#alert-title')).includes('Guardada'));
  await ctx.close();

  // 4) Al volver a la app desde segundo plano
  ({ ctx, page, estado } = await abrir('v1'));
  estado.version = 'v2';
  const c1 = page.cargas;
  await page.evaluate(() => { document.querySelectorAll('.open').forEach(e => e.classList.remove('open')); });
  await page.evaluate(() => { Object.defineProperty(document, 'visibilityState', { value: 'visible', configurable: true }); document.dispatchEvent(new Event('visibilitychange')); });
  await page.waitForTimeout(1500);
  pass('al volver a la app con una versión nueva publicada, se actualiza sola', page.cargas > c1);
  await page.waitForTimeout(1500);
  await page.evaluate(() => { document.querySelectorAll('.open').forEach(e => e.classList.remove('open')); });
  estado.version = 'v3';
  await abrirConfig(page);
  const c2 = page.cargas;
  await page.evaluate(() => { Object.defineProperty(document, 'visibilityState', { value: 'visible', configurable: true }); document.dispatchEvent(new Event('visibilitychange')); });
  await page.waitForTimeout(1500);
  pass('si estás editando (Configurar abierto), no se recarga a la mitad', page.cargas === c2 && await page.isVisible('#configurar-pagina'));
  estado.version = 'v2b';
  await ctx.close();
  ({ ctx, page, estado } = await abrir('v1'));
  const c3 = page.cargas;
  await page.evaluate(() => { Object.defineProperty(document, 'visibilityState', { value: 'visible', configurable: true }); document.dispatchEvent(new Event('visibilitychange')); });
  await page.waitForTimeout(1200);
  pass('si no hay versión nueva, no recarga', page.cargas === c3);
  pass('sin errores de JavaScript', page.errs.length === 0, page.errs.join(' | '));
  await ctx.close();
  await b.close();
})().catch(e => { console.error('FAIL', e); process.exit(1); });
