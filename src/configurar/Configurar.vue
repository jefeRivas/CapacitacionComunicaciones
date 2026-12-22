<!-- Página de Configuración del administrador (misma forma que Aportes): programación de la semana, equipo, problemas y eventos.
     Trabaja sobre una copia (borrador) de los datos; nada se guarda hasta tocar «Guardar Cambios». -->
<script setup lang="ts">
import { ref, reactive, computed, nextTick, onMounted } from 'vue';
import { estado, puente } from '../estado.ts';
import { auth, haySesion } from '../firebase.ts';
import { dbListo } from '../app/datos.ts';
import { showAlert } from '../ui/alerta.ts';
import { CLASE_MENU, claseMenuBoton } from '../ui/pagina.ts';
import { joinEs } from '../util/texto.ts';
import { MESES, hoyColombia, lunesDe, fechaLarga } from '../util/fechas.ts';
import { cumpleValido, cumpleDe, cumpleanosDeSemana, cumpleanosAMostrar, textoSemanaCumple } from '../programacion/cumpleanos.ts';
import { DIAS_SERVICIO, diaDeColumna, diasDe, disponibleEn } from '../programacion/dias.ts';
import { esLunes, esDeLaSemana, semanaPropuesta, rangoSemana, tituloSemana, diasSemana } from '../programacion/semana-nueva.ts';
import { inicioEvento } from '../programacion/eventos.ts';
import { calcularAsignacion, diasServidos } from '../programacion/asignacion.ts';
import { apiInventario } from '../inventario/api.ts';
import { felicitarAhora, enviarAvisoEvento } from './avisos.ts';
import { panelConfig } from './panel.ts';
import TarjetaMiembro from './TarjetaMiembro.vue';
import type { Miembro, MiembroUI, Problema, Evento, Semana, Rol } from '../tipos.ts';

type NotaUI = { k: number; texto: string; conIcono: boolean };

const modal = ref<HTMLElement | null>(null);
const tab = ref('prog');
const TABS = [
    { n: 'prog', i: 'fa-regular fa-calendar-days', t: 'Programación' },
    { n: 'equipo', i: 'fa-solid fa-users', t: 'Equipo' },
    { n: 'problemas', i: 'fa-solid fa-screwdriver-wrench', t: 'Problemas' },
    { n: 'eventos', i: 'fa-solid fa-calendar-check', t: 'Eventos' }
];

// ---- Borrador (se llena al abrir) ----
const titulo = ref('');
const dias = reactive(['', '', '']);            // nombres de los días tal como se escriben
const diasAplicados = reactive(['', '', '']);   // los mismos, ya confirmados (al terminar de escribir): filtran las listas
const roles = ref<{ rol: string; icono: string }[]>([]);                          // roles de la programación (rol, icono)
const equipo = ref<MiembroUI[]>([]);                         // copia editable de los miembros
const sel = ref<string[][]>([]);                            // sel[rol][día] = '' | idMiembro | 'legacy:Nombre'
const problemas = ref<Problema[]>([]);
const eventos = ref<Evento[]>([]);
const notas = ref<NotaUI[]>([]);                          // [{ k, texto, conIcono }]
const notificar = ref(true);
const abiertos = reactive(new Set<string>());   // filas desplegadas en la lista del equipo
const ocupado = reactive<Record<string, boolean>>({});                   // botones con una acción en curso
const codigo = ref('');
const codigoEstado = ref<{ cls: string; i?: string; texto: string } | null>(null);                 // { cls, i, texto }
let nLlave = 0;
const llave = () => ++nLlave;
const nuevoId = (p: string) => p + Date.now().toString(36) + Math.floor(Math.random() * 1000);
const copia = <T>(v: T): T => JSON.parse(JSON.stringify(v));
const admin = computed(() => haySesion(estado.usuario));
const roleNames = () => roles.value.map(r => r.rol);
const conDiaUI = (miembro: Miembro): MiembroUI => { const m = miembro as MiembroUI; const c = cumpleDe(m); m.uiDia = c.d ? String(c.d) : ''; m.uiMes = c.m ? String(c.m) : ''; return m; };

function cargar() {
    const s = estado.semana;
    titulo.value = s.titulo;
    for (let i = 0; i < 3; i++) { dias[i] = s.dias[i] || ''; diasAplicados[i] = dias[i]; }
    roles.value = s.roles.map(r => ({ rol: r.rol, icono: r.icono }));
    const miembros = copia(estado.equipo.miembros || []).map(conDiaUI);
    equipo.value = miembros;
    // Selección actual: por id guardado, o por coincidencia de nombre (datos anteriores)
    sel.value = s.roles.map(r => [0, 1, 2].map(i => {
        const savedId = r.ids && r.ids[i];
        if (savedId && miembros.some(m => m.id === savedId)) return savedId;
        const name = (r.personas[i] || '').trim();
        if (!name) return '';
        const m = miembros.find(m => m.nombre.trim().toLowerCase() === name.toLowerCase());
        return m ? m.id : 'legacy:' + name;
    }));
    problemas.value = copia(estado.problemas);
    eventos.value = copia(s.eventos || []).sort((a, b) => (inicioEvento(a) || 0) - (inicioEvento(b) || 0));
    notas.value = (s.notas || []).map(n => ({ k: llave(), texto: n.texto, conIcono: n.conIcono }));
    fotoInicial.value = foto(); abiertos.clear(); codigo.value = '';
    consultarCodigo();
}
// Cambios sin guardar: se compara el borrador con lo que había al abrir
const fotoInicial = ref('');
const foto = () => JSON.stringify([titulo.value, dias, roles.value, equipo.value, sel.value, problemas.value, eventos.value, notas.value]);
const abiertaRef = ref(false);
const hayCambios = computed(() => abiertaRef.value && foto() !== fotoInicial.value);

