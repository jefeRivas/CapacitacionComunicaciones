// Formato de las peticiones para WhatsApp y lectura de textos pegados (sin pantalla ni conexión).
import type { Peticiones, SeccionPeticion } from '../tipos.ts';

export const SECCIONES: { k: SeccionPeticion; t: string; i: string; ej: string }[] = [
    { k: 'saludos', t: 'Saludos', i: 'fa-hand', ej: 'Ej. Fernando Garzón' },
    { k: 'peticiones', t: 'Peticiones', i: 'fa-hands-praying', ej: 'Ej. Diana Obregón pide oración, viaja hoy al Chocó' },
    { k: 'anuncios', t: 'Anuncios', i: 'fa-bullhorn', ej: 'Ej. Reunión de líderes al terminar el culto' }
];

// Texto para WhatsApp: títulos en negrilla (*Saludos:*) y un guion por renglón. Las listas vacías no aparecen.
export function textoWhatsApp(d: Pick<Peticiones, SeccionPeticion>): string {
    return SECCIONES.filter(s => d[s.k].length)
        .map(s => `*${s.t}:*\n` + d[s.k].map(x => '- ' + x.texto).join('\n'))
        .join('\n\n');
}

// Lee un texto escrito o pegado: un renglón por línea, sin guiones ni viñetas al inicio.
// Si trae títulos (Saludos:, *Peticiones:*, Anuncios…), cada línea va a su lista; si no, a la lista donde se escribió.
const TITULO = /^\*?\s*(saludos?|peticion(?:es)?|anuncios?)\s*:?\s*\*?\s*:?$/i;
const secDeTitulo = (t: string): SeccionPeticion => /^saludo/i.test(t) ? 'saludos' : /^petici/i.test(t) ? 'peticiones' : 'anuncios';
export function interpretarTexto(texto: string, porDefecto: SeccionPeticion): Record<SeccionPeticion, string[]> {
    const out: Record<SeccionPeticion, string[]> = { saludos: [], peticiones: [], anuncios: [] };
    let actual = porDefecto;
    String(texto || '').split(/\r?\n/).forEach(linea => {
        const l = linea.trim();
        if (!l) return;
        const m = TITULO.exec(l);
        if (m) { actual = secDeTitulo(m[1]); return; }
        const limpio = l.replace(/^(?:[-–—•*·]+|\d+[.)])\s*/, '').trim();
        if (limpio.length >= 2) out[actual].push(limpio);
    });
    return out;
}
