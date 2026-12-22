require('../helpers/fecha.js');
const path = require('path');
const H = path.join(__dirname, '..', 'helpers'), NM = path.join(__dirname, '..', 'node_modules'), OUT = path.join(__dirname, '..', 'salida');
require('fs').mkdirSync(OUT, { recursive: true });
const { chromium } = require('playwright'); const fs = require('fs');
const sdk = NM + '/firebase/';
const pass = (n, ok, x = '') => { console.log((ok ? 'PASS ' : 'FAIL ') + n + (x ? ' -> ' + x : '')); if (!ok) process.exitCode = 1; };
const hoy = new Date().toLocaleDateString('en-CA', { timeZone: 'America/Bogota' });
(async () => {
  const b = await chromium.launch({ channel: 'chromium' });
  for (const [vista, vp, puerto] of [['movil', { width: 390, height: 844 }, 8771], ['escritorio', { width: 1280, height: 900 }, 8771], ['sin-notificaciones', { width: 390, height: 844 }, 8770]]) {
    console.log('===== ' + vista);
    const ctx = await b.newContext({ viewport: vp });
    await require(H + '/cdn.js')(ctx);
    await ctx.route('https://www.gstatic.com/firebasejs/11.6.1/*', r => { const n = new URL(r.request().url()).pathname.split('/').pop();
      if (n === 'firebase-firestore.js') return r.fulfill({ contentType: 'text/javascript', body: fs.readFileSync(H + '/fs-mock-inv.js') });
      if (n === 'firebase-auth.js') return r.fulfill({ contentType: 'text/javascript', body: fs.readFileSync(H + '/auth-mock.js') });
      r.fulfill({ contentType: 'text/javascript', body: fs.readFileSync(sdk + n.replace('real-', '')) }); });
    const notifs = [];
    await ctx.route('**/api/notify', r => { notifs.push({ auth: r.request().headers().authorization, body: JSON.parse(r.request().postData()) }); r.fulfill({ contentType: 'application/json', body: '{"ok":true,"enviados":7}' }); });
    await ctx.route(/\/api\/(recordatorios|inventario)/, r => r.fulfill({ contentType: 'application/json', body: '{"ok":true}' }));
    const page = await ctx.newPage(); const errs = []; page.on('pageerror', e => errs.push(e.message));
    let dlg = ''; page.on('dialog', d => { dlg = d.message(); d.accept(); });
    await page.goto(`http://localhost:${puerto}/`, { waitUntil: 'load' }); await page.waitForTimeout(1500);
    await page.evaluate(() => { document.querySelectorAll('.open').forEach(e => e.classList.remove('open')); document.body.classList.remove('overflow-hidden'); });
    await page.click('button[title="Configurar Programación"]'); await page.waitForTimeout(400);
    pass('si nadie cumple hoy, no aparece el recuadro de hoy', (await page.textContent('#cfg-cumple-hoy')).trim() === '');
    await page.click('#admin-tab-equipo'); await page.waitForTimeout(200);
    const nombres = await page.$$eval('#cfg-equipo-container [data-m] .m-name', is => is.map(i => i.value));
    const iR = nombres.indexOf('Rosa');   // Rosa está INACTIVA
    const c = `#cfg-equipo-container [data-m="${iR}"]`;
    await page.selectOption(c + ' .m-cumple-mes', String(+hoy.slice(5, 7))); await page.selectOption(c + ' .m-cumple-dia', String(+hoy.slice(8))); await page.waitForTimeout(200);
    const fila = (await page.textContent(c)).replace(/\s+/g, ' ');
    pass('en Equipo, el miembro que cumple hoy muestra "¡Hoy!" (aunque esté inactivo)', /¡Hoy!/i.test(fila), fila.slice(-80));
    const hayBtnEq = !!(await page.$(c + ' .m-felicitar'));
    pass(vista === 'sin-notificaciones' ? 'sin notificaciones configuradas no se ofrece el botón' : 'y tiene el botón "Felicitar ahora"', vista === 'sin-notificaciones' ? !hayBtnEq : hayBtnEq);
    await page.locator(c).scrollIntoViewIfNeeded();
    await page.screenshot({ path: `${OUT}/cumplehoy-equipo-${vista}.png` });
    await page.click('#admin-tab-prog'); await page.waitForTimeout(200);
    const caja = (await page.textContent('#cfg-cumple-hoy')).replace(/\s+/g, ' ');
    pass('en Programación aparece "Hoy cumple años: Rosa"', caja.includes('Hoy cumple años: Rosa') && caja.includes('11:00 a. m.'), caja);
    await page.locator('#cfg-cumple-hoy').scrollIntoViewIfNeeded();
    await page.screenshot({ path: `${OUT}/cumplehoy-prog-${vista}.png` });
    if (vista !== 'sin-notificaciones') {
      await page.click('#cfg-cumple-felicitar'); await page.waitForTimeout(600);
      pass('pide confirmación', dlg.includes('felicitación de cumpleaños de Rosa'), dlg);
      pass('envía la felicitación con la sesión del administrador', notifs.length === 1 && notifs[0].auth === 'Bearer ID-TOKEN-ADMIN' && notifs[0].body.tipo === 'cumple' && notifs[0].body.miembros[0].nombre === 'Rosa' && notifs[0].body.miembros[0].id === 'm8', JSON.stringify(notifs[0] && notifs[0].body));
      pass('confirma el envío', (await page.textContent('#alert-title')).includes('Felicitación enviada') && (await page.textContent('#alert-msg')).includes('7 dispositivo'));
      await page.evaluate(() => document.getElementById('alert-modal').classList.remove('open'));
      await page.click('#admin-tab-equipo'); await page.click(c + ' .m-felicitar'); await page.waitForTimeout(600);
      pass('el botón de Equipo también envía', notifs.length === 2 && notifs[1].body.miembros[0].nombre === 'Rosa');
    }
    pass('sin errores de JavaScript', errs.length === 0, errs.join(' | '));
    await ctx.close();
  }
  await b.close();
})().catch(e => { console.error('FAIL', e); process.exit(1); });
