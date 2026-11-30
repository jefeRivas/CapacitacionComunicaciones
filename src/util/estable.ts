import type { Problema } from '../tipos.ts';

// Comparación de datos guardados: JSON con las llaves ordenadas (dos objetos iguales dan el mismo texto).
export const stable = (v: unknown): string => JSON.stringify(v, (_k, val) => (val && typeof val === 'object' && !Array.isArray(val)) ? Object.keys(val).sort().reduce((o: Record<string, unknown>, key) => (o[key] = (val as Record<string, unknown>)[key], o), {}) : val);
// Lista de problemas sin espacios sobrantes ni filas vacías.
export const normProblemas = (arr: Problema[] | null | undefined): Problema[] => (arr || []).map(p =>
 ({ id: p.id, problema: String(p.problema || '').trim(), causas: String(p.causas || '').trim(), revisar: String(p.revisar || '').trim() })).filter(p => p.problema || p.causas || p.revisar);
