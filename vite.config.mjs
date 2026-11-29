// Configuración de Vite: compila los componentes de Vue y Tailwind, y empaqueta los estilos y la lógica en /dist (lo que publica Vercel).
// Las funciones del servidor (carpeta api/) no pasan por aquí: Vercel las publica igual que antes.
import { defineConfig } from 'vite';
import tailwindcss from '@tailwindcss/vite';
import vue from '@vitejs/plugin-vue';

export default defineConfig({
  plugins: [
    vue({ exclude: /src[\\/]contenido[\\/]/ }),
    // Módulos de contenido (texto largo): se conservan los espacios entre palabras y etiquetas tal como en el HTML original
    vue({ include: /src[\\/]contenido[\\/].*\.vue$/, template: { compilerOptions: { whitespace: 'preserve' } } }),
    tailwindcss()
  ],
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    sourcemap: false
  }
});