// ---- Abrir / cerrar / pestañas ----
// Configurar es una página completa, igual que Aportes: reemplaza el contenido de la app y tiene su dirección (#configurar),
// así el botón «Atrás» del celular vuelve a la app y al recargar se sigue en Configurar.
const abierta = () => abiertaRef.value;
function abrir() {
    cargar(); tab.value = 'prog';
    abiertaRef.value = true; document.body.classList.add('en-configurar');
    if (location.hash !== '#configurar') history.pushState({ configurar: true }, '', '#configurar');
    window.scrollTo(0, 0);
    // Los lunes, si lo guardado es de otra semana, se prepara sola la semana que empieza (no se guarda hasta tocar «Guardar Cambios»)
    const hoy = hoyColombia();
    if (esLunes(hoy) && !esDeLaSemana(titulo.value, hoy)) prepararSemana(lunesDe(hoy), true);
}
function cerrar() {
    abiertaRef.value = false; document.body.classList.remove('en-configurar');
    if (location.hash === '#configurar') history.replaceState(null, '', location.pathname + location.search);
    window.scrollTo(0, 0);
}
const confirmarSalida = () => !hayCambios.value || confirm('Tienes cambios sin guardar. ¿Salir de Configuración y perderlos?');
function salir() { if (!abierta()) return true; if (!confirmarSalida()) return false; cerrar(); return true; }
// «Volver a la app» y «Cancelar»: igual que el botón Atrás si se llegó desde la app; si no, simplemente se cierra
function irALaApp() { if (history.state && history.state.configurar) { cerrarAlVolver = true; history.back(); } else cerrar(); }
let cerrarAlVolver = false;   // ya se confirmó (o ya se guardó): no se pregunta otra vez
function volver() { if (confirmarSalida()) irALaApp(); }
window.addEventListener('popstate', () => {
    const sinPreguntar = cerrarAlVolver; cerrarAlVolver = false;
    if (location.hash === '#configurar') { if (!abierta()) window.openPasswordPrompt(); return; }
    if (!abierta()) return;
    if (sinPreguntar || confirmarSalida()) cerrar();
    else history.pushState({ configurar: true }, '', '#configurar');   // se queda en la página
});
// Cerrar o recargar el navegador con cambios sin guardar: el navegador pregunta antes
window.addEventListener('beforeunload', (e) => { if (hayCambios.value && !panelConfig.recargando) e.preventDefault(); });
// Si se abre la app directamente en …/#configurar (o se recarga estando ahí): se espera la sesión y los datos guardados
onMounted(async () => {
    if (location.hash !== '#configurar') return;
    try { if (auth) await auth.authStateReady(); } catch (e) { /* se pedirá iniciar sesión */ }
    const listo = () => !auth || (dbListo() && (!!estado.usuario || !auth.currentUser));
    for (let i = 0; i < 80 && !listo(); i++) await new Promise(res => setTimeout(res, 100));
    if (location.hash === '#configurar' && !abierta()) window.openPasswordPrompt();
});
function irA(t: string) { tab.value = t; window.scrollTo(0, 0); }
Object.assign(panelConfig, { abrir, cerrar, abierta, salir, pestana: irA });

// ---- Días de servicio ----
const diaCol = (d: number) => diaDeColumna(diasAplicados[d], d);
const disponible = (m: Miembro, d: number) => disponibleEn(m, diaCol(d));
const escribirDia = (i: number, v: string) => { dias[i] = v; };
const aplicarDias = () => { for (let i = 0; i < 3; i++) diasAplicados[i] = dias[i]; };

// ---- Listas desplegables de la programación ----
function opciones(rIdx: number, dIdx: number) {
    const role = roles.value[rIdx].rol;
    const current = sel.value[rIdx][dIdx];
    // Miembros ya asignados en OTRO rol ese mismo día
    const taken = new Set(sel.value.filter((_, ri) => ri !== rIdx).map(row => row[dIdx]).filter(Boolean));
    const ops = [{ v: '', t: '— Vacío —', s: current === '' }];
    let hasCurrent = current === '';
    equipo.value
        .filter(m => m.nombre.trim() && m.activo && m.skills.includes(role) && disponible(m, dIdx) && !taken.has(m.id))
        .sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'))
        .forEach(m => { if (m.id === current) hasCurrent = true; ops.push({ v: m.id, t: m.nombre, s: m.id === current }); });
    if (!hasCurrent) {
        // Mantener visible la selección actual aunque ya no cumpla (no se pierde sin avisar)
        let label;
        if (current.startsWith('legacy:')) label = current.slice(7) + ' (no registrado en el equipo)';
        else {
            const m = equipo.value.find(x => x.id === current);
            label = m ? m.nombre + (!m.activo ? ' (inactivo)' : !m.skills.includes(role) ? ' (sin habilidad de ' + role + ')'
                : !disponible(m, dIdx) ? ' (no puede servir el ' + diaCol(dIdx)!.l.toLowerCase() + ')' : ' (ya asignado en otro rol)') : '';
        }
        if (label) ops.push({ v: current, t: '⚠ ' + label, s: true });
    }
    return ops;
}
const elegir = (r: number, d: number, v: string) => { sel.value[r][d] = v; };

// ---- Asignación automática ----
function asignarAutomaticamente() {
    const hayAlgo = sel.value.some(row => row.some(Boolean));
    if (hayAlgo && !confirm('Se reemplazarán los participantes que ya están en la programación. ¿Continuar?')) return;
    const { msg, vacios } = llenarPuestos();
    showAlert(vacios ? 'Programación llenada (incompleta)' : 'Programación llenada', msg, !!vacios);
}
// Botón «Nueva semana» (y automático los lunes): título, fechas y participantes de la semana que empieza ese lunes
const propuesta = computed(() => abiertaRef.value ? semanaPropuesta(hoyColombia(), titulo.value) : '');
function nuevaSemana() {
    const lunes = propuesta.value;
    if (sel.value.some(row => row.some(Boolean)) && !confirm(`Se preparará la semana ${rangoSemana(lunes)} y se reemplazarán los participantes que ves ahora. ¿Continuar?`)) return;
    prepararSemana(lunes, false);
}
function prepararSemana(lunes: string, automatica: boolean) {
    titulo.value = tituloSemana(lunes);
    diasSemana(lunes).forEach((d, i) => { dias[i] = d; });
    aplicarDias();
    const { msg, vacios } = llenarPuestos();
    showAlert(vacios ? 'Nueva semana preparada (incompleta)' : 'Nueva semana preparada',
        `${automatica ? 'Como es lunes, ya quedó lista para revisar la semana' : 'Quedó lista para revisar la semana'} ${rangoSemana(lunes)}. ${msg}`
        + (notas.value.length ? '\n\nLas notas de «Tener en cuenta» son las de la semana anterior: actualízalas si hace falta.' : ''), !!vacios);
}
// Llena los puestos del borrador y devuelve el resumen para mostrarlo
function llenarPuestos(): { msg: string; vacios: number } {
    // Semana anterior: si cambiaste el título, es la que está guardada; si no, la copia guardada de la semana previa.
    const guardada: Partial<Semana> = estado.dbRaw.semana || estado.semana || {};
    const tit = titulo.value.trim();
    const esNueva = tit && tit !== String(guardada.titulo || '').trim();
    const anterior: { titulo?: string; roles?: Pick<Rol, 'personas' | 'ids'>[] } | null = esNueva ? guardada : (guardada.anterior || null);
    const previo = anterior ? diasServidos({ roles: anterior.roles || [] }, equipo.value) : {};

    const slots: { r: number; d: number }[] = [], candidatos: string[][] = [];
    roles.value.forEach((r, rIdx) => [0, 1, 2].forEach(d => {
        slots.push({ r: rIdx, d });
        candidatos.push(equipo.value.filter(m => m.nombre.trim() && m.activo && m.skills.includes(r.rol) && disponible(m, d)).map(m => m.id));
    }));
    const res = calcularAsignacion(slots, candidatos, previo);
    slots.forEach((x, i) => { sel.value[x.r][x.d] = res.sel[i] || ''; });

    const nombre = (id: string) => (equipo.value.find(m => m.id === id) || { nombre: '' }).nombre || id;
    const diaN = (d: number) => dias[d].trim() || ('Día ' + (d + 1));
    let msg = `Se llenaron ${slots.length - res.vacios} de ${slots.length} puestos.`;
    if (res.vacios) {
        const faltan = slots.map((x, i) => res.sel[i] ? null : `${roles.value[x.r].rol} – ${diaN(x.d)}`).filter(Boolean);
        msg += `\n\n⚠ Sin nadie disponible: ${faltan.join(', ')}. Revisa las habilidades y los días de cada miembro en Equipo, o asígnalo a mano.`;
    }
    if (res.excepciones.length) msg += `\n\n⚠ Por disponibilidad, repiten 2 días como la semana anterior: ${res.excepciones.map(nombre).join(', ')}.`;
    msg += anterior
        ? `\n\nSemana anterior usada para comparar: «${String(anterior.titulo || 'sin título').trim()}».`
        : '\n\nNo hay una semana anterior registrada para comparar. Consejo: cambia primero el título a la nueva semana y luego usa este botón.';
    msg += '\n\nRevisa y ajusta lo que necesites; nada se guarda hasta que toques «Guardar Cambios».';
    return { msg, vacios: res.vacios };
}

