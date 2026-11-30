// Estado compartido en vivo entre la lógica principal (src/app/, src/main.ts) y las secciones hechas con Vue.
// main.js lo actualiza cuando llegan datos de Firebase o cambia la sesión; los componentes se redibujan solos.
import { reactive } from 'vue';
import { DEFAULT_PROBLEMAS } from './datos/problemas.ts';
import { EQUIPO_INICIAL, SEMANA_INICIAL } from './datos/iniciales.ts';
import type { User } from 'firebase/auth';
import type { Semana, Equipo, Problema, Inventario, Miembro } from './tipos.ts';

const copia = <T>(v: T): T => JSON.parse(JSON.stringify(v));

export interface EstadoApp {
    usuario: User | null;
    inventario: Inventario;
    invCarga: 'cargando' | 'ok' | 'error';
    pushVapid: string;
    pushCambio: number;
    semana: Semana;
    equipo: Equipo;
    problemas: Problema[];
    dbRaw: { semana: Semana | null | undefined; equipo: Equipo | null | undefined };
    dbLento: boolean;
    dbError: string | null;
}

export const estado: EstadoApp = reactive<EstadoApp>({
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

// Lo que la ventana de Configurar entrega para guardar
export interface DatosConfig { nuevaSemana: Semana; miembros: Miembro[]; problemas: Problema[]; notificar: boolean }

// Funciones de la lógica principal que usan los componentes (main.ts las registra al iniciar).
export const puente = {
    iniciarSesion: (_destino: string) => {},   // abre el inicio de sesión de administrador
    cerrarSesion: () => {},         // cierra la sesión de administrador
    miembros: (): Miembro[] => [],  // miembros del equipo (para "Tu nombre" al reportar)
    pushActivo: () => false,        // ¿este dispositivo tiene las notificaciones activadas?
    pushIdGuardado: () => '',       // identificador de este dispositivo para las notificaciones
    activarNotificaciones: async (): Promise<void> => {},
    guardarConfig: async (_datos: DatosConfig): Promise<boolean> => false   // guarda lo editado en Configurar; true = cerrar la ventana

};
