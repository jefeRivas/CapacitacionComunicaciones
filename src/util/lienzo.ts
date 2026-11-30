// Utilidades para dibujar imágenes en un canvas y descargarlas (programación y recibos de aportes).
export const IMG_FONT = "Nunito, 'Segoe UI', Roboto, Arial, sans-serif";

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
