// Datos de aportes en Firestore: colección "aportes" (documento "config" + un documento por año), en vivo.
import { reactive } from 'vue';
import { doc, collection, onSnapshot, runTransaction } from "https://www.gstatic.com/firebasejs/11.6.1/firebase-firestore.js";
import { db } from '../firebase.js';
import { appId } from '../config.js';
import { showAlert } from '../ui/alerta.js';
import { CFG_DEFECTO } from './calculo.js';

export const ap = reactive({
    years: {},              // { '2026': { anio, hermanos: [...], abonos: [...] }, ... }
    cfg: CFG_DEFECTO(),     // { tarifa, receptores, consecutivo }
    listo: false,           // ya llegaron los datos del servidor
    cambios: 0              // aumenta con cada actualización recibida
});
const base = () => ['artifacts', appId, 'public', 'data', 'aportes'];
let unsub = null;

export function iniciarAportes() {
    if (unsub) return;
    unsub = onSnapshot(collection(db, ...base()), { includeMetadataChanges: true }, (snap) => {
        const years = {};
        snap.forEach(d => {
            if (d.id === 'config') ap.cfg = Object.assign(CFG_DEFECTO(), d.data());
            else years[d.id] = d.data();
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
export const apE = (msg) => { const e = new Error(msg); e.apMsg = msg; return e; };

// Transacción: lee el documento del año (y config), aplica los cambios y guarda. year = null → solo config.
export async function apTx(year, fn) {
    const cRef = doc(db, ...base(), 'config');
    const yRef = year ? doc(db, ...base(), String(year)) : null;
    return await runTransaction(db, async (tx) => {
        const cs = await tx.get(cRef);
        const ys = yRef ? await tx.get(yRef) : null;
        const cfg = cs.exists() ? Object.assign(CFG_DEFECTO(), cs.data()) : CFG_DEFECTO();
        const yd = yRef ? (ys.exists() ? ys.data() : { anio: year, hermanos: [], abonos: [] }) : null;
        if (yd) { yd.hermanos = yd.hermanos || []; yd.abonos = yd.abonos || []; }
        const res = fn(yd, cfg);
        tx.set(cRef, cfg);
        if (yRef) tx.set(yRef, yd);
        return res;
    });
}
export function apErr(e, titulo) {
    console.error(e);
    if (e && e.apMsg) showAlert(titulo || 'No se pudo completar', e.apMsg, true);
    else if (e && e.code === 'permission-denied') showAlert('Sin permiso para guardar', 'Tu sesión no tiene permiso de escritura en «aportes». Verifica que iniciaste sesión con la cuenta de administrador y que las reglas de Firestore incluyan la ruta de aportes.', true);
    else showAlert(titulo || 'No se pudo guardar', 'Revisa tu conexión e inténtalo de nuevo.', true);
}
