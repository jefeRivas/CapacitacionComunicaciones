// Punto de entrada de la app: estilos, componentes de Vue y arranque.
// Cada parte vive en su carpeta (ver README.md). Firebase se carga desde su sitio oficial (gstatic), en una versión fija.
import './styles/main.css';
import { estado, puente } from './estado.js';
import { panelSemana, montarSemana } from './programacion/index.js';
import { montarContenido } from './contenido/index.js';
import { montarInventario } from './inventario/index.js';
import { montarConfigurar } from './configurar/index.js';
import { guardarConfig } from './configurar/guardar.js';
import { montarSecciones } from './secciones/index.js';
import { montarAportes } from './aportes/index.js';
import { montarCampana } from './notificaciones/index.js';
import { pushActivo, pushIdGuardado, alternarNotificaciones, iniciarNotificaciones } from './notificaciones/push.js';
import { vigilarVersion } from './util/version.js';
import { iniciarDatos } from './app/datos.js';
import { registrarSesion } from './app/sesion.js';
import { registrarPestanas } from './app/pestanas.js';

// Funciones globales que usan los botones del encabezado y los menús (index.html)
window.openWeekly = () => panelSemana.abrir();
window.closeWeekly = () => panelSemana.cerrar();
window.closeAlert = () => document.getElementById('alert-modal').classList.remove('open');
registrarPestanas();
registrarSesion();

// Botones de index.html (encabezado, menús, inicio de sesión, aviso): en vez de código dentro del HTML, cada botón dice
// qué hacer con data-accion (y data-arg). Así la política de seguridad del sitio puede prohibir todo código incrustado.
const ACCIONES = ['openWeekly', 'openAportes', 'openPasswordPrompt', 'openTab', 'closePasswordPrompt', 'verifyPassword', 'closeAlert', 'openMore', 'closeMore'];
document.addEventListener('click', (e) => {
    const b = e.target.closest('[data-accion]'); if (!b) return;
    const accion = b.dataset.accion;
    if (accion === 'recargar') location.reload();
    else if (ACCIONES.includes(accion)) window[accion](b.dataset.arg);
    if ('cerrarMas' in b.dataset) window.closeMore();
});
// El formulario de inicio de sesión no se envía: lo maneja el botón «Ingresar» (también con la tecla Enter)
document.getElementById('admin-login-form').addEventListener('submit', (e) => e.preventDefault());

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
montarCampana();

// Arranque (después de montar las secciones, porque la app puede abrir la programación de inmediato)
vigilarVersion();
iniciarNotificaciones();
iniciarDatos();
