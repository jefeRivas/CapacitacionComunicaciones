// Utilidades para dibujar imágenes en un canvas y descargarlas (programación y recibos de aportes).
export const IMG_FONT = "Outfit, 'Segoe UI', Roboto, Arial, sans-serif";
export const IMG_FONT_TITULO = "Unbounded, Outfit, 'Segoe UI', Arial, sans-serif";

// Fondo y emblema del encabezado de las imágenes. Si no se pudieran cargar, queda el degradado azul con el texto.
const marca: { fondo?: HTMLImageElement; logo?: HTMLImageElement } = {};
async function cargarImagen(src: string): Promise<HTMLImageElement | undefined> {
    try { const i = new Image(); i.src = src; await i.decode(); return i; } catch (e) { return undefined; }
}
// Hay que llamarla antes de dibujar: deja listas las letras, el fondo y el emblema.
export async function prepararMarca(): Promise<void> {
    const letras = Promise.all(['600 24px Outfit', '700 24px Outfit', '800 24px Outfit', '700 24px Unbounded'].map(f => document.fonts.load(f))).catch(() => null);
    const [fondo, logo] = await Promise.all([
        marca.fondo || cargarImagen(new URL('../imagenes/fondo-burbujas.webp', import.meta.url).href),
        marca.logo || cargarImagen(new URL('../imagenes/logo-mmm.webp', import.meta.url).href),
        letras
    ]);
    marca.fondo = fondo; marca.logo = logo;
}
// Encabezado de marca: fondo, emblema MMM a la derecha, iglesia y nombre del equipo. El subtítulo lo escribe cada imagen.
export function encabezadoMarca(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number): void {
    ctx.save(); rrPath(ctx, x, y, w, h, 28); ctx.clip();
    ctx.fillStyle = '#031831'; ctx.fillRect(x, y, w, h);
    if (marca.fondo) {
        const f = marca.fondo, e = Math.max(w / f.width, h / f.height), fh = f.height * e;
        ctx.drawImage(f, x + (w - f.width * e) / 2, y + (h - fh) * 0.3, f.width * e, fh);
    }
    const g = ctx.createLinearGradient(x, 0, x + w, 0); g.addColorStop(0, 'rgba(3,24,49,.92)'); g.addColorStop(1, 'rgba(3,24,49,.45)');
    ctx.fillStyle = g; ctx.fillRect(x, y, w, h);
    ctx.restore();
    if (marca.logo) { const lh = 92, lw = marca.logo.width * lh / marca.logo.height; ctx.drawImage(marca.logo, x + w - 32 - lw, y + 32, lw, lh); }
    ctx.textAlign = 'left';
    ctx.fillStyle = '#20bdbc'; ctx.font = `800 20px ${IMG_FONT}`; ctx.fillText('MMM BOSTON MEDELLÍN', x + 32, y + 52);
    ctx.fillStyle = '#ffffff'; ctx.font = `700 46px ${IMG_FONT_TITULO}`; ctx.fillText('Comunicaciones', x + 32, y + 110);
}

export function wrapLines(ctx: CanvasRenderingContext2D, text: unknown, maxW: number): string[] {
    const words = String(text ?? '').split(/\s+/).filter(Boolean);
    const lines: string[] = []; let line = '';
    words.forEach(w => {
        const test = line ? line + ' ' + w : w;
        if (!line || ctx.measureText(test).width <= maxW) line = test;
        else { lines.push(line); line = w; }
    });
    if (line) lines.push(line);
    return lines.length ? lines : [''];
}

export function rrPath(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number): void {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
}

export function triggerDownload(blob: Blob, name: string): void {

    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = name;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
}
