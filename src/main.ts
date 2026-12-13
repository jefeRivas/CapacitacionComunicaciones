// Punto de entrada de la app: estilos, componentes de Vue y arranque.
// Cada parte vive en su carpeta (ver README.md). Firebase se carga desde su sitio oficial (gstatic), en una versión fija.
import './styles/main.css';
import { estado, puente } from './estado.ts';
import { panelSemana, montarSemana } from './programacion/index.ts';
import { montarContenido } from './contenido/index.ts';
import { montarInventario } from './inventario/index.ts';
import { montarConfigurar } from './configurar/index.ts';
import { guardarConfig } from './configurar/guardar.ts';
import { montarSecciones } from './secciones/index.ts';
import { montarAportes } from './aportes/index.ts';
import { montarPeticiones } from './peticiones/index.ts';
import { montarCampana } from './notificaciones/index.ts';
import { pushActivo, pushIdGuardado, alternarNotificaciones, iniciarNotificaciones } from './notificaciones/push.ts';
import { vigilarVersion } from './util/version.ts';
import { iniciarDatos } from './app/datos.ts';
import { registrarSesion } from './app/sesion.ts';
import { registrarPestanas } from './app/pestanas.ts';
import { porId } from './ui/dom.ts';

// Funciones globales que usan los botones del encabezado y los menús (index.html)
window.openWeekly = () => panelSemana.abrir();
window.closeWeekly = () => panelSemana.cerrar();
window.closeAlert = () => porId('alert-modal').classList.remove('open');
registrarPestanas();
registrarSesion();

// Botones de index.html (encabezado, menús, inicio de sesión, aviso): en vez de código dentro del HTML, cada botón dice
// qué hacer con data-accion (y data-arg). Así la política de seguridad del sitio puede prohibir todo código incrustado.
const ACCIONES: (keyof Window)[] = ['openWeekly', 'openAportes', 'openPasswordPrompt', 'openTab', 'closePasswordPrompt', 'verifyPassword', 'closeAlert', 'openMore', 'closeMore'];
document.addEventListener('click', (e) => {
    const b = (e.target as Element).closest<HTMLElement>('[data-accion]'); if (!b) return;
    const accion = b.dataset.accion || '';
    if (accion === 'recargar') location.reload();
    else if (ACCIONES.includes(accion as keyof Window)) (window[accion as keyof Window] as (arg?: string) => void)(b.dataset.arg);
    if ('cerrarMas' in b.dataset) window.closeMore();
});
// El formulario de inicio de sesión no se envía: lo maneja el botón «Ingresar» (también con la tecla Enter)
porId('admin-login-form').addEventListener('submit', (e) => e.preventDefault());

// Cerrar las ventanas de index.html (inicio de sesión, aviso, "Más") clicando afuera
document.querySelectorAll('.modal-overlay').forEach(m => m.addEventListener('click', e => { if (e.target === m) { m.classList.remove('open'); document.body.classList.remove('overflow-hidden'); } }));

// Lo que usan los componentes de Vue (ver src/estado.js)
Object.assign(puente, {
    miembros: () => estado.equipo.miembros || [],
    pushActivo: () => pushActivo(),
    pushIdGuardado: () => pushIdGuardado(),
    activarNotificaciones: () => alternarNotificaciones(),
    guardarConfig
});
montarContenido();
montarInventario();
montarConfigurar();
montarSemana();
montarSecciones();
montarAportes();
montarPeticiones();
montarCampana();

// Arranque (después de montar las secciones, porque la app puede abrir la programación de inmediato)
vigilarVersion();
iniciarNotificaciones();
iniciarDatos();
