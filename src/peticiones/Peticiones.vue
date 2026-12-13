<!-- Pestaña Peticiones: saludos, peticiones y anuncios del culto, compartidos en vivo por todo el equipo
     (se escribe en el computador de la cabina y se envía por WhatsApp desde el celular).
     El contenido es privado: se lee y escribe con el código del grupo a través de /api/peticiones. -->
<script setup lang="ts">
import { ref, reactive, computed, onMounted, onBeforeUnmount } from 'vue';
import { doc, onSnapshot } from "https://www.gstatic.com/firebasejs/11.6.1/firebase-firestore.js";
import { db } from '../firebase.ts';
import { appId } from '../config.ts';
import { showAlert } from '../ui/alerta.ts';
import { triggerDownload } from '../util/lienzo.ts';
import { fechaLarga, hoyColombia } from '../util/fechas.ts';
import { apBuildBlob } from '../aportes/imagenes.ts';
import { SECCIONES, textoWhatsApp, interpretarTexto } from './formato.ts';
import { renderPeticiones } from './imagen.ts';
import { apiPeticiones, ErrorPeticiones } from './api.ts';
import type { Peticiones, SeccionPeticion, RenglonPeticion } from '../tipos.ts';

const CLAVE_CODIGO = 'inv_codigo';   // el mismo código del grupo que se usa para reportar novedades del inventario
const leerLS = (k: string) => { try { return localStorage.getItem(k) || ''; } catch (e) { return ''; } };
const guardarLS = (k: string, v: string) => { try { localStorage.setItem(k, v); } catch (e) { /* sin almacenamiento */ } };

const codigo = ref(leerLS(CLAVE_CODIGO));
const codigoTxt = ref('');
const datos = ref<Peticiones | null>(null);
const cargando = ref(false);
const enVivo = ref(false);
const ocupado = reactive<Record<string, boolean>>({});
const nuevo = reactive<Record<SeccionPeticion, string>>({ saludos: '', peticiones: '', anuncios: '' });
const editando = reactive<{ seccion: SeccionPeticion | null; id: string; texto: string }>({ seccion: null, id: '', texto: '' });

const vacio = computed(() => !datos.value || SECCIONES.every(s => !datos.value![s.k].length));
const texto = computed(() => datos.value ? textoWhatsApp(datos.value) : '');
const actualizado = computed(() => datos.value && datos.value.actualizado
    ? new Intl.DateTimeFormat('es-CO', { timeZone: 'America/Bogota', hour: 'numeric', minute: '2-digit', hour12: true }).format(new Date(datos.value.actualizado)).replace(/\s+/g, ' ')
    : '');

// Un error con el código (incorrecto, bloqueado o sin definir) devuelve a la pantalla del código
function manejarError(e: unknown, titulo: string) {
    const err = e as ErrorPeticiones;
    if (err.status === 403 || err.status === 409 || err.status === 429) { codigo.value = ''; guardarLS(CLAVE_CODIGO, ''); datos.value = null; }
    showAlert(titulo, err.message || 'Inténtalo de nuevo.', true);
}

async function cargar() {
    if (!codigo.value) return;
    cargando.value = true;
    try { datos.value = await apiPeticiones('ver', codigo.value); }
    catch (e) { manejarError(e, 'No se pudieron cargar las peticiones'); }
    finally { cargando.value = false; }
}
async function entrar() {
    const c = codigoTxt.value.trim();
    if (!c) { showAlert('Falta el código', 'Escribe el código del grupo. Si no lo tienes, pídeselo al líder del equipo.', true); return; }
    ocupado.entrar = true;
    try { datos.value = await apiPeticiones('ver', c); codigo.value = c; guardarLS(CLAVE_CODIGO, c); codigoTxt.value = ''; }
    catch (e) { manejarError(e, 'No se pudo entrar'); }
    finally { delete ocupado.entrar; }
}
async function cambio(clave: string, accion: string, extra: Record<string, unknown>): Promise<boolean> {
    ocupado[clave] = true;
    try { datos.value = await apiPeticiones(accion, codigo.value, extra); return true; }
    catch (e) { manejarError(e, 'No se pudo guardar'); return false; }
    finally { delete ocupado[clave]; }
}

// ---- Agregar (uno o varios renglones; si se pega un mensaje con títulos, cada línea va a su lista) ----
async function agregar(seccion: SeccionPeticion) {
    const partes = interpretarTexto(nuevo[seccion], seccion);
    const conTexto = SECCIONES.filter(s => partes[s.k].length);
    if (!conTexto.length) return;
    for (const s of conTexto) {
        if (!(await cambio('agregar:' + seccion, 'agregar', { seccion: s.k, textos: partes[s.k] }))) return;
    }
    nuevo[seccion] = '';
}
function teclaAgregar(e: KeyboardEvent, seccion: SeccionPeticion) {
    if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); agregar(seccion); }
}

