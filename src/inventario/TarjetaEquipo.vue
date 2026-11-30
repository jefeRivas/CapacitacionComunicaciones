<!-- Tarjeta de un equipo del inventario (vista en tarjetas y detalle desplegado de la vista en lista). -->
<script setup lang="ts">
import { computed } from 'vue';
import { estadoDe, catDe, fechaCorta, fechaHora } from './datos.ts';
import type { EquipoInv, ReporteInv } from '../tipos.ts';

const props = withDefaults(defineProps<{
    e: EquipoInv;                          // el equipo
    admin?: boolean;                       // ¿hay sesión de administrador?
    reportes?: ReporteInv[];
    ocupado: Record<string, boolean>;      // acciones en curso (para mostrar "Un momento…")
}>(), { admin: false, reportes: () => [] });
const emit = defineEmits<{ accion: [accion: string, id: string] }>();

const est = computed(() => estadoDe(props.e));
const cat = computed(() => catDe(props.e.categoria));
const reps = computed(() => props.reportes.filter(r => r.equipoId === props.e.id));
const abiertos = computed(() => reps.value.filter(r => r.estado !== 'resuelto').sort((a, b) => b.fecha - a.fecha));
const resueltos = computed(() => reps.value.filter(r => r.estado === 'resuelto').sort((a, b) => (b.resuelto || 0) - (a.resuelto || 0)));
const detalle = computed(() => [props.e.marca, props.e.referencia].filter(Boolean).join(' · '));
const datos = computed(() => [
    ['fa-location-dot', props.e.ubicacion],
    ['fa-calendar-plus', props.e.fechaIngreso ? 'Ingreso ' + fechaCorta(props.e.fechaIngreso) : ''],
    ['fa-barcode', props.e.serie ? 'Serie ' + props.e.serie : '']
].filter(d => d[1]));
const enCurso = (acc: string, id: string) => !!props.ocupado[acc + ':' + id];
</script>

