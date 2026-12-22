require('../helpers/fecha.js');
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
  const pol = Object.fromEntries((h['content-security-policy'] || '').split(';').map(x => x.trim().split(/\s+/)).filter(x => x[0]).map(([k, ...v]) => [k, v]));
  pass('política de seguridad estricta: solo se ejecuta código de la app y de Firebase', (pol['script-src'] || []).join(' ') === "'self' https://www.gstatic.com https://apis.google.com", (pol['script-src'] || []).join(' '));
  pass('la política no permite código incrustado ni eval', !/unsafe-inline|unsafe-eval/.test((pol['script-src'] || []).join(' ')) && (pol['default-src'] || []).join() === "'self'" && (pol['object-src'] || []).join() === "'none'");
  const html = await new Promise((ok, mal) => http.get({ host: '127.0.0.1', port: 8770, path: '/' }, r => { let t = ''; r.on('data', c => t += c); r.on('end', () => ok(t)); }).on('error', mal));
  pass('index.html no tiene código incrustado (scripts ni onclick)', !/<script(?![^>]*\bsrc=)[^>]*>/i.test(html) && !/\son[a-z]+\s*=/i.test(html.replace(/<meta[^>]*>/gi, '')));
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
  // Código inyectado directamente en la página: la política lo bloquea (defensa extra si algún texto se colara como HTML)
  await page.evaluate(() => {
    const d = document.createElement('div'); d.innerHTML = '<img src="x" onerror="window.__xss2=1">'; document.body.appendChild(d);
    const sc = document.createElement('script'); sc.textContent = 'window.__xss3 = 1'; document.body.appendChild(sc);
  });
  await page.waitForTimeout(400);
  pass('la política bloquea código inyectado en la página', await page.evaluate(() => window.__xss2 === undefined && window.__xss3 === undefined));
  pass('y el navegador avisa el bloqueo', csp.some(t => /inline/.test(t)));
  csp.length = 0;   // desde aquí, cualquier bloqueo sería de la app
  // Recorrido por la app: ninguna parte propia queda bloqueada por la política
  const bloqueos = [];
  await page.exposeFunction('__bloqueo', (t) => bloqueos.push(t));
  await page.evaluate(() => document.addEventListener('securitypolicyviolation', e => window.__bloqueo(e.violatedDirective + ' ' + e.blockedURI)));
  await page.evaluate(() => { document.querySelectorAll('.open').forEach(e => e.classList.remove('open')); document.body.classList.remove('overflow-hidden'); });
  for (const t of ['inicio', 'camaras', 'textos', 'transmision', 'sonido', 'esquema', 'checklist', 'problemas', 'inventario', 'evaluacion']) {
    await page.click(`.bn-btn[data-target="${t}"], .more-tile[data-target="${t}"]`, { force: true }).catch(async () => { await page.evaluate(t => window.openTab(t), t); });
    await page.waitForTimeout(150);
  }
  await page.click('.bn-btn[data-target="more"]'); await page.click('.more-tile[data-target="evaluacion"]'); await page.waitForTimeout(150);
  pass('los botones del menú funcionan sin código incrustado', await page.evaluate(() => document.querySelector('.tab-content.active').id === 'evaluacion' && !document.getElementById('more-sheet').classList.contains('open')));
  await page.click('button:has-text("Iniciar Evaluación")'); await page.click('.option-btn >> nth=0'); await page.waitForTimeout(150);
  await page.click('button[title="Configurar Programación"]'); await page.waitForTimeout(200);
  pass('el botón Configurar pide iniciar sesión', await page.isVisible('#password-modal'));
  await page.press('#admin-pass-input', 'Enter'); await page.waitForTimeout(200);
  pass('Enter en el inicio de sesión no recarga la página y valida los campos', (await page.textContent('#admin-pass-error-text')) === 'Escribe el correo y la contraseña.' && await page.isVisible('#password-modal'));
  await page.click('#password-modal button:has-text("Cancelar")');
  pass('al recorrer la app no se bloquea nada propio', bloqueos.length === 0 && csp.length === 0, bloqueos.concat(csp).join(' | '));
  await page.screenshot({ path: OUT + '/seguridad.png' });
  pass('sin errores de JavaScript', errs.length === 0, errs.join(' | '));
  await b.close();
})().catch(e => { console.error('FAIL', e); process.exit(1); });
