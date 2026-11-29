// Lógica principal de la app (antes estaba dentro de index.html).
// Firebase se sigue cargando desde su sitio oficial (gstatic), en una versión fija.
import './styles/main.css';
import { appId } from './config.js';
import { signInWithEmailAndPassword, signOut, onAuthStateChanged } from "https://www.gstatic.com/firebasejs/11.6.1/firebase-auth.js";
import { doc, onSnapshot, runTransaction } from "https://www.gstatic.com/firebasejs/11.6.1/firebase-firestore.js";
import { db, auth } from './firebase.js';
import { estado, puente } from './estado.js';
import { showAlert } from './ui/alerta.js';
import { normalizarInventario } from './inventario/datos.js';
import { montarInventario } from './inventario/index.js';
import { montarConfigurar, panelConfig } from './configurar/index.js';
import { montarSemana, panelSemana } from './programacion/index.js';
import { montarSecciones } from './secciones/index.js';
import { montarAportes, panelAportes } from './aportes/index.js';
import { montarCampana } from './notificaciones/index.js';
import { pushActivo, pushIdGuardado, alternarNotificaciones, notificarProgramacion, iniciarNotificaciones } from './notificaciones/push.js';
import { hayVersionNueva, vigilarVersion } from './util/version.js';
import { stable, normProblemas } from './util/estable.js';
import { dbDiagnostico } from './util/diagnostico.js';

let currentUser;

// ================= PROTECCIÓN DE LA BASE DE DATOS =================
// Los valores que trae este archivo (programación, equipo, problemas, aportes iniciales) son solo de respaldo para mostrar algo
// mientras carga. NUNCA se escriben en la base de datos por sí solos: solo se guarda lo que el administrador edita
// después de que los datos reales llegaron desde el servidor, y solo si nadie más los cambió mientras tanto.
let adminBaseline = null;
const dbListo = () => estado.dbRaw.semana !== undefined && estado.dbRaw.equipo !== undefined;
let dbErrorCode = null;
function dbMostrarEstado(msg) {
    const b = document.getElementById('db-status'); if (!b) return;
    if (!msg) { b.style.display = 'none'; return; }
    document.getElementById('db-status-text').textContent = msg; b.style.display = 'block';
}



// ================= CONFIGURACIÓN SEMANAL =================
// El acceso de administrador ahora se valida con Firebase Authentication (correo y contraseña)
// y las reglas de Firestore. Ya no hay ninguna clave escrita en este archivo.
const STORAGE_KEY_SEMANA = 'comunicaciones-semana-config';
const STORAGE_KEY_EQUIPO = 'comunicaciones-equipo-config';
const STORAGE_KEY_PROBLEMAS = 'comunicaciones-problemas-config';

// La programación, el equipo y los problemas viven en el estado compartido (src/estado.js).