// ---- Cumpleaños (con los cambios de Equipo aún sin guardar) ----
const cumpleHoy = computed(() => cumpleanosDeSemana(hoyColombia(), equipo.value, 1));
const previa = computed(() => cumpleanosAMostrar(equipo.value));
const sinFecha = computed(() => equipo.value.filter(m => String(m.nombre || '').trim() && !cumpleValido(m.cumple)).length);
const enCurso = (k: string) => !!ocupado[k];
const marcar = (k: string) => () => { ocupado[k] = true; return () => { delete ocupado[k]; }; };
const felicitarHoy = () => felicitarAhora(cumpleHoy.value, marcar('cumpleHoy'));
const felicitarMiembro = (m: Miembro) => felicitarAhora([{ id: m.id, nombre: m.nombre.trim() }], marcar('fel:' + m.id));

// ---- Equipo ----
// Vista en tarjetas o en lista (se recuerda en este dispositivo)
const leerVista = () => { try { return localStorage.getItem('cfg_equipo_vista'); } catch (e) { return null; } };
const vista = ref(leerVista() === 'lista' ? 'lista' : 'tarjetas');
const elegirVista = (v: 'tarjetas' | 'lista') => { vista.value = v; try { localStorage.setItem('cfg_equipo_vista', v); } catch (e) { /* no se recuerda */ } };
const alternarFila = (id: string) => { abiertos.has(id) ? abiertos.delete(id) : abiertos.add(id); };
const activos = computed(() => equipo.value.filter(m => m.activo).length);
const diasCortos = (m: Miembro) => DIAS_SERVICIO.filter(d => diasDe(m).includes(d.k)).map(d => d.l.slice(0, 3)).join(' · ');
const cumpleCorto = (m: Miembro) => { const c = cumpleDe(m); return `${c.d} ${MESES[c.m - 1].slice(0, 3).toLowerCase()}`; };
async function enfocarUltimo(selector: string) {
    await nextTick();
    const inputs = modal.value!.querySelectorAll<HTMLElement>(selector);
    if (inputs.length) { const last = inputs[inputs.length - 1]; last.focus(); last.scrollIntoView({ block: 'center', behavior: 'smooth' }); }
}
function addMember() {
    const id = nuevoId('m');
    abiertos.add(id);
    equipo.value.push({ id, nombre: '', activo: true, skills: [], dias: DIAS_SERVICIO.map(d => d.k), uiDia: '', uiMes: '' });
    enfocarUltimo('#cfg-equipo-container input[type=text]');
}
function quitarMiembro(idx: number) {
    const m = equipo.value[idx];
    if (!confirm('¿Eliminar a ' + (m.nombre || 'este miembro') + ' del equipo? También se quitará de la programación.')) return;
    sel.value = sel.value.map(row => row.map(v => v === m.id ? '' : v));
    equipo.value.splice(idx, 1);
}

// ---- Problemas ----
const TA = 'w-full border border-slate-300 p-2 rounded text-base sm:text-sm focus:ring-1 focus:ring-marca-500 outline-none';
function addProblema() {
    problemas.value.push({ id: nuevoId('p'), problema: '', causas: '', revisar: '' });
    enfocarUltimo('#cfg-problemas-container .p-titulo');
}
function quitarProblema(idx: number) {
    if (!confirm('¿Eliminar «' + (problemas.value[idx].problema || 'este problema') + '» de la lista?')) return;
    problemas.value.splice(idx, 1);
}

// ---- Eventos ----
const INP = 'w-full border border-slate-300 p-2 rounded text-base sm:text-sm focus:ring-1 focus:ring-marca-500 outline-none bg-white';
const pasado = (e: Evento) => { const t = inicioEvento(e); return Number.isFinite(t) && t < Date.now(); };
function addEvento() {
    eventos.value.push({ id: nuevoId('e'), titulo: '', fecha: '', hora: '', descripcion: '' });
    enfocarUltimo('#cfg-eventos-container .ev-titulo');
}
function quitarEvento(idx: number) {
    if (!confirm('¿Eliminar el evento «' + (eventos.value[idx].titulo || 'sin nombre') + '»?')) return;
    eventos.value.splice(idx, 1);
}
const avisarEvento = (e: Evento) => enviarAvisoEvento(e, marcar('ev:' + e.id));

// ---- Notas ----
// En el celular cada nota tiene un menú de tres puntos (ícono y eliminar) y empieza sin ícono; en el computador sigue igual.
const enCelular = () => window.matchMedia('(max-width: 639px)').matches;
const menuNota = ref(0);   // nota con el menú de tres puntos abierto (0 = ninguna)
function addCfgNote() {
    const movil = enCelular();
    notas.value.push({ k: llave(), texto: '', conIcono: !movil });
    if (movil) enfocarUltimo('#cfg-notas-container .cfg-nota-m-texto');
}
const quitarNota = (n: NotaUI) => { notas.value = notas.value.filter(x => x !== n); menuNota.value = 0; };
const alternarIcono = (n: NotaUI) => { n.conIcono = !n.conIcono; menuNota.value = 0; };
document.addEventListener('click', (e) => { if (menuNota.value && !(e.target as Element).closest('.cfg-nota-menu')) menuNota.value = 0; });
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') menuNota.value = 0; });

