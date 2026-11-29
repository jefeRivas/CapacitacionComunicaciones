// Controles de la ventana de Configuración (el componente los registra al montarse).
export const panelConfig = {
    abrir: () => {},        // carga los datos actuales en el borrador y muestra la ventana
    cerrar: () => {},       // cierra sin guardar
    pestana: (t) => {}      // 'prog' | 'equipo' | 'problemas' | 'eventos'
};
