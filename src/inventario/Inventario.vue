<!-- Sección Inventario: todos ven los equipos en vivo; el administrador los gestiona y los miembros reportan novedades.
     Los cambios pasan por /api/inventario (ver api/inventario.js). -->
<script setup lang="ts">
import { ref, reactive, computed, watch, nextTick, onMounted } from 'vue';
import { estado, puente } from '../estado.ts';
import { db, haySesion } from '../firebase.ts';
import { showAlert } from '../ui/alerta.ts';
import { sinTildes, esc } from '../util/texto.ts';
import { apiInventario } from './api.ts';
import { INV_CATEGORIAS, INV_ESTADOS, estadoDe, catDe, fechaHora, hoyCO, COLUMNAS_INV } from './datos.ts';
import TarjetaEquipo from './TarjetaEquipo.vue';
import type { EquipoInv, ReporteInv, EstadoEquipo } from '../tipos.ts';

declare global { interface Window { cerrarModalInv?: () => void } }

const inv = computed(() => estado.inventario);
const eqs = computed(() => inv.value.equipos);
const admin = computed(() => haySesion(estado.usuario));

// ---------- Filtros y vista ----------
const busqueda = ref(''), fEstado = ref(''), fCategoria = ref(''), fUso = ref('');
const leerLS = (k: string) => { try { return localStorage.getItem(k) || ''; } catch (e) { return ''; } };
const guardarLS = (k: string, v: string) => { try { localStorage.setItem(k, v); } catch (e) { /* sin almacenamiento */ } };
const vista = ref(leerLS('inv_vista') === 'lista' ? 'lista' : 'tarjetas');
const elegirVista = (v: 'tarjetas' | 'lista') => { vista.value = v; guardarLS('inv_vista', v); };
const abiertosLista = reactive(new Set<string>());   // filas desplegadas en la vista lista
const alternarFila = (id: string) => { abiertosLista.has(id) ? abiertosLista.delete(id) : abiertosLista.add(id); };

const cuenta = (f: (e: EquipoInv) => unknown) => eqs.value.filter(f).length;
const chips = computed(() => [
    { k: '', l: 'Equipos', n: eqs.value.length, c: 'bg-white text-slate-800 border-slate-200', i: 'fa-boxes-stacked' },
    { k: 'bueno', l: 'Bueno', n: cuenta(e => e.estado === 'bueno'), c: INV_ESTADOS.bueno.chip, i: INV_ESTADOS.bueno.i },
    { k: 'novedad', l: 'Con novedad', n: cuenta(e => e.estado === 'novedad'), c: INV_ESTADOS.novedad.chip, i: INV_ESTADOS.novedad.i },
    { k: 'malo', l: 'Malo', n: cuenta(e => e.estado === 'malo'), c: INV_ESTADOS.malo.chip, i: INV_ESTADOS.malo.i },
    { k: 'uso', l: 'En uso', n: cuenta(e => e.enUso), c: 'bg-sky-50 text-sky-800', i: 'fa-plug-circle-check' }
]);
const chipSel = (c: { k: string }) => c.k === 'uso' ? fUso.value === 'si' : (!!c.k && fEstado.value === c.k);
function tocarChip(k: string) {
    if (k === 'uso') fUso.value = fUso.value === 'si' ? '' : 'si';
    else if (!k) { fEstado.value = ''; fCategoria.value = ''; fUso.value = ''; busqueda.value = ''; }
    else fEstado.value = fEstado.value === k ? '' : k;
}
// Categorías presentes (para el filtro)
const categorias = computed(() => [...new Set(eqs.value.map(e => e.categoria || 'Otros'))]
    .sort((a, b) => INV_CATEGORIAS.findIndex(c => c.n === a) - INV_CATEGORIAS.findIndex(c => c.n === b)));
watch(categorias, (cs) => { if (fCategoria.value && !cs.includes(fCategoria.value)) fCategoria.value = ''; });

const filtrados = computed(() => {
    const q = sinTildes(busqueda.value.trim());
    const fe = fEstado.value, fc = fCategoria.value, fu = fUso.value;
    return eqs.value.filter(e => {
        if (fe && e.estado !== fe) return false;
        if (fc && (e.categoria || 'Otros') !== fc) return false;
        if (fu && !!e.enUso !== (fu === 'si')) return false;
        if (q && !sinTildes([e.codigo, e.nombre, e.marca, e.referencia, e.serie, e.ubicacion, e.categoria, e.observaciones].join(' ')).includes(q)) return false;
        return true;
    }).sort((a, b) => {
        const orden: Record<EstadoEquipo, number> = { malo: 0, novedad: 1, bueno: 2 };
        return (orden[a.estado || 'bueno'] - orden[b.estado || 'bueno']) || String(a.codigo || a.nombre).localeCompare(String(b.codigo || b.nombre), 'es', { numeric: true });
    });
});
const conteo = computed(() => {
    if (estado.invCarga !== 'ok' || !filtrados.value.length) return '';
    const n = eqs.value.length;
    return filtrados.value.length === n ? `${n} equipo${n === 1 ? '' : 's'}` : `${filtrados.value.length} de ${n} equipos`;
});
const abiertosDe = (id: string) => inv.value.reportes.filter(r => r.equipoId === id && r.estado !== 'resuelto').length;

