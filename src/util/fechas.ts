// Fechas "YYYY-MM-DD" con aritmética en UTC (sin problemas de horario) y la fecha de hoy en Colombia.
export const MESES = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'];
export const hoyColombia = () => new Date().toLocaleDateString('en-CA', { timeZone: 'America/Bogota' });
export const aUTC = (f: string): number => Date.UTC(+f.slice(0, 4), +f.slice(5, 7) - 1, +f.slice(8, 10));
export const deUTC = (ms: number): string => new Date(ms).toISOString().slice(0, 10);
export const sumarDias = (f: string, n: number): string => deUTC(aUTC(f) + n * 86400000);
export const lunesDe = (f: string): string => sumarDias(f, -((new Date(aUTC(f)).getUTCDay() + 6) % 7));
export const fechaLarga = (f: string, op: Intl.DateTimeFormatOptions = { weekday: 'long', day: 'numeric', month: 'long' }): string =>
 new Intl.DateTimeFormat('es-CO', { timeZone: 'UTC', ...op }).format(new Date(aUTC(f)));
