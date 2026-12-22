require('../helpers/fecha.js');
const path = require('path');
const H = path.join(__dirname, '..', 'helpers'), NM = path.join(__dirname, '..', 'node_modules'), OUT = path.join(__dirname, '..', 'salida');
require('fs').mkdirSync(OUT, { recursive: true });
const { chromium } = require('playwright'); const fs = require('fs');
const sdk = NM + '/firebase/';
const pass = (n, ok, x = '') => { console.log((ok ? 'PASS ' : 'FAIL ') + n + (x ? ' -> ' + x : '')); if (!ok) process.exitCode = 1; };
const fechaCO = (ms) => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Bogota', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(ms));
const horaCO = (ms) => new Intl.DateTimeFormat('en-GB', { timeZone: 'America/Bogota', hour: '2-digit', minute: '2-digit', hour12: false }).format(new Date(ms));
(async () => {
  const b = await chromium.launch({ channel: 'chromium' });
  for (const [puerto, conClave] of [[8771, true], [8770, false]]) {
    console.log('--- ' + (conClave ? 'notificaciones configuradas' : 'notificaciones SIN configurar'));
    const ctx = await b.newContext({ viewport: { width: 390, height: 844 } });
    await require(H + '/cdn.js')(ctx);
    await ctx.route('https://www.gstatic.com/firebasejs/11.6.1/*', r => { const n = new URL(r.request().url()).pathname.split('/').pop();
      if (n === 'firebase-firestore.js') return r.fulfill({ contentType: 'text/javascript', body: fs.readFileSync(H + '/fs-mock.js') });
      if (n === 'firebase-auth.js') return r.fulfill({ contentType: 'text/javascript', body: fs.readFileSync(H + '/auth-mock.js') });
      r.fulfill({ contentType: 'text/javascript', body: fs.readFileSync(sdk + n.replace('real-', '')) }); });
    const notifs = [], revisiones = [];
    await ctx.route('**/api/notify', r => { notifs.push({ auth: r.request().headers().authorization, body: JSON.parse(r.request().postData()) }); r.fulfill({ contentType: 'application/json', body: '{"ok":true,"total":5,"enviados":5}' }); });
    await ctx.route('**/api/recordatorios', r => { revisiones.push(r.request().method()); r.fulfill({ contentType: 'application/json', body: '{"ok":true,"revisados":0,"enviados":[]}' }); });
    const page = await ctx.newPage(); const errs = []; page.on('pageerror', e => errs.push(e.message));
    await page.goto(`http://localhost:${puerto}/`, { waitUntil: 'load' }); await page.waitForTimeout(1500);
    if (conClave) {
      pass('al abrir la app se revisan los recordatorios pendientes', revisiones.length === 1 && revisiones[0] === 'POST');
      await page.reload({ waitUntil: 'load' }); await page.waitForTimeout(1200);
      pass('al recargar antes de 5 minutos NO se repite la revisión', revisiones.length === 1);
      await page.evaluate(() => localStorage.setItem('recordatorios_ultima_revision', String(Date.now() - 6 * 60 * 1000)));
      await page.evaluate(() => { Object.defineProperty(document, 'visibilityState', { value: 'visible', configurable: true }); document.dispatchEvent(new Event('visibilitychange')); });
      await page.waitForTimeout(500);
      pass('al volver a la app después de 5 minutos se revisa de nuevo', revisiones.length === 2);
    } else {
      pass('sin notificaciones configuradas no se llama al servidor', revisiones.length === 0);
    }
    const cerrar = () => page.evaluate(() => { document.querySelectorAll('.open').forEach(e => e.classList.remove('open')); document.body.classList.remove('overflow-hidden'); });
    await cerrar(); await page.click('button[title="Configurar Programación"]'); await page.waitForTimeout(300);
    await page.click('#admin-tab-eventos');
    const add = async (t, f, h, d) => {
      await page.click('#admin-pane-eventos button:has-text("Agregar evento") >> visible=true');
      const n = (await page.$$('#cfg-eventos-container [data-ev]')).length - 1, card = `#cfg-eventos-container [data-ev="${n}"]`;
      if (t) await page.fill(card + ' .ev-titulo', t); if (f) await page.fill(card + ' .ev-fecha', f); if (h) await page.fill(card + ' .ev-hora', h); if (d) await page.fill(card + ' .ev-desc', d);
    };
    const ahora = Date.now();
    await add('Reunión de todo el equipo', fechaCO(ahora + 3 * 3600e3), horaCO(ahora + 3 * 3600e3), 'Salón 2');
    await add('Ya pasó', fechaCO(ahora - 2 * 3600e3), horaCO(ahora - 2 * 3600e3));
    // guardar para que el evento pasado se marque como pasado al volver a abrir
    await page.click('button:has-text("Guardar Cambios")'); await page.waitForTimeout(1000);
    await cerrar(); await page.click('button[title="Configurar Programación"]'); await page.waitForTimeout(300); await page.click('#admin-tab-eventos');
    const botones = await page.$$eval('#cfg-eventos-container [data-ev]', cs => cs.map(c => ({ t: c.querySelector('.ev-titulo').value, boton: !!c.querySelector('.ev-enviar') })));
    if (!conClave) { pass('sin notificaciones configuradas no aparece el botón', botones.every(x => !x.boton), JSON.stringify(botones)); await ctx.close(); continue; }
    pass('el evento próximo tiene botón "Enviar notificación ahora"', botones.find(x => x.t.startsWith('Reunión')).boton);
    pass('el evento pasado no tiene botón', !botones.find(x => x.t === 'Ya pasó').boton);
    const idx = botones.findIndex(x => x.t.startsWith('Reunión'));
    await page.locator(`#cfg-eventos-container [data-ev="${idx}"] .ev-enviar`).scrollIntoViewIfNeeded();
    await page.screenshot({ path: OUT + '/boton-evento.png' });
    // Cancelar el diálogo: no envía
    page.once('dialog', d => d.dismiss());
    await page.click(`#cfg-eventos-container [data-ev="${idx}"] .ev-enviar`); await page.waitForTimeout(400);
    pass('si se cancela la confirmación no se envía nada', notifs.length === 0);
    let dlg = ''; page.once('dialog', d => { dlg = d.message(); d.accept(); });
    await page.click(`#cfg-eventos-container [data-ev="${idx}"] .ev-enviar`); await page.waitForTimeout(800);
    pass('pide confirmación antes de enviar', dlg.includes('Reunión de todo el equipo'), dlg);
    pass('envía el evento con la sesión del administrador', notifs.length === 1 && notifs[0].auth === 'Bearer ID-TOKEN-ADMIN' && notifs[0].body.tipo === 'evento' && notifs[0].body.evento.titulo === 'Reunión de todo el equipo' && notifs[0].body.evento.descripcion === 'Salón 2', JSON.stringify(notifs[0] && notifs[0].body));
    const msg = await page.textContent('#alert-msg');
    pass('confirma a cuántos dispositivos se envió', (await page.textContent('#alert-title')) === 'Notificación enviada' && msg.includes('5 dispositivo') && !msg.includes('Guardar Cambios'), msg);
    await page.screenshot({ path: OUT + '/boton-enviado.png' });
    await page.evaluate(() => document.getElementById('alert-modal').classList.remove('open'));
    // Evento nuevo sin guardar: se envía y se recuerda guardar
    await add('Oración especial', fechaCO(ahora + 26 * 3600e3), '18:30');
    const n2 = (await page.$$('#cfg-eventos-container [data-ev]')).length - 1;
    pass('un evento recién agregado también tiene el botón', !!(await page.$(`#cfg-eventos-container [data-ev="${n2}"] .ev-enviar`)));
    page.once('dialog', d => d.accept());
    await page.click(`#cfg-eventos-container [data-ev="${n2}"] .ev-enviar`); await page.waitForTimeout(800);
    pass('si el evento no está guardado, recuerda guardarlo', (await page.textContent('#alert-msg')).includes('Guardar Cambios'));
    pass('sin errores de JavaScript', errs.length === 0, errs.join(' | '));
    await ctx.close();
  }
  await b.close();
})().catch(e => { console.error('FAIL', e); process.exit(1); });
