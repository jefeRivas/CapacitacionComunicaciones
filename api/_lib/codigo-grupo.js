// Código del grupo: lo define el administrador (Configurar → Equipo) y lo usan los miembros para reportar novedades
// del inventario y para ver o escribir las peticiones. Se guarda solo su huella (hash con sal) en
// artifacts/{appId}/privado/inventario, junto con los intentos fallidos de cada conexión.
const crypto = require('crypto');
const g = require('./google');

const RUTA_PRIV = `artifacts/${g.APP_ID}/privado/inventario`;
const MAX_FALLOS = 5, BLOQUEO_MS = 15 * 60 * 1000;

const error = (status, msg) => Object.assign(new Error(msg), { status });
const hashCodigo = (sal, codigo) => crypto.createHash('sha256').update(sal + ':' + String(codigo).trim().toLowerCase()).digest('hex');

function ipDe(req) {
  const xf = String(req.headers['x-forwarded-for'] || '').split(',')[0].trim();
  return xf || String(req.headers['x-real-ip'] || (req.socket && req.socket.remoteAddress) || 'desconocida');
}

// Verifica el código; tras 5 intentos fallidos desde la misma conexión, bloquea 15 minutos. Lanza un error si no sirve.
async function verificarCodigoGrupo(sa, at, codigo, req) {
  const ahora = Date.now();
  const priv = (await g.leerDocumento(sa.project_id, at, RUTA_PRIV)) || {};
  if (!priv.codigoHash || !priv.codigoSal) throw error(409, 'El administrador aún no ha definido el código del grupo. Avísale al líder del equipo.');
  const ipId = crypto.createHash('sha256').update(priv.codigoSal + ':' + ipDe(req)).digest('hex').slice(0, 16);
  const f = (priv.fallos || {})[ipId];
  if (f && f.n >= MAX_FALLOS && ahora - f.t < BLOQUEO_MS) throw error(429, 'Demasiados intentos con un código incorrecto. Espera 15 minutos e inténtalo de nuevo.');
  if (hashCodigo(priv.codigoSal, codigo) !== priv.codigoHash) {
    await g.modificarDocumento(sa.project_id, at, RUTA_PRIV, (p) => {
      const fallos = Object.fromEntries(Object.entries((p && p.fallos) || {}).filter(([, v]) => ahora - v.t < BLOQUEO_MS));
      const prev = fallos[ipId] && ahora - fallos[ipId].t < BLOQUEO_MS ? fallos[ipId].n : 0;
      fallos[ipId] = { n: prev + 1, t: ahora };
      return { ...(p || {}), fallos };
    });
    throw error(403, 'El código del grupo no es correcto.');
  }
}

module.exports = { verificarCodigoGrupo, hashCodigo, RUTA_PRIV, MAX_FALLOS, BLOQUEO_MS };
