// Módulo de Aportes (solo administrador): importar, abonos y su cálculo, anular, certificados,
// hermanos, reportes, ajustes e inicio de un año nuevo. Firebase simulado (tests/helpers/fs-mock-aportes.js).
const path = require('path'); const fs = require('fs');
const H = path.join(__dirname, '..', 'helpers'), NM = path.join(__dirname, '..', 'node_modules'), OUT = path.join(__dirname, '..', 'salida');
fs.mkdirSync(OUT, { recursive: true });
const { chromium } = require('playwright');
const sdk = NM + '/firebase/';
const pass = (n, ok, x = '') => console.log((ok ? 'PASS ' : 'FAIL ') + n + (x ? ' -> ' + x : ''));
const AP = 'artifacts/comunicaciones-app/public/data/aportes/';

async function abrirApp(b, { inicial = null, auth = 'auth-mock.js', vp = { width: 390, height: 844 } } = {}) {
  const ctx = await b.newContext({ viewport: vp, acceptDownloads: true });
  await ctx.clock.setFixedTime(new Date('2026-11-19T15:00:00Z'));
  await ctx.route('https://www.gstatic.com/firebasejs/11.6.1/*', r => { const n = new URL(r.request().url()).pathname.split('/').pop();
    if (n === 'firebase-firestore.js') return r.fulfill({ contentType: 'text/javascript', body: fs.readFileSync(H + '/fs-mock-aportes.js') });
    if (n === 'firebase-auth.js') return r.fulfill({ contentType: 'text/javascript', body: fs.readFileSync(H + '/' + auth) });
    r.fulfill({ contentType: 'text/javascript', body: fs.readFileSync(sdk + n.replace('real-', '')) }); });
  await require(H + '/cdn.js')(ctx);
  if (inicial) await ctx.addInitScript(d => { window.__aportesInicial = d; }, inicial);
  const page = await ctx.newPage(); page.errs = []; page.on('pageerror', e => page.errs.push(e.message));
  page.dialogos = []; page.on('dialog', d => { page.dialogos.push(d.message()); d.accept(); });
  await page.goto('http://localhost:8770/', { waitUntil: 'load' }); await page.waitForTimeout(1200);
  await page.evaluate(() => { document.querySelectorAll('.open').forEach(e => e.classList.remove('open')); document.body.classList.remove('overflow-hidden'); });
  return { ctx, page };
}
const st = (page, id) => page.evaluate(p => window.__store[p] && JSON.parse(JSON.stringify(window.__store[p])), AP + id);
const alerta = async (page) => { const t = await page.textContent('#alert-title'), m = await page.textContent('#alert-msg'); await page.evaluate(() => document.getElementById('alert-modal').classList.remove('open')); return t + ' | ' + m; };
const texto = (page, sel) => page.$eval(sel, e => e.innerText.replace(/\s+/g, ' ').trim());
const visible = (page, sel) => page.isVisible(sel);

