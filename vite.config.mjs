// Configuración de Vite: compila Tailwind y empaqueta los estilos y la lógica en /dist (lo que publica Vercel).
// Las funciones del servidor (carpeta api/) no pasan por aquí: Vercel las publica igual que antes.
import { defineConfig } from 'vite';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
  plugins: [tailwindcss()],
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    sourcemap: false
  }
});
