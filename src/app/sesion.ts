// Sesión de administrador (Firebase Authentication con correo y contraseña) y las ventanas que la piden:
// Configurar, Aportes y la administración del inventario. Los permisos reales los dan las reglas de Firestore.
import { signInWithEmailAndPassword, signOut } from "https://www.gstatic.com/firebasejs/11.6.1/firebase-auth.js";
import { db, auth, haySesion } from '../firebase.ts';
import { estado, puente } from '../estado.ts';
import { showAlert } from '../ui/alerta.ts';
import { dbDiagnostico } from '../util/diagnostico.ts';
import { dbListo } from './datos.ts';
import { tomarBase } from '../configurar/guardar.ts';
import { panelConfig } from '../configurar/index.ts';
import { panelAportes } from '../aportes/index.ts';
import { porId } from '../ui/dom.ts';

// Qué abrir después de iniciar sesión: 'admin' (Configurar), 'aportes' o 'inventario'
let pendingAfterLogin = 'admin';
function showLoginModal() {
    porId<HTMLInputElement>('admin-pass-input').value = '';
    porId('admin-pass-error').classList.add('hidden');
    porId('password-modal').classList.add('open');
    porId<HTMLInputElement>('admin-email-input').focus();
}

export function registrarSesion() {
    window.openPasswordPrompt = () => {
        pendingAfterLogin = 'admin';
        // Si ya hay sesión iniciada (o no hay Firebase y se trabaja en local), entra directo
        if (estado.usuario || !auth || !db) { window.openAdminModal(); return; }
        porId<HTMLInputElement>('admin-pass-input').value = '';
        porId('admin-pass-error').classList.add('hidden');
        porId('password-modal').classList.add('open');
        porId<HTMLInputElement>('admin-email-input').focus();
    };
    window.closePasswordPrompt = () => porId('password-modal').classList.remove('open');
    window.verifyPassword = async () => {
        const email = porId<HTMLInputElement>('admin-email-input').value.trim();
        const pass = porId<HTMLInputElement>('admin-pass-input').value;
        const errBox = porId('admin-pass-error'), errTxt = porId('admin-pass-error-text'), btn = porId<HTMLButtonElement>('admin-login-btn');
        if (!email || !pass) { errTxt.innerText = 'Escribe el correo y la contraseña.'; errBox.classList.remove('hidden'); return; }
        btn.disabled = true; btn.innerText = 'Ingresando...';
        try {
            await Promise.race([signInWithEmailAndPassword(auth!, email, pass), new Promise((_, rej) => setTimeout(() => rej({ code: 'timeout' }), 20000))]);
            errBox.classList.add('hidden');
            porId<HTMLInputElement>('admin-pass-input').value = '';
            window.closePasswordPrompt();
            if (pendingAfterLogin === 'aportes') window.openAportes(); else if (pendingAfterLogin === 'inventario') { /* el inventario se actualiza solo con la sesión */ } else window.openAdminModal();
        } catch (e) {
            const msgs: Record<string, string> = {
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
            const code = (e as { code?: string }).code;
            errTxt.innerText = msgs[code || ''] || 'No se pudo iniciar sesión (' + (code || 'error') + ').';
            errBox.classList.remove('hidden');
        } finally { btn.disabled = false; btn.innerText = 'Ingresar'; }
    };
    window.logoutAdmin = async () => { if (!panelConfig.salir()) return; try { await signOut(auth!); } catch (e) { /* ya no había sesión */ } window.closeAportes(); panelAportes.detener(); };
    window.openAdminModal = () => {
        if (panelConfig.abierta()) { window.scrollTo(0, 0); return; }   // ya está abierta: no se recarga, para no perder lo que se está editando
        if (auth && db && !dbListo()) { showAlert('Aún no llegan los datos guardados', 'Configurar no se abre hasta que lleguen los datos reales de la base de datos; así se evita sobrescribir lo que ya tienes guardado. ' + dbDiagnostico(estado.dbError), true); return; }
        if (document.body.classList.contains('en-aportes')) window.closeAportes();
        tomarBase();
        panelConfig.abrir();
    };
    window.closeAdminModal = () => panelConfig.cerrar();

    // Aportes: solo con sesión de administrador
    window.openAportes = () => {
        if (!auth || !db) { showAlert('Módulo no disponible', 'El módulo de aportes necesita la conexión con Firebase y el inicio de sesión de administrador.', true); return; }
        if (!(estado.usuario || auth.currentUser)) { pendingAfterLogin = 'aportes'; showLoginModal(); return; }
        if (!panelConfig.salir()) return;   // desde Configurar: si hay cambios sin guardar, pregunta antes
        panelAportes.abrir();
    };
    window.closeAportes = () => panelAportes.cerrar();

    // Inicio de sesión pedido desde la sección Inventario
    puente.iniciarSesion = (destino: string) => {
            if (!auth || !db) { showAlert('No disponible', 'La administración del inventario necesita la conexión con Firebase.', true); return; }
            if (haySesion(estado.usuario)) return;
            pendingAfterLogin = destino;
            porId<HTMLInputElement>('admin-pass-input').value = '';
            porId('admin-pass-error').classList.add('hidden');
            porId('password-modal').classList.add('open');
            porId<HTMLInputElement>('admin-email-input').focus();
        };
    puente.cerrarSesion = () => window.logoutAdmin();
}
