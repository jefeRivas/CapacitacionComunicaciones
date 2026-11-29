const path = require('path');
const H = path.join(__dirname, '..', 'helpers'), NM = path.join(__dirname, '..', 'node_modules'), OUT = path.join(__dirname, '..', 'salida');
require('fs').mkdirSync(OUT, { recursive: true });
const { chromium } = require('playwright'); const fs = require('fs');
const sdk = NM + '/firebase/';
const pass = (n, ok, x = '') => { console.log((ok ? 'PASS ' : 'FAIL ') + n + (x ? ' -> ' + x : '')); if (!ok) process.exitCode = 1; };
const PREG = 'Apenas inicia la transmisión y al comenzar el culto, ¿qué es lo primero que debe revisar el de transmisión?';
(async () => {
  const b = await chromium.launch({ channel: 'chromium' });
  for (const modo of ['correcta', 'incorrecta']) {
    console.log('--- respondiendo la pregunta nueva de forma ' + modo);
    const ctx = await b.newContext({ viewport: { width: 390, height: 844 } });
    await require(H + '/cdn.js')(ctx);
    await ctx.route('https://www.gstatic.com/firebasejs/11.6.1/*', r => { const n = new URL(r.request().url()).pathname.split('/').pop();
      if (n === 'firebase-firestore.js') return r.fulfill({ contentType: 'text/javascript', body: fs.readFileSync(H + '/fs-mock.js') });
      if (n === 'firebase-auth.js') return r.fulfill({ contentType: 'text/javascript', body: fs.readFileSync(H + '/auth-mock.js') });
      r.fulfill({ contentType: 'text/javascript', body: fs.readFileSync(sdk + n.replace('real-', '')) }); });
    await ctx.route('**/api/**', r => r.fulfill({ contentType: 'application/json', body: '{"ok":true}' }));
    const page = await ctx.newPage(); const errs = []; page.on('pageerror', e => errs.push(e.message));
    await page.goto('http://localhost:8770/', { waitUntil: 'load' }); await page.waitForTimeout(1500);
    await page.evaluate(() => { document.querySelectorAll('.open').forEach(e => e.classList.remove('open')); document.body.classList.remove('overflow-hidden'); window.openTab('evaluacion'); });
    await page.waitForTimeout(300);
    pass('la introducción dice 19 preguntas', (await page.textContent('#quiz-count')) === '19');
    await page.evaluate(() => window.startQuiz());
    let vista = null, total = 0;
    for (let i = 0; i < 40; i++) {
      const prog = await page.textContent('#quiz-progress'); total = +prog.split(' de ')[1];
      const q = await page.textContent('#question-text');
      const opts = await page.$$eval('.option-btn', bs => bs.map(x => x.innerText));
      if (q === PREG) {
        vista = { prog, opts, badge: await page.textContent('#quiz-topic-badge') };
        const idx = modo === 'correcta' ? opts.findIndex(o => o.startsWith('Que el sonido se esté escuchando')) : 0;
        await page.click(`.option-btn >> nth=${idx}`);
        vista.exp = (await page.textContent('#quiz-explanation')).replace(/\s+/g, ' ').trim();
        vista.verde = await page.$$eval('.option-btn', bs => bs.filter(x => /emerald|green/.test(x.className)).map(x => x.innerText));
        if (modo === 'correcta') await page.screenshot({ path: OUT + '/quiz-pregunta.png' });
      } else {
        await page.click('.option-btn >> nth=0');
      }
      await page.click('#next-btn');
      if (await page.isVisible('#quiz-results')) break;
    }
    pass('el cuestionario tiene 19 preguntas (antes 18)', total === 19, total);
    pass('aparece la pregunta nueva, del módulo Transmisión', !!vista && vista.badge === 'Transmisión', vista && vista.prog);
    pass('tiene 4 opciones', vista && vista.opts.length === 4, vista && vista.opts.join(' | '));
    if (modo === 'correcta') pass('al acertar lo indica y explica por qué', vista.exp.includes('Correcto') || vista.exp.includes('¡'), vista.exp.slice(0, 160));
    else pass('al fallar muestra la respuesta correcta y la explicación', vista.verde.length === 1 && vista.verde[0].startsWith('Que el sonido se esté escuchando bien') && vista.exp.includes('quienes nos ven en línea'), 'en verde: ' + vista.verde.join());
    const score = await page.textContent('#score-text');
    pass('muestra el puntaje sobre 19', / \/ 19 /.test(score), score);
    const rec = await page.$$eval('#quiz-results li', ls => ls.map(l => l.innerText));
    pass('las recomendaciones incluyen repasar Transmisión cuando se falla', modo === 'correcta' || rec.some(r => r.includes('Transmisión')), rec.join(' | '));
    pass('sin errores de JavaScript', errs.length === 0, errs.join(' | '));
    await ctx.close();
  }
  await b.close();
})().catch(e => { console.error('FAIL', e); process.exit(1); });
