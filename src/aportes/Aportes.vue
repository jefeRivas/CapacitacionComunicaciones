<!-- Módulo de Aportes mensuales (solo administrador): registrar abonos, hermanos, reportes y ajustes,
     más las ventanas de agregar/editar hermano y del certificado. -->
<script setup lang="ts">
import { ref, reactive, computed, watch, nextTick, onMounted } from 'vue';
import { estado, puente } from '../estado.ts';
import { auth } from '../firebase.ts';
import { showAlert } from '../ui/alerta.ts';
import { joinEs } from '../util/texto.ts';
import { MESES } from '../util/fechas.ts';
import { triggerDownload } from '../util/lienzo.ts';
import { AP_YEAR_INICIAL, AP_INICIALES } from '../datos/aportes-iniciales.ts';
import { apMesEstado, apUltimo, apTotal, apSimular, fmtMoney, apSlug, apNorm, apFechaCorta, apFechaImg, apParseMonto, apSorted, balanceAnio, numGasto, estadoHermano } from './calculo.ts';
import { renderCertImage, renderReportImage, renderRecaudoImage, renderGastosImage, apBuildBlob, apShareBlob } from './imagenes.ts';
import { apiInventario } from '../inventario/api.ts';
import { INV_CATEGORIAS, siguienteCodigo, fechaCorta, hoyCO } from '../inventario/datos.ts';
import { ap, iniciarAportes, detenerAportes, apE, apTx, apErr } from './datos.ts';
import { panelAportes } from './panel.ts';
import type { Abono, Hermano, Gasto, TipoGasto, EquipoInv } from '../tipos.ts';
import type { DatosCert, DatosRecaudo, DatosReporte, DatosGastos } from './imagenes.ts';

const modal = ref<HTMLElement | null>(null), herModal = ref<HTMLElement | null>(null), certModal = ref<HTMLElement | null>(null);
const tab = ref('res');
type Tab = { n: string; i: string; t: string; base: string };
const TABS: Tab[] = [
    { n: 'res', i: 'fa-gauge', t: 'Resumen', base: '' },
    { n: 'reg', i: 'fa-hand-holding-dollar', t: 'Registrar', base: '' },
    { n: 'her', i: 'fa-users', t: 'Hermanos', base: ' hover:text-orange-600' },
    { n: 'gas', i: 'fa-receipt', t: 'Gastos', base: ' hover:text-orange-600' },
    { n: 'rep', i: 'fa-chart-column', t: 'Reporte', base: ' hover:text-orange-600' },
    { n: 'set', i: 'fa-sliders', t: 'Ajustes', base: ' hover:text-orange-600' }
];
// Menú de secciones: barra arriba en el celular, columna a la izquierda en el computador
const claseTab = (t: Tab) => `flex-1 lg:flex-none min-w-[3.4rem] flex flex-col lg:flex-row items-center lg:justify-start gap-0.5 lg:gap-2.5 px-0.5 lg:px-4 py-2 lg:py-3 rounded-lg text-[11px] sm:text-xs lg:text-sm font-bold transition-colors ${tab.value === t.n ? 'bg-orange-600 text-white shadow-sm' : 'text-slate-600 hover:bg-orange-50 hover:text-orange-700'}`;
const ocupado = reactive<Record<string, boolean>>({});
async function conBoton(clave: string, fn: () => Promise<void>) { ocupado[clave] = true; try { await fn(); } finally { delete ocupado[clave]; } }

// ---- Datos del año ----
const yn = computed(() => new Date().getFullYear());
const cur = computed(() => ap.years[String(yn.value)] || null);
const tarifa = computed(() => ap.cfg.tarifa || 10000);
const yearsList = computed(() => Object.keys(ap.years).map(Number).filter(n => n > 0).sort((a, b) => b - a));
const prevYear = computed(() => yearsList.value.find(y => y < yn.value && (ap.years[y].hermanos || []).length) || null);
const apGet = (id: string): Hermano | null | undefined => cur.value ? (cur.value.hermanos || []).find(h => h.id === id) : null;
const mesTxt = (i: number) => i < 0 ? 'Ninguno' : MESES[i];

// ---- Abrir / cerrar ----
// Aportes es una página completa: reemplaza el contenido de la app (encabezado aparte) y tiene su dirección (#aportes),
// así el botón «Atrás» del celular vuelve a la app y al recargar se sigue en Aportes.
const abierta = () => !modal.value!.classList.contains('hidden');
function abrir() {
    iniciarAportes();
    if (!abierta()) cambiarTab('res');
    modal.value!.classList.remove('hidden'); document.body.classList.add('en-aportes');
    if (location.hash !== '#aportes') history.pushState({ aportes: true }, '', '#aportes');
    window.scrollTo(0, 0);
}
function cerrar() {
    modal.value!.classList.add('hidden'); document.body.classList.remove('en-aportes');
    formAbierto.value = false; gasto.abierto = false;
    if (location.hash === '#aportes') history.replaceState(null, '', location.pathname + location.search);
    window.scrollTo(0, 0);
}
// «Volver a la app»: igual que el botón Atrás si se llegó desde la app; si no, simplemente se cierra
function volver() { if (history.state && history.state.aportes) history.back(); else cerrar(); }
window.addEventListener('popstate', () => {
    if (location.hash === '#aportes') { if (!abierta()) window.openAportes(); }
    else if (abierta()) cerrar();
});
// Si se abre la app directamente en …/#aportes (o se recarga estando ahí), se abre Aportes cuando se sabe si hay sesión
onMounted(async () => {
    if (location.hash !== '#aportes') return;
    try { if (auth) await auth.authStateReady(); } catch (e) { /* se pedirá iniciar sesión */ }
    window.openAportes();
});
// Clic afuera de una ventana: se cierra (como las demás ventanas de la app)
const cerrarFuera = (el: HTMLElement | null) => { el!.classList.remove('open'); document.body.classList.remove('overflow-hidden'); };
Object.assign(panelAportes, { abrir, cerrar, detener: detenerAportes });
function cambiarTab(t: string) { tab.value = t; if (t === 'set') cargarAjustes(); }

// ---- Resumen ----
const mesHoy = computed(() => new Date().getMonth());
const balHoy = computed(() => balanceAnio(cur.value, ap.cfg.receptores || []));
const estadosHer = computed(() => lista.value.map(h => ({ h, ...estadoHermano(h, tarifa.value, mesHoy.value) })));
const alDia = computed(() => estadosHer.value.filter(x => x.alDia).length);
const atrasados = computed(() => estadosHer.value.filter(x => !x.alDia).sort((a, b) => b.debe - a.debe || a.h.nombre.localeCompare(b.h.nombre, 'es')));
// Últimos movimientos del año: abonos y gastos, lo más reciente primero
const ultimos = computed(() => {
    if (!cur.value) return [];
    const abonos = (cur.value.abonos || []).filter(a => a.tipo !== 'saldo').map(a => ({ id: a.id, clave: a.fecha, gasto: false, texto: a.nombre,
        detalle: `Abono N° ${String(a.n).padStart(4, '0')} · recibió ${a.recibio}`, fecha: apFechaCorta(a.fecha), monto: a.monto, anulado: a.anulado }));
    const gastos = (cur.value.gastos || []).map(g => ({ id: g.id, clave: g.registrado || g.fecha, gasto: true, texto: g.descripcion,
        detalle: `Gasto ${numGasto(g.n)} · pagó ${g.pagadoPor}`, fecha: fechaCorta(g.fecha), monto: g.monto, anulado: g.anulado }));
    return [...abonos, ...gastos].sort((a, b) => b.clave.localeCompare(a.clave)).slice(0, 8);
});
// Abre a un hermano en Registrar (desde el resumen o el tablero)
function irAHermano(id: string) { sel.value = id; formAbierto.value = false; cambiarTab('reg'); window.scrollTo(0, 0); }

// ---- Tablero de meses (pestaña Hermanos) ----
function estadoMes(h: Hermano, i: number): 'na' | 'ok' | 'parcial' | 'debe' | 'futuro' {
    const e = apMesEstado(h, i, tarifa.value);
    return e === 'pend' ? (i <= mesHoy.value ? 'debe' : 'futuro') : e;
}
const CELDA = {
    na: { c: 'bg-white text-slate-300', s: '–', t: 'no aplica' },
    ok: { c: 'bg-emerald-500 text-white', s: '✓', t: 'pagado' },
    parcial: { c: 'bg-amber-300 text-amber-900', s: '½', t: 'pago parcial' },
    debe: { c: 'bg-red-100 text-red-600 border border-red-200', s: '!', t: 'pendiente' },
    futuro: { c: 'bg-slate-100 text-slate-400', s: '·', t: 'aún no vence' }
};
const celda = (h: Hermano, i: number) => CELDA[estadoMes(h, i)];

// ---- Registrar: hermano seleccionado ----
const sel = ref('');
const lista = computed(() => cur.value ? apSorted(cur.value.hermanos) : []);
watch(lista, (l) => { if (!l.some(h => h.id === sel.value)) sel.value = ''; });
const hermano = computed(() => apGet(sel.value));
function alElegir() { formAbierto.value = false; }
const resumen = computed(() => {
    const h = hermano.value; if (!h) return null;
    const t = tarifa.value;
    return {
        total: fmtMoney(apTotal(h)), ultimo: mesTxt(apUltimo(h, t)), saldo: h.saldo ? fmtMoney(h.saldo) : '', inicio: MESES[h.inicio],
        parcial: h.meses.map((m, i) => apMesEstado(h, i, t) === 'parcial' ? `${MESES[i]} (${fmtMoney(m.p)} de ${fmtMoney(m.t || t)})` : null).filter(Boolean)
    };
});
const historial = computed(() => {
    if (!cur.value || !sel.value) return [];
    return (cur.value.abonos || []).filter(a => a.hid === sel.value).slice().reverse();
});
const ultimoActivo = computed(() => historial.value.find(a => a.tipo !== 'saldo' && !a.anulado));