function aperturaInicial() {
    if (new URLSearchParams(location.search).has('inventario')) window.openTab('inventario'); else window.openWeekly();
}
async function initApp() {
    let initialRenderDone = false;
    if (!auth || !db) {
        loadLocalData();
        window.openWeekly();
        return;
    }
    try {
        // La lectura es pública (según las reglas); solo se inicia sesión para administrar.
        onAuthStateChanged(auth, (user) => { currentUser = user; estado.usuario = user; });
        setTimeout(() => { if (!dbListo()) { estado.dbLento = true; dbMostrarEstado('Los datos guardados están tardando en cargar. ' + dbDiagnostico(dbErrorCode)); } }, 8000);

        const docRef = doc(db, 'artifacts', appId, 'public', 'data', 'config', 'semana');
        onSnapshot(docRef, { includeMetadataChanges: true }, (docSnap) => {
            if (!docSnap.metadata.fromCache) estado.dbRaw.semana = docSnap.exists() ? docSnap.data() : null;
            if (dbListo()) dbMostrarEstado('');
            if (docSnap.exists()) { estado.semana = docSnap.data(); }
                if (!initialRenderDone) { aperturaInicial(); initialRenderDone = true; }
        }, (error) => {
            console.error("Error escuchando datos:", error);
            dbErrorCode = error && error.code; estado.dbError = dbErrorCode; dbMostrarEstado('No se pudieron cargar los datos guardados. ' + dbDiagnostico(dbErrorCode));
            loadLocalData();
                if (!initialRenderDone) { aperturaInicial(); initialRenderDone = true; }
        });

        const equipoRef = doc(db, 'artifacts', appId, 'public', 'data', 'config', 'equipo');
        onSnapshot(equipoRef, { includeMetadataChanges: true }, (snap) => {
            if (!snap.metadata.fromCache) estado.dbRaw.equipo = snap.exists() ? snap.data() : null;
            if (dbListo()) dbMostrarEstado('');
            if (snap.exists()) {
                const d = snap.data();
                if (Array.isArray(d.miembros)) estado.equipo = { miembros: d.miembros };
                if (Array.isArray(d.problemas)) estado.problemas = d.problemas;
            }
        }, (error) => { console.error("Error escuchando equipo:", error); dbErrorCode = error && error.code; estado.dbError = dbErrorCode; dbMostrarEstado('No se pudieron cargar los datos guardados. ' + dbDiagnostico(dbErrorCode)); loadLocalData(); });
        // Inventario: lectura en vivo (todos pueden verlo)
        onSnapshot(doc(db, 'artifacts', appId, 'public', 'data', 'config', 'inventario'), (snap) => {
            estado.inventario = normalizarInventario(snap.exists() ? snap.data() : null); estado.invCarga = 'ok';
        }, (error) => { console.error('Error escuchando inventario:', error); estado.invCarga = 'error'; });
    } catch (e) {
        console.error("Error Firebase:", e);
        loadLocalData();
        window.openWeekly();
    }
}

function loadLocalData() {
    try {
        const saved = localStorage.getItem(STORAGE_KEY_SEMANA);
        if (saved) estado.semana = JSON.parse(saved);
        const eq = localStorage.getItem(STORAGE_KEY_EQUIPO);
        if (eq) estado.equipo = JSON.parse(eq);
        const pr = localStorage.getItem(STORAGE_KEY_PROBLEMAS);
        if (pr) { const arr = JSON.parse(pr); if (Array.isArray(arr)) estado.problemas = arr; }
    } catch (e) {}
}