// ---- Código del grupo para reportar novedades del inventario ----
async function consultarCodigo() {
    if (!admin.value) { codigoEstado.value = null; return; }
    codigoEstado.value = { cls: 'text-slate-500', texto: 'Consultando…' };
    try {
        const r = await apiInventario('estado', { dispositivoId: puente.pushIdGuardado() }, true);
        codigoEstado.value = r.codigoDefinido
            ? { cls: 'text-emerald-700', i: 'fa-circle-check', texto: 'Hay un código definido.' }
            : { cls: 'text-amber-700', i: 'fa-triangle-exclamation', texto: 'Aún no hay código: los miembros no pueden reportar hasta que lo definas.' };
    } catch (e) { codigoEstado.value = { cls: 'text-slate-400', texto: 'No se pudo consultar el código (' + (e as Error).message + ')' }; }
}
async function guardarCodigo() {
    const c = codigo.value.trim();
    if (!/^[A-Za-z0-9]{4,12}$/.test(c)) { showAlert('Código no válido', 'El código debe tener entre 4 y 12 letras o números, sin espacios.', true); return; }
    const fin = marcar('codigo')();
    try {
        await apiInventario('cambiarCodigo', { codigo: c }, true);
        fin();
        codigo.value = '';
        consultarCodigo();
        showAlert('Código guardado', `El nuevo código para reportar novedades es «${c}». Compártelo con el grupo; el anterior deja de funcionar.`);
    } catch (e) { fin(); showAlert('No se pudo guardar el código', (e as Error).message, true); }
}

// ---- Guardar ----
async function guardar() {
    // --- Validar equipo ---
    const nombres = equipo.value.map(m => m.nombre.trim());
    if (nombres.some(n => !n)) { equipo.value.forEach(m => { if (!m.nombre.trim()) abiertos.add(m.id); }); irA('equipo'); showAlert('Falta un nombre', 'Hay miembros del equipo sin nombre. Escríbelo o elimina la fila.', true); return; }
    const lower = nombres.map(n => n.toLowerCase());
    const dup = lower.find((n, i) => lower.indexOf(n) !== i);
    if (dup) { irA('equipo'); showAlert('Nombre repetido', 'Hay dos miembros con el mismo nombre. Diferéncialos (por ejemplo, con el apellido).', true); return; }

    const validRoles = roleNames();
    const miembros = equipo.value.map(m => ({
        id: m.id, nombre: m.nombre.trim(), activo: !!m.activo, skills: m.skills.filter(s => validRoles.includes(s)),
        dias: DIAS_SERVICIO.map(d => d.k).filter(k => diasDe(m).includes(k)),
        cumple: cumpleValido(m.cumple) ? m.cumple : ''
    }));
    const nameOf = (id: string) => (miembros.find(m => m.id === id) || { nombre: '' }).nombre || '';

    // --- Armar programación ---
    const nuevaSemana: Semana = {
        titulo: titulo.value.replace(/\s+/g, ' ').trim(),
        dias: [0, 1, 2].map(i => dias[i]),
        roles: roles.value.map((r, rIdx) => ({
            rol: r.rol, icono: r.icono,
            personas: sel.value[rIdx].map(v => v.startsWith('legacy:') ? v.slice(7) : (v ? nameOf(v) : '')),
            ids: sel.value[rIdx].map(v => (v && !v.startsWith('legacy:')) ? v : '')
        })),
        notas: notas.value.map(n => ({ conIcono: !!n.conIcono, texto: String(n.texto || '').trim() })).filter(n => n.texto)
    };
    // --- Problemas: se descartan filas totalmente vacías ---
    const listaProblemas = problemas.value
        .map(p => ({ id: p.id, problema: (p.problema || '').trim(), causas: (p.causas || '').trim(), revisar: (p.revisar || '').trim() }))
        .filter(p => p.problema || p.causas || p.revisar);
    if (listaProblemas.some(p => !p.problema)) { irA('problemas'); showAlert('Falta el título de un problema', 'Hay un problema sin título. Escríbelo o elimina esa tarjeta.', true); return; }

    // --- Eventos: se descartan filas vacías y los que pasaron hace más de 30 días ---
    const lista = eventos.value
        .map(e => ({ id: e.id, titulo: (e.titulo || '').trim(), fecha: e.fecha || '', hora: e.hora || '', descripcion: (e.descripcion || '').trim() }))
        .filter(e => e.titulo || e.fecha || e.hora || e.descripcion);
    const evMal = lista.find(e => !e.titulo || !Number.isFinite(inicioEvento(e)));
    if (evMal) { irA('eventos'); showAlert('Falta información de un evento', 'Cada evento necesita nombre, fecha y hora' + (evMal.titulo ? ' (revisa «' + evMal.titulo + '»)' : '') + '. Complétalo o elimínalo.', true); return; }
    nuevaSemana.eventos = lista
        .filter(e => inicioEvento(e) > Date.now() - 30 * 24 * 3600 * 1000)
        .sort((a, b) => inicioEvento(a) - inicioEvento(b));

    if (await puente.guardarConfig({ nuevaSemana, miembros, problemas: listaProblemas, notificar: notificar.value })) irALaApp();
}
</script>