// ---- Abono ----
const formAbierto = ref(false), monto = ref(''), recibe = ref('');
const formRef = ref<HTMLElement | null>(null);
async function mostrarForm() {
    if (!hermano.value) return;
    monto.value = ''; recibe.value = '';
    formAbierto.value = true;
    await nextTick();
    formRef.value!.scrollIntoView({ behavior: 'smooth', block: 'center' });
}
const rapido = (n: number) => { monto.value = String(tarifa.value * n); };
const previa = computed(() => {
    const h = hermano.value, m = apParseMonto(monto.value);
    if (!h || !m) return null;
    const s = apSimular(h, m, tarifa.value);
    const txt = (i: number) => i < 0 ? 'sin aportes' : `${MESES[i]} ${yn.value}`;
    return { monto: fmtMoney(m), antes: txt(s.antes), despues: txt(s.despues), cubre: s.cubiertos.length ? joinEs(s.cubiertos.map(i => MESES[i])) : 'ningún mes completo', saldo: s.saldo ? fmtMoney(s.saldo) : '' };
});
async function registrar() {
    const h = hermano.value; if (!h) return;
    const m = apParseMonto(monto.value), rec = recibe.value;
    if (!m) { showAlert('Falta el monto', 'Escribe el valor del abono.', true); return; }
    if (!rec) { showAlert('Falta quién recibió', 'Selecciona quién recibió el abono.', true); return; }
    await conBoton('registrar', async () => {
        try {
            const anio = yn.value;
            const ab = await apTx(anio, (yd, cfg) => {
                const hh = yd.hermanos.find(x => x.id === h.id);
                if (!hh) throw apE('No se encontró al hermano en la base de datos.');
                const sim = apSimular(hh, m, cfg.tarifa || 10000);
                hh.meses = sim.meses; hh.saldo = sim.saldo;
                const n = (cfg.consecutivo || 0) + 1; cfg.consecutivo = n;
                const a: Abono = { id: 'a' + Date.now().toString(36), tipo: 'abono', n, hid: hh.id, nombre: hh.nombre, fecha: new Date().toISOString(), monto: m, recibio: rec, antes: sim.antes, despues: sim.despues, cubiertos: sim.cubiertos, aplic: sim.aplic, saldoAntes: sim.saldoAntes, saldoDespues: sim.saldo, totalDespues: apTotal(hh), anulado: false };
                yd.abonos.push(a);
                return a;
            });
            formAbierto.value = false;
            mostrarCert(certDeAbono(ab, anio));
        } catch (e) { apErr(e, 'No se pudo registrar el abono'); }
    });
}
const certDeAbono = (a: Abono, anio: number): DatosCert => ({ tipo: 'abono', anio, n: a.n, nombre: a.nombre, fecha: a.fecha, monto: a.monto, antes: a.antes, despues: a.despues, cubiertos: a.cubiertos || [], saldo: a.saldoDespues || 0, total: a.totalDespues, recibio: a.recibio, anulado: !!a.anulado });
function verCert(id: string) { const a = cur.value && (cur.value.abonos || []).find(x => x.id === id); if (a) mostrarCert(certDeAbono(a, yn.value)); }
function certEstado() {
    const h = hermano.value; if (!h) return;
    mostrarCert({ tipo: 'estado', anio: yn.value, nombre: h.nombre, fecha: new Date().toISOString(), ultimo: apUltimo(h, tarifa.value), saldo: h.saldo || 0, total: apTotal(h) });
}
async function anular(id: string) {
    if (!confirm('¿Anular este abono? Los meses y el saldo del hermano vuelven a como estaban antes. Esta acción queda registrada en el historial.')) return;
    try {
        await apTx(yn.value, (yd) => {
            const a = yd.abonos.find(x => x.id === id);
            if (!a || a.anulado) throw apE('Este abono ya no se puede anular.');
            const ult = yd.abonos.slice().reverse().find(x => x.hid === a.hid && x.tipo !== 'saldo' && !x.anulado);
            if (!ult || ult.id !== a.id) throw apE('Solo se puede anular el último abono de cada hermano.');
            const hh = yd.hermanos.find(x => x.id === a.hid);
            if (!hh) throw apE('No se encontró al hermano.');
            (a.aplic || []).forEach(x => { hh.meses[x.m] = { p: x.pPrev, t: x.tPrev }; });
            hh.saldo = a.saldoAntes || 0;
            a.anulado = true; a.anuladoFecha = new Date().toISOString();
        });
    } catch (e) { apErr(e, 'No se pudo anular'); }
}

// ---- Importar datos iniciales / iniciar año ----
async function importar() {
    if (!confirm('¿Importar los aportes del Excel (año ' + AP_YEAR_INICIAL + ')? Se hace una sola vez.')) return;
    try {
        await apTx(AP_YEAR_INICIAL, (yd) => {
            if (yd.hermanos.length) throw apE('Ya hay datos del año ' + AP_YEAR_INICIAL + '.');
            yd.anio = AP_YEAR_INICIAL; yd.hermanos = JSON.parse(JSON.stringify(AP_INICIALES)); yd.abonos = [];
        });
        showAlert('Datos importados', 'Se cargaron los aportes de ' + AP_INICIALES.length + ' hermanos.');
    } catch (e) { apErr(e, 'No se pudo importar'); }
}
async function iniciarAnio() {
    const anio = yn.value, py = prevYear.value; if (!py) return;
    if (!confirm('¿Iniciar el año ' + anio + '? Los saldos a favor pasan al nuevo año y los meses pendientes de ' + py + ' no se cobran.')) return;
    const prev = JSON.parse(JSON.stringify(ap.years[py]));
    try {
        await apTx(anio, (yd, cfg) => {
            if (yd.hermanos.length) throw apE('Este año ya está iniciado.');
            const t = cfg.tarifa || 10000, ahora = new Date().toISOString();
            yd.anio = anio; yd.abonos = [];
            yd.hermanos = prev.hermanos.map((h: Hermano, i: number) => {
                let saldo = h.saldo || 0, m = 0, aplicado = 0;
                const meses = Array.from({ length: 12 }, () => ({ p: 0, t: 0 }));
                while (saldo >= t && m < 12) { meses[m] = { p: t, t }; saldo -= t; aplicado += t; m++; }
                if (aplicado) yd.abonos.push({ id: 's' + Date.now().toString(36) + i, tipo: 'saldo', hid: h.id, nombre: h.nombre, fecha: ahora, monto: aplicado, meses: m, anulado: false });
                return { id: h.id, nombre: h.nombre, inicio: 0, meses, saldo };
            });
        });
        showAlert('Año ' + anio + ' iniciado', 'Se copiaron los hermanos y se aplicaron los saldos a favor.');
    } catch (e) { apErr(e, 'No se pudo iniciar el año'); }
}

// ---- Hermanos ----
const her = reactive<{ editId: string | null; titulo: string; nombre: string; inicio: string }>({ editId: null, titulo: 'Agregar hermano', nombre: '', inicio: '0' });
const herNombre = ref<HTMLInputElement | null>(null);
function herAbrir(id?: string) {
    if (!cur.value) { showAlert('Falta iniciar el año', 'Primero inicia el año o importa los datos en la pestaña Registrar.', true); return; }
    her.editId = id || null;
    const h = id ? apGet(id) : null;
    her.titulo = h ? 'Editar hermano' : 'Agregar hermano';
    her.nombre = h ? h.nombre : '';
    her.inicio = String(h ? h.inicio : new Date().getMonth());
    herModal.value!.classList.add('open');
    setTimeout(() => herNombre.value!.focus(), 50);
}
const herCerrar = () => herModal.value!.classList.remove('open');
async function herGuardar() {
    const nombre = her.nombre.trim().replace(/\s+/g, ' '), inicio = parseInt(her.inicio, 10), editId = her.editId;
    if (!nombre) { showAlert('Falta el nombre', 'Escribe el nombre del hermano.', true); return; }
    await conBoton('her', async () => {
        try {
            await apTx(yn.value, (yd) => {
                if (yd.hermanos.some(h => h.id !== editId && apNorm(h.nombre) === apNorm(nombre))) throw apE('Ya existe un hermano con ese nombre.');
                if (editId) {
                    const h = yd.hermanos.find(x => x.id === editId);
                    if (!h) throw apE('No se encontró al hermano.');
                    if (h.meses.some((m, i) => i < inicio && m.p > 0)) throw apE('Este hermano ya tiene aportes antes de ese mes. Elige un mes de inicio anterior.');
                    h.nombre = nombre; h.inicio = inicio;
                } else {
                    yd.hermanos.push({ id: 'h' + Date.now().toString(36), nombre, inicio, meses: Array.from({ length: 12 }, () => ({ p: 0, t: 0 })), saldo: 0 });
                }
            });
            herCerrar();
        } catch (e) { apErr(e, 'No se pudo guardar el hermano'); }
    });
}
async function herBorrar(id: string) {
    const h = apGet(id); if (!h) return;
    if (!confirm('¿Eliminar a ' + h.nombre + '?')) return;
    try {
        await apTx(yn.value, (yd) => {
            const x = yd.hermanos.find(v => v.id === id); if (!x) return;
            if (apTotal(x) > 0 || yd.abonos.some(a => a.hid === id)) throw apE('Solo se pueden eliminar hermanos sin aportes ni movimientos registrados.');
            yd.hermanos = yd.hermanos.filter(v => v.id !== id);
        });
    } catch (e) { apErr(e, 'No se pudo eliminar'); }
}