// ================= EXPORTAR FUNCIONES AL SCOPE GLOBAL =================
window.openWeekly = () => panelSemana.abrir();
window.closeWeekly = () => panelSemana.cerrar();
window.openPasswordPrompt = () => {
    pendingAfterLogin = 'admin';
    // Si ya hay sesión iniciada (o no hay Firebase y se trabaja en local), entra directo
    if (currentUser || !auth || !db) { window.openAdminModal(); return; }
    document.getElementById('admin-pass-input').value = '';
    document.getElementById('admin-pass-error').classList.add('hidden');
    document.getElementById('password-modal').classList.add('open');
    document.getElementById('admin-email-input').focus();
};
window.closePasswordPrompt = () => document.getElementById('password-modal').classList.remove('open');
window.verifyPassword = async () => {
    const email = document.getElementById('admin-email-input').value.trim();
    const pass = document.getElementById('admin-pass-input').value;
    const errBox = document.getElementById('admin-pass-error'), errTxt = document.getElementById('admin-pass-error-text'), btn = document.getElementById('admin-login-btn');
    if (!email || !pass) { errTxt.innerText = 'Escribe el correo y la contraseña.'; errBox.classList.remove('hidden'); return; }
    btn.disabled = true; btn.innerText = 'Ingresando...';
    try {
        await Promise.race([signInWithEmailAndPassword(auth, email, pass), new Promise((_, rej) => setTimeout(() => rej({ code: 'timeout' }), 20000))]);
        errBox.classList.add('hidden');
        document.getElementById('admin-pass-input').value = '';
        window.closePasswordPrompt();
        if (pendingAfterLogin === 'aportes') window.openAportes(); else if (pendingAfterLogin === 'inventario') { /* el inventario se actualiza solo con la sesión */ } else window.openAdminModal();
    } catch (e) {
        const msgs = {
            'auth/invalid-credential': 'Correo o contraseña incorrectos.',
            'auth/wrong-password': 'Correo o contraseña incorrectos.',
            'auth/user-not-found': 'Correo o contraseña incorrectos.',
            'auth/invalid-email': 'El correo no tiene un formato válido.',
            'auth/too-many-requests': 'Demasiados intentos. Espera unos minutos e inténtalo de nuevo.',
            'auth/network-request-failed': 'Sin conexión. Revisa tu internet.',
            'auth/operation-not-allowed': 'El acceso por correo y contraseña no está habilitado en Firebase.',
            'auth/unauthorized-domain': 'Este sitio no está autorizado en Firebase. Agrégalo en Authentication → Configuración → Dominios autorizados.',
            'auth/operation-not-supported-in-this-environment': 'Abre la página desde su dirección https (no desde un archivo local ni una vista previa).',
            'timeout': 'Firebase no responde. ' + (location.protocol === 'file:' ? 'Abre la página desde su dirección https, no desde un archivo local.' : 'Revisa tu internet, desactiva bloqueadores de anuncios o abre la página desde su dirección https.')
        };
        errTxt.innerText = msgs[e.code] || 'No se pudo iniciar sesión (' + (e.code || 'error') + ').';
        errBox.classList.remove('hidden');
    } finally { btn.disabled = false; btn.innerText = 'Ingresar'; }
};
window.logoutAdmin = async () => { try { await signOut(auth); } catch (e) {} window.closeAdminModal(); window.closeAportes(); panelAportes.detener(); };
window.openAdminModal = () => {
    if (auth && db && !dbListo()) { showAlert('Aún no llegan los datos guardados', 'Configurar no se abre hasta que lleguen los datos reales de la base de datos; así se evita sobrescribir lo que ya tienes guardado. ' + dbDiagnostico(dbErrorCode), true); return; }
    adminBaseline = { semana: stable(estado.dbRaw.semana), equipo: stable(estado.dbRaw.equipo), problemas: stable(normProblemas(estado.problemas)) };
    panelConfig.abrir();
};
window.closeAdminModal = () => panelConfig.cerrar();
window.closeAlert = () => document.getElementById('alert-modal').classList.remove('open');
window.openTab = (t) => handleOpenTab(t);

// 'Enter' en el formulario de acceso envía el login a través del botón "Ingresar"

// Cerrar modales clicando afuera
document.querySelectorAll('.modal-overlay').forEach(m => m.addEventListener('click', e => { if(e.target === m) { m.classList.remove('open'); document.body.classList.remove('overflow-hidden'); } }));

// ================= APORTES (solo administrador) =================
// El módulo es un componente de Vue (src/aportes/). Aquí solo se abre después de verificar la sesión.
let pendingAfterLogin = 'admin';
function showLoginModal() {
    document.getElementById('admin-pass-input').value = '';
    document.getElementById('admin-pass-error').classList.add('hidden');
    document.getElementById('password-modal').classList.add('open');
    document.getElementById('admin-email-input').focus();
}
window.openAportes = () => {
    if (!auth || !db) { showAlert('Módulo no disponible', 'El módulo de aportes necesita la conexión con Firebase y el inicio de sesión de administrador.', true); return; }
    if (!(currentUser || auth.currentUser)) { pendingAfterLogin = 'aportes'; showLoginModal(); return; }
    panelAportes.abrir();
};
window.closeAportes = () => panelAportes.cerrar();

