// Monta el módulo de Aportes (Vue) dentro de <div id="aportes"> de index.html.
import { createApp } from 'vue';
import Aportes from './Aportes.vue';
export { panelAportes } from './panel.js';

export function montarAportes() {
    const el = document.getElementById('aportes');
    if (el) createApp(Aportes).mount(el);
}