// ---------- Ventanas ----------
type Ventana = 'equipo' | 'reporte' | 'resolver';
const modal = ref<Ventana | null>(null);
async function abrir(m: Ventana) {
    if (modal.value === m) { modal.value = null; await nextTick(); }   // por si algo externo la cerró
    modal.value = m; document.body.classList.add('overflow-hidden');
}
function cerrar() { modal.value = null; document.body.classList.remove('overflow-hidden'); }

// Acciones en curso (muestran "Un momento…" en el botón)
const ocupado = reactive<Record<string, boolean>>({});
async function conOcupado<T>(k: string, fn: () => Promise<T>): Promise<T> {
    ocupado[k] = true;
    try { return await fn(); } finally { delete ocupado[k]; }
}

async function accion(acc: string, id: string) {
    const eq = eqs.value.find(e => e.id === id) as EquipoInv;
    try {
        if (acc === 'reportar') return abrirReporte(eq);
        if (acc === 'editar') return abrirEquipo(eq);
        if (acc === 'eliminar') {
            if (!confirm(`¿Eliminar «${eq.nombre}» del inventario? También se borrarán sus novedades.`)) return;
            await conOcupado('eliminar:' + id, () => apiInventario('eliminarEquipo', { id }, true));
            return;
        }
        if (acc === 'uso') { await conOcupado('uso:' + id, () => apiInventario('guardarEquipo', { equipo: { ...eq, enUso: !eq.enUso } }, true)); return; }
        if (acc === 'resolver') return abrirResolver(inv.value.reportes.find(r => r.id === id));
        if (acc === 'borrarRep') {
            if (!confirm('¿Borrar este reporte? Úsalo solo si el reporte es un error.')) return;
            await conOcupado('borrarRep:' + id, () => apiInventario('eliminarReporte', { reporteId: id }, true));
        }
    } catch (e) { showAlert('No se pudo completar', (e as Error).message, true); }
}

// ---------- Agregar / editar equipo ----------
const editando = ref<EquipoInv | null>(null);
const form = reactive({ nombre: '', codigo: '', categoria: 'Cámaras', marca: '', referencia: '', serie: '', ubicacion: '', cantidad: 1, fechaIngreso: '', estado: 'bueno' as EstadoEquipo, enUso: true, observaciones: '' });
let codigoAuto = '';
const nombreInput = ref<HTMLInputElement | null>(null);
const categoriasForm = computed(() => { const cs = INV_CATEGORIAS.map(c => c.n); if (form.categoria && !cs.includes(form.categoria)) cs.push(form.categoria); return cs; });
const ubicaciones = computed(() => [...new Set(eqs.value.map(x => x.ubicacion).filter(Boolean))]);
function siguienteCodigo(categoria: string | undefined) {
    const pre = catDe(categoria).p;
    const nums = eqs.value.map(e => String(e.codigo || '').toUpperCase().match(new RegExp('^' + pre + '-(\\d+)$'))).filter((m): m is RegExpMatchArray => !!m).map(m => +m[1]);
    return `${pre}-${String((nums.length ? Math.max(...nums) : 0) + 1).padStart(2, '0')}`;
}
function abrirEquipo(eq?: EquipoInv) {
    editando.value = eq || null;
    const e: Partial<EquipoInv> = eq || { categoria: 'Cámaras', cantidad: 1, estado: 'bueno', enUso: true, fechaIngreso: hoyCO() };
    Object.assign(form, {
        nombre: e.nombre ?? '', marca: e.marca ?? '', referencia: e.referencia ?? '', serie: e.serie ?? '', ubicacion: e.ubicacion ?? '',
        cantidad: e.cantidad || 1, fechaIngreso: e.fechaIngreso ?? '', observaciones: e.observaciones ?? '',
        categoria: e.categoria || 'Otros', estado: e.estado || 'bueno', enUso: !!e.enUso
    });
    codigoAuto = eq ? '' : siguienteCodigo(e.categoria);
    form.codigo = eq ? (e.codigo ?? '') : codigoAuto;
    abrir('equipo');
    setTimeout(() => nombreInput.value && nombreInput.value.focus(), 50);
}
function cambioCategoria() {
    if (!form.codigo.trim() || form.codigo === codigoAuto) { codigoAuto = siguienteCodigo(form.categoria); form.codigo = codigoAuto; }
}
async function guardarEquipo() {
    const equipo = {
        ...(editando.value ? { id: editando.value.id } : {}),
        nombre: form.nombre.trim(), codigo: form.codigo.trim(), categoria: form.categoria, marca: form.marca.trim(),
        referencia: form.referencia.trim(), serie: form.serie.trim(), ubicacion: form.ubicacion.trim(),
        cantidad: +form.cantidad || 1, fechaIngreso: form.fechaIngreso, observaciones: form.observaciones.trim(),
        estado: form.estado || 'bueno', enUso: form.enUso
    };
    if (!equipo.nombre) { showAlert('Falta el nombre', 'Escribe el nombre del equipo.', true); return; }
    try {
        await conOcupado('guardar', () => apiInventario('guardarEquipo', { equipo }, true));
        cerrar();
    } catch (e) { showAlert('No se pudo guardar', (e as Error).message, true); }
}

