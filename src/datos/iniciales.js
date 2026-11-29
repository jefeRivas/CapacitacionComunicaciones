// Datos de respaldo para mostrar algo mientras llegan los datos reales de Firebase (o si no hay conexión).
// NUNCA se escriben en la base de datos por sí solos.

// Equipo inicial: personas que aparecían en la primera programación, con la habilidad del rol donde estaban asignadas.
export const EQUIPO_INICIAL = {
    miembros: [
        { id: 'yustin-murillo',   nombre: 'Yustin Murillo',   activo: true, skills: ['Transmisión'] },
        { id: 'mirlan-palacios',  nombre: 'Mirlan Palacios',  activo: true, skills: ['Transmisión'] },
        { id: 'jose-rolon',       nombre: 'Jose Rolon',       activo: true, skills: ['Sonido', 'Cámara'] },
        { id: 'jeferson-rivas',   nombre: 'Jeferson Rivas',   activo: true, skills: ['Sonido'] },
        { id: 'roselis-perez',    nombre: 'Roselis Perez',    activo: true, skills: ['Textos'] },
        { id: 'robet-hoyos',      nombre: 'Robet Hoyos',      activo: true, skills: ['Textos'] },
        { id: 'angelica-cardenas', nombre: 'Angelica Cárdenas', activo: true, skills: ['Textos'] },
        { id: 'branyi',           nombre: 'Branyi',           activo: true, skills: ['Cámara'] },
        { id: 'juan-carlos-mena', nombre: 'Juan Carlos Mena', activo: true, skills: ['Cámara'] }
    ]
};

export const SEMANA_INICIAL = {
    titulo: 'Programación semana del 19 al 22 de Octubre',
    dias: ['Martes', 'Jueves', 'Domingo'],
    roles: [
        { rol: 'Transmisión', icono: 'fa-satellite-dish', personas: ['Yustin Murillo', 'Mirlan Palacios', 'Yustin Murillo'] },
        { rol: 'Sonido',      icono: 'fa-sliders',        personas: ['Jose Rolon', 'Jeferson Rivas', 'Jeferson Rivas'] },
        { rol: 'Textos',      icono: 'fa-project-diagram', personas: ['Roselis Perez', 'Robet Hoyos', 'Angelica Cárdenas'] },
        { rol: 'Cámara',      icono: 'fa-video',          personas: ['Branyi', 'Juan Carlos Mena', 'Jose Rolon'] }
    ],
    notas: [
        { conIcono: true, texto: 'Reunión virtual próximo lunes 26 a las 8pm, tema: culto misionero.' },
        { conIcono: true, texto: 'Importante ponernos al día con el aporte mensual, la hna Maritza estará recolectando el aporte.' }
    ]
};
