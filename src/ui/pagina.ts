// Páginas de administrador (Aportes y Configurar): comparten el mismo menú de secciones,
// barra arriba en el celular y columna a la izquierda en el computador.
export const CLASE_MENU = 'flex lg:flex-col gap-1 overflow-x-auto hide-scrollbar bg-white border border-marca-100 rounded-2xl shadow-sm p-1.5 mb-4 lg:mb-0 lg:w-56 lg:shrink-0 lg:sticky lg:top-28';
export const claseMenuBoton = (activo: boolean) => `flex-1 lg:flex-none min-w-[3.4rem] flex flex-col lg:flex-row items-center lg:justify-start gap-0.5 lg:gap-2.5 px-0.5 lg:px-4 py-2 lg:py-3 rounded-lg text-[11px] sm:text-xs lg:text-sm font-bold transition-colors ${activo ? 'bg-marca-600 text-white shadow-sm' : 'text-slate-600 hover:bg-marca-50 hover:text-marca-700'}`;
