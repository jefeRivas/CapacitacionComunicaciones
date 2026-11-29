// Monta el botón de la campana (Vue) dentro de <span id="campana"> del encabezado de index.html.
import { createApp } from 'vue';
import Campana from './Campana.vue';

export function montarCampana() {
    const el = document.getElementById('campana');
    if (el) createApp(Campana).mount(el);
}
