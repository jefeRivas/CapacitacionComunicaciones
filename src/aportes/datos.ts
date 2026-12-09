// Datos de aportes en Firestore: colección "aportes" (documento "config" + un documento por año), en vivo.
import { reactive } from 'vue';
import { doc, collection, onSnapshot, runTransaction } from "https://www.gstatic.com/firebasejs/11.6.1/firebase-firestore.js";
import { db } from '../firebase.ts';
import { appId } from '../config.ts';
import { showAlert } from '../ui/alerta.ts';
import { CFG_DEFECTO } from './calculo.ts';
import type { AnioAportes, CfgAportes } from '../tipos.ts';

// Error de Firebase o con un mensaje para mostrar tal cual al administrador (apMsg)
export type ErrorAp = Error & { apMsg?: string; code?: string };

export const ap = reactive<{ years: Record<string, AnioAportes>; cfg: CfgAportes; listo: boolean; cambios: number }>({

    years: {},              // { '2026': { anio, hermanos: [...], abonos: [...] }, ... }
    cfg: CFG_DEFECTO(),     // { tarifa, receptores, consecutivo }
    listo: false,           // ya llegaron los datos del servidor
    cambios: 0              // aumenta con cada actualización recibida
});
const base = (): [string, ...string[]] => ['artifacts', appId, 'public', 'data', 'aportes'];
let unsub: (() => void) | null = null;

export function iniciarAportes() {
    if (unsub) return;
    unsub = onSnapshot(collection(db!, ...base()), { includeMetadataChanges: true }, (snap) => {
        const years: Record<string, AnioAportes> = {};
        snap.forEach(d => {
            if (d.id === 'config') ap.cfg = Object.assign(CFG_DEFECTO(), d.data());
            else years[d.id] = d.data() as AnioAportes;
        });
        if (!snap.metadata.fromCache) { ap.years = years; ap.listo = true; }
        ap.cambios++;
    }, (err) => {
        console.error('Aportes:', err);
        unsub = null; ap.listo = false;
        if (err && err.code === 'permission-denied') showAlert('Sin permiso para ver los aportes', 'Firebase no permite leer la colección «aportes». Agrega una regla de Firestore para la ruta artifacts/{appId}/public/data/aportes que permita leer y escribir solo a tu correo de administrador.', true);
        else showAlert('No se pudieron cargar los aportes', 'Revisa tu conexión e inténtalo de nuevo.', true);
        ap.cambios++;
    });
}
export function detenerAportes() { if (unsub) { unsub(); unsub = null; } ap.listo = false; ap.years = {}; }

// Error con un mensaje para mostrar tal cual al administrador
export const apE = (msg: string): ErrorAp => { const e: ErrorAp = new Error(msg); e.apMsg = msg; return e; };

// Transacción: lee el documento del año (y config), aplica los cambios y guarda. year = null → solo config.
// Con year, fn recibe el documento del año (yd); con year = null, yd es null.
export async function apTx<T>(year: number | null, fn: (yd: AnioAportes, cfg: CfgAportes) => T): Promise<T> {
    const cRef = doc(db!, ...base(), 'config');
    const yRef = year ? doc(db!, ...base(), String(year)) : null;
    return await runTransaction(db!, async (tx) => {
        const cs = await tx.get(cRef);
        const ys = yRef ? await tx.get(yRef) : null;
        const cfg: CfgAportes = cs.exists() ? Object.assign(CFG_DEFECTO(), cs.data()) : CFG_DEFECTO();
        const yd = (yRef && ys) ? (ys.exists() ? ys.data() as AnioAportes : { anio: year as number, hermanos: [], abonos: [] }) : null;
        if (yd) { yd.hermanos = yd.hermanos || []; yd.abonos = yd.abonos || []; yd.gastos = yd.gastos || []; }
        const res = fn(yd as AnioAportes, cfg);
        tx.set(cRef, cfg);
        if (yRef) tx.set(yRef, yd);
        return res;
    });
}
export function apErr(e: unknown, titulo?: string): void {

    console.error(e);
    const err = e as ErrorAp | null;
    if (err && err.apMsg) showAlert(titulo || 'No se pudo completar', err.apMsg, true);
    else if (err && err.code === 'permission-denied') showAlert('Sin permiso para guardar', 'Tu sesión no tiene permiso de escritura en «aportes». Verifica que iniciaste sesión con la cuenta de administrador y que las reglas de Firestore incluyan la ruta de aportes.', true);
    else showAlert(titulo || 'No se pudo guardar', 'Revisa tu conexión e inténtalo de nuevo.', true);
}
