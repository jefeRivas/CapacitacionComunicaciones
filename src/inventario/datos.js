// Catálogos y formatos del inventario.
export const INV_CATEGORIAS = [
    { n: 'Cámaras', p: 'CAM', i: 'fa-video' }, { n: 'Audio / Micrófonos', p: 'MIC', i: 'fa-microphone' },
    { n: 'Cómputo', p: 'PC', i: 'fa-desktop' }, { n: 'Energía / Plantas', p: 'ENE', i: 'fa-plug' },
    { n: 'Cables', p: 'CAB', i: 'fa-ethernet' }, { n: 'Iluminación', p: 'LUZ', i: 'fa-lightbulb' },
    { n: 'Accesorios', p: 'ACC', i: 'fa-toolbox' }, { n: 'Otros', p: 'OTR', i: 'fa-box' }
];
export const INV_ESTADOS = {
    bueno: { l: 'Bueno', i: 'fa-circle-check', badge: 'bg-emerald-100 text-emerald-700', chip: 'bg-emerald-50 text-emerald-800', borde: 'border-emerald-200' },
    novedad: { l: 'Con novedad', i: 'fa-triangle-exclamation', badge: 'bg-amber-100 text-amber-700', chip: 'bg-amber-50 text-amber-800', borde: 'border-amber-300' },
    malo: { l: 'Malo', i: 'fa-circle-xmark', badge: 'bg-red-100 text-red-700', chip: 'bg-red-50 text-red-800', borde: 'border-red-300' }
};
export const estadoDe = (e) => INV_ESTADOS[e.estado] || INV_ESTADOS.bueno;
export const catDe = (n) => INV_CATEGORIAS.find(c => c.n === n) || INV_CATEGORIAS[INV_CATEGORIAS.length - 1];
export const fechaCorta = (iso) => { if (!iso) return ''; const [y, m, d] = iso.split('-'); return `${d}/${m}/${y}`; };
export const fechaHora = (ms) => new Intl.DateTimeFormat('es-CO', { timeZone: 'America/Bogota', day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' }).format(new Date(ms)).replace(/\s+/g, ' ');
export const hoyCO = () => new Date().toLocaleDateString('en-CA', { timeZone: 'America/Bogota' });
export const normalizarInventario = (d) => ({ equipos: Array.isArray(d && d.equipos) ? d.equipos : [], reportes: Array.isArray(d && d.reportes) ? d.reportes : [] });

// Columnas del informe (Excel y PDF)
export const COLUMNAS_INV = [['Código', e => e.codigo || ''], ['Nombre', e => e.nombre], ['Categoría', e => e.categoria || 'Otros'], ['Marca', e => e.marca || ''],
    ['Referencia', e => e.referencia || ''], ['N.º de serie', e => e.serie || ''], ['Ubicación', e => e.ubicacion || ''], ['Cantidad', e => e.cantidad || 1],
    ['Fecha de ingreso', e => fechaCorta(e.fechaIngreso)], ['Estado', e => estadoDe(e).l], ['En uso', e => e.enUso ? 'Sí' : 'No'], ['Observaciones', e => e.observaciones || '']];
