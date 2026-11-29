# Capacitación – Comunicaciones

App del equipo de Comunicaciones (PWA instalable). Se publica en **Vercel** y guarda los datos en **Firebase**.

## Estructura

| Carpeta / archivo | Qué contiene |
|---|---|
| `index.html` | La estructura de las pantallas (secciones, ventanas y formularios). |
| `src/main.js` | Lo que queda sin pasar a Vue: carga de datos de Firebase, inicio de sesión, pestañas y gestos, y el guardado de Configurar. |
| `src/notificaciones/` | Notificaciones push (`push.js`: activar, renovar, avisos y recordatorios) y el botón de la campana (`Campana.vue`). |
| `src/aportes/` | Módulo de **Aportes** hecho con Vue (`Aportes.vue`, con sus ventanas de hermano y certificado), el cálculo de abonos (`calculo.js`), las imágenes (`imagenes.js`) y los datos en Firebase (`datos.js`). |
| `src/secciones/` | Pestañas **Checklist**, **Problemas** y **Evaluación** hechas con Vue. |
| `src/configurar/` | Ventana **Configurar** hecha con Vue: `Configurar.vue` (programación, equipo, problemas, eventos y código del inventario) y `avisos.js` (felicitación y aviso de eventos). |
| `src/programacion/` | Ventana de la **programación semanal** hecha con Vue (`Semana.vue`), su imagen para compartir (`imagen.js`) y los cálculos: cumpleaños, eventos, días de servicio y asignación automática. |
| `src/inventario/` | Sección **Inventario** hecha con Vue: `Inventario.vue` (pantalla, filtros, vistas y ventanas), `TarjetaEquipo.vue`, `api.js` y `datos.js`. |
| `src/estado.js` | Estado compartido en vivo entre `main.js` y los componentes de Vue (sesión, programación, equipo, problemas, inventario, notificaciones). |
| `src/firebase.js` | Conexión con Firebase (una sola para toda la app). |
| `src/util/`, `src/ui/` | Utilidades compartidas (textos, fechas, comparación de datos, dibujo de imágenes, versión de la app, ventana de aviso). |
| `src/config.js` | Conexión con Firebase (datos públicos del proyecto). |
| `src/datos/` | Contenido editable: preguntas de la evaluación, puntos del checklist, problemas, datos iniciales y aportes iniciales. |
| `src/styles/` | Estilos: Tailwind (se compila), letra Nunito, íconos Font Awesome y estilos propios. |
| `public/` | Archivos que se publican tal cual: service worker (`sw.js`), `manifest.webmanifest` e íconos. |
| `api/` | Funciones del servidor en Vercel (notificaciones, recordatorios, inventario, versión). |
| `tests/` | Pruebas automáticas (no se publican). Ver `tests/README.md`. |
| `vercel.json` | Cómo compila y publica Vercel, cabeceras de seguridad y la tarea diaria de cumpleaños. |
| `firestore.rules` | Plantilla de las reglas de seguridad de Firestore (se aplican desde la consola de Firebase). |

## Trabajar en la app

```bash
npm ci          # instalar herramientas (solo la primera vez)
npm run dev     # ver la app en el computador mientras se edita
npm run build   # compilar (lo mismo que hace Vercel) → carpeta dist/
cd tests && npm ci && npm test   # correr las pruebas
```

Vercel compila y publica automáticamente cada cambio en `main`. Las ramas de trabajo generan una dirección de prueba.
Documentación de funciones: `NOTIFICACIONES.md` (avisos, eventos, cumpleaños) e `INVENTARIO.md`.
