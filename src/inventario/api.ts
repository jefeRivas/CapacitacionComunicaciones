// Llamadas a /api/inventario (servidor en Vercel). El administrador envía su sesión; los miembros, el código del grupo.
import { auth } from '../firebase.ts';

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- la respuesta depende de la acción
export async function apiInventario(accion: string, datos: Record<string, unknown> = {}, conSesion = false): Promise<any> {
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };

    if (conSesion) {
        const u = auth && auth.currentUser;
        if (!u) throw new Error('Inicia sesión como administrador.');
        headers.Authorization = 'Bearer ' + await u.getIdToken();
    }
    let r;
    try { r = await fetch('/api/inventario', { method: 'POST', headers, body: JSON.stringify({ accion, ...datos }) }); }
    catch (e) { throw new Error('Sin conexión con el servidor. Revisa tu internet e inténtalo de nuevo.'); }
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(j.error || ('Error ' + r.status));
    return j;
}
