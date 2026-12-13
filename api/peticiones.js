// POST /api/peticiones — Saludos, peticiones y anuncios del culto, compartidos en vivo por todo el equipo.
//
// Todas las acciones piden el código del grupo (el mismo del inventario), con bloqueo tras varios intentos fallidos:
//   · ver      { codigo }                                  → { datos }
//   · agregar  { codigo, seccion, textos: [..] }           → agrega uno o varios renglones
//   · editar   { codigo, seccion, id, texto }
//   · quitar   { codigo, seccion, id }
//   · limpiar  { codigo }                                  → empieza una lista nueva
//
// Las peticiones pueden tener información delicada (salud, familia, viajes): se guardan en
// artifacts/{appId}/privado/peticiones, que la app no puede leer directamente. Para que todos vean los cambios
// al instante, en artifacts/{appId}/public/data/config/peticiones solo queda un número de versión (sin contenido):
// la app lo escucha en vivo y, cuando cambia, vuelve a pedir la lista con el código.
const crypto = require('crypto');
const g = require('./_lib/google');
const { verificarCodigoGrupo } = require('./_lib/codigo-grupo');

const RUTA_DATOS = `artifacts/${g.APP_ID}/privado/peticiones`;
const RUTA_VERSION = `artifacts/${g.APP_ID}/public/data/config/peticiones`;
const SECCIONES = ['saludos', 'peticiones', 'anuncios'];
const MAX_POR_SECCION = 80, MAX_TEXTO = 300, MAX_POR_VEZ = 40;

const error = (status, msg) => Object.assign(new Error(msg), { status });
const texto = (s, max) => String(s == null ? '' : s).replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);
const nuevoId = () => 'x' + Date.now().toString(36) + crypto.randomBytes(3).toString('hex');

function normalizar(d) {
  const out = { version: Number(d && d.version) || 0, actualizado: Number(d && d.actualizado) || 0 };
  SECCIONES.forEach(k => { out[k] = Array.isArray(d && d[k]) ? d[k].filter(x => x && x.id && x.texto) : []; });
  return out;
}
const publico = (d) => ({ version: d.version, actualizado: d.actualizado, ...Object.fromEntries(SECCIONES.map(k => [k, d[k].map(x => ({ id: x.id, texto: x.texto }))])) });
const seccionDe = (body) => { const s = String(body.seccion || ''); if (!SECCIONES.includes(s)) throw error(400, 'Sección no válida.'); return s; };

async function aplicar(sa, at, cambio) {
  const ahora = Date.now();
  let final;
  await g.modificarDocumento(sa.project_id, at, RUTA_DATOS, (d) => {
    const datos = normalizar(d);
    cambio(datos);
    final = { ...datos, version: datos.version + 1, actualizado: ahora };
    return final;
  });
  // Aviso público (sin contenido) para que los demás vean el cambio al instante
  await g.modificarDocumento(sa.project_id, at, RUTA_VERSION, () => ({ version: final.version, actualizado: ahora }));
  return { ok: true, datos: publico(final) };
}

async function accion(nombre, sa, at, body) {
  switch (nombre) {
    case 'ver':
      return { ok: true, datos: publico(normalizar(await g.leerDocumento(sa.project_id, at, RUTA_DATOS))) };
    case 'agregar': {
      const seccion = seccionDe(body);
      const nuevos = (Array.isArray(body.textos) ? body.textos : [body.texto]).map(t => texto(t, MAX_TEXTO)).filter(t => t.length >= 2).slice(0, MAX_POR_VEZ);
      if (!nuevos.length) throw error(400, 'Escribe el texto (mínimo 2 caracteres).');
      return aplicar(sa, at, (d) => {
        if (d[seccion].length + nuevos.length > MAX_POR_SECCION) throw error(400, `Esta lista ya está muy larga (máximo ${MAX_POR_SECCION}). Empieza una nueva o quita algunos.`);
        d[seccion] = [...d[seccion], ...nuevos.map(t => ({ id: nuevoId(), texto: t }))];
      });
    }
    case 'editar': {
      const seccion = seccionDe(body), id = texto(body.id, 40), nuevo = texto(body.texto, MAX_TEXTO);
      if (nuevo.length < 2) throw error(400, 'Escribe el texto (mínimo 2 caracteres).');
      return aplicar(sa, at, (d) => {
        if (!d[seccion].some(x => x.id === id)) throw error(404, 'Ese renglón ya no existe (alguien más lo quitó).');
        d[seccion] = d[seccion].map(x => x.id === id ? { ...x, texto: nuevo } : x);
      });
    }
    case 'quitar': {
      const seccion = seccionDe(body), id = texto(body.id, 40);
      return aplicar(sa, at, (d) => { d[seccion] = d[seccion].filter(x => x.id !== id); });
    }
    case 'limpiar':
      return aplicar(sa, at, (d) => { SECCIONES.forEach(k => { d[k] = []; }); });
    default:
      throw error(400, 'Acción no válida.');
  }
}

async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') { res.statusCode = 405; return res.json({ error: 'Método no permitido' }); }
  try {
    let body = req.body;
    if (typeof body === 'string') { try { body = JSON.parse(body); } catch (e) { body = {}; } }
    body = body || {};
    const nombre = String(body.accion || '');
    if (!['ver', 'agregar', 'editar', 'quitar', 'limpiar'].includes(nombre)) throw error(400, 'Acción no válida.');
    const sa = g.leerCuentaServicio();
    const at = await g.tokenDeAcceso(sa);
    await verificarCodigoGrupo(sa, at, texto(body.codigo, 40), req);
    const r = await accion(nombre, sa, at, body);
    res.statusCode = 200;
    return res.json(r);
  } catch (e) {
    if (!e.status || e.status >= 500) console.error(e);
    res.statusCode = e.status || 500;
    return res.json({ error: e.message || 'Error interno' });
  }
}

module.exports = handler;
