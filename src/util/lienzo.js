// Utilidades para dibujar imágenes en un canvas y descargarlas (programación y recibos de aportes).
export const IMG_FONT = "Nunito, 'Segoe UI', Roboto, Arial, sans-serif";

export function wrapLines(ctx, text, maxW) {
    const words = String(text ?? '').split(/\s+/).filter(Boolean);
    const lines = []; let line = '';
    words.forEach(w => {
        const test = line ? line + ' ' + w : w;
        if (!line || ctx.measureText(test).width <= maxW) line = test;
        else { lines.push(line); line = w; }
    });
    if (line) lines.push(line);
    return lines.length ? lines : [''];
}

export function rrPath(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
}

// Dibuja la programación y devuelve la altura total usada. H solo se usa para pintar el fondo.

export function triggerDownload(blob, name) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = name;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
}
