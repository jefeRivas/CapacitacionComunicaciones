// Sirve localmente los CDNs que este entorno bloquea (mismas versiones que usa la app)
const fs = require('fs'); const nm = require('path').join(__dirname, '..', 'node_modules') + '/';
module.exports = async (ctx) => {
  if (global.__CORRER_FECHA) await ctx.addInitScript((ms) => { const R = Date; window.Date = class extends R { constructor(...a) { if (a.length) super(...a); else super(R.now() + ms); } static now() { return R.now() + ms; } }; }, global.__CORRER_FECHA);   // ver fecha.js
  await ctx.route('https://cdn.jsdelivr.net/npm/@tailwindcss/browser@4.3.5', r => r.fulfill({ contentType: 'text/javascript', body: fs.readFileSync(nm + '@tailwindcss/browser/dist/index.global.js') }));
  await ctx.route('https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.4.0/**', r => { const p = new URL(r.request().url()).pathname.split('/6.4.0/')[1];
    const f = nm + '@fortawesome/fontawesome-free/' + p; fs.existsSync(f) ? r.fulfill({ body: fs.readFileSync(f), contentType: p.endsWith('.css') ? 'text/css' : 'font/woff2' }) : r.abort(); });
  await ctx.route(/fonts\.(googleapis|gstatic)\.com|youtube|ytimg/, r => r.abort());
};
