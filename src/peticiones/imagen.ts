// Imagen de las peticiones para compartir por WhatsApp (letra grande, fácil de leer desde el altar).
import { IMG_FONT, wrapLines, rrPath } from '../util/lienzo.ts';
import { apHeader, apFooter } from '../aportes/imagenes.ts';
import { SECCIONES } from './formato.ts';
import type { Peticiones } from '../tipos.ts';

type Ctx = CanvasRenderingContext2D;
const COLOR: Record<string, string> = { saludos: '#0369a1', peticiones: '#7c3aed', anuncios: '#c2410c' };

export function renderPeticiones(ctx: Ctx, W: number, H: number, d: Peticiones & { titulo: string }): number {
    const PAD = 40, innerW = W - PAD * 2, X = PAD + 36, maxW = innerW - 36 - 50;
    ctx.fillStyle = '#fff7ed'; ctx.fillRect(0, 0, W, H || 9000); ctx.textBaseline = 'alphabetic';
    let y = apHeader(ctx, W, PAD, d.titulo);
    SECCIONES.filter(s => d[s.k].length).forEach(s => {
        ctx.font = `700 30px ${IMG_FONT}`;
        const items = d[s.k].map(x => wrapLines(ctx, x.texto, maxW - 30));
        const alto = 34 + 46 + items.reduce((t, l) => t + l.length * 40 + 14, 0) + 20;
        ctx.fillStyle = '#ffffff'; rrPath(ctx, PAD, y, innerW, alto, 24); ctx.fill();
        ctx.strokeStyle = '#fed7aa'; ctx.lineWidth = 2; ctx.stroke();
        ctx.fillStyle = COLOR[s.k]; rrPath(ctx, PAD, y, 12, alto, 6); ctx.fill();
        let ly = y + 34 + 18;
        ctx.textAlign = 'left'; ctx.fillStyle = COLOR[s.k]; ctx.font = `800 34px ${IMG_FONT}`; ctx.fillText(s.t, X, ly);
        ly += 46;
        ctx.font = `700 30px ${IMG_FONT}`;
        items.forEach(lineas => {
            ctx.fillStyle = COLOR[s.k]; ctx.beginPath(); ctx.arc(X + 8, ly - 10, 6, 0, Math.PI * 2); ctx.fill();
            ctx.fillStyle = '#1e293b';
            lineas.forEach(l => { ctx.fillText(l, X + 30, ly); ly += 40; });
            ly += 14;
        });
        y += alto + 24;
    });
    return apFooter(ctx, W, y);
}
