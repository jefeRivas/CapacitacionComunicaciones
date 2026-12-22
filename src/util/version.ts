// Versión de la app: evita que una copia vieja (abierta desde antes de una actualización) guarde y borre datos nuevos.
let versionCargada: string | null = null;
async function versionPublicada(): Promise<string> {
    if (location.protocol !== 'https:' && location.hostname !== 'localhost') return '';
    try { const r = await fetch('/api/version', { cache: 'no-store' }); if (!r.ok) return ''; return String(((await r.json()) || {}).version || ''); }
    catch (e) { return ''; }
}
export async function hayVersionNueva(): Promise<boolean> {

    if (!versionCargada) return false;             // sin referencia (o sin conexión): no se bloquea nada
    const v = await versionPublicada();
    return !!v && v !== versionCargada;
}
export function vigilarVersion() {
    versionPublicada().then(v => { versionCargada = v; });
    // Al volver a la app después de tenerla en segundo plano: si hay versión nueva y no se está editando nada, se recarga sola
    document.addEventListener('visibilitychange', async () => {
        if (document.visibilityState !== 'visible') return;
        if (!(await hayVersionNueva())) return;
        const editando = document.body.classList.contains('en-aportes') || document.body.classList.contains('en-configurar') || [...document.querySelectorAll('.modal-overlay.open')].some(m => m.id !== 'weekly-modal' && m.id !== 'more-sheet');
        if (!editando) location.reload();
    });
}
