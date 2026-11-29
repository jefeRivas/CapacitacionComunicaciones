// Servidor local que imita a Vercel: sitio compilado (dist/) + funciones /api + cabeceras de vercel.json
//   node devserver.js <carpeta-del-repositorio> <puerto>
// Antes de usarlo hay que compilar la app (npm run build en la raíz); tests/run.js lo hace solo.
const http = require('http'), fs = require('fs'), path = require('path');
const repo = path.resolve(process.argv[2]), port = +process.argv[3];
const root = path.join(repo, 'dist');
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.woff': 'font/woff', '.ttf': 'font/ttf' };

// Cabeceras definidas en vercel.json (patrones simples: "/(.*)" o rutas exactas)
let reglas = [];
try {
  reglas = (JSON.parse(fs.readFileSync(path.join(repo, 'vercel.json'), 'utf8')).headers || []).map(h => ({
    re: new RegExp('^' + h.source.split('(.*)').map(t => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('.*') + '$'), headers: h.headers
  }));
} catch (e) { /* sin vercel.json */ }
const aplicarCabeceras = (pathname, res) => reglas.forEach(r => { if (r.re.test(pathname)) r.headers.forEach(h => res.setHeader(h.key, h.value)); });

const ignorado = () => false;   // solo se publica lo que está en dist/

http.createServer((req, res) => {
  const u = new URL(req.url, 'http://x');
  aplicarCabeceras(u.pathname, res);
  if (u.pathname.startsWith('/api/')) {
    const f = path.join(repo, u.pathname + '.js');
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
