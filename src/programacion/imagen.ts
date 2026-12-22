// Imagen de la programación (para descargar o compartir por WhatsApp).
// Se dibuja directamente en un canvas (sin librerías externas) para que la imagen
// siempre salga igual en cualquier celular o computador.
import { estado } from '../estado.ts';
import { IMG_FONT, wrapLines, rrPath, prepararMarca, encabezadoMarca } from '../util/lienzo.ts';
import { fechaLarga } from '../util/fechas.ts';
import { cumpleanosAMostrar } from './cumpleanos.ts';
import { fmtEvento, eventoDia, eventoHora, eventosProximos } from './eventos.ts';
// Dibuja la programación y devuelve la altura total usada. H solo se usa para pintar el fondo.
function renderScheduleImage(ctx: CanvasRenderingContext2D, W: number, H?: number): number {
    const PAD = 40;
    ctx.fillStyle = '#eef7fb';
    ctx.fillRect(0, 0, W, H || 4000);
    ctx.textBaseline = 'alphabetic';

    // ---- Encabezado ----
    const innerW = W - PAD * 2;
    ctx.font = `700 32px ${IMG_FONT}`;
    const titleLines = wrapLines(ctx, estado.semana.titulo || 'Programación', innerW - 64);
    const headH = 40 + 22 + 60 + titleLines.length * 42 + 28;
    let y = PAD;
    encabezadoMarca(ctx, PAD, y, innerW, headH);
    ctx.fillStyle = '#eef7fb'; ctx.font = `700 32px ${IMG_FONT}`;
    titleLines.forEach((l, i) => ctx.fillText(l, PAD + 32, y + 160 + i * 42));
    y += headH + 28;

    // ---- Cumpleaños de la semana ----
    const cumplesImg = cumpleanosAMostrar(estado.equipo.miembros);
    if (cumplesImg.length) {
        const boxH = 28 + 40 + cumplesImg.length * 40 + 16;
        ctx.fillStyle = '#fdf2f8'; rrPath(ctx, PAD, y, innerW, boxH, 24); ctx.fill();
        ctx.strokeStyle = '#fbcfe8'; ctx.lineWidth = 2; rrPath(ctx, PAD, y, innerW, boxH, 24); ctx.stroke();
        ctx.textAlign = 'left'; ctx.fillStyle = '#be185d'; ctx.font = `800 28px ${IMG_FONT}`;
        ctx.fillText('🎂 ¡Cumpleaños esta semana!', PAD + 28, y + 52);
        cumplesImg.forEach((c, i) => {
            const ly = y + 52 + 44 + i * 40;
            ctx.fillStyle = '#1e293b'; ctx.font = `800 25px ${IMG_FONT}`;
            ctx.fillText('🎉 ' + c.nombre, PAD + 28, ly);
            const w = ctx.measureText('🎉 ' + c.nombre + '  ').width;
            ctx.fillStyle = '#be185d'; ctx.font = `700 24px ${IMG_FONT}`;
            ctx.fillText('— ' + fechaLarga(c.fecha), PAD + 28 + w, ly);
        });
        y += boxH + 28;
    }

    // ---- Tabla ----
    const cols = estado.semana.dias.map((d, i) => ({ d, i })).filter(c => (c.d || '').trim());
    const firstW = 250, colW = (innerW - firstW) / Math.max(cols.length, 1);
    const rows = estado.semana.roles.map(r => {
        let size = 26, lines: string[][] = [];
        for (; size >= 20; size -= 3) {
            ctx.font = `700 ${size}px ${IMG_FONT}`;
            lines = cols.map(c => wrapLines(ctx, (r.personas[c.i] || '').trim(), colW - 28));
            if (Math.max(...lines.map(l => l.length)) <= 2) break;
        }
        const maxLines = Math.max(...lines.map(l => l.length));
        return { r, size, lines, h: Math.max(88, maxLines * (size + 8) + 40) };
    });
    const headRowH = 70;
    const tableH = headRowH + rows.reduce((s, r) => s + r.h, 0);
    const tx = PAD;
    ctx.save();
    rrPath(ctx, tx, y, innerW, tableH, 24); ctx.clip();
    ctx.fillStyle = '#ffffff'; ctx.fillRect(tx, y, innerW, tableH);
    ctx.fillStyle = '#d9eef6'; ctx.fillRect(tx, y, innerW, headRowH);
    ctx.fillStyle = '#025683'; ctx.font = `800 24px ${IMG_FONT}`; ctx.textAlign = 'left';
    ctx.fillText('ROL', tx + 28, y + 44);
    ctx.textAlign = 'center';
    cols.forEach((c, k) => {
        const cx = tx + firstW + colW * k + colW / 2;
        ctx.font = `800 26px ${IMG_FONT}`;
        const t = wrapLines(ctx, c.d.toUpperCase(), colW - 20)[0];
        ctx.fillText(t, cx, y + 44);
    });
    let ry = y + headRowH;
    const dotColors: Record<string, string> = { 'Transmisión': '#059669', 'Sonido': '#334155', 'Textos': '#d97706', 'Cámara': '#01669b' };
    rows.forEach((row, idx) => {
        ctx.fillStyle = idx % 2 ? '#eef7fb' : '#ffffff'; ctx.fillRect(tx, ry, innerW, row.h);
        ctx.strokeStyle = '#b3dfee'; ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.moveTo(tx, ry); ctx.lineTo(tx + innerW, ry); ctx.stroke();
        ctx.fillStyle = dotColors[row.r.rol] || '#0278b0';
        ctx.beginPath(); ctx.arc(tx + 38, ry + row.h / 2, 9, 0, Math.PI * 2); ctx.fill();
        ctx.textAlign = 'left'; ctx.fillStyle = '#043f63'; ctx.font = `800 26px ${IMG_FONT}`;
        ctx.fillText(row.r.rol, tx + 60, ry + row.h / 2 + 9);
        ctx.textAlign = 'center';
        row.lines.forEach((lines, k) => {
            const cx = tx + firstW + colW * k + colW / 2;
            const empty = !lines.join('').trim();
            ctx.font = `700 ${row.size}px ${IMG_FONT}`;
            ctx.fillStyle = empty ? '#cbd5e1' : '#334155';
            const show = empty ? ['—'] : lines;
            const lh = row.size + 8, startY = ry + row.h / 2 - ((show.length - 1) * lh) / 2 + row.size * 0.35;
            show.forEach((l, li) => ctx.fillText(l, cx, startY + li * lh));
        });
        ry += row.h; // avanzar a la siguiente fila (antes todas se dibujaban en la misma posición)
    });
    ctx.restore();
    ctx.strokeStyle = '#7fcae3'; ctx.lineWidth = 2; rrPath(ctx, tx, y, innerW, tableH, 24); ctx.stroke();
    ctx.strokeStyle = '#b3dfee'; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.moveTo(tx + firstW, y + headRowH); ctx.lineTo(tx + firstW, y + tableH); ctx.stroke();
    y += tableH + 28;

    // ---- Eventos ----
    const evs = eventosProximos(estado.semana.eventos);
    if (evs.length) {
        ctx.textAlign = 'left';
        const textW = innerW - 56 - 120;
        const items = evs.map(e => {
            ctx.font = `800 26px ${IMG_FONT}`; const tl = wrapLines(ctx, e.titulo, textW);
            ctx.font = `600 22px ${IMG_FONT}`; const dl = String(e.descripcion || '').trim() ? wrapLines(ctx, String(e.descripcion).trim().replace(/\s+/g, ' '), textW) : [];
            return { e, tl, dl, h: Math.max(96, 22 + tl.length * 34 + 32 + dl.length * 30 + 18) };
        });
        const boxH = 28 + 40 + items.reduce((s, it) => s + it.h + 12, 0) + 8;
        ctx.fillStyle = '#eef7fb'; rrPath(ctx, PAD, y, innerW, boxH, 24); ctx.fill();
        ctx.strokeStyle = '#b3dfee'; ctx.lineWidth = 2; rrPath(ctx, PAD, y, innerW, boxH, 24); ctx.stroke();
        ctx.fillStyle = '#043f63'; ctx.font = `800 28px ${IMG_FONT}`;
        ctx.fillText('Eventos', PAD + 28, y + 52);
        let ey = y + 52 + 24;
        items.forEach(({ e, tl, dl, h }) => {
            const bx = PAD + 28;
            ctx.fillStyle = '#d9eef6'; rrPath(ctx, bx, ey, 84, 84, 16); ctx.fill();
            ctx.fillStyle = '#025683'; ctx.textAlign = 'center';
            ctx.font = `800 18px ${IMG_FONT}`; ctx.fillText(fmtEvento(e.t, { month: 'short' }).replace('.', '').toUpperCase(), bx + 42, ey + 30);
            ctx.font = `800 36px ${IMG_FONT}`; ctx.fillText(fmtEvento(e.t, { day: 'numeric' }), bx + 42, ey + 70);
            ctx.textAlign = 'left';
            const tx2 = bx + 84 + 24; let ly = ey + 28;
            ctx.fillStyle = '#1e293b'; ctx.font = `800 26px ${IMG_FONT}`;
            tl.forEach(l => { ctx.fillText(l, tx2, ly); ly += 34; });
            ctx.fillStyle = '#025683'; ctx.font = `700 22px ${IMG_FONT}`;
            ctx.fillText(eventoDia(e.t) + ' · ' + eventoHora(e.t), tx2, ly); ly += 32;
            ctx.fillStyle = '#475569'; ctx.font = `600 22px ${IMG_FONT}`;
            dl.forEach(l => { ctx.fillText(l, tx2, ly); ly += 30; });
            ey += h + 12;
        });
        y += boxH + 28;
    }

    // ---- Notas ----
    const notas = (estado.semana.notas || []).filter(n => (n.texto || '').trim());
    if (notas.length) {
        ctx.textAlign = 'left'; ctx.font = `600 24px ${IMG_FONT}`;
        const textW = innerW - 56 - 44;
        const blocks = notas.map(n => wrapLines(ctx, n.texto.trim(), textW));
        const boxH = 28 + 40 + blocks.reduce((s, b) => s + b.length * 34 + 16, 0) + 12;
        ctx.fillStyle = '#fffbeb'; rrPath(ctx, PAD, y, innerW, boxH, 24); ctx.fill();
        ctx.strokeStyle = '#fde68a'; ctx.lineWidth = 2; rrPath(ctx, PAD, y, innerW, boxH, 24); ctx.stroke();
        ctx.fillStyle = '#78350f'; ctx.font = `800 28px ${IMG_FONT}`;
        ctx.fillText('Tener en cuenta', PAD + 28, y + 52);
        let ny = y + 52 + 22;
        blocks.forEach((lines, bi) => {
            ctx.fillStyle = notas[bi].conIcono ? '#f59e0b' : '#fcd34d';
            ctx.beginPath(); ctx.arc(PAD + 40, ny + 16, 7, 0, Math.PI * 2); ctx.fill();
            ctx.fillStyle = '#334155'; ctx.font = `600 24px ${IMG_FONT}`;
            lines.forEach((l, li) => ctx.fillText(l, PAD + 28 + 44, ny + 24 + li * 34));
            ny += lines.length * 34 + 16;
        });
        y += boxH + 28;
    }

    // ---- Pie ----
    ctx.textAlign = 'center'; ctx.fillStyle = '#025683'; ctx.font = `700 20px ${IMG_FONT}`;
    ctx.fillText('Equipo de Comunicaciones · Haciéndolo todo con excelencia', W / 2, y + 22);
    return y + 22 + PAD;
}

export async function buildScheduleBlob(): Promise<Blob | null> {
    await prepararMarca();
    const W = 1080, S = 2;
    const H = renderScheduleImage(document.createElement('canvas').getContext('2d')!, W);
    const c = document.createElement('canvas');
    c.width = W * S; c.height = Math.ceil(H * S);
    const ctx = c.getContext('2d')!;
    ctx.scale(S, S);
    renderScheduleImage(ctx, W, H);
    return await new Promise<Blob | null>(res => c.toBlob(res, 'image/png'));

}

export function scheduleFileName(): string {
    const slug = String(estado.semana.titulo || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
    return (slug || 'programacion-comunicaciones') + '.png';
}
