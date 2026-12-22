// Preparar la programación de una semana nueva: título y fechas de martes, jueves y domingo (semana de lunes a domingo).
import { MESES, aUTC, lunesDe, sumarDias } from '../util/fechas.ts';
import { sinTildes } from '../util/texto.ts';

const dia = (f: string) => +f.slice(8, 10);
const mes = (f: string) => MESES[+f.slice(5, 7) - 1].toLowerCase();
export const esLunes = (f: string): boolean => new Date(aUTC(f)).getUTCDay() === 1;

// "del 21 al 27 de diciembre", o "del 28 de diciembre al 3 de enero" si la semana cambia de mes
export function rangoSemana(lunes: string): string {
    const fin = sumarDias(lunes, 6);
    return `del ${dia(lunes)}${mes(lunes) === mes(fin) ? '' : ' de ' + mes(lunes)} al ${dia(fin)} de ${mes(fin)}`;
}
export const tituloSemana = (lunes: string): string => 'Programación semana ' + rangoSemana(lunes);
export const diasSemana = (lunes: string): string[] => ['Martes', 'Jueves', 'Domingo'].map((n, i) => `${n} ${dia(sumarDias(lunes, [1, 3, 6][i]))}`);

// ¿El título ya es de esa semana? Sirve también con títulos escritos a mano ("Semana del 22 al 27"): los dos números
// deben ser días de la semana y, si nombra un mes, debe ser uno de los de esa semana.
export function esDeLaSemana(titulo: string, lunes: string): boolean {
    const t = sinTildes(titulo || '').toLowerCase();
    const n = /(\d{1,2})\D+(\d{1,2})/.exec(t);
    if (!n) return false;
    const fechas = [0, 1, 2, 3, 4, 5, 6].map(i => sumarDias(lunes, i));
    const a = fechas.findIndex(f => dia(f) === +n[1]), b = fechas.findIndex(f => dia(f) === +n[2]);
    if (a < 0 || b <= a) return false;
    const nombrados = MESES.map(m => m.toLowerCase()).filter(m => new RegExp(`\\b${m}\\b`).test(t));
    return nombrados.every(m => fechas.some(f => mes(f) === m));
}
// Semana que propone el botón: la actual (el domingo, la que empieza al día siguiente); si el título ya es de esa, la que sigue
export function semanaPropuesta(hoy: string, titulo: string): string {
    const base = new Date(aUTC(hoy)).getUTCDay() === 0 ? sumarDias(hoy, 1) : lunesDe(hoy);
    return esDeLaSemana(titulo, base) ? sumarDias(base, 7) : base;
}
