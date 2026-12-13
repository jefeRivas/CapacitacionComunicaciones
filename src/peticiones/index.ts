// Monta la pestaña Peticiones (Vue) dentro de <div id="peticiones"> de index.html.
import { createApp } from 'vue';
import Peticiones from './Peticiones.vue';

export function montarPeticiones(): void {
    const el = document.getElementById('peticiones');
    if (el) createApp(Peticiones).mount(el);
}
