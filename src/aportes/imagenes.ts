// Imágenes de aportes: comprobante / certificado, reporte general y recaudo por quien recibió.
import { MESES } from '../util/fechas.ts';
import { joinEs } from '../util/texto.ts';
import { IMG_FONT, wrapLines, rrPath, triggerDownload } from '../util/lienzo.ts';
import { fmtMoney, apFechaTxt, apFechaImg } from './calculo.ts';

// Datos de cada imagen
export interface DatosCert {
    tipo: 'abono' | 'estado'; anio: number; nombre: string; fecha: string; saldo: number; total?: number;
    n?: number; monto?: number; antes?: number; despues?: number; cubiertos?: number[]; recibio?: string; anulado?: boolean;   // comprobante de abono
    ultimo?: number;                                                                                                          // certificado de estado
}
export interface DatosReporte { anio: number; filas: { nombre: string; ultimo: string; total: number }[]; totalGeneral: number; fecha: string }
export interface ItemRecaudo { fecha: string; hermano: string; monto: number; anulado: boolean; num?: number }
export interface DatosRecaudo { anio: number; todos: string[]; grupos: { nombre: string; total: number; n: number; items: ItemRecaudo[] }[]; totalGeneral: number; fecha: string }
type Ctx = CanvasRenderingContext2D;

