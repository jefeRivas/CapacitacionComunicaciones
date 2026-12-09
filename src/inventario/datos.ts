// Catálogos y formatos del inventario.
import type { EquipoInv, EstadoEquipo, Inventario } from '../tipos.ts';

export interface CategoriaInv { n: string; p: string; i: string }
export interface EstiloEstado { l: string; i: string; badge: string; chip: string; borde: string }
export const INV_CATEGORIAS: CategoriaInv[] = [
    { n: 'Cámaras', p: 'CAM', i: 'fa-video' }, { n: 'Audio / Micrófonos', p: 'MIC', i: 'fa-microphone' },
    { n: 'Cómputo', p: 'PC', i: 'fa-desktop' }, { n: 'Energía / Plantas', p: 'ENE', i: 'fa-plug' },
    { n: 'Cables', p: 'CAB', i: 'fa-ethernet' }, { n: 'Iluminación', p: 'LUZ', i: 'fa-lightbulb' },
    { n: 'Accesorios', p: 'ACC', i: 'fa-toolbox' }, { n: 'Otros', p: 'OTR', i: 'fa-box' }
];
export const INV_ESTADOS: Record<EstadoEquipo, EstiloEstado> = {
    bueno: { l: 'Bueno', i: 'fa-circle-check', badge: 'bg-emerald-100 text-emerald-700', chip: 'bg-emerald-50 text-emerald-800', borde: 'border-emerald-200' },
    novedad: { l: 'Con novedad', i: 'fa-triangle-exclamation', badge: 'bg-amber-100 text-amber-700', chip: 'bg-amber-50 text-amber-800', borde: 'border-amber-300' },
    malo: { l: 'Malo', i: 'fa-circle-xmark', badge: 'bg-red-100 text-red-700', chip: 'bg-red-50 text-red-800', borde: 'border-red-300' }
};
export const estadoDe = (e: Pick<EquipoInv, 'estado'>): EstiloEstado => (e.estado && INV_ESTADOS[e.estado]) || INV_ESTADOS.bueno;
export const catDe = (n: string | undefined): CategoriaInv => INV_CATEGORIAS.find(c => c.n === n) || INV_CATEGORIAS[INV_CATEGORIAS.length - 1];
// Siguiente código libre de una categoría (CAM-01, CAM-02…), según los equipos que ya existen
export function siguienteCodigo(equipos: Pick<EquipoInv, 'codigo'>[], categoria: string | undefined): string {
    const pre = catDe(categoria).p;
    const nums = equipos.map(e => String(e.codigo || '').toUpperCase().match(new RegExp('^' + pre + '-(\\d+)$'))).filter((m): m is RegExpMatchArray => !!m).map(m => +m[1]);
    return `${pre}-${String((nums.length ? Math.max(...nums) : 0) + 1).padStart(2, '0')}`;
}
export const fechaCorta = (iso: string | undefined): string => { if (!iso) return ''; const [y, m, d] = iso.split('-'); return `${d}/${m}/${y}`; };
export const fechaHora = (ms: number | undefined): string => new Intl.DateTimeFormat('es-CO', { timeZone: 'America/Bogota', day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' }).format(new Date(ms as number)).replace(/\s+/g, ' ');
export const hoyCO = () => new Date().toLocaleDateString('en-CA', { timeZone: 'America/Bogota' });
export const normalizarInventario = (d: Partial<Inventario> | null | undefined): Inventario => ({ equipos: Array.isArray(d?.equipos) ? d.equipos : [], reportes: Array.isArray(d?.reportes) ? d.reportes : [] });

// Columnas del informe (Excel y PDF)
type Columna = [string, (e: EquipoInv) => string | number];
export const COLUMNAS_INV: Columna[] = [['Código', e =>
 e.codigo || ''], ['Nombre', e => e.nombre], ['Categoría', e => e.categoria || 'Otros'], ['Marca', e => e.marca || ''],
    ['Referencia', e => e.referencia || ''], ['N.º de serie', e => e.serie || ''], ['Ubicación', e => e.ubicacion || ''], ['Cantidad', e => e.cantidad || 1],
    ['Fecha de ingreso', e => fechaCorta(e.fechaIngreso)], ['Estado', e => estadoDe(e).l], ['En uso', e => e.enUso ? 'Sí' : 'No'], ['Observaciones', e => e.observaciones || '']];
