const path = require('path');
const H = path.join(__dirname, '..', 'helpers'), NM = path.join(__dirname, '..', 'node_modules'), OUT = path.join(__dirname, '..', 'salida');
require('fs').mkdirSync(OUT, { recursive: true });
// Vista de tarjetas / lista del inventario
const { chromium } = require('playwright'); const fs = require('fs');
const sdk = NM + '/firebase/';
const pass = (n, ok, x = '') => { console.log((ok ? 'PASS ' : 'FAIL ') + n + (x ? ' -> ' + x : '')); if (!ok) process.exitCode = 1; };
const INV = 'artifacts/comunicaciones-app/public/data/config/inventario';
const DATOS = {
  equipos: [
    { id: 'q1', codigo: 'CAM-01', nombre: 'Cámara Sony', categoria: 'Cámaras', marca: 'Sony', referencia: 'HXR-NX100', ubicacion: 'Cabina', cantidad: 1, fechaIngreso: '2024-03-15', estado: 'novedad', enUso: true, observaciones: 'Con estuche' },
    { id: 'q2', codigo: 'MIC-01', nombre: 'Micrófono inalámbrico Shure', categoria: 'Audio / Micrófonos', marca: 'Shure', referencia: 'SLX24', ubicacion: 'Altar', cantidad: 4, fechaIngreso: '', estado: 'malo', enUso: false, observaciones: '' },
    { id: 'q3', codigo: '', nombre: 'Planta de sonido', categoria: 'Energía / Plantas', marca: '', referencia: '', ubicacion: '', cantidad: 1, fechaIngreso: '', estado: 'bueno', enUso: true, observaciones: '' }
  ],
  reportes: [{ id: 'r1', equipoId: 'q1', autor: 'Ana', texto: 'Cargador no sirve', fecha: Date.now() - 3600e3, estado: 'abierto' }]
};
(async () => {
  const b = await chromium.launch({ channel: 'chromium' });
  for (const [vista, vp] of [['movil', { width: 390, height: 844 }], ['escritorio', { width: 1280, height: 900 }]]) {
    for (const quien of ['admin', 'miembro']) {
      console.log(`===== ${vista} / ${quien}`);
      const ctx = await b.newContext({ viewport: vp });
      await require(H + '/cdn.js')(ctx);
      await ctx.route('https://www.gstatic.com/firebasejs/11.6.1/*', r => { const n = new URL(r.request().url()).pathname.split('/').pop();
        if (n === 'firebase-firestore.js') return r.fulfill({ contentType: 'text/javascript', body: fs.readFileSync(H + '/fs-mock-inv.js') });
        if (n === 'firebase-auth.js') return r.fulfill({ contentType: 'text/javascript', body: fs.readFileSync(H + '/' + (quien === 'admin' ? 'auth-mock.js' : 'auth-mock-anon.js')) });
        r.fulfill({ contentType: 'text/javascript', body: fs.readFileSync(sdk + n.replace('real-', '')) }); });
      const llamadas = [];
      await ctx.route(/\/api\//, r => { if (r.request().url().includes('inventario')) llamadas.push(JSON.parse(r.request().postData())); r.fulfill({ contentType: 'application/json', body: '{"ok":true}' }); });
      const page = await ctx.newPage(); const errs = []; page.on('pageerror', e => errs.push(e.message)); page.on('dialog', d => d.accept());
      await page.goto('http://localhost:8771/?inventario=1', { waitUntil: 'load' }); await page.waitForTimeout(1200);
      await page.evaluate(([p, d]) => window.__emit(p, d), [INV, DATOS]); await page.waitForTimeout(200);

      pass('por defecto se ve en tarjetas', (await page.$$('#inv-lista article')).length === 3 && (await page.getAttribute('[data-vista="tarjetas"]', 'aria-pressed')) === 'true');
      pass('muestra el conteo', (await page.textContent('#inv-conteo')) === '3 equipos');
      await page.click('[data-vista="lista"]'); await page.waitForTimeout(200);
      const filas = await page.$$eval('#inv-lista [data-fila]', bs => bs.map(x => x.innerText.replace(/\s+/g, ' ').trim()));
      pass('al elegir "Lista" se ve una fila por equipo (sin tarjetas)', filas.length === 3 && (await page.$$('#inv-lista article')).length === 0, filas.join(' || '));
      pass('las filas van en el mismo orden (malo, con novedad, bueno)', filas[0].includes('Shure') && filas[1].includes('Cámara Sony') && filas[2].includes('Planta'));
      pass('la fila indica las novedades abiertas', filas[1].includes('1 novedad'));
      if (vista === 'escritorio') {
        pass('en computador la lista tiene columnas (marca, ubicación, cantidad, estado, uso)', ['CAM-01', 'Sony · HXR-NX100', 'Cabina', 'Con novedad', 'En uso'].every(x => filas[1].includes(x)) && await page.isVisible('.inv-lista-enc'), filas[1]);
      } else {
        pass('en celular la fila es compacta (sin columnas extra)', !(await page.isVisible('.inv-lista-enc')) && !filas[1].includes('Cabina'), filas[1]);
      }
      await page.screenshot({ path: `${OUT}/inv-lista-${vista}-${quien}.png` });
      // Desplegar
      await page.click('[data-fila="q1"]'); await page.waitForTimeout(200);
      const det = (await page.textContent('#inv-lista')).replace(/\s+/g, ' ');
      pass('al tocar una fila se despliega el detalle completo', (await page.$$('#inv-lista article')).length === 1 && det.includes('Cargador no sirve') && det.includes('Con estuche') && (await page.getAttribute('[data-fila="q1"]', 'aria-expanded')) === 'true');
      await page.screenshot({ path: `${OUT}/inv-lista-abierta-${vista}-${quien}.png` });
      if (quien === 'admin') {
        pass('desde la fila desplegada el administrador puede editar y resolver', await page.isVisible('#inv-lista article [data-acc="editar"]') && await page.isVisible('#inv-lista article [data-acc="resolver"]'));
        await page.click('#inv-lista article [data-acc="uso"]'); await page.waitForTimeout(300);
        pass('las acciones funcionan igual en la lista', llamadas.some(l => l.accion === 'guardarEquipo' && l.equipo.id === 'q1' && l.equipo.enUso === false));
      } else {
        pass('el miembro solo ve "Reportar novedad"', await page.isVisible('#inv-lista article [data-acc="reportar"]') && !(await page.$('#inv-lista article [data-acc="editar"]')));
        await page.click('#inv-lista article [data-acc="reportar"]'); await page.waitForTimeout(200);
        pass('reportar desde la lista abre el formulario', await page.isVisible('#inv-reporte-modal'));
        await page.evaluate(() => window.cerrarModalInv('inv-reporte-modal'));
      }
      // Sigue desplegada cuando llegan datos nuevos en vivo
      await page.evaluate(([p, d]) => window.__emit(p, d), [INV, { ...DATOS, equipos: DATOS.equipos.map(e => e.id === 'q1' ? { ...e, observaciones: 'Con estuche y trípode' } : e) }]); await page.waitForTimeout(200);
      pass('si cambian los datos en vivo, la fila sigue desplegada y actualizada', (await page.textContent('#inv-lista')).includes('trípode'));
      await page.click('[data-fila="q1"]'); await page.waitForTimeout(200);
      pass('al tocarla otra vez se pliega', (await page.$$('#inv-lista article')).length === 0);
      // Filtros también en lista
      await page.fill('#inv-buscar', 'shure'); await page.waitForTimeout(200);
      pass('la búsqueda y los filtros funcionan en la lista', (await page.$$('#inv-lista [data-fila]')).length === 1 && (await page.textContent('#inv-conteo')) === '1 de 3 equipos');
      await page.fill('#inv-buscar', 'zzz'); await page.waitForTimeout(200);
      pass('sin resultados: mensaje y sin recuadro vacío', await page.isVisible('#inv-vacio') && !(await page.isVisible('#inv-lista')));
      await page.fill('#inv-buscar', ''); await page.waitForTimeout(100);
      // Se recuerda la elección
      await page.reload({ waitUntil: 'load' }); await page.waitForTimeout(1200);
      await page.evaluate(([p, d]) => window.__emit(p, d), [INV, DATOS]); await page.waitForTimeout(200);
      pass('la app recuerda la vista elegida al volver', (await page.getAttribute('[data-vista="lista"]', 'aria-pressed')) === 'true' && (await page.$$('#inv-lista [data-fila]')).length === 3);
      await page.click('[data-vista="tarjetas"]'); await page.waitForTimeout(200);
      pass('se puede volver a "Tarjetas"', (await page.$$('#inv-lista article')).length === 3 && (await page.$$('#inv-lista [data-fila]')).length === 0);
      pass('sin errores de JavaScript', errs.length === 0, errs.join(' | '));
      await ctx.close();
    }
  }
  await b.close();
})().catch(e => { console.error('FAIL', e); process.exit(1); });
