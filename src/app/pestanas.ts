// Pestañas (menú superior, menú inferior del celular y hoja "Más") y cambio de pestaña deslizando el dedo.
import { porId } from '../ui/dom.ts';
import { panelConfig } from '../configurar/panel.ts';
const tabsOrder = ['inicio', 'camaras', 'textos', 'transmision', 'sonido', 'esquema', 'checklist', 'problemas', 'inventario', 'evaluacion'];
export function handleOpenTab(tabId: string): void {
    if (!panelConfig.salir()) return;   // desde Configurar se vuelve a la app (si hay cambios sin guardar, pregunta antes)
    if (document.body.classList.contains('en-aportes')) window.closeAportes();   // desde Aportes se vuelve a la app
    document.querySelectorAll('.tab-content').forEach(el => el.classList.remove('active'));
    document.querySelectorAll<HTMLElement>('.tab-btn').forEach(btn => {
        btn.classList.remove('active', 'text-marca-600', 'border-marca-500', 'text-emerald-700', 'border-emerald-500');
        btn.dataset.target === 'evaluacion' ? btn.classList.add('text-emerald-600', 'border-transparent') : btn.classList.add('text-slate-500', 'border-transparent');
    });

    porId(tabId).classList.add('active');
    const activeBtn = document.querySelector<HTMLElement>(`.tab-btn[data-target="${tabId}"]`);
    if(activeBtn) {
        if(tabId === 'evaluacion') { activeBtn.classList.remove('text-emerald-600', 'border-transparent'); activeBtn.classList.add('active', 'text-emerald-700', 'border-emerald-500'); }
        else { activeBtn.classList.remove('text-slate-500', 'border-transparent'); activeBtn.classList.add('active', 'text-marca-600', 'border-marca-500'); }
        activeBtn.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'center' });
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
    // Menú inferior y hoja "Más" (móvil)
    const BN_MAIN = ['inicio', 'camaras', 'checklist', 'problemas'];
    document.querySelectorAll<HTMLElement>('.bn-btn').forEach(b => {
        const t = b.dataset.target;
        b.classList.toggle('active', t === 'more' ? !BN_MAIN.includes(tabId) : t === tabId);
    });
    document.querySelectorAll<HTMLElement>('.more-tile').forEach(b => b.classList.toggle('active', b.dataset.target === tabId));
}

export function registrarPestanas() {
    window.openTab = (t) => handleOpenTab(t);
    window.openMore = () => { porId('more-sheet').classList.add('open'); document.body.classList.add('overflow-hidden'); };
    window.closeMore = () => { porId('more-sheet').classList.remove('open'); document.body.classList.remove('overflow-hidden'); };
    porId('swipe-area').addEventListener('touchstart', e => { swipeBlocked = startsInsideHScroll(e.target as Element); touchstartX = e.changedTouches[0].screenX; touchstartY = e.changedTouches[0].screenY; }, { passive: true });
    porId('swipe-area').addEventListener('touchend', e => { touchendX = e.changedTouches[0].screenX; touchendY = e.changedTouches[0].screenY; if (!swipeBlocked) handleGesture(); }, { passive: true });
}

let touchstartX = 0, touchstartY = 0, touchendX = 0, touchendY = 0, swipeBlocked = false;
// Si el dedo empieza sobre algo que se desplaza de lado (tablas, listas) o un campo de texto, no se cambia de pestaña
function startsInsideHScroll(el: Element | null): boolean {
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
