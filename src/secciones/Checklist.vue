<!-- Pestaña Checklist del servicio: puntos por rol (Antes / Durante / Después); lo marcado se guarda en este navegador. -->
<script setup lang="ts">
import { ref, reactive, computed } from 'vue';
import { CHECK_DATA, COLS, type SeccionCheck } from '../datos/checklist.ts';

const STORAGE_KEY_CHECK = 'comunicaciones-checklist-v4';
type Marcas = Record<string, boolean>;
function loadChecks(): Marcas { try { return JSON.parse(localStorage.getItem(STORAGE_KEY_CHECK) as string) || {}; } catch (e) { return {}; } }
function saveChecks(s: Marcas) { try { localStorage.setItem(STORAGE_KEY_CHECK, JSON.stringify(s)); } catch (e) { /* sin almacenamiento */ } }

const marcados = reactive<Marcas>({ ...loadChecks() });
const filtro = ref('all');
const idsDe = (sec: SeccionCheck): string[] => COLS.flatMap(col => sec[col.key].map(([cid]) => cid));
const progreso = (ids: string[]) => {
    const hechos = ids.filter(id => marcados[id]).length, pct = ids.length ? Math.round((hechos / ids.length) * 100) : 0;
    return { texto: `${hechos} de ${ids.length} (${pct}%)`, pct };
};
const total = computed(() => progreso(CHECK_DATA.flatMap(idsDe)));
const porSeccion = computed(() => Object.fromEntries(CHECK_DATA.map(sec => [sec.id, progreso(idsDe(sec))])));

function marcar(id: string, valor: boolean) {
    marcados[id] = valor;
    const s = loadChecks(); s[id] = valor; saveChecks(s);   // se relee por si hay otra pestaña abierta
}
function reiniciar() {
    if (!confirm('¿Reiniciar todo el checklist?')) return;
    Object.keys(marcados).forEach(k => delete marcados[k]); saveChecks({});
}
</script>

<template>
    <div class="flex flex-wrap items-center justify-between gap-3 mb-4">
        <h2 class="text-3xl font-extrabold text-orange-800 flex items-center gap-3"><i class="fa-solid fa-list-check text-orange-500"></i> Checklist del Servicio</h2>
        <button class="text-sm font-bold border-2 border-slate-300 text-slate-600 hover:bg-slate-50 px-4 py-2 rounded-lg transition-colors" @click="reiniciar">
            <i class="fa-solid fa-rotate-left mr-1"></i> Reiniciar checklist
        </button>
    </div>
    <p class="text-slate-600 mb-4">Marca cada punto a medida que lo completas. Tu progreso se guarda en este navegador. <strong>Antes:</strong> domingos 1 hora antes, entre semana media hora antes.</p>

    <!-- Filtro por rol -->
    <div id="check-filters" class="hidden sm:flex gap-2 overflow-x-auto hide-scrollbar pb-2 mb-4">
        <span class="self-center text-sm font-bold text-slate-500 mr-1 whitespace-nowrap"><i class="fa-solid fa-filter mr-1"></i>Mostrar:</span>
        <button :class="['chip', { on: filtro === 'all' }]" data-filter="all" @click="filtro = 'all'">Todos</button><button v-for="s in CHECK_DATA" :key="s.id" :class="['chip', { on: filtro === s.id }]" :data-filter="s.id" @click="filtro = s.id">{{ s.title.split(' ')[0] }}</button>
    </div>
    <!-- Móvil: lista desplegable (evita deslizar de lado y cambiar de pestaña) -->
    <div class="sm:hidden mb-4">
        <label for="check-filter-select" class="block text-sm font-bold text-slate-500 mb-1"><i class="fa-solid fa-filter mr-1"></i>Mostrar:</label>
        <select id="check-filter-select" v-model="filtro" class="w-full border-2 border-orange-200 bg-white text-orange-800 font-bold rounded-xl px-4 py-3 text-base focus:outline-none focus:ring-2 focus:ring-orange-400"><option value="all">Todos</option><option v-for="s in CHECK_DATA" :key="s.id" :value="s.id">{{ s.title }}</option></select>
    </div>

    <div class="bg-white rounded-xl border border-orange-100 shadow-sm p-4 mb-6">
        <div class="flex justify-between text-sm font-bold text-slate-500 mb-2">
            <span>Progreso total</span><span id="check-progress-text">{{ total.texto }}</span>
        </div>
        <div class="w-full bg-orange-100 rounded-full h-3 overflow-hidden">
            <div id="check-progress-bar" class="bg-orange-500 h-3 rounded-full transition-all" :style="{ width: total.pct + '%' }"></div>
        </div>
    </div>

    <div id="check-sections" class="space-y-8 mb-8">
        <section v-for="sec in CHECK_DATA" v-show="filtro === 'all' || filtro === sec.id" :key="sec.id" :data-section="sec.id" class="bg-white rounded-2xl border border-orange-100 shadow-sm overflow-hidden">
            <div :class="`${sec.head} text-white px-6 py-3 font-bold text-xl flex items-center justify-between gap-2`">
                <span class="flex items-center gap-2"><i :class="`fa-solid ${sec.icon}`"></i> {{ sec.title }}</span>
                <span class="text-sm font-semibold" :data-section-text="sec.id">{{ porSeccion[sec.id].texto }}</span>
            </div>
            <div :class="`w-full ${sec.track} h-2`"><div :data-section-bar="sec.id" :class="`${sec.bar} h-2 transition-all`" :style="{ width: porSeccion[sec.id].pct + '%' }"></div></div>
            <div class="grid lg:grid-cols-3 gap-6 p-5">
                <div v-for="col in COLS" :key="col.key">
                    <h3 :class="`font-bold ${col.cls} mb-2`"><i :class="`${col.icon} mr-2`"></i>{{ col.label }}</h3>
                    <label v-for="[cid, txt] in sec[col.key]" :key="cid" class="check-item"><input type="checkbox" :data-check="cid" :checked="!!marcados[cid]" @change="marcar(cid, ($event.target as HTMLInputElement).checked)"><span class="text-sm text-slate-700">{{ txt }}</span></label>
                </div>
            </div>
        </section>
    </div>
</template>