// ================= CONFIGURAR: GUARDAR =================
// La ventana de Configuración es un componente de Vue (src/configurar/). Ella valida y arma los datos;
// aquí se guardan en la nube (o en el dispositivo si no hay base de datos). Devuelve true si se debe cerrar la ventana.
async function guardarConfig({ nuevaSemana, miembros, problemas, notificar }) {
    // Al empezar una semana nueva (cambia el título) se guarda una copia de la semana que se reemplaza,
    // para que la asignación automática pueda compararse con ella.
    const semGuardada = estado.dbRaw.semana || estado.semana || {};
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
    const prevS = estado.dbRaw.semana || {};
    const cambioSemana = stable({ titulo: prevS.titulo, dias: prevS.dias, roles: prevS.roles, notas: prevS.notas })
        !== stable({ titulo: nuevaSemana.titulo, dias: nuevaSemana.dias, roles: nuevaSemana.roles, notas: nuevaSemana.notas });   // los eventos tienen sus propios recordatorios
    const avisar = cambioSemana && !!estado.pushVapid && !!notificar;
    const cambioProblemas = stable(problemas) !== (adminBaseline && adminBaseline.problemas);
    if (usaDb) {
        if (!currentUser || !adminBaseline) { showAlert('Sesión requerida', 'Inicia sesión como administrador y abre Configurar de nuevo para guardar.', true); return false; }
        if (await hayVersionNueva()) {
            showAlert('Hay una versión nueva de la app', 'Para no borrar datos con una copia desactualizada, la app se va a recargar ahora. Tus cambios de esta ventana NO se guardaron: vuelve a abrir Configurar y haz los cambios de nuevo.', true);
            setTimeout(() => location.reload(), 4000);
            return false;
        }
        try {
            const refS = doc(db, 'artifacts', appId, 'public', 'data', 'config', 'semana');
            const refE = doc(db, 'artifacts', appId, 'public', 'data', 'config', 'equipo');
            await runTransaction(db, async (tx) => {
                const sS = await tx.get(refS), sE = await tx.get(refE);
                const curS = sS.exists() ? sS.data() : null, curE = sE.exists() ? sE.data() : null;
                // Si lo guardado en la nube ya no coincide con lo que se cargó al abrir esta ventana, no se escribe nada
                if (stable(curS) !== adminBaseline.semana || stable(curE) !== adminBaseline.equipo) { const err = new Error('conflicto'); err.conflicto = true; throw err; }
                // Se conservan los datos de cada miembro que esta versión de la app no maneje (por ejemplo, campos nuevos)
                const actuales = new Map(((curE && curE.miembros) || []).map(x => [x.id, x]));
                const dataE = { miembros: miembros.map(m => ({ ...(actuales.get(m.id) || {}), ...m })) };
                if (cambioProblemas) dataE.problemas = problemas;   // la lista de problemas solo se toca si la editaste
                tx.set(refS, JSON.parse(JSON.stringify(nuevaSemana)), { merge: true });   // copia simple (sin el envoltorio reactivo)
                tx.set(refE, dataE, { merge: true });
            });
            showAlert('¡Configuración Guardada!', 'Guardado en la nube. Se actualizará para todo el equipo en vivo.');
            if (avisar) notificarProgramacion(nuevaSemana.titulo);
        } catch (e) {
            console.error(e);
            if (e && e.conflicto) { showAlert('Los datos cambiaron', 'Alguien modificó la programación o el equipo mientras tenías esta ventana abierta. No se guardó nada para no pisar sus cambios. Cierra, vuelve a abrir Configurar y repite tus cambios.', true); return false; }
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


// ================= TABS Y SWIPE =================
const tabsOrder = ['inicio', 'camaras', 'textos', 'transmision', 'sonido', 'esquema', 'checklist', 'problemas', 'inventario', 'evaluacion'];
function handleOpenTab(tabId) {
    document.querySelectorAll('.tab-content').forEach(el => el.classList.remove('active'));
    document.querySelectorAll('.tab-btn').forEach(btn => {
        btn.classList.remove('active', 'text-orange-600', 'border-orange-500', 'text-emerald-700', 'border-emerald-500');
        btn.dataset.target === 'evaluacion' ? btn.classList.add('text-emerald-600', 'border-transparent') : btn.classList.add('text-slate-500', 'border-transparent');
    });

    document.getElementById(tabId).classList.add('active');
    const activeBtn = document.querySelector(`.tab-btn[data-target="${tabId}"]`);
    if(activeBtn) {
        if(tabId === 'evaluacion') { activeBtn.classList.remove('text-emerald-600', 'border-transparent'); activeBtn.classList.add('active', 'text-emerald-700', 'border-emerald-500'); }
        else { activeBtn.classList.remove('text-slate-500', 'border-transparent'); activeBtn.classList.add('active', 'text-orange-600', 'border-orange-500'); }
        activeBtn.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'center' });
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
    // Menú inferior y hoja "Más" (móvil)
    const BN_MAIN = ['inicio', 'camaras', 'checklist', 'problemas'];
    document.querySelectorAll('.bn-btn').forEach(b => {
        const t = b.dataset.target;
        b.classList.toggle('active', t === 'more' ? !BN_MAIN.includes(tabId) : t === tabId);
    });
    document.querySelectorAll('.more-tile').forEach(b => b.classList.toggle('active', b.dataset.target === tabId));
}
window.openMore = () => { document.getElementById('more-sheet').classList.add('open'); document.body.classList.add('overflow-hidden'); };
window.closeMore = () => { document.getElementById('more-sheet').classList.remove('open'); document.body.classList.remove('overflow-hidden'); };

let touchstartX = 0, touchstartY = 0, touchendX = 0, touchendY = 0, swipeBlocked = false;
// Si el dedo empieza sobre algo que se desplaza de lado (tablas, listas) o un campo de texto, no se cambia de pestaña
function startsInsideHScroll(el) {
    while (el && el !== document.body) {
        if (el.nodeType === 1) {
            if (el.matches('input, textarea, select')) return true;
            const ox = getComputedStyle(el).overflowX;
            if ((ox === 'auto' || ox === 'scroll') && el.scrollWidth > el.clientWidth + 1) return true;
        }
        el = el.parentElement;
    }
    return false;
}
document.getElementById('swipe-area').addEventListener('touchstart', e => { swipeBlocked = startsInsideHScroll(e.target); touchstartX = e.changedTouches[0].screenX; touchstartY = e.changedTouches[0].screenY; }, { passive: true });
document.getElementById('swipe-area').addEventListener('touchend', e => { touchendX = e.changedTouches[0].screenX; touchendY = e.changedTouches[0].screenY; if (!swipeBlocked) handleGesture(); }, { passive: true });

function handleGesture() {
    const diffX = touchendX - touchstartX, diffY = Math.abs(touchendY - touchstartY);
    if (Math.abs(diffX) > 60 && Math.abs(diffX) > diffY) {
        const currentActive = document.querySelector('.tab-content.active');
        if(!currentActive) return;
        const idx = tabsOrder.indexOf(currentActive.id);
        if (diffX < 0 && idx < tabsOrder.length - 1) handleOpenTab(tabsOrder[idx + 1]);
        else if (diffX > 0 && idx > 0) handleOpenTab(tabsOrder[idx - 1]);
    }
}

// ================= INVENTARIO: código del grupo (Configurar → Equipo) =================
// La sección Inventario es un componente de Vue (src/inventario/); el código del grupo está en Configurar (src/configurar/).
const esAdminInv = () => !!(currentUser || (auth && auth.currentUser));

// ================= SECCIONES EN VUE =================
// Funciones de esta lógica que usan los componentes (ver src/estado.js)
Object.assign(puente, {
    iniciarSesion: (destino) => {
        if (!auth || !db) { showAlert('No disponible', 'La administración del inventario necesita la conexión con Firebase.', true); return; }
        if (esAdminInv()) return;
        pendingAfterLogin = destino;
        document.getElementById('admin-pass-input').value = '';
        document.getElementById('admin-pass-error').classList.add('hidden');
        document.getElementById('password-modal').classList.add('open');
        document.getElementById('admin-email-input').focus();
    },
    cerrarSesion: () => window.logoutAdmin(),
    miembros: () => estado.equipo.miembros || [],
    pushActivo: () => pushActivo(),
    pushIdGuardado: () => pushIdGuardado(),
    activarNotificaciones: () => alternarNotificaciones(),
    guardarConfig
});
montarInventario();
montarConfigurar();
montarSemana();
montarSecciones();
montarAportes();
montarCampana();

// Inicializar (después de montar las secciones, porque la app puede abrir la programación de inmediato)
vigilarVersion();
iniciarNotificaciones();
initApp();
