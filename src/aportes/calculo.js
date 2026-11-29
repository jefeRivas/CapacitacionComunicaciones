// Cálculo de los aportes (sin acceso a la base de datos ni a la pantalla).
import { MESES } from '../util/fechas.js';

export const CFG_DEFECTO = () => ({ tarifa: 10000, receptores: ['Maritza Sánchez', 'Jeferson Rivas'], consecutivo: 0 });

// Estado de un mes: 'na' (aún no le corresponde), 'pend' (sin pago), 'parcial' o 'ok'
export function apMesEstado(h, i, tarifa) {
    if (i < h.inicio) return 'na';
    const m = h.meses[i] || { p: 0, t: 0 };
    if (!m.p) return 'pend';
    return m.p >= (m.t || tarifa) ? 'ok' : 'parcial';
}
export function apUltimo(h, tarifa) {
    for (let i = 11; i >= 0; i--) if (apMesEstado(h, i, tarifa) === 'ok') return i;
    return -1;
}
export function apTotal(h) { return (h.meses || []).reduce((s, m) => s + (m.p || 0), 0) + (h.saldo || 0); }

// Aplica un abono: sigue desde el mes siguiente al último pagado, completa meses a la tarifa y deja el resto como saldo
export function apSimular(h, monto, tarifa) {
    const meses = h.meses.map(m => ({ p: m.p || 0, t: m.t || 0 }));
    let credito = (h.saldo || 0) + monto;
    const antes = apUltimo(h, tarifa);
    const aplic = [], cubiertos = [];
    let m = Math.max(h.inicio, antes + 1);
    while (m <= 11) {
        const cur = meses[m];
        const need = Math.max(0, tarifa - (cur.p || 0));
        if (credito < need) break;
        aplic.push({ m, pPrev: cur.p || 0, tPrev: cur.t || 0 });
        cubiertos.push(m);
        credito -= need;
        cur.p = (cur.p || 0) + need;
        cur.t = tarifa;
        m++;
    }
    const tmp = { inicio: h.inicio, meses };
    return { meses, saldo: credito, aplic, cubiertos, antes, despues: apUltimo(tmp, tarifa), saldoAntes: h.saldo || 0 };
}
export const fmtMoney = (n) => '$' + Math.round(Number(n) || 0).toLocaleString('es-CO');

export const apSlug = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
export const apNorm = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
export const apFechaTxt = (iso) => new Date(iso).toLocaleString('es-CO', { day: 'numeric', month: 'long', year: 'numeric', hour: 'numeric', minute: '2-digit', hour12: true });
export const apFechaCorta = (iso) => new Date(iso).toLocaleString('es-CO', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', hour12: true });
export const apFechaImg = (iso) => new Date(iso).toLocaleString('es-CO', { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit', hour12: true });
export const apParseMonto = (v) => parseInt(String(v || '').replace(/\D/g, ''), 10) || 0;
export const apSorted = (arr) => arr.slice().sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));
export const nombreMes = (i) => MESES[i];