// ---- Editar y quitar ----
function editar(seccion: SeccionPeticion, r: RenglonPeticion) { Object.assign(editando, { seccion, id: r.id, texto: r.texto }); }
function cancelarEdicion() { Object.assign(editando, { seccion: null, id: '', texto: '' }); }
async function guardarEdicion() {
    if (!editando.seccion) return;
    const t = editando.texto.trim();
    if (t.length < 2) { showAlert('Falta el texto', 'Escribe el texto o quita el renglón.', true); return; }
    if (await cambio('editar', 'editar', { seccion: editando.seccion, id: editando.id, texto: t })) cancelarEdicion();
}
const quitar = (seccion: SeccionPeticion, r: RenglonPeticion) => cambio('quitar:' + r.id, 'quitar', { seccion, id: r.id });
async function empezarNuevo() {
    if (!confirm('¿Empezar una lista nueva? Se borran los saludos, peticiones y anuncios actuales para todo el equipo.')) return;
    await cambio('limpiar', 'limpiar', {});
}

// ---- Compartir ----
const puedeCompartirTexto = typeof navigator !== 'undefined' && !!navigator.share;
let puedeCompartirImagen = false;
try { const probe = new File([new Blob(['x'])], 'p.png', { type: 'image/png' }); puedeCompartirImagen = !!(navigator.canShare && navigator.canShare({ files: [probe] })); } catch (e) { /* sin compartir */ }
function enviarWhatsApp() { window.open('https://wa.me/?text=' + encodeURIComponent(texto.value), '_blank', 'noopener'); }
async function compartirTexto() {
    try { await navigator.share({ text: texto.value }); }
    catch (e) { if (e && (e as Error).name !== 'AbortError') copiar(); }
}
async function copiar() {
    try { await navigator.clipboard.writeText(texto.value); }
    catch (e) {
        // Navegadores sin acceso al portapapeles: se selecciona un campo oculto y se copia
        const ta = document.createElement('textarea'); ta.value = texto.value; ta.setAttribute('readonly', ''); ta.style.position = 'fixed'; ta.style.opacity = '0';
        document.body.appendChild(ta); ta.select(); try { document.execCommand('copy'); } catch (e2) { /* nada más que hacer */ } ta.remove();
    }
    showAlert('Texto copiado', 'Ya puedes pegarlo en el chat de WhatsApp.');
}
async function imagen() {
    if (!datos.value) return;
    ocupado.imagen = true;
    try {
        const titulo = 'Peticiones · ' + fechaLarga(hoyColombia());
        const blob = await apBuildBlob(renderPeticiones, { ...datos.value, titulo });
        const name = `peticiones-${hoyColombia()}.png`;
        if (puedeCompartirImagen) {
            try { await navigator.share({ files: [new File([blob], name, { type: 'image/png' })], title: 'Peticiones' }); }
            catch (e) { if (e && (e as Error).name !== 'AbortError') triggerDownload(blob, name); }
        } else triggerDownload(blob, name);
    } catch (e) { console.error(e); showAlert('No se pudo generar la imagen', 'Inténtalo de nuevo.', true); }
    finally { delete ocupado.imagen; }
}

// ---- En vivo: se escucha un número de versión público (sin contenido); al cambiar, se vuelve a pedir la lista ----
let dejarDeEscuchar: (() => void) | null = null;
onMounted(() => {
    if (!db) return;
    dejarDeEscuchar = onSnapshot(doc(db, 'artifacts', appId, 'public', 'data', 'config', 'peticiones'), () => { enVivo.value = true; cargar(); },
        () => { enVivo.value = false; });
    // Al volver a la app después de tenerla en segundo plano, por si se perdió algún cambio
    document.addEventListener('visibilitychange', alVolver);
});
onBeforeUnmount(() => { if (dejarDeEscuchar) dejarDeEscuchar(); document.removeEventListener('visibilitychange', alVolver); });
function alVolver() { if (document.visibilityState === 'visible') cargar(); }
function salir() { codigo.value = ''; guardarLS(CLAVE_CODIGO, ''); datos.value = null; }
</script>

