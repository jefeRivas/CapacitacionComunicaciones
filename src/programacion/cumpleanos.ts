// Cumpleaños (fecha "MM-DD" en cada miembro; semana de lunes a domingo, hora de Colombia).
import { hoyColombia, aUTC, sumarDias, lunesDe, fechaLarga } from '../util/fechas.ts';

import type { Miembro, CumpleDelDia } from '../tipos.ts';
// (los nombres de los meses están en src/util/fechas.ts: MESES)

export const DIAS_MES = [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
export const cumpleValido = (c: string | null | undefined): boolean => { const x = /^(\d{2})-(\d{2})$/.exec(c || ''); return !!x && +x[1] >= 1 && +x[1] <= 12 && +x[2] >= 1 && +x[2] <= DIAS_MES[+x[1] - 1]; };
export const cumpleDe = (m: Pick<Miembro, 'cumple'>): { m: number; d: number } => (m.cumple && cumpleValido(m.cumple)) ? { m: +m.cumple.slice(0, 2), d: +m.cumple.slice(3) } : { m: 0, d: 0 };
// Quiénes cumplen años entre el lunes "desde" y el domingo siguiente. El 29 de febrero se celebra el 28 en años no bisiestos.
// Se incluyen también los miembros inactivos: siguen siendo parte del grupo.
type ConCumple = Pick<Miembro, 'id' | 'nombre' | 'cumple'>;
export function cumpleanosDeSemana(desde: string, miembros: ConCumple[], dias = 7): CumpleDelDia[] {
    const out: CumpleDelDia[] = [];
    for (let i = 0; i < dias; i++) {
        const f = sumarDias(desde, i), md = f.slice(5), anio = +f.slice(0, 4);
        const bisiesto = (anio % 4 === 0 && anio % 100 !== 0) || anio % 400 === 0;
        miembros.forEach(m => {
            if (!String(m.nombre || '').trim() || !cumpleValido(m.cumple)) return;
            if (m.cumple === md || (!bisiesto && m.cumple === '02-29' && md === '02-28')) out.push({ id: m.id, nombre: m.nombre.trim(), fecha: f });
        });
    }
    return out;
}
// Cumpleaños que se muestran en la ventana de programación, calculados automáticamente con las fechas del equipo:
// de lunes a sábado, la semana actual (lunes a domingo); el domingo, la semana que empieza al día siguiente
// más quien cumpla ese mismo domingo.
export function semanaCumpleVisible() {
    const hoy = hoyColombia();
    const domingo = new Date(aUTC(hoy)).getUTCDay() === 0;
    return { hoy, desde: domingo ? sumarDias(hoy, 1) : lunesDe(hoy), domingo };
}
export function cumpleanosAMostrar(miembros: ConCumple[] | null | undefined): CumpleDelDia[] {

    const { hoy, desde, domingo } = semanaCumpleVisible();
    const lista = cumpleanosDeSemana(desde, miembros || []);
    return domingo ? [...cumpleanosDeSemana(hoy, miembros || [], 1), ...lista] : lista;
}
export function textoSemanaCumple() {
    const { desde } = semanaCumpleVisible();
    return `Semana del lunes ${fechaLarga(desde, { day: 'numeric', month: 'long' })} al domingo ${fechaLarga(sumarDias(desde, 6), { day: 'numeric', month: 'long' })}.`;
}
