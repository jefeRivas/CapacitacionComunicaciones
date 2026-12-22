// Controles de la página Configurar (el componente los registra al montarse).
export const panelConfig = {
    abrir: () => {},                    // carga los datos actuales en el borrador y muestra la página
    cerrar: () => {},                   // cierra sin preguntar
    abierta: () => false,
    salir: (): boolean => true,         // cierra; si hay cambios sin guardar pregunta antes. false = la persona decidió quedarse
    pestana: (_t: string) => {},
    recargando: false                   // la app se va a recargar sola (versión nueva): no se pregunta al salir
};
