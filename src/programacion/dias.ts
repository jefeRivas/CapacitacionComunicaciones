// Días de servicio y disponibilidad de cada miembro.
import { sinTildes } from '../util/texto.ts';
import type { Miembro } from '../tipos.ts';

export interface DiaServicio { k: string; l: string }
export const DIAS_SERVICIO: DiaServicio[] = [{ k: 'martes', l: 'Martes' }, { k: 'jueves', l: 'Jueves' }, { k: 'domingo', l: 'Domingo' }];
export const OTROS_DIAS = ['lunes', 'miercoles', 'viernes', 'sabado'];
// Día de servicio de una columna de la programación según su nombre ("Martes 11", "Jueves"...).
// Si la columna está vacía se usa el orden Martes, Jueves, Domingo; si es otro día de la semana, no se filtra.
export function diaDeColumna(nombre: string, dIdx: number): DiaServicio | null {
    const t = sinTildes(nombre || '');
    const d = DIAS_SERVICIO.find(x => t.includes(x.k));
    if (d) return d;
    if (OTROS_DIAS.some(x => t.includes(x))) return null;
    return t.trim() ? null : (DIAS_SERVICIO[dIdx] || null);
}
// Miembros guardados antes de este cambio no tienen "dias": se consideran disponibles todos los días.
export const diasDe = (m: Pick<Miembro, 'dias'>): string[] => Array.isArray(m.dias) ? m.dias : DIAS_SERVICIO.map(d => d.k);
// ¿El miembro puede servir en ese día de servicio? (null = columna sin día conocido: todos pueden)
export const disponibleEn = (m: Pick<Miembro, 'dias'>, dia: DiaServicio | null): boolean =>
 !dia || diasDe(m).includes(dia.k);
