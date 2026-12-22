require('../helpers/fecha.js');
// Configurar como página completa (igual que Aportes), equipo en lista y aviso de cambios sin guardar
const path = require('path');
const H = path.join(__dirname, '..', 'helpers'), NM = path.join(__dirname, '..', 'node_modules'), OUT = path.join(__dirname, '..', 'salida');
require('fs').mkdirSync(OUT, { recursive: true });
const { chromium } = require('playwright'); const fs = require('fs');
const sdk = NM + '/firebase/';
const pass = (n, ok, x = '') => { console.log((ok ? 'PASS ' : 'FAIL ') + n + (x ? ' -> ' + x : '')); if (!ok) process.exitCode = 1; };
const EQ = 'artifacts/comunicaciones-app/public/data/config/equipo';
const quitarVentanas = (page) => page.evaluate(() => { document.querySelectorAll('.open').forEach(e => e.classList.remove('open')); document.body.classList.remove('overflow-hidden'); });
(async () => {
  const b = await chromium.launch({ channel: 'chromium' });
  for (const [vista, vp] of [['movil', { width: 390, height: 844 }], ['angosto', { width: 360, height: 740 }], ['escritorio', { width: 1280, height: 900 }]]) {
    console.log('--- ' + vista);
    const ctx = await b.newContext({ viewport: vp });
    await require(H + '/cdn.js')(ctx);
    await ctx.route('https://www.gstatic.com/firebasejs/11.6.1/*', r => { const n = new URL(r.request().url()).pathname.split('/').pop();
      if (n === 'firebase-firestore.js') return r.fulfill({ contentType: 'text/javascript', body: fs.readFileSync(H + '/fs-mock-inv.js') });
      if (n === 'firebase-auth.js') return r.fulfill({ contentType: 'text/javascript', body: fs.readFileSync(H + '/auth-mock.js') });
      r.fulfill({ contentType: 'text/javascript', body: fs.readFileSync(sdk + n.replace('real-', '')) }); });
    await ctx.route('**/api/**', r => r.fulfill({ contentType: 'application/json', body: '{"ok":true}' }));
    const page = await ctx.newPage(); const errs = []; page.on('pageerror', e => errs.push(e.message));
    page.setDefaultTimeout(8000);
    let aceptar = true, dlgs = []; page.on('dialog', d => { dlgs.push(d.type() + ':' + d.message()); return aceptar ? d.accept() : d.dismiss(); });
    const ver = (s) => page.isVisible(s), hash = () => page.evaluate(() => location.hash);
    const espera = (ms = 300) => page.waitForTimeout(ms);
    const abrir = async () => { await page.click('button[title="Configurar Programación"]'); await espera(); };
    const cabe = () => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth);
    await page.goto('http://localhost:8771/', { waitUntil: 'load' }); await espera(1500); await quitarVentanas(page);

    // Página
    await abrir();
    pass('Configurar es una página: reemplaza las secciones y tiene su dirección', await ver('#configurar-pagina') && !(await ver('#swipe-area')) && !(await ver('#bottom-nav')) && (await hash()) === '#configurar');
    const menu = await page.$eval('#cfg-nav', n => n.className), menuAp = await page.$eval('#ap-nav', n => n.className);
    pass('usa el mismo menú que Aportes', menu === menuAp && (await page.$$('#cfg-nav button')).length === 4);
    for (const t of ['prog', 'equipo', 'problemas', 'eventos']) {
      await page.click('#admin-tab-' + t); await espera(100);
      pass(`sección ${t}: se ve, cabe a lo ancho y Guardar está a la vista`, await ver('#admin-pane-' + t) && await cabe() && await page.$eval('#cfg-guardar', g => { const r = g.getBoundingClientRect(); return r.bottom <= innerHeight + 1 && r.top >= 0; }));
      await page.screenshot({ path: `${OUT}/cfg-${t}-${vista}.png` });
    }
    // Orden y forma de Programación: en el celular cambia, en el computador se queda como estaba
    await page.click('#admin-tab-prog'); await espera(100);
    const y = (s) => page.$eval(s, e => e.getBoundingClientRect().top);
    const cel = vista !== 'escritorio';
    pass(cel ? 'celular: cumpleaños va al final' : 'computador: cumpleaños sigue antes de los participantes', cel ? (await y('#cfg-cumple')) > (await y('#cfg-notas-container')) : (await y('#cfg-cumple')) < (await y('#cfg-roles-body')));
    if (cel) {
      const filas = await page.$$eval('#cfg-roles-cards .cfg-rol-m', fs => fs.map(f => { const l = f.querySelector('label'), a = l.getBoundingClientRect(), b = f.querySelector('select').getBoundingClientRect(); return a.right <= b.left && a.top < b.bottom && b.top < a.bottom && l.scrollWidth <= l.clientWidth + 1 && a.height < 30; }));
      pass('celular: cada rol tiene su lista al frente, en la misma línea', filas.length === 12 && filas.every(Boolean), filas.join());
      const nt = '#cfg-notas-container .cfg-nota-m-texto', add = 'button:has-text("Agregar Nota")';
      await page.click(add); await espera(500);
      pass('celular: la nota nueva empieza sin ícono y con el cursor listo', !(await page.$('.cfg-nota-m > i')) && await page.evaluate(() => document.activeElement.classList.contains('cfg-nota-m-texto')));
      const h0 = await page.$eval(nt, e => e.clientHeight);
      const largo = 'Ensayo general el sábado a las 6 de la tarde, llegar con ropa oscura.\n' + 'Traer los radios cargados y revisar las baterías de las cámaras. '.repeat(6) + '\nFin';
      await page.keyboard.type(largo); await espera(400);
      const m = await page.$eval(nt, e => ({ h: e.clientHeight, s: e.scrollHeight }));
      pass('celular: la nota crece y muestra todo el texto', m.h > h0 * 4 && m.s <= m.h + 1, JSON.stringify([h0, m]));
      pass('celular: al escribir, el final de la nota queda por encima de la barra de guardar', await page.evaluate(() => document.activeElement.getBoundingClientRect().bottom <= document.getElementById('cfg-guardar').getBoundingClientRect().top + 14) && await cabe());
      await page.screenshot({ path: `${OUT}/cfg-nota-larga-${vista}.png` });
      await page.click('.cfg-nota-menu > button'); await page.screenshot({ path: `${OUT}/cfg-nota-menu-${vista}.png` });
      await page.click('.cfg-nota-menu button:has-text("Agregar ícono")');
      pass('celular: los tres puntos agregan el ícono y el menú se cierra', !!(await page.$('.cfg-nota-m > i')) && !(await page.$('.cfg-nota-menu button:has-text("Eliminar")')));
      await page.click(add); await espera(500); await page.keyboard.type('Nota para borrar');
      await page.click('.cfg-nota-m:last-of-type .cfg-nota-menu > button >> nth=-1'); await page.click('.cfg-nota-menu button:has-text("Eliminar")');
      pass('celular: los tres puntos eliminan solo esa nota', (await page.$$(nt)).length === 1 && (await page.inputValue(nt)) === largo);
      await page.click('.cfg-nota-menu > button'); await page.click('#configurar-pagina h2');
      pass('celular: el menú se cierra al tocar afuera', !(await page.$('.cfg-nota-menu button:has-text("Eliminar")')));
      await page.click('button:has-text("Guardar Cambios")'); await espera(1200);
      const ns = await page.evaluate(() => window.__store['artifacts/comunicaciones-app/public/data/config/semana'].notas);
      pass('celular: la nota se guarda completa y con su ícono', ns.length === 1 && ns[0].conIcono === true && ns[0].texto === largo, JSON.stringify(ns).slice(0, 80));
      await quitarVentanas(page); await abrir();
    } else {
      await page.click('button:has-text("Agregar Nota")');
      pass('computador: las notas siguen igual (casilla de ícono marcada y botón de eliminar)', await page.isChecked('.cfg-note-row .cfg-note-icon') && await ver('.cfg-note-row button') && !(await ver('.cfg-nota-m')));
      await page.screenshot({ path: `${OUT}/cfg-notas-escritorio.png`, fullPage: true });
      await page.click('.cfg-note-row button');
    }
    dlgs = [];
    await page.click('#cfg-volver'); await espera();
    pass('sin cambios, «Volver a la app» regresa sin preguntar', !(await ver('#configurar-pagina')) && await ver('#swipe-area') && (await hash()) === '' && !dlgs.length);
    await abrir(); await page.goBack(); await espera();
    pass('el botón Atrás del celular también vuelve', !(await ver('#configurar-pagina')) && await ver('#swipe-area'));
    await page.goForward(); await espera();
    pass('y Adelante la abre de nuevo', await ver('#configurar-pagina'));
    await page.reload({ waitUntil: 'load' }); await espera(1500);
    pass('al recargar se sigue en Configurar, sin que la tape la programación', await ver('#configurar-pagina') && !(await page.$eval('#weekly-modal', e => e.classList.contains('open'))));
    await page.click('#cfg-volver'); await espera();

    // Lista del equipo
    await abrir(); await page.click('#admin-tab-equipo'); await page.click('[data-vista-eq="lista"]'); await espera();
    const fila = (i) => `#cfg-equipo-container [data-m="${i}"]`;
    const txt = async (i) => (await page.innerText(fila(i) + ' .eq-fila')).replace(/\s+/g, ' ');
    const t0 = await txt(0), t7 = await txt(7);
    pass('la lista muestra nombre, habilidades, días y estado', t0.includes('Ana') && t0.includes('Cámaras, Textos') && t0.includes('Mar · Jue · Dom') && /\bActivo/.test(t0) && t7.includes('Rosa') && t7.includes('Inactivo'), t0 + ' | ' + t7);
    pass('la lista empieza con las filas cerradas y cabe a lo ancho', !(await page.$('#cfg-equipo-container .m-name')) && await cabe());
    pass('el conteo es correcto', (await page.innerText('#cfg-equipo-conteo')) === '9 miembros · 8 activos', await page.innerText('#cfg-equipo-conteo'));
    await page.screenshot({ path: `${OUT}/cfg-lista-${vista}.png` });
    await page.click(fila(7) + ' [role="switch"]');
    pass('el interruptor activa a Rosa sin desplegar la fila', (await page.getAttribute(fila(7) + ' [role="switch"]', 'aria-checked')) === 'true' && !(await page.$(fila(7) + ' .m-name')) && await ver('#cfg-sin-guardar'));
    await page.click(fila(1) + ' .eq-abrir'); await espera(150);
    pass('al tocar una fila se despliega para editar', await page.inputValue(fila(1) + ' .m-name') === 'Luis');
    await page.check(fila(1) + ' .m-skill[value="Textos"]'); await page.selectOption(fila(1) + ' .m-cumple-mes', '3'); await page.selectOption(fila(1) + ' .m-cumple-dia', '14');
    pass('los cambios se reflejan en la fila', (await txt(1)).includes('Sonido, Textos') && (await txt(1)).includes('14 mar'), await txt(1));
    await page.screenshot({ path: `${OUT}/cfg-lista-abierta-${vista}.png` });
    pass('nada se guarda hasta tocar «Guardar Cambios»', (await page.evaluate(p => window.__store[p].miembros[7].activo, EQ)) === false);

    // Cambios sin guardar
    aceptar = false; dlgs = [];
    await page.click('#cfg-volver'); await espera();
    pass('con cambios, «Volver» pregunta y deja quedarse', dlgs.length === 1 && dlgs[0].includes('sin guardar') && await ver('#configurar-pagina'));
    await page.goBack(); await espera();
    pass('con cambios, Atrás pregunta y deja quedarse', dlgs.length === 2 && await ver('#configurar-pagina') && (await hash()) === '#configurar');
    await page.click('button[data-accion="openAportes"] >> visible=true'); await espera();
    pass('con cambios, ir a Aportes pregunta y deja quedarse', dlgs.length === 3 && await ver('#configurar-pagina') && !(await ver('#aportes-pagina')));
    await page.click('#admin-logout-btn'); await espera();
    pass('con cambios, cerrar sesión pregunta y deja quedarse', dlgs.length === 4 && await ver('#configurar-pagina'));
    await abrir();
    pass('tocar otra vez el botón de Configurar no borra lo que se está editando', await ver(fila(1) + ' .m-name') && (await txt(1)).includes('14 mar') && (await page.getAttribute(fila(7) + ' [role="switch"]', 'aria-checked')) === 'true');
    aceptar = true; dlgs = [];
    await page.click('button:has-text("Guardar Cambios")'); await espera(1200);
    const g = await page.evaluate(p => window.__store[p].miembros, EQ);
    pass('guarda, no pregunta y vuelve a la app', (await page.textContent('#alert-title')).includes('Guardada') && !dlgs.length && !(await ver('#configurar-pagina')) && (await hash()) === '');
    pass('lo editado en la lista queda guardado y los demás no cambian', g.length === 9 && g[7].activo === true && g[1].skills.join() === 'Sonido,Textos' && g[1].cumple === '03-14' && g[0].nombre === 'Ana' && g[0].skills.join() === 'Cámaras,Textos', JSON.stringify([g[1], g[7]]));
    await quitarVentanas(page);

    // Agregar en la lista, y descartar
    await abrir(); await page.click('#admin-tab-equipo'); await espera();
    pass('recuerda la vista de lista', !!(await page.$('#cfg-equipo-container .eq-fila')));
    await page.click('#admin-pane-equipo button:has-text("Agregar") >> visible=true'); await espera(600);
    pass('el miembro nuevo aparece desplegado y con el cursor en el nombre', await page.evaluate(() => document.activeElement.classList.contains('m-name') && !!document.activeElement.closest('[data-m="9"]')));
    await page.click(fila(9) + ' .eq-flecha'); await page.click('#admin-tab-prog'); await page.click('button:has-text("Guardar Cambios")'); await espera();
    pass('si falta un nombre, lleva a Equipo y despliega esa fila', (await page.textContent('#alert-title')).includes('Falta un nombre') && await ver(fila(9) + ' .m-name'));
    await quitarVentanas(page); dlgs = [];
    await page.click('#cfg-guardar button:has-text("Cancelar")'); await espera();
    pass('«Cancelar» pregunta y, al aceptar, descarta', dlgs.length === 1 && !(await ver('#configurar-pagina')) && (await page.evaluate(p => window.__store[p].miembros.length, EQ)) === 9);

    // Entre páginas
    await page.click('button[data-accion="openAportes"] >> visible=true'); await espera();
    await abrir();
    pass('de Aportes se pasa a Configurar (una sola página a la vez)', await ver('#configurar-pagina') && !(await ver('#aportes-pagina')) && (await hash()) === '#configurar');
    await page.click('button[data-accion="openAportes"] >> visible=true'); await espera();
    pass('y de Configurar a Aportes', await ver('#aportes-pagina') && !(await ver('#configurar-pagina')) && (await hash()) === '#aportes');
    pass('sin errores de JavaScript', errs.length === 0, errs.join(' | '));
    await ctx.close();
  }
  await b.close();
})().catch(e => { console.error('FAIL', e); process.exit(1); });
