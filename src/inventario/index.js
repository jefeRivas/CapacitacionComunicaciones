// Monta la sección Inventario (Vue) dentro de <div id="inventario"> de index.html.
import { createApp } from 'vue';
import Inventario from './Inventario.vue';

export function montarInventario() {
    const el = document.getElementById('inventario');
    if (el) createApp(Inventario).mount(el);
}
