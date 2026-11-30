// Utilidades de texto compartidas.

// Protege un texto para insertarlo dentro de HTML (evita que se ejecute como código).
export const esc = (s: unknown): string => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

// Minúsculas y sin tildes, para buscar y comparar ("Cámara" → "camara").
export const sinTildes = (t: unknown): string => String(t || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

// Une una lista en español: ["Ana", "Luis", "Sara"] → "Ana, Luis y Sara".
export const joinEs = (arr: string[]): string =>
 arr.length <= 1 ? (arr[0] || '') : arr.slice(0, -1).join(', ') + ' y ' + arr[arr.length - 1];
