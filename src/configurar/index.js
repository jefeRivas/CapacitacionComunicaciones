// Monta la ventana de Configuración (Vue) dentro de <div id="configurar"> de index.html.
import { createApp } from 'vue';
import Configurar from './Configurar.vue';
export { panelConfig } from './panel.js';

export function montarConfigurar() {
    const el = document.getElementById('configurar');
    if (el) createApp(Configurar).mount(el);
}
