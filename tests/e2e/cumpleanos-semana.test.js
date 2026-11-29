const path = require('path');
const H = path.join(__dirname, '..', 'helpers'), NM = path.join(__dirname, '..', 'node_modules'), OUT = path.join(__dirname, '..', 'salida');
require('fs').mkdirSync(OUT, { recursive: true });
// Cumpleaños de la semana calculados automáticamente (sin botón)
const { chromium } = require('playwright'); const fs = require('fs');
const sdk = NM + '/firebase/';
const pass = (n, ok, x = '') => { console.log((ok ? 'PASS ' : 'FAIL ') + n + (x ? ' -> ' + x : '')); if (!ok) process.exitCode = 1; };
const EQ = 'artifacts/comunicaciones-app/public/data/config/equipo';
const MIEMBROS = [
  { id: 'm1', nombre: 'Ana', activo: true, skills: ['Cámaras'], cumple: '11-16' },      // lunes 16
  { id: 'm2', nombre: 'Luis', activo: true, skills: ['Sonido'], cumple: '11-22' },      // domingo 22
  { id: 'm3', nombre: 'Carlos', activo: true, skills: ['Cámaras'], cumple: '11-23' },   // lunes 23
  { id: 'm4', nombre: 'Sofía', activo: true, skills: ['Sonido'], cumple: '11-15' },     // domingo 15
  { id: 'm5', nombre: 'Rosa', activo: false, skills: ['Textos'], cumple: '11-19' },     // jueves 19 (INACTIVA)
  { id: 'm6', nombre: 'Pedro', activo: true, skills: ['Cámaras'], cumple: '' }
];
const items = (page) => page.$$eval('#weekly-cumple li', ls => ls.map(l => l.innerText.replace(/\s+/g, ' ').trim()));
(async () => {
  const b = await chromium.launch({ channel: 'chromium' });
  const casos = [
    ['jueves 19 nov', '2026-11-19T15:00:00Z', 'admin'], ['jueves 19 nov', '2026-11-19T15:00:00Z', 'miembro'],
    ['domingo 22 nov', '2026-11-22T15:00:00Z', 'admin'], ['domingo 22 nov', '2026-11-22T15:00:00Z', 'miembro'],
    ['lunes 23 nov', '2026-11-23T15:00:00Z', 'miembro']
  ];
  for (const [dia, iso, quien] of casos) {
    console.log(`===== ${dia} / ${quien}`);
    const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, timezoneId: 'America/Bogota' });
    await ctx.clock.setFixedTime(new Date(iso));
    await require(H + '/cdn.js')(ctx);
    await ctx.route('https://www.gstatic.com/firebasejs/11.6.1/*', r => { const n = new URL(r.request().url()).pathname.split('/').pop();
      if (n === 'firebase-firestore.js') return r.fulfill({ contentType: 'text/javascript', body: fs.readFileSync(H + '/fs-mock-inv.js') });
      if (n === 'firebase-auth.js') return r.fulfill({ contentType: 'text/javascript', body: fs.readFileSync(H + '/' + (quien === 'admin' ? 'auth-mock.js' : 'auth-mock-anon.js')) });
      r.fulfill({ contentType: 'text/javascript', body: fs.readFileSync(sdk + n.replace('real-', '')) }); });
    await ctx.route(/\/api\//, r => r.fulfill({ contentType: 'application/json', body: '{"ok":true}' }));
    const page = await ctx.newPage(); const errs = []; page.on('pageerror', e => errs.push(e.message)); page.on('dialog', d => d.accept());
    await page.goto('http://localhost:8771/', { waitUntil: 'load' }); await page.waitForTimeout(1500);
    await page.evaluate(([p, m]) => window.__emit(p, { miembros: m }), [EQ, MIEMBROS]); await page.waitForTimeout(300);
    await page.evaluate(() => window.openWeekly()); await page.waitForTimeout(200);
    const lista = await items(page), rango = await page.textContent('#weekly-cumple-rango');
    if (dia.startsWith('jueves')) {
      pass('jueves: muestra la semana actual (lunes 16 – domingo 22), sin botón ni configuración', lista.length === 3 && lista[0].startsWith('🎉 Ana cumple años el lunes, 16 de noviembre') && lista[1].includes('Rosa') && lista[2].includes('Luis') && rango.includes('lunes 16 de noviembre al domingo 22 de noviembre'), lista.join(' | ') + ' · ' + rango);
      pass('incluye a la persona inactiva y marca "¡Hoy!"', /Rosa cumple años el jueves, 19 de noviembre ¡Hoy!/i.test(lista[1]), lista[1]);
      pass('no incluye el domingo anterior ni el lunes siguiente', !lista.join().includes('Sofía') && !lista.join().includes('Carlos'));
    } else if (dia.startsWith('domingo')) {
      pass('domingo: muestra la semana que empieza mañana (23 – 29) y a quien cumple hoy', lista.length === 2 && /Luis cumple años el domingo, 22 de noviembre ¡Hoy!/i.test(lista[0]) && lista[1].includes('Carlos cumple años el lunes, 23 de noviembre') && rango.includes('lunes 23 de noviembre al domingo 29 de noviembre'), lista.join(' | ') + ' · ' + rango);
      pass('ya no muestra los de la semana que termina hoy (Ana, Rosa)', !lista.join().includes('Ana') && !lista.join().includes('Rosa'));
    } else {
      pass('lunes: sigue mostrando la semana 23 – 29 (sin el cumpleaños de ayer)', lista.length === 1 && lista[0].includes('Carlos') && rango.includes('lunes 23'), lista.join(' | '));
    }
    const secciones = await page.evaluate(() => [...document.querySelectorAll('#weekly-card section')].filter(s => !s.classList.contains('hidden')).map(s => s.querySelector('h3').innerText.trim()));
    pass('el mensaje va antes de la programación', secciones[0].includes('Cumpleaños') && secciones[1] === 'Programación', secciones.join(' → '));
    if (dia.startsWith('jueves') && quien === 'miembro') await page.screenshot({ path: `${OUT}/cumpleauto-ventana.png` });

    // Cambios en vivo: alguien agrega un cumpleaños y todos lo ven sin recargar
    await page.evaluate(([p, m]) => window.__emit(p, { miembros: m.map(x => x.id === 'm6' ? { ...x, cumple: x.cumple || '11-' + (new Date().getDate() + 1 > 28 ? '28' : String(new Date().getDate() + 1).padStart(2, '0')) } : x) }), [EQ, MIEMBROS]);
    await page.waitForTimeout(200);
    if (dia.startsWith('jueves')) pass('si se registra un cumpleaños nuevo, aparece en vivo sin recargar', (await items(page)).join().includes('Pedro'));

    if (quien === 'admin') {
      await page.evaluate(([p, m]) => window.__emit(p, { miembros: m }), [EQ, MIEMBROS]); await page.waitForTimeout(150);
      await page.evaluate(() => { document.querySelectorAll('.open').forEach(e => e.classList.remove('open')); document.body.classList.remove('overflow-hidden'); });
      await page.click('button[title="Configurar Programación"]'); await page.waitForTimeout(400);
      pass('Configurar: ya no hay botón "Revisar cumpleaños" ni selector de semana', !(await page.$('#cfg-cumple-btn')) && !(await page.$('#cfg-cumple-fecha')));
      const previa = (await page.textContent('#cfg-cumple-previa')).replace(/\s+/g, ' ');
      pass('Configurar: muestra la vista previa automática', dia.startsWith('jueves') ? (previa.includes('Ana') && previa.includes('Rosa') && previa.includes('Luis') && previa.includes('sin fecha')) : (previa.includes('Luis') && previa.includes('Carlos')), previa);
      if (dia.startsWith('jueves')) {
        await page.locator('#cfg-cumple-previa').scrollIntoViewIfNeeded(); await page.screenshot({ path: `${OUT}/cumpleauto-config.png` });
        // Cambiar una fecha en Equipo actualiza la vista previa antes de guardar
        await page.click('#admin-tab-equipo'); await page.waitForTimeout(200);
        const c = '#cfg-equipo-container [data-m="5"]';
        await page.selectOption(c + ' .m-cumple-mes', '11'); await page.selectOption(c + ' .m-cumple-dia', '20'); await page.waitForTimeout(150);
        await page.click('#admin-tab-prog'); await page.waitForTimeout(150);
        pass('la vista previa se actualiza al registrar una fecha en Equipo (antes de guardar)', (await page.textContent('#cfg-cumple-previa')).includes('Pedro'));
        await page.click('button:has-text("Guardar Cambios")'); await page.waitForTimeout(1200);
        const sem = await page.evaluate(() => window.__store['artifacts/comunicaciones-app/public/data/config/semana']);
        pass('guardar ya no escribe una lista de cumpleaños en la programación', sem.cumpleanos === undefined && sem.cumpleSemana === undefined);
        await page.evaluate(() => { document.querySelectorAll('.open').forEach(e => e.classList.remove('open')); window.openWeekly(); }); await page.waitForTimeout(200);
        pass('después de guardar, la ventana muestra a Pedro (viernes 20)', (await items(page)).join().includes('Pedro cumple años el viernes, 20 de noviembre'));
        const [dl] = await Promise.all([page.waitForEvent('download', { timeout: 15000 }), page.click('#weekly-download-btn')]);
        await dl.saveAs(`${OUT}/cumpleauto-imagen.png`); pass('la imagen descargable se genera', fs.statSync(`${OUT}/cumpleauto-imagen.png`).size > 10000);
      }
    }
    pass('sin errores de JavaScript', errs.length === 0, errs.join(' | '));
    await ctx.close();
  }
  await b.close();
})().catch(e => { console.error('FAIL', e); process.exit(1); });
