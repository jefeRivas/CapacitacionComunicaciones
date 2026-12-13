// Llamadas a /api/peticiones (servidor en Vercel). Todas llevan el código del grupo.
import type { Peticiones } from '../tipos.ts';

export class ErrorPeticiones extends Error { status = 0; }

export async function apiPeticiones(accion: string, codigo: string, datos: Record<string, unknown> = {}): Promise<Peticiones> {
    let r: Response;
    try { r = await fetch('/api/peticiones', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ accion, codigo, ...datos }) }); }
    catch (e) { const err = new ErrorPeticiones('Sin conexión con el servidor. Revisa tu internet e inténtalo de nuevo.'); throw err; }
    const j = await r.json().catch(() => ({}));
    if (!r.ok) { const err = new ErrorPeticiones(j.error || ('Error ' + r.status)); err.status = r.status; throw err; }
    return j.datos as Peticiones;
}