<template>
    <div class="flex flex-wrap items-center justify-between gap-2 mb-2">
        <h2 class="text-3xl font-extrabold text-orange-800 flex items-center gap-3"><i class="fa-solid fa-hands-praying text-orange-500"></i> Peticiones</h2>
        <span v-if="codigo" id="pet-estado" :class="['inline-flex items-center gap-2 text-xs font-bold rounded-full px-3 py-1', enVivo ? 'bg-emerald-100 text-emerald-700' : 'bg-slate-100 text-slate-500']">
            <span :class="['w-2 h-2 rounded-full', enVivo ? 'bg-emerald-500 animate-pulse' : 'bg-slate-400']"></span>{{ enVivo ? 'En vivo' : 'Sin conexión en vivo' }}<template v-if="actualizado"> · actualizado {{ actualizado }}</template>
        </span>
    </div>
    <p class="text-slate-600 mb-4">Saludos, peticiones y anuncios para quien dirige en el altar. Lo que escribe cualquiera del equipo se ve al instante en los demás celulares y computadores; desde aquí se envía por WhatsApp.</p>

    <!-- Código del grupo -->
    <div v-if="!codigo" id="pet-codigo" class="bg-white border border-orange-100 rounded-2xl shadow-sm p-5 max-w-md">
        <h3 class="font-bold text-slate-800 mb-1"><i class="fa-solid fa-key text-orange-500 mr-1"></i> Código del grupo</h3>
        <p class="text-sm text-slate-600 mb-3">Es el mismo código que se usa para reportar novedades del inventario. Se pide una sola vez en cada celular o computador. Si no lo tienes, pídeselo al líder del equipo.</p>
        <form class="flex gap-2" @submit.prevent="entrar">
            <input id="pet-codigo-input" v-model="codigoTxt" type="password" autocomplete="off" maxlength="40" placeholder="Código del grupo" class="flex-1 min-w-0 border border-slate-300 bg-white p-3 rounded-lg text-base focus:ring-2 focus:ring-orange-500 outline-none">
            <button id="pet-entrar" type="submit" :disabled="!!ocupado.entrar" class="px-5 rounded-lg bg-orange-600 hover:bg-orange-700 text-white font-bold"><template v-if="ocupado.entrar"><i class="fa-solid fa-spinner fa-spin"></i></template><template v-else>Entrar</template></button>
        </form>
    </div>

    <template v-else>
        <p v-if="!datos" class="text-slate-500 py-6 text-center"><i class="fa-solid fa-spinner fa-spin mr-1"></i> Cargando peticiones…</p>
        <template v-else>
            <div class="grid lg:grid-cols-3 gap-4 mb-6">
                <section v-for="s in SECCIONES" :id="'pet-' + s.k" :key="s.k" class="min-w-0 bg-white border border-orange-100 rounded-2xl shadow-sm p-4 flex flex-col">
                    <h3 class="font-extrabold text-slate-800 mb-3 flex items-center gap-2"><i :class="`fa-solid ${s.i} text-orange-500`"></i> {{ s.t }} <span class="text-xs font-bold text-slate-400">{{ datos[s.k].length || '' }}</span></h3>
                    <ul class="space-y-1.5 mb-3">
                        <li v-for="r in datos[s.k]" :key="r.id" :data-renglon="r.id" class="group flex items-start gap-2 rounded-lg px-2 py-1.5 hover:bg-orange-50">
                            <template v-if="editando.id === r.id">
                                <textarea v-model="editando.texto" rows="2" maxlength="300" class="pet-editar flex-1 min-w-0 border border-orange-300 bg-white p-2 rounded text-sm focus:ring-2 focus:ring-orange-500 outline-none" @keydown.enter.exact.prevent="guardarEdicion" @keydown.esc="cancelarEdicion"></textarea>
                                <div class="flex flex-col gap-1">
                                    <button type="button" :disabled="!!ocupado.editar" class="pet-guardar text-emerald-600 hover:text-emerald-800 p-1" title="Guardar" @click="guardarEdicion"><i class="fa-solid fa-check"></i></button>
                                    <button type="button" class="text-slate-400 hover:text-slate-700 p-1" title="Cancelar" @click="cancelarEdicion"><i class="fa-solid fa-xmark"></i></button>
                                </div>
                            </template>
                            <template v-else>
                                <span class="text-orange-400 font-bold leading-6">–</span>
                                <span class="flex-1 min-w-0 text-sm text-slate-700 leading-6 break-words">{{ r.texto }}</span>
                                <button type="button" class="pet-editar-btn text-slate-400 hover:text-orange-600 p-1" title="Corregir" @click="editar(s.k, r)"><i class="fa-solid fa-pen text-xs"></i></button>
                                <button type="button" :disabled="!!ocupado['quitar:' + r.id]" class="pet-quitar text-slate-400 hover:text-red-600 p-1" title="Quitar" @click="quitar(s.k, r)"><i class="fa-solid fa-xmark"></i></button>
                            </template>
                        </li>
                    </ul>
                    <div class="mt-auto flex gap-2">
                        <textarea v-model="nuevo[s.k]" rows="2" maxlength="4000" :placeholder="s.ej" :aria-label="'Agregar a ' + s.t" class="pet-nuevo flex-1 min-w-0 border border-slate-300 bg-white p-2 rounded-lg text-sm focus:ring-2 focus:ring-orange-500 outline-none resize-y" @keydown="teclaAgregar($event, s.k)"></textarea>
                        <button type="button" :disabled="!!ocupado['agregar:' + s.k] || !nuevo[s.k].trim()" class="pet-agregar self-stretch px-3 rounded-lg bg-orange-100 text-orange-700 hover:bg-orange-200 font-bold text-sm disabled:opacity-50" :title="'Agregar a ' + s.t" @click="agregar(s.k)">
                            <i :class="ocupado['agregar:' + s.k] ? 'fa-solid fa-spinner fa-spin' : 'fa-solid fa-plus'"></i>
                        </button>
                    </div>
                </section>
            </div>
            <p class="text-xs text-slate-500 -mt-3 mb-6">Enter agrega el renglón (Shift + Enter para otra línea). Puedes pegar varios renglones a la vez, o un mensaje completo con títulos «Saludos:», «Peticiones:» y «Anuncios:», y cada uno queda en su lista.</p>

            <!-- Enviar -->
            <div id="pet-enviar" class="bg-white border border-emerald-200 rounded-2xl shadow-sm p-4 sm:p-5">
                <div class="flex flex-wrap items-center justify-between gap-2 mb-3">
                    <h3 class="font-extrabold text-slate-800"><i class="fa-brands fa-whatsapp text-emerald-600 mr-1"></i> Para enviar al altar</h3>
                    <button id="pet-limpiar" type="button" :disabled="vacio || !!ocupado.limpiar" class="text-xs font-bold text-red-600 hover:text-red-800 underline disabled:opacity-40 disabled:no-underline" @click="empezarNuevo"><i class="fa-solid fa-rotate-left mr-1"></i>Empezar una lista nueva</button>
                </div>
                <p v-if="vacio" class="text-sm text-slate-500 py-3">Cuando agreguen saludos, peticiones o anuncios, aquí aparece el mensaje listo para WhatsApp.</p>
                <template v-else>
                    <pre id="pet-texto" class="whitespace-pre-wrap break-words font-sans text-sm text-slate-700 bg-slate-50 border border-slate-200 rounded-xl p-3 mb-4 max-h-80 overflow-y-auto">{{ texto }}</pre>
                    <div class="flex flex-wrap gap-2">
                        <button id="pet-whatsapp" type="button" class="inline-flex items-center gap-2 px-4 py-2.5 rounded-full bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-sm" @click="enviarWhatsApp"><i class="fa-brands fa-whatsapp text-lg"></i> Enviar por WhatsApp</button>
                        <button v-if="puedeCompartirTexto" id="pet-compartir" type="button" class="inline-flex items-center gap-2 px-4 py-2.5 rounded-full bg-white border-2 border-emerald-300 text-emerald-700 hover:bg-emerald-50 font-bold text-sm" @click="compartirTexto"><i class="fa-solid fa-share-nodes"></i> Compartir…</button>
                        <button id="pet-copiar" type="button" class="inline-flex items-center gap-2 px-4 py-2.5 rounded-full bg-white border-2 border-slate-300 text-slate-700 hover:bg-slate-50 font-bold text-sm" @click="copiar"><i class="fa-regular fa-copy"></i> Copiar texto</button>
                        <button id="pet-imagen" type="button" :disabled="!!ocupado.imagen" class="inline-flex items-center gap-2 px-4 py-2.5 rounded-full bg-white border-2 border-orange-300 text-orange-700 hover:bg-orange-50 font-bold text-sm" @click="imagen">
                            <template v-if="ocupado.imagen"><i class="fa-solid fa-spinner fa-spin"></i> Generando...</template>
                            <template v-else><i class="fa-regular fa-image"></i> Imagen</template>
                        </button>
                    </div>
                </template>
            </div>
            <p class="text-xs text-slate-400 mt-4">Las peticiones son privadas del equipo: se ven solo con el código del grupo. <button type="button" class="underline hover:text-slate-600" @click="salir">Salir en este dispositivo</button></p>
        </template>
    </template>
</template>