<template>
    <!-- Página de configuración (reemplaza el contenido de la app mientras está abierta; ver abrir()) -->
    <section id="configurar-pagina" ref="modal" :class="['flex-grow w-full max-w-6xl mx-auto px-3 sm:px-4 pt-4 md:pt-6', { hidden: !abiertaRef }]" aria-label="Configuración">
        <div class="flex flex-wrap items-center justify-between gap-2 mb-3">
            <button id="cfg-volver" type="button" class="inline-flex items-center gap-2 text-sm font-bold text-marca-700 hover:text-marca-900" @click="volver"><i class="fa-solid fa-arrow-left"></i> Volver a la app</button>
            <button id="admin-logout-btn" :class="['text-xs sm:text-sm font-bold text-slate-500 hover:text-slate-800 underline', { hidden: !estado.usuario }]" @click="puente.cerrarSesion()"><i class="fa-solid fa-right-from-bracket mr-1"></i>Cerrar sesión</button>
        </div>
        <h2 class="titulo-banda"><i class="fa-solid fa-gear"></i> Configuración</h2>
        <div class="lg:flex lg:items-start lg:gap-6">
            <nav id="cfg-nav" aria-label="Secciones de configuración" :class="CLASE_MENU">
                <button v-for="t in TABS" :id="'admin-tab-' + t.n" :key="t.n" type="button" :class="claseMenuBoton(tab === t.n)" :aria-current="tab === t.n ? 'page' : undefined" @click="irA(t.n)"><i :class="`${t.i} text-base lg:w-5 lg:text-center`"></i><span>{{ t.t }}</span></button>
            </nav>
            <div class="flex-1 min-w-0">
              <div id="admin-pane-prog" :class="tab === 'prog' ? 'flex flex-col gap-6' : 'hidden'">
                <!-- Título -->
                <div class="bg-white p-4 rounded-xl shadow-sm border border-slate-200">
                    <label for="cfg-titulo" class="block font-bold text-slate-700 mb-1">Título / Rango de Fechas</label>
                    <div class="cfg-crece cfg-titulo-caja" :data-texto="titulo"><textarea id="cfg-titulo" v-model="titulo" rows="1" @keydown.enter.prevent></textarea></div>
                    <div class="flex flex-wrap items-center gap-x-3 gap-y-1 mt-3">
                        <button id="cfg-nueva-semana" type="button" class="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-marca-600 hover:bg-marca-700 text-white font-bold text-sm shadow-sm transition-colors" @click="nuevaSemana"><i class="fa-solid fa-calendar-plus"></i> Nueva semana</button>
                        <span id="cfg-nueva-semana-rango" class="text-xs text-slate-500">Prepara la semana <strong>{{ propuesta ? rangoSemana(propuesta) : '' }}</strong>: título, fechas y participantes. Los lunes se hace sola al entrar.</span>
                    </div>
                </div>

                <!-- Cumpleaños de la semana (en el celular va al final) -->
                <div id="cfg-cumple" class="max-sm:order-last bg-white p-4 rounded-xl shadow-sm border border-pink-200">
                    <div id="cfg-cumple-hoy">
                        <div v-if="cumpleHoy.length" class="mb-4 rounded-xl bg-gradient-to-r from-pink-600 to-marca-500 text-white p-3 flex flex-col sm:flex-row sm:items-center gap-2">
                            <p class="flex-1 font-bold"><span class="text-xl mr-1">🎉</span>Hoy {{ cumpleHoy.length > 1 ? 'cumplen' : 'cumple' }} años: <span class="font-extrabold">{{ joinEs(cumpleHoy.map(c => c.nombre)) }}</span>
                                <span class="block text-xs font-semibold text-pink-100">La felicitación se envía sola a todo el equipo a las 11:00 a. m.{{ estado.pushVapid ? ' Si quieres, envíala ahora.' : '' }}</span></p>
                            <button v-if="estado.pushVapid" id="cfg-cumple-felicitar" type="button" :disabled="enCurso('cumpleHoy')" class="shrink-0 inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg bg-white text-pink-700 hover:bg-pink-50 font-extrabold text-sm" @click="felicitarHoy">
                                <template v-if="enCurso('cumpleHoy')"><i class="fa-solid fa-spinner fa-spin"></i> Enviando…</template>
                                <template v-else><i class="fa-solid fa-paper-plane"></i> Enviar felicitación ahora</template>
                            </button>
                        </div>
                    </div>
                    <h3 class="font-bold text-slate-700 mb-1">🎂 Cumpleaños de la semana <span class="text-xs font-bold text-emerald-700 bg-emerald-50 rounded-full px-2 py-0.5 align-middle">Automático</span></h3>
                    <p class="text-xs text-slate-500 mb-3">No hay que hacer nada: la ventana de programación muestra sola, antes de la programación, quién del equipo (activos e inactivos) cumple años en la semana, de lunes a domingo. Los <strong>domingos</strong> ya muestra la semana que empieza al día siguiente (y a quien cumpla ese domingo). Las fechas se registran en <strong>Equipo</strong>.</p>
                    <div id="cfg-cumple-previa">
                        <p class="text-xs font-bold text-slate-600 mb-1">{{ textoSemanaCumple() }}</p>
                        <template v-if="previa.length">
                            <p class="text-xs font-bold text-pink-700 uppercase mb-1">Se muestra al equipo:</p>
                            <ul class="space-y-1">
                                <li v-for="c in previa" :key="c.id + c.fecha" class="flex items-center gap-2 bg-pink-50 border border-pink-100 rounded-lg px-3 py-2 text-sm"><span>🎉</span><span class="flex-1"><strong>{{ c.nombre }}</strong> — {{ fechaLarga(c.fecha) }}<template v-if="c.fecha === hoyColombia()">{{ ' ' }}<span class="text-[11px] font-extrabold uppercase bg-pink-600 text-white rounded-full px-2 py-0.5">¡Hoy!</span></template></span></li>
                            </ul>
                        </template>
                        <p v-else class="text-sm text-slate-500"><i class="fa-regular fa-calendar-xmark mr-1"></i>Nadie del equipo cumple años en esta semana.</p>
                        <p v-if="sinFecha" class="text-xs text-amber-700 mt-2"><i class="fa-solid fa-circle-info mr-1"></i>{{ sinFecha }} miembro(s) sin fecha de cumpleaños registrada (se agrega en Equipo).</p>
                    </div>
                </div>

                <!-- Días y Participantes -->
                <div class="bg-white p-4 rounded-xl shadow-sm border border-slate-200 overflow-x-auto">
                    <h3 class="font-bold text-slate-700 mb-1">Participantes por Día y Rol</h3>
                    <p class="text-xs text-slate-500 mb-3">Cada lista muestra solo a los miembros <strong>activos</strong> que tengan esa habilidad, que <strong>puedan servir ese día</strong> (se marca en Equipo) y que no estén asignados en otro rol el mismo día. Si no hay nadie, deja la opción vacía.</p>
                    <div class="flex flex-wrap items-center gap-2 mb-4">
                        <button type="button" class="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-marca-600 hover:bg-marca-700 text-white font-bold text-sm shadow-sm transition-colors" @click="asignarAutomaticamente"><i class="fa-solid fa-wand-magic-sparkles"></i> Asignar automáticamente</button>
                        <span class="text-xs text-slate-500">Llena la semana según disponibilidad. Después puedes ajustar lo que quieras antes de guardar.</span>
                    </div>
                    <div class="hidden sm:block">
                    <table class="w-full min-w-[600px] text-sm">
                        <thead>
                            <tr>
                                <th class="w-1/4">Roles \ Días ➡️</th>
                                <th v-for="i in [0, 1, 2]" :key="i"><input :id="'cfg-dia-' + i" type="text" :value="dias[i]" class="w-full border border-slate-300 p-1.5 rounded text-center font-bold" :placeholder="'Día ' + (i + 1)" @input="escribirDia(i, ($event.target as HTMLInputElement).value)" @change="aplicarDias"></th>
                            </tr>
                        </thead>
                        <tbody id="cfg-roles-body">
                            <tr v-for="(r, rIdx) in roles" :key="rIdx">
                                <td class="py-2 font-semibold text-slate-700 whitespace-nowrap"><i :class="`fa-solid ${r.icono} text-slate-400 mr-2 w-4`"></i> {{ r.rol }}</td>
                                <td v-for="i in [0, 1, 2]" :key="i" class="py-2 px-1"><select :data-r="rIdx" :data-d="i" class="cfg-select w-full border border-slate-300 bg-white p-1.5 rounded text-sm focus:ring-1 focus:ring-marca-500 outline-none" @change="elegir(rIdx, i, ($event.target as HTMLInputElement).value)"><option v-for="o in opciones(rIdx, i)" :key="o.v" :value="o.v" :selected="o.s">{{ o.t }}</option></select></td>
                            </tr>
                        </tbody>
                    </table>
                    </div>
                    <!-- Vista móvil: una tarjeta por día, con los roles apilados en vertical -->
                    <div id="cfg-roles-cards" class="sm:hidden space-y-4">
                        <div v-for="i in [0, 1, 2]" :key="i" class="border border-slate-200 rounded-xl overflow-hidden bg-slate-50">
                            <div class="bg-marca-100 px-3 py-2 flex items-center gap-2">
                                <i class="fa-regular fa-calendar text-marca-600"></i>
                                <input type="text" :data-d="i" :value="dias[i]" :placeholder="'Día ' + (i + 1)" class="cfg-dia-m flex-1 min-w-0 border border-marca-200 bg-white p-2 rounded text-base font-bold text-marca-800 outline-none focus:ring-2 focus:ring-marca-500" @input="escribirDia(i, ($event.target as HTMLInputElement).value)" @change="aplicarDias">
                            </div>
                            <div class="p-3 space-y-3">
                                <div v-for="(r, rIdx) in roles" :key="rIdx" class="cfg-rol-m">
                                    <label :for="`cfg-m-${rIdx}-${i}`" class="text-sm font-bold text-slate-700"><i :class="`fa-solid ${r.icono} text-slate-400 w-5 mr-1 text-center`"></i>{{ r.rol }}</label>
                                    <select :id="`cfg-m-${rIdx}-${i}`" :data-r="rIdx" :data-d="i" class="cfg-select w-full min-w-0 border border-slate-300 bg-white p-2.5 rounded-lg text-base focus:ring-2 focus:ring-marca-500 outline-none" @change="elegir(rIdx, i, ($event.target as HTMLInputElement).value)"><option v-for="o in opciones(rIdx, i)" :key="o.v" :value="o.v" :selected="o.s">{{ o.t }}</option></select>
                                </div>
                            </div>
                        </div>
                    </div>
                </div>

                <!-- Notas -->
                <div class="bg-white p-4 rounded-xl shadow-sm border border-slate-200">
                    <div class="flex justify-between items-center mb-3">
                        <h3 class="font-bold text-slate-700">Tener en cuenta (Notas)</h3>
                        <button class="text-xs bg-marca-100 text-marca-700 px-3 py-1.5 rounded hover:bg-marca-200 font-bold" @click="addCfgNote"><i class="fa-solid fa-plus mr-1"></i> Agregar Nota</button>
                    </div>
                    <div id="cfg-notas-container" class="space-y-3">
                        <template v-for="n in notas" :key="n.k">
                        <div class="hidden sm:flex items-start gap-3 bg-slate-100 p-3 rounded border border-slate-200 cfg-note-row"><div class="flex flex-col gap-1 items-center justify-center mt-1"><label class="text-[10px] font-bold text-slate-500 uppercase">Ícono</label><input v-model="n.conIcono" type="checkbox" class="cfg-note-icon w-4 h-4 accent-marca-500"></div><textarea v-model="n.texto" class="cfg-note-text w-full flex-grow border border-slate-300 p-2 rounded text-sm min-h-[60px] outline-none focus:ring-1 focus:ring-marca-500"></textarea><button class="text-red-400 hover:text-red-600 p-2" @click="quitarNota(n)"><i class="fa-solid fa-trash"></i></button></div>
                        <!-- Celular: el texto crece hacia abajo para verse completo; ícono y eliminar están en los tres puntos -->
                        <div class="sm:hidden cfg-nota-m flex items-start gap-2 bg-slate-100 py-2 pl-3 pr-1 rounded-xl border border-slate-200">
                            <i v-if="n.conIcono" class="fa-solid fa-circle-exclamation text-amber-500 mt-3.5" title="Con ícono"></i>
                            <div class="cfg-crece flex-1 min-w-0" :data-texto="n.texto"><textarea v-model="n.texto" rows="1" class="cfg-nota-m-texto" placeholder="Escribe la nota" aria-label="Texto de la nota"></textarea></div>
                            <div class="cfg-nota-menu relative shrink-0">
                                <button type="button" class="w-11 h-11 rounded-full text-slate-500 hover:bg-slate-200" aria-label="Opciones de la nota" aria-haspopup="true" :aria-expanded="menuNota === n.k ? 'true' : 'false'" @click="menuNota = menuNota === n.k ? 0 : n.k"><i class="fa-solid fa-ellipsis-vertical text-lg"></i></button>
                                <div v-if="menuNota === n.k" class="absolute right-1 top-full z-10 w-48 bg-white border border-slate-200 rounded-xl shadow-xl overflow-hidden text-sm font-bold">
                                    <button type="button" class="flex items-center gap-3 w-full px-4 py-3 text-left text-slate-700 hover:bg-marca-50" @click="alternarIcono(n)"><i class="fa-solid fa-circle-exclamation w-4 text-amber-500"></i>{{ n.conIcono ? 'Quitar ícono' : 'Agregar ícono' }}</button>
                                    <button type="button" class="flex items-center gap-3 w-full px-4 py-3 text-left text-red-600 hover:bg-red-50 border-t border-slate-100" @click="quitarNota(n)"><i class="fa-solid fa-trash w-4"></i>Eliminar</button>
                                </div>
                            </div>
                        </div>
                        </template>
                    </div>
                </div>
              </div>

              <!-- Pestaña Equipo -->
              <div id="admin-pane-equipo" :class="['space-y-4', { hidden: tab !== 'equipo' }]">
                <div class="bg-white p-4 rounded-xl shadow-sm border border-slate-200">
                    <div class="flex flex-wrap justify-between items-center gap-2 mb-1">
                        <h3 class="font-bold text-slate-700">Miembros del equipo</h3>
                        <button class="text-xs bg-marca-100 text-marca-700 px-3 py-1.5 rounded hover:bg-marca-200 font-bold" @click="addMember"><i class="fa-solid fa-user-plus mr-1"></i> Agregar miembro</button>
                    </div>
                    <p class="text-xs text-slate-500 mb-3">Marca las habilidades de cada persona, los días que puede servir (martes, jueves, domingo) y si está activa. Los miembros inactivos no aparecen en las listas de la programación.</p>
                    <div v-if="equipo.length" class="flex flex-wrap items-center justify-between gap-2 mb-3">
                        <p id="cfg-equipo-conteo" class="text-sm font-bold text-slate-500">{{ equipo.length }} {{ equipo.length === 1 ? 'miembro' : 'miembros' }} · {{ activos }} {{ activos === 1 ? 'activo' : 'activos' }}</p>
                        <div class="inline-flex bg-white border border-marca-200 rounded-full p-1" role="group" aria-label="Forma de ver el equipo">
                            <button type="button" data-vista-eq="tarjetas" class="inv-vista-btn" :aria-pressed="vista === 'tarjetas' ? 'true' : 'false'" title="Ver en tarjetas" @click="elegirVista('tarjetas')"><i class="fa-solid fa-grip"></i><span>Tarjetas</span></button>
                            <button type="button" data-vista-eq="lista" class="inv-vista-btn" :aria-pressed="vista === 'lista' ? 'true' : 'false'" title="Ver en lista" @click="elegirVista('lista')"><i class="fa-solid fa-list"></i><span>Lista</span></button>
                        </div>
                    </div>
                    <!-- Vista en lista: una fila por persona; al tocarla se despliega para editar. El interruptor cambia activo/inactivo sin abrirla -->
                    <div v-if="vista === 'lista'" id="cfg-equipo-container" :class="['border-slate-200 rounded-xl overflow-hidden divide-y divide-slate-200', { border: equipo.length }]">
                        <div v-if="equipo.length" class="eq-fila eq-enc bg-marca-50 text-[11px] font-extrabold uppercase text-marca-800"><span class="eq-datos"><span>Nombre</span><span>Habilidades</span><span>Puede servir</span><span>Cumpleaños</span></span><span>Estado</span><span></span></div>
                        <div v-for="(m, idx) in equipo" :key="m.id" :data-m="idx" :class="abiertos.has(m.id) ? 'bg-marca-50/60' : m.activo ? 'bg-white' : 'bg-slate-50'">
                            <div class="eq-fila">
                                <button type="button" class="eq-abrir eq-datos" :aria-expanded="abiertos.has(m.id) ? 'true' : 'false'" @click="alternarFila(m.id)">
                                    <span :class="['font-bold truncate', m.activo ? 'text-slate-800' : 'text-slate-500']">{{ m.nombre.trim() || 'Sin nombre' }}</span>
                                    <span class="text-xs md:text-sm text-slate-600"><template v-if="m.skills.length">{{ m.skills.join(', ') }}</template><span v-else class="text-amber-700 font-bold">Sin habilidades</span></span>
                                    <span class="text-xs md:text-sm text-slate-600">
                                        <span v-if="diasDe(m).length">{{ diasCortos(m) }}</span><span v-else class="text-amber-700 font-bold">Ningún día</span>
                                        <span v-if="cumpleValido(m.cumple)" class="md:hidden"> · 🎂 {{ cumpleCorto(m) }}</span>
                                    </span>
                                    <span class="hidden md:block text-sm text-slate-600"><template v-if="cumpleValido(m.cumple)">🎂 {{ cumpleCorto(m) }}</template><span v-else class="text-slate-400">—</span></span>
                                </button>
                                <button type="button" role="switch" class="eq-activo" :aria-checked="m.activo ? 'true' : 'false'" :aria-label="`${m.nombre.trim() || 'Miembro'}: activo`" @click="m.activo = !m.activo"><span :class="['inv-switch verde', { on: m.activo }]"></span><span :class="['text-[11px] font-extrabold', m.activo ? 'text-emerald-700' : 'text-slate-500']">{{ m.activo ? 'Activo' : 'Inactivo' }}</span></button>
                                <button type="button" class="eq-flecha" :aria-label="abiertos.has(m.id) ? 'Cerrar' : 'Editar'" @click="alternarFila(m.id)"><i :class="['fa-solid fa-chevron-down transition-transform', { 'rotate-180': abiertos.has(m.id) }]"></i></button>
                            </div>
                            <div v-if="abiertos.has(m.id)" class="px-3 pb-3"><TarjetaMiembro :m="m" :roles="roleNames()" :felicitando="enCurso('fel:' + m.id)" en-lista @eliminar="quitarMiembro(idx)" @felicitar="felicitarMiembro(m)" /></div>
                        </div>
                    </div>
                    <!-- Vista en tarjetas -->
                    <div v-else id="cfg-equipo-container" class="space-y-3">
                        <TarjetaMiembro v-for="(m, idx) in equipo" :key="m.id" :data-m="idx" :m="m" :roles="roleNames()" :felicitando="enCurso('fel:' + m.id)" @eliminar="quitarMiembro(idx)" @felicitar="felicitarMiembro(m)" />
                    </div>
                    <p id="cfg-equipo-empty" :class="['text-sm text-slate-500 text-center py-4', { hidden: equipo.length > 0 }]">Aún no hay miembros. Agrega el primero.</p>
                    <!-- Solo móvil: botón al final de la lista para no tener que subir -->
                    <button class="sm:hidden w-full mt-3 py-3 border-2 border-dashed border-marca-300 bg-marca-50 text-marca-700 hover:bg-marca-100 font-bold rounded-xl transition-colors" @click="addMember"><i class="fa-solid fa-user-plus mr-2"></i> Agregar miembro</button>
                </div>
                <div class="bg-white p-4 rounded-xl shadow-sm border border-slate-200">
                    <h3 class="font-bold text-slate-700 mb-1"><i class="fa-solid fa-key text-marca-500 mr-1"></i> Código para reportar novedades del inventario</h3>
                    <p class="text-xs text-slate-500 mb-2">Los miembros lo escriben al reportar una novedad de un equipo. Compártelo con el grupo (por ejemplo, por WhatsApp). Por seguridad no se muestra el código actual: escribe uno nuevo para cambiarlo. Se guarda al instante, sin necesidad de «Guardar Cambios».</p>
                    <p id="cfg-inv-codigo-estado" :class="`text-xs font-bold ${codigoEstado ? codigoEstado.cls : 'text-slate-500'} mb-2`"><template v-if="codigoEstado"><i v-if="codigoEstado.i" :class="`fa-solid ${codigoEstado.i} mr-1`"></i>{{ codigoEstado.texto }}</template></p>
                    <div class="flex flex-col sm:flex-row gap-2">
                        <input id="cfg-inv-codigo" v-model="codigo" maxlength="12" autocomplete="off" placeholder="Nuevo código (4 a 12 letras o números)" class="flex-1 border border-slate-300 p-2 rounded text-base sm:text-sm focus:ring-1 focus:ring-marca-500 outline-none">
                        <button id="cfg-inv-codigo-btn" type="button" :disabled="enCurso('codigo')" class="px-4 py-2 rounded-lg bg-slate-800 hover:bg-slate-900 text-white font-bold text-sm" @click="guardarCodigo">
                            <template v-if="enCurso('codigo')"><i class="fa-solid fa-spinner fa-spin mr-2"></i>Un momento…</template>
                            <template v-else><i class="fa-solid fa-floppy-disk mr-1"></i> Guardar código</template>
                        </button>
                    </div>
                </div>
              </div>

              <!-- Pestaña Eventos -->
              <div id="admin-pane-eventos" :class="['space-y-4', { hidden: tab !== 'eventos' }]">
                <div class="bg-white p-4 rounded-xl shadow-sm border border-slate-200">
                    <div class="flex flex-wrap justify-between items-center gap-2 mb-1">
                        <h3 class="font-bold text-slate-700">Eventos</h3>
                        <button class="text-xs bg-marca-100 text-marca-700 px-3 py-1.5 rounded hover:bg-marca-200 font-bold" @click="addEvento"><i class="fa-solid fa-plus mr-1"></i> Agregar evento</button>
                    </div>
                    <p class="text-xs text-slate-500 mb-3">Reuniones, tiempos de oración u otras actividades con fecha y hora (hora de Colombia). Se muestran al equipo después de la programación y quienes tengan los avisos activados reciben una notificación <strong>24 horas antes</strong> y otra <strong>1 hora antes</strong>. Los eventos pasados se ocultan solos.</p>
                    <div id="cfg-eventos-container" class="space-y-3">
                        <div v-for="(e, idx) in eventos" :key="e.id" :class="`rounded-xl border ${pasado(e) ? 'border-slate-200 bg-slate-100 opacity-70' : 'border-marca-200 bg-marca-50/50'} p-3 space-y-2`" :data-ev="idx">
                            <div class="flex items-start gap-2">
                                <div class="flex-1 min-w-0">
                                    <label class="block text-xs font-bold text-slate-500 uppercase mb-1">Evento <span v-if="pasado(e)" class="ml-1 normal-case text-slate-400">(ya pasó)</span></label>
                                    <input v-model="e.titulo" type="text" maxlength="80" placeholder="Ej. Reunión de oración del equipo" :class="`ev-titulo ${INP} font-semibold`">
                                </div>
                                <button class="ev-del text-red-400 hover:text-red-600 p-2 mt-5" title="Eliminar evento" @click="quitarEvento(idx)"><i class="fa-solid fa-trash"></i></button>
                            </div>
                            <div class="grid grid-cols-2 gap-2">
                                <div><label class="block text-xs font-bold text-slate-500 uppercase mb-1">Fecha</label><input v-model="e.fecha" type="date" :class="`ev-fecha ${INP}`"></div>
                                <div><label class="block text-xs font-bold text-slate-500 uppercase mb-1">Hora</label><input v-model="e.hora" type="time" :class="`ev-hora ${INP}`"></div>
                            </div>
                            <div>
                                <label class="block text-xs font-bold text-slate-500 uppercase mb-1">Detalles (opcional)</label>
                                <textarea v-model="e.descripcion" rows="2" maxlength="300" placeholder="Lugar, qué llevar, etc." :class="`ev-desc ${INP}`"></textarea>
                            </div>
                            <button v-if="estado.pushVapid && !pasado(e)" type="button" :disabled="enCurso('ev:' + e.id)" class="ev-enviar w-full sm:w-auto inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg border-2 border-marca-300 bg-white text-marca-700 hover:bg-marca-50 font-bold text-sm transition-colors" @click="avisarEvento(e)">
                                <template v-if="enCurso('ev:' + e.id)"><i class="fa-solid fa-spinner fa-spin"></i> Enviando…</template>
                                <template v-else><i class="fa-solid fa-paper-plane"></i> Enviar notificación ahora</template>
                            </button>
                        </div>
                    </div>
                    <p id="cfg-eventos-empty" :class="['text-sm text-slate-500 text-center py-4', { hidden: eventos.length > 0 }]">No hay eventos. Agrega el primero.</p>
                    <button class="sm:hidden w-full mt-3 py-3 border-2 border-dashed border-marca-300 bg-marca-50 text-marca-700 hover:bg-marca-100 font-bold rounded-xl transition-colors" @click="addEvento"><i class="fa-solid fa-plus mr-2"></i> Agregar evento</button>
                </div>
              </div>

              <!-- Pestaña Problemas -->
              <div id="admin-pane-problemas" :class="['space-y-4', { hidden: tab !== 'problemas' }]">
                <div class="bg-white p-4 rounded-xl shadow-sm border border-slate-200">
                    <div class="flex flex-wrap justify-between items-center gap-2 mb-1">
                        <h3 class="font-bold text-slate-700">Solución de problemas</h3>
                        <button class="text-xs bg-marca-100 text-marca-700 px-3 py-1.5 rounded hover:bg-marca-200 font-bold" @click="addProblema"><i class="fa-solid fa-plus mr-1"></i> Agregar problema</button>
                    </div>
                    <p class="text-xs text-slate-500 mb-3">Edita el texto de cada problema, agrega nuevos o elimina los que ya no apliquen. Los cambios se ven en la pestaña «Problemas» después de guardar.</p>
                    <div id="cfg-problemas-container" class="space-y-3">
                        <div v-for="(p, idx) in problemas" :key="p.id || idx" class="rounded-xl border border-slate-200 bg-slate-50 p-3 space-y-2" :data-p="idx">
                            <div class="flex items-start gap-2">
                                <div class="flex-1 min-w-0">
                                    <label class="block text-xs font-bold text-slate-500 uppercase mb-1">Problema</label>
                                    <input v-model="p.problema" type="text" placeholder="Ej. No hay audio en YouTube" :class="`p-titulo ${TA} font-semibold bg-white`">
                                </div>
                                <button class="p-del text-red-400 hover:text-red-600 p-2 mt-5" title="Eliminar problema" @click="quitarProblema(idx)"><i class="fa-solid fa-trash"></i></button>
                            </div>
                            <div>
                                <label class="block text-xs font-bold text-slate-500 uppercase mb-1">Posibles causas</label>
                                <textarea v-model="p.causas" rows="3" :class="`p-causas ${TA} bg-white`"></textarea>
                            </div>
                            <div>
                                <label class="block text-xs font-bold text-slate-500 uppercase mb-1">Qué revisar</label>
                                <textarea v-model="p.revisar" rows="4" :class="`p-revisar ${TA} bg-white`"></textarea>
                            </div>
                        </div>
                    </div>
                    <p id="cfg-problemas-empty" :class="['text-sm text-slate-500 text-center py-4', { hidden: problemas.length > 0 }]">Aún no hay problemas. Agrega el primero.</p>
                    <button class="sm:hidden w-full mt-3 py-3 border-2 border-dashed border-marca-300 bg-marca-50 text-marca-700 hover:bg-marca-100 font-bold rounded-xl transition-colors" @click="addProblema"><i class="fa-solid fa-plus mr-2"></i> Agregar problema</button>
                </div>
              </div>
              <!-- Guardar: siempre a la vista, aunque la lista sea larga -->
              <div id="cfg-guardar" class="cfg-guardar">
                <p v-if="hayCambios" id="cfg-sin-guardar" class="w-full text-xs font-bold text-amber-700"><i class="fa-solid fa-circle-exclamation mr-1"></i>Tienes cambios sin guardar</p>
                <label id="cfg-notificar-wrap" class="mr-auto items-center gap-2 text-xs sm:text-sm font-bold text-slate-600 cursor-pointer" :style="{ display: estado.pushVapid ? 'flex' : 'none' }">
                    <input id="cfg-notificar" v-model="notificar" type="checkbox" class="w-4 h-4 accent-marca-600"> <i class="fa-regular fa-bell text-marca-500"></i> Avisar al equipo si cambia la programación
                </label>
                <div class="flex gap-2 w-full sm:w-auto">
                    <button class="flex-1 sm:flex-none px-5 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold rounded-xl transition-colors" @click="volver">Cancelar</button>
                    <button class="flex-1 sm:flex-none px-5 py-2.5 bg-marca-600 hover:bg-marca-700 text-white font-bold rounded-xl transition-colors whitespace-nowrap" @click="guardar"><i class="fa-solid fa-floppy-disk mr-2"></i>Guardar Cambios</button>
                </div>
              </div>
            </div>
        </div>
    </section>
</template>
