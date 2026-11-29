// Servidor local que imita a Vercel: archivos estáticos + funciones /api + cabeceras de vercel.json + .vercelignore
//   node devserver.js <carpeta-del-sitio> <puerto>
const http = require('http'), fs = require('fs'), path = require('path');
const root = path.resolve(process.argv[2]), port = +process.argv[3];
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.svg': 'image/svg+xml' };

// Cabeceras definidas en vercel.json (patrones simples: "/(.*)" o rutas exactas)
let reglas = [];
try {
  reglas = (JSON.parse(fs.readFileSync(path.join(root, 'vercel.json'), 'utf8')).headers || []).map(h => ({
    re: new RegExp('^' + h.source.split('(.*)').map(t => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('.*') + '$'), headers: h.headers
  }));
} catch (e) { /* sin vercel.json */ }
const aplicarCabeceras = (pathname, res) => reglas.forEach(r => { if (r.re.test(pathname)) r.headers.forEach(h => res.setHeader(h.key, h.value)); });

// Lo que .vercelignore excluye no se publica
const ignorados = (() => {
  try { return fs.readFileSync(path.join(root, '.vercelignore'), 'utf8').split('\n').map(l => l.trim()).filter(l => l && !l.startsWith('#')); }
  catch (e) { return []; }
})();
const ignorado = (rel) => rel.startsWith('.git') || rel.startsWith('node_modules') || ignorados.some(p =>
  p.endsWith('/') ? rel.startsWith(p) : p.startsWith('*.') ? rel.endsWith(p.slice(1)) : rel === p);

http.createServer((req, res) => {
  const u = new URL(req.url, 'http://x');
  aplicarCabeceras(u.pathname, res);
  if (u.pathname.startsWith('/api/')) {
    const f = path.join(root, u.pathname + '.js');
    if (!fs.existsSync(f)) { res.statusCode = 404; return res.end('{}'); }
    let body = ''; req.on('data', c => body += c); req.on('end', async () => {
      try { req.body = body ? JSON.parse(body) : undefined; } catch (e) { req.body = body; }
      res.json = (o) => { res.setHeader('Content-Type', 'application/json'); res.end(JSON.stringify(o)); };
      await require(f)(req, res);
    });
    return;
  }
  let p = path.join(root, decodeURIComponent(u.pathname)); if (u.pathname === '/') p = path.join(root, 'index.html');
  const rel = path.relative(root, p).split(path.sep).join('/');
  if (rel.startsWith('..') || ignorado(rel) || !fs.existsSync(p) || fs.statSync(p).isDirectory()) { res.statusCode = 404; return res.end('404'); }
  res.setHeader('Content-Type', types[path.extname(p)] || 'application/octet-stream'); fs.createReadStream(p).pipe(res);
}).listen(port, '127.0.0.1');
