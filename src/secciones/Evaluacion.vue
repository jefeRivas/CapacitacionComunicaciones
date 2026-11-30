<!-- Pestaña Evaluación: cuestionario con explicación después de cada respuesta y recomendaciones al final. -->
<script setup lang="ts">
import { ref, computed } from 'vue';
import { quizData } from '../datos/evaluacion.ts';

const STORAGE_KEY_QUIZ = 'comunicaciones-quiz-last';
const fase = ref('intro');          // 'intro' | 'pregunta' | 'resultados'
const actual = ref(0);
const elegida = ref<number | null>(null);          // índice de la opción elegida en la pregunta actual (null = sin responder)
const puntaje = ref(0);
const temasFallados = ref<{ id: string; name: string }[]>([]);      // [{ id, name }] sin repetir
const porModulo = ref<Record<string, { name: string; ok: number; total: number }>>({});          // { tema: { name, ok, total } }
const ultimo = ref(leerUltimo());

function leerUltimo() {
    try { const last = JSON.parse(localStorage.getItem(STORAGE_KEY_QUIZ) as string); return last ? `Tu último resultado: ${last.score} de ${last.total} (${last.date})` : ''; } catch (e) { return ''; }
}
// El texto se conserva aunque falle la lectura (igual que antes: solo se reemplaza si hay un resultado guardado)
function mostrarUltimo() { const t = leerUltimo(); if (t) ultimo.value = t; }

const q = computed(() => quizData[actual.value]);
const respondida = computed(() => elegida.value !== null);
const acerto = computed(() => elegida.value === q.value.answer);

function iniciar() {
    actual.value = 0; puntaje.value = 0; temasFallados.value = []; porModulo.value = {}; elegida.value = null;
    fase.value = 'pregunta';
}
window.startQuiz = iniciar;   // lo usan las pruebas automáticas

function elegir(i: number) {
    if (respondida.value) return;
    const p = q.value;
    const stat = porModulo.value[p.topic] || (porModulo.value[p.topic] = { name: p.moduleName, ok: 0, total: 0 });
    stat.total++;
    elegida.value = i;
    if (i === p.answer) { puntaje.value++; stat.ok++; }
    else if (!temasFallados.value.some(t => t.id === p.topic && t.name === p.moduleName)) temasFallados.value.push({ id: p.topic, name: p.moduleName });
}
function claseOpcion(i: number) {
    const base = 'w-full text-left p-4 rounded-xl border-2 transition-all font-semibold text-slate-700 option-btn';
    if (!respondida.value) return base + ' border-slate-200 hover:border-orange-400 hover:bg-orange-50';
    const p = q.value;
    if (i === elegida.value) return base + (i === p.answer ? ' border-emerald-500 bg-emerald-50 text-emerald-800 opacity-100' : ' border-red-500 bg-red-50 text-red-800 opacity-100') + ' cursor-not-allowed';
    if (i === p.answer) return base + ' border-emerald-500 bg-emerald-50 opacity-100 cursor-not-allowed';
    return base + ' border-slate-200 opacity-50 cursor-not-allowed';
}
function siguiente() {
    actual.value++; elegida.value = null;
    if (actual.value >= quizData.length) terminar();
}

const pct = computed(() => Math.round((puntaje.value / quizData.length) * 100));
function terminar() {
    fase.value = 'resultados';
    try { localStorage.setItem(STORAGE_KEY_QUIZ, JSON.stringify({ score: puntaje.value, total: quizData.length, date: new Date().toLocaleDateString('es-CO') })); } catch (e) { /* sin almacenamiento */ }
}
const resultado = computed(() => pct.value === 100
    ? { icono: 'bg-emerald-100 text-emerald-500', i: 'fa-trophy', titulo: '¡Excelente Trabajo!', color: 'text-emerald-600' }
    : pct.value >= 70
        ? { icono: 'bg-orange-100 text-orange-500', i: 'fa-thumbs-up', titulo: '¡Muy Bien!', color: 'text-orange-600' }
        : { icono: 'bg-red-100 text-red-500', i: 'fa-triangle-exclamation', titulo: 'Hay oportunidad de mejora', color: 'text-red-600' });
const modulos = computed(() => Object.values(porModulo.value).map(s => {
    const p = Math.round(s.ok / s.total * 100);
    return { ...s, p, color: p === 100 ? 'bg-emerald-500' : p >= 60 ? 'bg-orange-500' : 'bg-red-500' };
}));
const repasar = (id: string) => window.openTab(id);
function volver() { fase.value = 'intro'; mostrarUltimo(); }
</script>