// ---------- Reportar novedad (cualquier miembro) ----------
const reportando = ref<EquipoInv | null>(null);
const rep = reactive({ autor: '', otro: '', texto: '', codigo: '' });
const otroInput = ref<HTMLInputElement | null>(null);
const nombresEquipo = ref<string[]>([]);
function abrirReporte(eq: EquipoInv | undefined) {
    if (!eq) return;
    reportando.value = eq;
    nombresEquipo.value = [...new Set((puente.miembros() || []).filter(m => m.activo && String(m.nombre || '').trim()).map(m => m.nombre.trim()))].sort((a, b) => a.localeCompare(b, 'es'));
    const guardado = leerLS('inv_autor');
    if (guardado && !nombresEquipo.value.includes(guardado)) { rep.autor = '__otro'; rep.otro = guardado; }
    else { rep.autor = nombresEquipo.value.includes(guardado) ? guardado : ''; rep.otro = ''; }
    rep.texto = ''; rep.codigo = leerLS('inv_codigo');
    abrir('reporte');
}
function cambioAutor() { if (rep.autor === '__otro') nextTick(() => otroInput.value && otroInput.value.focus()); }
async function enviarReporte() {
    const autor = (rep.autor === '__otro' ? rep.otro : rep.autor).trim();
    const texto = rep.texto.trim(), codigo = rep.codigo.trim();
    if (autor.length < 2) { showAlert('Falta tu nombre', 'Elige tu nombre de la lista (o escríbelo).', true); return; }
    if (texto.length < 3) { showAlert('Falta la novedad', 'Describe qué le pasa al equipo.', true); return; }
    if (!codigo) { showAlert('Falta el código', 'Escribe el código del grupo. Si no lo tienes, pídeselo al líder del equipo.', true); return; }
    const eq = reportando.value as EquipoInv;
    try {
        await conOcupado('reporte', () => apiInventario('reportar', { equipoId: eq.id, autor, texto, codigo }));
        guardarLS('inv_autor', autor); guardarLS('inv_codigo', codigo);
        cerrar();
        showAlert('¡Reporte enviado!', `Gracias, ${autor}. La novedad de «${eq.nombre}» quedó registrada y el administrador fue avisado.`);
    } catch (e) {
        const msg = (e as Error).message;
        if (/código/i.test(msg)) guardarLS('inv_codigo', '');
        showAlert('No se pudo enviar', msg, true);
    }
}

// ---------- Resolver novedad (administrador) ----------
const resolviendo = ref<ReporteInv | null>(null);
const res = reactive({ nota: '', estado: 'bueno' as EstadoEquipo, otrosAbiertos: 0, equipo: {} as Partial<EquipoInv> });
function abrirResolver(r: ReporteInv | undefined) {
    if (!r) return;
    resolviendo.value = r;
    const eq: Partial<EquipoInv> = eqs.value.find(e => e.id === r.equipoId) || {};
    res.equipo = eq;
    res.otrosAbiertos = inv.value.reportes.filter(x => x.equipoId === r.equipoId && x.estado !== 'resuelto' && x.id !== r.id).length;
    res.nota = '';
    res.estado = res.otrosAbiertos ? 'novedad' : (eq.estado === 'malo' ? 'malo' : 'bueno');
    abrir('resolver');
}
async function confirmarResolver() {
    try {
        await conOcupado('resolver', () => apiInventario('resolverReporte', { reporteId: resolviendo.value!.id, nota: res.nota.trim(), estadoFinal: res.estado }, true));
        cerrar();
    } catch (e) { showAlert('No se pudo guardar', (e as Error).message, true); }
}

// ---------- Avisos de nuevas novedades en el celular del administrador ----------
const avisosVisible = computed(() => admin.value && !!estado.pushVapid);
const avisosActivo = ref<boolean | null>(null);   // null = consultando
async function refrescarAvisos() {
    if (!avisosVisible.value) return;
    let activo = false;
    if (puente.pushActivo()) { try { activo = !!(await apiInventario('estado', { dispositivoId: puente.pushIdGuardado() }, true)).avisosEnEsteDispositivo; } catch (e) { /* sin respuesta: se muestra como inactivo */ } }
    avisosActivo.value = activo;
}
watch(() => [estado.usuario, estado.pushVapid, estado.pushCambio], refrescarAvisos, { immediate: true });
async function activarAvisos() {
    if (!puente.pushActivo()) { await puente.activarNotificaciones(); if (!puente.pushActivo()) return; }
    try {
        await conOcupado('avisos', () => apiInventario('registrarAvisos', { dispositivoId: puente.pushIdGuardado() }, true));
        showAlert('Avisos activados', 'Te llegará una notificación a este celular cada vez que alguien reporte una novedad de un equipo.');
    } catch (e) { showAlert('No se pudieron activar', (e as Error).message, true); }
    refrescarAvisos();
}

