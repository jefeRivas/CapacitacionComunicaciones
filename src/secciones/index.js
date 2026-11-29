// Monta las pestañas Checklist, Problemas y Evaluación (Vue) dentro de sus <div class="tab-content"> de index.html.
import { createApp } from 'vue';
import Checklist from './Checklist.vue';
import Problemas from './Problemas.vue';
import Evaluacion from './Evaluacion.vue';

export function montarSecciones() {
    [['checklist', Checklist], ['problemas', Problemas], ['evaluacion', Evaluacion]].forEach(([id, C]) => {
        const el = document.getElementById(id);
        if (el) createApp(C).mount(el);
    });
}
