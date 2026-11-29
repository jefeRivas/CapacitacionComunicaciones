// Seguridad: cabeceras de vercel.json, archivos que no deben publicarse y textos que no deben ejecutarse como código
const path = require('path');
const H = path.join(__dirname, '..', 'helpers'), NM = path.join(__dirname, '..', 'node_modules'), OUT = path.join(__dirname, '..', 'salida');
const { chromium } = require('playwright'); const fs = require('fs'); const http = require('http');
const sdk = NM + '/firebase/';
const pass = (n, ok, x = '') => { console.log((ok ? 'PASS ' : 'FAIL ') + n + (x ? ' -> ' + x : '')); if (!ok) process.exitCode = 1; };
const pedir = (ruta) => new Promise((ok, mal) => http.get({ host: '127.0.0.1', port: 8770, path: encodeURI(ruta) }, r => { r.resume(); ok(r); }).on('error', mal));
const SEM = 'artifacts/comunicaciones-app/public/data/config/semana', EQ = 'artifacts/comunicaciones-app/public/data/config/equipo';
(async () => {
  // --- Cabeceras ---
  const r = await pedir('/');
  const h = r.headers;
  pass('cabecera X-Content-Type-Options', h['x-content-type-options'] === 'nosniff');
  pass('no se puede meter la app dentro de otra página (clickjacking)', h['x-frame-options'] === 'DENY' && /frame-ancestors 'none'/.test(h['content-security-policy'] || ''));
  pass('cabeceras Referrer-Policy, Permissions-Policy y HSTS', !!h['referrer-policy'] && /camera=\(\)/.test(h['permissions-policy'] || '') && /max-age=/.test(h['strict-transport-security'] || ''));
  const sw = await pedir('/sw.js');
  pass('sw.js conserva su configuración (sin caché) además de las de seguridad', /no-store/.test(sw.headers['cache-control'] || '') && sw.headers['x-content-type-options'] === 'nosniff');
  // --- No publicados ---
  for (const ruta of ['/tests/package.json', '/tests/run.js', '/INVENTARIO.md', '/NOTIFICACIONES.md', '/.github/workflows/pruebas.yml', '/firestore.rules', '/Capacitación Comunicaciones.html']) {
    pass('no se publica ' + ruta, (await pedir(ruta)).statusCode === 404);
  }
  pass('el sitio sí publica lo necesario', (await pedir('/manifest.webmanifest')).statusCode === 200 && (await pedir('/icons/icon-192.png')).statusCode === 200);

  // --- La app funciona con las cabeceras y no ejecuta textos maliciosos ---
  const b = await chromium.launch({ channel: 'chromium' });
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 } });
  await require(H + '/cdn.js')(ctx);
  await ctx.route('https://www.gstatic.com/firebasejs/11.6.1/*', r => { const n = new URL(r.request().url()).pathname.split('/').pop();
    if (n === 'firebase-firestore.js') return r.fulfill({ contentType: 'text/javascript', body: fs.readFileSync(H + '/fs-mock-inv.js') });
    if (n === 'firebase-auth.js') return r.fulfill({ contentType: 'text/javascript', body: fs.readFileSync(H + '/auth-mock-anon.js') });
    r.fulfill({ contentType: 'text/javascript', body: fs.readFileSync(sdk + n.replace('real-', '')) }); });
  await ctx.route(/youtube\.com/, r => r.fulfill({ contentType: 'text/html', body: '<p>video</p>' }));
  const page = await ctx.newPage(); const errs = [], csp = [];
  page.on('pageerror', e => errs.push(e.message));
  page.on('console', m => { if (/Content Security Policy|Permissions policy|Refused/i.test(m.text())) csp.push(m.text().slice(0, 200)); });
  await page.goto('http://localhost:8770/', { waitUntil: 'load' }); await page.waitForTimeout(1500);
  pass('la app carga con las cabeceras de seguridad (sin bloqueos)', csp.length === 0 && errs.length === 0, csp.concat(errs).join(' | '));
  pass('el service worker sigue funcionando', await page.evaluate(async () => !!(await navigator.serviceWorker.ready)));
  const malo = '<img src=x onerror="window.__xss=1">';
  await page.evaluate(([p, e, m]) => {
    const s = window.__store[p];
    window.__emit(p, { ...s, titulo: 'Semana ' + m, dias: ['Martes ' + m, 'Jueves', 'Domingo'],
      roles: s.roles.map((r, i) => i === 0 ? { ...r, rol: 'Cámaras' + m, personas: [m, '<b>Ana</b>', ''] } : r),
      notas: [{ conIcono: true, texto: 'Nota ' + m }], eventos: [] });
    window.__emit(e, { miembros: [{ id: 'x', nombre: 'Luis ' + m, activo: true, skills: ['Cámaras'], dias: ['martes'], cumple: new Date().toLocaleDateString('en-CA', { timeZone: 'America/Bogota' }).slice(5) }] });
  }, [SEM, EQ, malo]);
  await page.waitForTimeout(300);
  await page.evaluate(() => window.openWeekly()); await page.waitForTimeout(500);
  const ejecutado = await page.evaluate(() => window.__xss === 1);
  const txt = await page.textContent('#weekly-card');
  pass('textos con código (programación, notas, cumpleaños) NO se ejecutan', !ejecutado);
  pass('y se muestran como texto normal', txt.includes('Nota <img src=x') && txt.includes('<b>Ana</b>') && (await page.$$('#weekly-card img[src="x"]')).length === 0, txt.slice(0, 120));
  const [dl] = await Promise.all([page.waitForEvent('download', { timeout: 15000 }), page.click('#weekly-download-btn')]);
  pass('la imagen descargable se sigue generando', !!dl);
  await page.screenshot({ path: OUT + '/seguridad.png' });
  pass('sin errores de JavaScript', errs.length === 0, errs.join(' | '));
  await b.close();
})().catch(e => { console.error('FAIL', e); process.exit(1); });