// ---------- Exportar ----------
const equiposParaInforme = () => [...eqs.value].sort((a, b) => String(a.codigo || a.nombre).localeCompare(String(b.codigo || b.nombre), 'es', { numeric: true }));
// La herramienta de Excel (SheetJS) viene incluida en la app y se descarga solo al exportar (archivo aparte).
// Nota de seguridad: las alertas conocidas de esta versión afectan solo a LEER archivos de Excel; aquí solo se crean.
async function cargarExcel() {
    try { return await import('xlsx'); }
    catch (e) { throw new Error('No se pudo descargar la herramienta de Excel. Revisa tu conexión.'); }
}
async function exportarExcel() {
    if (!eqs.value.length) { showAlert('Sin equipos', 'Aún no hay equipos para exportar.', true); return; }
    try {
        const XLSX = await cargarExcel();
        const filas = equiposParaInforme().map(e => Object.fromEntries(COLUMNAS_INV.map(([k, f]) => [k, f(e)])));
        const hoja = XLSX.utils.json_to_sheet(filas, { header: COLUMNAS_INV.map(c => c[0]) });
        hoja['!cols'] = [10, 28, 18, 14, 16, 14, 14, 9, 14, 13, 8, 40].map(w => ({ wch: w }));
        hoja['!autofilter'] = { ref: hoja['!ref'] as string };
        const libro = XLSX.utils.book_new();
        XLSX.utils.book_append_sheet(libro, hoja, 'Equipos');
        XLSX.writeFile(libro, `Inventario de equipos ${hoyCO()}.xlsx`);
    } catch (e) { showAlert('No se pudo exportar', (e as Error).message, true); }
}
function imprimir() {
    if (!eqs.value.length) { showAlert('Sin equipos', 'Aún no hay equipos para el informe.', true); return; }
    const lista = equiposParaInforme();
    const n = (k: EstadoEquipo) => lista.filter(e => e.estado === k).length;
    const [y, m, d] = hoyCO().split('-');
    // #inv-print está en index.html (hijo directo de <body>, necesario para la hoja de impresión)
    (document.getElementById('inv-print') as HTMLElement).innerHTML = `
        <div style="display:flex;justify-content:space-between;align-items:flex-end;border-bottom:3px solid #ea580c;padding-bottom:6px;margin-bottom:10px">
            <div><div style="font-size:11px;font-weight:800;color:#c2410c;letter-spacing:.05em">MMM BOSTON MEDELLÍN · COMUNICACIONES</div>
            <div style="font-size:22px;font-weight:800">Inventario de equipos</div></div>
            <div style="font-size:11px;color:#475569;text-align:right">Fecha: ${d}/${m}/${y}<br>Total: ${lista.length} · Bueno: ${n('bueno')} · Con novedad: ${n('novedad')} · Malo: ${n('malo')} · En uso: ${lista.filter(e => e.enUso).length}</div>
        </div>
        <table><colgroup>${[6, 13, 9, 7, 8, 7, 7, 5, 7, 7, 4, 20].map(w => `<col style="width:${w}%">`).join('')}</colgroup><thead><tr>${COLUMNAS_INV.map(c => `<th>${c[0]}</th>`).join('')}</tr></thead>
        <tbody>${lista.map(e => `<tr>${COLUMNAS_INV.map(([k, f]) => `<td${k === 'Estado' ? ` style="font-weight:800;color:${e.estado === 'malo' ? '#b91c1c' : e.estado === 'novedad' ? '#b45309' : '#047857'}"` : ''}>${esc(f(e))}</td>`).join('')}</tr>`).join('')}</tbody></table>`;
    document.body.classList.add('imprimiendo-inv');
    const fin = () => { document.body.classList.remove('imprimiendo-inv'); window.removeEventListener('afterprint', fin); };
    window.addEventListener('afterprint', fin);
    setTimeout(() => { window.print(); setTimeout(fin, 1000); }, 50);
}

// Compatibilidad: otras partes (y las pruebas) cierran las ventanas del inventario con esta función.
onMounted(() => { window.cerrarModalInv = () => cerrar(); });
</script>

