require('../helpers/fecha.js');
const path = require('path');
const H = path.join(__dirname, '..', 'helpers'), NM = path.join(__dirname, '..', 'node_modules'), OUT = path.join(__dirname, '..', 'salida');
require('fs').mkdirSync(OUT, { recursive: true });
const { chromium } = require('playwright'); const fs = require('fs');
const sdk = NM + '/firebase/';
const pass = (n, ok, x = '') => { console.log((ok ? 'PASS ' : 'FAIL ') + n + (x ? ' -> ' + x : '')); if (!ok) process.exitCode = 1; };
(async () => {
  const b = await chromium.launch({ channel: 'chromium' });
  for (const [vista, vp, sel] of [['escritorio', { width: 1280, height: 900 }, '#cfg-roles-body'], ['movil', { width: 390, height: 844 }, '#cfg-roles-cards']]) {
    console.log('--- ' + vista);
    const ctx = await b.newContext({ viewport: vp });
    await require(H + '/cdn.js')(ctx);
    await ctx.route('https://www.gstatic.com/firebasejs/11.6.1/*', r => { const n = new URL(r.request().url()).pathname.split('/').pop();
      if (n === 'firebase-firestore.js') return r.fulfill({ contentType: 'text/javascript', body: fs.readFileSync(H + '/fs-mock-dias.js') });
      if (n === 'firebase-auth.js') return r.fulfill({ contentType: 'text/javascript', body: fs.readFileSync(H + '/auth-mock.js') });
      r.fulfill({ contentType: 'text/javascript', body: fs.readFileSync(sdk + n.replace('real-', '')) }); });
    await ctx.route('**/api/**', r => r.fulfill({ contentType: 'application/json', body: '{"ok":true,"enviados":0}' }));
    const page = await ctx.newPage(); const errs = []; page.on('pageerror', e => errs.push(e.message));
    await page.goto('http://localhost:8771/', { waitUntil: 'load' }); await page.waitForTimeout(1500);
    await page.evaluate(() => { document.querySelectorAll('.open').forEach(e => e.classList.remove('open')); document.body.classList.remove('overflow-hidden'); });
    await page.click('button[title="Configurar Programación"]'); await page.waitForTimeout(400);
    // opciones[rol][día]
    const opciones = () => page.$$eval(`${sel} select.cfg-select`, ss => {
      const o = {}; ss.forEach(s => { const k = s.dataset.r + '-' + s.dataset.d; o[k] = [...s.options].map(x => x.text.trim()).filter(t => !t.startsWith('—')); }); return o; });
    let o = await opciones();
    // Rol 0 = Cámaras, 1 = Sonido; días 0 Martes, 1 Jueves, 2 Domingo
    pass('Martes / Cámaras: Ana y Pedro (Luis solo domingo)', JSON.stringify(o['0-0']) === '["Ana","Pedro"]', JSON.stringify(o['0-0']));
    pass('Domingo / Sonido: Luis y Pedro', JSON.stringify(o['1-2']) === '["Luis","Pedro"]', JSON.stringify(o['1-2']));
    pass('Martes / Sonido: Luis no aparece', !o['1-0'].includes('Luis'), JSON.stringify(o['1-0']));
    pass('miembro antiguo sin días marcados (Pedro) aparece todos los días', ['0-0', '0-2', '1-0', '1-1', '1-2'].every(k => o[k].includes('Pedro')));
    // Equipo: casillas
    await page.click('#admin-tab-equipo'); await page.waitForTimeout(200);
    const marcas = await page.$$eval('#cfg-equipo-container [data-m]', cs => cs.map(c => c.querySelector('.m-name').value + ':' + [...c.querySelectorAll('.m-dia')].filter(x => x.checked).map(x => x.value).join('+')));
    pass('Equipo muestra los días de cada uno', marcas.join(' | ') === 'Ana:martes+jueves+domingo | Luis:domingo | Pedro:martes+jueves+domingo', marcas.join(' | '));
    await page.screenshot({ path: OUT + '/dias-equipo-' + vista + '.png' });
    // Ana deja de servir los jueves (está asignada el jueves en Cámaras)
    const ana = '#cfg-equipo-container [data-m="0"]';
    await page.uncheck(`${ana} .m-dia[value="jueves"]`); await page.waitForTimeout(200);
    await page.click('#admin-tab-prog'); await page.waitForTimeout(200);
    o = await opciones();
    pass('al quitarle el jueves a Ana, su asignación del jueves queda marcada con aviso', o['0-1'].some(t => t.includes('⚠') && t.includes('Ana') && t.includes('no puede servir el jueves')), JSON.stringify(o['0-1']));
    pass('Ana sigue disponible el martes y el domingo', o['0-0'].includes('Ana') && o['0-2'].includes('Ana'));
    await page.screenshot({ path: OUT + '/dias-prog-' + vista + '.png' });
    // Un miembro sin ningún día
    await page.click('#admin-tab-equipo');
    for (const d of ['martes', 'jueves', 'domingo']) await page.uncheck(`#cfg-equipo-container [data-m="2"] .m-dia[value="${d}"]`);
    pass('miembro sin días: muestra advertencia', (await page.textContent('#cfg-equipo-container [data-m="2"]')).includes('No aparecerá en ningún día'));
    await page.click('#admin-tab-prog'); o = await opciones();
    pass('miembro sin días no aparece en ninguna lista', Object.values(o).every(l => !l.includes('Pedro')));
    // Nuevo miembro: todos los días por defecto
    await page.click('#admin-tab-equipo');
    await page.click('#admin-pane-equipo button:has-text("Agregar") >> visible=true');
    const nuevo = await page.$$eval('#cfg-equipo-container [data-m]', cs => [...cs[cs.length - 1].querySelectorAll('.m-dia')].map(x => x.checked));
    pass('un miembro nuevo puede servir todos los días por defecto', nuevo.join() === 'true,true,true');
    await page.fill('#cfg-equipo-container [data-m="3"] .m-name', 'Sara');
    // Nombre del día no es de servicio → no se filtra; vacío → se usa el orden Martes, Jueves, Domingo
    await page.click('#admin-tab-prog');
    if (vista === 'escritorio') { await page.fill('#cfg-dia-0', 'Sábado 14'); await page.dispatchEvent('#cfg-dia-0', 'change'); }
    else { await page.fill('.cfg-dia-m[data-d="0"]', 'Sábado 14'); await page.dispatchEvent('.cfg-dia-m[data-d="0"]', 'change'); }
    await page.waitForTimeout(200); o = await opciones();
    pass('si una columna dice otro día (Sábado), no se filtra por días', o['1-0'].includes('Luis'), JSON.stringify(o['1-0']));
    if (vista === 'escritorio') { await page.fill('#cfg-dia-0', 'Martes 10'); await page.dispatchEvent('#cfg-dia-0', 'change'); }
    else { await page.fill('.cfg-dia-m[data-d="0"]', 'Martes 10'); await page.dispatchEvent('.cfg-dia-m[data-d="0"]', 'change'); }
    await page.waitForTimeout(200); o = await opciones();
    pass('al volver a "Martes 10" se filtra de nuevo', !o['1-0'].includes('Luis'));
    // Asignar a Luis el domingo y guardar
    const selD = `${sel} select.cfg-select[data-r="1"][data-d="2"]`;
    await page.selectOption(selD, 'm2'); await page.waitForTimeout(200);
    await page.click('button:has-text("Guardar Cambios")'); await page.waitForTimeout(1200);
    pass('guarda correctamente', (await page.textContent('#alert-title')).includes('Guardada'), await page.textContent('#alert-title'));
    const eq = await page.evaluate(() => window.__store['artifacts/comunicaciones-app/public/data/config/equipo'].miembros);
    pass('los días de cada miembro quedan guardados en Firebase', eq.map(m => m.nombre + ':' + m.dias.join('+')).join(' | ') === 'Ana:martes+domingo | Luis:domingo | Pedro: | Sara:martes+jueves+domingo', eq.map(m => m.nombre + ':' + m.dias.join('+')).join(' | '));
    const sem = await page.evaluate(() => window.__store['artifacts/comunicaciones-app/public/data/config/semana']);
    pass('la programación guardada es la elegida', sem.roles[1].personas[2] === 'Luis', JSON.stringify(sem.roles.map(r => r.personas)));
    pass('sin errores de JavaScript', errs.length === 0, errs.join(' | '));
    await ctx.close();
  }
  await b.close();
})().catch(e => { console.error('FAIL', e); process.exit(1); });
