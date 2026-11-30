// Monta los módulos de contenido (Vue) dentro de sus <div class="tab-content"> de index.html.
import { createApp, type Component } from 'vue';
import Inicio from './Inicio.vue';
import Camaras from './Camaras.vue';
import Textos from './Textos.vue';
import Transmision from './Transmision.vue';
import Sonido from './Sonido.vue';
import Esquema from './Esquema.vue';

export function montarContenido() {
    ([['inicio', Inicio], ['camaras', Camaras], ['textos', Textos], ['transmision', Transmision], ['sonido', Sonido], ['esquema', Esquema]] as [string, Component][]).forEach(([id, C]) => {
        const el = document.getElementById(id);
        if (el) createApp(C).mount(el);
    });
}
