// Botón «Nueva semana» y preparación automática de los lunes
const path = require('path');
const H = path.join(__dirname, '..', 'helpers'), NM = path.join(__dirname, '..', 'node_modules'), OUT = path.join(__dirname, '..', 'salida');
require('fs').mkdirSync(OUT, { recursive: true });
const { chromium } = require('playwright'); const fs = require('fs');
const sdk = NM + '/firebase/';
const pass = (n, ok, x = '') => { console.log((ok ? 'PASS ' : 'FAIL ') + n + (x ? ' -> ' + x : '')); if (!ok) process.exitCode = 1; };
const SEM = 'artifacts/comunicaciones-app/public/data/config/semana', EQ = SEM.replace('semana', 'equipo');
(async () => {
  const b = await chromium.launch({ channel: 'chromium' });
  // 04:30 UTC del martes todavía es lunes en Colombia
  for (const [caso, iso, vp] of [['lunes', '2026-12-22T04:30:00Z', { width: 390, height: 844 }], ['miercoles', '2026-12-23T15:00:00Z', { width: 1280, height: 900 }], ['domingo', '2026-12-27T15:00:00Z', { width: 360, height: 740 }]]) {
    console.log('--- ' + caso);
    const ctx = await b.newContext({ viewport: vp });
    await ctx.clock.setFixedTime(new Date(iso));
    await require(H + '/cdn.js')(ctx);
    await ctx.route('https://www.gstatic.com/firebasejs/11.6.1/*', r => { const n = new URL(r.request().url()).pathname.split('/').pop();
      if (n === 'firebase-firestore.js') return r.fulfill({ contentType: 'text/javascript', body: fs.readFileSync(H + '/fs-mock-inv.js') });
      if (n === 'firebase-auth.js') return r.fulfill({ contentType: 'text/javascript', body: fs.readFileSync(H + '/auth-mock.js') });
      r.fulfill({ contentType: 'text/javascript', body: fs.readFileSync(sdk + n.replace('real-', '')) }); });
    await ctx.route('**/api/**', r => r.fulfill({ contentType: 'application/json', body: '{"ok":true}' }));
    const page = await ctx.newPage(); page.setDefaultTimeout(8000); const errs = []; page.on('pageerror', e => errs.push(e.message));
    let aceptar = true, dlgs = []; page.on('dialog', d => { dlgs.push(d.message()); return aceptar ? d.accept() : d.dismiss(); });
    const espera = (ms = 300) => page.waitForTimeout(ms), abierto = () => page.$eval('#alert-modal', e => e.classList.contains('open'));
    const limpiar = () => page.evaluate(() => { document.querySelectorAll('.open').forEach(e => e.classList.remove('open')); document.body.classList.remove('overflow-hidden'); });
    const abrir = async () => { await limpiar(); await page.click('button[title="Configurar Programación"]'); await espera(400); };
    const vista = vp.width < 640 ? '#cfg-roles-cards' : '#cfg-roles-body';
    const leer = () => page.evaluate((v) => ({ t: document.getElementById('cfg-titulo').value, d: [0, 1, 2].map(i => document.getElementById('cfg-dia-' + i).value).join(), p: [...document.querySelectorAll(v + ' select.cfg-select')].filter(s => s.value).length }), vista);
    const guardada = () => page.evaluate(p => window.__store[p], SEM);
    const emitir = (titulo) => page.evaluate(([p, titulo]) => window.__emit(p, { ...window.__store[p], titulo, notas: [{ conIcono: false, texto: 'Nota anterior' }] }), [SEM, titulo]);
    await page.goto('http://localhost:8771/', { waitUntil: 'load' }); await espera(1500);

    if (caso === 'lunes') {
      await emitir('Programación semana del 14 al 20 de diciembre'); await abrir();
      let x = await leer();
      pass('lunes: al entrar se prepara sola la semana de lunes a domingo', x.t === 'Programación semana del 21 al 27 de diciembre' && x.d === 'Martes 22,Jueves 24,Domingo 27' && x.p === 12, JSON.stringify(x));
      const msg = await page.textContent('#alert-msg');
      pass('lunes: avisa qué hizo y recuerda revisar las notas', await abierto() && msg.includes('Como es lunes') && msg.includes('Tener en cuenta') && !dlgs.length, msg);
      await page.screenshot({ path: `${OUT}/semana-lunes-aviso.png` }); await limpiar();
      pass('el título se ve completo en el celular', await page.$eval('#cfg-titulo', e => e.scrollHeight <= e.clientHeight + 1 && e.scrollWidth <= e.clientWidth));
      await page.screenshot({ path: `${OUT}/semana-lunes.png` });
      pass('nada se guarda hasta tocar «Guardar Cambios»', (await guardada()).titulo.includes('14 al 20') && await page.isVisible('#cfg-sin-guardar'));
      await page.click('button:has-text("Guardar Cambios")'); await espera(1200);
      const g = await guardada();
      pass('al guardar queda la semana nueva y la anterior como copia', g.titulo === x.t && g.dias.join() === x.d && g.anterior.titulo.includes('14 al 20') && g.anterior.roles[0].personas[0] === 'Carlos', g.titulo);
      const eq = (await page.evaluate(p => window.__store[p], EQ)).miembros, malos = [];
      g.roles.forEach(r => r.ids.forEach((id, i) => { const m = eq.find(y => y.id === id); if (!m || !m.activo || !m.skills.includes(r.rol) || !(m.dias || ['martes', 'jueves', 'domingo']).includes(['martes', 'jueves', 'domingo'][i])) malos.push(r.rol + i); }));
      pass('solo se asignan personas activas, con la habilidad y el día', !malos.length && !g.roles.some(r => r.ids.includes('m8')), malos.join());
      await abrir();
      pass('lunes: si la semana ya está guardada, al entrar no se cambia nada', !(await abierto()) && !(await page.$('#cfg-sin-guardar')) && (await leer()).t === x.t);
      await page.click('#cfg-volver'); await espera(); await emitir('Semana del 21 al 27'); await abrir();
      pass('lunes: tampoco si ya la escribiste a mano', !(await abierto()) && (await leer()).t === 'Semana del 21 al 27');
    } else {
      await emitir('Programación semana del 14 al 20 de diciembre'); await abrir();
      pass(caso + ': al entrar no se cambia nada solo', !(await abierto()) && (await leer()).t.includes('14 al 20') && !(await page.$('#cfg-sin-guardar')));
      const espe = caso === 'miercoles' ? ['del 21 al 27 de diciembre', 'Martes 22,Jueves 24,Domingo 27'] : ['del 28 de diciembre al 3 de enero', 'Martes 29,Jueves 31,Domingo 3'];
      pass(caso + ': el botón dice qué semana va a preparar', (await page.innerText('#cfg-nueva-semana-rango')).includes(espe[0]), await page.innerText('#cfg-nueva-semana-rango'));
      aceptar = false; await page.click('#cfg-nueva-semana'); await espera();
      pass(caso + ': pide confirmación y, si no aceptas, no cambia nada', dlgs.length === 1 && dlgs[0].includes(espe[0]) && (await leer()).t.includes('14 al 20'));
      aceptar = true; await page.click('#cfg-nueva-semana'); await espera();
      const x = await leer();
      pass(caso + ': el botón pone título, fechas y participantes', x.t === 'Programación semana ' + espe[0] && x.d === espe[1] && x.p === 12 && await abierto(), JSON.stringify(x));
      await limpiar();
      pass(caso + ': el título se ve completo y todo cabe a lo ancho', await page.evaluate(() => { const e = document.getElementById('cfg-titulo'); return e.scrollHeight <= e.clientHeight + 1 && document.documentElement.scrollWidth <= innerWidth; }));
      await page.screenshot({ path: `${OUT}/semana-${caso}.png` });
      if (caso === 'miercoles') pass('después propone la semana siguiente', (await page.innerText('#cfg-nueva-semana-rango')).includes('del 28 de diciembre al 3 de enero'));
    }
    pass('sin errores de JavaScript', errs.length === 0, errs.join(' | '));
    await ctx.close();
  }
  await b.close();
})().catch(e => { console.error('FAIL', e); process.exit(1); });
