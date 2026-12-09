// Cálculo de los aportes (sin acceso a la base de datos ni a la pantalla).
import { MESES } from '../util/fechas.ts';
import type { Hermano, MesAporte, Aplicacion, CfgAportes, AnioAportes, Gasto } from '../tipos.ts';

export const CFG_DEFECTO = (): CfgAportes => ({ tarifa: 10000, receptores: ['Maritza Sánchez', 'Jeferson Rivas'], consecutivo: 0 });

// Estado de un mes: 'na' (aún no le corresponde), 'pend' (sin pago), 'parcial' o 'ok'
export function apMesEstado(h: Pick<Hermano, 'inicio' | 'meses'>, i: number, tarifa: number): 'na' | 'pend' | 'parcial' | 'ok' {
    if (i < h.inicio) return 'na';
    const m = h.meses[i] || { p: 0, t: 0 };
    if (!m.p) return 'pend';
    return m.p >= (m.t || tarifa) ? 'ok' : 'parcial';
}
export function apUltimo(h: Pick<Hermano, 'inicio' | 'meses'>, tarifa: number): number {
    for (let i = 11; i >= 0; i--) if (apMesEstado(h, i, tarifa) === 'ok') return i;
    return -1;
}
export function apTotal(h: Pick<Hermano, 'meses' | 'saldo'>): number { return (h.meses || []).reduce((s, m) => s + (m.p || 0), 0) + (h.saldo || 0); }

// Aplica un abono: sigue desde el mes siguiente al último pagado, completa meses a la tarifa y deja el resto como saldo
export interface Simulacion { meses: MesAporte[]; saldo: number; aplic: Aplicacion[]; cubiertos: number[]; antes: number; despues: number; saldoAntes: number }
export function apSimular(h: Hermano, monto: number, tarifa: number): Simulacion {
    const meses = h.meses.map(m => ({ p: m.p || 0, t: m.t || 0 }));
    let credito = (h.saldo || 0) + monto;
    const antes = apUltimo(h, tarifa);
    const aplic: Aplicacion[] = [], cubiertos: number[] = [];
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
export const fmtMoney = (n: unknown): string => { const v = Math.round(Number(n) || 0); return (v < 0 ? '-$' : '$') + Math.abs(v).toLocaleString('es-CO'); };

export const apSlug = (s: unknown): string => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
export const apNorm = (s: unknown): string => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
export const apFechaTxt = (iso: string): string => new Date(iso).toLocaleString('es-CO', { day: 'numeric', month: 'long', year: 'numeric', hour: 'numeric', minute: '2-digit', hour12: true });
export const apFechaCorta = (iso: string): string => new Date(iso).toLocaleString('es-CO', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', hour12: true });
export const apFechaImg = (iso: string): string => new Date(iso).toLocaleString('es-CO', { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit', hour12: true });
export const apParseMonto = (v: unknown): number => parseInt(String(v || '').replace(/\D/g, ''), 10) || 0;
export const apSorted = <T extends { nombre: string }>(arr: T[]): T[] => arr.slice().sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));
export const nombreMes = (i: number): string =>
 MESES[i];

// ---- Gastos y balance del año ----
export const numGasto = (n: number | undefined): string => 'G-' + String(n || 0).padStart(4, '0');
export const gastosValidos = (yd: Pick<AnioAportes, 'gastos'> | null | undefined): Gasto[] => ((yd && yd.gastos) || []).filter(g => !g.anulado);
export interface Balance {
    aportado: number;            // total aportado en el año (todos los hermanos, incluido el saldo a favor)
    gastado: number;             // gastos registrados (sin los anulados)
    disponible: number;          // aportado − gastado
    sinRegistro: number;         // aportes sin registro de quién los recibió (cargados del Excel o del año anterior)
    porPersona: { nombre: string; recibido: number; gastado: number; enMano: number }[];
}
// Balance del año: cuánto entró, cuánto se gastó y cuánto debería tener cada persona que recibe o paga.
export function balanceAnio(yd: AnioAportes | null | undefined, receptores: string[] = []): Balance {
    const hermanos = (yd && yd.hermanos) || [];
    const aportado = hermanos.reduce((s, h) => s + apTotal(h), 0);
    const abonos = ((yd && yd.abonos) || []).filter(a => a.tipo !== 'saldo' && !a.anulado);
    const gastos = gastosValidos(yd);
    const gastado = gastos.reduce((s, g) => s + (g.monto || 0), 0);
    const recibidoRegistrado = abonos.reduce((s, a) => s + (a.monto || 0), 0);
    const personas = new Map<string, { recibido: number; gastado: number }>();
    const de = (n: string) => { if (!personas.has(n)) personas.set(n, { recibido: 0, gastado: 0 }); return personas.get(n)!; };
    receptores.forEach(r => de(r));
    abonos.forEach(a => { if (a.recibio) de(a.recibio).recibido += a.monto || 0; });
    gastos.forEach(g => { if (g.pagadoPor) de(g.pagadoPor).gastado += g.monto || 0; });
    const porPersona = [...personas.entries()]
        .map(([nombre, v]) => ({ nombre, ...v, enMano: v.recibido - v.gastado }))
        .sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));
    return { aportado, gastado, disponible: aportado - gastado, sinRegistro: Math.max(0, aportado - recibidoRegistrado), porPersona };
}

// ---- ¿Está al día? (resumen y tablero de meses) ----
// mesActual: 0 = enero … 11 = diciembre. Los meses antes de que empiece a aportar no se cobran.
// Debe los meses desde el siguiente al último pagado completo hasta el mes actual (incluido).
export function estadoHermano(h: Pick<Hermano, 'inicio' | 'meses'>, tarifa: number, mesActual: number): { alDia: boolean; debe: number } {
    const desde = Math.max(h.inicio, apUltimo(h, tarifa) + 1);
    const debe = Math.max(0, mesActual - desde + 1);
    return { alDia: debe === 0, debe };
}