// ---- Gastos y compras del equipo ----
const gasYearSel = ref('');
const gasYear = computed(() => parseInt(gasYearSel.value, 10) || yn.value);
const gasAnioActual = computed(() => gasYear.value === yn.value);
const gasDatos = computed(() => ap.years[String(gasYear.value)] || null);
const bal = computed(() => balanceAnio(gasDatos.value, gasAnioActual.value ? (ap.cfg.receptores || []) : []));
const gastosLista = computed(() => ((gasDatos.value && gasDatos.value.gastos) || []).slice().sort((a, b) => b.fecha.localeCompare(a.fecha) || b.n - a.n));
const tipoTxt = (t: TipoGasto) => t === 'equipo' ? 'Equipo' : 'Servicio';
const gasto = reactive({ abierto: false, tipo: 'equipo' as TipoGasto, descripcion: '', monto: '', fecha: '', pagadoPor: '', proveedor: '', nota: '', alInventario: true, categoria: 'Cámaras', cantidad: '1' });
const gastoForm = ref<HTMLElement | null>(null), gastoDesc = ref<HTMLInputElement | null>(null);
async function nuevoGasto() {
    if (!cur.value) { showAlert('Falta iniciar el año', 'Primero inicia el año o importa los datos en la pestaña Registrar.', true); return; }
    Object.assign(gasto, { abierto: true, tipo: 'equipo', descripcion: '', monto: '', fecha: hoyCO(), pagadoPor: '', proveedor: '', nota: '', alInventario: true, categoria: 'Cámaras', cantidad: '1' });
    await nextTick();
    gastoForm.value!.scrollIntoView({ behavior: 'smooth', block: 'center' });
    gastoDesc.value!.focus();
}
async function guardarGasto() {
    const descripcion = gasto.descripcion.trim().replace(/\s+/g, ' '), monto = apParseMonto(gasto.monto), fecha = gasto.fecha, pagadoPor = gasto.pagadoPor;
    const proveedor = gasto.proveedor.trim(), nota = gasto.nota.trim(), tipo = gasto.tipo;
    const alInventario = tipo === 'equipo' && gasto.alInventario, categoria = gasto.categoria, cantidad = Math.max(1, Math.round(+gasto.cantidad) || 1);
    if (descripcion.length < 2) { showAlert('Falta qué se compró', 'Escribe qué equipo se compró o qué servicio se pagó.', true); return; }
    if (!monto) { showAlert('Falta el valor', 'Escribe cuánto costó.', true); return; }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(fecha)) { showAlert('Falta la fecha', 'Elige la fecha de la compra.', true); return; }
    if (!pagadoPor) { showAlert('Falta quién pagó', 'Selecciona quién pagó (de la lista de quienes reciben los aportes).', true); return; }
    await conBoton('gasto', async () => {
        let g: Gasto;
        try {
            g = await apTx(yn.value, (yd, cfg) => {
                const n = (cfg.consecutivoGasto || 0) + 1; cfg.consecutivoGasto = n;
                const nuevo: Gasto = { id: 'g' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7), n, tipo, descripcion, monto, fecha, pagadoPor, registrado: new Date().toISOString(), anulado: false };
                if (proveedor) nuevo.proveedor = proveedor;
                if (nota) nuevo.nota = nota;
                yd.gastos!.push(nuevo);
                return nuevo;
            });
        } catch (e) { apErr(e, 'No se pudo registrar el gasto'); return; }
        gasto.abierto = false;
        if (!alInventario) { showAlert('Gasto registrado', `Se registró el gasto ${numGasto(g.n)} por ${fmtMoney(monto)}.`); return; }
        // El equipo comprado se agrega al inventario y queda enlazado con el gasto
        try {
            const codigo = siguienteCodigo(estado.inventario.equipos, categoria);
            const r = await apiInventario('guardarEquipo', { equipo: { nombre: descripcion, codigo, categoria, cantidad, fechaIngreso: fecha, estado: 'bueno', enUso: true,
                observaciones: `Compra ${numGasto(g.n)}: ${fmtMoney(monto)}, pagó ${pagadoPor}${proveedor ? ' (' + proveedor + ')' : ''}.` } }, true);
            const eq = r.equipo as EquipoInv;
            await apTx(yn.value, (yd) => { const x = yd.gastos!.find(z => z.id === g.id); if (x) { x.equipoId = eq.id; x.equipoCodigo = eq.codigo || ''; } });
            showAlert('Gasto registrado', `Se registró el gasto ${numGasto(g.n)} por ${fmtMoney(monto)} y el equipo quedó en el inventario con el código ${eq.codigo}.`);
        } catch (e) {
            showAlert('Gasto registrado, falta el inventario', `El gasto ${numGasto(g.n)} quedó registrado, pero no se pudo agregar el equipo al inventario (${(e as Error).message}). Agrégalo desde la pestaña Inventario.`, true);
        }
    });
}
async function anularGasto(id: string) {
    const g = gastosLista.value.find(x => x.id === id); if (!g) return;
    if (!confirm(`¿Anular el gasto ${numGasto(g.n)} (${g.descripcion}, ${fmtMoney(g.monto)})? Queda en el historial marcado como anulado y deja de restar del balance.`)) return;
    try {
        await apTx(yn.value, (yd) => {
            const x = yd.gastos!.find(z => z.id === id);
            if (!x || x.anulado) throw apE('Este gasto ya no se puede anular.');
            x.anulado = true; x.anuladoFecha = new Date().toISOString();
        });
        if (g.equipoCodigo) showAlert('Gasto anulado', `El equipo ${g.equipoCodigo} sigue en el inventario. Si no corresponde, elimínalo desde la pestaña Inventario.`);
    } catch (e) { apErr(e, 'No se pudo anular'); }
}
function datosGastos(): DatosGastos {
    return { anio: gasYear.value, fecha: new Date().toISOString(), aportado: bal.value.aportado, gastado: bal.value.gastado, disponible: bal.value.disponible,
        filas: gastosLista.value.filter(g => !g.anulado).slice().reverse().map(g => ({ fecha: g.fecha, descripcion: g.descripcion, tipo: tipoTxt(g.tipo), pagadoPor: g.pagadoPor, monto: g.monto, num: numGasto(g.n) })) };
}
async function imagenGastos(compartir: boolean) {
    await conBoton(compartir ? 'gasSh' : 'gasDl', async () => {
        const d = datosGastos();
        try {
            const blob = await apBuildBlob(renderGastosImage, d), name = `gastos-aportes-${d.anio}.png`;
            if (compartir) await apShareBlob(blob, name, 'Gastos y balance ' + d.anio); else triggerDownload(blob, name);
        } catch (e) { console.error(e); showAlert('No se pudo generar la imagen', 'Inténtalo de nuevo.', true); }
    });
}

// ---- Reporte ----
const repModo = ref('her');
const repYearSel = ref('');
const repYears = computed(() => { const ys = yearsList.value.slice(); if (!ys.includes(yn.value)) ys.unshift(yn.value); return ys; });
watch(repYears, (ys) => {
    if (!ys.map(String).includes(repYearSel.value)) repYearSel.value = String(yn.value);
    if (!ys.map(String).includes(gasYearSel.value)) gasYearSel.value = String(yn.value);
}, { immediate: true });
const repYear = computed(() => parseInt(repYearSel.value, 10) || yn.value);
function repData(y: number): DatosReporte | null {
    const yd = ap.years[String(y)]; if (!yd) return null;
    const t = tarifa.value;
    const filas = apSorted(yd.hermanos).map(h => ({ nombre: h.nombre, ultimo: mesTxt(apUltimo(h, t)), total: apTotal(h) }));
    return { anio: y, filas, totalGeneral: filas.reduce((s, f) => s + f.total, 0), fecha: new Date().toISOString() };
}
const reporte = computed(() => repData(repYear.value));
function recData(y: number, filtro: string): DatosRecaudo | null {
    const yd = ap.years[String(y)]; if (!yd) return null;
    const mapa: Record<string, Abono[]> = {};
    if (y === yn.value) (ap.cfg.receptores || []).forEach(r => { mapa[r] = []; });
    (yd.abonos || []).filter(a => a.tipo !== 'saldo').forEach(a => { (mapa[a.recibio as string] = mapa[a.recibio as string] || []).push(a); });
    const todos = Object.keys(mapa).sort((a, b) => a.localeCompare(b, 'es'));
    const nombres = (filtro && filtro !== 'all') ? todos.filter(n => n === filtro) : todos;
    const grupos = nombres.map(n => {
        const l = mapa[n].slice().sort((a, b) => a.fecha < b.fecha ? -1 : 1);
        const validos = l.filter(a => !a.anulado);
        return { nombre: n, total: validos.reduce((s, a) => s + a.monto, 0), n: validos.length, items: l.map(a => ({ fecha: a.fecha, hermano: a.nombre, monto: a.monto, anulado: !!a.anulado, num: a.n })) };
    });
    return { anio: y, todos, grupos, totalGeneral: grupos.reduce((s, g) => s + g.total, 0), fecha: new Date().toISOString() };
}
const recFiltro = ref('all');
const recTodos = computed(() => recData(repYear.value, 'all'));
watch(recTodos, (all) => { if (!all || !(recFiltro.value === 'all' || all.todos.includes(recFiltro.value))) recFiltro.value = 'all'; });
const recaudo = computed(() => recTodos.value ? recData(repYear.value, recFiltro.value) : null);
const claseModo = (m: string) => 'flex-1 py-2 rounded-full text-sm font-bold ' + (repModo.value === m ? 'bg-white text-orange-700 shadow' : 'text-orange-600');
const GENERANDO = 'Generando...';
async function imagenReporte(compartir: boolean) {
    await conBoton(compartir ? 'repSh' : 'repDl', async () => {
        const d = repData(repYear.value); if (!d) return;
        try {
            const blob = await apBuildBlob(renderReportImage, d), name = `reporte-aportes-${d.anio}.png`;
            if (compartir) await apShareBlob(blob, name, 'Reporte de aportes ' + d.anio); else triggerDownload(blob, name);
        } catch (e) { console.error(e); showAlert('No se pudo generar la imagen', 'Inténtalo de nuevo.', true); }
    });
}
async function imagenRecaudo(compartir: boolean) {
    await conBoton(compartir ? 'recSh' : 'recDl', async () => {
        const f = recFiltro.value, d = recData(repYear.value, f); if (!d) return;
        try {
            const blob = await apBuildBlob(renderRecaudoImage, d), name = `recaudo-aportes-${d.anio}${f && f !== 'all' ? '-' + apSlug(f) : ''}.png`;
            if (compartir) await apShareBlob(blob, name, 'Recaudo de aportes ' + d.anio); else triggerDownload(blob, name);
        } catch (e) { console.error(e); showAlert('No se pudo generar la imagen', 'Inténtalo de nuevo.', true); }
    });
}

// ---- Ajustes: tarifa y quienes reciben ----
const tarifaTxt = ref('');
const draftRec = ref<string[]>([]);
function cargarAjustes() { tarifaTxt.value = String(tarifa.value); draftRec.value = (ap.cfg.receptores || []).slice(); }
// Igual que antes: si llegan datos nuevos mientras se está en Ajustes, se recargan los valores guardados
watch(() => ap.cambios, () => { if (tab.value === 'set') cargarAjustes(); });
async function recAgregar() {
    draftRec.value.push('');
    await nextTick();
    const ins = modal.value!.querySelectorAll<HTMLInputElement>('.ap-rec-in'); if (ins.length) ins[ins.length - 1].focus();
}
const recQuitar = (i: number) => draftRec.value.splice(i, 1);
async function guardarRec() {
    const l: string[] = []; draftRec.value.forEach(r => { const t = String(r).trim().replace(/\s+/g, ' '); if (t && !l.some(x => apNorm(x) === apNorm(t))) l.push(t); });
    if (!l.length) { showAlert('Falta al menos una persona', 'La lista de quienes reciben abonos no puede quedar vacía.', true); return; }
    await conBoton('rec', async () => {
        try { await apTx(null, (yd, cfg) => { cfg.receptores = l; }); showAlert('Guardado', 'Lista de quienes reciben abonos actualizada.'); }
        catch (e) { apErr(e); }
    });
}
async function guardarTarifa() {
    const t = apParseMonto(tarifaTxt.value);
    if (t < 1000) { showAlert('Tarifa no válida', 'Escribe la tarifa mensual en pesos (por ejemplo 10000).', true); return; }
    await conBoton('tarifa', async () => {
        try { await apTx(null, (yd, cfg) => { cfg.tarifa = t; }); showAlert('Tarifa actualizada', 'La nueva tarifa de ' + fmtMoney(t) + ' aplica a los abonos nuevos. Los meses ya pagados no cambian.'); }
        catch (e) { apErr(e); }
    });
}

