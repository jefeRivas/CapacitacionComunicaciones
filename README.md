# Capacitación – Comunicaciones

App del equipo de Comunicaciones (PWA instalable). Se publica en **Vercel** y guarda los datos en **Firebase**.

## Estructura

| Carpeta / archivo | Qué contiene |
|---|---|
| `index.html` | La estructura de las pantallas (secciones, ventanas y formularios). |
| `src/main.js` | La lógica de la app: programación, eventos, cumpleaños, checklist, evaluación, inventario, aportes, notificaciones. |
| `src/config.js` | Conexión con Firebase (datos públicos del proyecto). |
| `src/datos/` | Contenido editable: preguntas de la evaluación, puntos del checklist, problemas y datos iniciales. |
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
