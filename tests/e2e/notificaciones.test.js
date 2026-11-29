const path = require('path');
const H = path.join(__dirname, '..', 'helpers'), NM = path.join(__dirname, '..', 'node_modules'), OUT = path.join(__dirname, '..', 'salida');
require('fs').mkdirSync(OUT, { recursive: true });
const { chromium, devices } = require('playwright');
const out = path.join(__dirname, '..', 'salida');
const pass = (n, ok, x = '') => console.log((ok ? 'PASS ' : 'FAIL ') + n + (x ? ' -> ' + x : ''));
(async () => {
  const b = await chromium.launch({ channel: 'chromium' });
  const watch = (page, arr) => page.on('pageerror', e => arr.push(e.message));
  const sdk = NM + '/firebase/';
  const fsx = require('fs');
  const nuevo = async (opts) => { const c = await b.newContext(opts);
    await c.route('https://www.gstatic.com/firebasejs/11.6.1/*', r => { const f = sdk + new URL(r.request().url()).pathname.split('/').pop(); r.fulfill({ status: 200, contentType: 'text/javascript', headers: { 'Access-Control-Allow-Origin': '*' }, body: fsx.readFileSync(f) }); });
    return c; };

  // 1) Sin configurar: no cambia nada visible
  let ctx = await nuevo({ viewport: { width: 390, height: 844 } }); let page = await ctx.newPage(); let errs = []; watch(page, errs);
  await page.goto('http://localhost:8770/', { waitUntil: 'load' }); await page.waitForTimeout(1500);
  pass('sin clave configurada: campana oculta', await page.$eval('#notif-btn', e => getComputedStyle(e).display === 'none'));
  pass('sin clave configurada: casilla de aviso oculta', await page.$eval('#cfg-notificar-wrap', e => getComputedStyle(e).display === 'none'));
  pass('sin errores de JavaScript', errs.length === 0, errs.join(' | '));
  await ctx.close();

  // 2) Configurado
  ctx = await nuevo({ viewport: { width: 390, height: 844 } }); page = await ctx.newPage(); errs = []; watch(page, errs);
  await page.goto('http://localhost:8771/', { waitUntil: 'load' }); await page.waitForTimeout(1500);
  pass('con clave: campana visible', await page.$eval('#notif-btn', e => getComputedStyle(e).display !== 'none'));
  pass('con clave: casilla "Avisar al equipo" disponible en Configurar', await page.$eval('#cfg-notificar-wrap', e => e.style.display === 'flex'));
  // cerrar modal de programación si está abierto, para la captura
  await page.keyboard.press('Escape').catch(() => {});
  await page.screenshot({ path: out + '/header-movil.png', clip: { x: 0, y: 0, width: 390, height: 120 } });
  // Recepción de un aviso push en el service worker
  await page.evaluate(() => navigator.serviceWorker.ready);
  await ctx.grantPermissions(['notifications'], { origin: 'http://localhost:8771' });
  const cdp = await ctx.newCDPSession(page);
  const regs = []; cdp.on('ServiceWorker.workerRegistrationUpdated', e => regs.push(...e.registrations));
  await cdp.send('ServiceWorker.enable'); await page.waitForTimeout(500);
  const reg = regs.find(r => r.scopeURL === 'http://localhost:8771/');
  const payload = { data: { title: '📅 Programación actualizada', body: 'Semana 10-16. Toca para ver quién sirve esta semana.', url: '/?programacion=1', tag: 'programacion' }, notification: { title: 'x', body: 'y' } };
  await cdp.send('ServiceWorker.deliverPushMessage', { origin: 'http://localhost:8771', registrationId: reg.registrationId, data: JSON.stringify(payload) });
  await page.waitForTimeout(1000);
  const notifs = await page.evaluate(async () => (await (await navigator.serviceWorker.ready).getNotifications()).map(n => ({ t: n.title, b: n.body, tag: n.tag, icon: n.icon, url: n.data && n.data.url })));
  pass('el service worker muestra la notificación recibida', notifs.length === 1 && notifs[0].t === '📅 Programación actualizada', JSON.stringify(notifs[0]));
  // Un segundo aviso reemplaza al anterior (no se acumulan)
  await cdp.send('ServiceWorker.deliverPushMessage', { origin: 'http://localhost:8771', registrationId: reg.registrationId, data: JSON.stringify(payload) });
  await page.waitForTimeout(800);
  pass('avisos repetidos se agrupan en uno', (await page.evaluate(async () => (await (await navigator.serviceWorker.ready).getNotifications()).length)) === 1);
  // /api no se guarda en caché
  const keys = await page.evaluate(async () => (await (await caches.open('comunicaciones-v2')).keys()).map(r => new URL(r.url).pathname));
  pass('/api nunca queda en la caché', !keys.some(k => k.startsWith('/api')), keys.join(','));
  pass('sin errores de JavaScript', errs.length === 0, errs.join(' | '));
  await ctx.close();

  // 3) iPhone sin instalar (Safari no tiene PushManager)
  ctx = await nuevo({ ...devices['iPhone 13'] }); page = await ctx.newPage(); errs = []; watch(page, errs);
  await page.addInitScript(() => { delete window.PushManager; });
  await page.goto('http://localhost:8771/', { waitUntil: 'load' }); await page.waitForTimeout(1500);
  await page.evaluate(() => document.querySelectorAll('.open').forEach(e => e.classList.remove('open')));
  await page.click('#notif-btn');
  const t = await page.textContent('#alert-title');
  pass('iPhone sin instalar: la campana explica cómo instalar', t.includes('Instala la app'), t);
  await page.screenshot({ path: out + '/iphone-aviso.png' });
  await ctx.close();
  await b.close();
})().catch(e => { console.error('FAIL', e); process.exit(1); });