// ---- Imágenes: certificado y reporte ----
export function apFit(ctx: Ctx, text: unknown, maxW: number): string {
    let t = String(text || '');
    if (ctx.measureText(t).width <= maxW) return t;
    while (t.length > 1 && ctx.measureText(t + '…').width > maxW) t = t.slice(0, -1);
    return t + '…';
}
export function apHeader(ctx: Ctx, W: number, y: number, sub: string): number {
    const PAD = 40, innerW = W - PAD * 2, headH = 200;
    const grad = ctx.createLinearGradient(PAD, 0, W - PAD, 0); grad.addColorStop(0, '#ea580c'); grad.addColorStop(1, '#f97316');
    ctx.textAlign = 'left'; ctx.fillStyle = grad; rrPath(ctx, PAD, y, innerW, headH, 28); ctx.fill();
    ctx.fillStyle = '#ffedd5'; ctx.font = `800 20px ${IMG_FONT}`; ctx.fillText('MMM BOSTON MEDELLÍN', PAD + 32, y + 52);
    ctx.fillStyle = '#ffffff'; ctx.font = `800 54px ${IMG_FONT}`; ctx.fillText('Comunicaciones', PAD + 32, y + 112);
    ctx.fillStyle = '#fff7ed'; ctx.font = `700 30px ${IMG_FONT}`; ctx.fillText(sub, PAD + 32, y + 160);
    return y + headH + 28;
}
export function apFooter(ctx: Ctx, W: number, y: number): number {
    ctx.textAlign = 'center'; ctx.fillStyle = '#c2410c'; ctx.font = `700 20px ${IMG_FONT}`;
    ctx.fillText('Equipo de Comunicaciones · Haciéndolo todo con excelencia', W / 2, y + 22);
    ctx.textAlign = 'left';
    return y + 22 + 40;
}
export function renderCertImage(ctx: Ctx, W: number, H: number, d: DatosCert): number {
    const PAD = 40, innerW = W - PAD * 2;
    ctx.fillStyle = '#fff7ed'; ctx.fillRect(0, 0, W, H || 4000); ctx.textBaseline = 'alphabetic';
    let y = apHeader(ctx, W, PAD, d.tipo === 'abono' ? `Comprobante de abono · N° ${String(d.n).padStart(4, '0')}` : 'Certificado de aportes');
    const mes = (i: number | undefined) => (i as number) < 0 ? null : `${MESES[i as number]} ${d.anio}`;
    const rows: { label: string; value: string | undefined; big?: boolean }[] = [{ label: 'Hermano', value: d.nombre }];
    if (d.tipo === 'abono') {
        rows.push({ label: 'Valor abonado', value: fmtMoney(d.monto), big: true });
        rows.push({ label: 'Iba al día hasta', value: mes(d.antes) || 'Sin meses pagados' });
        rows.push({ label: 'Con este abono llegó hasta', value: mes(d.despues) || 'Aún sin un mes completo' });
        rows.push({ label: 'Meses cubiertos', value: d.cubiertos!.length ? joinEs(d.cubiertos!.map(i => MESES[i])) : 'Ninguno (queda como saldo a favor)' });
        if (d.saldo) rows.push({ label: 'Saldo a favor', value: fmtMoney(d.saldo) });
        rows.push({ label: `Total aportado en ${d.anio}`, value: fmtMoney(d.total) });
        rows.push({ label: 'Recibido por', value: d.recibio });
    } else {
        rows.push({ label: `Total aportado en ${d.anio}`, value: fmtMoney(d.total), big: true });
        rows.push({ label: 'Último mes pagado', value: mes(d.ultimo) || 'Ninguno' });
        if (d.saldo) rows.push({ label: 'Saldo a favor', value: fmtMoney(d.saldo) });
    }
    rows.push({ label: 'Fecha y hora', value: apFechaTxt(d.fecha) });
    const LX = PAD + 40, maxW = innerW - 80;
    const laid = rows.map(r => {
        const fs = r.big ? 54 : 30, lh = r.big ? 62 : 40;
        ctx.font = `800 ${fs}px ${IMG_FONT}`;
        const lines = wrapLines(ctx, r.value, maxW);
        return Object.assign({}, r, { fs, lh, lines, h: 28 + (r.big ? 58 : 40) + (lines.length - 1) * lh + 24 });
    });
    const cardH = 24 + laid.reduce((s, r) => s + r.h, 0) + 8;
    ctx.fillStyle = '#ffffff'; rrPath(ctx, PAD, y, innerW, cardH, 28); ctx.fill();
    ctx.strokeStyle = '#fdba74'; ctx.lineWidth = 2; ctx.stroke();
    let ry = y + 24;
    laid.forEach((r, i) => {
        if (i > 0) { ctx.strokeStyle = '#ffedd5'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(LX, ry); ctx.lineTo(W - PAD - 40, ry); ctx.stroke(); }
        ctx.fillStyle = '#c2410c'; ctx.font = `800 18px ${IMG_FONT}`; ctx.fillText(r.label.toUpperCase(), LX, ry + 28);
        ctx.fillStyle = r.big ? '#ea580c' : '#334155'; ctx.font = `800 ${r.fs}px ${IMG_FONT}`;
        r.lines.forEach((l, li) => ctx.fillText(l, LX, ry + 28 + (r.big ? 58 : 40) + li * r.lh));
        ry += r.h;
    });
    y += cardH + 36;
    if (d.anulado) {
        ctx.save(); ctx.translate(W / 2, y - cardH / 2); ctx.rotate(-0.25); ctx.globalAlpha = 0.28; ctx.fillStyle = '#dc2626'; ctx.textAlign = 'center'; ctx.font = `800 140px ${IMG_FONT}`; ctx.fillText('ANULADO', 0, 40); ctx.restore();
    }
    return apFooter(ctx, W, y);
}
export function renderReportImage(ctx: Ctx, W: number, H: number, d: DatosReporte): number {
    const PAD = 40, innerW = W - PAD * 2;
    ctx.fillStyle = '#fff7ed'; ctx.fillRect(0, 0, W, H || 6000); ctx.textBaseline = 'alphabetic';
    let y = apHeader(ctx, W, PAD, `Reporte general de aportes ${d.anio}`);
    const rowH = 60, headRow = 56, totalH = headRow + d.filas.length * rowH + 70;
    ctx.fillStyle = '#ffffff'; rrPath(ctx, PAD, y, innerW, totalH, 24); ctx.fill();
    ctx.strokeStyle = '#fdba74'; ctx.lineWidth = 2; ctx.stroke();
    ctx.save(); rrPath(ctx, PAD, y, innerW, totalH, 24); ctx.clip();
    const X1 = PAD + 28, X2 = PAD + innerW * 0.56, X3 = W - PAD - 28;
    ctx.fillStyle = '#ffedd5'; ctx.fillRect(PAD, y, innerW, headRow);
    ctx.fillStyle = '#c2410c'; ctx.font = `800 20px ${IMG_FONT}`; ctx.textAlign = 'left';
    ctx.fillText('HERMANO', X1, y + 36); ctx.fillText('ÚLTIMO MES', X2, y + 36);
    ctx.textAlign = 'right'; ctx.fillText('TOTAL ' + d.anio, X3, y + 36);
    let ry = y + headRow;
    d.filas.forEach((f, i) => {
        if (i % 2) { ctx.fillStyle = '#fff7ed'; ctx.fillRect(PAD, ry, innerW, rowH); }
        ctx.textAlign = 'left'; ctx.fillStyle = '#1e293b'; ctx.font = `700 25px ${IMG_FONT}`;
        ctx.fillText(apFit(ctx, f.nombre, X2 - X1 - 16), X1, ry + 39);
        ctx.fillStyle = '#475569'; ctx.font = `600 25px ${IMG_FONT}`; ctx.fillText(f.ultimo, X2, ry + 39);
        ctx.textAlign = 'right'; ctx.fillStyle = '#1e293b'; ctx.font = `800 25px ${IMG_FONT}`; ctx.fillText(fmtMoney(f.total), X3, ry + 39);
        ry += rowH;
    });
    ctx.fillStyle = '#fed7aa'; ctx.fillRect(PAD, ry, innerW, 70);
    ctx.fillStyle = '#9a3412'; ctx.font = `800 28px ${IMG_FONT}`; ctx.textAlign = 'left'; ctx.fillText('TOTAL GENERAL', X1, ry + 45);
    ctx.textAlign = 'right'; ctx.fillText(fmtMoney(d.totalGeneral), X3, ry + 45);
    ctx.restore();
    y += totalH + 30;
    ctx.textAlign = 'center'; ctx.fillStyle = '#9a3412'; ctx.font = `600 20px ${IMG_FONT}`; ctx.fillText('Generado el ' + apFechaTxt(d.fecha), W / 2, y + 10);
    return apFooter(ctx, W, y + 20);
}
export async function apBuildBlob<D>(renderFn: (ctx: Ctx, W: number, H: number, d: D) => number, data: D): Promise<Blob> {
    try { await Promise.all([document.fonts.load('700 24px Nunito'), document.fonts.load('800 24px Nunito'), document.fonts.load('600 24px Nunito')]); } catch (e) {}
    const W = 1080, S = 2;
    const H = renderFn(document.createElement('canvas').getContext('2d')!, W, 0, data);
    const c = document.createElement('canvas'); c.width = W * S; c.height = Math.ceil(H * S);
    const ctx = c.getContext('2d')!; ctx.scale(S, S);
    renderFn(ctx, W, H, data);
    return await new Promise<Blob>(res => c.toBlob(b => res(b as Blob), 'image/png'));
}
export async function apShareBlob(blob: Blob, name: string, title: string): Promise<void> {
    try { await navigator.share({ files: [new File([blob], name, { type: 'image/png' })], title }); }
    catch (e) { if (e && (e as Error).name !== 'AbortError') triggerDownload(blob, name); }
}
export function renderRecaudoImage(ctx: Ctx, W: number, H: number, d: DatosRecaudo): number {

    const PAD = 40, innerW = W - PAD * 2;
    ctx.fillStyle = '#fff7ed'; ctx.fillRect(0, 0, W, H || 9000); ctx.textBaseline = 'alphabetic';
    let y = apHeader(ctx, W, PAD, `Recaudo por quien recibió · ${d.anio}`);
    const X1 = PAD + 28, X3 = W - PAD - 28, XD = PAD + innerW * 0.55;
    d.grupos.forEach(g => {
        const rows = g.items.filter(i => !i.anulado), headH = 90, rowH = 58, bodyH = rows.length ? rows.length * rowH : 56, cardH = headH + bodyH;
        ctx.fillStyle = '#ffffff'; rrPath(ctx, PAD, y, innerW, cardH, 24); ctx.fill();
        ctx.strokeStyle = '#fdba74'; ctx.lineWidth = 2; ctx.stroke();
        ctx.save(); rrPath(ctx, PAD, y, innerW, cardH, 24); ctx.clip();
        ctx.fillStyle = '#ffedd5'; ctx.fillRect(PAD, y, innerW, headH);
        ctx.textAlign = 'left'; ctx.fillStyle = '#9a3412'; ctx.font = `800 32px ${IMG_FONT}`; ctx.fillText(apFit(ctx, g.nombre, innerW * 0.55), X1, y + 42);
        ctx.fillStyle = '#c2410c'; ctx.font = `700 20px ${IMG_FONT}`; ctx.fillText(`${g.n} ${g.n === 1 ? 'abono' : 'abonos'}`, X1, y + 72);
        ctx.textAlign = 'right'; ctx.fillStyle = '#ea580c'; ctx.font = `800 40px ${IMG_FONT}`; ctx.fillText(fmtMoney(g.total), X3, y + 58);
        let ry = y + headH;
        if (!rows.length) { ctx.textAlign = 'left'; ctx.fillStyle = '#64748b'; ctx.font = `600 22px ${IMG_FONT}`; ctx.fillText('Sin abonos registrados este año', X1, ry + 36); }
        rows.forEach((i, k) => {
            if (k % 2) { ctx.fillStyle = '#fff7ed'; ctx.fillRect(PAD, ry, innerW, rowH); }
            ctx.textAlign = 'left'; ctx.fillStyle = '#1e293b'; ctx.font = `700 24px ${IMG_FONT}`; ctx.fillText(apFit(ctx, i.hermano, XD - X1 - 16), X1, ry + 37);
            ctx.fillStyle = '#64748b'; ctx.font = `600 20px ${IMG_FONT}`; ctx.fillText(apFit(ctx, apFechaImg(i.fecha), X3 - XD - 150), XD, ry + 37);
            ctx.textAlign = 'right'; ctx.fillStyle = '#1e293b'; ctx.font = `800 24px ${IMG_FONT}`; ctx.fillText(fmtMoney(i.monto), X3, ry + 37);
            ry += rowH;
        });
        ctx.restore();
        y += cardH + 24;
    });
    ctx.fillStyle = '#fed7aa'; rrPath(ctx, PAD, y, innerW, 76, 20); ctx.fill();
    ctx.fillStyle = '#9a3412'; ctx.font = `800 28px ${IMG_FONT}`; ctx.textAlign = 'left'; ctx.fillText(d.grupos.length > 1 ? 'TOTAL GENERAL' : 'TOTAL RECIBIDO', X1, y + 48);
    ctx.textAlign = 'right'; ctx.fillText(fmtMoney(d.totalGeneral), X3, y + 48);
    y += 76 + 30;
    ctx.textAlign = 'center'; ctx.fillStyle = '#9a3412'; ctx.font = `600 20px ${IMG_FONT}`; ctx.fillText('Generado el ' + apFechaTxt(d.fecha), W / 2, y + 10);
    return apFooter(ctx, W, y + 20);
}

