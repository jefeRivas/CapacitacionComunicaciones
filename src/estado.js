// Estado compartido en vivo entre la lógica principal (src/main.js) y las secciones hechas con Vue.
// main.js lo actualiza cuando llegan datos de Firebase o cambia la sesión; los componentes se redibujan solos.
import { reactive } from 'vue';
import { DEFAULT_PROBLEMAS } from './datos/problemas.js';
import { EQUIPO_INICIAL, SEMANA_INICIAL } from './datos/iniciales.js';

const copia = (v) => JSON.parse(JSON.stringify(v));

export const estado = reactive({
    usuario: null,                                  // sesión de administrador (Firebase Auth) o null
    inventario: { equipos: [], reportes: [] },      // config/inventario
    invCarga: 'cargando',                           // 'cargando' | 'ok' | 'error'
    pushVapid: '',                                  // clave pública de notificaciones ('' = no configuradas)
    pushCambio: 0,                                  // aumenta cuando cambian las notificaciones de este dispositivo
    // Programación, equipo y problemas: empiezan con los valores de respaldo y se reemplazan al llegar los de Firebase.
    semana: copia(SEMANA_INICIAL),                  // config/semana (título, días, roles, notas, eventos)
    equipo: copia(EQUIPO_INICIAL),                  // { miembros: [...] }
    problemas: copia(DEFAULT_PROBLEMAS),            // lista de problemas comunes
    // Lo último que llegó del servidor: undefined = aún no llega · null = no existe · objeto = datos reales
    dbRaw: { semana: undefined, equipo: undefined },
    dbLento: false,                                 // los datos tardan más de 8 segundos en llegar
    dbError: null                                   // código del error de Firebase al leer, si lo hubo
});

// Funciones de la lógica principal que usan los componentes (main.js las registra al iniciar).
export const puente = {
    iniciarSesion: () => {},        // abre el inicio de sesión de administrador
    cerrarSesion: () => {},         // cierra la sesión de administrador
    miembros: () => [],             // miembros del equipo (para "Tu nombre" al reportar)
    pushActivo: () => false,        // ¿este dispositivo tiene las notificaciones activadas?
    pushIdGuardado: () => '',       // identificador de este dispositivo para las notificaciones
    activarNotificaciones: async () => {},
    guardarConfig: async (datos) => false   // guarda lo editado en Configurar; true = cerrar la ventana
};
