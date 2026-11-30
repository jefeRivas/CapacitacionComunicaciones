// Notificaciones push. Cada persona activa los avisos desde el botón de la campana. Su dispositivo queda registrado en
// Firebase (artifacts/{appId}/public/data/dispositivos) y, cuando el administrador guarda un cambio en la programación,
// el servidor (/api/notify en Vercel) envía la notificación a todos los dispositivos registrados.
import { doc, setDoc, deleteDoc } from "https://www.gstatic.com/firebasejs/11.6.1/firebase-firestore.js";
import { app, db, auth } from '../firebase.ts';
import { appId } from '../config.ts';
import { estado } from '../estado.ts';
import { showAlert } from '../ui/alerta.ts';
import { porId } from '../ui/dom.ts';

const PUSH_ID_KEY = 'push_dispositivo_id';
export const esIOS = /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
export const esInstalada = () => window.matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
export const pushSoportado = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
export const pushIdGuardado = () => { try { return localStorage.getItem(PUSH_ID_KEY) || ''; } catch (e) { return ''; } };
export const pushActivo = () => pushSoportado() && Notification.permission === 'granted' && !!pushIdGuardado();
// Avisa a la pantalla (campana, inventario) que cambió el estado de las notificaciones de este dispositivo
const avisarCambio = () => { estado.pushCambio++; };

let messagingMod: typeof import('firebase/messaging') | null = null;
async function pushMessaging() {
    if (!messagingMod) messagingMod = await import("https://www.gstatic.com/firebasejs/11.6.1/firebase-messaging.js");
    if (!(await messagingMod.isSupported())) throw new Error('no-soportado');
    return { m: messagingMod, messaging: messagingMod.getMessaging(app!) };
}
async function pushIdDe(token: string): Promise<string> {
    const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(token));
    return Array.from(new Uint8Array(buf)).map(b => b.toString(16).padStart(2, '0')).join('').slice(0, 40);
}
async function pushRegistrar() {
    const { m, messaging } = await pushMessaging();
    await navigator.serviceWorker.register('/sw.js', { scope: '/' });
    const reg = await navigator.serviceWorker.ready;
    const token = await m.getToken(messaging, { vapidKey: estado.pushVapid, serviceWorkerRegistration: reg });
    if (!token) throw new Error('sin-token');
    const id = await pushIdDe(token);
    const anterior = pushIdGuardado();
    await setDoc(doc(db!, 'artifacts', appId, 'public', 'data', 'dispositivos', id), {
        token, plataforma: esIOS ? 'ios' : (/android/i.test(navigator.userAgent) ? 'android' : 'otro'), actualizado: Date.now()
    });
    if (anterior && anterior !== id) deleteDoc(doc(db!, 'artifacts', appId, 'public', 'data', 'dispositivos', anterior)).catch(() => {});
    try { localStorage.setItem(PUSH_ID_KEY, id); } catch (e) { /* sin almacenamiento */ }
}

// Botón de la campana: activa o desactiva las notificaciones en este dispositivo
export async function alternarNotificaciones() {
    if (esIOS && !pushSoportado()) {
        showAlert('Instala la app primero', 'En iPhone las notificaciones solo funcionan con la app instalada (iOS 16.4 o superior). Toca el botón Compartir de Safari → «Agregar a pantalla de inicio», abre la app desde ese ícono y vuelve a tocar la campana.', true);
        return;
    }
    if (!pushSoportado()) { showAlert('No disponible', 'Este navegador no permite notificaciones. Prueba con Chrome (Android) o con la app instalada en iPhone.', true); return; }
    if (pushActivo()) {
        if (!confirm('¿Desactivar las notificaciones en este dispositivo?')) return;
        try {
            const { m, messaging } = await pushMessaging();
            await m.deleteToken(messaging).catch(() => {});
            await deleteDoc(doc(db!, 'artifacts', appId, 'public', 'data', 'dispositivos', pushIdGuardado())).catch(() => {});
        } catch (e) { console.warn(e); }
        try { localStorage.removeItem(PUSH_ID_KEY); } catch (e) { /* sin almacenamiento */ }
        avisarCambio();
        showAlert('Notificaciones desactivadas', 'Ya no recibirás avisos en este dispositivo. Puedes volver a activarlas cuando quieras con la campana.');
        return;
    }
    if (Notification.permission === 'denied') {
        showAlert('Notificaciones bloqueadas', 'Las bloqueaste para esta app. Actívalas en los ajustes del teléfono (o del sitio en el navegador) y vuelve a tocar la campana.', true);
        return;
    }
    const permiso = await Notification.requestPermission();
    if (permiso !== 'granted') { showAlert('Sin permiso', 'No se activaron las notificaciones porque no se dio el permiso.', true); return; }
    try {
        await pushRegistrar();
        avisarCambio();
        showAlert('¡Notificaciones activadas!', 'Te avisaremos en este dispositivo cada vez que se actualice la programación.');
    } catch (e) {
        console.error('Error activando notificaciones', e);
        const err = e as { code?: string; message?: string } | null;
        const code = (err && (err.code || err.message)) || '';
        showAlert('No se pudieron activar', /permission-denied/.test(code)
            ? 'Firebase no permitió registrar este dispositivo. Falta la regla de Firestore para «dispositivos».'
            : 'Revisa tu conexión a internet e inténtalo de nuevo.', true);
    }
}

