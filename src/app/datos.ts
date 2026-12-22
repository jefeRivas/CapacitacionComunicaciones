// Datos en vivo desde Firebase: programación, equipo (con los problemas) e inventario.
// Sin Firebase (o si falla la lectura) se usan los datos guardados en este dispositivo.
// PROTECCIÓN DE LA BASE DE DATOS: los valores de respaldo de la app (programación, equipo, problemas) son solo para
// mostrar algo mientras carga. NUNCA se escriben en la base de datos por sí solos: solo se guarda lo que el administrador
// edita después de que los datos reales llegaron desde el servidor, y solo si nadie más los cambió mientras tanto.
import { doc, onSnapshot } from "https://www.gstatic.com/firebasejs/11.6.1/firebase-firestore.js";
import { onAuthStateChanged } from "https://www.gstatic.com/firebasejs/11.6.1/firebase-auth.js";
import { db, auth } from '../firebase.ts';
import { appId } from '../config.ts';
import { estado } from '../estado.ts';
import { normalizarInventario } from '../inventario/datos.ts';
import { dbDiagnostico } from '../util/diagnostico.ts';
import { porId } from '../ui/dom.ts';
import type { Semana, Equipo, Inventario } from '../tipos.ts';

export const STORAGE_KEY_SEMANA = 'comunicaciones-semana-config';
export const STORAGE_KEY_EQUIPO = 'comunicaciones-equipo-config';
export const STORAGE_KEY_PROBLEMAS = 'comunicaciones-problemas-config';

// ¿Ya llegaron del servidor la programación y el equipo? (Configurar no se abre antes, para no sobrescribir nada)
export const dbListo = () => estado.dbRaw.semana !== undefined && estado.dbRaw.equipo !== undefined;
function dbMostrarEstado(msg: string): void {
    const b = porId('db-status'); if (!b) return;
    if (!msg) { b.style.display = 'none'; return; }
    porId('db-status-text').textContent = msg; b.style.display = 'block';
}

function aperturaInicial() {
    if (new URLSearchParams(location.search).has('inventario')) window.openTab('inventario'); else if (location.hash !== '#configurar') window.openWeekly();   // al recargar en Configurar no se tapa con la programación
}
export async function iniciarDatos() {
    let initialRenderDone = false;
    if (!auth || !db) {
        loadLocalData();
        window.openWeekly();
        return;
    }
    try {
        // La lectura es pública (según las reglas); solo se inicia sesión para administrar.
        onAuthStateChanged(auth, (user) => { estado.usuario = user; });
        setTimeout(() => { if (!dbListo()) { estado.dbLento = true; dbMostrarEstado('Los datos guardados están tardando en cargar. ' + dbDiagnostico(estado.dbError)); } }, 8000);

        const docRef = doc(db, 'artifacts', appId, 'public', 'data', 'config', 'semana');
        onSnapshot(docRef, { includeMetadataChanges: true }, (docSnap) => {
            if (!docSnap.metadata.fromCache) estado.dbRaw.semana = docSnap.exists() ? docSnap.data() as Semana : null;
            if (dbListo()) dbMostrarEstado('');
            if (docSnap.exists()) { estado.semana = docSnap.data() as Semana; }
            if (!initialRenderDone) { aperturaInicial(); initialRenderDone = true; }
        }, (error) => {
            console.error("Error escuchando datos:", error);
            estado.dbError = error && error.code; dbMostrarEstado('No se pudieron cargar los datos guardados. ' + dbDiagnostico(estado.dbError));
            loadLocalData();
            if (!initialRenderDone) { aperturaInicial(); initialRenderDone = true; }
        });

        const equipoRef = doc(db, 'artifacts', appId, 'public', 'data', 'config', 'equipo');
        onSnapshot(equipoRef, { includeMetadataChanges: true }, (snap) => {
            if (!snap.metadata.fromCache) estado.dbRaw.equipo = snap.exists() ? snap.data() as Equipo : null;
            if (dbListo()) dbMostrarEstado('');
            if (snap.exists()) {
                const d = snap.data() as Equipo;
                if (Array.isArray(d.miembros)) estado.equipo = { miembros: d.miembros };
                if (Array.isArray(d.problemas)) estado.problemas = d.problemas;
            }
        }, (error) => { console.error("Error escuchando equipo:", error); estado.dbError = error && error.code; dbMostrarEstado('No se pudieron cargar los datos guardados. ' + dbDiagnostico(estado.dbError)); loadLocalData(); });
        // Inventario: lectura en vivo (todos pueden verlo)
        onSnapshot(doc(db, 'artifacts', appId, 'public', 'data', 'config', 'inventario'), (snap) => {
            estado.inventario = normalizarInventario(snap.exists() ? snap.data() as Inventario : null); estado.invCarga = 'ok';
        }, (error) => { console.error('Error escuchando inventario:', error); estado.invCarga = 'error'; });
    } catch (e) {
        console.error("Error Firebase:", e);
        loadLocalData();
        window.openWeekly();
    }
}

export function loadLocalData() {
    try {
        const saved = localStorage.getItem(STORAGE_KEY_SEMANA);
        if (saved) estado.semana = JSON.parse(saved);
        const eq = localStorage.getItem(STORAGE_KEY_EQUIPO);
        if (eq) estado.equipo = JSON.parse(eq);
        const pr = localStorage.getItem(STORAGE_KEY_PROBLEMAS);
        if (pr) { const arr = JSON.parse(pr); if (Array.isArray(arr)) estado.problemas = arr; }
    } catch (e) { /* datos locales dañados: se usan los de respaldo */ }
}
