require('../helpers/fecha.js');
const path = require('path');
const H = path.join(__dirname, '..', 'helpers'), NM = path.join(__dirname, '..', 'node_modules'), OUT = path.join(__dirname, '..', 'salida');
require('fs').mkdirSync(OUT, { recursive: true });
const { chromium } = require('playwright'); const fs = require('fs');
const sdk = NM + '/firebase/';
const pass = (n, ok, x = '') => { console.log((ok ? 'PASS ' : 'FAIL ') + n + (x ? ' -> ' + x : '')); if (!ok) process.exitCode = 1; };
const DISP = { m1: [0, 1, 2], m2: [0, 2], m3: [0, 1, 2], m4: [0, 1, 2], m5: [1, 2], m6: [0, 1], m7: [0, 1, 2], m9: [2] };
const SKILL = { m1: ['Cámaras', 'Textos'], m2: ['Sonido'], m3: ['Cámaras', 'Sonido'], m4: ['Cámaras', 'Transmisión', 'Textos'], m5: ['Sonido', 'Textos'], m6: ['Transmisión', 'Cámaras'], m7: ['Transmisión', 'Textos'], m9: ['Textos', 'Cámaras'] };
const ROLES = ['Cámaras', 'Sonido', 'Transmisión', 'Textos'];
(async () => {
  const b = await chromium.launch({ channel: 'chromium' });
  for (const [vista, vp, sel] of [['escritorio', { width: 1280, height: 900 }, '#cfg-roles-body'], ['movil', { width: 390, height: 844 }, '#cfg-roles-cards']]) {
    console.log('--- ' + vista);
    const ctx = await b.newContext({ viewport: vp });
    await require(H + '/cdn.js')(ctx);
    await ctx.route('https://www.gstatic.com/firebasejs/11.6.1/*', r => { const n = new URL(r.request().url()).pathname.split('/').pop();
      if (n === 'firebase-firestore.js') return r.fulfill({ contentType: 'text/javascript', body: fs.readFileSync(H + '/fs-mock-auto.js') });
      if (n === 'firebase-auth.js') return r.fulfill({ contentType: 'text/javascript', body: fs.readFileSync(H + '/auth-mock.js') });
      r.fulfill({ contentType: 'text/javascript', body: fs.readFileSync(sdk + n.replace('real-', '')) }); });
    await ctx.route('**/api/**', r => r.fulfill({ contentType: 'application/json', body: '{"ok":true,"enviados":0}' }));
    const page = await ctx.newPage(); const errs = []; page.on('pageerror', e => errs.push(e.message));
    await page.goto('http://localhost:8771/', { waitUntil: 'load' }); await page.waitForTimeout(1500);
    const cerrar = () => page.evaluate(() => { document.querySelectorAll('.open').forEach(e => e.classList.remove('open')); document.body.classList.remove('overflow-hidden'); });
    const tabla = () => page.$$eval(`${sel} select.cfg-select`, ss => { const t = {}; ss.forEach(s => { (t[s.dataset.r] = t[s.dataset.r] || [])[+s.dataset.d] = s.value; }); return t; });
    const verificar = (t, etiqueta) => {
      let ok = true; const cuenta = {}; const problemas = [];
      for (let r = 0; r < 4; r++) for (let d = 0; d < 3; d++) {
        const id = t[r][d]; if (!id) continue;
        if (!SKILL[id] || !SKILL[id].includes(ROLES[r])) problemas.push(`${id} sin habilidad ${ROLES[r]}`);
        if (!DISP[id].includes(d)) problemas.push(`${id} no disponible día ${d}`);
        cuenta[id] = (cuenta[id] || 0) + 1;
      }
      for (let d = 0; d < 3; d++) { const ids = [0, 1, 2, 3].map(r => t[r][d]).filter(Boolean); if (new Set(ids).size !== ids.length) problemas.push('repetido el día ' + d); }
      Object.entries(cuenta).forEach(([id, c]) => { if (c > 2) problemas.push(id + ' los 3 días'); });
      if (Object.keys(t).some(r => t[r].includes('m8'))) problemas.push('Rosa está inactiva');
      pass(etiqueta + ': cumple todas las reglas obligatorias', problemas.length === 0, problemas.join(', ') || JSON.stringify(cuenta));
      return cuenta;
    };
    await cerrar(); await page.click('button[title="Configurar Programación"]'); await page.waitForTimeout(400);
    // 1) Cancelar no cambia nada
    const antes = await tabla();
    page.once('dialog', d => d.dismiss());
    await page.click('button:has-text("Asignar automáticamente") >> visible=true'); await page.waitForTimeout(300);
    pass('si se cancela, la programación no cambia', JSON.stringify(await tabla()) === JSON.stringify(antes));
    // 2) Nueva semana
    await page.fill('#cfg-titulo', 'Semana del 10 al 16');
    for (const [i, v] of [[0, 'Martes 11'], [1, 'Jueves 13'], [2, 'Domingo 16']]) {
      const campo = vista === 'escritorio' ? `#cfg-dia-${i}` : `.cfg-dia-m[data-d="${i}"]`;
      await page.fill(campo, v); await page.dispatchEvent(campo, 'change');
    }
    let dlg = ''; page.once('dialog', d => { dlg = d.message(); d.accept(); });
    await page.click('button:has-text("Asignar automáticamente") >> visible=true'); await page.waitForTimeout(800);
    pass('pide confirmación antes de reemplazar', dlg.includes('Se reemplazarán'));
    const titulo = await page.textContent('#alert-title'), msg = await page.textContent('#alert-msg');
    pass('muestra el resultado', titulo.startsWith('Programación llenada'), titulo + ' | ' + msg.replace(/\n+/g, ' '));
    pass('compara con la semana guardada (la anterior)', msg.includes('«Semana del 3 al 9»'));
    let t = await tabla(); let cuenta = verificar(t, 'asignación automática');
    pass('Carlos (2 días la semana anterior) queda máximo 1 día', (cuenta.m4 || 0) <= 1, 'Carlos: ' + (cuenta.m4 || 0));
    const llenos = Object.values(t).flat().filter(Boolean).length;
    pass('llena los 12 puestos', llenos === 12, llenos + '/12');
    await page.evaluate(() => document.getElementById('alert-modal').classList.remove('open'));
    await page.screenshot({ path: OUT + '/auto-' + vista + '.png' });
    // 3) Se puede volver a presionar para otra opción y ajustar a mano
    page.once('dialog', d => d.accept());
    await page.click('button:has-text("Asignar automáticamente") >> visible=true'); await page.waitForTimeout(800);
    await page.evaluate(() => document.getElementById('alert-modal').classList.remove('open'));
    t = await tabla(); verificar(t, 'segunda vez');
    // ajuste manual: Textos del domingo = Daniel
    const sTextosDom = `${sel} select.cfg-select[data-r="3"][data-d="2"]`;
    const opciones = await page.$$eval(sTextosDom + ' option', os => os.map(o => o.value));
    const objetivo = opciones.find(v => v && v !== t[3][2]);
    await page.selectOption(sTextosDom, objetivo); await page.waitForTimeout(200);
    t = await tabla();
    pass('después de llenar se puede cambiar a mano', !!objetivo && t[3][2] === objetivo, 'Textos domingo = ' + t[3][2]);
    // 4) Guardar
    await page.click('button:has-text("Guardar Cambios")'); await page.waitForTimeout(1200);
    pass('guarda correctamente', (await page.textContent('#alert-title')).includes('Guardada'));
    const sem = await page.evaluate(() => window.__store['artifacts/comunicaciones-app/public/data/config/semana']);
    pass('se guardó la semana nueva con lo que quedó en pantalla', sem.titulo === 'Semana del 10 al 16' && JSON.stringify(sem.roles.map(r => r.ids)) === JSON.stringify([0, 1, 2, 3].map(r => t[r])));
    pass('se guardó una copia de la semana anterior', sem.anterior && sem.anterior.titulo === 'Semana del 3 al 9' && sem.anterior.roles[0].ids.join() === 'm4,m1,m4' && !sem.anterior.anterior);
    // 5) Volver a abrir sin cambiar el título: compara con la copia de la semana anterior
    await cerrar(); await page.click('button[title="Configurar Programación"]'); await page.waitForTimeout(400);
    page.once('dialog', d => d.accept());
    await page.click('button:has-text("Asignar automáticamente") >> visible=true'); await page.waitForTimeout(800);
    pass('al reabrir la misma semana compara con la copia de la semana anterior', (await page.textContent('#alert-msg')).includes('«Semana del 3 al 9»'));
    await page.evaluate(() => document.getElementById('alert-modal').classList.remove('open'));
    // 6) Guardar otra vez la misma semana (sin cambiar título) conserva la copia
    await page.click('button:has-text("Guardar Cambios")'); await page.waitForTimeout(1200);
    const sem2 = await page.evaluate(() => window.__store['artifacts/comunicaciones-app/public/data/config/semana']);
    pass('guardar de nuevo la misma semana conserva la semana anterior', sem2.anterior && sem2.anterior.titulo === 'Semana del 3 al 9');
    // 7) Rol sin nadie con la habilidad → queda vacío y se informa
    await cerrar(); await page.click('button[title="Configurar Programación"]'); await page.waitForTimeout(300);
    await page.click('#admin-tab-equipo');
    for (const idx of [0, 1, 2, 3, 4, 5, 6, 7, 8]) { const c = `#cfg-equipo-container [data-m="${idx}"] .m-skill[value="Textos"]`; if (await page.$(c)) await page.uncheck(c); }
    await page.click('#admin-tab-prog');
    page.once('dialog', d => d.accept());
    await page.click('button:has-text("Asignar automáticamente") >> visible=true'); await page.waitForTimeout(800);
    const m3 = await page.textContent('#alert-msg');
    pass('si nadie puede cubrir un rol, avisa cuáles quedaron vacíos', (await page.textContent('#alert-title')).includes('incompleta') && ['Martes 11', 'Jueves 13', 'Domingo 16'].every(d => m3.includes('Textos – ' + d)), m3.replace(/\n+/g, ' '));
    pass('sin errores de JavaScript', errs.length === 0, errs.join(' | '));
    await ctx.close();
  }
  await b.close();
})().catch(e => { console.error('FAIL', e); process.exit(1); });
