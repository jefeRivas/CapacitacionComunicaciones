// Avisos manuales desde Configurar: felicitación de cumpleaños y notificación de un evento.
import { auth } from '../firebase.ts';
import { estado } from '../estado.ts';
import { showAlert } from '../ui/alerta.ts';
import { joinEs } from '../util/texto.ts';
import { stable } from '../util/estable.ts';
import { inicioEvento } from '../programacion/eventos.ts';
import type { User } from 'firebase/auth';
import type { CumpleDelDia, Evento } from '../tipos.ts';

// Sesión del administrador (o null, con un aviso).
function sesion() {
    const u = auth && auth.currentUser;
    if (!u) showAlert('Sesión requerida', 'Inicia sesión como administrador para enviar notificaciones.', true);
    return u || null;
}
// Envía a /api/notify con la sesión del administrador.
async function enviar(u: User, cuerpo: Record<string, unknown>) {
    const r = await fetch('/api/notify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + await u.getIdToken() },
        body: JSON.stringify(cuerpo)
    });
    return { r, j: await r.json().catch(() => ({})) };
}

// Felicitación de cumpleaños de HOY (automática a las 11:00 a. m.; también manual con el botón).
// ocupado(): marca el botón como "Enviando…" mientras se envía.
export async function felicitarAhora(cumpleaneros: Pick<CumpleDelDia, 'id' | 'nombre'>[], ocupado: () => () => void): Promise<void> {

    const nombres = joinEs(cumpleaneros.map(c => c.nombre));
    if (!confirm(`¿Enviar ahora a todo el equipo la felicitación de cumpleaños de ${nombres}?`)) return;
    const u = sesion(); if (!u) return;
    const fin = ocupado();
    try {
        const { r, j } = await enviar(u, { tipo: 'cumple', miembros: cumpleaneros.map(c => ({ id: c.id, nombre: c.nombre })) });
        if (r.ok) showAlert('🎂 Felicitación enviada', j.enviados ? `Se envió la felicitación de ${nombres} a ${j.enviados} dispositivo(s). Ya no se enviará otra vez automáticamente hoy.` : 'Aún no hay dispositivos con las notificaciones activadas.');
        else showAlert('No se pudo enviar', j.error || ('Error ' + r.status), true);
    } catch (e) { showAlert('No se pudo enviar', 'Sin conexión con el servidor. Revisa tu internet e inténtalo de nuevo.', true); }
    finally { fin(); }
}

// Aviso manual de un evento (botón "Enviar notificación ahora" en Configurar → Eventos)
export async function enviarAvisoEvento(e: Evento, ocupado: () => () => void): Promise<void> {
    const ev = { id: e.id, titulo: (e.titulo || '').trim(), fecha: e.fecha || '', hora: e.hora || '', descripcion: (e.descripcion || '').trim() };
    const t = inicioEvento(ev);
    if (!ev.titulo || !Number.isFinite(t)) { showAlert('Falta información', 'Para enviar la notificación, el evento necesita nombre, fecha y hora.', true); return; }
    if (t <= Date.now()) { showAlert('Evento pasado', 'Este evento ya empezó o ya pasó; no se envía la notificación.', true); return; }
    if (!confirm('¿Enviar ahora una notificación del evento «' + ev.titulo + '» a todo el equipo?')) return;
    const u = sesion(); if (!u) return;
    const fin = ocupado();
    try {
        const { r, j } = await enviar(u, { tipo: 'evento', evento: ev });
        const guardado = (estado.semana.eventos || []).some(x => x.id === ev.id && stable({ titulo: x.titulo, fecha: x.fecha, hora: x.hora, descripcion: x.descripcion || '' }) === stable({ titulo: ev.titulo, fecha: ev.fecha, hora: ev.hora, descripcion: ev.descripcion }));
        const nota = guardado ? '' : '\n\nRecuerda tocar «Guardar Cambios» para que el equipo también vea el evento en la app.';
        if (r.ok) showAlert('Notificación enviada', (j.enviados ? `🔔 Se envió el aviso de «${ev.titulo}» a ${j.enviados} dispositivo(s).` : '🔔 Aún no hay dispositivos con las notificaciones activadas.') + nota);
        else showAlert('No se pudo enviar', j.error || ('Error ' + r.status), true);
    } catch (err) {
        showAlert('No se pudo enviar', 'Sin conexión con el servidor. Revisa tu internet e inténtalo de nuevo.', true);
    } finally { fin(); }
}
