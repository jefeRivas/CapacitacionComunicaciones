<!-- Ventana de la programación semanal: cumpleaños, quién sirve cada día, eventos, notas e imagen para compartir. -->
<script setup lang="ts">
import { ref, reactive, computed, watch } from 'vue';
import { estado } from '../estado.ts';
import { db, auth } from '../firebase.ts';
import { showAlert } from '../ui/alerta.ts';
import { hoyColombia, fechaLarga } from '../util/fechas.ts';
import { dbDiagnostico } from '../util/diagnostico.ts';
import { cumpleanosAMostrar, textoSemanaCumple } from './cumpleanos.ts';
import { fmtEvento, eventoDia, eventoHora, eventosProximos } from './eventos.ts';
import { buildScheduleBlob, scheduleFileName } from './imagen.ts';
import { triggerDownload } from '../util/lienzo.ts';
import { panelSemana } from './panel.ts';

const modal = ref<HTMLElement | null>(null);
const s = computed(() => estado.semana);
const cumples = computed(() => cumpleanosAMostrar(estado.equipo.miembros));
const eventos = computed(() => eventosProximos(estado.semana.eventos));
const notas = computed(() => estado.semana.notas || []);
const diaCO = (ms: number) => fmtEvento(ms, { year: 'numeric', month: '2-digit', day: '2-digit' });
const mes = (ms: number) => fmtEvento(ms, { month: 'short' }).replace('.', '');

// Si se abre antes de que lleguen los datos de la base de datos, se muestra "Cargando…" hasta que llegue algo.
const cargando = ref(false);
watch(() => [estado.semana, estado.equipo, estado.dbError], () => { cargando.value = false; });

function abrir() {
    cargando.value = !!(auth && db && estado.dbRaw.semana === undefined);
    modal.value!.classList.add('open'); document.body.classList.add('overflow-hidden');
}
function cerrar() { modal.value!.classList.remove('open'); document.body.classList.remove('overflow-hidden'); }
Object.assign(panelSemana, { abrir, cerrar });

// ---- Imagen para descargar o compartir ----
const ocupado = reactive({ descargar: false, compartir: false });
let puedeCompartir = false;   // el botón "Compartir" (WhatsApp, etc.) solo aparece si el dispositivo lo permite
try {
    const probe = new File([new Blob(['x'])], 'p.png', { type: 'image/png' });
    puedeCompartir = !!(navigator.canShare && navigator.canShare({ files: [probe] }));
} catch (e) { /* sin compartir */ }

async function conImagen(clave: 'descargar' | 'compartir', fn: (blob: Blob, name: string) => Promise<void>) {
    ocupado[clave] = true;
    try {
        const blob = await buildScheduleBlob();
        if (!blob) throw new Error('blob vacío');
        await fn(blob, scheduleFileName());
    } catch (e) { console.error(e); showAlert('No se pudo generar la imagen', 'Inténtalo de nuevo. Si el problema continúa, toma una captura de pantalla de la programación.', true); }
    finally { ocupado[clave] = false; }
}
const descargar = () => conImagen('descargar', async (blob, name) => triggerDownload(blob, name));
const compartir = () => conImagen('compartir', async (blob, name) => {
    try { await navigator.share({ files: [new File([blob], name, { type: 'image/png' })], title: estado.semana.titulo || 'Programación' }); }
    catch (e) { if (e && (e as Error).name !== 'AbortError') triggerDownload(blob, name); }
});
</script>