<template>
    <div class="max-w-3xl mx-auto">
        <h2 class="text-3xl font-extrabold text-orange-800 mb-2 text-center">Evaluación de Conocimientos</h2>
        <p class="text-center text-slate-500 mb-8">Comprueba qué tanto has aprendido.</p>

        <div id="quiz-container" class="bg-white rounded-2xl shadow-lg border border-orange-100 p-6 sm:p-10 relative overflow-hidden">
            <div id="quiz-intro" :class="['text-center', { hidden: fase !== 'intro' }]">
                <div class="w-24 h-24 bg-orange-100 text-orange-500 rounded-full flex items-center justify-center text-4xl mx-auto mb-6"><i class="fa-solid fa-clipboard-question"></i></div>
                <h3 class="text-2xl font-bold text-slate-800 mb-4">¿Listo para comenzar?</h3>
                <p class="text-slate-600 mb-2">El cuestionario consta de <strong id="quiz-count">{{ quizData.length }}</strong> preguntas de todos los módulos. Después de cada respuesta verás una breve explicación y al final te daremos recomendaciones personalizadas.</p>
                <p id="quiz-last" class="text-sm text-slate-400 mb-6">{{ ultimo }}</p>
                <button class="bg-orange-500 hover:bg-orange-600 text-white font-bold py-3 px-8 rounded-full shadow-lg transition-transform transform hover:-translate-y-1" @click="iniciar">Iniciar Evaluación</button>
            </div>

            <div id="quiz-question-area" :class="{ hidden: fase !== 'pregunta' }">
                <template v-if="q">
                    <div class="flex justify-between items-center mb-3 text-sm font-bold text-slate-400">
                        <span id="quiz-progress">Pregunta {{ actual + 1 }} de {{ quizData.length }}</span>
                        <span id="quiz-topic-badge" class="bg-orange-100 text-orange-700 px-3 py-1 rounded-full uppercase text-xs">{{ q.moduleName }}</span>
                    </div>
                    <div class="w-full bg-orange-100 rounded-full h-2 mb-6 overflow-hidden"><div id="quiz-bar" class="bg-orange-500 h-2 rounded-full transition-all" :style="{ width: (actual / quizData.length * 100) + '%' }"></div></div>
                    <h3 id="question-text" class="text-xl sm:text-2xl font-bold text-slate-800 mb-6 leading-tight">{{ q.question }}</h3>
                    <div id="options-container" class="space-y-3">
                        <button v-for="(opt, i) in q.options" :key="actual + ':' + i" :class="claseOpcion(i)" @click="elegir(i)">{{ opt }}<template v-if="respondida && i === elegida">{{ ' ' }}<i :class="acerto ? 'fa-solid fa-circle-check float-right text-xl text-emerald-500' : 'fa-solid fa-circle-xmark float-right text-xl text-red-500'"></i></template></button>
                    </div>
                    <div id="quiz-explanation" :class="respondida ? `mt-5 rounded-xl border p-4 text-sm ${acerto ? 'bg-emerald-50 border-emerald-200 text-emerald-900' : 'bg-amber-50 border-amber-200 text-amber-900'}` : 'hidden mt-5 rounded-xl border p-4 text-sm'"><template v-if="respondida"><strong>{{ acerto ? '¡Correcto!' : 'No es esa.' }}</strong> {{ q.why }}</template></div>
                    <div class="mt-8 flex justify-end">
                        <button id="next-btn" :class="['bg-slate-800 hover:bg-slate-900 text-white font-bold py-2 px-6 rounded-lg transition-colors', { hidden: !respondida }]" @click="siguiente">
                            <template v-if="actual === quizData.length - 1">Ver resultados <i class="fa-solid fa-flag-checkered ml-2"></i></template>
                            <template v-else>Siguiente <i class="fa-solid fa-arrow-right ml-2"></i></template>
                        </button>
                    </div>
                </template>
            </div>

            <div id="quiz-results" :class="['text-center', { hidden: fase !== 'resultados' }]">
                <div id="result-icon" :class="`w-24 h-24 mx-auto rounded-full flex items-center justify-center text-5xl mb-6 ${resultado.icono}`"><i :class="`fa-solid ${resultado.i}`"></i></div>
                <h3 id="result-title" :class="`text-3xl font-bold mb-2 ${resultado.color}`">{{ resultado.titulo }}</h3>
                <p class="text-lg text-slate-600 mb-6">Tu puntuación: <span id="score-text" class="font-black text-2xl">{{ puntaje }} / {{ quizData.length }} ({{ pct }}%)</span></p>

                <div id="module-scores" class="grid sm:grid-cols-2 gap-3 text-left mb-6">
                    <div v-for="s in modulos" :key="s.name" class="bg-slate-50 border border-slate-200 rounded-lg p-3"><div class="flex justify-between text-sm font-bold text-slate-700 mb-1"><span>{{ s.name }}</span><span>{{ s.ok }}/{{ s.total }}</span></div><div class="w-full bg-slate-200 rounded-full h-2"><div :class="`${s.color} h-2 rounded-full`" :style="{ width: s.p + '%' }"></div></div></div>
                </div>

                <div id="recommendations-box" :class="['bg-orange-50 rounded-xl p-6 text-left border border-orange-200', { hidden: !temasFallados.length }]">
                    <h4 class="font-bold text-orange-800 mb-3 flex items-center"><i class="fa-solid fa-book-open mr-2"></i> Recomendaciones de Estudio:</h4>
                    <p class="text-sm text-slate-600 mb-3">Sugerimos repasar estos módulos:</p>
                    <ul id="recommendations-list" class="list-disc pl-5 space-y-2 text-orange-700 font-semibold">
                        <li v-for="t in temasFallados" :key="t.id + t.name"><button class="underline hover:text-orange-900 transition-colors" @click="repasar(t.id)">Repasar módulo de {{ t.name }}</button></li>
                    </ul>
                </div>

                <button class="mt-8 border-2 border-slate-300 text-slate-600 hover:bg-slate-50 font-bold py-2 px-6 rounded-lg transition-colors" @click="volver">Volver a intentar</button>
            </div>
        </div>
    </div>
</template>
