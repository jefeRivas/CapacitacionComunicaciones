<!-- Datos de un miembro del equipo para editar: nombre, si está activo, habilidades, días y cumpleaños.
     Se usa en la vista de tarjetas y al desplegar una fila de la lista (ahí el activo/inactivo está en la misma fila). -->
<script setup lang="ts">
import { estado } from '../estado.ts';
import { MESES, hoyColombia } from '../util/fechas.ts';
import { DIAS_MES, cumpleanosDeSemana } from '../programacion/cumpleanos.ts';
import { DIAS_SERVICIO, diasDe } from '../programacion/dias.ts';
import type { Miembro, MiembroUI } from '../tipos.ts';

// «m» es el miembro del borrador de Configurar: se edita aquí mismo y se guarda con «Guardar Cambios»
const props = defineProps<{ m: MiembroUI; roles: string[]; felicitando: boolean; enLista?: boolean }>();
const emit = defineEmits<{ eliminar: []; felicitar: [] }>();

const esHoy = (m: Miembro) => cumpleanosDeSemana(hoyColombia(), [m], 1).length > 0;
function cambioCumple(m: MiembroUI) {
    const d = +m.uiDia, mm = +m.uiMes;
    if (d && mm && d > DIAS_MES[mm - 1]) m.uiDia = String(DIAS_MES[mm - 1]);
    const dd = +m.uiDia;
    m.cumple = dd && mm ? `${String(mm).padStart(2, '0')}-${String(dd).padStart(2, '0')}` : '';
}
const quitarCumple = (m: MiembroUI) => { m.cumple = ''; m.uiDia = ''; m.uiMes = ''; };
function cambiarSkill(m: Miembro, rn: string, on: boolean) { m.skills = props.roles.filter(x => x === rn ? on : m.skills.includes(x)); }
function cambiarDia(m: Miembro, k: string, on: boolean) { const ds = diasDe(m); m.dias = DIAS_SERVICIO.map(d => d.k).filter(x => x === k ? on : ds.includes(x)); }
</script>

<template>
    <div :class="`rounded-xl border ${m.activo || enLista ? 'border-slate-200 bg-white' : 'border-slate-200 bg-slate-100 opacity-75'} p-3`">
        <div class="flex flex-wrap items-center gap-3">
            <input v-model="m.nombre" type="text" placeholder="Nombre del miembro" class="m-name flex-1 min-w-[180px] border border-slate-300 p-2 rounded text-sm font-semibold focus:ring-1 focus:ring-marca-500 outline-none">
            <label v-if="!enLista" :class="`flex items-center gap-2 text-sm font-bold ${m.activo ? 'text-emerald-700' : 'text-slate-500'} cursor-pointer`">
                <input v-model="m.activo" type="checkbox" class="m-active w-4 h-4 accent-emerald-600"> {{ m.activo ? 'Activo' : 'Inactivo' }}
            </label>
            <button class="m-del text-red-400 hover:text-red-600 p-2" title="Eliminar miembro" @click="emit('eliminar')"><i class="fa-solid fa-trash"></i></button>
        </div>
        <div class="flex flex-wrap gap-x-4 gap-y-1 mt-3">
            <span class="text-xs font-bold text-slate-500 uppercase self-center">Habilidades:</span>
            <label v-for="rn in roles" :key="rn" class="flex items-center gap-1.5 text-sm text-slate-700 cursor-pointer"><input type="checkbox" class="m-skill w-4 h-4 accent-marca-500" :value="rn" :checked="m.skills.includes(rn)" @change="cambiarSkill(m, rn, ($event.target as HTMLInputElement).checked)"> {{ rn }}</label>
        </div>
        <div class="flex flex-wrap gap-x-4 gap-y-1 mt-2">
            <span class="text-xs font-bold text-slate-500 uppercase self-center">Puede servir:</span>
            <label v-for="d in DIAS_SERVICIO" :key="d.k" class="flex items-center gap-1.5 text-sm text-slate-700 cursor-pointer"><input type="checkbox" class="m-dia w-4 h-4 accent-sky-600" :value="d.k" :checked="diasDe(m).includes(d.k)" @change="cambiarDia(m, d.k, ($event.target as HTMLInputElement).checked)"> {{ d.l }}</label>
            <span v-if="diasDe(m).length === 0" class="text-xs font-bold text-amber-600 self-center"><i class="fa-solid fa-triangle-exclamation mr-1"></i>No aparecerá en ningún día</span>
        </div>
        <div class="flex flex-wrap items-center gap-2 mt-2">
            <span class="text-xs font-bold text-slate-500 uppercase">🎂 Cumpleaños:</span>
            <select v-model="m.uiDia" class="m-cumple-dia border border-slate-300 bg-white p-1.5 rounded text-sm" aria-label="Día de cumpleaños" @change="cambioCumple(m)"><option value="">Día</option><option v-for="d in 31" :key="d" :value="String(d)">{{ d }}</option></select>
            <select v-model="m.uiMes" class="m-cumple-mes border border-slate-300 bg-white p-1.5 rounded text-sm" aria-label="Mes de cumpleaños" @change="cambioCumple(m)"><option value="">Mes</option><option v-for="(n, i) in MESES" :key="i" :value="String(i + 1)">{{ n }}</option></select>
            <button v-if="m.cumple" type="button" class="m-cumple-quitar text-xs font-bold text-slate-400 hover:text-red-500" title="Quitar cumpleaños" @click="quitarCumple(m)"><i class="fa-solid fa-xmark"></i> Quitar</button>
            <template v-if="esHoy(m)">
                <span class="text-[11px] font-extrabold uppercase bg-pink-600 text-white rounded-full px-2 py-0.5">🎉 ¡Hoy!</span>
                <button v-if="estado.pushVapid" type="button" :disabled="felicitando" class="m-felicitar text-xs font-bold px-2.5 py-1 rounded-lg bg-pink-50 border border-pink-200 text-pink-700 hover:bg-pink-100" @click="emit('felicitar')">
                    <template v-if="felicitando"><i class="fa-solid fa-spinner fa-spin"></i> Enviando…</template>
                    <template v-else><i class="fa-solid fa-paper-plane mr-1"></i>Felicitar ahora</template>
                </button>
            </template>
        </div>
    </div>
</template>