// ---- Ventana del certificado ----
const cert = reactive<{ datos: DatosCert | null; url: string; blob: Blob | null; error: boolean; titulo: string }>({ datos: null, url: '', blob: null, error: false, titulo: 'Certificado' });
async function mostrarCert(d: DatosCert) {
    const vieja = cert.url;
    cert.datos = d; cert.blob = null; cert.error = false; cert.url = '';
    cert.titulo = d.tipo === 'abono' ? 'Abono registrado' : 'Certificado de aportes';
    certModal.value!.classList.add('open'); document.body.classList.add('overflow-hidden');
    if (vieja) URL.revokeObjectURL(vieja);
    try {
        const blob = await apBuildBlob(renderCertImage, d);
        cert.blob = blob; cert.url = URL.createObjectURL(blob);
    } catch (e) { console.error(e); cert.error = true; }
}
const certCerrar = () => { certModal.value!.classList.remove('open'); document.body.classList.remove('overflow-hidden'); };
function certNombre() {
    const d = cert.datos as DatosCert, f = new Date(d.fecha), p = (n: number) => String(n).padStart(2, '0');
    return `${d.tipo === 'abono' ? 'abono' : 'certificado'}-${apSlug(d.nombre)}-${f.getFullYear()}${p(f.getMonth() + 1)}${p(f.getDate())}.png`;
}
const certDescargar = () => { if (cert.blob) triggerDownload(cert.blob, certNombre()); };
const certCompartir = () => { if (cert.blob) apShareBlob(cert.blob, certNombre(), 'Aportes · ' + (cert.datos as DatosCert).nombre); };

// El botón "Compartir" (WhatsApp, etc.) solo aparece si el dispositivo lo permite
let puedeCompartir = false;
try { const probe = new File([new Blob(['x'])], 'p.png', { type: 'image/png' }); puedeCompartir = !!(navigator.canShare && navigator.canShare({ files: [probe] })); } catch (e) { /* sin compartir */ }
</script>

