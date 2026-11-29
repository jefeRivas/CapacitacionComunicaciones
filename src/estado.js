// Estado compartido en vivo entre la lógica principal (src/main.js) y las secciones hechas con Vue.
// main.js lo actualiza cuando llegan datos de Firebase o cambia la sesión; los componentes se redibujan solos.
import { reactive } from 'vue';

export const estado = reactive({
    usuario: null,                                  // sesión de administrador (Firebase Auth) o null
    inventario: { equipos: [], reportes: [] },      // config/inventario
    invCarga: 'cargando',                           // 'cargando' | 'ok' | 'error'
    pushVapid: '',                                  // clave pública de notificaciones ('' = no configuradas)
    pushCambio: 0                                   // aumenta cuando cambian las notificaciones de este dispositivo
});

// Funciones de la lógica principal que usan los componentes (main.js las registra al iniciar).
export const puente = {
    iniciarSesion: () => {},        // abre el inicio de sesión de administrador
    cerrarSesion: () => {},         // cierra la sesión de administrador
    miembros: () => [],             // miembros del equipo (para "Tu nombre" al reportar)
    pushActivo: () => false,        // ¿este dispositivo tiene las notificaciones activadas?
    pushIdGuardado: () => '',       // identificador de este dispositivo para las notificaciones
    activarNotificaciones: async () => {}
};
