// Ejecuta todas las pruebas y resume el resultado.
//   node run.js          → todas
//   node run.js unit     → solo las unitarias (servidor y cálculos)
//   node run.js e2e      → solo las de pantalla (la app real en Chromium, con Firebase simulado)
//   node run.js eventos  → solo las que contengan "eventos" en el nombre
// Termina con código 1 si alguna verificación falla.
const { spawn, spawnSync } = require('child_process');
const fs = require('fs'), path = require('path'), http = require('http');
const RAIZ = path.join(__dirname, '..');
const filtro = process.argv[2] || '';

function esperarPuerto(port, ms = 15000) {
  const fin = Date.now() + ms;
  return new Promise((ok, mal) => (function probar() {
    http.get({ host: '127.0.0.1', port, path: '/manifest.webmanifest' }, r => { r.resume(); ok(); })
      .on('error', () => Date.now() > fin ? mal(new Error('El servidor de pruebas no respondió en el puerto ' + port)) : setTimeout(probar, 200));
  })());
}

(async () => {
  const grupos = ['unit', 'e2e'].filter(g => !filtro || filtro === g || !['unit', 'e2e'].includes(filtro));
  const archivos = grupos.flatMap(g => fs.readdirSync(path.join(__dirname, g)).filter(f => f.endsWith('.test.js')).sort().map(f => path.join(g, f)))
    .filter(f => !filtro || ['unit', 'e2e'].includes(filtro) || f.includes(filtro));
  if (!archivos.length) { console.error('No hay pruebas que coincidan con "' + filtro + '"'); process.exit(1); }

  // Dos copias locales de la app: sin y con notificaciones configuradas (clave pública de prueba).
  const servidores = [];
  if (archivos.some(f => f.startsWith('e2e'))) {
    // Se prueba exactamente lo que se publica: la app compilada con Vite (dist/)
    if (!process.env.SIN_COMPILAR) {
      const vite = path.join(RAIZ, 'node_modules', 'vite', 'bin', 'vite.js');
      if (!fs.existsSync(vite)) { console.error('Falta instalar las dependencias de la app: ejecuta "npm ci" en la raíz del repositorio.'); process.exit(1); }
      const b = spawnSync(process.execPath, [vite, 'build', '--logLevel', 'error'], { cwd: RAIZ, encoding: 'utf8' });
      if (b.status !== 0) { console.error('❌ La app no compila:\n' + b.stdout + b.stderr); process.exit(1); }
      console.log('🔧 App compilada (dist/)');
    }
    const dev = path.join(__dirname, 'helpers', 'devserver.js');
    servidores.push(spawn(process.execPath, [dev, RAIZ, '8770'], { stdio: 'ignore' }));
    servidores.push(spawn(process.execPath, [dev, RAIZ, '8771'], { stdio: 'ignore', env: { ...process.env, FIREBASE_VAPID_KEY: 'BClavePublicaDePruebas' } }));
    await esperarPuerto(8770); await esperarPuerto(8771);
  }
  let totalOk = 0, totalMal = 0; const fallidas = [];
  try {
    for (const f of archivos) {
      const t0 = Date.now();
      const r = spawnSync(process.execPath, [path.join(__dirname, f)], { encoding: 'utf8', timeout: 8 * 60 * 1000, maxBuffer: 64 * 1024 * 1024 });
      const salida = (r.stdout || '') + (r.stderr || '');
      const ok = (salida.match(/^PASS /gm) || []).length, mal = (salida.match(/^FAIL/gm) || []).length;
      const bien = r.status === 0 && mal === 0 && ok > 0;
      totalOk += ok; totalMal += mal;
      console.log(`${bien ? '✅' : '❌'} ${f.padEnd(42)} ${String(ok).padStart(3)} correctas${mal ? `, ${mal} con falla` : ''}  (${((Date.now() - t0) / 1000).toFixed(0)} s)`);
      if (!bien) {
        fallidas.push(f);
        console.log(salida.split('\n').filter(l => /^FAIL|Error|error/.test(l)).slice(0, 15).map(l => '     ' + l.slice(0, 300)).join('\n') || ('     (salida) ' + salida.slice(-1500)));
      }
    }
  } finally { servidores.forEach(s => s.kill()); }
  console.log(`\nTotal: ${totalOk} verificaciones correctas, ${totalMal} con falla, ${fallidas.length} archivo(s) con problemas.`);
  process.exit(fallidas.length ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