<template>
    <div class="flex flex-wrap items-center justify-between gap-2 mb-2">
        <h2 class="text-3xl font-extrabold text-orange-800 flex items-center gap-3"><i class="fa-solid fa-boxes-stacked text-orange-500"></i> Inventario</h2>
        <button id="inv-login-btn" :class="['text-sm font-bold text-slate-500 hover:text-orange-700', { hidden: admin }]" @click="puente.iniciarSesion('inventario')"><i class="fa-solid fa-lock mr-1"></i><span class="underline">Administrar</span></button>
    </div>
    <p class="text-slate-600 mb-4">Equipos del ministerio y su estado. Si algo no funciona bien, toca <strong>Reportar novedad</strong> en el equipo.</p>

    <div id="inv-admin-bar" :class="[{ hidden: !admin }, 'bg-slate-800 text-white rounded-2xl p-3 sm:p-4 mb-4']">
        <div class="flex flex-wrap items-center gap-2">
            <span class="text-xs font-bold uppercase tracking-wide text-slate-300 mr-1"><i class="fa-solid fa-user-shield mr-1 text-orange-400"></i>Administrador</span>
            <button class="inline-flex items-center gap-2 px-3 py-2 rounded-lg bg-orange-600 hover:bg-orange-700 font-bold text-sm" @click="abrirEquipo()"><i class="fa-solid fa-plus"></i> Agregar equipo</button>
            <button class="inline-flex items-center gap-2 px-3 py-2 rounded-lg bg-white/10 hover:bg-white/20 font-bold text-sm" @click="exportarExcel"><i class="fa-solid fa-file-excel"></i> Excel</button>
            <button class="inline-flex items-center gap-2 px-3 py-2 rounded-lg bg-white/10 hover:bg-white/20 font-bold text-sm" @click="imprimir"><i class="fa-solid fa-file-pdf"></i> PDF / Imprimir</button>
            <button class="ml-auto text-xs font-bold text-slate-300 hover:text-white underline" @click="puente.cerrarSesion()">Cerrar sesión</button>
        </div>
        <div id="inv-avisos" :class="[{ hidden: !avisosVisible }, 'mt-3 text-xs text-slate-300 flex flex-wrap items-center gap-2']">
            <span v-if="avisosActivo === true" class="text-emerald-300 font-bold"><i class="fa-solid fa-bell mr-1"></i>Recibes en este celular los avisos de nuevas novedades.</span>
            <template v-else-if="avisosActivo === false">
                <span><i class="fa-regular fa-bell-slash mr-1"></i>Este celular no recibe avisos de nuevas novedades.</span><button type="button" :disabled="!!ocupado.avisos" class="px-2.5 py-1 rounded-lg bg-white/15 hover:bg-white/25 text-white font-bold" @click="activarAvisos">
                    <template v-if="ocupado.avisos"><i class="fa-solid fa-spinner fa-spin mr-2"></i>Un momento…</template><template v-else>Recibir avisos aquí</template>
                </button>
            </template>
        </div>
    </div>

    <div id="inv-resumen" class="grid grid-cols-2 sm:grid-cols-5 gap-2 mb-4">
        <button v-for="(c, idx) in chips" :key="c.k" type="button" :data-chip="c.k" :class="['inv-chip', c.c, idx === 0 ? 'col-span-2 sm:col-span-1' : '', { sel: chipSel(c) }]" @click="tocarChip(c.k)">
            <div class="text-xs font-bold opacity-80"><i :class="`fa-solid ${c.i} mr-1`"></i>{{ c.l }}</div><div class="text-2xl font-extrabold leading-tight">{{ c.n }}</div>
        </button>
    </div>

    <div class="flex flex-col sm:flex-row gap-2 mb-4">
        <div class="relative flex-1">
            <i class="fa-solid fa-magnifying-glass absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"></i>
            <input v-model="busqueda" type="search" id="inv-buscar" placeholder="Buscar (nombre, código, marca, referencia...)" class="w-full border border-orange-200 bg-white rounded-full pl-10 pr-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-orange-400">
        </div>
        <div class="grid grid-cols-3 gap-2 sm:flex">
            <select v-model="fEstado" id="inv-f-estado" class="border border-orange-200 bg-white rounded-full px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-orange-400"><option value="">Estado</option><option value="bueno">Bueno</option><option value="novedad">Con novedad</option><option value="malo">Malo</option></select>
            <select v-model="fCategoria" id="inv-f-categoria" class="border border-orange-200 bg-white rounded-full px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-orange-400"><option value="">Categoría</option><option v-for="c in categorias" :key="c">{{ c }}</option></select>
            <select v-model="fUso" id="inv-f-uso" class="border border-orange-200 bg-white rounded-full px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-orange-400"><option value="">Uso</option><option value="si">En uso</option><option value="no">Sin usar</option></select>
        </div>
    </div>

    <div class="flex items-center justify-between gap-2 mb-3">
        <p id="inv-conteo" class="text-sm font-bold text-slate-500">{{ conteo }}</p>
        <div class="inline-flex bg-white border border-orange-200 rounded-full p-1" role="group" aria-label="Forma de ver el inventario">
            <button type="button" data-vista="tarjetas" class="inv-vista-btn" :aria-pressed="vista === 'tarjetas' ? 'true' : 'false'" title="Ver en tarjetas" @click="elegirVista('tarjetas')"><i class="fa-solid fa-grip"></i><span>Tarjetas</span></button>
            <button type="button" data-vista="lista" class="inv-vista-btn" :aria-pressed="vista === 'lista' ? 'true' : 'false'" title="Ver en lista" @click="elegirVista('lista')"><i class="fa-solid fa-list"></i><span>Lista</span></button>
        </div>
    </div>

    <!-- Vista en lista: una fila por equipo; al tocarla se despliega la tarjeta completa -->
    <div v-if="estado.invCarga === 'ok' && filtrados.length && vista === 'lista'" id="inv-lista" class="bg-white border border-orange-100 rounded-2xl shadow-sm overflow-hidden divide-y divide-orange-100">
        <div class="inv-lista-enc hidden md:grid gap-[.6rem] px-[.9rem] py-2 bg-orange-50 text-[11px] font-extrabold uppercase text-orange-800">
            <span>Código</span><span>Equipo</span><span>Marca · Referencia</span><span>Ubicación</span><span>Cant.</span><span>Estado</span><span>Uso</span><span></span>
        </div>
        <div v-for="e in filtrados" :key="e.id" :class="abiertosLista.has(e.id) ? 'bg-orange-50/60' : ''">
            <button type="button" :data-fila="e.id" class="inv-fila-cab" :aria-expanded="abiertosLista.has(e.id) ? 'true' : 'false'" @click="alternarFila(e.id)">
                <span :class="`text-[11px] font-extrabold ${e.codigo ? 'bg-slate-800 text-white' : 'bg-slate-100 text-slate-400'} rounded px-1.5 py-0.5 justify-self-start`">{{ e.codigo || '—' }}</span>
                <span class="min-w-0">
                    <span class="block font-bold text-slate-800 truncate"><i :class="`fa-solid ${catDe(e.categoria).i} text-orange-400 mr-1.5 md:hidden`"></i>{{ e.nombre }}<template v-if="(e.cantidad || 1) > 1">{{ ' ' }}<span class="text-xs text-slate-500 md:hidden">× {{ e.cantidad }}</span></template></span>
                    <span class="block text-xs text-slate-500 truncate">{{ e.categoria || 'Otros' }}<template v-if="abiertosDe(e.id)">{{ ' · ' }}<span class="text-amber-700 font-bold"><i class="fa-solid fa-triangle-exclamation"></i> {{ abiertosDe(e.id) }} novedad{{ abiertosDe(e.id) === 1 ? '' : 'es' }}</span></template></span>
                </span>
                <span class="md-col text-sm text-slate-600 truncate"><template v-if="e.marca || e.referencia">{{ [e.marca, e.referencia].filter(Boolean).join(' · ') }}</template><span v-else class="text-slate-300">—</span></span>
                <span class="md-col text-sm text-slate-600 truncate"><template v-if="e.ubicacion">{{ e.ubicacion }}</template><span v-else class="text-slate-300">—</span></span>
                <span class="md-col text-sm text-slate-600">{{ e.cantidad || 1 }}</span>
                <span :class="`text-[11px] font-extrabold rounded-full px-2 py-1 whitespace-nowrap ${estadoDe(e).badge}`"><i :class="`fa-solid ${estadoDe(e).i} md:mr-1`"></i><span class="hidden md:inline">{{ estadoDe(e).l }}</span></span>
                <span :class="`hidden md:inline text-xs font-bold ${e.enUso ? 'text-sky-700' : 'text-slate-400'}`"><i :class="`fa-solid ${e.enUso ? 'fa-toggle-on' : 'fa-toggle-off'} mr-1`"></i>{{ e.enUso ? 'En uso' : 'Sin usar' }}</span>
                <i :class="['fa-solid fa-chevron-down text-slate-400 transition-transform', { 'rotate-180': abiertosLista.has(e.id) }]"></i>
            </button>
            <div v-if="abiertosLista.has(e.id)" class="px-3 pb-3"><TarjetaEquipo :e="e" :admin="admin" :reportes="inv.reportes" :ocupado="ocupado" @accion="accion" /></div>
        </div>
    </div>
    <!-- Vista en tarjetas -->
    <div v-else-if="estado.invCarga === 'ok' && filtrados.length" id="inv-lista" class="grid gap-3 md:grid-cols-2">
        <TarjetaEquipo v-for="e in filtrados" :key="e.id" :e="e" :admin="admin" :reportes="inv.reportes" :ocupado="ocupado" @accion="accion" />
    </div>
    <div v-else id="inv-lista" class="hidden"></div>

    <p id="inv-vacio" :class="[{ hidden: estado.invCarga === 'ok' && filtrados.length }, 'text-center text-slate-500 py-8']">
        <template v-if="estado.invCarga === 'error'"><i class="fa-solid fa-triangle-exclamation mr-1 text-amber-500"></i> No se pudo cargar el inventario. Revisa tu conexión.</template>
        <template v-else-if="estado.invCarga !== 'ok'"><template v-if="db"><i class="fa-solid fa-spinner fa-spin mr-1"></i> Cargando inventario…</template><template v-else>El inventario necesita la conexión con Firebase.</template></template>
        <template v-else-if="eqs.length"><i class="fa-regular fa-face-meh mr-1"></i> Ningún equipo coincide con la búsqueda o los filtros.</template>
        <template v-else-if="admin"><i class="fa-solid fa-box-open mr-1"></i> Aún no hay equipos. Toca <strong>Agregar equipo</strong> para empezar.</template>
        <template v-else><i class="fa-solid fa-box-open mr-1"></i> Aún no hay equipos registrados.</template>
    </p>

    <Teleport to="body">
        <!-- Ventana: Agregar / editar equipo -->
        <div id="inv-equipo-modal" :class="['modal-overlay fixed inset-0 z-[105] items-center justify-center p-3 sm:p-6 bg-slate-900/70', { open: modal === 'equipo' }]" role="dialog" aria-labelledby="inv-equipo-titulo" @click.self="cerrar">
            <form id="inv-equipo-form" class="modal-card bg-white rounded-2xl shadow-2xl w-full max-w-2xl max-h-[94vh] flex flex-col" @submit.prevent>
                <div class="bg-slate-800 text-white px-5 py-4 rounded-t-2xl flex justify-between items-center">
                    <h2 id="inv-equipo-titulo" class="text-lg font-bold"><i class="fa-solid fa-box text-orange-400 mr-2"></i>{{ editando ? 'Editar equipo' : 'Agregar equipo' }}</h2>
                    <button type="button" class="text-slate-300 hover:text-white text-xl" aria-label="Cerrar" @click="cerrar"><i class="fa-solid fa-xmark"></i></button>
                </div>
                <div class="p-5 overflow-y-auto space-y-4 bg-slate-50">
                    <div class="grid grid-cols-1 sm:grid-cols-3 gap-3">
                        <div class="sm:col-span-2"><label class="inv-lbl">Nombre *</label><input ref="nombreInput" v-model="form.nombre" id="inv-nombre" maxlength="80" class="inv-in font-semibold" placeholder="Ej. Cámara Sony"></div>
                        <div><label class="inv-lbl">Código</label><input v-model="form.codigo" id="inv-codigo" maxlength="20" class="inv-in uppercase" placeholder="Ej. CAM-01"></div>
                        <div><label class="inv-lbl">Categoría</label><select v-model="form.categoria" id="inv-categoria" class="inv-in" @change="cambioCategoria"><option v-for="c in categoriasForm" :key="c">{{ c }}</option></select></div>
                        <div><label class="inv-lbl">Marca</label><input v-model="form.marca" id="inv-marca" maxlength="60" class="inv-in" placeholder="Ej. Sony"></div>
                        <div><label class="inv-lbl">Referencia</label><input v-model="form.referencia" id="inv-referencia" maxlength="60" class="inv-in" placeholder="Ej. HXR-NX100"></div>
                        <div><label class="inv-lbl">N.º de serie <span class="normal-case font-normal">(opcional)</span></label><input v-model="form.serie" id="inv-serie" maxlength="60" class="inv-in"></div>
                        <div><label class="inv-lbl">Ubicación</label><input v-model="form.ubicacion" id="inv-ubicacion" maxlength="60" class="inv-in" list="inv-ubicaciones" placeholder="Ej. Cabina"><datalist id="inv-ubicaciones"><option v-for="u in ubicaciones" :key="u" :value="u"></option></datalist></div>
                        <div class="grid grid-cols-2 gap-3">
                            <div><label class="inv-lbl">Cantidad</label><input v-model="form.cantidad" id="inv-cantidad" type="number" min="1" max="9999" class="inv-in"></div>
                            <div><label class="inv-lbl">Ingreso</label><input v-model="form.fechaIngreso" id="inv-fecha" type="date" class="inv-in"></div>
                        </div>
                    </div>
                    <div>
                        <label class="inv-lbl">Estado</label>
                        <div class="grid grid-cols-3 gap-2" id="inv-estado-opciones">
                            <label class="inv-estado-op"><input v-model="form.estado" type="radio" name="inv-estado" value="bueno" class="sr-only"><span><i class="fa-solid fa-circle-check"></i> Bueno</span></label>
                            <label class="inv-estado-op"><input v-model="form.estado" type="radio" name="inv-estado" value="novedad" class="sr-only"><span><i class="fa-solid fa-triangle-exclamation"></i> Con novedad</span></label>
                            <label class="inv-estado-op"><input v-model="form.estado" type="radio" name="inv-estado" value="malo" class="sr-only"><span><i class="fa-solid fa-circle-xmark"></i> Malo</span></label>
                        </div>
                    </div>
                    <label class="flex items-center gap-3 bg-white border border-slate-200 rounded-xl p-3 cursor-pointer">
                        <input v-model="form.enUso" type="checkbox" id="inv-enuso" class="w-5 h-5 accent-sky-600">
                        <span><span class="font-bold text-slate-700">En uso</span><span class="block text-xs text-slate-500">Está activo en el montaje habitual (no guardado en bodega).</span></span>
                    </label>
                    <div><label class="inv-lbl">Observaciones</label><textarea v-model="form.observaciones" id="inv-observaciones" rows="3" maxlength="500" class="inv-in" placeholder="Ej. Incluye estuche y 2 baterías"></textarea></div>
                </div>
                <div class="px-5 py-4 border-t border-slate-200 flex justify-end gap-3 bg-white rounded-b-2xl">
                    <button type="button" class="px-5 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold rounded-xl" @click="cerrar">Cancelar</button>
                    <button type="submit" id="inv-guardar-btn" :disabled="!!ocupado.guardar" class="px-5 py-2.5 bg-orange-600 hover:bg-orange-700 text-white font-bold rounded-xl" @click="guardarEquipo">
                        <template v-if="ocupado.guardar"><i class="fa-solid fa-spinner fa-spin mr-2"></i>Un momento…</template><template v-else><i class="fa-solid fa-floppy-disk mr-2"></i>Guardar</template>
                    </button>
                </div>
            </form>
        </div>

        <!-- Ventana: Reportar novedad -->
        <div id="inv-reporte-modal" :class="['modal-overlay fixed inset-0 z-[105] items-center justify-center p-3 sm:p-6 bg-slate-900/70', { open: modal === 'reporte' }]" role="dialog" @click.self="cerrar">
            <form class="modal-card bg-white rounded-2xl shadow-2xl w-full max-w-md max-h-[94vh] flex flex-col" @submit.prevent>
                <div class="bg-amber-500 text-white px-5 py-4 rounded-t-2xl flex justify-between items-center">
                    <h2 class="text-lg font-bold"><i class="fa-solid fa-triangle-exclamation mr-2"></i>Reportar novedad</h2>
                    <button type="button" class="text-white/80 hover:text-white text-xl" aria-label="Cerrar" @click="cerrar"><i class="fa-solid fa-xmark"></i></button>
                </div>
                <div class="p-5 overflow-y-auto space-y-4">
                    <p id="inv-rep-equipo" class="font-bold text-slate-800"><template v-if="reportando"><i :class="`fa-solid ${catDe(reportando.categoria).i} text-orange-500 mr-1`"></i>{{ reportando.codigo ? reportando.codigo + ' · ' : '' }}{{ reportando.nombre }}</template></p>
                    <div>
                        <label class="inv-lbl">Tu nombre</label>
                        <select v-model="rep.autor" id="inv-rep-autor" class="inv-in" @change="cambioAutor"><option value="">— Elige tu nombre —</option><option v-for="n in nombresEquipo" :key="n">{{ n }}</option><option value="__otro">Otra persona…</option></select>
                        <input ref="otroInput" v-model="rep.otro" id="inv-rep-autor-otro" maxlength="60" :class="['inv-in mt-2', { hidden: rep.autor !== '__otro' }]" placeholder="Escribe tu nombre">
                    </div>
                    <div><label class="inv-lbl">¿Qué novedad tiene?</label><textarea v-model="rep.texto" id="inv-rep-texto" rows="3" maxlength="300" class="inv-in" placeholder="Ej. El cargador no sirve"></textarea></div>
                    <div><label class="inv-lbl">Código del grupo</label><input v-model="rep.codigo" id="inv-rep-codigo" maxlength="12" autocomplete="off" class="inv-in" placeholder="Te lo comparte el líder del equipo"></div>
                </div>
                <div class="px-5 py-4 border-t border-slate-200 flex justify-end gap-3">
                    <button type="button" class="px-5 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold rounded-xl" @click="cerrar">Cancelar</button>
                    <button type="submit" id="inv-rep-btn" :disabled="!!ocupado.reporte" class="px-5 py-2.5 bg-amber-500 hover:bg-amber-600 text-white font-bold rounded-xl" @click="enviarReporte">
                        <template v-if="ocupado.reporte"><i class="fa-solid fa-spinner fa-spin mr-2"></i>Un momento…</template><template v-else><i class="fa-solid fa-paper-plane mr-2"></i>Enviar reporte</template>
                    </button>
                </div>
            </form>
        </div>

        <!-- Ventana: Resolver una novedad (administrador) -->
        <div id="inv-resolver-modal" :class="['modal-overlay fixed inset-0 z-[105] items-center justify-center p-3 sm:p-6 bg-slate-900/70', { open: modal === 'resolver' }]" role="dialog" @click.self="cerrar">
            <form class="modal-card bg-white rounded-2xl shadow-2xl w-full max-w-md max-h-[94vh] flex flex-col" @submit.prevent>
                <div class="bg-emerald-600 text-white px-5 py-4 rounded-t-2xl flex justify-between items-center">
                    <h2 class="text-lg font-bold"><i class="fa-solid fa-circle-check mr-2"></i>Marcar como resuelta</h2>
                    <button type="button" class="text-white/80 hover:text-white text-xl" aria-label="Cerrar" @click="cerrar"><i class="fa-solid fa-xmark"></i></button>
                </div>
                <div class="p-5 overflow-y-auto space-y-4">
                    <div id="inv-res-detalle" class="bg-amber-50 border border-amber-200 rounded-xl p-3 text-sm text-slate-700"><template v-if="resolviendo"><p class="font-bold">{{ res.equipo.nombre || '' }}</p><p>{{ resolviendo.texto }}</p><p class="text-xs text-slate-500 mt-1">{{ resolviendo.autor }} · {{ fechaHora(resolviendo.fecha) }}</p></template></div>
                    <div><label class="inv-lbl">Nota (opcional)</label><textarea v-model="res.nota" id="inv-res-nota" rows="2" maxlength="300" class="inv-in" placeholder="Ej. Se compró cargador nuevo"></textarea></div>
                    <div><label class="inv-lbl">Estado del equipo después</label>
                        <select v-model="res.estado" id="inv-res-estado" class="inv-in"><option value="bueno">Bueno</option><option value="novedad">Con novedad</option><option value="malo">Malo</option></select>
                        <p id="inv-res-aviso" :class="[{ hidden: !res.otrosAbiertos }, 'text-xs text-amber-700 mt-1']">{{ res.otrosAbiertos ? `Este equipo tiene ${res.otrosAbiertos} novedad(es) abierta(s) más.` : '' }}</p>
                    </div>
                </div>
                <div class="px-5 py-4 border-t border-slate-200 flex justify-end gap-3">
                    <button type="button" class="px-5 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold rounded-xl" @click="cerrar">Cancelar</button>
                    <button type="submit" id="inv-res-btn" :disabled="!!ocupado.resolver" class="px-5 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-xl" @click="confirmarResolver">
                        <template v-if="ocupado.resolver"><i class="fa-solid fa-spinner fa-spin mr-2"></i>Un momento…</template><template v-else><i class="fa-solid fa-check mr-2"></i>Resuelta</template>
                    </button>
                </div>
            </form>
        </div>
    </Teleport>
</template>
