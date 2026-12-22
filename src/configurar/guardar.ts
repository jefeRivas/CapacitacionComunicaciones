// Guardado de Configurar. La página (Configurar.vue) valida y arma los datos; aquí se guardan en la nube
// (o en el dispositivo si no hay base de datos). Devuelve true si se debe cerrar la página.
import { doc, runTransaction } from "https://www.gstatic.com/firebasejs/11.6.1/firebase-firestore.js";
import { db, auth } from '../firebase.ts';
import { appId } from '../config.ts';
import { estado } from '../estado.ts';
import { panelConfig } from './panel.ts';
import { showAlert } from '../ui/alerta.ts';
import { stable, normProblemas } from '../util/estable.ts';
import { hayVersionNueva } from '../util/version.ts';
import { notificarProgramacion } from '../notificaciones/push.ts';
import { STORAGE_KEY_SEMANA, STORAGE_KEY_EQUIPO, STORAGE_KEY_PROBLEMAS } from '../app/datos.ts';
import type { DatosConfig } from '../estado.ts';
import type { Semana, Equipo } from '../tipos.ts';

// Lo que había en la nube al abrir Configurar: si cambió cuando se va a guardar, no se escribe nada.
let adminBaseline: { semana: string; equipo: string; problemas: string } | null = null;
export function tomarBase() {
    adminBaseline = { semana: stable(estado.dbRaw.semana), equipo: stable(estado.dbRaw.equipo), problemas: stable(normProblemas(estado.problemas)) };
}

export async function guardarConfig({ nuevaSemana, miembros, problemas, notificar }: DatosConfig): Promise<boolean> {
    // Al empezar una semana nueva (cambia el título) se guarda una copia de la semana que se reemplaza,
    // para que la asignación automática pueda compararse con ella.
    const semGuardada: Partial<Semana> = estado.dbRaw.semana || estado.semana || {};
    if (String(nuevaSemana.titulo || '').trim() !== String(semGuardada.titulo || '').trim() && Array.isArray(semGuardada.roles)) {
        nuevaSemana.anterior = { titulo: semGuardada.titulo || '', dias: semGuardada.dias || [], roles: semGuardada.roles.map(r => ({ rol: r.rol, personas: r.personas || [], ids: r.ids || [] })) };
    } else if (semGuardada.anterior) nuevaSemana.anterior = semGuardada.anterior;

    // Los problemas se guardan junto con el equipo (mismo documento), así no hace falta cambiar las reglas de Firestore
    const saveLocal = () => {
        localStorage.setItem(STORAGE_KEY_SEMANA, JSON.stringify(nuevaSemana));
        localStorage.setItem(STORAGE_KEY_EQUIPO, JSON.stringify({ miembros }));
        localStorage.setItem(STORAGE_KEY_PROBLEMAS, JSON.stringify(problemas));
    };

    const usaDb = !!(db && auth);
    const prevS: Partial<Semana> = estado.dbRaw.semana || {};
    const cambioSemana = stable({ titulo: prevS.titulo, dias: prevS.dias, roles: prevS.roles, notas: prevS.notas })
        !== stable({ titulo: nuevaSemana.titulo, dias: nuevaSemana.dias, roles: nuevaSemana.roles, notas: nuevaSemana.notas });   // los eventos tienen sus propios recordatorios
    const avisar = cambioSemana && !!estado.pushVapid && !!notificar;
    const cambioProblemas = stable(problemas) !== (adminBaseline && adminBaseline.problemas);
    if (usaDb) {
        if (!estado.usuario || !adminBaseline) { showAlert('Sesión requerida', 'Inicia sesión como administrador y abre Configurar de nuevo para guardar.', true); return false; }
        if (await hayVersionNueva()) {
            showAlert('Hay una versión nueva de la app', 'Para no borrar datos con una copia desactualizada, la app se va a recargar ahora. Tus cambios de Configurar NO se guardaron: vuelve a abrir Configurar y haz los cambios de nuevo.', true);
            setTimeout(() => { panelConfig.recargando = true; location.reload(); }, 4000);
            return false;
        }
        try {
            const base = adminBaseline;
            const refS = doc(db!, 'artifacts', appId, 'public', 'data', 'config', 'semana');
            const refE = doc(db!, 'artifacts', appId, 'public', 'data', 'config', 'equipo');
            await runTransaction(db!, async (tx) => {
                const sS = await tx.get(refS), sE = await tx.get(refE);
                const curS = sS.exists() ? sS.data() : null, curE = sE.exists() ? sE.data() as Equipo : null;
                // Si lo guardado en la nube ya no coincide con lo que se cargó al abrir Configurar, no se escribe nada
                if (stable(curS) !== base.semana || stable(curE) !== base.equipo) { const err: Error & { conflicto?: boolean } = new Error('conflicto'); err.conflicto = true; throw err; }
                // Se conservan los datos de cada miembro que esta versión de la app no maneje (por ejemplo, campos nuevos)
                const actuales = new Map(((curE && curE.miembros) || []).map(x => [x.id, x]));
                const dataE: Equipo = { miembros: miembros.map(m => ({ ...(actuales.get(m.id) || {}), ...m })) };
                if (cambioProblemas) dataE.problemas = problemas;   // la lista de problemas solo se toca si la editaste
                tx.set(refS, JSON.parse(JSON.stringify(nuevaSemana)), { merge: true });   // copia simple (sin el envoltorio reactivo)
                tx.set(refE, dataE, { merge: true });
            });
            showAlert('¡Configuración Guardada!', 'Guardado en la nube. Se actualizará para todo el equipo en vivo.');
            if (avisar) notificarProgramacion(nuevaSemana.titulo);
        } catch (err) {
            console.error(err);
            const e = err as { conflicto?: boolean; code?: string } | null;
            if (e && e.conflicto)
 { showAlert('Los datos cambiaron', 'Alguien modificó la programación o el equipo mientras tenías Configurar abierto. No se guardó nada para no pisar sus cambios. Cierra, vuelve a abrir Configurar y repite tus cambios.', true); return false; }
            if (e && e.code === 'permission-denied') { showAlert('Sin permiso para guardar', 'Tu sesión no tiene permiso de escritura. Verifica que iniciaste sesión con la cuenta de administrador y que las reglas de Firestore incluyan tu correo.', true); return false; }
            showAlert('No se pudo guardar', 'No hay conexión con la base de datos. No se guardó nada. Revisa tu internet e inténtalo de nuevo.', true);
            return false;
        }
    } else {
        saveLocal();
        showAlert('Guardado Local', 'Sin base de datos, los cambios solo se guardaron en tu dispositivo.', true);
    }
    estado.semana = nuevaSemana; estado.equipo = { miembros }; if (!usaDb || cambioProblemas) estado.problemas = problemas;
    return true;
}