(async () => {
  const b = await chromium.launch({ channel: 'chromium' });
  // ===================== 1. Sin datos: importar =====================
  let { ctx, page } = await abrirApp(b);
  await page.click('button[title="Aportes mensuales"]'); await page.waitForTimeout(300);
  pass('abre la página de aportes con sesión de administrador', await visible(page, '#aportes-pagina'));
  pass('la página reemplaza las secciones de la app y tiene su dirección', !(await visible(page, '#swipe-area')) && !(await visible(page, '#bottom-nav')) && (await page.evaluate(() => location.hash)) === '#aportes');
  pass('empieza en el Resumen', await visible(page, '#ap-pane-res') && !(await visible(page, '#ap-pane-reg')));
  pass('sin datos ofrece importar los datos iniciales', (await texto(page, '#ap-banner')).includes('Aún no hay datos de aportes'), await texto(page, '#ap-banner'));
  pass('sin datos, la lista de hermanos está desactivada', await page.$eval('#ap-sel', s => s.disabled));
  await page.click('#ap-banner button'); await page.waitForTimeout(400);
  pass('importar pide confirmación', page.dialogos.pop().includes('Importar los aportes'));
  pass('importar avisa cuántos hermanos cargó', (await alerta(page)).includes('Se cargaron los aportes de 23 hermanos'));
  let y = await st(page, '2026');
  pass('quedan 23 hermanos en 2026', y && y.hermanos.length === 23 && y.abonos.length === 0);
  pass('el aviso de importar desaparece', (await texto(page, '#ap-banner')) === '');
  const opciones = await page.$$eval('#ap-sel option', os => os.map(o => o.textContent));
  pass('la lista de hermanos sale en orden alfabético', opciones[0] === 'Selecciona un hermano...' && opciones[1] === 'Alfonso Gamez' && opciones.length === 24, opciones.slice(0, 3).join(', '));

  // ===================== 2. Resumen y abono =====================
  const totalImport = (await st(page, '2026')).hermanos.reduce((t, x) => t + x.meses.reduce((a, m) => a + m.p, 0) + (x.saldo || 0), 0);
  pass('Resumen: balance, quién está al día y pendientes', (await texto(page, '#ap-res-aportado')) === '$' + totalImport.toLocaleString('es-CO') && (await texto(page, '#ap-res-aldia')).endsWith('de 23') && (await texto(page, '#ap-res-atrasados')).includes('Debe'), [await texto(page, '#ap-res-aportado'), await texto(page, '#ap-res-aldia')].join(' / '));
  await page.click('#ap-tab-reg'); await page.waitForTimeout(100);
  await page.selectOption('#ap-sel', 'h14'); await page.waitForTimeout(150);   // Alfonso Gamez: pagó solo enero
  let r = await texto(page, '#ap-resumen');
  pass('resumen del hermano: total, último mes y mes de inicio', r.includes('TOTAL APORTADO 2026 $10.000') && r.includes('ÚLTIMO MES PAGADO Enero') && r.includes('EMPIEZA A APORTAR Enero'), r);
  pass('se muestran las acciones', await visible(page, '#ap-acciones'));
  await page.click('button:has-text("Agregar abono")'); await page.waitForTimeout(200);
  pass('el formulario de abono se abre', await visible(page, '#ap-form'));
  pass('sin monto, la vista previa lo pide', (await texto(page, '#ap-preview')).includes('Escribe el monto'));
  const rapidos = await page.$$eval('#ap-quick button', bs => bs.map(x => x.innerText.replace(/\s+/g, ' ').trim()));
  pass('botones rápidos de 1, 2 y 3 meses con la tarifa', rapidos.join(' / ') === '1 mes $10.000 / 2 meses $20.000 / 3 meses $30.000', rapidos.join(' / '));
  await page.click('#ap-quick button >> nth=1'); await page.waitForTimeout(100);
  pass('el botón rápido llena el monto', (await page.inputValue('#ap-monto')) === '20000');
  r = await texto(page, '#ap-preview');
  pass('vista previa: iba hasta enero, llegaría a marzo y cubre febrero y marzo', r.includes('Iba hasta: Enero 2026') && r.includes('Llegaría hasta: Marzo 2026') && r.includes('Cubre: Febrero y Marzo'), r);
  await page.fill('#ap-monto', '$25.000'); await page.waitForTimeout(100);
  r = await texto(page, '#ap-preview');
  pass('al escribir el monto se recalcula y muestra el saldo a favor', r.includes('$25.000') && r.includes('Saldo a favor: $5.000'), r);
  const receptores = await page.$$eval('#ap-recibe option', os => os.map(o => o.textContent));
  pass('lista de quién recibe con los receptores por defecto', receptores.join(' / ') === '¿Quién recibió el abono? / Maritza Sánchez / Jeferson Rivas', receptores.join(' / '));
  await page.click('#ap-reg-btn'); await page.waitForTimeout(200);
  pass('sin quién recibió no se registra', (await alerta(page)).startsWith('Falta quién recibió') && (await st(page, '2026')).abonos.length === 0);
  await page.selectOption('#ap-recibe', 'Jeferson Rivas');
  await page.click('#ap-reg-btn'); await page.waitForTimeout(1500);
  y = await st(page, '2026'); let cfg = await st(page, 'config');
  let h = y.hermanos.find(x => x.id === 'h14'), ab = y.abonos[0];
  pass('el abono actualiza los meses y el saldo del hermano', h.meses[1].p === 10000 && h.meses[2].p === 10000 && h.meses[3].p === 0 && h.saldo === 5000, JSON.stringify(h.meses.slice(0, 4)) + ' saldo ' + h.saldo);
  pass('el abono queda registrado con su número consecutivo', ab && ab.n === 1 && cfg.consecutivo === 1 && ab.monto === 25000 && ab.recibio === 'Jeferson Rivas' && ab.antes === 0 && ab.despues === 2 && ab.totalDespues === 35000, JSON.stringify(ab));
  pass('después de registrar se muestra el comprobante', await visible(page, '#ap-cert-modal') && (await page.textContent('#ap-cert-title')) === 'Abono registrado');
  await page.waitForSelector('#ap-cert-img:not(.hidden)', { timeout: 5000 }).catch(() => {});
  pass('el comprobante se genera como imagen', await visible(page, '#ap-cert-img') && /^blob:/.test(await page.getAttribute('#ap-cert-img', 'src')));
  const [d1] = await Promise.all([page.waitForEvent('download'), page.click('#ap-cert-modal button:has-text("Descargar")')]);
  pass('el comprobante se descarga con el nombre del hermano y la fecha', d1.suggestedFilename() === 'abono-alfonso-gamez-20261119.png', d1.suggestedFilename());
  await d1.saveAs(OUT + '/aportes-comprobante.png');
  await page.click('#ap-cert-modal button:has-text("Cerrar")'); await page.waitForTimeout(150);
  pass('el formulario se cierra después de registrar', !(await visible(page, '#ap-form')));
  r = await texto(page, '#ap-resumen');
  pass('el resumen se actualiza solo', r.includes('$35.000') && r.includes('ÚLTIMO MES PAGADO Marzo') && r.includes('SALDO A FAVOR $5.000'), r);
  r = await texto(page, '#ap-hist-card');
  pass('el historial muestra el movimiento', r.includes('Movimientos de 2026') && r.includes('$25.000') && r.includes('N° 0001') && r.includes('Llegó hasta Marzo') && r.includes('Recibió Jeferson Rivas'), r);

  // pago parcial: Samuel Quintero (h16) pagó 5.000 de enero
  await page.selectOption('#ap-sel', 'h16'); await page.waitForTimeout(150);
  r = await texto(page, '#ap-resumen');
  pass('se avisa el pago parcial pendiente', r.includes('Pago parcial pendiente de completar: Enero ($5.000 de $10.000)'), r);
  pass('al cambiar de hermano el formulario queda cerrado y sin historial', !(await visible(page, '#ap-form')) && !(await visible(page, '#ap-hist-card')));
  await page.click('button:has-text("Agregar abono")'); await page.fill('#ap-monto', '15000'); await page.waitForTimeout(100);
  r = await texto(page, '#ap-preview');
  pass('un abono primero completa el mes parcial', r.includes('Iba hasta: sin aportes') && r.includes('Llegaría hasta: Febrero 2026') && r.includes('Cubre: Enero y Febrero'), r);
  await page.selectOption('#ap-recibe', 'Maritza Sánchez'); await page.click('#ap-reg-btn'); await page.waitForTimeout(1500);
  await page.click('#ap-cert-modal button:has-text("Cerrar")');
  y = await st(page, '2026'); h = y.hermanos.find(x => x.id === 'h16');
  pass('mes parcial completado y número consecutivo 2', h.meses[0].p === 10000 && h.meses[1].p === 10000 && y.abonos[1].n === 2 && y.abonos[1].aplic[0].pPrev === 5000);

  // ===================== 3. Anular =====================
  await page.selectOption('#ap-sel', 'h14'); await page.waitForTimeout(150);
  pass('el último abono se puede anular', (await page.$$('#ap-hist button:has-text("Anular")')).length === 1);
  await page.click('#ap-hist button:has-text("Anular")'); await page.waitForTimeout(800);
  pass('anular pide confirmación', page.dialogos.pop().includes('¿Anular este abono?'));
  y = await st(page, '2026'); h = y.hermanos.find(x => x.id === 'h14');
  pass('al anular, los meses y el saldo vuelven a como estaban', h.meses[1].p === 0 && h.meses[2].p === 0 && h.saldo === 0 && y.abonos[0].anulado === true && !!y.abonos[0].anuladoFecha);
  r = await texto(page, '#ap-hist-card');
  pass('el historial lo muestra ANULADO y ya no se puede anular', r.includes('ANULADO') && (await page.$$('#ap-hist button:has-text("Anular")')).length === 0, r);
  pass('el resumen vuelve a enero', (await texto(page, '#ap-resumen')).includes('ÚLTIMO MES PAGADO Enero'));
  await page.click('#ap-hist button:has-text("Ver certificado")'); await page.waitForTimeout(600);
  pass('se puede ver el comprobante de un abono anterior', await visible(page, '#ap-cert-modal') && (await page.textContent('#ap-cert-title')) === 'Abono registrado');
  await page.click('#ap-cert-modal button:has-text("Cerrar")');
  await page.click('button:has-text("Generar certificado")'); await page.waitForTimeout(600);
  pass('certificado de estado del hermano', (await page.textContent('#ap-cert-title')) === 'Certificado de aportes');
  const [d2] = await Promise.all([page.waitForEvent('download'), page.click('#ap-cert-modal button:has-text("Descargar")')]);
  pass('el certificado se descarga con su nombre', d2.suggestedFilename() === 'certificado-alfonso-gamez-20261119.png', d2.suggestedFilename());
  await page.click('#ap-cert-modal button:has-text("Cerrar")');
  pass('al cerrar el certificado la página se puede desplazar', await page.evaluate(() => !document.body.classList.contains('overflow-hidden')));
  await page.click('#ap-tab-res'); await page.waitForTimeout(100);
  const movs = await texto(page, '#ap-res-movs');
  pass('Resumen: últimos movimientos (con los anulados marcados)', movs.includes('Samuel Quintero') && movs.includes('+$15.000') && movs.includes('ANULADO'), movs.slice(0, 160));
  await page.click('#ap-res-atrasados button:has-text("Alfonso")'); await page.waitForTimeout(150);
  pass('tocar un pendiente lo abre en Registrar', await visible(page, '#ap-pane-reg') && (await page.inputValue('#ap-sel')) === 'h14');

  // ===================== 4. Hermanos =====================
  await page.click('#ap-tab-her'); await page.waitForTimeout(150);
  pass('pestaña Hermanos con el conteo', (await page.textContent('#ap-her-count')) === '23 hermanos' && (await page.$$('#ap-her-list tbody tr')).length === 23);
  const celdas = await page.$$eval('#ap-her-list tbody tr[data-hermano="h14"] td span', ss => ss.map(x => x.textContent.trim()).join(''));
  pass('tablero de meses: pagado, pendiente vencido y por vencer', celdas === '✓!!!!!!!!!!·', celdas);
  const celdasParcial = await page.$$eval('#ap-her-list tbody tr[data-hermano="h16"] td span', ss => ss.map(x => x.textContent.trim()).join(''));
  pass('tablero de meses: los meses de Samuel (completó enero y febrero)', celdasParcial.startsWith('✓✓!'), celdasParcial);
  r = await texto(page, '#ap-her-list tbody tr >> nth=0');
  pass('cada hermano muestra su último mes pagado', r.includes('Alfonso Gamez') && r.includes('Último pagado: Enero'), r);
  await page.click('#ap-pane-her button:has-text("Agregar hermano") >> visible=true'); await page.waitForTimeout(200);
  pass('se abre el formulario de hermano nuevo', await visible(page, '#ap-her-modal') && (await page.textContent('#ap-her-title')) === 'Agregar hermano' && (await page.inputValue('#ap-her-inicio')) === '10', await page.inputValue('#ap-her-inicio'));
  await page.click('#ap-her-save'); await page.waitForTimeout(200);
  pass('sin nombre no se guarda', (await alerta(page)).startsWith('Falta el nombre'));
  await page.fill('#ap-her-nombre', '  alfonso   GAMEZ '); await page.click('#ap-her-save'); await page.waitForTimeout(600);
  pass('no permite nombres repetidos (sin importar mayúsculas)', (await alerta(page)).includes('Ya existe un hermano con ese nombre') && (await st(page, '2026')).hermanos.length === 23);
  await page.fill('#ap-her-nombre', '  Zoe   Pérez '); await page.selectOption('#ap-her-inicio', '2'); await page.click('#ap-her-save'); await page.waitForTimeout(600);
  y = await st(page, '2026'); const nuevo = y.hermanos.find(x => x.nombre === 'Zoe Pérez');
  pass('agrega al hermano con su mes de inicio', nuevo && nuevo.inicio === 2 && nuevo.meses.length === 12 && nuevo.saldo === 0 && !(await visible(page, '#ap-her-modal')));
  pass('la lista se actualiza sola', (await page.textContent('#ap-her-count')) === '24 hermanos');
  await page.click(`#ap-her-list button[title="Editar"] >> nth=0`); await page.waitForTimeout(200);
  pass('editar carga sus datos', (await page.textContent('#ap-her-title')) === 'Editar hermano' && (await page.inputValue('#ap-her-nombre')) === 'Alfonso Gamez' && (await page.inputValue('#ap-her-inicio')) === '0');
  await page.selectOption('#ap-her-inicio', '3'); await page.click('#ap-her-save'); await page.waitForTimeout(600);
  pass('no deja mover el inicio después de meses ya pagados', (await alerta(page)).includes('ya tiene aportes antes de ese mes'));
  await page.fill('#ap-her-nombre', 'Alfonso Gámez'); await page.selectOption('#ap-her-inicio', '0'); await page.click('#ap-her-save'); await page.waitForTimeout(600);
  pass('editar el nombre se guarda', (await st(page, '2026')).hermanos.find(x => x.id === 'h14').nombre === 'Alfonso Gámez');
  await page.click('#ap-her-list tbody tr:has-text("Alfonso Gámez") button[title="Eliminar"]'); await page.waitForTimeout(600);
  pass('no deja eliminar a quien tiene aportes', page.dialogos.pop().includes('¿Eliminar a Alfonso Gámez?') && (await alerta(page)).includes('Solo se pueden eliminar hermanos sin aportes'));
  await page.click('#ap-her-list tbody tr:has-text("Zoe Pérez") button[title="Eliminar"]'); await page.waitForTimeout(600);
  pass('elimina a un hermano sin aportes', !(await st(page, '2026')).hermanos.some(x => x.nombre === 'Zoe Pérez') && (await page.textContent('#ap-her-count')) === '23 hermanos');

  // ===================== 5. Reportes =====================
  await page.click('#ap-tab-rep'); await page.waitForTimeout(200);
  const anios = await page.$$eval('#ap-rep-year option', os => os.map(o => o.value));
  pass('el reporte ofrece el año actual', anios.join() === '2026', anios.join());
  r = await texto(page, '#ap-rep-table');
  const totalEsperado = (await st(page, '2026')).hermanos.reduce((s, x) => s + x.meses.reduce((t, m) => t + m.p, 0) + (x.saldo || 0), 0);
  pass('reporte por hermano con total general', (await page.$$('#ap-rep-table tbody tr')).length === 24 && r.includes('Total general $' + totalEsperado.toLocaleString('es-CO')) && r.includes('Alfonso Gámez Enero $10.000'), r.slice(0, 80) + ' … ' + r.slice(-40));
  const [d3] = await Promise.all([page.waitForEvent('download'), page.click('#ap-rep-dl')]);
  pass('el reporte se descarga como imagen', d3.suggestedFilename() === 'reporte-aportes-2026.png', d3.suggestedFilename());
  await d3.saveAs(OUT + '/aportes-reporte.png');
  await page.click('#ap-mode-rec'); await page.waitForTimeout(200);
  pass('vista por quien recibió: cambia los botones y la tabla', await visible(page, '#ap-rec-view') && !(await visible(page, '#ap-rep-table')) && !(await visible(page, '#ap-rep-actions')) && await visible(page, '#ap-rec-actions'));
  r = await texto(page, '#ap-rec-body');
  pass('recaudo por persona: los anulados no se suman', r.includes('Jeferson Rivas 0 abonos $0') && r.includes('Maritza Sánchez 1 abono $15.000') && r.includes('ANULADO') && r.includes('Total general $15.000'), r);
  await page.selectOption('#ap-rec-filter', 'Maritza Sánchez'); await page.waitForTimeout(200);
  r = await texto(page, '#ap-rec-body');
  pass('filtro por quien recibió', !r.includes('Jeferson') && r.includes('Total recibido $15.000'), r);
  const [d4] = await Promise.all([page.waitForEvent('download'), page.click('#ap-rec-dl')]);
  pass('el recaudo filtrado se descarga con el nombre', d4.suggestedFilename() === 'recaudo-aportes-2026-maritza-sanchez.png', d4.suggestedFilename());
  await d4.saveAs(OUT + '/aportes-recaudo.png');
  await page.click('#ap-mode-her'); await page.waitForTimeout(150);
  pass('volver a la vista por hermano', await visible(page, '#ap-rep-table') && await visible(page, '#ap-rep-actions') && !(await visible(page, '#ap-rec-view')));

  // ===================== 6. Ajustes =====================
  await page.click('#ap-tab-set'); await page.waitForTimeout(150);
  pass('ajustes muestra la tarifa actual', (await page.inputValue('#ap-tarifa')) === '10000');
  await page.fill('#ap-tarifa', '500'); await page.click('#ap-tarifa-btn'); await page.waitForTimeout(400);
  pass('no acepta una tarifa muy baja', (await alerta(page)).startsWith('Tarifa no válida'));
  await page.fill('#ap-tarifa', '12.000'); await page.click('#ap-tarifa-btn'); await page.waitForTimeout(600);
  pass('guarda la tarifa', (await st(page, 'config')).tarifa === 12000 && (await alerta(page)).includes('$12.000'));
  pass('lista de quienes reciben', (await page.$$eval('.ap-rec-in', is => is.map(i => i.value))).join() === 'Maritza Sánchez,Jeferson Rivas');
  await page.click('#ap-pane-set button:has-text("Agregar")'); await page.waitForTimeout(100);
  pass('agregar deja el cursor en la fila nueva', await page.evaluate(() => document.activeElement.classList.contains('ap-rec-in') && document.activeElement.value === ''));
  await page.keyboard.type('  Pedro   Ruiz ');
  await page.click('#ap-rec-list button >> nth=0'); await page.waitForTimeout(100);
  pass('quitar una fila', (await page.$$eval('.ap-rec-in', is => is.map(i => i.value))).join() === 'Jeferson Rivas,  Pedro   Ruiz ');
  await page.click('#ap-pane-set button:has-text("Agregar")'); await page.keyboard.type('jeferson rivas');
  await page.click('#ap-rec-btn'); await page.waitForTimeout(600);
  pass('guarda la lista sin espacios de más ni repetidos', JSON.stringify((await st(page, 'config')).receptores) === '["Jeferson Rivas","Pedro Ruiz"]' && (await alerta(page)).startsWith('Guardado'), JSON.stringify((await st(page, 'config')).receptores));
  await page.click('#ap-tab-reg'); await page.selectOption('#ap-sel', 'h14'); await page.click('button:has-text("Agregar abono")'); await page.waitForTimeout(150);
  const rap2 = await page.$$eval('#ap-quick button', bs => bs.map(x => x.innerText.replace(/\s+/g, ' ').trim()));
  pass('los abonos nuevos usan la tarifa y la lista nuevas', rap2[0] === '1 mes $12.000' && (await page.$$eval('#ap-recibe option', os => os.map(o => o.textContent))).join() === '¿Quién recibió el abono?,Jeferson Rivas,Pedro Ruiz', rap2.join(' / '));
  await page.click('#ap-form button:has-text("Cancelar")');
  pass('cancelar cierra el formulario', !(await visible(page, '#ap-form')));
  await page.screenshot({ path: OUT + '/aportes-registrar.png' });
  await page.click('#ap-volver'); await page.waitForTimeout(200);
  pass('«Volver a la app» regresa a las secciones', !(await visible(page, '#aportes-pagina')) && await visible(page, '#swipe-area') && (await page.evaluate(() => location.hash)) === '');
  await page.click('button[title="Aportes mensuales"]'); await page.waitForTimeout(300);
  await page.goBack(); await page.waitForTimeout(300);
  pass('el botón Atrás del celular también vuelve a la app', !(await visible(page, '#aportes-pagina')) && await visible(page, '#swipe-area'));
  await page.goForward(); await page.waitForTimeout(500);
  pass('y Adelante vuelve a Aportes', await visible(page, '#aportes-pagina'));
  await page.reload({ waitUntil: 'load' }); await page.waitForTimeout(1500);
  pass('al recargar estando en Aportes, sigue en Aportes', await visible(page, '#aportes-pagina') && !(await visible(page, '#swipe-area')));
  await page.evaluate(() => window.openTab('checklist')); await page.waitForTimeout(200);
  pass('ir a una sección de la app cierra Aportes', !(await visible(page, '#aportes-pagina')) && await visible(page, '#checklist'));
  pass('sin errores de JavaScript (administrador)', page.errs.length === 0, page.errs.join(' | '));
  await ctx.close();

  // ===================== 7. Año nuevo =====================
  const mes = (p) => ({ p, t: p ? 10000 : 0 });
  ({ ctx, page } = await abrirApp(b, { inicial: {
    config: { tarifa: 10000, receptores: ['Maritza Sánchez'], consecutivo: 7 },
    '2025': { anio: 2025, hermanos: [
      { id: 'h1', nombre: 'Beto', inicio: 0, meses: Array.from({ length: 12 }, () => mes(10000)), saldo: 25000 },
      { id: 'h2', nombre: 'Ana', inicio: 3, meses: Array.from({ length: 12 }, (_, i) => mes(i < 5 ? 10000 : 0)), saldo: 0 }
    ], abonos: [{ id: 'x1', tipo: 'abono', n: 7, hid: 'h1', nombre: 'Beto', fecha: '2025-06-01T15:00:00.000Z', monto: 25000, recibio: 'Maritza Sánchez', anulado: false }] }
  }, vp: { width: 1280, height: 900 } }));
  await page.click('button[title="Aportes mensuales"]'); await page.waitForTimeout(300);
  pass('con datos del año anterior ofrece iniciar el año', (await texto(page, '#ap-banner')).includes('Ya empezó 2026') && (await texto(page, '#ap-banner')).includes('hermanos de 2025'), await texto(page, '#ap-banner'));
  await page.click('#ap-tab-her');
  pass('sin el año iniciado, Hermanos lo indica', (await texto(page, '#ap-her-list')).includes('Primero inicia el año'));
  await page.click('#ap-pane-her button:has-text("Agregar hermano") >> visible=true'); await page.waitForTimeout(200);
  pass('no deja agregar hermanos sin iniciar el año', (await alerta(page)).startsWith('Falta iniciar el año') && !(await visible(page, '#ap-her-modal')));
  await page.click('#ap-tab-rep'); await page.waitForTimeout(150);
  pass('el reporte permite ver el año anterior', (await page.$$eval('#ap-rep-year option', os => os.map(o => o.value))).join() === '2026,2025');
  pass('el año actual sin datos lo indica', (await texto(page, '#ap-rep-table')).includes('No hay datos de este año') && !(await visible(page, '#ap-rep-actions')));
  await page.selectOption('#ap-rep-year', '2025'); await page.waitForTimeout(150);
  pass('reporte del año anterior', (await texto(page, '#ap-rep-table')).includes('Total general $195.000'), await texto(page, '#ap-rep-table'));
  await page.click('#ap-mode-rec'); await page.waitForTimeout(150);
  pass('recaudo del año anterior (sin receptores vacíos)', (await texto(page, '#ap-rec-body')).startsWith('Maritza Sánchez 1 abono $25.000'), await texto(page, '#ap-rec-body'));
  await page.click('#ap-mode-her');
  await page.click('#ap-banner button'); await page.waitForTimeout(800);
  pass('iniciar el año pide confirmación', page.dialogos.pop().includes('¿Iniciar el año 2026?'));
  pass('avisa que el año quedó iniciado', (await alerta(page)).startsWith('Año 2026 iniciado'));
  y = await st(page, '2026');
  const beto = y.hermanos.find(x => x.id === 'h1'), ana = y.hermanos.find(x => x.id === 'h2');
  pass('el saldo a favor se aplica a los meses del año nuevo', beto.meses[0].p === 10000 && beto.meses[1].p === 10000 && beto.meses[2].p === 0 && beto.saldo === 5000 && beto.inicio === 0);
  pass('los pendientes del año anterior no se cobran', ana.meses.every(m => m.p === 0) && ana.saldo === 0 && ana.inicio === 0);
  pass('queda el movimiento del saldo aplicado', y.abonos.length === 1 && y.abonos[0].tipo === 'saldo' && y.abonos[0].monto === 20000 && y.abonos[0].meses === 2);
  await page.click('#ap-tab-reg'); await page.selectOption('#ap-sel', 'h1'); await page.waitForTimeout(150);
  r = await texto(page, '#ap-hist-card');
  pass('el historial muestra el saldo del año anterior aplicado', r.includes('Saldo del año anterior aplicado: $20.000 (2 meses)'), r);
  pass('el saldo aplicado no se puede anular', (await page.$$('#ap-hist button')).length === 0);
  await page.screenshot({ path: OUT + '/aportes-anio-nuevo.png' });
  pass('sin errores de JavaScript (año nuevo)', page.errs.length === 0, page.errs.join(' | '));
  await ctx.close();

  // ===================== 8. Sin sesión =====================
  ({ ctx, page } = await abrirApp(b, { auth: 'auth-mock-anon.js' }));
  await page.click('button[title="Aportes mensuales"]'); await page.waitForTimeout(300);
  pass('sin sesión pide iniciar sesión y no muestra los aportes', await visible(page, '#password-modal') && !(await visible(page, '#aportes-pagina')));
  pass('sin sesión no se leen los aportes', (await page.evaluate(() => window.__transacciones)) === 0);
  await ctx.close();

  // ===================== 9. Gastos y compras =====================
  const mesG = (p) => ({ p, t: p ? 10000 : 0 });
  ({ ctx, page } = await abrirApp(b, { inicial: {
    config: { tarifa: 10000, receptores: ['Maritza Sánchez', 'Jeferson Rivas'], consecutivo: 1 },
    '2025': { anio: 2025, hermanos: [{ id: 'h1', nombre: 'Ana', inicio: 0, meses: Array.from({ length: 12 }, () => mesG(10000)), saldo: 0 }], abonos: [] },
    '2026': { anio: 2026, hermanos: [
      { id: 'h1', nombre: 'Ana', inicio: 0, meses: Array.from({ length: 12 }, (_, i) => mesG(i < 10 ? 10000 : 0)), saldo: 0 },
      { id: 'h2', nombre: 'Luis', inicio: 0, meses: Array.from({ length: 12 }, (_, i) => mesG(i < 5 ? 10000 : 0)), saldo: 0 }
    ], abonos: [{ id: 'a1', tipo: 'abono', n: 1, hid: 'h1', nombre: 'Ana', fecha: '2026-05-01T15:00:00.000Z', monto: 100000, recibio: 'Maritza Sánchez', anulado: false }] }
  } }));
  const llamadasInv = []; let invFalla = false;
  await ctx.route('**/api/inventario', r => { const body = JSON.parse(r.request().postData()); llamadasInv.push({ ...body, auth: r.request().headers()['authorization'] });
    if (invFalla) return r.fulfill({ status: 500, contentType: 'application/json', body: JSON.stringify({ error: 'Servidor no disponible' }) });
    r.fulfill({ contentType: 'application/json', body: JSON.stringify({ ok: true, equipo: { id: 'q' + llamadasInv.length, ...body.equipo } }) }); });
  await page.click('button[title="Aportes mensuales"]'); await page.waitForTimeout(300);
  await page.click('#ap-tab-gas'); await page.waitForTimeout(200);
  pass('pestaña Gastos con el balance del año', (await texto(page, '#ap-bal-aportado')) === '$150.000' && (await texto(page, '#ap-bal-gastado')) === '$0' && (await texto(page, '#ap-bal-disponible')) === '$150.000');
  pass('sin gastos lo indica', (await texto(page, '#ap-gas-list')).includes('No hay gastos registrados en 2026'));
  await page.click('#ap-gas-btn'); await page.waitForTimeout(200);
  pass('el formulario se abre con la fecha de hoy y la pregunta del inventario', await visible(page, '#ap-gas-form') && (await page.inputValue('#ap-gas-fecha')) === '2026-11-19' && await visible(page, '#ap-gas-inv'));
  await page.click('#ap-gas-guardar'); await page.waitForTimeout(200);
  pass('sin descripción no se guarda', (await alerta(page)).startsWith('Falta qué se compró'));
  await page.fill('#ap-gas-desc', '  Micrófono   Shure '); await page.fill('#ap-gas-monto', '$85.000');
  await page.click('#ap-gas-guardar'); await page.waitForTimeout(200);
  pass('sin quién pagó no se guarda', (await alerta(page)).startsWith('Falta quién pagó') && !((await st(page, '2026')).gastos || []).length);
  await page.selectOption('#ap-gas-paga', 'Maritza Sánchez'); await page.selectOption('#ap-gas-cat', 'Audio / Micrófonos'); await page.fill('#ap-gas-cant', '2');
  pass('muestra el código que tendrá en el inventario', (await texto(page, '#ap-gas-inv')).includes('MIC-01'));
  await page.click('#ap-gas-guardar'); await page.waitForTimeout(1200);
  let yG = await st(page, '2026'), g1 = (yG.gastos || [])[0];
  pass('el gasto queda guardado con su número', g1 && g1.n === 1 && g1.tipo === 'equipo' && g1.descripcion === 'Micrófono Shure' && g1.monto === 85000 && g1.fecha === '2026-11-19' && g1.pagadoPor === 'Maritza Sánchez' && (await st(page, 'config')).consecutivoGasto === 1, JSON.stringify(g1));
  const inv1 = llamadasInv[0] || {};
  pass('el equipo se agrega al inventario con la sesión del administrador', inv1.accion === 'guardarEquipo' && inv1.auth === 'Bearer ID-TOKEN-ADMIN' && inv1.equipo.nombre === 'Micrófono Shure' && inv1.equipo.codigo === 'MIC-01' && inv1.equipo.categoria === 'Audio / Micrófonos' && inv1.equipo.cantidad === 2 && inv1.equipo.fechaIngreso === '2026-11-19' && inv1.equipo.estado === 'bueno' && /G-0001.*\$85\.000.*Maritza/.test(inv1.equipo.observaciones), JSON.stringify(inv1.equipo));
  pass('y el gasto queda enlazado con el equipo', g1.equipoId === 'q1' && g1.equipoCodigo === 'MIC-01');
  pass('avisa con el código del inventario', (await alerta(page)).includes('MIC-01') && !(await visible(page, '#ap-gas-form')));
  pass('el balance se actualiza solo', (await texto(page, '#ap-bal-gastado')) === '$85.000' && (await texto(page, '#ap-bal-disponible')) === '$65.000');

  await page.click('#ap-gas-btn'); await page.click('#ap-gas-tipo-servicio'); await page.waitForTimeout(100);
  pass('un servicio no pregunta por el inventario', !(await visible(page, '#ap-gas-inv')));
  await page.fill('#ap-gas-desc', 'Reparación cámara 2'); await page.fill('#ap-gas-monto', '40000'); await page.selectOption('#ap-gas-paga', 'Jeferson Rivas'); await page.fill('#ap-gas-prov', 'Taller Video');
  await page.click('#ap-gas-guardar'); await page.waitForTimeout(800); await alerta(page);
  await page.click('#ap-gas-btn'); await page.fill('#ap-gas-desc', 'Cable HDMI'); await page.fill('#ap-gas-monto', '15000'); await page.selectOption('#ap-gas-paga', 'Maritza Sánchez'); await page.click('#ap-gas-inv-no');
  await page.click('#ap-gas-guardar'); await page.waitForTimeout(800); await alerta(page);
  yG = await st(page, '2026');
  pass('servicios y equipos sin inventario no llaman al inventario', llamadasInv.length === 1 && yG.gastos.length === 3 && yG.gastos[1].tipo === 'servicio' && yG.gastos[1].proveedor === 'Taller Video' && !yG.gastos[1].equipoId && !yG.gastos[2].equipoId);
  const filasG = await page.$$eval('#ap-gas-list [data-gasto]', ds => ds.map(d => d.innerText.replace(/\s+/g, ' ')));
  pass('la lista muestra lo más reciente primero, con tipo, quién pagó y el equipo del inventario', filasG.length === 3 && filasG[0].includes('G-0003') && filasG[2].includes('En inventario: MIC-01') && /servicio/i.test(filasG[1]) && filasG[1].includes('Pagó Jeferson Rivas · Taller Video'), filasG.join(' | '));
  const personas = await texto(page, '#ap-bal-personas');
  pass('lo que tiene cada persona (recibido − gastado)', personas.includes('Jeferson Rivas Recibió $0 · Gastó $40.000 · Tiene -$40.000') && personas.includes('Maritza Sánchez Recibió $100.000 · Gastó $100.000 · Tiene $0'), personas);
  pass('aportes sin registro de quién los recibió', (await texto(page, '#ap-pane-gas')).includes('Además hay $50.000 de aportes sin registro'));

  await page.locator('#ap-gas-list [data-gasto]').nth(1).locator('button', { hasText: 'Anular' }).click(); await page.waitForTimeout(800);
  pass('anular pide confirmación', page.dialogos.pop().includes('¿Anular el gasto G-0002'));
  yG = await st(page, '2026');
  pass('el gasto anulado queda en el historial y deja de restar', yG.gastos[1].anulado === true && !!yG.gastos[1].anuladoFecha && (await texto(page, '#ap-bal-gastado')) === '$100.000' && (await page.locator('#ap-gas-list [data-gasto]').nth(1).innerText()).includes('ANULADO'));
  await page.locator('#ap-gas-list [data-gasto]').nth(2).locator('button', { hasText: 'Anular' }).click(); await page.waitForTimeout(800);
  pass('al anular la compra de un equipo recuerda que sigue en el inventario', (await alerta(page)).includes('MIC-01 sigue en el inventario'));

  invFalla = true;
  await page.click('#ap-gas-btn'); await page.fill('#ap-gas-desc', 'Trípode'); await page.fill('#ap-gas-monto', '60000'); await page.selectOption('#ap-gas-paga', 'Maritza Sánchez'); await page.selectOption('#ap-gas-cat', 'Accesorios');
  await page.click('#ap-gas-guardar'); await page.waitForTimeout(1200);
  pass('si el inventario falla, el gasto igual queda registrado y se avisa', (await alerta(page)).includes('falta el inventario') && (await st(page, '2026')).gastos.length === 4 && !(await st(page, '2026')).gastos[3].equipoId);

  const [dG] = await Promise.all([page.waitForEvent('download'), page.click('#ap-gas-dl')]);
  pass('los gastos se descargan como imagen', dG.suggestedFilename() === 'gastos-aportes-2026.png', dG.suggestedFilename());
  await dG.saveAs(OUT + '/aportes-gastos.png');
  await page.selectOption('#ap-gas-year', '2025'); await page.waitForTimeout(200);
  pass('años anteriores: se ven, pero no se registran gastos', (await texto(page, '#ap-gas-list')).includes('No hay gastos registrados en 2025') && !(await visible(page, '#ap-gas-btn')) && (await texto(page, '#ap-bal-aportado')) === '$120.000');
  await page.selectOption('#ap-gas-year', '2026');
  await page.screenshot({ path: OUT + '/aportes-gastos-pantalla.png', fullPage: true });
  pass('sin errores de JavaScript (gastos)', page.errs.length === 0, page.errs.join(' | '));
  await ctx.close();
  await b.close();
})().catch(e => { console.error(e); process.exit(1); });
