// Elementos fijos de index.html (siempre existen). El tipo indica qué es: porId<HTMLInputElement>('admin-pass-input').
export const porId = <T extends HTMLElement = HTMLElement>(id: string): T => document.getElementById(id) as T;
