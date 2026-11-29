const path = require('path');
const H = path.join(__dirname, '..', 'helpers'), NM = path.join(__dirname, '..', 'node_modules'), OUT = path.join(__dirname, '..', 'salida');
require('fs').mkdirSync(OUT, { recursive: true });
const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push('pageerror: ' + e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
  const r = (n, ok, extra='') => console.log((ok ? 'PASS ' : 'FAIL ') + n + (extra ? ' -> ' + extra : ''));
  await page.goto('http://localhost:8770/', { waitUntil: 'load' });
  // manifest
  const man = await page.evaluate(async () => { const l = document.querySelector('link[rel=manifest]'); const res = await fetch(l.href); return { ct: res.headers.get('content-type'), j: await res.json() }; });
  r('manifest enlazado y válido', man.j.display === 'standalone' && man.j.icons.length >= 3, man.j.name);
  for (const ic of man.j.icons) { const s = await page.evaluate(u => fetch(u).then(x => x.status), ic.src); r('icono ' + ic.src, s === 200); }
  for (const u of ['/icons/apple-touch-icon.png','/icons/favicon-32.png']) { const s = await page.evaluate(u => fetch(u).then(x => x.status), u); r('icono ' + u, s === 200); }
  // SW
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.reload({ waitUntil: 'load' });
  const ctrl = await page.evaluate(() => !!navigator.serviceWorker.controller);
  r('service worker activo y controlando la página', ctrl);
  // Firebase not intercepted: check SW fetch handling of cross origin via request through page
  const swReqs = [];
  ctx.on('request', req => { if (req.serviceWorker()) swReqs.push(req.url()); });
  await page.reload({ waitUntil: 'load' });
  await page.waitForTimeout(4000);
  const crossFromSW = swReqs.filter(u => !u.startsWith('http://localhost:8770'));
  r('SW no intercepta Firebase/CDNs (peticiones externas desde SW = 0)', crossFromSW.length === 0, crossFromSW.join(','));
  // page still works
  const title = await page.title();
  r('la app carga (título)', title.includes('Comunicaciones'), title);
  const h1 = await page.textContent('h1');
  r('encabezado visible', h1.includes('Comunicaciones'));
  const fbOk = await page.evaluate(() => [...performance.getEntriesByType('resource')].some(e => /gstatic\.com\/firebasejs/.test(e.name)));
  r('SDK de Firebase se descarga desde la red', fbOk);
  // Offline fallback
  await ctx.setOffline(true);
  await page.reload({ waitUntil: 'domcontentloaded' }).catch(e => errors.push('offline reload: ' + e.message));
  const offTitle = await page.title().catch(() => '');
  r('sin conexión muestra la última copia de la app', offTitle.includes('Comunicaciones'), offTitle);
  await ctx.setOffline(false);
  // installability via CDP
  const cdp = await ctx.newCDPSession(page);
  await page.reload({ waitUntil: 'load' });
  const inst = await cdp.send('Page.getInstallabilityErrors');
  r('Chrome: instalable (sin errores de instalabilidad)', inst.installabilityErrors.length === 0, JSON.stringify(inst.installabilityErrors));
  await page.screenshot({ path: OUT + '/mobile.png' });
  console.log('Errores de consola/página:\n' + errors.join('\n'));
  await b.close();
})();