// ---- Gastos del año y balance (para compartir con el equipo) ----
export interface DatosGastos {
    anio: number; fecha: string;
    aportado: number; gastado: number; disponible: number;
    filas: { fecha: string; descripcion: string; tipo: string; pagadoPor: string; monto: number; num: string }[];
}
const fechaCortaImg = (f: string) => { const [y, m, d] = f.split('-'); return `${d}/${m}/${y}`; };
export function renderGastosImage(ctx: Ctx, W: number, H: number, d: DatosGastos): number {
    const PAD = 40, innerW = W - PAD * 2;
    ctx.fillStyle = '#fff7ed'; ctx.fillRect(0, 0, W, H || 9000); ctx.textBaseline = 'alphabetic';
    let y = apHeader(ctx, W, PAD, `Gastos y balance · ${d.anio}`);
    const X1 = PAD + 28, X3 = W - PAD - 28;
    // Balance
    const balH = 3 * 64 + 24;
    ctx.fillStyle = '#ffffff'; rrPath(ctx, PAD, y, innerW, balH, 24); ctx.fill();
    ctx.strokeStyle = '#fdba74'; ctx.lineWidth = 2; ctx.stroke();
    [['Total aportado', d.aportado, '#334155'], ['Total gastado', d.gastado, '#b91c1c'], ['Disponible', d.disponible, d.disponible < 0 ? '#b91c1c' : '#047857']].forEach(([l, v, c], i) => {
        const ly = y + 12 + i * 64 + 44;
        ctx.textAlign = 'left'; ctx.fillStyle = '#9a3412'; ctx.font = `800 26px ${IMG_FONT}`; ctx.fillText(String(l), X1, ly);
        ctx.textAlign = 'right'; ctx.fillStyle = String(c); ctx.font = `800 ${i === 2 ? 34 : 28}px ${IMG_FONT}`; ctx.fillText(fmtMoney(v), X3, ly);
    });
    y += balH + 28;
    // Lista de gastos
    const rowH = 76, headRow = 56, totalH = headRow + Math.max(1, d.filas.length) * rowH + 70;
    ctx.fillStyle = '#ffffff'; rrPath(ctx, PAD, y, innerW, totalH, 24); ctx.fill();
    ctx.strokeStyle = '#fdba74'; ctx.lineWidth = 2; ctx.stroke();
    ctx.save(); rrPath(ctx, PAD, y, innerW, totalH, 24); ctx.clip();
    const XF = X1, XD = PAD + 170;
    ctx.fillStyle = '#ffedd5'; ctx.fillRect(PAD, y, innerW, headRow);
    ctx.fillStyle = '#c2410c'; ctx.font = `800 20px ${IMG_FONT}`; ctx.textAlign = 'left';
    ctx.fillText('FECHA', XF, y + 36); ctx.fillText('GASTO · PAGÓ', XD, y + 36);
    ctx.textAlign = 'right'; ctx.fillText('VALOR', X3, y + 36);
    let ry = y + headRow;
    if (!d.filas.length) { ctx.textAlign = 'left'; ctx.fillStyle = '#64748b'; ctx.font = `600 22px ${IMG_FONT}`; ctx.fillText('Sin gastos registrados este año', XF, ry + 46); ry += rowH; }
    d.filas.forEach((f, i) => {
        if (i % 2) { ctx.fillStyle = '#fff7ed'; ctx.fillRect(PAD, ry, innerW, rowH); }
        ctx.textAlign = 'left'; ctx.fillStyle = '#475569'; ctx.font = `700 22px ${IMG_FONT}`; ctx.fillText(fechaCortaImg(f.fecha), XF, ry + 33);
        ctx.fillStyle = '#94a3b8'; ctx.font = `700 16px ${IMG_FONT}`; ctx.fillText(f.num, XF, ry + 58);
        ctx.fillStyle = '#1e293b'; ctx.font = `800 24px ${IMG_FONT}`; ctx.fillText(apFit(ctx, f.descripcion, X3 - XD - 190), XD, ry + 33);
        ctx.fillStyle = '#64748b'; ctx.font = `600 19px ${IMG_FONT}`; ctx.fillText(apFit(ctx, `${f.tipo} · Pagó ${f.pagadoPor}`, X3 - XD - 190), XD, ry + 60);
        ctx.textAlign = 'right'; ctx.fillStyle = '#1e293b'; ctx.font = `800 25px ${IMG_FONT}`; ctx.fillText(fmtMoney(f.monto), X3, ry + 45);
        ry += rowH;
    });
    ctx.fillStyle = '#fed7aa'; ctx.fillRect(PAD, ry, innerW, 70);
    ctx.fillStyle = '#9a3412'; ctx.font = `800 28px ${IMG_FONT}`; ctx.textAlign = 'left'; ctx.fillText('TOTAL GASTADO', X1, ry + 45);
    ctx.textAlign = 'right'; ctx.fillText(fmtMoney(d.gastado), X3, ry + 45);
    ctx.restore();
    y += totalH + 30;
    ctx.textAlign = 'center'; ctx.fillStyle = '#9a3412'; ctx.font = `600 20px ${IMG_FONT}`; ctx.fillText('Generado el ' + apFechaTxt(d.fecha), W / 2, y + 10);
    return apFooter(ctx, W, y + 20);
}