<template>
    <article :class="`bg-white border ${est.borde} rounded-2xl p-4 shadow-sm flex flex-col gap-3`">
        <div class="flex items-start gap-3">
            <div class="w-11 h-11 rounded-xl bg-orange-100 text-orange-600 flex items-center justify-center text-lg shrink-0"><i :class="`fa-solid ${cat.i}`"></i></div>
            <div class="min-w-0 flex-1">
                <div class="flex flex-wrap items-center gap-x-2 text-xs font-bold text-slate-500"><span v-if="e.codigo" class="bg-slate-800 text-white rounded px-1.5 py-0.5">{{ e.codigo }}</span><span>{{ e.categoria || 'Otros' }}</span></div>
                <h3 class="font-extrabold text-slate-800 text-lg leading-tight mt-0.5">{{ e.nombre }}<template v-if="(e.cantidad || 1) > 1">{{ ' ' }}<span class="text-sm font-bold text-slate-500">× {{ e.cantidad }}</span></template></h3>
                <p v-if="detalle" class="text-sm text-slate-600">{{ detalle }}</p>
            </div>
            <span :class="`shrink-0 text-xs font-extrabold rounded-full px-2.5 py-1 ${est.badge}`"><i :class="`fa-solid ${est.i} mr-1`"></i>{{ est.l }}</span>
        </div>
        <div class="flex flex-wrap gap-x-4 gap-y-1 text-xs font-semibold text-slate-600">
            <span v-for="d in datos" :key="d[0]" class="inline-flex items-center gap-1"><i :class="`fa-solid ${d[0]} text-slate-400`"></i>{{ d[1] }}</span>
            <button v-if="admin" type="button" data-acc="uso" :data-id="e.id" :disabled="enCurso('uso', e.id)" :class="`inline-flex items-center gap-2 font-bold ${e.enUso ? 'text-sky-700' : 'text-slate-500'}`" title="Cambiar «En uso»" @click="emit('accion', 'uso', e.id)">
                <template v-if="enCurso('uso', e.id)"><i class="fa-solid fa-spinner fa-spin mr-2"></i>Un momento…</template>
                <template v-else><span :class="['inv-switch', { on: e.enUso }]"></span>{{ e.enUso ? 'En uso' : 'Sin usar' }}</template>
            </button>
            <span v-else :class="`inline-flex items-center gap-1 font-bold ${e.enUso ? 'text-sky-700' : 'text-slate-400'}`"><i :class="`fa-solid ${e.enUso ? 'fa-toggle-on' : 'fa-toggle-off'}`"></i>{{ e.enUso ? 'En uso' : 'Sin usar' }}</span>
        </div>
        <p v-if="e.observaciones" class="text-sm text-slate-600 bg-slate-50 rounded-lg px-3 py-2 whitespace-pre-line">{{ e.observaciones }}</p>
        <div v-if="abiertos.length" class="bg-amber-50 border border-amber-200 rounded-xl p-3 space-y-2">
            <p class="text-xs font-extrabold uppercase text-amber-700"><i class="fa-solid fa-triangle-exclamation mr-1"></i>Novedades abiertas ({{ abiertos.length }})</p>
            <div v-for="r in abiertos" :key="r.id" class="text-sm text-slate-700 border-t border-amber-200/70 pt-2 first-of-type:border-0 first-of-type:pt-0">
                <p class="font-semibold">{{ r.texto }}</p>
                <p class="text-xs text-slate-500">{{ r.autor }} · {{ fechaHora(r.fecha) }}</p>
                <div v-if="admin" class="flex gap-2 mt-1.5">
                    <button type="button" data-acc="resolver" :data-id="r.id" class="text-xs font-bold px-2.5 py-1 rounded-lg bg-emerald-600 text-white hover:bg-emerald-700" @click="emit('accion', 'resolver', r.id)"><i class="fa-solid fa-check mr-1"></i>Resuelta</button>
                    <button type="button" data-acc="borrarRep" :data-id="r.id" :disabled="enCurso('borrarRep', r.id)" class="text-xs font-bold px-2.5 py-1 rounded-lg bg-white border border-slate-300 text-slate-600 hover:bg-slate-100" @click="emit('accion', 'borrarRep', r.id)">
                        <template v-if="enCurso('borrarRep', r.id)"><i class="fa-solid fa-spinner fa-spin mr-2"></i>Un momento…</template>
                        <template v-else><i class="fa-solid fa-trash mr-1"></i>Borrar</template>
                    </button>
                </div>
            </div>
        </div>
        <details v-if="resueltos.length" class="text-sm">
            <summary class="cursor-pointer text-xs font-bold text-slate-500 hover:text-slate-700"><i class="fa-solid fa-clock-rotate-left mr-1"></i>Historial de novedades ({{ resueltos.length }})</summary>
            <ul class="mt-2 space-y-2">
                <li v-for="r in resueltos" :key="r.id" class="border-l-2 border-emerald-300 pl-3">
                    <p class="text-slate-700">{{ r.texto }} <span class="text-xs text-slate-400">— {{ r.autor }}, {{ fechaHora(r.fecha) }}</span></p>
                    <p class="text-xs text-emerald-700 font-semibold"><i class="fa-solid fa-check mr-1"></i>Resuelta {{ fechaHora(r.resuelto) }}{{ r.nota ? ': ' + r.nota : '' }}</p>
                </li>
            </ul>
        </details>
        <div class="flex flex-wrap gap-2 mt-auto pt-1">
            <button type="button" data-acc="reportar" :data-id="e.id" class="inline-flex items-center gap-2 px-3 py-2 rounded-lg border-2 border-amber-300 text-amber-700 hover:bg-amber-50 font-bold text-sm" @click="emit('accion', 'reportar', e.id)"><i class="fa-solid fa-triangle-exclamation"></i> Reportar novedad</button>
            <template v-if="admin">
                <button type="button" data-acc="editar" :data-id="e.id" class="inline-flex items-center gap-2 px-3 py-2 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-sm" @click="emit('accion', 'editar', e.id)"><i class="fa-solid fa-pen"></i> Editar</button>
                <button type="button" data-acc="eliminar" :data-id="e.id" :disabled="enCurso('eliminar', e.id)" class="inline-flex items-center gap-2 px-3 py-2 rounded-lg text-red-500 hover:bg-red-50 font-bold text-sm ml-auto" title="Eliminar equipo" @click="emit('accion', 'eliminar', e.id)">
                    <template v-if="enCurso('eliminar', e.id)"><i class="fa-solid fa-spinner fa-spin mr-2"></i>Un momento…</template>
                    <template v-else><i class="fa-solid fa-trash"></i></template>
                </button>
            </template>
        </div>
    </article>
</template>
