<!-- Pestaña Solución de Problemas: lista editable desde Configurar, con buscador. -->
<script setup lang="ts">
import { ref, computed } from 'vue';
import { estado } from '../estado.ts';
import type { Problema } from '../tipos.ts';

const buscar = ref('');
// Texto de cada fila tal como se lee en pantalla (para buscar en problema, causas y qué revisar)
const textoFila = (p: Problema) => [p.problema, p.causas, p.revisar].map(t => String(t ?? '').replace(/\s+/g, ' ').trim()).join('\t').toLowerCase();
const q = computed(() => buscar.value.trim().toLowerCase());
const visible = (p: Problema) => !q.value || textoFila(p).includes(q.value);
const visibles = computed(() => estado.problemas.filter(visible).length);
</script>

<template>
    <h2 class="text-3xl font-extrabold text-orange-800 mb-2 flex items-center gap-3"><i class="fa-solid fa-screwdriver-wrench text-orange-500"></i> Solución de Problemas</h2>
    <p class="text-slate-600 mb-4">Regla general: avisa por radio, revisa lo más simple primero (cables, encendido, mute) y cambia <strong>una cosa a la vez</strong>.</p>

    <div class="relative mb-4 max-w-md">
        <i class="fa-solid fa-magnifying-glass absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"></i>
        <input id="problem-search" v-model="buscar" type="search" placeholder="Buscar problema (ej. audio, textos, cámara)..." class="w-full border border-orange-200 bg-white rounded-full pl-10 pr-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-orange-400">
    </div>

    <div class="table-wrapper bg-white mb-4">
        <table class="problem-table">
            <thead>
                <tr><th>Problema</th><th>Posibles causas</th><th>Qué revisar</th></tr>
            </thead>
            <tbody id="problem-rows">
                <tr v-for="(p, i) in estado.problemas" v-show="visible(p)" :key="p.id || i"><td data-label="Problema"><strong>{{ p.problema }}</strong></td><td data-label="Posibles causas">{{ p.causas }}</td><td data-label="Qué revisar">{{ p.revisar }}</td></tr>
            </tbody>
        </table>
    </div>
    <p id="problem-none" :class="['text-center text-slate-500 py-4', { hidden: estado.problemas.length > 0 }]"><i class="fa-regular fa-face-meh mr-1"></i> Aún no hay problemas registrados.</p>
    <p id="problem-empty" :class="['text-center text-slate-500 py-4', { hidden: visibles > 0 || estado.problemas.length === 0 }]"><i class="fa-regular fa-face-meh mr-1"></i> No encontramos ese problema. Avisa al líder del equipo.</p>
    <div class="bg-amber-50 border border-amber-200 rounded-xl p-5 text-sm text-amber-900 flex gap-3">
        <i class="fa-solid fa-circle-info text-xl text-amber-500 flex-shrink-0"></i>
        <p><strong>Importante:</strong> si un problema no se resuelve en un par de minutos, comunícalo al líder del equipo. Es mejor pedir ayuda a tiempo que arriesgar el servicio.</p>
    </div>
</template>
