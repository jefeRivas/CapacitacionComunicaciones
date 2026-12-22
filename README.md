# Capacitación – Comunicaciones

App del equipo de Comunicaciones (PWA instalable). Se publica en **Vercel** y guarda los datos en **Firebase**.

## Estructura

| Carpeta / archivo | Qué contiene |
|---|---|
| `index.html` | El armazón de la app: encabezado, menús, inicio de sesión, ventana de aviso y los espacios donde se montan las secciones. |
| `src/main.ts` | Punto de entrada: carga los estilos, monta las secciones y arranca la app. |
| `src/app/` | `datos.ts` (datos en vivo de Firebase, o del dispositivo sin conexión), `sesion.ts` (inicio de sesión de administrador) y `pestanas.ts` (pestañas, menús y deslizar el dedo). |
| `src/contenido/` | Módulos de capacitación (**Inicio, Cámaras, Textos, Transmisión, Sonido, Esquema**): texto fijo que se edita directamente en cada archivo `.vue`. |
| `src/notificaciones/` | Notificaciones push (`push.ts`: activar, renovar, avisos y recordatorios) y el botón de la campana (`Campana.vue`). |
| `src/aportes/` | **Aportes** como página completa (dirección `#aportes`, solo administrador) hecha con Vue (`Aportes.vue`: resumen, abonos, tablero de meses por hermano, **gastos y compras** con su balance, reportes y ajustes, con sus ventanas de hermano y certificado), el cálculo de abonos (`calculo.ts`), las imágenes (`imagenes.ts`) y los datos en Firebase (`datos.ts`). |
| `src/secciones/` | Pestañas **Checklist**, **Problemas** y **Evaluación** hechas con Vue. |
| `src/configurar/` | **Configurar** como página completa (dirección `#configurar`, solo administrador) hecha con Vue: `Configurar.vue` (programación, equipo, problemas, eventos y código del inventario), `TarjetaMiembro.vue` (datos de cada persona, en tarjetas o en lista), `avisos.ts` (felicitación y aviso de eventos) y `guardar.ts` (guardado seguro en la nube). |
| `src/programacion/` | Ventana de la **programación semanal** hecha con Vue (`Semana.vue`), su imagen para compartir (`imagen.ts`) y los cálculos: cumpleaños, eventos, días de servicio, asignación automática y semana nueva (`semana-nueva.ts`). |
| `src/inventario/` | Sección **Inventario** hecha con Vue: `Inventario.vue` (pantalla, filtros, vistas y ventanas), `TarjetaEquipo.vue`, `api.ts` y `datos.ts`. |
| `src/estado.ts` | Estado compartido en vivo entre la lógica y los componentes de Vue (sesión, programación, equipo, problemas, inventario, notificaciones). |
| `src/tipos.ts` | La forma de los datos de la app (programación, equipo, inventario, aportes): TypeScript la revisa en todo el código. |
| `src/firebase.ts` | Conexión con Firebase (una sola para toda la app). |
| `src/util/`, `src/ui/` | Utilidades compartidas (textos, fechas, comparación de datos, dibujo de imágenes, versión de la app, ventana de aviso). |
| `src/config.ts` | Conexión con Firebase (datos públicos del proyecto). |
| `src/datos/` | Contenido editable: preguntas de la evaluación, puntos del checklist, problemas, datos iniciales y aportes iniciales. |
| `src/styles/` | Estilos: Tailwind (se compila), letras Outfit (general) y Unbounded (títulos), colores del manual 2027 (`marca-*`, `dorado`), íconos Font Awesome y estilos propios. |
| `public/` | Archivos que se publican tal cual: service worker (`sw.js`), `manifest.webmanifest` e íconos. |
| `api/` | Funciones del servidor en Vercel (notificaciones, recordatorios, inventario, versión). |
| `tests/` | Pruebas automáticas (no se publican). Ver `tests/README.md`. |
| `vercel.json` | Cómo compila y publica Vercel, cabeceras de seguridad y la tarea diaria de cumpleaños. |
| `firestore.rules` | Plantilla de las reglas de seguridad de Firestore (se aplican desde la consola de Firebase). |

## Trabajar en la app

```bash
npm ci          # instalar herramientas (solo la primera vez)
npm run dev     # ver la app en el computador mientras se edita
npm run tipos   # revisar los tipos de TypeScript (sin compilar)
npm run build   # revisar tipos y compilar (lo mismo que hace Vercel) → carpeta dist/
cd tests && npm ci && npm test   # correr las pruebas
```

El código está en **TypeScript** (`.ts` y `<script setup lang="ts">` en los `.vue`). La forma de los datos (programación,
equipo, inventario, aportes) está en `src/tipos.ts`. Si hay un error de tipos, `npm run build` se detiene y **Vercel no
publica** ese cambio; la versión anterior sigue en línea.

Vercel compila y publica automáticamente cada cambio en `main`. Las ramas de trabajo generan una dirección de prueba.
Documentación de funciones: `NOTIFICACIONES.md` (avisos, eventos, cumpleaños) e `INVENTARIO.md`.

## Seguridad del sitio

`vercel.json` define una política de seguridad de contenido (CSP) estricta: el navegador solo ejecuta el código de la propia
app y el de Firebase (`www.gstatic.com`, `apis.google.com`), y la app solo se conecta con Firebase/Google y el video de YouTube.
Por eso **no se escribe código dentro del HTML**: ni `<script>` con código ni `onclick="…"`. Los botones de `index.html`
usan `data-accion="nombre"` (y `data-arg="…"`), que `src/main.ts` atiende. Si se agrega un servicio externo nuevo
(otro video, otra API), hay que permitir su dirección en la cabecera `Content-Security-Policy` de `vercel.json`.

La herramienta de Excel (SheetJS 0.18.5) viene incluida en la app. Sus alertas de seguridad conocidas afectan solo a
**leer** archivos de Excel; la app solo los crea.