// Aviso al equipo cuando el administrador guarda un cambio en la programación (el resultado se agrega al mensaje de "Guardado")
export async function notificarProgramacion(titulo: string): Promise<void> {
    const extra = (txt: string) => {
        const msg = porId('alert-msg');
        if (msg && porId('alert-modal').classList.contains('open')) msg.innerText += '\n\n' + txt;
    };
    try {
        const u = auth && auth.currentUser; if (!u) return;
        const r = await fetch('/api/notify', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + await u.getIdToken() },
            body: JSON.stringify({ titulo: titulo || '' })
        });
        const j = await r.json().catch(() => ({}));
        if (r.ok) extra(j.enviados ? `🔔 Se envió un aviso a ${j.enviados} dispositivo(s).` : '🔔 Aún no hay dispositivos con las notificaciones activadas.');
        else extra('⚠️ No se pudo enviar el aviso: ' + (j.error || ('error ' + r.status)));
    } catch (e) { console.warn('Aviso no enviado', e); extra('⚠️ No se pudo enviar el aviso (sin conexión con el servidor).'); }
}

// Respaldo de los recordatorios automáticos: cada vez que alguien abre la app (como mucho cada 5 minutos por
// dispositivo) se pide al servidor que envíe los recordatorios pendientes. Es seguro: nunca se envían dos veces.
const REVISION_KEY = 'recordatorios_ultima_revision';
function revisarRecordatorios() {
    if (!estado.pushVapid || document.visibilityState === 'hidden') return;
    let ultima = 0; try { ultima = +(localStorage.getItem(REVISION_KEY) || 0) || 0; } catch (e) { /* sin almacenamiento */ }
    if (Date.now() - ultima < 5 * 60 * 1000) return;
    try { localStorage.setItem(REVISION_KEY, String(Date.now())); } catch (e) { /* sin almacenamiento */ }
    fetch('/api/recordatorios', { method: 'POST', keepalive: true }).catch(() => {});
}

export async function iniciarNotificaciones() {
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') revisarRecordatorios(); });
    // Al tocar una notificación se abre la programación (o el inventario)
    if ('serviceWorker' in navigator) navigator.serviceWorker.addEventListener('message', (ev) => {
        if (!ev.data) return;
        if (ev.data.tipo === 'abrir-inventario') { window.closeWeekly && window.closeWeekly(); window.openTab('inventario'); }
        else if (ev.data.tipo === 'abrir-programacion' && window.openWeekly) window.openWeekly();
    });
    if (location.protocol !== 'https:' && location.hostname !== 'localhost') return;
    let vapid = '';
    try {
        const r = await fetch('/api/push-config', { cache: 'no-store' });
        if (r.ok) vapid = String(((await r.json()) || {}).vapidKey || '');
    } catch (e) { vapid = ''; }
    estado.pushVapid = vapid;
    avisarCambio();
    revisarRecordatorios();
    // Si ya estaban activadas, se renueva el registro en silencio (los tokens pueden cambiar con el tiempo)
    if (vapid && db && pushActivo()) pushRegistrar().then(avisarCambio).catch(e => console.warn('No se renovó el registro de avisos', e));
}
