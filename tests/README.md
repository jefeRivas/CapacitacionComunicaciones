# Pruebas automáticas

Estas pruebas revisan la app antes de publicar cambios. **No forman parte del sitio**: Vercel no publica esta carpeta
(ver `.vercelignore`) y no usan la base de datos real (Firebase se simula).

- `unit/`: funciones del servidor (`api/`) y cálculos (asignación automática, fechas de cumpleaños…).
- `e2e/`: la app real abierta en Chromium, como administrador y como miembro, en celular y computador.
- `helpers/`: servidor local que imita a Vercel, simulaciones de Firebase y copias locales de las librerías externas.

## Ejecutarlas

```bash
cd tests
npm ci
npx playwright install chromium   # solo la primera vez
npm test                          # todas
npm run test:unit                 # solo unitarias
node run.js inventario            # solo las que contienen "inventario" en el nombre
```

En GitHub se ejecutan solas en cada cambio (`.github/workflows/pruebas.yml`). Las capturas de pantalla que generan
quedan en `tests/salida/` (no se suben al repositorio).