<template>
    <!-- Página de aportes (reemplaza el contenido de la app mientras está abierta; ver abrir()) -->
    <section id="aportes-pagina" ref="modal" class="hidden flex-grow w-full max-w-6xl mx-auto px-3 sm:px-4 py-4 md:py-6" aria-label="Aportes mensuales">
        <div class="flex flex-wrap items-center justify-between gap-2 mb-3">
            <button id="ap-volver" type="button" class="inline-flex items-center gap-2 text-sm font-bold text-orange-700 hover:text-orange-900" @click="volver"><i class="fa-solid fa-arrow-left"></i> Volver a la app</button>
            <button class="text-xs sm:text-sm font-bold text-slate-500 hover:text-slate-800 underline" @click="puente.cerrarSesion()"><i class="fa-solid fa-right-from-bracket mr-1"></i>Cerrar sesión</button>
        </div>
        <h2 class="text-2xl md:text-3xl font-extrabold text-orange-800 mb-4 flex items-center gap-3"><i class="fa-solid fa-coins text-orange-500"></i> Aportes mensuales</h2>
        <div class="lg:flex lg:items-start lg:gap-6">
            <nav id="ap-nav" aria-label="Secciones de aportes" class="flex lg:flex-col gap-1 overflow-x-auto hide-scrollbar bg-white border border-orange-100 rounded-2xl shadow-sm p-1.5 mb-4 lg:mb-0 lg:w-56 lg:shrink-0 lg:sticky lg:top-28">
                <button v-for="t in TABS" :id="'ap-tab-' + t.n" :key="t.n" type="button" :class="claseTab(t)" :aria-current="tab === t.n ? 'page' : undefined" @click="cambiarTab(t.n)"><i :class="`fa-solid ${t.i} text-base lg:w-5 lg:text-center`"></i><span>{{ t.t }}</span></button>
            </nav>
            <div class="flex-1 min-w-0 space-y-4">
                <div id="ap-banner">
                    <p v-if="!ap.listo" class="text-sm text-slate-500 text-center py-2"><i class="fa-solid fa-spinner fa-spin mr-1"></i> Cargando aportes...</p>
                    <div v-else-if="!cur && prevYear" class="bg-amber-50 border border-amber-300 rounded-xl p-4"><p class="text-sm text-amber-900 mb-3"><strong>Ya empezó {{ yn }}.</strong> Al iniciar el año se copian los hermanos de {{ prevYear }}, el saldo a favor pasa al nuevo año y los meses pendientes de {{ prevYear }} no se cobran. El reporte de {{ prevYear }} sigue disponible en la sección Reporte.</p><button class="w-full bg-orange-600 hover:bg-orange-700 text-white font-bold py-3 rounded-lg" @click="iniciarAnio">Iniciar año {{ yn }}</button></div>
                    <div v-else-if="!cur" class="bg-amber-50 border border-amber-300 rounded-xl p-4"><p class="text-sm text-amber-900 mb-3"><strong>Aún no hay datos de aportes.</strong> Puedes cargar los aportes del Excel (año {{ AP_YEAR_INICIAL }}, 23 hermanos). Se hace una sola vez.</p><button class="w-full bg-orange-600 hover:bg-orange-700 text-white font-bold py-3 rounded-lg" @click="importar">Importar datos iniciales</button></div>
                </div>

                <!-- Resumen -->
                <div id="ap-pane-res" :class="['space-y-4', { hidden: tab !== 'res' }]">
                    <template v-if="cur">
                        <div class="grid grid-cols-2 lg:grid-cols-4 gap-3">
                            <div class="bg-white rounded-xl border border-orange-200 shadow-sm p-3 sm:p-4"><div class="text-xs font-bold text-slate-500 uppercase">Aportado {{ yn }}</div><div id="ap-res-aportado" class="text-xl sm:text-2xl font-extrabold text-slate-800">{{ fmtMoney(balHoy.aportado) }}</div></div>
                            <div class="bg-white rounded-xl border border-red-200 shadow-sm p-3 sm:p-4"><div class="text-xs font-bold text-slate-500 uppercase">Gastado</div><div id="ap-res-gastado" class="text-xl sm:text-2xl font-extrabold text-red-700">{{ fmtMoney(balHoy.gastado) }}</div></div>
                            <div :class="['bg-white rounded-xl border shadow-sm p-3 sm:p-4', balHoy.disponible < 0 ? 'border-red-300' : 'border-emerald-200']"><div class="text-xs font-bold text-slate-500 uppercase">Disponible</div><div id="ap-res-disponible" :class="['text-xl sm:text-2xl font-extrabold', balHoy.disponible < 0 ? 'text-red-700' : 'text-emerald-700']">{{ fmtMoney(balHoy.disponible) }}</div></div>
                            <div class="bg-white rounded-xl border border-sky-200 shadow-sm p-3 sm:p-4"><div class="text-xs font-bold text-slate-500 uppercase">Al día a {{ MESES[mesHoy].toLowerCase() }}</div><div id="ap-res-aldia" class="text-xl sm:text-2xl font-extrabold text-sky-700">{{ alDia }} de {{ lista.length }}</div></div>
                        </div>
                        <div class="grid grid-cols-1 lg:grid-cols-2 gap-4">
                            <div id="ap-res-atrasados" class="min-w-0 bg-white p-4 rounded-xl border border-slate-200 shadow-sm">
                                <h3 class="font-bold text-slate-700 mb-2"><i class="fa-solid fa-clock text-amber-500 mr-1"></i> Pendientes a {{ MESES[mesHoy].toLowerCase() }}</h3>
                                <p v-if="!atrasados.length" class="text-sm text-emerald-700 font-bold py-2"><i class="fa-solid fa-circle-check mr-1"></i>¡Todos están al día!</p>
                                <ul v-else class="divide-y divide-slate-100">
                                    <li v-for="x in atrasados" :key="x.h.id"><button type="button" class="w-full flex items-center justify-between gap-3 py-2 text-left hover:bg-orange-50 rounded px-1" @click="irAHermano(x.h.id)"><span class="font-semibold text-slate-800 truncate">{{ x.h.nombre }}</span><span :class="['shrink-0 text-xs font-extrabold rounded-full px-2 py-0.5', x.debe >= 3 ? 'bg-red-100 text-red-700' : 'bg-amber-100 text-amber-800']">Debe {{ x.debe }} {{ x.debe === 1 ? 'mes' : 'meses' }}</span></button></li>
                                </ul>
                            </div>
                            <div id="ap-res-movs" class="min-w-0 bg-white p-4 rounded-xl border border-slate-200 shadow-sm">
                                <h3 class="font-bold text-slate-700 mb-2"><i class="fa-solid fa-clock-rotate-left text-orange-500 mr-1"></i> Últimos movimientos</h3>
                                <p v-if="!ultimos.length" class="text-sm text-slate-500 py-2">Aún no hay abonos ni gastos registrados en {{ yn }}.</p>
                                <ul v-else class="divide-y divide-slate-100">
                                    <li v-for="m in ultimos" :key="m.id" :class="['flex items-center gap-3 py-2', { 'opacity-60': m.anulado }]">
                                        <span :class="['shrink-0 w-8 h-8 rounded-full flex items-center justify-center', m.gasto ? 'bg-red-50 text-red-600' : 'bg-emerald-50 text-emerald-600']"><i :class="m.gasto ? 'fa-solid fa-arrow-up' : 'fa-solid fa-arrow-down'"></i></span>
                                        <span class="flex-1 min-w-0"><span :class="['block font-semibold text-slate-800 truncate', { 'line-through': m.anulado }]">{{ m.texto }}</span><span class="block text-xs text-slate-500 truncate">{{ m.detalle }} · {{ m.fecha }}<template v-if="m.anulado"> · <span class="font-bold text-red-600">ANULADO</span></template></span></span>
                                        <span :class="['shrink-0 font-extrabold', m.gasto ? 'text-red-700' : 'text-emerald-700', { 'line-through': m.anulado }]">{{ m.gasto ? '-' : '+' }}{{ fmtMoney(m.monto) }}</span>
                                    </li>
                                </ul>
                            </div>
                        </div>
                    </template>
                    <p v-else-if="ap.listo" class="text-sm text-slate-500 text-center py-6">Cuando haya datos del año {{ yn }}, aquí verás el resumen.</p>
                </div>

                <!-- Registrar -->
                <div id="ap-pane-reg" :class="['space-y-4', { hidden: tab !== 'reg' }]">
                    <div class="bg-white p-4 rounded-xl border border-slate-200 shadow-sm">
                        <label for="ap-sel" class="block text-xs font-bold text-slate-500 uppercase mb-1">Hermano</label>
                        <select id="ap-sel" v-model="sel" :disabled="!cur" class="w-full border-2 border-orange-200 bg-white rounded-xl p-3 text-base font-bold text-slate-800 focus:outline-none focus:ring-2 focus:ring-orange-400" @change="alElegir"><option value="">Selecciona un hermano...</option><option v-for="h in lista" :key="h.id" :value="h.id">{{ h.nombre }}</option></select>
                        <div id="ap-resumen" class="mt-3">
                            <div v-if="resumen" class="rounded-xl bg-orange-50 border border-orange-200 p-3 grid grid-cols-2 gap-3">
                                <div><div class="text-xs font-bold text-slate-500 uppercase">Total aportado {{ yn }}</div><div class="text-lg font-extrabold text-orange-700 leading-tight">{{ resumen.total }}</div></div>
                                <div><div class="text-xs font-bold text-slate-500 uppercase">Último mes pagado</div><div class="text-lg font-extrabold text-slate-800 leading-tight">{{ resumen.ultimo }}</div></div>
                                <div v-if="resumen.saldo"><div class="text-xs font-bold text-slate-500 uppercase">Saldo a favor</div><div class="text-lg font-extrabold text-emerald-700 leading-tight">{{ resumen.saldo }}</div></div>
                                <div><div class="text-xs font-bold text-slate-500 uppercase">Empieza a aportar</div><div class="text-lg font-extrabold text-slate-800 leading-tight">{{ resumen.inicio }}</div></div>
                                <div v-if="resumen.parcial.length" class="col-span-2 text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-lg p-2">Pago parcial pendiente de completar: {{ resumen.parcial.join(', ') }}</div>
                            </div>
                        </div>
                        <div id="ap-acciones" :class="['mt-3', { hidden: !resumen }]">
                            <div class="grid grid-cols-2 gap-2">
                                <button class="bg-orange-600 hover:bg-orange-700 text-white font-bold py-3 rounded-lg text-sm" @click="mostrarForm"><i class="fa-solid fa-plus mr-1"></i> Agregar abono</button>
                                <button class="bg-white border-2 border-orange-300 text-orange-700 hover:bg-orange-50 font-bold py-3 rounded-lg text-sm" @click="certEstado"><i class="fa-solid fa-file-invoice mr-1"></i> Generar certificado</button>
                            </div>
                        </div>
                    </div>

                    <div id="ap-form" ref="formRef" :class="['bg-white p-4 rounded-xl border-2 border-orange-300 shadow-sm space-y-3', { hidden: !formAbierto }]">
                        <h3 class="font-bold text-slate-800"><i class="fa-solid fa-hand-holding-dollar text-orange-500 mr-1"></i> Nuevo abono</h3>
                        <div>
                            <label for="ap-monto" class="block text-xs font-bold text-slate-500 uppercase mb-1">Monto a abonar ($)</label>
                            <input id="ap-monto" v-model="monto" type="text" inputmode="numeric" autocomplete="off" placeholder="Ej. 30000" class="w-full border border-slate-300 bg-white p-3 rounded-lg text-lg font-bold focus:ring-2 focus:ring-orange-500 outline-none">
                            <div id="ap-quick" class="flex gap-2 mt-2"><button v-for="n in [1, 2, 3]" :key="n" type="button" class="flex-1 bg-orange-50 border border-orange-200 text-orange-700 hover:bg-orange-100 font-bold rounded-lg py-2 text-sm" @click="rapido(n)">{{ n }} {{ n === 1 ? 'mes' : 'meses' }}<br><span class="text-xs font-semibold">{{ fmtMoney(tarifa * n) }}</span></button></div>
                        </div>
                        <div>
                            <label for="ap-recibe" class="block text-xs font-bold text-slate-500 uppercase mb-1">Recibió el abono</label>
                            <select id="ap-recibe" v-model="recibe" class="w-full border border-slate-300 bg-white p-3 rounded-lg text-base focus:ring-2 focus:ring-orange-500 outline-none"><option value="">¿Quién recibió el abono?</option><option v-for="r in ap.cfg.receptores || []" :key="r" :value="r">{{ r }}</option></select>
                        </div>
                        <div id="ap-preview" class="bg-orange-50 border border-orange-200 rounded-lg p-3 text-sm text-slate-700 space-y-0.5">
                            <span v-if="!previa" class="text-slate-400">Escribe el monto para ver cómo quedaría.</span>
                            <template v-else>
                                <div class="font-extrabold text-orange-700 text-lg">{{ previa.monto }}</div>
                                <div>Iba hasta: <strong>{{ previa.antes }}</strong></div>
                                <div>Llegaría hasta: <strong>{{ previa.despues }}</strong></div>
                                <div>Cubre: <strong>{{ previa.cubre }}</strong></div>
                                <div v-if="previa.saldo" class="text-emerald-700">Saldo a favor: <strong>{{ previa.saldo }}</strong></div>
                            </template>
                        </div>
                        <div class="flex gap-2">
                            <button class="px-4 py-3 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold rounded-lg" @click="formAbierto = false">Cancelar</button>
                            <button id="ap-reg-btn" :disabled="!!ocupado.registrar" class="flex-1 bg-emerald-600 hover:bg-emerald-700 text-white font-bold py-3 rounded-lg" @click="registrar">
                                <template v-if="ocupado.registrar"><i class="fa-solid fa-spinner fa-spin mr-1"></i> Guardando...</template>
                                <template v-else><i class="fa-solid fa-check mr-1"></i> Registrar y generar certificado</template>
                            </button>
                        </div>
                    </div>

                    <div id="ap-hist-card" :class="['bg-white p-4 rounded-xl border border-slate-200 shadow-sm', { hidden: !historial.length }]">
                        <h3 id="ap-hist-title" class="font-bold text-slate-700 mb-1">{{ historial.length ? 'Movimientos de ' + yn : 'Movimientos' }}</h3>
                        <div id="ap-hist">
                            <template v-for="a in historial" :key="a.id">
                                <div v-if="a.tipo === 'saldo'" class="py-3 border-b border-slate-100 last:border-0 text-sm text-slate-600"><i class="fa-solid fa-rotate mr-1 text-slate-400"></i> Saldo del año anterior aplicado: <strong>{{ fmtMoney(a.monto) }}</strong> ({{ a.meses }} {{ a.meses === 1 ? 'mes' : 'meses' }}) · {{ apFechaCorta(a.fecha) }}</div>
                                <div v-else :class="['py-3 border-b border-slate-100 last:border-0', { 'opacity-60': a.anulado }]">
                                    <div class="flex flex-wrap items-baseline justify-between gap-2">
                                        <span :class="['font-extrabold text-slate-800', { 'line-through': a.anulado }]">{{ fmtMoney(a.monto) }}</span>
                                        <span class="text-xs text-slate-500">N° {{ String(a.n).padStart(4, '0') }} · {{ apFechaCorta(a.fecha) }}</span>
                                    </div>
                                    <div class="text-sm text-slate-600">Llegó hasta <strong>{{ (a.despues as number) >= 0 ? MESES[a.despues as number] : 'sin mes completo' }}</strong> · Recibió {{ a.recibio }} <span v-if="a.anulado" class="ml-1 text-xs font-bold text-red-600">ANULADO</span></div>
                                    <div class="flex gap-2 mt-2">
                                        <button class="text-xs bg-orange-100 text-orange-700 hover:bg-orange-200 font-bold px-3 py-1.5 rounded" @click="verCert(a.id)"><i class="fa-solid fa-file-invoice mr-1"></i> Ver certificado</button>
                                        <button v-if="!a.anulado && ultimoActivo && ultimoActivo.id === a.id" class="text-xs bg-red-50 text-red-600 hover:bg-red-100 font-bold px-3 py-1.5 rounded" @click="anular(a.id)"><i class="fa-solid fa-ban mr-1"></i> Anular</button>
                                    </div>
                                </div>
                            </template>
                        </div>
                    </div>
                </div>

                <!-- Hermanos -->
                <div id="ap-pane-her" :class="{ hidden: tab !== 'her' }">
                    <div class="bg-white p-4 rounded-xl border border-slate-200 shadow-sm">
                        <div class="flex flex-wrap justify-between items-center gap-2 mb-2">
                            <h3 class="font-bold text-slate-700">Hermanos <span id="ap-her-count" class="text-sm font-normal text-slate-500 ml-1">{{ cur ? `${cur.hermanos.length} hermanos` : '' }}</span></h3>
                            <button class="text-xs bg-orange-100 text-orange-700 px-3 py-1.5 rounded hover:bg-orange-200 font-bold" @click="herAbrir()"><i class="fa-solid fa-user-plus mr-1"></i> Agregar hermano</button>
                        </div>
                        <div id="ap-her-list">
                            <p v-if="!cur" class="text-sm text-slate-500 text-center py-4">Primero inicia el año o importa los datos (arriba).</p>
                            <template v-else>
                                <div class="overflow-x-auto -mx-4 px-4">
                                    <table class="tablero-meses w-full text-sm border-separate border-spacing-0">
                                        <thead>
                                            <tr class="text-xs font-bold text-slate-500 uppercase">
                                                <th class="sticky left-0 z-10 bg-white text-left py-2 pr-3 min-w-[8.5rem]">Hermano</th>
                                                <th v-for="(m, i) in MESES" :key="m" :class="['px-0.5 py-2 text-center font-bold text-[11px]', i === mesHoy ? 'text-orange-700' : '']">{{ m.slice(0, 3) }}</th>
                                                <th class="py-2 pl-3 text-right">Total</th>
                                                <th class="py-2"></th>
                                            </tr>
                                        </thead>
                                        <tbody>
                                            <tr v-for="h in lista" :key="h.id" :data-hermano="h.id" class="group">
                                                <td class="sticky left-0 z-10 bg-white group-hover:bg-orange-50 py-2 pr-3 border-t border-slate-100">
                                                    <button type="button" class="font-bold text-slate-800 hover:text-orange-700 text-left leading-tight" title="Ver en Registrar" @click="irAHermano(h.id)">{{ h.nombre }}</button>
                                                    <div class="text-[11px] text-slate-500 leading-tight">Último pagado: {{ mesTxt(apUltimo(h, tarifa)) }}</div>
                                                </td>
                                                <td v-for="(m, i) in MESES" :key="m" class="px-0.5 py-2 text-center border-t border-slate-100 group-hover:bg-orange-50"><span :class="['inline-flex w-6 h-6 rounded-md items-center justify-center text-xs font-extrabold', celda(h, i).c]" :title="`${m}: ${celda(h, i).t}${h.meses[i] && h.meses[i].p ? ' (' + fmtMoney(h.meses[i].p) + ')' : ''}`">{{ celda(h, i).s }}</span></td>
                                                <td class="py-2 pl-3 text-right font-bold text-slate-800 whitespace-nowrap border-t border-slate-100 group-hover:bg-orange-50">{{ fmtMoney(apTotal(h)) }}</td>
                                                <td class="py-2 whitespace-nowrap border-t border-slate-100 group-hover:bg-orange-50">
                                                    <button class="text-slate-500 hover:text-orange-600 p-2" title="Editar" @click="herAbrir(h.id)"><i class="fa-solid fa-pen"></i></button>
                                                    <button class="text-red-400 hover:text-red-600 p-2" title="Eliminar" @click="herBorrar(h.id)"><i class="fa-solid fa-trash"></i></button>
                                                </td>
                                            </tr>
                                        </tbody>
                                    </table>
                                </div>
                                <p class="flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-500 mt-3">
                                    <span v-for="(v, k) in CELDA" :key="k" class="inline-flex items-center gap-1"><span :class="['inline-flex w-5 h-5 rounded items-center justify-center text-[10px] font-extrabold', v.c]">{{ v.s }}</span>{{ v.t.charAt(0).toUpperCase() + v.t.slice(1) }}</span>
                                </p>
                            </template>
                        </div>
                        <button class="sm:hidden w-full mt-3 py-3 border-2 border-dashed border-orange-300 bg-orange-50 text-orange-700 hover:bg-orange-100 font-bold rounded-xl transition-colors" @click="herAbrir()"><i class="fa-solid fa-user-plus mr-2"></i> Agregar hermano</button>
                    </div>
                </div>

                <!-- Gastos -->
                <div id="ap-pane-gas" :class="['space-y-4', { hidden: tab !== 'gas' }]">
                    <div id="ap-balance" class="bg-white p-4 rounded-xl border border-slate-200 shadow-sm">
                        <div class="flex flex-wrap items-end justify-between gap-3 mb-3">
                            <h3 class="font-bold text-slate-700">Balance {{ gasYear }}</h3>
                            <div>
                                <label for="ap-gas-year" class="block text-xs font-bold text-slate-500 uppercase mb-1">Año</label>
                                <select id="ap-gas-year" v-model="gasYearSel" class="border-2 border-orange-200 bg-white rounded-lg p-2 text-base font-bold text-slate-800 focus:outline-none focus:ring-2 focus:ring-orange-400"><option v-for="y in repYears" :key="y" :value="String(y)">{{ y }}</option></select>
                            </div>
                        </div>
                        <div class="grid grid-cols-3 gap-2 text-center">
                            <div class="rounded-xl bg-orange-50 border border-orange-200 p-2 sm:p-3"><div class="text-[11px] font-bold text-slate-500 uppercase">Aportado</div><div id="ap-bal-aportado" class="text-base sm:text-xl font-extrabold text-slate-800">{{ fmtMoney(bal.aportado) }}</div></div>
                            <div class="rounded-xl bg-red-50 border border-red-200 p-2 sm:p-3"><div class="text-[11px] font-bold text-slate-500 uppercase">Gastado</div><div id="ap-bal-gastado" class="text-base sm:text-xl font-extrabold text-red-700">{{ fmtMoney(bal.gastado) }}</div></div>
                            <div :class="['rounded-xl border p-2 sm:p-3', bal.disponible < 0 ? 'bg-red-50 border-red-300' : 'bg-emerald-50 border-emerald-200']"><div class="text-[11px] font-bold text-slate-500 uppercase">Disponible</div><div id="ap-bal-disponible" :class="['text-base sm:text-xl font-extrabold', bal.disponible < 0 ? 'text-red-700' : 'text-emerald-700']">{{ fmtMoney(bal.disponible) }}</div></div>
                        </div>
                        <div v-if="bal.porPersona.length" class="mt-4">
                            <p class="text-xs font-bold text-slate-500 uppercase mb-1">En manos de cada persona</p>
                            <ul id="ap-bal-personas" class="divide-y divide-slate-100 text-sm">
                                <li v-for="p in bal.porPersona" :key="p.nombre" class="flex flex-wrap items-baseline justify-between gap-x-3 py-2">
                                    <span class="font-bold text-slate-800">{{ p.nombre }}</span>
                                    <span class="text-slate-600">Recibió {{ fmtMoney(p.recibido) }} · Gastó {{ fmtMoney(p.gastado) }} · <strong :class="p.enMano < 0 ? 'text-red-700' : 'text-emerald-700'">Tiene {{ fmtMoney(p.enMano) }}</strong></span>
                                </li>
                            </ul>
                            <p class="text-xs text-slate-500 mt-2">Calculado con los abonos y gastos registrados en la app.<template v-if="bal.sinRegistro">{{ ' ' }}Además hay {{ fmtMoney(bal.sinRegistro) }} de aportes sin registro de quién los recibió (cargados del Excel o traídos del año anterior).</template></p>
                        </div>
                    </div>

                    <div class="bg-white p-4 rounded-xl border border-slate-200 shadow-sm">
                        <div class="flex flex-wrap justify-between items-center gap-2 mb-1">
                            <h3 class="font-bold text-slate-700">Gastos y compras {{ gasYear }}</h3>
                            <button v-if="gasAnioActual" id="ap-gas-btn" class="text-xs bg-orange-100 text-orange-700 px-3 py-1.5 rounded hover:bg-orange-200 font-bold" @click="nuevoGasto"><i class="fa-solid fa-plus mr-1"></i> Registrar gasto</button>
                        </div>
                        <p class="text-xs text-slate-500 mb-3">Compras de equipos y pagos de servicios hechos con el dinero de los aportes. Se restan del balance.</p>

                        <div id="ap-gas-form" ref="gastoForm" :class="['border-2 border-orange-300 rounded-xl p-3 sm:p-4 mb-4 space-y-3 bg-orange-50/40', { hidden: !gasto.abierto }]">
                            <h4 class="font-bold text-slate-800"><i class="fa-solid fa-receipt text-orange-500 mr-1"></i> Nuevo gasto</h4>
                            <div>
                                <span class="block text-xs font-bold text-slate-500 uppercase mb-1">¿Qué fue?</span>
                                <div class="grid grid-cols-2 gap-2">
                                    <button id="ap-gas-tipo-equipo" type="button" :class="['rounded-lg py-2.5 font-bold text-sm border-2', gasto.tipo === 'equipo' ? 'bg-orange-600 border-orange-600 text-white' : 'bg-white border-slate-300 text-slate-600 hover:bg-slate-50']" @click="gasto.tipo = 'equipo'"><i class="fa-solid fa-video mr-1"></i> Un equipo</button>
                                    <button id="ap-gas-tipo-servicio" type="button" :class="['rounded-lg py-2.5 font-bold text-sm border-2', gasto.tipo === 'servicio' ? 'bg-orange-600 border-orange-600 text-white' : 'bg-white border-slate-300 text-slate-600 hover:bg-slate-50']" @click="gasto.tipo = 'servicio'"><i class="fa-solid fa-screwdriver-wrench mr-1"></i> Un servicio</button>
                                </div>
                            </div>
                            <div>
                                <label for="ap-gas-desc" class="block text-xs font-bold text-slate-500 uppercase mb-1">{{ gasto.tipo === 'equipo' ? 'Equipo que se compró' : 'Servicio que se pagó' }}</label>
                                <input id="ap-gas-desc" ref="gastoDesc" v-model="gasto.descripcion" type="text" maxlength="80" autocomplete="off" :placeholder="gasto.tipo === 'equipo' ? 'Ej. Micrófono inalámbrico Shure' : 'Ej. Reparación de la cámara 2'" class="w-full border border-slate-300 bg-white p-3 rounded-lg text-base focus:ring-2 focus:ring-orange-500 outline-none">
                            </div>
                            <div class="grid grid-cols-2 gap-2">
                                <div>
                                    <label for="ap-gas-monto" class="block text-xs font-bold text-slate-500 uppercase mb-1">Valor ($)</label>
                                    <input id="ap-gas-monto" v-model="gasto.monto" type="text" inputmode="numeric" autocomplete="off" placeholder="Ej. 85000" class="w-full border border-slate-300 bg-white p-3 rounded-lg text-base font-bold focus:ring-2 focus:ring-orange-500 outline-none">
                                </div>
                                <div>
                                    <label for="ap-gas-fecha" class="block text-xs font-bold text-slate-500 uppercase mb-1">Fecha</label>
                                    <input id="ap-gas-fecha" v-model="gasto.fecha" type="date" class="w-full border border-slate-300 bg-white p-3 rounded-lg text-base focus:ring-2 focus:ring-orange-500 outline-none">
                                </div>
                            </div>
                            <div>
                                <label for="ap-gas-paga" class="block text-xs font-bold text-slate-500 uppercase mb-1">Pagó</label>
                                <select id="ap-gas-paga" v-model="gasto.pagadoPor" class="w-full border border-slate-300 bg-white p-3 rounded-lg text-base focus:ring-2 focus:ring-orange-500 outline-none"><option value="">¿Quién pagó?</option><option v-for="r in ap.cfg.receptores || []" :key="r" :value="r">{{ r }}</option></select>
                            </div>
                            <div class="grid sm:grid-cols-2 gap-2">
                                <div>
                                    <label for="ap-gas-prov" class="block text-xs font-bold text-slate-500 uppercase mb-1">Dónde / a quién (opcional)</label>
                                    <input id="ap-gas-prov" v-model="gasto.proveedor" type="text" maxlength="60" autocomplete="off" placeholder="Ej. Almacén Sonido Pro" class="w-full border border-slate-300 bg-white p-3 rounded-lg text-base focus:ring-2 focus:ring-orange-500 outline-none">
                                </div>
                                <div>
                                    <label for="ap-gas-nota" class="block text-xs font-bold text-slate-500 uppercase mb-1">Nota (opcional)</label>
                                    <input id="ap-gas-nota" v-model="gasto.nota" type="text" maxlength="120" autocomplete="off" placeholder="Ej. Incluye baterías" class="w-full border border-slate-300 bg-white p-3 rounded-lg text-base focus:ring-2 focus:ring-orange-500 outline-none">
                                </div>
                            </div>
                            <div v-if="gasto.tipo === 'equipo'" id="ap-gas-inv" class="bg-sky-50 border border-sky-200 rounded-lg p-3 space-y-2">
                                <p class="text-sm font-bold text-sky-900"><i class="fa-solid fa-boxes-stacked mr-1"></i> ¿Agregar este equipo al inventario?</p>
                                <div class="grid grid-cols-2 gap-2">
                                    <button id="ap-gas-inv-si" type="button" :class="['rounded-lg py-2 font-bold text-sm border-2', gasto.alInventario ? 'bg-sky-600 border-sky-600 text-white' : 'bg-white border-slate-300 text-slate-600']" @click="gasto.alInventario = true">Sí, agregarlo</button>
                                    <button id="ap-gas-inv-no" type="button" :class="['rounded-lg py-2 font-bold text-sm border-2', !gasto.alInventario ? 'bg-sky-600 border-sky-600 text-white' : 'bg-white border-slate-300 text-slate-600']" @click="gasto.alInventario = false">No</button>
                                </div>
                                <div v-if="gasto.alInventario" class="grid grid-cols-3 gap-2">
                                    <div class="col-span-2">
                                        <label for="ap-gas-cat" class="block text-xs font-bold text-slate-500 uppercase mb-1">Categoría</label>
                                        <select id="ap-gas-cat" v-model="gasto.categoria" class="w-full border border-slate-300 bg-white p-2.5 rounded-lg text-base focus:ring-2 focus:ring-sky-500 outline-none"><option v-for="c in INV_CATEGORIAS" :key="c.n" :value="c.n">{{ c.n }}</option></select>
                                    </div>
                                    <div>
                                        <label for="ap-gas-cant" class="block text-xs font-bold text-slate-500 uppercase mb-1">Cantidad</label>
                                        <input id="ap-gas-cant" v-model="gasto.cantidad" type="number" min="1" class="w-full border border-slate-300 bg-white p-2.5 rounded-lg text-base focus:ring-2 focus:ring-sky-500 outline-none">
                                    </div>
                                </div>
                                <p v-if="gasto.alInventario" class="text-xs text-sky-800">Quedará en buen estado y «En uso», con el código {{ siguienteCodigo(estado.inventario.equipos, gasto.categoria) }}. Después puedes completar marca, referencia y ubicación en Inventario.</p>
                            </div>
                            <div class="flex gap-2">
                                <button class="px-4 py-3 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold rounded-lg" @click="gasto.abierto = false">Cancelar</button>
                                <button id="ap-gas-guardar" :disabled="!!ocupado.gasto" class="flex-1 bg-emerald-600 hover:bg-emerald-700 text-white font-bold py-3 rounded-lg" @click="guardarGasto">
                                    <template v-if="ocupado.gasto"><i class="fa-solid fa-spinner fa-spin mr-1"></i> Guardando...</template>
                                    <template v-else><i class="fa-solid fa-check mr-1"></i> Registrar gasto</template>
                                </button>
                            </div>
                        </div>

                        <div id="ap-gas-list">
                            <p v-if="!gastosLista.length" class="text-sm text-slate-500 text-center py-4">{{ gasDatos ? 'No hay gastos registrados en ' + gasYear + '.' : 'No hay datos de este año.' }}</p>
                            <div v-for="g in gastosLista" :key="g.id" :data-gasto="g.id" :class="['py-3 border-b border-slate-100 last:border-0', { 'opacity-60': g.anulado }]">
                                <div class="flex flex-wrap items-baseline justify-between gap-2">
                                    <span :class="['font-extrabold text-slate-800', { 'line-through': g.anulado }]">{{ fmtMoney(g.monto) }}</span>
                                    <span class="text-xs text-slate-500">{{ numGasto(g.n) }} · {{ fechaCorta(g.fecha) }}</span>
                                </div>
                                <div class="text-sm font-semibold text-slate-700"><span :class="['text-[11px] font-extrabold uppercase rounded-full px-2 py-0.5 mr-1 align-middle', g.tipo === 'equipo' ? 'bg-orange-100 text-orange-700' : 'bg-violet-100 text-violet-700']">{{ tipoTxt(g.tipo) }}</span>{{ g.descripcion }}</div>
                                <div class="text-xs text-slate-500 mt-0.5">Pagó {{ g.pagadoPor }}<template v-if="g.proveedor"> · {{ g.proveedor }}</template><template v-if="g.equipoCodigo"> · <span class="font-bold text-sky-700"><i class="fa-solid fa-boxes-stacked mr-1"></i>En inventario: {{ g.equipoCodigo }}</span></template><template v-if="g.anulado"> · <span class="font-bold text-red-600">ANULADO</span></template></div>
                                <p v-if="g.nota" class="text-xs text-slate-500 italic mt-0.5">{{ g.nota }}</p>
                                <button v-if="!g.anulado && gasAnioActual" class="mt-2 text-xs bg-red-50 text-red-600 hover:bg-red-100 font-bold px-3 py-1.5 rounded" @click="anularGasto(g.id)"><i class="fa-solid fa-ban mr-1"></i> Anular</button>
                            </div>
                        </div>
                        <div v-if="gastosLista.length" class="flex flex-wrap items-center justify-between gap-2 mt-3 pt-3 border-t border-slate-200">
                            <span class="font-extrabold text-slate-800">Total gastado: {{ fmtMoney(bal.gastado) }}</span>
                            <div class="flex flex-wrap gap-2">
                                <button id="ap-gas-dl" :disabled="!!ocupado.gasDl" class="bg-white border-2 border-orange-300 text-orange-700 hover:bg-orange-50 font-bold py-2 px-4 rounded-full text-sm" @click="imagenGastos(false)"><template v-if="ocupado.gasDl"><i class="fa-solid fa-spinner fa-spin mr-1"></i> {{ GENERANDO }}</template><template v-else><i class="fa-solid fa-download mr-1"></i> Descargar imagen</template></button>
                                <button id="ap-gas-sh" :disabled="!!ocupado.gasSh" :class="['bg-emerald-600 hover:bg-emerald-700 text-white font-bold py-2 px-4 rounded-full text-sm', { hidden: !puedeCompartir }]" @click="imagenGastos(true)"><template v-if="ocupado.gasSh"><i class="fa-solid fa-spinner fa-spin mr-1"></i> {{ GENERANDO }}</template><template v-else><i class="fa-solid fa-share-nodes mr-1"></i> Compartir</template></button>
                            </div>
                        </div>
                    </div>
                </div>

                <!-- Reporte -->
                <div id="ap-pane-rep" :class="['space-y-3', { hidden: tab !== 'rep' }]">
                    <div class="bg-white p-4 rounded-xl border border-slate-200 shadow-sm">
                        <div class="flex bg-orange-100 rounded-full p-1 mb-4" role="tablist">
                            <button id="ap-mode-her" :class="claseModo('her')" @click="repModo = 'her'">Por hermano</button>
                            <button id="ap-mode-rec" :class="claseModo('rec')" @click="repModo = 'rec'">Por quien recibió</button>
                        </div>
                        <div class="flex flex-wrap items-end justify-between gap-3 mb-3">
                            <div>
                                <label for="ap-rep-year" class="block text-xs font-bold text-slate-500 uppercase mb-1">Año</label>
                                <select id="ap-rep-year" v-model="repYearSel" class="border-2 border-orange-200 bg-white rounded-lg p-2 text-base font-bold text-slate-800 focus:outline-none focus:ring-2 focus:ring-orange-400"><option v-for="y in repYears" :key="y" :value="String(y)">{{ y }}</option></select>
                            </div>
                            <div id="ap-rep-actions" class="flex flex-wrap gap-2" :style="{ display: repModo === 'her' && reporte ? '' : 'none' }">
                                <button id="ap-rep-dl" :disabled="!!ocupado.repDl" class="bg-white border-2 border-orange-300 text-orange-700 hover:bg-orange-50 font-bold py-2 px-4 rounded-full text-sm" @click="imagenReporte(false)"><template v-if="ocupado.repDl"><i class="fa-solid fa-spinner fa-spin mr-1"></i> {{ GENERANDO }}</template><template v-else><i class="fa-solid fa-download mr-1"></i> Descargar imagen</template></button>
                                <button id="ap-rep-sh" :disabled="!!ocupado.repSh" :class="['bg-emerald-600 hover:bg-emerald-700 text-white font-bold py-2 px-4 rounded-full text-sm', { hidden: !puedeCompartir }]" @click="imagenReporte(true)"><template v-if="ocupado.repSh"><i class="fa-solid fa-spinner fa-spin mr-1"></i> {{ GENERANDO }}</template><template v-else><i class="fa-solid fa-share-nodes mr-1"></i> Compartir</template></button>
                            </div>
                        </div>
                        <div id="ap-rec-actions" class="flex flex-wrap gap-2" :style="{ display: repModo === 'rec' && recTodos ? '' : 'none' }">
                            <button id="ap-rec-dl" :disabled="!!ocupado.recDl" class="bg-white border-2 border-orange-300 text-orange-700 hover:bg-orange-50 font-bold py-2 px-4 rounded-full text-sm" @click="imagenRecaudo(false)"><template v-if="ocupado.recDl"><i class="fa-solid fa-spinner fa-spin mr-1"></i> {{ GENERANDO }}</template><template v-else><i class="fa-solid fa-download mr-1"></i> Descargar imagen</template></button>
                            <button id="ap-rec-sh" :disabled="!!ocupado.recSh" :class="['bg-emerald-600 hover:bg-emerald-700 text-white font-bold py-2 px-4 rounded-full text-sm', { hidden: !puedeCompartir }]" @click="imagenRecaudo(true)"><template v-if="ocupado.recSh"><i class="fa-solid fa-spinner fa-spin mr-1"></i> {{ GENERANDO }}</template><template v-else><i class="fa-solid fa-share-nodes mr-1"></i> Compartir</template></button>
                        </div>
                        <div id="ap-rep-table" class="rounded-lg border border-orange-100 overflow-hidden" :style="{ display: repModo === 'her' ? '' : 'none' }">
                            <p v-if="!reporte" class="text-sm text-slate-500 text-center py-6">No hay datos de este año.</p>
                            <table v-else class="w-full text-sm"><thead><tr class="bg-orange-100 text-orange-800 text-left"><th class="p-2 sm:p-3">Hermano</th><th class="p-2 sm:p-3">Último mes</th><th class="p-2 sm:p-3 text-right">Total {{ reporte.anio }}</th></tr></thead><tbody>
                                <tr v-for="(f, i) in reporte.filas" :key="i" :class="i % 2 ? 'bg-orange-50/50' : ''"><td class="p-2 sm:p-3 font-semibold text-slate-800">{{ f.nombre }}</td><td class="p-2 sm:p-3 text-slate-600">{{ f.ultimo }}</td><td class="p-2 sm:p-3 text-right font-bold text-slate-800">{{ fmtMoney(f.total) }}</td></tr>
                                <tr class="bg-orange-100 font-extrabold text-orange-800"><td class="p-2 sm:p-3" colspan="2">Total general</td><td class="p-2 sm:p-3 text-right">{{ fmtMoney(reporte.totalGeneral) }}</td></tr></tbody></table>
                        </div>
                        <div id="ap-rec-view" :style="{ display: repModo === 'rec' ? '' : 'none' }">
                            <label for="ap-rec-filter" class="block text-xs font-bold text-slate-500 uppercase mb-1">Quién recibió</label>
                            <select id="ap-rec-filter" v-model="recFiltro" class="w-full border-2 border-orange-200 bg-white rounded-lg p-2 text-base font-bold text-slate-800 focus:outline-none focus:ring-2 focus:ring-orange-400 mb-3"><template v-if="recTodos"><option value="all">Todos</option><option v-for="n in recTodos.todos" :key="n" :value="n">{{ n }}</option></template></select>
                            <div id="ap-rec-body" class="space-y-3">
                                <p v-if="!recaudo" class="text-sm text-slate-500 text-center py-6">No hay datos de este año.</p>
                                <template v-else>
                                    <div v-for="g in recaudo.grupos" :key="g.nombre" class="rounded-xl border border-orange-100 overflow-hidden bg-white">
                                        <div class="flex items-center justify-between gap-2 bg-orange-100 px-3 py-3">
                                            <div class="min-w-0"><div class="font-extrabold text-orange-800 truncate">{{ g.nombre }}</div><div class="text-xs text-orange-700">{{ g.n }} {{ g.n === 1 ? 'abono' : 'abonos' }}</div></div>
                                            <div class="text-xl font-extrabold text-orange-700 shrink-0">{{ fmtMoney(g.total) }}</div>
                                        </div>
                                        <div v-for="(i, k) in g.items" :key="k" :class="`flex items-center justify-between gap-3 px-3 py-2.5 ${k % 2 ? 'bg-orange-50/50' : ''} ${i.anulado ? 'opacity-60' : ''}`">
                                            <div class="min-w-0"><div :class="`font-semibold text-slate-800 truncate ${i.anulado ? 'line-through' : ''}`">{{ i.hermano }}</div><div class="text-xs text-slate-500">{{ apFechaImg(i.fecha) }}<template v-if="i.anulado"> · <span class="font-bold text-red-600">ANULADO</span></template></div></div>
                                            <div :class="`font-extrabold text-slate-800 shrink-0 ${i.anulado ? 'line-through' : ''}`">{{ fmtMoney(i.monto) }}</div></div>
                                        <p v-if="!g.items.length" class="text-sm text-slate-500 px-3 py-3">Sin abonos registrados este año.</p>
                                    </div>
                                    <div class="flex items-center justify-between rounded-xl bg-orange-200 text-orange-900 font-extrabold px-4 py-3"><span>Total {{ recaudo.grupos.length > 1 ? 'general' : 'recibido' }}</span><span>{{ fmtMoney(recaudo.totalGeneral) }}</span></div>
                                    <p class="text-xs text-slate-500">Incluye solo los abonos registrados en esta aplicación (los anulados no se suman). Los aportes anteriores, cargados desde el Excel, no tienen registro de quién los recibió.</p>
                                </template>
                            </div>
                        </div>
                    </div>
                </div>

                <!-- Ajustes -->
                <div id="ap-pane-set" :class="['space-y-4', { hidden: tab !== 'set' }]">
                    <div class="bg-white p-4 rounded-xl border border-slate-200 shadow-sm">
                        <h3 class="font-bold text-slate-700 mb-1">Tarifa mensual</h3>
                        <p class="text-xs text-slate-500 mb-3">Aplica solo a los abonos nuevos. Los meses ya pagados conservan su valor.</p>
                        <div class="flex gap-2">
                            <input id="ap-tarifa" v-model="tarifaTxt" type="text" inputmode="numeric" class="flex-1 min-w-0 border border-slate-300 bg-white p-3 rounded-lg text-base font-bold focus:ring-2 focus:ring-orange-500 outline-none">
                            <button id="ap-tarifa-btn" :disabled="!!ocupado.tarifa" class="bg-orange-600 hover:bg-orange-700 text-white font-bold px-5 rounded-lg" @click="guardarTarifa"><template v-if="ocupado.tarifa"><i class="fa-solid fa-spinner fa-spin mr-1"></i> Guardando...</template><template v-else>Guardar</template></button>
                        </div>
                    </div>
                    <div class="bg-white p-4 rounded-xl border border-slate-200 shadow-sm">
                        <div class="flex flex-wrap justify-between items-center gap-2 mb-1">
                            <h3 class="font-bold text-slate-700">Quiénes reciben abonos</h3>
                            <button class="text-xs bg-orange-100 text-orange-700 px-3 py-1.5 rounded hover:bg-orange-200 font-bold" @click="recAgregar"><i class="fa-solid fa-plus mr-1"></i> Agregar</button>
                        </div>
                        <p class="text-xs text-slate-500 mb-3">Esta lista aparece al registrar un abono.</p>
                        <div id="ap-rec-list" class="space-y-2">
                            <div v-for="(_r, i) in draftRec" :key="i" class="flex items-center gap-2"><input v-model="draftRec[i]" type="text" :data-i="i" class="ap-rec-in flex-1 min-w-0 border border-slate-300 bg-white p-3 rounded-lg text-base focus:ring-2 focus:ring-orange-500 outline-none"><button class="text-red-400 hover:text-red-600 p-2" @click="recQuitar(i)"><i class="fa-solid fa-trash"></i></button></div>
                        </div>
                        <button id="ap-rec-btn" :disabled="!!ocupado.rec" class="w-full mt-3 bg-orange-600 hover:bg-orange-700 text-white font-bold py-3 rounded-lg" @click="guardarRec"><template v-if="ocupado.rec"><i class="fa-solid fa-spinner fa-spin mr-1"></i> Guardando...</template><template v-else>Guardar lista</template></button>
                    </div>
                </div>
            </div>
        </div>
    </section>

    <!-- Ventana: agregar / editar hermano -->
    <div id="ap-her-modal" ref="herModal" class="modal-overlay fixed inset-0 z-[125] items-center justify-center p-4 bg-slate-900/60" role="dialog" @click.self="cerrarFuera(herModal)">
        <div class="modal-card bg-white p-5 rounded-2xl shadow-xl w-full max-w-sm">
            <h3 id="ap-her-title" class="font-bold text-lg text-slate-800 mb-3">{{ her.titulo }}</h3>
            <label for="ap-her-nombre" class="block text-xs font-bold text-slate-500 uppercase mb-1">Nombre</label>
            <input id="ap-her-nombre" ref="herNombre" v-model="her.nombre" type="text" autocomplete="off" class="w-full border border-slate-300 bg-white p-3 rounded-lg text-base mb-3 focus:ring-2 focus:ring-orange-500 outline-none">
            <label for="ap-her-inicio" class="block text-xs font-bold text-slate-500 uppercase mb-1">Empieza a aportar desde</label>
            <select id="ap-her-inicio" v-model="her.inicio" class="w-full border border-slate-300 bg-white p-3 rounded-lg text-base focus:ring-2 focus:ring-orange-500 outline-none"><option v-for="(m, i) in MESES" :key="i" :value="String(i)">{{ m }}</option></select>
            <p class="text-xs text-slate-500 mt-1">Los meses anteriores no se le cobran.</p>
            <div class="flex justify-end gap-2 mt-4">
                <button class="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold rounded-lg" @click="herCerrar">Cancelar</button>
                <button id="ap-her-save" :disabled="!!ocupado.her" class="px-4 py-2 bg-orange-600 hover:bg-orange-700 text-white font-bold rounded-lg" @click="herGuardar"><template v-if="ocupado.her"><i class="fa-solid fa-spinner fa-spin mr-1"></i> Guardando...</template><template v-else>Guardar</template></button>
            </div>
        </div>
    </div>

    <!-- Ventana: certificado (descargar / compartir) -->
    <div id="ap-cert-modal" ref="certModal" class="modal-overlay fixed inset-0 z-[125] items-center justify-center p-3 bg-slate-900/80" role="dialog" @click.self="cerrarFuera(certModal)">
        <div class="modal-card bg-white rounded-2xl shadow-2xl w-full max-w-lg max-h-[96vh] flex flex-col">
            <div class="px-4 py-3 border-b border-slate-200 flex justify-between items-center">
                <h3 id="ap-cert-title" class="font-bold text-slate-800">{{ cert.titulo }}</h3>
                <button class="text-slate-400 hover:text-slate-700 text-xl" @click="certCerrar"><i class="fa-solid fa-xmark"></i></button>
            </div>
            <div class="p-3 overflow-y-auto flex-1 bg-orange-50">
                <p id="ap-cert-loading" :class="['text-center text-slate-500 py-10', { hidden: !!cert.url }]"><template v-if="cert.error">No se pudo generar el certificado. Cierra e inténtalo de nuevo.</template><template v-else><i class="fa-solid fa-spinner fa-spin mr-1"></i> Generando certificado...</template></p>
                <img id="ap-cert-img" :src="cert.url || undefined" :class="['w-full rounded-lg shadow', { hidden: !cert.url }]" alt="Certificado de aportes">
            </div>
            <div class="p-3 border-t border-slate-200 flex flex-wrap gap-2 justify-end">
                <button class="bg-white border-2 border-orange-300 text-orange-700 hover:bg-orange-50 font-bold py-2 px-4 rounded-full text-sm" @click="certDescargar"><i class="fa-solid fa-download mr-1"></i> Descargar</button>
                <button id="ap-cert-share" :class="['bg-emerald-600 hover:bg-emerald-700 text-white font-bold py-2 px-4 rounded-full text-sm', { hidden: !puedeCompartir }]" @click="certCompartir"><i class="fa-solid fa-share-nodes mr-1"></i> Compartir</button>
                <button class="bg-orange-500 hover:bg-orange-600 text-white font-bold py-2 px-6 rounded-full text-sm" @click="certCerrar">Cerrar</button>
            </div>
        </div>
    </div>
</template>
