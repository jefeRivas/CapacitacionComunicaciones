const path = require('path');
const H = path.join(__dirname, '..', 'helpers'), NM = path.join(__dirname, '..', 'node_modules'), OUT = path.join(__dirname, '..', 'salida');
require('fs').mkdirSync(OUT, { recursive: true });
const { chromium } = require('playwright'); const fs = require('fs');
const sdk = NM + '/firebase/';
const pass = (n, ok, x = '') => { console.log((ok ? 'PASS ' : 'FAIL ') + n + (x ? ' -> ' + x : '')); if (!ok) process.exitCode = 1; };
(async () => {
  const b = await chromium.launch({ channel: 'chromium' });
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 } });
  await require(H + '/cdn.js')(ctx);
  await ctx.route('https://www.gstatic.com/firebasejs/11.6.1/*', r => { const n = new URL(r.request().url()).pathname.split('/').pop();
    if (n === 'firebase-firestore.js') return r.fulfill({ contentType: 'text/javascript', body: fs.readFileSync(H + '/fs-mock-inv.js') });
    if (n === 'firebase-auth.js') return r.fulfill({ contentType: 'text/javascript', body: fs.readFileSync(H + '/auth-mock-anon.js') });
    r.fulfill({ contentType: 'text/javascript', body: fs.readFileSync(sdk + n.replace('real-', '')) }); });
  await ctx.route(/\/api\//, r => r.fulfill({ contentType: 'application/json', body: '{"ok":true}' }));
  const page = await ctx.newPage(); const errs = []; page.on('pageerror', e => errs.push(e.message));
  await page.goto('http://localhost:8770/', { waitUntil: 'load' }); await page.waitForTimeout(1500);
  const ir = async (t) => { await page.evaluate((t) => { document.querySelectorAll('.open').forEach(e => e.classList.remove('open')); document.body.classList.remove('overflow-hidden'); window.openTab(t); }, t); await page.waitForTimeout(300); };
  const texto = async (sel) => (await page.textContent(sel)).replace(/\s+/g, ' ');

  await ir('camaras'); const cam = await texto('#camaras');
  pass('Cámaras: aviso destacado de la nueva indicación', cam.includes('Cámara 2: tomas del público solo generales') && cam.includes('Alabanza y predicador: tomas libres'));
  pass('Cámaras: tarjeta de la Cámara 2 actualizada', cam.includes('Cámara 2 (Esquinas)') && cam.includes('2 esquinas del frente') && cam.includes('mirando hacia donde están sentados los hermanos') && !cam.includes('al menos 4 personas') && !cam.includes('(Móvil)'));
  pass('Cámaras: "Buenas tomas" y tabla "Durante la transmisión" actualizadas', cam.includes('Solo tomas generales con la Cámara 2') && cam.includes('toma general del público desde una esquina') && cam.includes('Toma general del público que aplaude'));
  await page.screenshot({ path: OUT + '/camara2-modulo.png' });
  await ir('transmision'); pass('Transmisión: ritmo de tomas actualizado', (await texto('#transmision')).includes('solo generales (Cámara 2 desde una de las esquinas del frente, hacia los hermanos)'));
  await ir('esquema'); pass('Esquema: dinámica del culto actualizada', (await texto('#esquema')).includes('tomas generales del público'));

  await ir('checklist');
  const items = await page.$$eval('input[data-check]', is => Object.fromEntries(is.map(i => [i.dataset.check, i.nextElementSibling.textContent])));
  pass('Checklist Cámaras: puntos nuevos', items['c-u3b'] && items['c-u3b'].startsWith('Público: solo tomas generales') && items['c-u2b'] && items['c-u4b'] && !items['c-u3'] && !items['c-u4'] && !items['c-u2'], items['c-u3b']);
  pass('Checklist Transmisión: punto nuevo', items['x-u2b'] === 'Tomas del público: solo generales y de máximo 5 segundos' && !items['x-u2']);
  pass('ningún texto de la app conserva la regla anterior', !(await page.evaluate(() => document.body.innerText)).match(/4 personas|tomas dinámicas|se mueve por el templo|esquinas de atrás/i));

  // Evaluación: responder todo y revisar las 2 preguntas nuevas
  await ir('evaluacion'); await page.evaluate(() => window.startQuiz());
  const vistas = {};
  for (let i = 0; i < 40; i++) {
    const q = await page.textContent('#question-text');
    const opts = await page.$$eval('.option-btn', bs => bs.map(x => x.innerText));
    let idx = 0;
    if (q.startsWith('¿Cómo deben ser las tomas del público')) idx = opts.findIndex(o => o.startsWith('Solo generales'));
    if (q.startsWith('¿A quiénes puede hacerles tomas libres')) idx = opts.findIndex(o => o.startsWith('Al grupo de alabanza'));
    await page.click(`.option-btn >> nth=${idx}`);
    if (idx) vistas[q] = (await page.textContent('#quiz-explanation')).replace(/\s+/g, ' ');
    if (q.startsWith('¿Cómo deben ser')) await page.screenshot({ path: OUT + '/camara2-pregunta.png' });
    await page.click('#next-btn'); if (await page.isVisible('#quiz-results')) break;
  }
  const ks = Object.keys(vistas);
  pass('Evaluación: las 2 preguntas nuevas aparecen y se califican bien', ks.length === 2 && Object.values(vistas).every(v => v.includes('¡Correcto!')), ks.join(' | '));
  pass('Evaluación: sigue teniendo 19 preguntas', (await page.textContent('#score-text')).includes('/ 19'));
  pass('sin errores de JavaScript', errs.length === 0, errs.join(' | '));
  await b.close();
})().catch(e => { console.error('FAIL', e); process.exit(1); });