<template>
    <div id="weekly-modal" ref="modal" class="modal-overlay fixed inset-0 z-[100] items-center justify-center p-3 sm:p-6 bg-slate-900/60" role="dialog" aria-modal="true" aria-labelledby="weekly-title" @click.self="cerrar">
        <div id="weekly-card" class="modal-card bg-white rounded-2xl shadow-2xl w-full max-w-3xl max-h-[92vh] overflow-y-auto border border-orange-100">
            <div class="bg-gradient-to-r from-orange-600 to-orange-500 text-white px-5 sm:px-8 py-5 rounded-t-2xl relative">
                <button id="weekly-close" aria-label="Cerrar" class="absolute top-3 right-3 w-9 h-9 rounded-full bg-white/20 hover:bg-white/30 flex items-center justify-center transition-colors" @click="cerrar">
                    <i class="fa-solid fa-xmark"></i>
                </button>
                <p class="text-xs sm:text-sm font-semibold uppercase tracking-wide text-orange-100"><i class="fa-solid fa-church mr-1"></i> MMM Boston Medellín</p>
                <h2 class="text-2xl sm:text-3xl font-extrabold leading-tight mt-1 pr-8">Comunicaciones</h2>
                <p id="weekly-title" class="text-sm sm:text-lg font-semibold text-orange-50 mt-1">{{ s.titulo }}</p>
            </div>
            <div class="p-4 sm:p-8 space-y-6">
                <section id="weekly-cumple-container" :class="['rounded-xl p-4 sm:p-5 border border-pink-200 bg-gradient-to-r from-pink-50 via-amber-50 to-orange-50', { hidden: !cumples.length }]">
                    <h3 class="text-lg sm:text-xl font-extrabold text-pink-700 mb-1">🎂 ¡Cumpleaños esta semana!</h3>
                    <p class="text-sm text-slate-600 mb-3"><span id="weekly-cumple-rango">{{ textoSemanaCumple() }}</span> Celebremos y felicitemos a nuestros hermanos del equipo:</p>
                    <ul id="weekly-cumple" class="space-y-2">
                        <li v-for="c in cumples" :key="c.id + c.fecha" class="flex items-center gap-3 bg-white/80 rounded-lg px-3 py-2">
                            <span class="text-2xl">🎉</span>
                            <span class="text-slate-700"><strong class="text-slate-900">{{ c.nombre }}</strong> cumple años el <strong class="text-pink-700">{{ fechaLarga(c.fecha) }}</strong><template v-if="c.fecha === hoyColombia()">{{ ' ' }}<span class="ml-1 text-[11px] font-extrabold uppercase bg-pink-600 text-white rounded-full px-2 py-0.5 align-middle">¡Hoy!</span></template></span>
                        </li>
                    </ul>
                </section>
                <section>
                    <h3 class="text-lg sm:text-xl font-bold text-orange-800 mb-3"><i class="fa-solid fa-users-gear text-orange-500 mr-2"></i>Programación</h3>
                    <div id="weekly-table" class="hidden sm:block table-wrapper bg-white">
                        <p v-if="cargando" class="p-5 text-center text-slate-500">Cargando la programación desde la base de datos…<template v-if="estado.dbLento || estado.dbError"><br><span class="text-sm text-amber-700 font-semibold">{{ dbDiagnostico(estado.dbError) }}</span></template></p>
                        <table v-else>
                            <thead><tr><th>Rol</th><th v-for="(d, i) in s.dias" :key="i" class="text-center">{{ d }}</th></tr></thead>
                            <tbody>
                                <tr v-for="(r, rIdx) in s.roles" :key="rIdx"><td class="font-bold text-orange-800 whitespace-nowrap"><i :class="`fa-solid ${r.icono} text-orange-500 mr-2`"></i>{{ r.rol }}</td><td v-for="(p, i) in r.personas" :key="i" class="text-center font-semibold text-slate-700">{{ p }}</td></tr>
                            </tbody>
                        </table>
                    </div>
                    <div id="weekly-cards" class="sm:hidden grid gap-3">
                        <p v-if="cargando" class="p-5 text-center text-slate-500">Cargando la programación desde la base de datos…<template v-if="estado.dbLento || estado.dbError"><br><span class="text-sm text-amber-700 font-semibold">{{ dbDiagnostico(estado.dbError) }}</span></template></p>
                        <template v-else>
                            <div v-for="(d, i) in s.dias" :key="i" class="bg-orange-50 border border-orange-200 rounded-xl overflow-hidden"><div class="bg-orange-100 text-orange-800 font-bold px-4 py-2">{{ d }}</div><ul class="divide-y divide-orange-100">
                                <li v-for="(r, rIdx) in s.roles" :key="rIdx" class="flex items-center justify-between gap-3 px-4 py-2 text-sm"><span class="font-bold text-orange-800"><i :class="`fa-solid ${r.icono} text-orange-500 mr-2`"></i>{{ r.rol }}</span><span class="font-semibold text-slate-700 text-right">{{ r.personas[i] || '-' }}</span></li>
                            </ul></div>
                        </template>
                    </div>
                </section>
                <section id="weekly-eventos-container" :class="{ hidden: eventos.length === 0 }">
                    <h3 class="text-lg sm:text-xl font-bold text-orange-800 mb-3"><i class="fa-solid fa-calendar-check text-orange-500 mr-2"></i>Eventos</h3>
                    <ul id="weekly-eventos" class="grid gap-3">
                        <li v-for="e in eventos" :key="e.id" class="flex items-start gap-3 bg-white border border-orange-200 rounded-xl p-3 sm:p-4">
                            <div class="shrink-0 w-14 text-center rounded-lg bg-orange-100 text-orange-800 py-1.5">
                                <div class="text-[11px] font-bold uppercase leading-none">{{ mes(e.t) }}</div>
                                <div class="text-2xl font-extrabold leading-tight">{{ fmtEvento(e.t, { day: 'numeric' }) }}</div>
                            </div>
                            <div class="min-w-0">
                                <p class="font-bold text-slate-800">{{ e.titulo }}<template v-if="diaCO(e.t) === diaCO(Date.now())">{{ ' ' }}<span class="ml-1 text-[11px] font-bold uppercase bg-emerald-100 text-emerald-700 rounded-full px-2 py-0.5 align-middle">Hoy</span></template></p>
                                <p class="text-sm font-semibold text-orange-700"><i class="fa-regular fa-clock mr-1"></i>{{ eventoDia(e.t) }} · <span class="whitespace-nowrap">{{ eventoHora(e.t) }}</span></p>
                                <p v-if="String(e.descripcion || '').trim()" class="text-sm text-slate-600 mt-1 whitespace-pre-line">{{ String(e.descripcion).trim() }}</p>
                            </div>
                        </li>
                    </ul>
                </section>
                <section id="weekly-notes-container" :class="['bg-amber-50 border border-amber-200 rounded-xl p-4 sm:p-5', { hidden: notas.length === 0 }]">
                    <h3 class="text-lg sm:text-xl font-bold text-amber-900 mb-3"><i class="fa-solid fa-circle-exclamation text-amber-500 mr-2"></i>Tener en cuenta</h3>
                    <ul id="weekly-notes" class="space-y-3 text-slate-700">
                        <li v-for="(n, i) in notas" :key="i" class="flex items-start gap-3"><i :class="n.conIcono ? 'fa-solid fa-circle-exclamation text-amber-500 mt-1' : 'fa-solid fa-minus text-amber-300 mt-1'"></i><span>{{ n.texto }}</span></li>
                    </ul>
                </section>
                <div class="flex flex-wrap items-center justify-between gap-3">
                    <div class="flex flex-wrap gap-2">
                        <button id="weekly-download-btn" :disabled="ocupado.descargar" class="bg-white border-2 border-orange-300 text-orange-700 hover:bg-orange-50 font-bold py-2 px-5 rounded-full transition-colors text-sm" @click="descargar">
                            <template v-if="ocupado.descargar"><i class="fa-solid fa-spinner fa-spin mr-1"></i> Generando...</template>
                            <template v-else><i class="fa-solid fa-download mr-1"></i> Descargar imagen</template>
                        </button>
                        <button id="weekly-share-btn" :disabled="ocupado.compartir" :class="['bg-emerald-600 hover:bg-emerald-700 text-white font-bold py-2 px-5 rounded-full transition-colors text-sm', { hidden: !puedeCompartir }]" @click="compartir">
                            <template v-if="ocupado.compartir"><i class="fa-solid fa-spinner fa-spin mr-1"></i> Generando...</template>
                            <template v-else><i class="fa-solid fa-share-nodes mr-1"></i> Compartir</template>
                        </button>
                    </div>
                    <button class="bg-orange-500 hover:bg-orange-600 text-white font-bold py-2.5 px-8 rounded-full shadow-lg transition-transform transform hover:-translate-y-0.5" @click="cerrar">
                        Entendido
                    </button>
                </div>
            </div>
        </div>
    </div>
</template>
