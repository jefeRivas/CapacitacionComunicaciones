// Monta la ventana de la programación semanal (Vue) dentro de <div id="semana"> de index.html.
import { createApp } from 'vue';
import Semana from './Semana.vue';
export { panelSemana } from './panel.js';

export function montarSemana() {
    const el = document.getElementById('semana');
    if (el) createApp(Semana).mount(el);
}
