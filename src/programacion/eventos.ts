// Eventos (fecha y hora de Colombia).
import type { Evento, EventoVisible } from '../tipos.ts';
export const EVENTOS_ZONA_OFFSET = '-05:00', EVENTOS_ZONA = 'America/Bogota';
export const EVENTO_VISIBLE_MS = 3 * 3600 * 1000;   // un evento se sigue mostrando hasta 3 horas después de empezar
export function inicioEvento(e: Pick<Evento, 'fecha' | 'hora'> | null | undefined): number {
    if (!e || !/^\d{4}-\d{2}-\d{2}$/.test(e.fecha || '') || !/^\d{2}:\d{2}$/.test(e.hora || '')) return NaN;
    return Date.parse(`${e.fecha}T${e.hora}:00${EVENTOS_ZONA_OFFSET}`);
}
export const fmtEvento = (ms: number, op: Intl.DateTimeFormatOptions): string => new Intl.DateTimeFormat('es-CO', { timeZone: EVENTOS_ZONA, ...op }).format(new Date(ms));
export const eventoDia = (ms: number): string => { const t = fmtEvento(ms, { weekday: 'long', day: 'numeric', month: 'long' }); return t.charAt(0).toUpperCase() + t.slice(1); };
export const eventoHora = (ms: number): string => fmtEvento(ms, { hour: 'numeric', minute: '2-digit', hour12: true }).replace(/\s+/g, ' ');
// Eventos que se muestran al equipo: con nombre y fecha válida, hasta 3 horas después de empezar, en orden.
export function eventosProximos(eventos: Evento[] | null | undefined): EventoVisible[] {

    const ahora = Date.now();
    return (eventos || [])
        .map(e => ({ ...e, t: inicioEvento(e) }))
        .filter(e => Number.isFinite(e.t) && String(e.titulo || '').trim() && e.t + EVENTO_VISIBLE_MS > ahora)
        .sort((a, b) => a.t - b.t);
}
