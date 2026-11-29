// Lógica principal de la app (antes estaba dentro de index.html).
// Firebase se sigue cargando desde su sitio oficial (gstatic), en una versión fija.
import './styles/main.css';
import { MIS_CREDENCIALES_FIREBASE, appId } from './config.js';
import { DEFAULT_PROBLEMAS } from './datos/problemas.js';
import { EQUIPO_INICIAL, SEMANA_INICIAL } from './datos/iniciales.js';
import { CHECK_DATA, COLS } from './datos/checklist.js';
import { quizData } from './datos/evaluacion.js';
import { initializeApp } from "https://www.gstatic.com/firebasejs/11.6.1/firebase-app.js";
import { getAuth, signInWithEmailAndPassword, signOut, onAuthStateChanged } from "https://www.gstatic.com/firebasejs/11.6.1/firebase-auth.js";
import { getFirestore, doc, collection, onSnapshot, writeBatch, runTransaction, setDoc, deleteDoc } from "https://www.gstatic.com/firebasejs/11.6.1/firebase-firestore.js";

// ================= FIREBASE =================

let app, db, auth, currentUser;

// ================= PROTECCIÓN DE LA BASE DE DATOS =================
// Los valores que trae este archivo (programación, equipo, problemas, aportes iniciales) son solo de respaldo para mostrar algo
// mientras carga. NUNCA se escriben en la base de datos por sí solos: solo se guarda lo que el administrador edita
// después de que los datos reales llegaron desde el servidor, y solo si nadie más los cambió mientras tanto.
const dbRaw = { semana: undefined, equipo: undefined };   // undefined = aún no llega del servidor · null = no existe · objeto = datos reales
let adminBaseline = null;
const dbListo = () => dbRaw.semana !== undefined && dbRaw.equipo !== undefined;
let dbErrorCode = null, dbSlow = false;
function dbDiagnostico(code) {
    if (location.protocol === 'file:') return 'Estás abriendo el archivo directamente desde el dispositivo. Para conectarse a Firebase, la página debe abrirse desde su dirección web (https), por ejemplo desde tu hosting.';
    if (code === 'permission-denied') return 'Firebase rechazó la lectura. En Firestore → Reglas, la ruta config debe tener «allow read: if true» y las reglas deben estar publicadas.';
    return 'No hay conexión con Firebase. Revisa tu internet, desactiva bloqueadores de anuncios para este sitio y confirma que abres la página desde su dirección https (no desde una vista previa ni un archivo local).';
}
function dbMostrarEstado(msg) {
    const b = document.getElementById('db-status'); if (!b) return;
    if (!msg) { b.style.display = 'none'; return; }
    document.getElementById('db-status-text').textContent = msg; b.style.display = 'block';
}
const stable = (v) => JSON.stringify(v, (k, val) => (val && typeof val === 'object' && !Array.isArray(val)) ? Object.keys(val).sort().reduce((o, key) => (o[key] = val[key], o), {}) : val);
const normProblemas = (arr) => (arr || []).map(p => ({ id: p.id, problema: String(p.problema || '').trim(), causas: String(p.causas || '').trim(), revisar: String(p.revisar || '').trim() })).filter(p => p.problema || p.causas || p.revisar);

if (Object.keys(MIS_CREDENCIALES_FIREBASE).length > 0) {
    try {
        app = initializeApp(MIS_CREDENCIALES_FIREBASE);
        db = getFirestore(app);
        auth = getAuth(app);
    } catch (e) { console.warn("Error Firebase", e); }
}

// ================= CONFIGURACIÓN SEMANAL =================
// El acceso de administrador ahora se valida con Firebase Authentication (correo y contraseña)
// y las reglas de Firestore. Ya no hay ninguna clave escrita en este archivo.
const STORAGE_KEY_SEMANA = 'comunicaciones-semana-config';
const STORAGE_KEY_EQUIPO = 'comunicaciones-equipo-config';
const STORAGE_KEY_PROBLEMAS = 'comunicaciones-problemas-config';

// Lista de problemas (editable desde Configuración > Problemas). Estos son los valores iniciales.
let problemasInfo = JSON.parse(JSON.stringify(DEFAULT_PROBLEMAS));

let equipoInfo = JSON.parse(JSON.stringify(EQUIPO_INICIAL));

let semanaInfo = JSON.parse(JSON.stringify(SEMANA_INICIAL));

function aperturaInicial() {
    if (new URLSearchParams(location.search).has('inventario')) window.openTab('inventario'); else openWeekly();
}
async function initApp() {
    let initialRenderDone = false;
    if (!auth || !db) {
        loadLocalData();
        renderWeekly();
        openWeekly();
        return;
    }
    try {
        // La lectura es pública (según las reglas); solo se inicia sesión para administrar.
        onAuthStateChanged(auth, (user) => { currentUser = user; updateLogoutBtn(); renderInventario(); refrescarAvisosInv(); });
        setTimeout(() => { if (!dbListo()) { dbSlow = true; dbMostrarEstado('Los datos guardados están tardando en cargar. ' + dbDiagnostico(dbErrorCode)); } }, 8000);

        const docRef = doc(db, 'artifacts', appId, 'public', 'data', 'config', 'semana');
        onSnapshot(docRef, { includeMetadataChanges: true }, (docSnap) => {
            if (!docSnap.metadata.fromCache) dbRaw.semana = docSnap.exists() ? docSnap.data() : null;
            if (dbListo()) dbMostrarEstado('');
            if (docSnap.exists()) { semanaInfo = docSnap.data(); }
            renderWeekly();
            if (!initialRenderDone) { aperturaInicial(); initialRenderDone = true; }
        }, (error) => {
            console.error("Error escuchando datos:", error);
            dbErrorCode = error && error.code; dbMostrarEstado('No se pudieron cargar los datos guardados. ' + dbDiagnostico(dbErrorCode));
            loadLocalData();
            renderWeekly();
            if (!initialRenderDone) { aperturaInicial(); initialRenderDone = true; }
        });

        const equipoRef = doc(db, 'artifacts', appId, 'public', 'data', 'config', 'equipo');
        onSnapshot(equipoRef, { includeMetadataChanges: true }, (snap) => {
            if (!snap.metadata.fromCache) dbRaw.equipo = snap.exists() ? snap.data() : null;
            if (dbListo()) dbMostrarEstado('');
            if (snap.exists()) {
                const d = snap.data();
                if (Array.isArray(d.miembros)) { equipoInfo = { miembros: d.miembros }; renderWeekly(); }
                if (Array.isArray(d.problemas)) { problemasInfo = d.problemas; renderProblemas(); }
            }
        }, (error) => { console.error("Error escuchando equipo:", error); dbErrorCode = error && error.code; dbMostrarEstado('No se pudieron cargar los datos guardados. ' + dbDiagnostico(dbErrorCode)); loadLocalData(); renderProblemas(); });
        // Inventario: lectura en vivo (todos pueden verlo)
        onSnapshot(doc(db, 'artifacts', appId, 'public', 'data', 'config', 'inventario'), (snap) => {
            inventario = normalizarInventario(snap.exists() ? snap.data() : null); invEstadoCarga = 'ok'; renderInventario();
        }, (error) => { console.error('Error escuchando inventario:', error); invEstadoCarga = 'error'; renderInventario(); });
    } catch (e) {
        console.error("Error Firebase:", e);
        loadLocalData();
        renderWeekly();
        openWeekly();
    }
}

function loadLocalData() {
    try {
        const saved = localStorage.getItem(STORAGE_KEY_SEMANA);
        if (saved) semanaInfo = JSON.parse(saved);
        const eq = localStorage.getItem(STORAGE_KEY_EQUIPO);
        if (eq) equipoInfo = JSON.parse(eq);
        const pr = localStorage.getItem(STORAGE_KEY_PROBLEMAS);
        if (pr) { const arr = JSON.parse(pr); if (Array.isArray(arr)) problemasInfo = arr; }
    } catch (e) {}
    renderProblemas();
}

function updateLogoutBtn() {
    const b = document.getElementById('admin-logout-btn');
    if (b) b.classList.toggle('hidden', !currentUser);
}

// ================= EXPORTAR FUNCIONES AL SCOPE GLOBAL =================
window.openWeekly = () => {
    if (auth && db && dbRaw.semana === undefined) {
        const msg = `<p class="p-5 text-center text-slate-500">Cargando la programación desde la base de datos…${(dbSlow || dbErrorCode) ? '<br><span class="text-sm text-amber-700 font-semibold">' + dbDiagnostico(dbErrorCode) + '</span>' : ''}</p>`;
        document.getElementById('weekly-table').innerHTML = msg; document.getElementById('weekly-cards').innerHTML = msg;
    } else renderWeekly();
    document.getElementById('weekly-modal').classList.add('open'); document.body.classList.add('overflow-hidden');
};
window.closeWeekly = () => { document.getElementById('weekly-modal').classList.remove('open'); document.body.classList.remove('overflow-hidden'); };
window.openPasswordPrompt = () => {
    pendingAfterLogin = 'admin';
    // Si ya hay sesión iniciada (o no hay Firebase y se trabaja en local), entra directo
    if (currentUser || !auth || !db) { window.openAdminModal(); return; }
    document.getElementById('admin-pass-input').value = '';
    document.getElementById('admin-pass-error').classList.add('hidden');
    document.getElementById('password-modal').classList.add('open');
    document.getElementById('admin-email-input').focus();
};
window.closePasswordPrompt = () => document.getElementById('password-modal').classList.remove('open');
window.verifyPassword = async () => {
    const email = document.getElementById('admin-email-input').value.trim();
    const pass = document.getElementById('admin-pass-input').value;
    const errBox = document.getElementById('admin-pass-error'), errTxt = document.getElementById('admin-pass-error-text'), btn = document.getElementById('admin-login-btn');
    if (!email || !pass) { errTxt.innerText = 'Escribe el correo y la contraseña.'; errBox.classList.remove('hidden'); return; }
    btn.disabled = true; btn.innerText = 'Ingresando...';
    try {
        await Promise.race([signInWithEmailAndPassword(auth, email, pass), new Promise((_, rej) => setTimeout(() => rej({ code: 'timeout' }), 20000))]);
        errBox.classList.add('hidden');
        document.getElementById('admin-pass-input').value = '';
        window.closePasswordPrompt();
        if (pendingAfterLogin === 'aportes') window.openAportes(); else if (pendingAfterLogin === 'inventario') { renderInventario(); refrescarAvisosInv(); } else window.openAdminModal();
    } catch (e) {
        const msgs = {
            'auth/invalid-credential': 'Correo o contraseña incorrectos.',
            'auth/wrong-password': 'Correo o contraseña incorrectos.',
            'auth/user-not-found': 'Correo o contraseña incorrectos.',
            'auth/invalid-email': 'El correo no tiene un formato válido.',
            'auth/too-many-requests': 'Demasiados intentos. Espera unos minutos e inténtalo de nuevo.',
            'auth/network-request-failed': 'Sin conexión. Revisa tu internet.',
            'auth/operation-not-allowed': 'El acceso por correo y contraseña no está habilitado en Firebase.',
            'auth/unauthorized-domain': 'Este sitio no está autorizado en Firebase. Agrégalo en Authentication → Configuración → Dominios autorizados.',
            'auth/operation-not-supported-in-this-environment': 'Abre la página desde su dirección https (no desde un archivo local ni una vista previa).',
            'timeout': 'Firebase no responde. ' + (location.protocol === 'file:' ? 'Abre la página desde su dirección https, no desde un archivo local.' : 'Revisa tu internet, desactiva bloqueadores de anuncios o abre la página desde su dirección https.')
        };
        errTxt.innerText = msgs[e.code] || 'No se pudo iniciar sesión (' + (e.code || 'error') + ').';
        errBox.classList.remove('hidden');
    } finally { btn.disabled = false; btn.innerText = 'Ingresar'; }
};
window.logoutAdmin = async () => { try { await signOut(auth); } catch (e) {} window.closeAdminModal(); window.closeAportes(); apStop(); };
window.openAdminModal = () => {
    if (auth && db && !dbListo()) { showAlert('Aún no llegan los datos guardados', 'Configurar no se abre hasta que lleguen los datos reales de la base de datos; así se evita sobrescribir lo que ya tienes guardado. ' + dbDiagnostico(dbErrorCode), true); return; }
    populateAdminForm();
    adminBaseline = { semana: stable(dbRaw.semana), equipo: stable(dbRaw.equipo), problemas: stable(normProblemas(problemasInfo)) }; window.adminTab('prog'); updateLogoutBtn(); document.getElementById('admin-modal').classList.add('open'); document.body.classList.add('overflow-hidden'); };
window.closeAdminModal = () => { document.getElementById('admin-modal').classList.remove('open'); document.body.classList.remove('overflow-hidden'); };
window.adminTab = (t) => {
    const on = ['border-orange-500', 'text-orange-600'], off = ['border-transparent', 'text-slate-500'];
    ['prog', 'equipo', 'problemas', 'eventos'].forEach(n => {
        document.getElementById('admin-pane-' + n).classList.toggle('hidden', n !== t);
        const b = document.getElementById('admin-tab-' + n);
        b.classList.remove(...on, ...off);
        b.classList.add(...(n === t ? on : off));
    });
};
window.addProblema = () => {
    draftProblemas.push({ id: 'p' + Date.now().toString(36) + Math.floor(Math.random() * 1000), problema: '', causas: '', revisar: '' });
    renderProblemasUI();
    const inputs = document.querySelectorAll('#cfg-problemas-container .p-titulo');
    if (inputs.length) {
        const last = inputs[inputs.length - 1];
        last.focus();
        last.scrollIntoView({ block: 'center', behavior: 'smooth' });
    }
};
window.addMember = () => {
    draftEquipo.push({ id: 'm' + Date.now().toString(36) + Math.floor(Math.random() * 1000), nombre: '', activo: true, skills: [], dias: DIAS_SERVICIO.map(d => d.k) });
    renderEquipoUI(); renderScheduleGrid();
    const inputs = document.querySelectorAll('#cfg-equipo-container input[type=text]');
    if (inputs.length) {
        const last = inputs[inputs.length - 1];
        last.focus();
        last.scrollIntoView({ block: 'center', behavior: 'smooth' });
    }
};
window.closeAlert = () => document.getElementById('alert-modal').classList.remove('open');
window.addCfgNote = () => appendCfgNoteUI('', true, document.querySelectorAll('.cfg-note-row').length);
window.saveAdminConfig = async () => await saveConfig();
window.openTab = (t) => handleOpenTab(t);
window.resetChecklist = () => handleResetChecklist();
window.startQuiz = () => handleStartQuiz();
window.resetQuiz = () => handleResetQuiz();
window.nextQuestion = () => handleNextQuestion();
window.selectOption = (i, btn) => handleSelectOption(i, btn);

// 'Enter' en el formulario de acceso envía el login a través del botón "Ingresar"

// Cerrar modales clicando afuera
document.querySelectorAll('.modal-overlay').forEach(m => m.addEventListener('click', e => { if(e.target === m) { m.classList.remove('open'); document.body.classList.remove('overflow-hidden'); } }));

// ================= EVENTOS (fecha y hora de Colombia) =================
const EVENTOS_ZONA_OFFSET = '-05:00', EVENTOS_ZONA = 'America/Bogota';
const EVENTO_VISIBLE_MS = 3 * 3600 * 1000;   // un evento se sigue mostrando hasta 3 horas después de empezar
function inicioEvento(e) {
    if (!e || !/^\d{4}-\d{2}-\d{2}$/.test(e.fecha || '') || !/^\d{2}:\d{2}$/.test(e.hora || '')) return NaN;
    return Date.parse(`${e.fecha}T${e.hora}:00${EVENTOS_ZONA_OFFSET}`);
}
const fmtEvento = (ms, op) => new Intl.DateTimeFormat('es-CO', { timeZone: EVENTOS_ZONA, ...op }).format(new Date(ms));
const eventoDia = (ms) => { const t = fmtEvento(ms, { weekday: 'long', day: 'numeric', month: 'long' }); return t.charAt(0).toUpperCase() + t.slice(1); };
const eventoHora = (ms) => fmtEvento(ms, { hour: 'numeric', minute: '2-digit', hour12: true }).replace(/\s+/g, ' ');
function eventosProximos() {
    const ahora = Date.now();
    return (semanaInfo.eventos || [])
        .map(e => ({ ...e, t: inicioEvento(e) }))
        .filter(e => Number.isFinite(e.t) && String(e.titulo || '').trim() && e.t + EVENTO_VISIBLE_MS > ahora)
        .sort((a, b) => a.t - b.t);
}

// ================= LÓGICA DE INTERFAZ SEMANAL =================
// Cumpleaños que se muestran en la ventana de programación, calculados automáticamente con las fechas del equipo:
// de lunes a sábado, la semana actual (lunes a domingo); el domingo, la semana que empieza al día siguiente
// más quien cumpla ese mismo domingo.
function semanaCumpleVisible() {
    const hoy = hoyColombia();
    const domingo = new Date(aUTC(hoy)).getUTCDay() === 0;
    return { hoy, desde: domingo ? sumarDias(hoy, 1) : lunesDe(hoy), domingo };
}
function cumpleanosAMostrar(miembros) {
    const { hoy, desde, domingo } = semanaCumpleVisible();
    const lista = cumpleanosDeSemana(desde, miembros || []);
    return domingo ? [...cumpleanosDeSemana(hoy, miembros || [], 1), ...lista] : lista;
}
function cumpleanosVigentes() { return cumpleanosAMostrar(equipoInfo.miembros); }
function textoSemanaCumple() {
    const { desde } = semanaCumpleVisible();
    return `Semana del lunes ${fechaLarga(desde, { day: 'numeric', month: 'long' })} al domingo ${fechaLarga(sumarDias(desde, 6), { day: 'numeric', month: 'long' })}.`;
}
function renderWeekly() {
    document.getElementById('weekly-title').innerText = semanaInfo.titulo;
    const cumples = cumpleanosVigentes(), hoy = hoyColombia();
    document.getElementById('weekly-cumple-container').classList.toggle('hidden', !cumples.length);
    document.getElementById('weekly-cumple-rango').textContent = textoSemanaCumple();
    document.getElementById('weekly-cumple').innerHTML = cumples.map(c => `<li class="flex items-center gap-3 bg-white/80 rounded-lg px-3 py-2">
        <span class="text-2xl">🎉</span>
        <span class="text-slate-700"><strong class="text-slate-900">${esc(c.nombre)}</strong> cumple años el <strong class="text-pink-700">${esc(fechaLarga(c.fecha))}</strong>${c.fecha === hoy ? ' <span class="ml-1 text-[11px] font-extrabold uppercase bg-pink-600 text-white rounded-full px-2 py-0.5 align-middle">¡Hoy!</span>' : ''}</span></li>`).join('');

    let html = '<table><thead><tr><th>Rol</th>';
    semanaInfo.dias.forEach(d => { html += `<th class="text-center">${esc(d)}</th>`; });
    html += '</tr></thead><tbody>';
    semanaInfo.roles.forEach(r => {
        html += `<tr><td class="font-bold text-orange-800 whitespace-nowrap"><i class="fa-solid ${esc(r.icono)} text-orange-500 mr-2"></i>${esc(r.rol)}</td>`;
        r.personas.forEach(p => { html += `<td class="text-center font-semibold text-slate-700">${esc(p)}</td>`; });
        html += '</tr>';
    });
    html += '</tbody></table>';
    document.getElementById('weekly-table').innerHTML = html;

    let cards = '';
    semanaInfo.dias.forEach((d, i) => {
        cards += `<div class="bg-orange-50 border border-orange-200 rounded-xl overflow-hidden"><div class="bg-orange-100 text-orange-800 font-bold px-4 py-2">${esc(d)}</div><ul class="divide-y divide-orange-100">`;
        semanaInfo.roles.forEach(r => {
            cards += `<li class="flex items-center justify-between gap-3 px-4 py-2 text-sm"><span class="font-bold text-orange-800"><i class="fa-solid ${esc(r.icono)} text-orange-500 mr-2"></i>${esc(r.rol)}</span><span class="font-semibold text-slate-700 text-right">${esc(r.personas[i] || '-')}</span></li>`;
        });
        cards += '</ul></div>';
    });
    document.getElementById('weekly-cards').innerHTML = cards;

    const eventos = eventosProximos();
    document.getElementById('weekly-eventos-container').classList.toggle('hidden', eventos.length === 0);
    const hoyCO = fmtEvento(Date.now(), { year: 'numeric', month: '2-digit', day: '2-digit' });
    document.getElementById('weekly-eventos').innerHTML = eventos.map(e => {
        const esHoy = fmtEvento(e.t, { year: 'numeric', month: '2-digit', day: '2-digit' }) === hoyCO;
        return `<li class="flex items-start gap-3 bg-white border border-orange-200 rounded-xl p-3 sm:p-4">
            <div class="shrink-0 w-14 text-center rounded-lg bg-orange-100 text-orange-800 py-1.5">
                <div class="text-[11px] font-bold uppercase leading-none">${esc(fmtEvento(e.t, { month: 'short' }).replace('.', ''))}</div>
                <div class="text-2xl font-extrabold leading-tight">${esc(fmtEvento(e.t, { day: 'numeric' }))}</div>
            </div>
            <div class="min-w-0">
                <p class="font-bold text-slate-800">${esc(e.titulo)}${esHoy ? ' <span class="ml-1 text-[11px] font-bold uppercase bg-emerald-100 text-emerald-700 rounded-full px-2 py-0.5 align-middle">Hoy</span>' : ''}</p>
                <p class="text-sm font-semibold text-orange-700"><i class="fa-regular fa-clock mr-1"></i>${esc(eventoDia(e.t))} · <span class="whitespace-nowrap">${esc(eventoHora(e.t))}</span></p>
                ${String(e.descripcion || '').trim() ? `<p class="text-sm text-slate-600 mt-1 whitespace-pre-line">${esc(String(e.descripcion).trim())}</p>` : ''}
            </div>
        </li>`; }).join('');

    let notes = '';
    if(semanaInfo.notas.length === 0) { document.getElementById('weekly-notes-container').classList.add('hidden'); }
    else {
        document.getElementById('weekly-notes-container').classList.remove('hidden');
        semanaInfo.notas.forEach(n => {
            const icon = n.conIcono ? `<i class="fa-solid fa-circle-exclamation text-amber-500 mt-1"></i>` : `<i class="fa-solid fa-minus text-amber-300 mt-1"></i>`;
            notes += `<li class="flex items-start gap-3">${icon}<span>${esc(n.texto)}</span></li>`;
        });
    }
    document.getElementById('weekly-notes').innerHTML = notes;
}

// ================= IMAGEN DE LA PROGRAMACIÓN =================
// Se dibuja directamente en un canvas (sin librerías externas) para que la imagen
// siempre salga igual en cualquier celular o computador.
const IMG_FONT = "Nunito, 'Segoe UI', Roboto, Arial, sans-serif";

function wrapLines(ctx, text, maxW) {
    const words = String(text ?? '').split(/\s+/).filter(Boolean);
    const lines = []; let line = '';
    words.forEach(w => {
        const test = line ? line + ' ' + w : w;
        if (!line || ctx.measureText(test).width <= maxW) line = test;
        else { lines.push(line); line = w; }
    });
    if (line) lines.push(line);
    return lines.length ? lines : [''];
}

function rrPath(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
}

// Dibuja la programación y devuelve la altura total usada. H solo se usa para pintar el fondo.
function renderScheduleImage(ctx, W, H) {
    const PAD = 40;
    ctx.fillStyle = '#fff7ed';
    ctx.fillRect(0, 0, W, H || 4000);
    ctx.textBaseline = 'alphabetic';

    // ---- Encabezado ----
    const innerW = W - PAD * 2;
    ctx.font = `700 32px ${IMG_FONT}`;
    const titleLines = wrapLines(ctx, semanaInfo.titulo || 'Programación', innerW - 64);
    const headH = 40 + 22 + 60 + titleLines.length * 42 + 28;
    let y = PAD;
    const grad = ctx.createLinearGradient(PAD, 0, W - PAD, 0);
    grad.addColorStop(0, '#ea580c'); grad.addColorStop(1, '#f97316');
    ctx.fillStyle = grad; rrPath(ctx, PAD, y, innerW, headH, 28); ctx.fill();
    ctx.fillStyle = '#ffedd5'; ctx.font = `800 20px ${IMG_FONT}`;
    ctx.fillText('MMM BOSTON MEDELLÍN', PAD + 32, y + 52);
    ctx.fillStyle = '#ffffff'; ctx.font = `800 54px ${IMG_FONT}`;
    ctx.fillText('Comunicaciones', PAD + 32, y + 112);
    ctx.fillStyle = '#fff7ed'; ctx.font = `700 32px ${IMG_FONT}`;
    titleLines.forEach((l, i) => ctx.fillText(l, PAD + 32, y + 160 + i * 42));
    y += headH + 28;

    // ---- Cumpleaños de la semana ----
    const cumplesImg = cumpleanosVigentes();
    if (cumplesImg.length) {
        const boxH = 28 + 40 + cumplesImg.length * 40 + 16;
        ctx.fillStyle = '#fdf2f8'; rrPath(ctx, PAD, y, innerW, boxH, 24); ctx.fill();
        ctx.strokeStyle = '#fbcfe8'; ctx.lineWidth = 2; rrPath(ctx, PAD, y, innerW, boxH, 24); ctx.stroke();
        ctx.textAlign = 'left'; ctx.fillStyle = '#be185d'; ctx.font = `800 28px ${IMG_FONT}`;
        ctx.fillText('🎂 ¡Cumpleaños esta semana!', PAD + 28, y + 52);
        cumplesImg.forEach((c, i) => {
            const ly = y + 52 + 44 + i * 40;
            ctx.fillStyle = '#1e293b'; ctx.font = `800 25px ${IMG_FONT}`;
            ctx.fillText('🎉 ' + c.nombre, PAD + 28, ly);
            const w = ctx.measureText('🎉 ' + c.nombre + '  ').width;
            ctx.fillStyle = '#be185d'; ctx.font = `700 24px ${IMG_FONT}`;
            ctx.fillText('— ' + fechaLarga(c.fecha), PAD + 28 + w, ly);
        });
        y += boxH + 28;
    }

    // ---- Tabla ----
    const cols = semanaInfo.dias.map((d, i) => ({ d, i })).filter(c => (c.d || '').trim());
    const firstW = 250, colW = (innerW - firstW) / Math.max(cols.length, 1);
    const rows = semanaInfo.roles.map(r => {
        let size = 26, lines;
        for (; size >= 20; size -= 3) {
            ctx.font = `700 ${size}px ${IMG_FONT}`;
            lines = cols.map(c => wrapLines(ctx, (r.personas[c.i] || '').trim(), colW - 28));
            if (Math.max(...lines.map(l => l.length)) <= 2) break;
        }
        const maxLines = Math.max(...lines.map(l => l.length));
        return { r, size, lines, h: Math.max(88, maxLines * (size + 8) + 40) };
    });
    const headRowH = 70;
    const tableH = headRowH + rows.reduce((s, r) => s + r.h, 0);
    const tx = PAD;
    ctx.save();
    rrPath(ctx, tx, y, innerW, tableH, 24); ctx.clip();
    ctx.fillStyle = '#ffffff'; ctx.fillRect(tx, y, innerW, tableH);
    ctx.fillStyle = '#ffedd5'; ctx.fillRect(tx, y, innerW, headRowH);
    ctx.fillStyle = '#c2410c'; ctx.font = `800 24px ${IMG_FONT}`; ctx.textAlign = 'left';
    ctx.fillText('ROL', tx + 28, y + 44);
    ctx.textAlign = 'center';
    cols.forEach((c, k) => {
        const cx = tx + firstW + colW * k + colW / 2;
        ctx.font = `800 26px ${IMG_FONT}`;
        const t = wrapLines(ctx, c.d.toUpperCase(), colW - 20)[0];
        ctx.fillText(t, cx, y + 44);
    });
    let ry = y + headRowH;
    const dotColors = { 'Transmisión': '#059669', 'Sonido': '#334155', 'Textos': '#d97706', 'Cámara': '#ea580c' };
    rows.forEach((row, idx) => {
        ctx.fillStyle = idx % 2 ? '#fff7ed' : '#ffffff'; ctx.fillRect(tx, ry, innerW, row.h);
        ctx.strokeStyle = '#fed7aa'; ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.moveTo(tx, ry); ctx.lineTo(tx + innerW, ry); ctx.stroke();
        ctx.fillStyle = dotColors[row.r.rol] || '#f97316';
        ctx.beginPath(); ctx.arc(tx + 38, ry + row.h / 2, 9, 0, Math.PI * 2); ctx.fill();
        ctx.textAlign = 'left'; ctx.fillStyle = '#9a3412'; ctx.font = `800 26px ${IMG_FONT}`;
        ctx.fillText(row.r.rol, tx + 60, ry + row.h / 2 + 9);
        ctx.textAlign = 'center';
        row.lines.forEach((lines, k) => {
            const cx = tx + firstW + colW * k + colW / 2;
            const empty = !lines.join('').trim();
            ctx.font = `700 ${row.size}px ${IMG_FONT}`;
            ctx.fillStyle = empty ? '#cbd5e1' : '#334155';
            const show = empty ? ['—'] : lines;
            const lh = row.size + 8, startY = ry + row.h / 2 - ((show.length - 1) * lh) / 2 + row.size * 0.35;
            show.forEach((l, li) => ctx.fillText(l, cx, startY + li * lh));
        });
        ry += row.h; // avanzar a la siguiente fila (antes todas se dibujaban en la misma posición)
    });
    ctx.restore();
    ctx.strokeStyle = '#fdba74'; ctx.lineWidth = 2; rrPath(ctx, tx, y, innerW, tableH, 24); ctx.stroke();
    ctx.strokeStyle = '#fed7aa'; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.moveTo(tx + firstW, y + headRowH); ctx.lineTo(tx + firstW, y + tableH); ctx.stroke();
    y += tableH + 28;

    // ---- Eventos ----
    const evs = eventosProximos();
    if (evs.length) {
        ctx.textAlign = 'left';
        const textW = innerW - 56 - 120;
        const items = evs.map(e => {
            ctx.font = `800 26px ${IMG_FONT}`; const tl = wrapLines(ctx, e.titulo, textW);
            ctx.font = `600 22px ${IMG_FONT}`; const dl = String(e.descripcion || '').trim() ? wrapLines(ctx, String(e.descripcion).trim().replace(/\s+/g, ' '), textW) : [];
            return { e, tl, dl, h: Math.max(96, 22 + tl.length * 34 + 32 + dl.length * 30 + 18) };
        });
        const boxH = 28 + 40 + items.reduce((s, it) => s + it.h + 12, 0) + 8;
        ctx.fillStyle = '#fff7ed'; rrPath(ctx, PAD, y, innerW, boxH, 24); ctx.fill();
        ctx.strokeStyle = '#fed7aa'; ctx.lineWidth = 2; rrPath(ctx, PAD, y, innerW, boxH, 24); ctx.stroke();
        ctx.fillStyle = '#9a3412'; ctx.font = `800 28px ${IMG_FONT}`;
        ctx.fillText('Eventos', PAD + 28, y + 52);
        let ey = y + 52 + 24;
        items.forEach(({ e, tl, dl, h }) => {
            const bx = PAD + 28;
            ctx.fillStyle = '#ffedd5'; rrPath(ctx, bx, ey, 84, 84, 16); ctx.fill();
            ctx.fillStyle = '#c2410c'; ctx.textAlign = 'center';
            ctx.font = `800 18px ${IMG_FONT}`; ctx.fillText(fmtEvento(e.t, { month: 'short' }).replace('.', '').toUpperCase(), bx + 42, ey + 30);
            ctx.font = `800 36px ${IMG_FONT}`; ctx.fillText(fmtEvento(e.t, { day: 'numeric' }), bx + 42, ey + 70);
            ctx.textAlign = 'left';
            const tx2 = bx + 84 + 24; let ly = ey + 28;
            ctx.fillStyle = '#1e293b'; ctx.font = `800 26px ${IMG_FONT}`;
            tl.forEach(l => { ctx.fillText(l, tx2, ly); ly += 34; });
            ctx.fillStyle = '#c2410c'; ctx.font = `700 22px ${IMG_FONT}`;
            ctx.fillText(eventoDia(e.t) + ' · ' + eventoHora(e.t), tx2, ly); ly += 32;
            ctx.fillStyle = '#475569'; ctx.font = `600 22px ${IMG_FONT}`;
            dl.forEach(l => { ctx.fillText(l, tx2, ly); ly += 30; });
            ey += h + 12;
        });
        y += boxH + 28;
    }

    // ---- Notas ----
    const notas = (semanaInfo.notas || []).filter(n => (n.texto || '').trim());
    if (notas.length) {
        ctx.textAlign = 'left'; ctx.font = `600 24px ${IMG_FONT}`;
        const textW = innerW - 56 - 44;
        const blocks = notas.map(n => wrapLines(ctx, n.texto.trim(), textW));
        const boxH = 28 + 40 + blocks.reduce((s, b) => s + b.length * 34 + 16, 0) + 12;
        ctx.fillStyle = '#fffbeb'; rrPath(ctx, PAD, y, innerW, boxH, 24); ctx.fill();
        ctx.strokeStyle = '#fde68a'; ctx.lineWidth = 2; rrPath(ctx, PAD, y, innerW, boxH, 24); ctx.stroke();
        ctx.fillStyle = '#78350f'; ctx.font = `800 28px ${IMG_FONT}`;
        ctx.fillText('Tener en cuenta', PAD + 28, y + 52);
        let ny = y + 52 + 22;
        blocks.forEach((lines, bi) => {
            ctx.fillStyle = notas[bi].conIcono ? '#f59e0b' : '#fcd34d';
            ctx.beginPath(); ctx.arc(PAD + 40, ny + 16, 7, 0, Math.PI * 2); ctx.fill();
            ctx.fillStyle = '#334155'; ctx.font = `600 24px ${IMG_FONT}`;
            lines.forEach((l, li) => ctx.fillText(l, PAD + 28 + 44, ny + 24 + li * 34));
            ny += lines.length * 34 + 16;
        });
        y += boxH + 28;
    }

    // ---- Pie ----
    ctx.textAlign = 'center'; ctx.fillStyle = '#c2410c'; ctx.font = `700 20px ${IMG_FONT}`;
    ctx.fillText('Equipo de Comunicaciones · Haciéndolo todo con excelencia', W / 2, y + 22);
    return y + 22 + PAD;
}

async function buildScheduleBlob() {
    try { await Promise.all([document.fonts.load(`700 24px Nunito`), document.fonts.load(`800 24px Nunito`), document.fonts.load(`600 24px Nunito`)]); } catch (e) {}
    const W = 1080, S = 2;
    const H = renderScheduleImage(document.createElement('canvas').getContext('2d'), W);
    const c = document.createElement('canvas');
    c.width = W * S; c.height = Math.ceil(H * S);
    const ctx = c.getContext('2d');
    ctx.scale(S, S);
    renderScheduleImage(ctx, W, H);
    return await new Promise(res => c.toBlob(res, 'image/png'));
}

function scheduleFileName() {
    const slug = String(semanaInfo.titulo || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
    return (slug || 'programacion-comunicaciones') + '.png';
}

function triggerDownload(blob, name) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = name;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
}

async function withBusy(btnId, busyHtml, fn) {
    const btn = document.getElementById(btnId), prev = btn.innerHTML;
    btn.disabled = true; btn.innerHTML = busyHtml;
    try { await fn(); }
    catch (e) { console.error(e); showAlert('No se pudo generar la imagen', 'Inténtalo de nuevo. Si el problema continúa, toma una captura de pantalla de la programación.', true); }
    finally { btn.disabled = false; btn.innerHTML = prev; }
}

window.downloadScheduleImage = () => withBusy('weekly-download-btn', '<i class="fa-solid fa-spinner fa-spin mr-1"></i> Generando...', async () => {
    const blob = await buildScheduleBlob();
    if (!blob) throw new Error('blob vacío');
    triggerDownload(blob, scheduleFileName());
});

window.shareScheduleImage = () => withBusy('weekly-share-btn', '<i class="fa-solid fa-spinner fa-spin mr-1"></i> Generando...', async () => {
    const blob = await buildScheduleBlob();
    if (!blob) throw new Error('blob vacío');
    const name = scheduleFileName();
    try { await navigator.share({ files: [new File([blob], name, { type: 'image/png' })], title: semanaInfo.titulo || 'Programación' }); }
    catch (e) { if (e && e.name !== 'AbortError') triggerDownload(blob, name); }
});

// El botón "Compartir" (WhatsApp, etc.) solo aparece si el dispositivo lo permite
try {
    const probe = new File([new Blob(['x'])], 'p.png', { type: 'image/png' });
    if (navigator.canShare && navigator.canShare({ files: [probe] })) document.getElementById('weekly-share-btn').classList.remove('hidden');
} catch (e) {}

// ================= MÓDULO DE APORTES (solo administrador) =================
// Datos iniciales tomados de Cuotas_comunicaciones.xlsx (aportes 2026)
const AP_INICIALES = [{"id":"h01","nombre":"Jeferson Rivas Murillo","inicio":0,"meses":[{"p":10000,"t":10000},{"p":10000,"t":10000},{"p":10000,"t":10000},{"p":10000,"t":10000},{"p":10000,"t":10000},{"p":10000,"t":10000},{"p":10000,"t":10000},{"p":10000,"t":10000},{"p":0,"t":0},{"p":0,"t":0},{"p":0,"t":0},{"p":0,"t":0}],"saldo":0},{"id":"h02","nombre":"Miguel Julian Rodriguez Villamizar","inicio":0,"meses":[{"p":10000,"t":10000},{"p":10000,"t":10000},{"p":10000,"t":10000},{"p":10000,"t":10000},{"p":10000,"t":10000},{"p":0,"t":0},{"p":0,"t":0},{"p":0,"t":0},{"p":0,"t":0},{"p":0,"t":0},{"p":0,"t":0},{"p":0,"t":0}],"saldo":0},{"id":"h03","nombre":"Jose Rolon","inicio":0,"meses":[{"p":10000,"t":10000},{"p":10000,"t":10000},{"p":10000,"t":10000},{"p":10000,"t":10000},{"p":10000,"t":10000},{"p":10000,"t":10000},{"p":10000,"t":10000},{"p":0,"t":0},{"p":0,"t":0},{"p":0,"t":0},{"p":0,"t":0},{"p":0,"t":0}],"saldo":0},{"id":"h04","nombre":"Vanessa Cuesta","inicio":0,"meses":[{"p":10000,"t":10000},{"p":10000,"t":10000},{"p":10000,"t":10000},{"p":10000,"t":10000},{"p":0,"t":0},{"p":0,"t":0},{"p":0,"t":0},{"p":0,"t":0},{"p":0,"t":0},{"p":0,"t":0},{"p":0,"t":0},{"p":0,"t":0}],"saldo":0},{"id":"h05","nombre":"Cristian Camilo Rivas Murillo","inicio":0,"meses":[{"p":10000,"t":10000},{"p":10000,"t":10000},{"p":0,"t":0},{"p":0,"t":0},{"p":0,"t":0},{"p":0,"t":0},{"p":0,"t":0},{"p":0,"t":0},{"p":0,"t":0},{"p":0,"t":0},{"p":0,"t":0},{"p":0,"t":0}],"saldo":0},{"id":"h06","nombre":"Wilder Moreno","inicio":0,"meses":[{"p":0,"t":0},{"p":0,"t":0},{"p":0,"t":0},{"p":0,"t":0},{"p":0,"t":0},{"p":0,"t":0},{"p":0,"t":0},{"p":0,"t":0},{"p":0,"t":0},{"p":0,"t":0},{"p":0,"t":0},{"p":0,"t":0}],"saldo":0},{"id":"h07","nombre":"Mirlan Palacio","inicio":0,"meses":[{"p":10000,"t":10000},{"p":10000,"t":10000},{"p":10000,"t":10000},{"p":10000,"t":10000},{"p":10000,"t":10000},{"p":10000,"t":10000},{"p":10000,"t":10000},{"p":0,"t":0},{"p":0,"t":0},{"p":0,"t":0},{"p":0,"t":0},{"p":0,"t":0}],"saldo":0},{"id":"h08","nombre":"Maritza Sánchez Mena","inicio":0,"meses":[{"p":10000,"t":10000},{"p":10000,"t":10000},{"p":10000,"t":10000},{"p":10000,"t":10000},{"p":10000,"t":10000},{"p":10000,"t":10000},{"p":0,"t":0},{"p":0,"t":0},{"p":0,"t":0},{"p":0,"t":0},{"p":0,"t":0},{"p":0,"t":0}],"saldo":0},{"id":"h09","nombre":"Sebastián Quintero López","inicio":0,"meses":[{"p":0,"t":0},{"p":0,"t":0},{"p":0,"t":0},{"p":0,"t":0},{"p":0,"t":0},{"p":0,"t":0},{"p":0,"t":0},{"p":0,"t":0},{"p":0,"t":0},{"p":0,"t":0},{"p":0,"t":0},{"p":0,"t":0}],"saldo":0},{"id":"h10","nombre":"Andrés Cuervo","inicio":0,"meses":[{"p":10000,"t":10000},{"p":10000,"t":10000},{"p":10000,"t":10000},{"p":10000,"t":10000},{"p":10000,"t":10000},{"p":10000,"t":10000},{"p":10000,"t":10000},{"p":10000,"t":10000},{"p":10000,"t":10000},{"p":10000,"t":10000},{"p":10000,"t":10000},{"p":10000,"t":10000}],"saldo":10000},{"id":"h11","nombre":"Juan Carlos Mena","inicio":0,"meses":[{"p":10000,"t":10000},{"p":10000,"t":10000},{"p":10000,"t":10000},{"p":10000,"t":10000},{"p":10000,"t":10000},{"p":10000,"t":10000},{"p":10000,"t":10000},{"p":10000,"t":10000},{"p":0,"t":0},{"p":0,"t":0},{"p":0,"t":0},{"p":0,"t":0}],"saldo":0},{"id":"h12","nombre":"Robert Hoyos","inicio":0,"meses":[{"p":10000,"t":10000},{"p":10000,"t":10000},{"p":10000,"t":10000},{"p":10000,"t":10000},{"p":10000,"t":10000},{"p":10000,"t":10000},{"p":0,"t":0},{"p":0,"t":0},{"p":0,"t":0},{"p":0,"t":0},{"p":0,"t":0},{"p":0,"t":0}],"saldo":0},{"id":"h13","nombre":"Angélica Cárdenas","inicio":0,"meses":[{"p":10000,"t":10000},{"p":10000,"t":10000},{"p":10000,"t":10000},{"p":10000,"t":10000},{"p":10000,"t":10000},{"p":0,"t":0},{"p":0,"t":0},{"p":0,"t":0},{"p":0,"t":0},{"p":0,"t":0},{"p":0,"t":0},{"p":0,"t":0}],"saldo":0},{"id":"h14","nombre":"Alfonso Gamez","inicio":0,"meses":[{"p":10000,"t":10000},{"p":0,"t":0},{"p":0,"t":0},{"p":0,"t":0},{"p":0,"t":0},{"p":0,"t":0},{"p":0,"t":0},{"p":0,"t":0},{"p":0,"t":0},{"p":0,"t":0},{"p":0,"t":0},{"p":0,"t":0}],"saldo":0},{"id":"h15","nombre":"Paola Leon","inicio":0,"meses":[{"p":0,"t":0},{"p":10000,"t":10000},{"p":10000,"t":10000},{"p":10000,"t":10000},{"p":10000,"t":10000},{"p":0,"t":0},{"p":0,"t":0},{"p":0,"t":0},{"p":0,"t":0},{"p":0,"t":0},{"p":0,"t":0},{"p":0,"t":0}],"saldo":0},{"id":"h16","nombre":"Samuel Quintero","inicio":0,"meses":[{"p":5000,"t":10000},{"p":0,"t":0},{"p":0,"t":0},{"p":0,"t":0},{"p":0,"t":0},{"p":0,"t":0},{"p":0,"t":0},{"p":0,"t":0},{"p":0,"t":0},{"p":0,"t":0},{"p":0,"t":0},{"p":0,"t":0}],"saldo":0},{"id":"h17","nombre":"Libardo Quiceno","inicio":0,"meses":[{"p":10000,"t":10000},{"p":10000,"t":10000},{"p":10000,"t":10000},{"p":10000,"t":10000},{"p":10000,"t":10000},{"p":10000,"t":10000},{"p":10000,"t":10000},{"p":10000,"t":10000},{"p":10000,"t":10000},{"p":10000,"t":10000},{"p":0,"t":0},{"p":0,"t":0}],"saldo":0},{"id":"h18","nombre":"Sergio Quiceno","inicio":0,"meses":[{"p":0,"t":0},{"p":0,"t":0},{"p":0,"t":0},{"p":0,"t":0},{"p":0,"t":0},{"p":0,"t":0},{"p":0,"t":0},{"p":0,"t":0},{"p":0,"t":0},{"p":0,"t":0},{"p":0,"t":0},{"p":0,"t":0}],"saldo":0},{"id":"h19","nombre":"Herry Moreno","inicio":0,"meses":[{"p":0,"t":0},{"p":0,"t":0},{"p":0,"t":0},{"p":0,"t":0},{"p":0,"t":0},{"p":0,"t":0},{"p":0,"t":0},{"p":0,"t":0},{"p":0,"t":0},{"p":0,"t":0},{"p":0,"t":0},{"p":0,"t":0}],"saldo":0},{"id":"h20","nombre":"Jorge Ivan","inicio":3,"meses":[{"p":0,"t":0},{"p":0,"t":0},{"p":0,"t":0},{"p":10000,"t":10000},{"p":10000,"t":10000},{"p":0,"t":0},{"p":0,"t":0},{"p":0,"t":0},{"p":0,"t":0},{"p":0,"t":0},{"p":0,"t":0},{"p":0,"t":0}],"saldo":0},{"id":"h21","nombre":"Yustin Murillo","inicio":8,"meses":[{"p":0,"t":0},{"p":0,"t":0},{"p":0,"t":0},{"p":0,"t":0},{"p":0,"t":0},{"p":0,"t":0},{"p":0,"t":0},{"p":0,"t":0},{"p":0,"t":0},{"p":0,"t":0},{"p":0,"t":0},{"p":0,"t":0}],"saldo":0},{"id":"h22","nombre":"Samuel Colorado","inicio":8,"meses":[{"p":0,"t":0},{"p":0,"t":0},{"p":0,"t":0},{"p":0,"t":0},{"p":0,"t":0},{"p":0,"t":0},{"p":0,"t":0},{"p":0,"t":0},{"p":0,"t":0},{"p":0,"t":0},{"p":0,"t":0},{"p":0,"t":0}],"saldo":0},{"id":"h23","nombre":"Branyi Cataño","inicio":8,"meses":[{"p":0,"t":0},{"p":0,"t":0},{"p":0,"t":0},{"p":0,"t":0},{"p":0,"t":0},{"p":0,"t":0},{"p":0,"t":0},{"p":0,"t":0},{"p":0,"t":0},{"p":0,"t":0},{"p":0,"t":0},{"p":0,"t":0}],"saldo":0}];

// ---- Cálculo (sin acceso a la base de datos) ----
const MESES = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'];
let aportesCfg = { tarifa: 10000, receptores: ['Maritza Sánchez', 'Jeferson Rivas'], consecutivo: 0 };

// Estado de un mes: 'na' (aún no le corresponde), 'pend' (sin pago), 'parcial' o 'ok'
function apMesEstado(h, i, tarifa) {
    if (i < h.inicio) return 'na';
    const m = h.meses[i] || { p: 0, t: 0 };
    if (!m.p) return 'pend';
    return m.p >= (m.t || tarifa) ? 'ok' : 'parcial';
}
function apUltimo(h, tarifa) {
    for (let i = 11; i >= 0; i--) if (apMesEstado(h, i, tarifa) === 'ok') return i;
    return -1;
}
function apTotal(h) { return (h.meses || []).reduce((s, m) => s + (m.p || 0), 0) + (h.saldo || 0); }

// Aplica un abono: sigue desde el mes siguiente al último pagado, completa meses a la tarifa y deja el resto como saldo
function apSimular(h, monto, tarifa) {
    const meses = h.meses.map(m => ({ p: m.p || 0, t: m.t || 0 }));
    let credito = (h.saldo || 0) + monto;
    const antes = apUltimo(h, tarifa);
    const aplic = [], cubiertos = [];
    let m = Math.max(h.inicio, antes + 1);
    while (m <= 11) {
        const cur = meses[m];
        const need = Math.max(0, tarifa - (cur.p || 0));
        if (credito < need) break;
        aplic.push({ m, pPrev: cur.p || 0, tPrev: cur.t || 0 });
        cubiertos.push(m);
        credito -= need;
        cur.p = (cur.p || 0) + need;
        cur.t = tarifa;
        m++;
    }
    const tmp = { inicio: h.inicio, meses };
    return { meses, saldo: credito, aplic, cubiertos, antes, despues: apUltimo(tmp, tarifa), saldoAntes: h.saldo || 0 };
}
const fmtMoney = (n) => '$' + Math.round(Number(n) || 0).toLocaleString('es-CO');
const joinEs = (arr) => arr.length <= 1 ? (arr[0] || '') : arr.slice(0, -1).join(', ') + ' y ' + arr[arr.length - 1];

// ---- Datos en Firestore: colección "aportes" (documento "config" + un documento por año) ----
const AP_YEAR_INICIAL = 2026;
let aportesYears = {};
let aportesUnsub = null, aportesReady = false;
let apSel = '', apCertData = null, apCertUrl = null, apCertBlob = null, apHerEditId = null, apDraftRec = [];
let pendingAfterLogin = 'admin';
const apEl = (id) => document.getElementById(id);
const apYearNow = () => new Date().getFullYear();
const apBase = () => ['artifacts', appId, 'public', 'data', 'aportes'];
const apE = (msg) => { const e = new Error(msg); e.apMsg = msg; return e; };
const apSlug = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
const apNorm = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
const apFechaTxt = (iso) => new Date(iso).toLocaleString('es-CO', { day: 'numeric', month: 'long', year: 'numeric', hour: 'numeric', minute: '2-digit', hour12: true });
const apFechaCorta = (iso) => new Date(iso).toLocaleString('es-CO', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', hour12: true });
const apParseMonto = (v) => parseInt(String(v || '').replace(/\D/g, ''), 10) || 0;
const apCur = () => aportesYears[String(apYearNow())] || null;
const apGet = (id) => { const y = apCur(); return y ? (y.hermanos || []).find(h => h.id === id) : null; };
const apYearsList = () => Object.keys(aportesYears).map(Number).filter(n => n > 0).sort((a, b) => b - a);
const apPrevYear = () => apYearsList().find(y => y < apYearNow() && (aportesYears[y].hermanos || []).length) || null;
const apSorted = (arr) => arr.slice().sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));
const apTarifa = () => aportesCfg.tarifa || 10000;

function apStart() {
    if (aportesUnsub) return;
    aportesUnsub = onSnapshot(collection(db, ...apBase()), { includeMetadataChanges: true }, (snap) => {
        const years = {};
        snap.forEach(d => {
            if (d.id === 'config') aportesCfg = Object.assign({ tarifa: 10000, receptores: ['Maritza Sánchez', 'Jeferson Rivas'], consecutivo: 0 }, d.data());
            else years[d.id] = d.data();
        });
        if (!snap.metadata.fromCache) { aportesYears = years; aportesReady = true; }
        apRender();
    }, (err) => {
        console.error('Aportes:', err);
        aportesUnsub = null; aportesReady = false;
        if (err && err.code === 'permission-denied') showAlert('Sin permiso para ver los aportes', 'Firebase no permite leer la colección «aportes». Agrega una regla de Firestore para la ruta artifacts/{appId}/public/data/aportes que permita leer y escribir solo a tu correo de administrador.', true);
        else showAlert('No se pudieron cargar los aportes', 'Revisa tu conexión e inténtalo de nuevo.', true);
        apRender();
    });
}
function apStop() { if (aportesUnsub) { aportesUnsub(); aportesUnsub = null; } aportesReady = false; aportesYears = {}; }

// Transacción: lee el documento del año (y config), aplica los cambios y guarda. year = null → solo config.
async function apTx(year, fn) {
    const cRef = doc(db, ...apBase(), 'config');
    const yRef = year ? doc(db, ...apBase(), String(year)) : null;
    return await runTransaction(db, async (tx) => {
        const cs = await tx.get(cRef);
        const ys = yRef ? await tx.get(yRef) : null;
        const cfg = cs.exists() ? Object.assign({ tarifa: 10000, receptores: ['Maritza Sánchez', 'Jeferson Rivas'], consecutivo: 0 }, cs.data()) : { tarifa: 10000, receptores: ['Maritza Sánchez', 'Jeferson Rivas'], consecutivo: 0 };
        const yd = yRef ? (ys.exists() ? ys.data() : { anio: year, hermanos: [], abonos: [] }) : null;
        if (yd) { yd.hermanos = yd.hermanos || []; yd.abonos = yd.abonos || []; }
        const res = fn(yd, cfg);
        tx.set(cRef, cfg);
        if (yRef) tx.set(yRef, yd);
        return res;
    });
}
function apErr(e, titulo) {
    console.error(e);
    if (e && e.apMsg) showAlert(titulo || 'No se pudo completar', e.apMsg, true);
    else if (e && e.code === 'permission-denied') showAlert('Sin permiso para guardar', 'Tu sesión no tiene permiso de escritura en «aportes». Verifica que iniciaste sesión con la cuenta de administrador y que las reglas de Firestore incluyan la ruta de aportes.', true);
    else showAlert(titulo || 'No se pudo guardar', 'Revisa tu conexión e inténtalo de nuevo.', true);
}
async function apBusy(btn, html, fn) {
    const prev = btn ? btn.innerHTML : '';
    if (btn) { btn.disabled = true; btn.innerHTML = html; }
    try { await fn(); } finally { if (btn) { btn.disabled = false; btn.innerHTML = prev; } }
}
const apSpin = '<i class="fa-solid fa-spinner fa-spin mr-1"></i> Guardando...';

// ---- Abrir / cerrar el módulo (solo administrador) ----
function showLoginModal() {
    apEl('admin-pass-input').value = '';
    apEl('admin-pass-error').classList.add('hidden');
    apEl('password-modal').classList.add('open');
    apEl('admin-email-input').focus();
}
window.openAportes = () => {
    if (!auth || !db) { showAlert('Módulo no disponible', 'El módulo de aportes necesita la conexión con Firebase y el inicio de sesión de administrador.', true); return; }
    if (!(currentUser || auth.currentUser)) { pendingAfterLogin = 'aportes'; showLoginModal(); return; }
    apStart();
    window.apTab('reg');
    apRender();
    apEl('aportes-modal').classList.add('open');
    document.body.classList.add('overflow-hidden');
};
window.closeAportes = () => { apEl('aportes-modal').classList.remove('open'); document.body.classList.remove('overflow-hidden'); apHideForm(); };
window.apTab = (t) => {
    const on = ['border-orange-500', 'text-orange-600'], off = ['border-transparent', 'text-slate-500'];
    ['reg', 'her', 'rep', 'set'].forEach(n => {
        apEl('ap-pane-' + n).classList.toggle('hidden', n !== t);
        const b = apEl('ap-tab-' + n); b.classList.remove(...on, ...off); b.classList.add(...(n === t ? on : off));
    });
    if (t === 'set') apRenderSettings();
    if (t === 'rep') apRenderReporte();
};

// ---- Pintar pantallas ----
function apRender() {
    apRenderBanner(); apRenderSel(); apRenderResumen(); apRenderHist(); apRenderHermanos();
    if (!apEl('ap-pane-rep').classList.contains('hidden')) apRenderReporte();
    if (!apEl('ap-pane-set').classList.contains('hidden')) apRenderSettings();
}
function apRenderBanner() {
    const c = apEl('ap-banner'), cur = apCur(), yn = apYearNow();
    if (!aportesReady) { c.innerHTML = '<p class="text-sm text-slate-500 text-center py-2"><i class="fa-solid fa-spinner fa-spin mr-1"></i> Cargando aportes...</p>'; return; }
    if (cur) { c.innerHTML = ''; return; }
    const prev = apPrevYear();
    if (prev) {
        c.innerHTML = `<div class="bg-amber-50 border border-amber-300 rounded-xl p-4"><p class="text-sm text-amber-900 mb-3"><strong>Ya empezó ${yn}.</strong> Al iniciar el año se copian los hermanos de ${prev}, el saldo a favor pasa al nuevo año y los meses pendientes de ${prev} no se cobran. El reporte de ${prev} sigue disponible en la pestaña Reporte.</p><button onclick="apIniciarAnio()" class="w-full bg-orange-600 hover:bg-orange-700 text-white font-bold py-3 rounded-lg">Iniciar año ${yn}</button></div>`;
    } else {
        c.innerHTML = `<div class="bg-amber-50 border border-amber-300 rounded-xl p-4"><p class="text-sm text-amber-900 mb-3"><strong>Aún no hay datos de aportes.</strong> Puedes cargar los aportes del Excel (año ${AP_YEAR_INICIAL}, 23 hermanos). Se hace una sola vez.</p><button onclick="apImportar()" class="w-full bg-orange-600 hover:bg-orange-700 text-white font-bold py-3 rounded-lg">Importar datos iniciales</button></div>`;
    }
}
function apRenderSel() {
    const sel = apEl('ap-sel'), cur = apCur();
    const list = cur ? apSorted(cur.hermanos) : [];
    if (!list.some(h => h.id === apSel)) apSel = '';
    sel.innerHTML = '<option value="">Selecciona un hermano...</option>' + list.map(h => `<option value="${esc(h.id)}">${esc(h.nombre)}</option>`).join('');
    sel.value = apSel; sel.disabled = !cur;
}
window.apOnSelect = () => { apSel = apEl('ap-sel').value; apHideForm(); apRenderResumen(); apRenderHist(); };
function apRenderResumen() {
    const box = apEl('ap-resumen'), acc = apEl('ap-acciones'), h = apGet(apSel), yn = apYearNow();
    if (!h) { box.innerHTML = ''; acc.classList.add('hidden'); return; }
    const u = apUltimo(h, apTarifa());
    const parcial = h.meses.map((m, i) => apMesEstado(h, i, apTarifa()) === 'parcial' ? `${MESES[i]} (${fmtMoney(m.p)} de ${fmtMoney(m.t || apTarifa())})` : null).filter(Boolean);
    const celda = (t, v, cls = 'text-slate-800') => `<div><div class="text-xs font-bold text-slate-500 uppercase">${t}</div><div class="text-lg font-extrabold ${cls} leading-tight">${v}</div></div>`;
    box.innerHTML = `<div class="rounded-xl bg-orange-50 border border-orange-200 p-3 grid grid-cols-2 gap-3">
        ${celda('Total aportado ' + yn, fmtMoney(apTotal(h)), 'text-orange-700')}
        ${celda('Último mes pagado', u < 0 ? 'Ninguno' : MESES[u])}
        ${h.saldo ? celda('Saldo a favor', fmtMoney(h.saldo), 'text-emerald-700') : ''}
        ${celda('Empieza a aportar', MESES[h.inicio])}
        ${parcial.length ? `<div class="col-span-2 text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-lg p-2">Pago parcial pendiente de completar: ${esc(parcial.join(', '))}</div>` : ''}
    </div>`;
    acc.classList.remove('hidden');
}
function apRenderHist() {
    const card = apEl('ap-hist-card'), cont = apEl('ap-hist'), cur = apCur();
    if (!cur || !apSel) { card.classList.add('hidden'); return; }
    const lista = (cur.abonos || []).filter(a => a.hid === apSel).slice().reverse();
    if (!lista.length) { card.classList.add('hidden'); return; }
    card.classList.remove('hidden');
    const ultimoActivo = lista.find(a => a.tipo !== 'saldo' && !a.anulado);
    apEl('ap-hist-title').textContent = 'Movimientos de ' + apYearNow();
    cont.innerHTML = lista.map(a => {
        if (a.tipo === 'saldo') return `<div class="py-3 border-b border-slate-100 last:border-0 text-sm text-slate-600"><i class="fa-solid fa-rotate mr-1 text-slate-400"></i> Saldo del año anterior aplicado: <strong>${fmtMoney(a.monto)}</strong> (${a.meses} ${a.meses === 1 ? 'mes' : 'meses'}) · ${apFechaCorta(a.fecha)}</div>`;
        const hasta = a.despues >= 0 ? MESES[a.despues] : 'sin mes completo';
        return `<div class="py-3 border-b border-slate-100 last:border-0 ${a.anulado ? 'opacity-60' : ''}">
            <div class="flex flex-wrap items-baseline justify-between gap-2">
                <span class="font-extrabold text-slate-800 ${a.anulado ? 'line-through' : ''}">${fmtMoney(a.monto)}</span>
                <span class="text-xs text-slate-500">N° ${String(a.n).padStart(4, '0')} · ${apFechaCorta(a.fecha)}</span>
            </div>
            <div class="text-sm text-slate-600">Llegó hasta <strong>${esc(hasta)}</strong> · Recibió ${esc(a.recibio)} ${a.anulado ? '<span class="ml-1 text-xs font-bold text-red-600">ANULADO</span>' : ''}</div>
            <div class="flex gap-2 mt-2">
                <button onclick="apVerCert('${a.id}')" class="text-xs bg-orange-100 text-orange-700 hover:bg-orange-200 font-bold px-3 py-1.5 rounded"><i class="fa-solid fa-file-invoice mr-1"></i> Ver certificado</button>
                ${(!a.anulado && ultimoActivo && ultimoActivo.id === a.id) ? `<button onclick="apAnular('${a.id}')" class="text-xs bg-red-50 text-red-600 hover:bg-red-100 font-bold px-3 py-1.5 rounded"><i class="fa-solid fa-ban mr-1"></i> Anular</button>` : ''}
            </div></div>`;
    }).join('');
}

// ---- Abono ----
window.apShowForm = () => {
    const h = apGet(apSel); if (!h) return;
    apEl('ap-monto').value = '';
    const rs = apEl('ap-recibe');
    rs.innerHTML = '<option value="">¿Quién recibió el abono?</option>' + (aportesCfg.receptores || []).map(r => `<option value="${esc(r)}">${esc(r)}</option>`).join('');
    const t = apTarifa();
    apEl('ap-quick').innerHTML = [1, 2, 3].map(n => `<button type="button" onclick="apQuick(${n})" class="flex-1 bg-orange-50 border border-orange-200 text-orange-700 hover:bg-orange-100 font-bold rounded-lg py-2 text-sm">${n} ${n === 1 ? 'mes' : 'meses'}<br><span class="text-xs font-semibold">${fmtMoney(t * n)}</span></button>`).join('');
    apEl('ap-form').classList.remove('hidden');
    apPreview();
    apEl('ap-form').scrollIntoView({ behavior: 'smooth', block: 'center' });
};
function apHideForm() { const f = apEl('ap-form'); if (f) f.classList.add('hidden'); }
window.apHideForm = apHideForm;
window.apQuick = (n) => { apEl('ap-monto').value = String(apTarifa() * n); apPreview(); };
window.apPreview = apPreview;
function apPreview() {
    const h = apGet(apSel), box = apEl('ap-preview'), monto = apParseMonto(apEl('ap-monto').value);
    if (!h || !monto) { box.innerHTML = '<span class="text-slate-400">Escribe el monto para ver cómo quedaría.</span>'; return; }
    const s = apSimular(h, monto, apTarifa()), yn = apYearNow();
    const txt = (i) => i < 0 ? 'sin aportes' : `${MESES[i]} ${yn}`;
    box.innerHTML = `<div class="font-extrabold text-orange-700 text-lg">${fmtMoney(monto)}</div>
        <div>Iba hasta: <strong>${txt(s.antes)}</strong></div>
        <div>Llegaría hasta: <strong>${txt(s.despues)}</strong></div>
        <div>Cubre: <strong>${s.cubiertos.length ? esc(joinEs(s.cubiertos.map(i => MESES[i]))) : 'ningún mes completo'}</strong></div>
        ${s.saldo ? `<div class="text-emerald-700">Saldo a favor: <strong>${fmtMoney(s.saldo)}</strong></div>` : ''}`;
}
window.apRegistrar = async () => {
    const h = apGet(apSel); if (!h) return;
    const monto = apParseMonto(apEl('ap-monto').value), rec = apEl('ap-recibe').value;
    if (!monto) { showAlert('Falta el monto', 'Escribe el valor del abono.', true); return; }
    if (!rec) { showAlert('Falta quién recibió', 'Selecciona quién recibió el abono.', true); return; }
    await apBusy(apEl('ap-reg-btn'), apSpin, async () => {
        try {
            const yn = apYearNow();
            const ab = await apTx(yn, (yd, cfg) => {
                const hh = yd.hermanos.find(x => x.id === h.id);
                if (!hh) throw apE('No se encontró al hermano en la base de datos.');
                const sim = apSimular(hh, monto, cfg.tarifa || 10000);
                hh.meses = sim.meses; hh.saldo = sim.saldo;
                const n = (cfg.consecutivo || 0) + 1; cfg.consecutivo = n;
                const a = { id: 'a' + Date.now().toString(36), tipo: 'abono', n, hid: hh.id, nombre: hh.nombre, fecha: new Date().toISOString(), monto, recibio: rec, antes: sim.antes, despues: sim.despues, cubiertos: sim.cubiertos, aplic: sim.aplic, saldoAntes: sim.saldoAntes, saldoDespues: sim.saldo, totalDespues: apTotal(hh), anulado: false };
                yd.abonos.push(a);
                return a;
            });
            apHideForm();
            apShowCert(apCertDeAbono(ab, yn));
        } catch (e) { apErr(e, 'No se pudo registrar el abono'); }
    });
};
function apCertDeAbono(a, anio) {
    return { tipo: 'abono', anio, n: a.n, nombre: a.nombre, fecha: a.fecha, monto: a.monto, antes: a.antes, despues: a.despues, cubiertos: a.cubiertos || [], saldo: a.saldoDespues || 0, total: a.totalDespues, recibio: a.recibio, anulado: !!a.anulado };
}
window.apVerCert = (id) => { const cur = apCur(); const a = cur && (cur.abonos || []).find(x => x.id === id); if (a) apShowCert(apCertDeAbono(a, apYearNow())); };
window.apCertEstado = () => {
    const h = apGet(apSel); if (!h) return;
    const u = apUltimo(h, apTarifa());
    apShowCert({ tipo: 'estado', anio: apYearNow(), nombre: h.nombre, fecha: new Date().toISOString(), ultimo: u, saldo: h.saldo || 0, total: apTotal(h) });
};
window.apAnular = async (id) => {
    if (!confirm('¿Anular este abono? Los meses y el saldo del hermano vuelven a como estaban antes. Esta acción queda registrada en el historial.')) return;
    try {
        await apTx(apYearNow(), (yd) => {
            const a = yd.abonos.find(x => x.id === id);
            if (!a || a.anulado) throw apE('Este abono ya no se puede anular.');
            const ult = yd.abonos.slice().reverse().find(x => x.hid === a.hid && x.tipo !== 'saldo' && !x.anulado);
            if (!ult || ult.id !== a.id) throw apE('Solo se puede anular el último abono de cada hermano.');
            const hh = yd.hermanos.find(x => x.id === a.hid);
            if (!hh) throw apE('No se encontró al hermano.');
            (a.aplic || []).forEach(ap => { hh.meses[ap.m] = { p: ap.pPrev, t: ap.tPrev }; });
            hh.saldo = a.saldoAntes || 0;
            a.anulado = true; a.anuladoFecha = new Date().toISOString();
        });
    } catch (e) { apErr(e, 'No se pudo anular'); }
};

// ---- Importar datos iniciales / iniciar año ----
window.apImportar = async () => {
    if (!confirm('¿Importar los aportes del Excel (año ' + AP_YEAR_INICIAL + ')? Se hace una sola vez.')) return;
    try {
        await apTx(AP_YEAR_INICIAL, (yd) => {
            if (yd.hermanos.length) throw apE('Ya hay datos del año ' + AP_YEAR_INICIAL + '.');
            yd.anio = AP_YEAR_INICIAL; yd.hermanos = JSON.parse(JSON.stringify(AP_INICIALES)); yd.abonos = [];
        });
        showAlert('Datos importados', 'Se cargaron los aportes de ' + AP_INICIALES.length + ' hermanos.');
    } catch (e) { apErr(e, 'No se pudo importar'); }
};
window.apIniciarAnio = async () => {
    const yn = apYearNow(), py = apPrevYear(); if (!py) return;
    if (!confirm('¿Iniciar el año ' + yn + '? Los saldos a favor pasan al nuevo año y los meses pendientes de ' + py + ' no se cobran.')) return;
    const prev = aportesYears[py];
    try {
        await apTx(yn, (yd, cfg) => {
            if (yd.hermanos.length) throw apE('Este año ya está iniciado.');
            const t = cfg.tarifa || 10000, ahora = new Date().toISOString();
            yd.anio = yn; yd.abonos = [];
            yd.hermanos = prev.hermanos.map((h, i) => {
                let saldo = h.saldo || 0, m = 0, aplicado = 0;
                const meses = Array.from({ length: 12 }, () => ({ p: 0, t: 0 }));
                while (saldo >= t && m < 12) { meses[m] = { p: t, t }; saldo -= t; aplicado += t; m++; }
                if (aplicado) yd.abonos.push({ id: 's' + Date.now().toString(36) + i, tipo: 'saldo', hid: h.id, nombre: h.nombre, fecha: ahora, monto: aplicado, meses: m, anulado: false });
                return { id: h.id, nombre: h.nombre, inicio: 0, meses, saldo };
            });
        });
        showAlert('Año ' + yn + ' iniciado', 'Se copiaron los hermanos y se aplicaron los saldos a favor.');
    } catch (e) { apErr(e, 'No se pudo iniciar el año'); }
};

// ---- Hermanos ----
function apRenderHermanos() {
    const cont = apEl('ap-her-list'), cur = apCur();
    apEl('ap-her-count').textContent = cur ? `${cur.hermanos.length} hermanos` : '';
    if (!cur) { cont.innerHTML = '<p class="text-sm text-slate-500 text-center py-4">Primero inicia el año o importa los datos (pestaña Registrar).</p>'; return; }
    cont.innerHTML = apSorted(cur.hermanos).map(h => {
        const u = apUltimo(h, apTarifa());
        return `<div class="flex items-center gap-2 py-3 border-b border-slate-100 last:border-0">
            <div class="flex-1 min-w-0"><div class="font-bold text-slate-800 truncate">${esc(h.nombre)}</div>
            <div class="text-xs text-slate-500">Empieza en ${MESES[h.inicio]} · Último pagado: ${u < 0 ? 'Ninguno' : MESES[u]}</div></div>
            <button onclick="apHerOpen('${h.id}')" class="text-slate-500 hover:text-orange-600 p-2" title="Editar"><i class="fa-solid fa-pen"></i></button>
            <button onclick="apHerDel('${h.id}')" class="text-red-400 hover:text-red-600 p-2" title="Eliminar"><i class="fa-solid fa-trash"></i></button></div>`;
    }).join('');
}
window.apHerOpen = (id) => {
    if (!apCur()) { showAlert('Falta iniciar el año', 'Primero inicia el año o importa los datos en la pestaña Registrar.', true); return; }
    apHerEditId = id || null;
    const h = id ? apGet(id) : null;
    apEl('ap-her-title').textContent = h ? 'Editar hermano' : 'Agregar hermano';
    apEl('ap-her-nombre').value = h ? h.nombre : '';
    apEl('ap-her-inicio').innerHTML = MESES.map((m, i) => `<option value="${i}">${m}</option>`).join('');
    apEl('ap-her-inicio').value = String(h ? h.inicio : new Date().getMonth());
    apEl('ap-her-modal').classList.add('open');
    setTimeout(() => apEl('ap-her-nombre').focus(), 50);
};
window.apHerClose = () => apEl('ap-her-modal').classList.remove('open');
window.apHerSave = async () => {
    const nombre = apEl('ap-her-nombre').value.trim().replace(/\s+/g, ' '), inicio = parseInt(apEl('ap-her-inicio').value, 10);
    if (!nombre) { showAlert('Falta el nombre', 'Escribe el nombre del hermano.', true); return; }
    await apBusy(apEl('ap-her-save'), apSpin, async () => {
        try {
            await apTx(apYearNow(), (yd) => {
                if (yd.hermanos.some(h => h.id !== apHerEditId && apNorm(h.nombre) === apNorm(nombre))) throw apE('Ya existe un hermano con ese nombre.');
                if (apHerEditId) {
                    const h = yd.hermanos.find(x => x.id === apHerEditId);
                    if (!h) throw apE('No se encontró al hermano.');
                    if (h.meses.some((m, i) => i < inicio && m.p > 0)) throw apE('Este hermano ya tiene aportes antes de ese mes. Elige un mes de inicio anterior.');
                    h.nombre = nombre; h.inicio = inicio;
                } else {
                    yd.hermanos.push({ id: 'h' + Date.now().toString(36), nombre, inicio, meses: Array.from({ length: 12 }, () => ({ p: 0, t: 0 })), saldo: 0 });
                }
            });
            window.apHerClose();
        } catch (e) { apErr(e, 'No se pudo guardar el hermano'); }
    });
};
window.apHerDel = async (id) => {
    const h = apGet(id); if (!h) return;
    if (!confirm('¿Eliminar a ' + h.nombre + '?')) return;
    try {
        await apTx(apYearNow(), (yd) => {
            const x = yd.hermanos.find(v => v.id === id); if (!x) return;
            if (apTotal(x) > 0 || yd.abonos.some(a => a.hid === id)) throw apE('Solo se pueden eliminar hermanos sin aportes ni movimientos registrados.');
            yd.hermanos = yd.hermanos.filter(v => v.id !== id);
        });
    } catch (e) { apErr(e, 'No se pudo eliminar'); }
};

// ---- Reporte general ----
function apRepData(y) {
    const yd = aportesYears[String(y)]; if (!yd) return null;
    const t = apTarifa();
    const filas = apSorted(yd.hermanos).map(h => { const u = apUltimo(h, t); return { nombre: h.nombre, ultimo: u < 0 ? 'Ninguno' : MESES[u], total: apTotal(h) }; });
    return { anio: y, filas, totalGeneral: filas.reduce((s, f) => s + f.total, 0), fecha: new Date().toISOString() };
}
function apRepYear() { return parseInt(apEl('ap-rep-year').value, 10) || apYearNow(); }
function apRenderReporte() {
    const ys = apYearsList(); if (!ys.includes(apYearNow())) ys.unshift(apYearNow());
    const sel = apEl('ap-rep-year'), prevVal = sel.value;
    sel.innerHTML = ys.map(y => `<option value="${y}">${y}</option>`).join('');
    sel.value = ys.map(String).includes(prevVal) ? prevVal : String(apYearNow());
    const modoRec = apRepModoActual === 'rec';
    apEl('ap-mode-her').className = 'flex-1 py-2 rounded-full text-sm font-bold ' + (modoRec ? 'text-orange-600' : 'bg-white text-orange-700 shadow');
    apEl('ap-mode-rec').className = 'flex-1 py-2 rounded-full text-sm font-bold ' + (modoRec ? 'bg-white text-orange-700 shadow' : 'text-orange-600');
    apEl('ap-rec-actions').style.display = modoRec ? '' : 'none';
    apEl('ap-rec-view').style.display = modoRec ? '' : 'none';
    apEl('ap-rep-table').style.display = modoRec ? 'none' : '';
    if (modoRec) { apEl('ap-rep-actions').style.display = 'none'; apRenderRecaudo(); return; }
    const d = apRepData(apRepYear()), box = apEl('ap-rep-table');
    apEl('ap-rep-actions').style.display = d ? '' : 'none';
    if (!d) { box.innerHTML = '<p class="text-sm text-slate-500 text-center py-6">No hay datos de este año.</p>'; return; }
    box.innerHTML = `<table class="w-full text-sm"><thead><tr class="bg-orange-100 text-orange-800 text-left"><th class="p-2 sm:p-3">Hermano</th><th class="p-2 sm:p-3">Último mes</th><th class="p-2 sm:p-3 text-right">Total ${d.anio}</th></tr></thead><tbody>
        ${d.filas.map((f, i) => `<tr class="${i % 2 ? 'bg-orange-50/50' : ''}"><td class="p-2 sm:p-3 font-semibold text-slate-800">${esc(f.nombre)}</td><td class="p-2 sm:p-3 text-slate-600">${esc(f.ultimo)}</td><td class="p-2 sm:p-3 text-right font-bold text-slate-800">${fmtMoney(f.total)}</td></tr>`).join('')}
        <tr class="bg-orange-100 font-extrabold text-orange-800"><td class="p-2 sm:p-3" colspan="2">Total general</td><td class="p-2 sm:p-3 text-right">${fmtMoney(d.totalGeneral)}</td></tr></tbody></table>`;
}
window.apRenderReporte = apRenderReporte;
window.apRepDownload = () => apBusy(apEl('ap-rep-dl'), '<i class="fa-solid fa-spinner fa-spin mr-1"></i> Generando...', async () => {
    const d = apRepData(apRepYear()); if (!d) return;
    try { const blob = await apBuildBlob(renderReportImage, d); triggerDownload(blob, `reporte-aportes-${d.anio}.png`); }
    catch (e) { console.error(e); showAlert('No se pudo generar la imagen', 'Inténtalo de nuevo.', true); }
});
window.apRepShare = () => apBusy(apEl('ap-rep-sh'), '<i class="fa-solid fa-spinner fa-spin mr-1"></i> Generando...', async () => {
    const d = apRepData(apRepYear()); if (!d) return;
    try { const blob = await apBuildBlob(renderReportImage, d); await apShareBlob(blob, `reporte-aportes-${d.anio}.png`, 'Reporte de aportes ' + d.anio); }
    catch (e) { console.error(e); showAlert('No se pudo generar la imagen', 'Inténtalo de nuevo.', true); }
});

// ---- Reporte por quien recibió el dinero (solo lectura; se ve únicamente con la sesión de administrador) ----
let apRepModoActual = 'her';
window.apRepModo = (m) => { apRepModoActual = m; apRenderReporte(); };
const apFechaImg = (iso) => new Date(iso).toLocaleString('es-CO', { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit', hour12: true });
function apRecData(y, filtro) {
    const yd = aportesYears[String(y)]; if (!yd) return null;
    const mapa = {};
    if (y === apYearNow()) (aportesCfg.receptores || []).forEach(r => { mapa[r] = []; });
    (yd.abonos || []).filter(a => a.tipo !== 'saldo').forEach(a => { (mapa[a.recibio] = mapa[a.recibio] || []).push(a); });
    const todos = Object.keys(mapa).sort((a, b) => a.localeCompare(b, 'es'));
    const nombres = (filtro && filtro !== 'all') ? todos.filter(n => n === filtro) : todos;
    const grupos = nombres.map(n => {
        const lista = mapa[n].slice().sort((a, b) => a.fecha < b.fecha ? -1 : 1);
        const validos = lista.filter(a => !a.anulado);
        return { nombre: n, total: validos.reduce((s, a) => s + a.monto, 0), n: validos.length, items: lista.map(a => ({ fecha: a.fecha, hermano: a.nombre, monto: a.monto, anulado: !!a.anulado, num: a.n })) };
    });
    return { anio: y, todos, grupos, totalGeneral: grupos.reduce((s, g) => s + g.total, 0), fecha: new Date().toISOString() };
}
function apRenderRecaudo() {
    const y = apRepYear(), fsel = apEl('ap-rec-filter'), prev = fsel.value;
    const all = apRecData(y, 'all'), body = apEl('ap-rec-body');
    apEl('ap-rec-actions').style.display = all ? '' : 'none';
    if (!all) { fsel.innerHTML = ''; body.innerHTML = '<p class="text-sm text-slate-500 text-center py-6">No hay datos de este año.</p>'; return; }
    fsel.innerHTML = '<option value="all">Todos</option>' + all.todos.map(n => `<option value="${esc(n)}">${esc(n)}</option>`).join('');
    fsel.value = (prev === 'all' || all.todos.includes(prev)) ? prev : 'all';
    const d = apRecData(y, fsel.value);
    const cards = d.grupos.map(g => `<div class="rounded-xl border border-orange-100 overflow-hidden bg-white">
        <div class="flex items-center justify-between gap-2 bg-orange-100 px-3 py-3">
            <div class="min-w-0"><div class="font-extrabold text-orange-800 truncate">${esc(g.nombre)}</div><div class="text-xs text-orange-700">${g.n} ${g.n === 1 ? 'abono' : 'abonos'}</div></div>
            <div class="text-xl font-extrabold text-orange-700 shrink-0">${fmtMoney(g.total)}</div>
        </div>
        ${g.items.length ? g.items.map((i, k) => `<div class="flex items-center justify-between gap-3 px-3 py-2.5 ${k % 2 ? 'bg-orange-50/50' : ''} ${i.anulado ? 'opacity-60' : ''}">
            <div class="min-w-0"><div class="font-semibold text-slate-800 truncate ${i.anulado ? 'line-through' : ''}">${esc(i.hermano)}</div><div class="text-xs text-slate-500">${esc(apFechaImg(i.fecha))}${i.anulado ? ' · <span class="font-bold text-red-600">ANULADO</span>' : ''}</div></div>
            <div class="font-extrabold text-slate-800 shrink-0 ${i.anulado ? 'line-through' : ''}">${fmtMoney(i.monto)}</div></div>`).join('') : '<p class="text-sm text-slate-500 px-3 py-3">Sin abonos registrados este año.</p>'}
    </div>`).join('');
    body.innerHTML = cards + `<div class="flex items-center justify-between rounded-xl bg-orange-200 text-orange-900 font-extrabold px-4 py-3"><span>Total ${d.grupos.length > 1 ? 'general' : 'recibido'}</span><span>${fmtMoney(d.totalGeneral)}</span></div>
        <p class="text-xs text-slate-500">Incluye solo los abonos registrados en esta aplicación (los anulados no se suman). Los aportes anteriores, cargados desde el Excel, no tienen registro de quién los recibió.</p>`;
}
function renderRecaudoImage(ctx, W, H, d) {
    const PAD = 40, innerW = W - PAD * 2;
    ctx.fillStyle = '#fff7ed'; ctx.fillRect(0, 0, W, H || 9000); ctx.textBaseline = 'alphabetic';
    let y = apHeader(ctx, W, PAD, `Recaudo por quien recibió · ${d.anio}`);
    const X1 = PAD + 28, X3 = W - PAD - 28, XD = PAD + innerW * 0.55;
    d.grupos.forEach(g => {
        const rows = g.items.filter(i => !i.anulado), headH = 90, rowH = 58, bodyH = rows.length ? rows.length * rowH : 56, cardH = headH + bodyH;
        ctx.fillStyle = '#ffffff'; rrPath(ctx, PAD, y, innerW, cardH, 24); ctx.fill();
        ctx.strokeStyle = '#fdba74'; ctx.lineWidth = 2; ctx.stroke();
        ctx.save(); rrPath(ctx, PAD, y, innerW, cardH, 24); ctx.clip();
        ctx.fillStyle = '#ffedd5'; ctx.fillRect(PAD, y, innerW, headH);
        ctx.textAlign = 'left'; ctx.fillStyle = '#9a3412'; ctx.font = `800 32px ${IMG_FONT}`; ctx.fillText(apFit(ctx, g.nombre, innerW * 0.55), X1, y + 42);
        ctx.fillStyle = '#c2410c'; ctx.font = `700 20px ${IMG_FONT}`; ctx.fillText(`${g.n} ${g.n === 1 ? 'abono' : 'abonos'}`, X1, y + 72);
        ctx.textAlign = 'right'; ctx.fillStyle = '#ea580c'; ctx.font = `800 40px ${IMG_FONT}`; ctx.fillText(fmtMoney(g.total), X3, y + 58);
        let ry = y + headH;
        if (!rows.length) { ctx.textAlign = 'left'; ctx.fillStyle = '#64748b'; ctx.font = `600 22px ${IMG_FONT}`; ctx.fillText('Sin abonos registrados este año', X1, ry + 36); }
        rows.forEach((i, k) => {
            if (k % 2) { ctx.fillStyle = '#fff7ed'; ctx.fillRect(PAD, ry, innerW, rowH); }
            ctx.textAlign = 'left'; ctx.fillStyle = '#1e293b'; ctx.font = `700 24px ${IMG_FONT}`; ctx.fillText(apFit(ctx, i.hermano, XD - X1 - 16), X1, ry + 37);
            ctx.fillStyle = '#64748b'; ctx.font = `600 20px ${IMG_FONT}`; ctx.fillText(apFit(ctx, apFechaImg(i.fecha), X3 - XD - 150), XD, ry + 37);
            ctx.textAlign = 'right'; ctx.fillStyle = '#1e293b'; ctx.font = `800 24px ${IMG_FONT}`; ctx.fillText(fmtMoney(i.monto), X3, ry + 37);
            ry += rowH;
        });
        ctx.restore();
        y += cardH + 24;
    });
    ctx.fillStyle = '#fed7aa'; rrPath(ctx, PAD, y, innerW, 76, 20); ctx.fill();
    ctx.fillStyle = '#9a3412'; ctx.font = `800 28px ${IMG_FONT}`; ctx.textAlign = 'left'; ctx.fillText(d.grupos.length > 1 ? 'TOTAL GENERAL' : 'TOTAL RECIBIDO', X1, y + 48);
    ctx.textAlign = 'right'; ctx.fillText(fmtMoney(d.totalGeneral), X3, y + 48);
    y += 76 + 30;
    ctx.textAlign = 'center'; ctx.fillStyle = '#9a3412'; ctx.font = `600 20px ${IMG_FONT}`; ctx.fillText('Generado el ' + apFechaTxt(d.fecha), W / 2, y + 10);
    return apFooter(ctx, W, y + 20);
}
const apRecNombreArchivo = (d, f) => `recaudo-aportes-${d.anio}${f && f !== 'all' ? '-' + apSlug(f) : ''}.png`;
window.apRecDownload = () => apBusy(apEl('ap-rec-dl'), '<i class="fa-solid fa-spinner fa-spin mr-1"></i> Generando...', async () => {
    const f = apEl('ap-rec-filter').value, d = apRecData(apRepYear(), f); if (!d) return;
    try { const blob = await apBuildBlob(renderRecaudoImage, d); triggerDownload(blob, apRecNombreArchivo(d, f)); }
    catch (e) { console.error(e); showAlert('No se pudo generar la imagen', 'Inténtalo de nuevo.', true); }
});
window.apRecShare = () => apBusy(apEl('ap-rec-sh'), '<i class="fa-solid fa-spinner fa-spin mr-1"></i> Generando...', async () => {
    const f = apEl('ap-rec-filter').value, d = apRecData(apRepYear(), f); if (!d) return;
    try { const blob = await apBuildBlob(renderRecaudoImage, d); await apShareBlob(blob, apRecNombreArchivo(d, f), 'Recaudo de aportes ' + d.anio); }
    catch (e) { console.error(e); showAlert('No se pudo generar la imagen', 'Inténtalo de nuevo.', true); }
});

// ---- Ajustes: tarifa y quienes reciben ----
function apRenderSettings() {
    apEl('ap-tarifa').value = String(apTarifa());
    apDraftRec = (aportesCfg.receptores || []).slice();
    apRenderRec();
}
function apRenderRec() {
    const c = apEl('ap-rec-list');
    c.innerHTML = apDraftRec.map((r, i) => `<div class="flex items-center gap-2"><input type="text" value="${esc(r)}" data-i="${i}" class="ap-rec-in flex-1 min-w-0 border border-slate-300 bg-white p-3 rounded-lg text-base focus:ring-2 focus:ring-orange-500 outline-none"><button onclick="apRecDel(${i})" class="text-red-400 hover:text-red-600 p-2"><i class="fa-solid fa-trash"></i></button></div>`).join('');
    c.querySelectorAll('.ap-rec-in').forEach(inp => inp.addEventListener('input', e => { apDraftRec[+e.target.dataset.i] = e.target.value; }));
}
window.apRecAdd = () => { apDraftRec.push(''); apRenderRec(); const ins = document.querySelectorAll('.ap-rec-in'); if (ins.length) ins[ins.length - 1].focus(); };
window.apRecDel = (i) => { apDraftRec.splice(i, 1); apRenderRec(); };
window.apGuardarRec = async () => {
    const lista = []; apDraftRec.forEach(r => { const t = String(r).trim().replace(/\s+/g, ' '); if (t && !lista.some(x => apNorm(x) === apNorm(t))) lista.push(t); });
    if (!lista.length) { showAlert('Falta al menos una persona', 'La lista de quienes reciben abonos no puede quedar vacía.', true); return; }
    await apBusy(apEl('ap-rec-btn'), apSpin, async () => {
        try { await apTx(null, (yd, cfg) => { cfg.receptores = lista; }); showAlert('Guardado', 'Lista de quienes reciben abonos actualizada.'); }
        catch (e) { apErr(e); }
    });
};
window.apGuardarTarifa = async () => {
    const t = apParseMonto(apEl('ap-tarifa').value);
    if (t < 1000) { showAlert('Tarifa no válida', 'Escribe la tarifa mensual en pesos (por ejemplo 10000).', true); return; }
    await apBusy(apEl('ap-tarifa-btn'), apSpin, async () => {
        try { await apTx(null, (yd, cfg) => { cfg.tarifa = t; }); showAlert('Tarifa actualizada', 'La nueva tarifa de ' + fmtMoney(t) + ' aplica a los abonos nuevos. Los meses ya pagados no cambian.'); }
        catch (e) { apErr(e); }
    });
};

// ---- Imágenes: certificado y reporte ----
function apFit(ctx, text, maxW) {
    let t = String(text || '');
    if (ctx.measureText(t).width <= maxW) return t;
    while (t.length > 1 && ctx.measureText(t + '…').width > maxW) t = t.slice(0, -1);
    return t + '…';
}
function apHeader(ctx, W, y, sub) {
    const PAD = 40, innerW = W - PAD * 2, headH = 200;
    const grad = ctx.createLinearGradient(PAD, 0, W - PAD, 0); grad.addColorStop(0, '#ea580c'); grad.addColorStop(1, '#f97316');
    ctx.textAlign = 'left'; ctx.fillStyle = grad; rrPath(ctx, PAD, y, innerW, headH, 28); ctx.fill();
    ctx.fillStyle = '#ffedd5'; ctx.font = `800 20px ${IMG_FONT}`; ctx.fillText('MMM BOSTON MEDELLÍN', PAD + 32, y + 52);
    ctx.fillStyle = '#ffffff'; ctx.font = `800 54px ${IMG_FONT}`; ctx.fillText('Comunicaciones', PAD + 32, y + 112);
    ctx.fillStyle = '#fff7ed'; ctx.font = `700 30px ${IMG_FONT}`; ctx.fillText(sub, PAD + 32, y + 160);
    return y + headH + 28;
}
function apFooter(ctx, W, y) {
    ctx.textAlign = 'center'; ctx.fillStyle = '#c2410c'; ctx.font = `700 20px ${IMG_FONT}`;
    ctx.fillText('Equipo de Comunicaciones · Haciéndolo todo con excelencia', W / 2, y + 22);
    ctx.textAlign = 'left';
    return y + 22 + 40;
}
function renderCertImage(ctx, W, H, d) {
    const PAD = 40, innerW = W - PAD * 2;
    ctx.fillStyle = '#fff7ed'; ctx.fillRect(0, 0, W, H || 4000); ctx.textBaseline = 'alphabetic';
    let y = apHeader(ctx, W, PAD, d.tipo === 'abono' ? `Comprobante de abono · N° ${String(d.n).padStart(4, '0')}` : 'Certificado de aportes');
    const mes = (i) => i < 0 ? null : `${MESES[i]} ${d.anio}`;
    const rows = [{ label: 'Hermano', value: d.nombre }];
    if (d.tipo === 'abono') {
        rows.push({ label: 'Valor abonado', value: fmtMoney(d.monto), big: true });
        rows.push({ label: 'Iba al día hasta', value: mes(d.antes) || 'Sin meses pagados' });
        rows.push({ label: 'Con este abono llegó hasta', value: mes(d.despues) || 'Aún sin un mes completo' });
        rows.push({ label: 'Meses cubiertos', value: d.cubiertos.length ? joinEs(d.cubiertos.map(i => MESES[i])) : 'Ninguno (queda como saldo a favor)' });
        if (d.saldo) rows.push({ label: 'Saldo a favor', value: fmtMoney(d.saldo) });
        rows.push({ label: `Total aportado en ${d.anio}`, value: fmtMoney(d.total) });
        rows.push({ label: 'Recibido por', value: d.recibio });
    } else {
        rows.push({ label: `Total aportado en ${d.anio}`, value: fmtMoney(d.total), big: true });
        rows.push({ label: 'Último mes pagado', value: mes(d.ultimo) || 'Ninguno' });
        if (d.saldo) rows.push({ label: 'Saldo a favor', value: fmtMoney(d.saldo) });
    }
    rows.push({ label: 'Fecha y hora', value: apFechaTxt(d.fecha) });
    const LX = PAD + 40, maxW = innerW - 80;
    const laid = rows.map(r => {
        const fs = r.big ? 54 : 30, lh = r.big ? 62 : 40;
        ctx.font = `800 ${fs}px ${IMG_FONT}`;
        const lines = wrapLines(ctx, r.value, maxW);
        return Object.assign({}, r, { fs, lh, lines, h: 28 + (r.big ? 58 : 40) + (lines.length - 1) * lh + 24 });
    });
    const cardH = 24 + laid.reduce((s, r) => s + r.h, 0) + 8;
    ctx.fillStyle = '#ffffff'; rrPath(ctx, PAD, y, innerW, cardH, 28); ctx.fill();
    ctx.strokeStyle = '#fdba74'; ctx.lineWidth = 2; ctx.stroke();
    let ry = y + 24;
    laid.forEach((r, i) => {
        if (i > 0) { ctx.strokeStyle = '#ffedd5'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(LX, ry); ctx.lineTo(W - PAD - 40, ry); ctx.stroke(); }
        ctx.fillStyle = '#c2410c'; ctx.font = `800 18px ${IMG_FONT}`; ctx.fillText(r.label.toUpperCase(), LX, ry + 28);
        ctx.fillStyle = r.big ? '#ea580c' : '#334155'; ctx.font = `800 ${r.fs}px ${IMG_FONT}`;
        r.lines.forEach((l, li) => ctx.fillText(l, LX, ry + 28 + (r.big ? 58 : 40) + li * r.lh));
        ry += r.h;
    });
    y += cardH + 36;
    if (d.anulado) {
        ctx.save(); ctx.translate(W / 2, y - cardH / 2); ctx.rotate(-0.25); ctx.globalAlpha = 0.28; ctx.fillStyle = '#dc2626'; ctx.textAlign = 'center'; ctx.font = `800 140px ${IMG_FONT}`; ctx.fillText('ANULADO', 0, 40); ctx.restore();
    }
    return apFooter(ctx, W, y);
}
function renderReportImage(ctx, W, H, d) {
    const PAD = 40, innerW = W - PAD * 2;
    ctx.fillStyle = '#fff7ed'; ctx.fillRect(0, 0, W, H || 6000); ctx.textBaseline = 'alphabetic';
    let y = apHeader(ctx, W, PAD, `Reporte general de aportes ${d.anio}`);
    const rowH = 60, headRow = 56, totalH = headRow + d.filas.length * rowH + 70;
    ctx.fillStyle = '#ffffff'; rrPath(ctx, PAD, y, innerW, totalH, 24); ctx.fill();
    ctx.strokeStyle = '#fdba74'; ctx.lineWidth = 2; ctx.stroke();
    ctx.save(); rrPath(ctx, PAD, y, innerW, totalH, 24); ctx.clip();
    const X1 = PAD + 28, X2 = PAD + innerW * 0.56, X3 = W - PAD - 28;
    ctx.fillStyle = '#ffedd5'; ctx.fillRect(PAD, y, innerW, headRow);
    ctx.fillStyle = '#c2410c'; ctx.font = `800 20px ${IMG_FONT}`; ctx.textAlign = 'left';
    ctx.fillText('HERMANO', X1, y + 36); ctx.fillText('ÚLTIMO MES', X2, y + 36);
    ctx.textAlign = 'right'; ctx.fillText('TOTAL ' + d.anio, X3, y + 36);
    let ry = y + headRow;
    d.filas.forEach((f, i) => {
        if (i % 2) { ctx.fillStyle = '#fff7ed'; ctx.fillRect(PAD, ry, innerW, rowH); }
        ctx.textAlign = 'left'; ctx.fillStyle = '#1e293b'; ctx.font = `700 25px ${IMG_FONT}`;
        ctx.fillText(apFit(ctx, f.nombre, X2 - X1 - 16), X1, ry + 39);
        ctx.fillStyle = '#475569'; ctx.font = `600 25px ${IMG_FONT}`; ctx.fillText(f.ultimo, X2, ry + 39);
        ctx.textAlign = 'right'; ctx.fillStyle = '#1e293b'; ctx.font = `800 25px ${IMG_FONT}`; ctx.fillText(fmtMoney(f.total), X3, ry + 39);
        ry += rowH;
    });
    ctx.fillStyle = '#fed7aa'; ctx.fillRect(PAD, ry, innerW, 70);
    ctx.fillStyle = '#9a3412'; ctx.font = `800 28px ${IMG_FONT}`; ctx.textAlign = 'left'; ctx.fillText('TOTAL GENERAL', X1, ry + 45);
    ctx.textAlign = 'right'; ctx.fillText(fmtMoney(d.totalGeneral), X3, ry + 45);
    ctx.restore();
    y += totalH + 30;
    ctx.textAlign = 'center'; ctx.fillStyle = '#9a3412'; ctx.font = `600 20px ${IMG_FONT}`; ctx.fillText('Generado el ' + apFechaTxt(d.fecha), W / 2, y + 10);
    return apFooter(ctx, W, y + 20);
}
async function apBuildBlob(renderFn, data) {
    try { await Promise.all([document.fonts.load('700 24px Nunito'), document.fonts.load('800 24px Nunito'), document.fonts.load('600 24px Nunito')]); } catch (e) {}
    const W = 1080, S = 2;
    const H = renderFn(document.createElement('canvas').getContext('2d'), W, 0, data);
    const c = document.createElement('canvas'); c.width = W * S; c.height = Math.ceil(H * S);
    const ctx = c.getContext('2d'); ctx.scale(S, S);
    renderFn(ctx, W, H, data);
    return await new Promise(res => c.toBlob(res, 'image/png'));
}
async function apShareBlob(blob, name, title) {
    try { await navigator.share({ files: [new File([blob], name, { type: 'image/png' })], title }); }
    catch (e) { if (e && e.name !== 'AbortError') triggerDownload(blob, name); }
}

// ---- Ventana del certificado ----
function apCertFileName() {
    const d = apCertData, f = new Date(d.fecha), p = (n) => String(n).padStart(2, '0');
    return `${d.tipo === 'abono' ? 'abono' : 'certificado'}-${apSlug(d.nombre)}-${f.getFullYear()}${p(f.getMonth() + 1)}${p(f.getDate())}.png`;
}
async function apShowCert(d) {
    apCertData = d; apCertBlob = null;
    apEl('ap-cert-title').textContent = d.tipo === 'abono' ? 'Abono registrado' : 'Certificado de aportes';
    apEl('ap-cert-img').classList.add('hidden'); apEl('ap-cert-loading').classList.remove('hidden');
    apEl('ap-cert-modal').classList.add('open'); document.body.classList.add('overflow-hidden');
    try {
        apCertBlob = await apBuildBlob(renderCertImage, d);
        if (apCertUrl) URL.revokeObjectURL(apCertUrl);
        apCertUrl = URL.createObjectURL(apCertBlob);
        apEl('ap-cert-img').src = apCertUrl;
        apEl('ap-cert-img').classList.remove('hidden'); apEl('ap-cert-loading').classList.add('hidden');
    } catch (e) { console.error(e); apEl('ap-cert-loading').textContent = 'No se pudo generar el certificado. Cierra e inténtalo de nuevo.'; }
}
window.apCertClose = () => { apEl('ap-cert-modal').classList.remove('open'); };
window.apCertDownload = () => { if (apCertBlob) triggerDownload(apCertBlob, apCertFileName()); };
window.apCertShare = () => { if (apCertBlob) apShareBlob(apCertBlob, apCertFileName(), 'Aportes · ' + apCertData.nombre); };
try {
    const probe = new File([new Blob(['x'])], 'p.png', { type: 'image/png' });
    if (navigator.canShare && navigator.canShare({ files: [probe] })) { apEl('ap-cert-share').classList.remove('hidden'); apEl('ap-rep-sh').classList.remove('hidden'); apEl('ap-rec-sh').classList.remove('hidden'); }
} catch (e) {}
apEl('ap-monto').addEventListener('input', apPreview);

// ================= PANEL ADMIN =================
// Estado temporal del panel (se confirma al guardar)
let draftEquipo = [];   // copia editable de los miembros
let draftSel = [];      // draftSel[rol][día] = '' | idMiembro | 'legacy:Nombre'
let draftProblemas = []; // copia editable de la lista de problemas
let draftEventos = [];   // copia editable de la lista de eventos

const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const roleNames = () => semanaInfo.roles.map(r => r.rol);

function populateAdminForm() {
    document.getElementById('cfg-titulo').value = semanaInfo.titulo;
    for(let i=0; i<3; i++) { document.getElementById(`cfg-dia-${i}`).value = semanaInfo.dias[i] || ''; }

    draftEquipo = JSON.parse(JSON.stringify(equipoInfo.miembros || []));

    // Selección actual: por id guardado, o por coincidencia de nombre (datos anteriores)
    draftSel = semanaInfo.roles.map(r => [0, 1, 2].map(i => {
        const savedId = r.ids && r.ids[i];
        if (savedId && draftEquipo.some(m => m.id === savedId)) return savedId;
        const name = (r.personas[i] || '').trim();
        if (!name) return '';
        const m = draftEquipo.find(m => m.nombre.trim().toLowerCase() === name.toLowerCase());
        return m ? m.id : 'legacy:' + name;
    }));

    draftProblemas = JSON.parse(JSON.stringify(problemasInfo));
    draftEventos = JSON.parse(JSON.stringify(semanaInfo.eventos || [])).sort((a, b) => (inicioEvento(a) || 0) - (inicioEvento(b) || 0));
    cargarCumpleConfig();
    renderEventosUI();
    renderEquipoUI();
    renderScheduleGrid();
    renderProblemasUI();

    document.getElementById('cfg-notas-container').innerHTML = '';
    semanaInfo.notas.forEach((n, nIdx) => appendCfgNoteUI(n.texto, n.conIcono, nIdx));
    actualizarEstadoCodigoInv();
}

// ---- Días de servicio y disponibilidad de cada miembro ----
const DIAS_SERVICIO = [{ k: 'martes', l: 'Martes' }, { k: 'jueves', l: 'Jueves' }, { k: 'domingo', l: 'Domingo' }];
const OTROS_DIAS = ['lunes', 'miercoles', 'viernes', 'sabado'];
const sinTildes = (t) => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
// Día de servicio de una columna de la programación según su nombre ("Martes 11", "Jueves"...).
// Si la columna está vacía se usa el orden Martes, Jueves, Domingo; si es otro día de la semana, no se filtra.
function diaDeColumna(dIdx) {
    const el = document.getElementById(`cfg-dia-${dIdx}`);
    const t = sinTildes(el ? el.value : '');
    const d = DIAS_SERVICIO.find(x => t.includes(x.k));
    if (d) return d;
    if (OTROS_DIAS.some(x => t.includes(x))) return null;
    return t.trim() ? null : (DIAS_SERVICIO[dIdx] || null);
}
// Miembros guardados antes de este cambio no tienen "dias": se consideran disponibles todos los días.
const diasDe = (m) => Array.isArray(m.dias) ? m.dias : DIAS_SERVICIO.map(d => d.k);
const disponible = (m, dIdx) => { const d = diaDeColumna(dIdx); return !d || diasDe(m).includes(d.k); };

// ---- Cumpleaños (fecha "MM-DD" en cada miembro; semana de lunes a domingo, hora de Colombia) ----
// (MESES ya está definido más abajo, en Aportes: 'Enero'…'Diciembre')
const DIAS_MES = [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
const cumpleValido = (c) => { const x = /^(\d{2})-(\d{2})$/.exec(c || ''); return !!x && +x[1] >= 1 && +x[1] <= 12 && +x[2] >= 1 && +x[2] <= DIAS_MES[+x[1] - 1]; };
const cumpleDe = (m) => cumpleValido(m.cumple) ? { m: +m.cumple.slice(0, 2), d: +m.cumple.slice(3) } : { m: 0, d: 0 };
const hoyColombia = () => new Date().toLocaleDateString('en-CA', { timeZone: 'America/Bogota' });
// Fechas "YYYY-MM-DD" con aritmética en UTC (sin problemas de horario)
const aUTC = (f) => Date.UTC(+f.slice(0, 4), +f.slice(5, 7) - 1, +f.slice(8, 10));
const deUTC = (ms) => new Date(ms).toISOString().slice(0, 10);
const sumarDias = (f, n) => deUTC(aUTC(f) + n * 86400000);
const lunesDe = (f) => sumarDias(f, -((new Date(aUTC(f)).getUTCDay() + 6) % 7));
const fechaLarga = (f, op = { weekday: 'long', day: 'numeric', month: 'long' }) => new Intl.DateTimeFormat('es-CO', { timeZone: 'UTC', ...op }).format(new Date(aUTC(f)));
// Quiénes cumplen años entre el lunes "desde" y el domingo siguiente. El 29 de febrero se celebra el 28 en años no bisiestos.
// Se incluyen también los miembros inactivos: siguen siendo parte del grupo.
function cumpleanosDeSemana(desde, miembros, dias = 7) {
    const out = [];
    for (let i = 0; i < dias; i++) {
        const f = sumarDias(desde, i), md = f.slice(5), anio = +f.slice(0, 4);
        const bisiesto = (anio % 4 === 0 && anio % 100 !== 0) || anio % 400 === 0;
        miembros.forEach(m => {
            if (!String(m.nombre || '').trim() || !cumpleValido(m.cumple)) return;
            if (m.cumple === md || (!bisiesto && m.cumple === '02-29' && md === '02-28')) out.push({ id: m.id, nombre: m.nombre.trim(), fecha: f });
        });
    }
    return out;
}
// Vista previa en Configurar (con los cambios de Equipo aún sin guardar)
function pintarPreviaCumple() {
    const box = document.getElementById('cfg-cumple-previa'); if (!box) return;
    const lista = cumpleanosAMostrar(draftEquipo), hoy = hoyColombia();
    const sinFecha = draftEquipo.filter(m => String(m.nombre || '').trim() && !cumpleValido(m.cumple)).length;
    box.innerHTML = `<p class="text-xs font-bold text-slate-600 mb-1">${esc(textoSemanaCumple())}</p>`
        + (lista.length
            ? '<p class="text-xs font-bold text-pink-700 uppercase mb-1">Se muestra al equipo:</p><ul class="space-y-1">' + lista.map(c =>
                `<li class="flex items-center gap-2 bg-pink-50 border border-pink-100 rounded-lg px-3 py-2 text-sm"><span>🎉</span><span class="flex-1"><strong>${esc(c.nombre)}</strong> — ${esc(fechaLarga(c.fecha))}${c.fecha === hoy ? ' <span class="text-[11px] font-extrabold uppercase bg-pink-600 text-white rounded-full px-2 py-0.5">¡Hoy!</span>' : ''}</span></li>`).join('') + '</ul>'
            : '<p class="text-sm text-slate-500"><i class="fa-regular fa-calendar-xmark mr-1"></i>Nadie del equipo cumple años en esta semana.</p>')
        + (sinFecha ? `<p class="text-xs text-amber-700 mt-2"><i class="fa-solid fa-circle-info mr-1"></i>${sinFecha} miembro(s) sin fecha de cumpleaños registrada (se agrega en Equipo).</p>` : '');
}
function cargarCumpleConfig() { pintarCumpleHoy(); }

// ---- Felicitación de cumpleaños de HOY (automática a las 11:00 a. m.; también manual con el botón) ----
const cumpleanerosHoy = () => cumpleanosDeSemana(hoyColombia(), draftEquipo, 1);
function pintarCumpleHoy() {
    const box = document.getElementById('cfg-cumple-hoy'); if (!box) return;
    const hoy = cumpleanerosHoy();
    pintarPreviaCumple();
    if (!hoy.length) { box.innerHTML = ''; return; }
    const nombres = joinEs(hoy.map(c => c.nombre));
    box.innerHTML = `<div class="mb-4 rounded-xl bg-gradient-to-r from-pink-600 to-orange-500 text-white p-3 flex flex-col sm:flex-row sm:items-center gap-2">
        <p class="flex-1 font-bold"><span class="text-xl mr-1">🎉</span>Hoy ${hoy.length > 1 ? 'cumplen' : 'cumple'} años: <span class="font-extrabold">${esc(nombres)}</span>
        <span class="block text-xs font-semibold text-pink-100">La felicitación se envía sola a todo el equipo a las 11:00 a. m.${pushVapid ? ' Si quieres, envíala ahora.' : ''}</span></p>
        ${pushVapid ? '<button type="button" id="cfg-cumple-felicitar" class="shrink-0 inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg bg-white text-pink-700 hover:bg-pink-50 font-extrabold text-sm"><i class="fa-solid fa-paper-plane"></i> Enviar felicitación ahora</button>' : ''}
    </div>`;
    const b = document.getElementById('cfg-cumple-felicitar');
    if (b) b.addEventListener('click', () => felicitarAhora(hoy, b));
}
async function felicitarAhora(cumpleaneros, btn) {
    const nombres = joinEs(cumpleaneros.map(c => c.nombre));
    if (!confirm(`¿Enviar ahora a todo el equipo la felicitación de cumpleaños de ${nombres}?`)) return;
    const u = auth && auth.currentUser;
    if (!u) { showAlert('Sesión requerida', 'Inicia sesión como administrador para enviar notificaciones.', true); return; }
    const orig = btn.innerHTML; btn.disabled = true; btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Enviando…';
    try {
        const r = await fetch('/api/notify', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + await u.getIdToken() },
            body: JSON.stringify({ tipo: 'cumple', miembros: cumpleaneros.map(c => ({ id: c.id, nombre: c.nombre })) })
        });
        const j = await r.json().catch(() => ({}));
        if (r.ok) showAlert('🎂 Felicitación enviada', j.enviados ? `Se envió la felicitación de ${nombres} a ${j.enviados} dispositivo(s). Ya no se enviará otra vez automáticamente hoy.` : 'Aún no hay dispositivos con las notificaciones activadas.');
        else showAlert('No se pudo enviar', j.error || ('Error ' + r.status), true);
    } catch (e) { showAlert('No se pudo enviar', 'Sin conexión con el servidor. Revisa tu internet e inténtalo de nuevo.', true); }
    finally { btn.disabled = false; btn.innerHTML = orig; }
}

// ---- Asignación automática ----
// Reglas obligatorias: activo, con la habilidad del rol, disponible ese día, una sola vez por día y máximo 2 días por semana.
// Regla preferente: quien sirvió 2 o más días la semana anterior, idealmente no repite 2 días esta semana.
// Además se reparte de forma pareja. Se prueban muchas combinaciones al azar y se queda la mejor.
// slots: [{ d }] · candidatos[i]: ids posibles para el slot i · previo: { id: días servidos la semana anterior }
function calcularAsignacion(slots, candidatos, previo, intentos = 600, rnd = Math.random) {
    const MAX_DIAS = 2;
    const nD = Math.max(0, ...slots.map(x => x.d)) + 1;
    let mejor = null;
    for (let it = 0; it < intentos; it++) {
        const orden = slots.map((_, i) => i).sort((a, b) => (candidatos[a].length - candidatos[b].length) || (rnd() - 0.5));
        const sel = slots.map(() => '');
        const usados = Array.from({ length: nD }, () => new Set());
        const cuenta = {};
        for (const i of orden) {
            const d = slots[i].d;
            const ops = candidatos[i].filter(id => !usados[d].has(id) && (cuenta[id] || 0) < MAX_DIAS);
            if (!ops.length) continue;
            let elegido = '', menor = Infinity;
            for (const id of ops) {
                const c = cuenta[id] || 0, p = previo[id] || 0;
                const costo = c * 10 + (p >= 2 && c >= 1 ? 40 : 0) + p * 3 + rnd() * 8;
                if (costo < menor) { menor = costo; elegido = id; }
            }
            sel[i] = elegido; usados[d].add(elegido); cuenta[elegido] = (cuenta[elegido] || 0) + 1;
        }
        const vacios = sel.filter(x => !x).length;
        const excepciones = Object.keys(cuenta).filter(id => cuenta[id] >= 2 && (previo[id] || 0) >= 2);
        const puntaje = vacios * 1000 + excepciones.length * 100
            + Object.values(cuenta).reduce((t, c) => t + c * c, 0) * 5
            + Object.keys(cuenta).reduce((t, id) => t + cuenta[id] * (previo[id] || 0), 0);
        if (!mejor || puntaje < mejor.puntaje) mejor = { sel, puntaje, vacios, excepciones, cuenta };
    }
    return mejor || { sel: [], vacios: 0, excepciones: [], cuenta: {}, puntaje: 0 };
}
// Días servidos por cada miembro en una semana guardada ({ id: número de días })
function diasServidos(semana, miembros) {
    const porDia = {};
    ((semana && semana.roles) || []).forEach(r => (r.personas || []).forEach((nombre, d) => {
        let id = r.ids && r.ids[d];
        if (!id && String(nombre || '').trim()) { const m = miembros.find(x => x.nombre.trim().toLowerCase() === String(nombre).trim().toLowerCase()); id = m && m.id; }
        if (id) (porDia[id] = porDia[id] || new Set()).add(d);
    }));
    return Object.fromEntries(Object.entries(porDia).map(([id, set]) => [id, set.size]));
}
window.asignarAutomaticamente = () => {
    const hayAlgo = draftSel.some(row => row.some(Boolean));
    if (hayAlgo && !confirm('Se reemplazarán los participantes que ya están en la programación. ¿Continuar?')) return;
    // Semana anterior: si cambiaste el título, es la que está guardada; si no, la copia guardada de la semana previa.
    const guardada = dbRaw.semana || semanaInfo || {};
    const titulo = document.getElementById('cfg-titulo').value.trim();
    const esNueva = titulo && titulo !== String(guardada.titulo || '').trim();
    const anterior = esNueva ? guardada : (guardada.anterior || null);
    const previo = anterior ? diasServidos(anterior, draftEquipo) : {};

    const slots = [], candidatos = [];
    semanaInfo.roles.forEach((r, rIdx) => [0, 1, 2].forEach(d => {
        slots.push({ r: rIdx, d });
        candidatos.push(draftEquipo.filter(m => m.nombre.trim() && m.activo && m.skills.includes(r.rol) && disponible(m, d)).map(m => m.id));
    }));
    const res = calcularAsignacion(slots, candidatos, previo);
    slots.forEach((x, i) => { draftSel[x.r][x.d] = res.sel[i] || ''; });
    renderScheduleGrid();

    const nombre = (id) => (draftEquipo.find(m => m.id === id) || {}).nombre || id;
    const diaN = (d) => document.getElementById(`cfg-dia-${d}`).value.trim() || ('Día ' + (d + 1));
    let msg = `Se llenaron ${slots.length - res.vacios} de ${slots.length} puestos.`;
    if (res.vacios) {
        const faltan = slots.map((x, i) => res.sel[i] ? null : `${semanaInfo.roles[x.r].rol} – ${diaN(x.d)}`).filter(Boolean);
        msg += `\n\n⚠ Sin nadie disponible: ${faltan.join(', ')}. Revisa las habilidades y los días de cada miembro en Equipo, o asígnalo a mano.`;
    }
    if (res.excepciones.length) msg += `\n\n⚠ Por disponibilidad, repiten 2 días como la semana anterior: ${res.excepciones.map(nombre).join(', ')}.`;
    msg += anterior
        ? `\n\nSemana anterior usada para comparar: «${String(anterior.titulo || 'sin título').trim()}».`
        : '\n\nNo hay una semana anterior registrada para comparar. Consejo: cambia primero el título a la nueva semana y luego usa este botón.';
    msg += '\n\nRevisa y ajusta lo que necesites; nada se guarda hasta que toques «Guardar Cambios».';
    showAlert(res.vacios ? 'Programación llenada (incompleta)' : 'Programación llenada', msg, !!res.vacios);
};

// ---- Listas desplegables de la programación ----
function optionsFor(rIdx, dIdx) {
    const role = semanaInfo.roles[rIdx].rol;
    const current = draftSel[rIdx][dIdx];
    // Miembros ya asignados en OTRO rol ese mismo día
    const taken = new Set(draftSel.filter((_, ri) => ri !== rIdx).map(row => row[dIdx]).filter(Boolean));
    let html = `<option value="">— Vacío —</option>`;
    let hasCurrent = current === '';
    draftEquipo
        .filter(m => m.nombre.trim() && m.activo && m.skills.includes(role) && disponible(m, dIdx) && !taken.has(m.id))
        .sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'))
        .forEach(m => {
            if (m.id === current) hasCurrent = true;
            html += `<option value="${esc(m.id)}" ${m.id === current ? 'selected' : ''}>${esc(m.nombre)}</option>`;
        });
    if (!hasCurrent) {
        // Mantener visible la selección actual aunque ya no cumpla (no se pierde sin avisar)
        let label;
        if (current.startsWith('legacy:')) label = current.slice(7) + ' (no registrado en el equipo)';
        else {
            const m = draftEquipo.find(x => x.id === current);
            label = m ? m.nombre + (!m.activo ? ' (inactivo)' : !m.skills.includes(role) ? ' (sin habilidad de ' + role + ')'
                : !disponible(m, dIdx) ? ' (no puede servir el ' + diaDeColumna(dIdx).l.toLowerCase() + ')' : ' (ya asignado en otro rol)') : '';
        }
        if (label) html += `<option value="${esc(current)}" selected>⚠ ${esc(label)}</option>`;
    }
    return html;
}

function renderScheduleGrid() {
    const tbody = document.getElementById('cfg-roles-body');
    tbody.innerHTML = '';
    semanaInfo.roles.forEach((r, rIdx) => {
        const tr = document.createElement('tr');
        let cells = `<td class="py-2 font-semibold text-slate-700 whitespace-nowrap"><i class="fa-solid ${r.icono} text-slate-400 mr-2 w-4"></i> ${esc(r.rol)}</td>`;
        for (let i = 0; i < 3; i++) {
            cells += `<td class="py-2 px-1"><select data-r="${rIdx}" data-d="${i}" class="cfg-select w-full border border-slate-300 bg-white p-1.5 rounded text-sm focus:ring-1 focus:ring-orange-500 outline-none">${optionsFor(rIdx, i)}</select></td>`;
        }
        tr.innerHTML = cells;
        tbody.appendChild(tr);
    });

    // Vista móvil: una tarjeta por día con un selector por rol, apilados en vertical
    const cards = document.getElementById('cfg-roles-cards');
    let mhtml = '';
    for (let i = 0; i < 3; i++) {
        const dayVal = document.getElementById(`cfg-dia-${i}`).value;
        mhtml += `<div class="border border-slate-200 rounded-xl overflow-hidden bg-slate-50">
            <div class="bg-orange-100 px-3 py-2 flex items-center gap-2">
                <i class="fa-regular fa-calendar text-orange-600"></i>
                <input type="text" data-d="${i}" value="${esc(dayVal)}" placeholder="Día ${i + 1}" class="cfg-dia-m flex-1 min-w-0 border border-orange-200 bg-white p-2 rounded text-base font-bold text-orange-800 outline-none focus:ring-2 focus:ring-orange-500">
            </div>
            <div class="p-3 space-y-3">`;
        semanaInfo.roles.forEach((r, rIdx) => {
            mhtml += `<div>
                <label class="block text-xs font-bold text-slate-500 uppercase mb-1"><i class="fa-solid ${r.icono} text-slate-400 mr-1"></i> ${esc(r.rol)}</label>
                <select data-r="${rIdx}" data-d="${i}" class="cfg-select w-full border border-slate-300 bg-white p-3 rounded-lg text-base focus:ring-2 focus:ring-orange-500 outline-none">${optionsFor(rIdx, i)}</select>
            </div>`;
        });
        mhtml += `</div></div>`;
    }
    cards.innerHTML = mhtml;

    document.querySelectorAll('#admin-pane-prog .cfg-select').forEach(sel => sel.addEventListener('change', () => {
        draftSel[+sel.dataset.r][+sel.dataset.d] = sel.value;
        renderScheduleGrid();
    }));
}

// Mantener sincronizados los nombres de día entre la vista PC (encabezado de tabla) y la vista móvil
document.getElementById('cfg-roles-cards').addEventListener('input', e => {
    if (e.target.classList.contains('cfg-dia-m')) document.getElementById(`cfg-dia-${e.target.dataset.d}`).value = e.target.value;
});
// Al terminar de escribir el nombre de un día se recalculan las listas (según quién puede servir ese día)
document.getElementById('cfg-roles-cards').addEventListener('change', e => { if (e.target.classList.contains('cfg-dia-m')) renderScheduleGrid(); });
[0, 1, 2].forEach(i => document.getElementById(`cfg-dia-${i}`).addEventListener('change', () => renderScheduleGrid()));
[0, 1, 2].forEach(i => document.getElementById(`cfg-dia-${i}`).addEventListener('input', e => {
    const m = document.querySelector(`.cfg-dia-m[data-d="${i}"]`);
    if (m) m.value = e.target.value;
}));

// ---- Sección Equipo ----
function renderEquipoUI() {
    const cont = document.getElementById('cfg-equipo-container');
    document.getElementById('cfg-equipo-empty').classList.toggle('hidden', draftEquipo.length > 0);
    cont.innerHTML = draftEquipo.map((m, idx) => `
        <div class="rounded-xl border ${m.activo ? 'border-slate-200 bg-white' : 'border-slate-200 bg-slate-100 opacity-75'} p-3" data-m="${idx}">
            <div class="flex flex-wrap items-center gap-3">
                <input type="text" value="${esc(m.nombre)}" placeholder="Nombre del miembro" class="m-name flex-1 min-w-[180px] border border-slate-300 p-2 rounded text-sm font-semibold focus:ring-1 focus:ring-orange-500 outline-none">
                <label class="flex items-center gap-2 text-sm font-bold ${m.activo ? 'text-emerald-700' : 'text-slate-500'} cursor-pointer">
                    <input type="checkbox" class="m-active w-4 h-4 accent-emerald-600" ${m.activo ? 'checked' : ''}> ${m.activo ? 'Activo' : 'Inactivo'}
                </label>
                <button class="m-del text-red-400 hover:text-red-600 p-2" title="Eliminar miembro"><i class="fa-solid fa-trash"></i></button>
            </div>
            <div class="flex flex-wrap gap-x-4 gap-y-1 mt-3">
                <span class="text-xs font-bold text-slate-500 uppercase self-center">Habilidades:</span>
                ${roleNames().map(rn => `<label class="flex items-center gap-1.5 text-sm text-slate-700 cursor-pointer"><input type="checkbox" class="m-skill w-4 h-4 accent-orange-500" value="${esc(rn)}" ${m.skills.includes(rn) ? 'checked' : ''}> ${esc(rn)}</label>`).join('')}
            </div>
            <div class="flex flex-wrap gap-x-4 gap-y-1 mt-2">
                <span class="text-xs font-bold text-slate-500 uppercase self-center">Puede servir:</span>
                ${DIAS_SERVICIO.map(d => `<label class="flex items-center gap-1.5 text-sm text-slate-700 cursor-pointer"><input type="checkbox" class="m-dia w-4 h-4 accent-sky-600" value="${d.k}" ${diasDe(m).includes(d.k) ? 'checked' : ''}> ${d.l}</label>`).join('')}
                ${diasDe(m).length === 0 ? '<span class="text-xs font-bold text-amber-600 self-center"><i class="fa-solid fa-triangle-exclamation mr-1"></i>No aparecerá en ningún día</span>' : ''}
            </div>
            <div class="flex flex-wrap items-center gap-2 mt-2">
                <span class="text-xs font-bold text-slate-500 uppercase">🎂 Cumpleaños:</span>
                <select class="m-cumple-dia border border-slate-300 bg-white p-1.5 rounded text-sm" aria-label="Día de cumpleaños"><option value="">Día</option>${Array.from({ length: 31 }, (_, i) => i + 1).map(d => `<option value="${d}" ${cumpleDe(m).d === d ? 'selected' : ''}>${d}</option>`).join('')}</select>
                <select class="m-cumple-mes border border-slate-300 bg-white p-1.5 rounded text-sm" aria-label="Mes de cumpleaños"><option value="">Mes</option>${MESES.map((n, i) => `<option value="${i + 1}" ${cumpleDe(m).m === i + 1 ? 'selected' : ''}>${n}</option>`).join('')}</select>
                ${m.cumple ? '<button type="button" class="m-cumple-quitar text-xs font-bold text-slate-400 hover:text-red-500" title="Quitar cumpleaños"><i class="fa-solid fa-xmark"></i> Quitar</button>' : ''}
                ${cumpleanosDeSemana(hoyColombia(), [m], 1).length ? `<span class="text-[11px] font-extrabold uppercase bg-pink-600 text-white rounded-full px-2 py-0.5">🎉 ¡Hoy!</span>${pushVapid ? '<button type="button" class="m-felicitar text-xs font-bold px-2.5 py-1 rounded-lg bg-pink-50 border border-pink-200 text-pink-700 hover:bg-pink-100"><i class="fa-solid fa-paper-plane mr-1"></i>Felicitar ahora</button>' : ''}` : ''}
            </div>
        </div>`).join('');

    cont.querySelectorAll('[data-m]').forEach(card => {
        const idx = +card.dataset.m, m = draftEquipo[idx];
        card.querySelector('.m-name').addEventListener('input', e => { m.nombre = e.target.value; renderScheduleGrid(); });
        card.querySelector('.m-active').addEventListener('change', e => { m.activo = e.target.checked; renderEquipoUI(); renderScheduleGrid(); });
        card.querySelectorAll('.m-skill').forEach(cb => cb.addEventListener('change', () => {
            m.skills = [...card.querySelectorAll('.m-skill')].filter(x => x.checked).map(x => x.value);
            renderScheduleGrid();
        }));
        card.querySelectorAll('.m-dia').forEach(cb => cb.addEventListener('change', () => {
            m.dias = [...card.querySelectorAll('.m-dia')].filter(x => x.checked).map(x => x.value);
            renderEquipoUI(); renderScheduleGrid();
        }));
        const cDia = card.querySelector('.m-cumple-dia'), cMes = card.querySelector('.m-cumple-mes');
        const cambioCumple = () => {
            const d = +cDia.value, mm = +cMes.value;
            if (d && mm && d > DIAS_MES[mm - 1]) { cDia.value = String(DIAS_MES[mm - 1]); }
            const dd = +cDia.value;
            const esHoy = () => cumpleanosDeSemana(hoyColombia(), [m], 1).length > 0;
            const antes = [!!m.cumple, esHoy()].join();
            m.cumple = dd && mm ? `${String(mm).padStart(2, '0')}-${String(dd).padStart(2, '0')}` : '';
            // Solo se redibuja si cambia algo visible (botón Quitar o etiqueta ¡Hoy!), para no perder un mes elegido sin día
            if (antes !== [!!m.cumple, esHoy()].join()) renderEquipoUI();
            pintarCumpleHoy();
        };
        cDia.addEventListener('change', cambioCumple); cMes.addEventListener('change', cambioCumple);
        const cQuitar = card.querySelector('.m-cumple-quitar');
        if (cQuitar) cQuitar.addEventListener('click', () => { m.cumple = ''; renderEquipoUI(); pintarCumpleHoy(); });
        const cFel = card.querySelector('.m-felicitar');
        if (cFel) cFel.addEventListener('click', () => felicitarAhora([{ id: m.id, nombre: m.nombre.trim() }], cFel));
        card.querySelector('.m-del').addEventListener('click', () => {
            if (!confirm('¿Eliminar a ' + (m.nombre || 'este miembro') + ' del equipo? También se quitará de la programación.')) return;
            draftSel = draftSel.map(row => row.map(v => v === m.id ? '' : v));
            draftEquipo.splice(idx, 1);
            renderEquipoUI(); renderScheduleGrid();
        });
    });
}

// ---- Sección Problemas ----
function renderProblemasUI() {
    const cont = document.getElementById('cfg-problemas-container');
    document.getElementById('cfg-problemas-empty').classList.toggle('hidden', draftProblemas.length > 0);
    const ta = 'w-full border border-slate-300 p-2 rounded text-base sm:text-sm focus:ring-1 focus:ring-orange-500 outline-none';
    cont.innerHTML = draftProblemas.map((p, idx) => `
        <div class="rounded-xl border border-slate-200 bg-slate-50 p-3 space-y-2" data-p="${idx}">
            <div class="flex items-start gap-2">
                <div class="flex-1 min-w-0">
                    <label class="block text-xs font-bold text-slate-500 uppercase mb-1">Problema</label>
                    <input type="text" value="${esc(p.problema)}" placeholder="Ej. No hay audio en YouTube" class="p-titulo ${ta} font-semibold bg-white">
                </div>
                <button class="p-del text-red-400 hover:text-red-600 p-2 mt-5" title="Eliminar problema"><i class="fa-solid fa-trash"></i></button>
            </div>
            <div>
                <label class="block text-xs font-bold text-slate-500 uppercase mb-1">Posibles causas</label>
                <textarea rows="3" class="p-causas ${ta} bg-white">${esc(p.causas)}</textarea>
            </div>
            <div>
                <label class="block text-xs font-bold text-slate-500 uppercase mb-1">Qué revisar</label>
                <textarea rows="4" class="p-revisar ${ta} bg-white">${esc(p.revisar)}</textarea>
            </div>
        </div>`).join('');

    cont.querySelectorAll('[data-p]').forEach(card => {
        const idx = +card.dataset.p, p = draftProblemas[idx];
        card.querySelector('.p-titulo').addEventListener('input', e => { p.problema = e.target.value; });
        card.querySelector('.p-causas').addEventListener('input', e => { p.causas = e.target.value; });
        card.querySelector('.p-revisar').addEventListener('input', e => { p.revisar = e.target.value; });
        card.querySelector('.p-del').addEventListener('click', () => {
            if (!confirm('¿Eliminar «' + (p.problema || 'este problema') + '» de la lista?')) return;
            draftProblemas.splice(idx, 1);
            renderProblemasUI();
        });
    });
}

window.addEvento = () => {
    draftEventos.push({ id: 'e' + Date.now().toString(36) + Math.floor(Math.random() * 1000), titulo: '', fecha: '', hora: '', descripcion: '' });
    renderEventosUI();
    const inputs = document.querySelectorAll('#cfg-eventos-container .ev-titulo');
    if (inputs.length) { const last = inputs[inputs.length - 1]; last.focus(); last.scrollIntoView({ block: 'center', behavior: 'smooth' }); }
};
function renderEventosUI() {
    const cont = document.getElementById('cfg-eventos-container');
    document.getElementById('cfg-eventos-empty').classList.toggle('hidden', draftEventos.length > 0);
    const inp = 'w-full border border-slate-300 p-2 rounded text-base sm:text-sm focus:ring-1 focus:ring-orange-500 outline-none bg-white';
    cont.innerHTML = draftEventos.map((e, idx) => {
        const t = inicioEvento(e), pasado = Number.isFinite(t) && t < Date.now();
        return `
        <div class="rounded-xl border ${pasado ? 'border-slate-200 bg-slate-100 opacity-70' : 'border-orange-200 bg-orange-50/50'} p-3 space-y-2" data-ev="${idx}">
            <div class="flex items-start gap-2">
                <div class="flex-1 min-w-0">
                    <label class="block text-xs font-bold text-slate-500 uppercase mb-1">Evento ${pasado ? '<span class="ml-1 normal-case text-slate-400">(ya pasó)</span>' : ''}</label>
                    <input type="text" value="${esc(e.titulo)}" maxlength="80" placeholder="Ej. Reunión de oración del equipo" class="ev-titulo ${inp} font-semibold">
                </div>
                <button class="ev-del text-red-400 hover:text-red-600 p-2 mt-5" title="Eliminar evento"><i class="fa-solid fa-trash"></i></button>
            </div>
            <div class="grid grid-cols-2 gap-2">
                <div><label class="block text-xs font-bold text-slate-500 uppercase mb-1">Fecha</label><input type="date" value="${esc(e.fecha)}" class="ev-fecha ${inp}"></div>
                <div><label class="block text-xs font-bold text-slate-500 uppercase mb-1">Hora</label><input type="time" value="${esc(e.hora)}" class="ev-hora ${inp}"></div>
            </div>
            <div>
                <label class="block text-xs font-bold text-slate-500 uppercase mb-1">Detalles (opcional)</label>
                <textarea rows="2" maxlength="300" placeholder="Lugar, qué llevar, etc." class="ev-desc ${inp}">${esc(e.descripcion)}</textarea>
            </div>
            ${pushVapid && !pasado ? `<button type="button" class="ev-enviar w-full sm:w-auto inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg border-2 border-orange-300 bg-white text-orange-700 hover:bg-orange-50 font-bold text-sm transition-colors"><i class="fa-solid fa-paper-plane"></i> Enviar notificación ahora</button>` : ''}
        </div>`; }).join('');
    cont.querySelectorAll('[data-ev]').forEach(card => {
        const idx = +card.dataset.ev, e = draftEventos[idx];
        card.querySelector('.ev-titulo').addEventListener('input', ev => { e.titulo = ev.target.value; });
        card.querySelector('.ev-fecha').addEventListener('input', ev => { e.fecha = ev.target.value; });
        card.querySelector('.ev-hora').addEventListener('input', ev => { e.hora = ev.target.value; });
        card.querySelector('.ev-desc').addEventListener('input', ev => { e.descripcion = ev.target.value; });
        const btnEnviar = card.querySelector('.ev-enviar');
        if (btnEnviar) btnEnviar.addEventListener('click', () => enviarAvisoEvento(e, btnEnviar));
        card.querySelector('.ev-del').addEventListener('click', () => {
            if (!confirm('¿Eliminar el evento «' + (e.titulo || 'sin nombre') + '»?')) return;
            draftEventos.splice(idx, 1);
            renderEventosUI();
        });
    });
}

function appendCfgNoteUI(texto, conIcono, idx) {
    const container = document.getElementById('cfg-notas-container');
    const div = document.createElement('div');
    div.className = "flex items-start gap-3 bg-slate-100 p-3 rounded border border-slate-200 cfg-note-row";
    div.innerHTML = `<div class="flex flex-col gap-1 items-center justify-center mt-1"><label class="text-[10px] font-bold text-slate-500 uppercase">Ícono</label><input type="checkbox" class="cfg-note-icon w-4 h-4 accent-orange-500" ${conIcono ? 'checked' : ''}></div><textarea class="cfg-note-text w-full flex-grow border border-slate-300 p-2 rounded text-sm min-h-[60px] outline-none focus:ring-1 focus:ring-orange-500">${esc(texto)}</textarea><button onclick="this.parentElement.remove()" class="text-red-400 hover:text-red-600 p-2"><i class="fa-solid fa-trash"></i></button>`;
    container.appendChild(div);
}

async function saveConfig() {
    // --- Validar equipo ---
    const nombres = draftEquipo.map(m => m.nombre.trim());
    if (nombres.some(n => !n)) { window.adminTab('equipo'); showAlert('Falta un nombre', 'Hay miembros del equipo sin nombre. Escríbelo o elimina la fila.', true); return; }
    const lower = nombres.map(n => n.toLowerCase());
    const dup = lower.find((n, i) => lower.indexOf(n) !== i);
    if (dup) { window.adminTab('equipo'); showAlert('Nombre repetido', 'Hay dos miembros con el mismo nombre. Diferéncialos (por ejemplo, con el apellido).', true); return; }

    const validRoles = roleNames();
    const miembros = draftEquipo.map(m => ({
        id: m.id, nombre: m.nombre.trim(), activo: !!m.activo, skills: m.skills.filter(s => validRoles.includes(s)),
        dias: DIAS_SERVICIO.map(d => d.k).filter(k => diasDe(m).includes(k)),
        cumple: cumpleValido(m.cumple) ? m.cumple : ''
    }));
    const nameOf = (id) => (miembros.find(m => m.id === id) || {}).nombre || '';

    // --- Armar programación ---
    const nuevaSemana = {
        titulo: document.getElementById('cfg-titulo').value,
        dias: [0, 1, 2].map(i => document.getElementById(`cfg-dia-${i}`).value),
        roles: semanaInfo.roles.map((r, rIdx) => ({
            rol: r.rol, icono: r.icono,
            personas: draftSel[rIdx].map(v => v.startsWith('legacy:') ? v.slice(7) : (v ? nameOf(v) : '')),
            ids: draftSel[rIdx].map(v => (v && !v.startsWith('legacy:')) ? v : '')
        })),
        notas: []
    };
    document.querySelectorAll('.cfg-note-row').forEach(row => {
        const texto = row.querySelector('.cfg-note-text').value.trim();
        if(texto) nuevaSemana.notas.push({ conIcono: row.querySelector('.cfg-note-icon').checked, texto });
    });
    // --- Problemas: se descartan filas totalmente vacías ---
    const problemas = draftProblemas
        .map(p => ({ id: p.id, problema: (p.problema || '').trim(), causas: (p.causas || '').trim(), revisar: (p.revisar || '').trim() }))
        .filter(p => p.problema || p.causas || p.revisar);
    if (problemas.some(p => !p.problema)) { window.adminTab('problemas'); showAlert('Falta el título de un problema', 'Hay un problema sin título. Escríbelo o elimina esa tarjeta.', true); return; }

    // --- Eventos: se descartan filas vacías y los que pasaron hace más de 30 días ---
    const eventos = draftEventos
        .map(e => ({ id: e.id, titulo: (e.titulo || '').trim(), fecha: e.fecha || '', hora: e.hora || '', descripcion: (e.descripcion || '').trim() }))
        .filter(e => e.titulo || e.fecha || e.hora || e.descripcion);
    const evMal = eventos.find(e => !e.titulo || !Number.isFinite(inicioEvento(e)));
    if (evMal) { window.adminTab('eventos'); showAlert('Falta información de un evento', 'Cada evento necesita nombre, fecha y hora' + (evMal.titulo ? ' (revisa «' + evMal.titulo + '»)' : '') + '. Complétalo o elimínalo.', true); return; }
    nuevaSemana.eventos = eventos
        .filter(e => inicioEvento(e) > Date.now() - 30 * 24 * 3600 * 1000)
        .sort((a, b) => inicioEvento(a) - inicioEvento(b));

    // Al empezar una semana nueva (cambia el título) se guarda una copia de la semana que se reemplaza,
    // para que la asignación automática pueda compararse con ella.
    const semGuardada = dbRaw.semana || semanaInfo || {};
    if (String(nuevaSemana.titulo || '').trim() !== String(semGuardada.titulo || '').trim() && Array.isArray(semGuardada.roles)) {
        nuevaSemana.anterior = { titulo: semGuardada.titulo || '', dias: semGuardada.dias || [], roles: semGuardada.roles.map(r => ({ rol: r.rol, personas: r.personas || [], ids: r.ids || [] })) };
    } else if (semGuardada.anterior) nuevaSemana.anterior = semGuardada.anterior;

    // Los problemas se guardan junto con el equipo (mismo documento), así no hace falta cambiar las reglas de Firestore
    const nuevoEquipo = { miembros, problemas };

    const saveLocal = () => {
        localStorage.setItem(STORAGE_KEY_SEMANA, JSON.stringify(nuevaSemana));
        localStorage.setItem(STORAGE_KEY_EQUIPO, JSON.stringify({ miembros }));
        localStorage.setItem(STORAGE_KEY_PROBLEMAS, JSON.stringify(problemas));
    };

    const usaDb = !!(db && auth);
    const prevS = dbRaw.semana || {};
    const cambioSemana = stable({ titulo: prevS.titulo, dias: prevS.dias, roles: prevS.roles, notas: prevS.notas })
        !== stable({ titulo: nuevaSemana.titulo, dias: nuevaSemana.dias, roles: nuevaSemana.roles, notas: nuevaSemana.notas });   // los eventos tienen sus propios recordatorios
    const avisar = cambioSemana && !!pushVapid && !!(document.getElementById('cfg-notificar') || {}).checked;
    const cambioProblemas = stable(problemas) !== (adminBaseline && adminBaseline.problemas);
    if (usaDb) {
        if (!currentUser || !adminBaseline) { showAlert('Sesión requerida', 'Inicia sesión como administrador y abre Configurar de nuevo para guardar.', true); return; }
        if (await hayVersionNueva()) {
            showAlert('Hay una versión nueva de la app', 'Para no borrar datos con una copia desactualizada, la app se va a recargar ahora. Tus cambios de esta ventana NO se guardaron: vuelve a abrir Configurar y haz los cambios de nuevo.', true);
            setTimeout(() => location.reload(), 4000);
            return;
        }
        try {
            const refS = doc(db, 'artifacts', appId, 'public', 'data', 'config', 'semana');
            const refE = doc(db, 'artifacts', appId, 'public', 'data', 'config', 'equipo');
            await runTransaction(db, async (tx) => {
                const sS = await tx.get(refS), sE = await tx.get(refE);
                const curS = sS.exists() ? sS.data() : null, curE = sE.exists() ? sE.data() : null;
                // Si lo guardado en la nube ya no coincide con lo que se cargó al abrir esta ventana, no se escribe nada
                if (stable(curS) !== adminBaseline.semana || stable(curE) !== adminBaseline.equipo) { const err = new Error('conflicto'); err.conflicto = true; throw err; }
                // Se conservan los datos de cada miembro que esta versión de la app no maneje (por ejemplo, campos nuevos)
                const actuales = new Map(((curE && curE.miembros) || []).map(x => [x.id, x]));
                const dataE = { miembros: miembros.map(m => ({ ...(actuales.get(m.id) || {}), ...m })) };
                if (cambioProblemas) dataE.problemas = problemas;   // la lista de problemas solo se toca si la editaste
                tx.set(refS, nuevaSemana, { merge: true });
                tx.set(refE, dataE, { merge: true });
            });
            showAlert('¡Configuración Guardada!', 'Guardado en la nube. Se actualizará para todo el equipo en vivo.');
            if (avisar) notificarProgramacion(nuevaSemana.titulo);
        } catch (e) {
            console.error(e);
            if (e && e.conflicto) { showAlert('Los datos cambiaron', 'Alguien modificó la programación o el equipo mientras tenías esta ventana abierta. No se guardó nada para no pisar sus cambios. Cierra, vuelve a abrir Configurar y repite tus cambios.', true); return; }
            if (e && e.code === 'permission-denied') { showAlert('Sin permiso para guardar', 'Tu sesión no tiene permiso de escritura. Verifica que iniciaste sesión con la cuenta de administrador y que las reglas de Firestore incluyan tu correo.', true); return; }
            showAlert('No se pudo guardar', 'No hay conexión con la base de datos. No se guardó nada. Revisa tu internet e inténtalo de nuevo.', true);
            return;
        }
    } else {
        saveLocal();
        showAlert('Guardado Local', 'Sin base de datos, los cambios solo se guardaron en tu dispositivo.', true);
    }
    semanaInfo = nuevaSemana; equipoInfo = { miembros }; if (!usaDb || cambioProblemas) problemasInfo = problemas;
    window.closeAdminModal();
    renderWeekly();
    renderProblemas();
}

function showAlert(title, msg, isError = false) {
    document.getElementById('alert-title').innerText = title;
    document.getElementById('alert-msg').innerText = msg;
    const ic = document.getElementById('alert-icon');
    ic.className = 'w-16 h-16 rounded-full flex items-center justify-center text-3xl mx-auto mb-4 ' + (isError ? 'bg-amber-100 text-amber-500' : 'bg-emerald-100 text-emerald-500');
    ic.innerHTML = isError ? '<i class="fa-solid fa-triangle-exclamation"></i>' : '<i class="fa-solid fa-check"></i>';
    document.getElementById('alert-modal').classList.add('open');
}

// ================= TABS Y SWIPE =================
const tabsOrder = ['inicio', 'camaras', 'textos', 'transmision', 'sonido', 'esquema', 'checklist', 'problemas', 'inventario', 'evaluacion'];
function handleOpenTab(tabId) {
    document.querySelectorAll('.tab-content').forEach(el => el.classList.remove('active'));
    document.querySelectorAll('.tab-btn').forEach(btn => {
        btn.classList.remove('active', 'text-orange-600', 'border-orange-500', 'text-emerald-700', 'border-emerald-500');
        btn.dataset.target === 'evaluacion' ? btn.classList.add('text-emerald-600', 'border-transparent') : btn.classList.add('text-slate-500', 'border-transparent');
    });

    document.getElementById(tabId).classList.add('active');
    const activeBtn = document.querySelector(`.tab-btn[data-target="${tabId}"]`);
    if(activeBtn) {
        if(tabId === 'evaluacion') { activeBtn.classList.remove('text-emerald-600', 'border-transparent'); activeBtn.classList.add('active', 'text-emerald-700', 'border-emerald-500'); }
        else { activeBtn.classList.remove('text-slate-500', 'border-transparent'); activeBtn.classList.add('active', 'text-orange-600', 'border-orange-500'); }
        activeBtn.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'center' });
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
    // Menú inferior y hoja "Más" (móvil)
    const BN_MAIN = ['inicio', 'camaras', 'checklist', 'problemas'];
    document.querySelectorAll('.bn-btn').forEach(b => {
        const t = b.dataset.target;
        b.classList.toggle('active', t === 'more' ? !BN_MAIN.includes(tabId) : t === tabId);
    });
    document.querySelectorAll('.more-tile').forEach(b => b.classList.toggle('active', b.dataset.target === tabId));
}
window.openMore = () => { document.getElementById('more-sheet').classList.add('open'); document.body.classList.add('overflow-hidden'); };
window.closeMore = () => { document.getElementById('more-sheet').classList.remove('open'); document.body.classList.remove('overflow-hidden'); };

let touchstartX = 0, touchstartY = 0, touchendX = 0, touchendY = 0, swipeBlocked = false;
// Si el dedo empieza sobre algo que se desplaza de lado (tablas, listas) o un campo de texto, no se cambia de pestaña
function startsInsideHScroll(el) {
    while (el && el !== document.body) {
        if (el.nodeType === 1) {
            if (el.matches('input, textarea, select')) return true;
            const ox = getComputedStyle(el).overflowX;
            if ((ox === 'auto' || ox === 'scroll') && el.scrollWidth > el.clientWidth + 1) return true;
        }
        el = el.parentElement;
    }
    return false;
}
document.getElementById('swipe-area').addEventListener('touchstart', e => { swipeBlocked = startsInsideHScroll(e.target); touchstartX = e.changedTouches[0].screenX; touchstartY = e.changedTouches[0].screenY; }, { passive: true });
document.getElementById('swipe-area').addEventListener('touchend', e => { touchendX = e.changedTouches[0].screenX; touchendY = e.changedTouches[0].screenY; if (!swipeBlocked) handleGesture(); }, { passive: true });

function handleGesture() {
    const diffX = touchendX - touchstartX, diffY = Math.abs(touchendY - touchstartY);
    if (Math.abs(diffX) > 60 && Math.abs(diffX) > diffY) {
        const currentActive = document.querySelector('.tab-content.active');
        if(!currentActive) return;
        const idx = tabsOrder.indexOf(currentActive.id);
        if (diffX < 0 && idx < tabsOrder.length - 1) handleOpenTab(tabsOrder[idx + 1]);
        else if (diffX > 0 && idx > 0) handleOpenTab(tabsOrder[idx - 1]);
    }
}

// ================= PROBLEMAS (render + buscador) =================
function renderProblemas() {
    const body = document.getElementById('problem-rows');
    body.innerHTML = problemasInfo.map(p => `<tr><td data-label="Problema"><strong>${esc(p.problema)}</strong></td><td data-label="Posibles causas">${esc(p.causas)}</td><td data-label="Qué revisar">${esc(p.revisar)}</td></tr>`).join('');
    document.getElementById('problem-none').classList.toggle('hidden', problemasInfo.length > 0);
    document.getElementById('problem-empty').classList.add('hidden');
    filterProblemas();
}
function filterProblemas() {
    const q = document.getElementById('problem-search').value.trim().toLowerCase();
    let visibles = 0;
    document.querySelectorAll('#problem-rows tr').forEach(tr => {
        const show = !q || tr.innerText.toLowerCase().includes(q);
        tr.style.display = show ? '' : 'none';
        if (show) visibles++;
    });
    document.getElementById('problem-empty').classList.toggle('hidden', visibles > 0 || problemasInfo.length === 0);
}
document.getElementById('problem-search').addEventListener('input', filterProblemas);
renderProblemas();

// ================= CHECKLIST =================
// Cada item: [id, texto]


function renderChecklist() {
    const wrap = document.getElementById('check-sections');
    wrap.innerHTML = CHECK_DATA.map(sec => `
        <section data-section="${sec.id}" class="bg-white rounded-2xl border border-orange-100 shadow-sm overflow-hidden">
            <div class="${sec.head} text-white px-6 py-3 font-bold text-xl flex items-center justify-between gap-2">
                <span class="flex items-center gap-2"><i class="fa-solid ${sec.icon}"></i> ${sec.title}</span>
                <span class="text-sm font-semibold" data-section-text="${sec.id}">0 de 0 (0%)</span>
            </div>
            <div class="w-full ${sec.track} h-2"><div data-section-bar="${sec.id}" class="${sec.bar} h-2 transition-all" style="width:0%"></div></div>
            <div class="grid lg:grid-cols-3 gap-6 p-5">
                ${COLS.map(col => `
                <div>
                    <h3 class="font-bold ${col.cls} mb-2"><i class="${col.icon} mr-2"></i>${col.label}</h3>
                    ${sec[col.key].map(([cid, txt]) => `<label class="check-item"><input type="checkbox" data-check="${cid}"><span class="text-sm text-slate-700">${txt}</span></label>`).join('')}
                </div>`).join('')}
            </div>
        </section>`).join('');

    // Filtros
    const filters = document.getElementById('check-filters');
    const mk = (id, label) => `<button class="chip ${id === 'all' ? 'on' : ''}" data-filter="${id}">${label}</button>`;
    filters.insertAdjacentHTML('beforeend', mk('all', 'Todos') + CHECK_DATA.map(s => mk(s.id, s.title.split(' ')[0])).join(''));
    const fsel = document.getElementById('check-filter-select');
    fsel.innerHTML = '<option value="all">Todos</option>' + CHECK_DATA.map(s => `<option value="${s.id}">${s.title}</option>`).join('');
    const applyCheckFilter = (f) => {
        filters.querySelectorAll('.chip').forEach(c => c.classList.toggle('on', c.dataset.filter === f));
        fsel.value = f;
        document.querySelectorAll('[data-section]').forEach(sec => { sec.style.display = (f === 'all' || sec.dataset.section === f) ? '' : 'none'; });
    };
    filters.querySelectorAll('.chip').forEach(chip => chip.addEventListener('click', () => applyCheckFilter(chip.dataset.filter)));
    fsel.addEventListener('change', () => applyCheckFilter(fsel.value));
}

const STORAGE_KEY_CHECK = 'comunicaciones-checklist-v4';
function loadChecks() { try { return JSON.parse(localStorage.getItem(STORAGE_KEY_CHECK)) || {}; } catch(e) { return {}; } }
function saveChecks(s) { try { localStorage.setItem(STORAGE_KEY_CHECK, JSON.stringify(s)); } catch(e){} }

function updateChecklistProgress() {
    const boxes = document.querySelectorAll('input[data-check]');
    const done = [...boxes].filter(b => b.checked).length;
    const pct = boxes.length ? Math.round((done / boxes.length) * 100) : 0;
    document.getElementById('check-progress-text').innerText = `${done} de ${boxes.length} (${pct}%)`;
    document.getElementById('check-progress-bar').style.width = pct + '%';

    document.querySelectorAll('[data-section]').forEach(sec => {
        const id = sec.dataset.section, sb = sec.querySelectorAll('input[data-check]');
        const sd = [...sb].filter(b => b.checked).length, sp = sb.length ? Math.round((sd / sb.length) * 100) : 0;
        sec.querySelector(`[data-section-text="${id}"]`).innerText = `${sd} de ${sb.length} (${sp}%)`;
        sec.querySelector(`[data-section-bar="${id}"]`).style.width = sp + '%';
    });
}

renderChecklist();
const state = loadChecks();
document.querySelectorAll('input[data-check]').forEach(box => {
    box.checked = !!state[box.dataset.check];
    box.addEventListener('change', () => { const s = loadChecks(); s[box.dataset.check] = box.checked; saveChecks(s); updateChecklistProgress(); });
});
updateChecklistProgress();

function handleResetChecklist() {
    if (!confirm('¿Reiniciar todo el checklist?')) return;
    document.querySelectorAll('input[data-check]').forEach(b => b.checked = false); saveChecks({}); updateChecklistProgress();
}

// ================= QUIZ (EVALUACIÓN) =================

let currentQuestion = 0, score = 0, wrongTopics = new Set(), moduleStats = {};
const STORAGE_KEY_QUIZ = 'comunicaciones-quiz-last';

function showLastQuiz() {
    document.getElementById('quiz-count').innerText = quizData.length;
    try {
        const last = JSON.parse(localStorage.getItem(STORAGE_KEY_QUIZ));
        if (last) document.getElementById('quiz-last').innerText = `Tu último resultado: ${last.score} de ${last.total} (${last.date})`;
    } catch(e) {}
}

function handleStartQuiz() {
    currentQuestion = 0; score = 0; wrongTopics.clear(); moduleStats = {};
    document.getElementById('quiz-intro').classList.add('hidden'); document.getElementById('quiz-results').classList.add('hidden'); document.getElementById('quiz-question-area').classList.remove('hidden');
    loadQuestion();
}

function loadQuestion() {
    document.getElementById('next-btn').classList.add('hidden');
    const exp = document.getElementById('quiz-explanation'); exp.classList.add('hidden'); exp.innerHTML = '';
    const q = quizData[currentQuestion];
    document.getElementById('quiz-progress').innerText = `Pregunta ${currentQuestion + 1} de ${quizData.length}`;
    document.getElementById('quiz-bar').style.width = (currentQuestion / quizData.length * 100) + '%';
    document.getElementById('quiz-topic-badge').innerText = q.moduleName;
    document.getElementById('question-text').innerText = q.question;

    const optsContainer = document.getElementById('options-container');
    optsContainer.innerHTML = '';
    q.options.forEach((opt, index) => {
        const btn = document.createElement('button');
        btn.className = 'w-full text-left p-4 rounded-xl border-2 border-slate-200 hover:border-orange-400 hover:bg-orange-50 transition-all font-semibold text-slate-700 option-btn';
        btn.innerText = opt;
        btn.onclick = () => window.selectOption(index, btn);
        optsContainer.appendChild(btn);
    });
}

function handleSelectOption(selectedIndex, btnElement) {
    if(!document.getElementById('next-btn').classList.contains('hidden')) return;
    const q = quizData[currentQuestion], allBtns = document.querySelectorAll('.option-btn');
    allBtns.forEach(b => { b.classList.remove('hover:border-orange-400', 'hover:bg-orange-50'); b.classList.add('opacity-50', 'cursor-not-allowed'); });

    const stat = moduleStats[q.topic] || (moduleStats[q.topic] = { name: q.moduleName, ok: 0, total: 0 });
    stat.total++;
    const exp = document.getElementById('quiz-explanation');

    if(selectedIndex === q.answer) {
        btnElement.classList.remove('border-slate-200', 'opacity-50');
        btnElement.classList.add('border-emerald-500', 'bg-emerald-50', 'text-emerald-800', 'opacity-100');
        btnElement.innerHTML += ' <i class="fa-solid fa-circle-check float-right text-xl text-emerald-500"></i>';
        score++; stat.ok++;
        exp.className = 'mt-5 rounded-xl border p-4 text-sm bg-emerald-50 border-emerald-200 text-emerald-900';
        exp.innerHTML = `<strong>¡Correcto!</strong> ${q.why}`;
    } else {
        btnElement.classList.remove('border-slate-200', 'opacity-50');
        btnElement.classList.add('border-red-500', 'bg-red-50', 'text-red-800', 'opacity-100');
        btnElement.innerHTML += ' <i class="fa-solid fa-circle-xmark float-right text-xl text-red-500"></i>';
        allBtns[q.answer].classList.remove('border-slate-200', 'opacity-50');
        allBtns[q.answer].classList.add('border-emerald-500', 'bg-emerald-50', 'opacity-100');
        wrongTopics.add(JSON.stringify({id: q.topic, name: q.moduleName}));
        exp.className = 'mt-5 rounded-xl border p-4 text-sm bg-amber-50 border-amber-200 text-amber-900';
        exp.innerHTML = `<strong>No es esa.</strong> ${q.why}`;
    }
    exp.classList.remove('hidden');
    const nb = document.getElementById('next-btn');
    nb.innerHTML = currentQuestion === quizData.length - 1 ? 'Ver resultados <i class="fa-solid fa-flag-checkered ml-2"></i>' : 'Siguiente <i class="fa-solid fa-arrow-right ml-2"></i>';
    nb.classList.remove('hidden');
}

function handleNextQuestion() {
    currentQuestion++;
    currentQuestion < quizData.length ? loadQuestion() : showResults();
}

function showResults() {
    document.getElementById('quiz-question-area').classList.add('hidden'); document.getElementById('quiz-results').classList.remove('hidden');
    const pct = Math.round((score / quizData.length) * 100);
    document.getElementById('score-text').innerText = `${score} / ${quizData.length} (${pct}%)`;
    try { localStorage.setItem(STORAGE_KEY_QUIZ, JSON.stringify({ score, total: quizData.length, date: new Date().toLocaleDateString('es-CO') })); } catch(e) {}

    const icon = document.getElementById('result-icon'), title = document.getElementById('result-title');
    if(pct === 100) {
        icon.className = 'w-24 h-24 mx-auto rounded-full flex items-center justify-center text-5xl mb-6 bg-emerald-100 text-emerald-500'; icon.innerHTML = '<i class="fa-solid fa-trophy"></i>';
        title.innerText = '¡Excelente Trabajo!'; title.className = 'text-3xl font-bold mb-2 text-emerald-600';
    } else if (pct >= 70) {
        icon.className = 'w-24 h-24 mx-auto rounded-full flex items-center justify-center text-5xl mb-6 bg-orange-100 text-orange-500'; icon.innerHTML = '<i class="fa-solid fa-thumbs-up"></i>';
        title.innerText = '¡Muy Bien!'; title.className = 'text-3xl font-bold mb-2 text-orange-600';
    } else {
        icon.className = 'w-24 h-24 mx-auto rounded-full flex items-center justify-center text-5xl mb-6 bg-red-100 text-red-500'; icon.innerHTML = '<i class="fa-solid fa-triangle-exclamation"></i>';
        title.innerText = 'Hay oportunidad de mejora'; title.className = 'text-3xl font-bold mb-2 text-red-600';
    }

    // Puntaje por módulo
    document.getElementById('module-scores').innerHTML = Object.values(moduleStats).map(s => {
        const p = Math.round(s.ok / s.total * 100);
        const color = p === 100 ? 'bg-emerald-500' : p >= 60 ? 'bg-orange-500' : 'bg-red-500';
        return `<div class="bg-slate-50 border border-slate-200 rounded-lg p-3"><div class="flex justify-between text-sm font-bold text-slate-700 mb-1"><span>${s.name}</span><span>${s.ok}/${s.total}</span></div><div class="w-full bg-slate-200 rounded-full h-2"><div class="${color} h-2 rounded-full" style="width:${p}%"></div></div></div>`;
    }).join('');

    const recBox = document.getElementById('recommendations-box'), recList = document.getElementById('recommendations-list');
    recList.innerHTML = '';
    if(wrongTopics.size > 0) {
        recBox.classList.remove('hidden');
        Array.from(wrongTopics).map(t => JSON.parse(t)).forEach(topic => {
            const li = document.createElement('li');
            li.innerHTML = `<button onclick="window.openTab('${topic.id}')" class="underline hover:text-orange-900 transition-colors">Repasar módulo de ${topic.name}</button>`;
            recList.appendChild(li);
        });
    } else { recBox.classList.add('hidden'); }
}

function handleResetQuiz() { document.getElementById('quiz-results').classList.add('hidden'); document.getElementById('quiz-intro').classList.remove('hidden'); showLastQuiz(); }

showLastQuiz();

// ================= INVENTARIO DE EQUIPOS =================
// Todos ven el inventario en vivo (config/inventario). Los cambios pasan por /api/inventario:
// el administrador con su sesión y los miembros (solo para reportar) con el código del grupo.
const INV_CATEGORIAS = [
    { n: 'Cámaras', p: 'CAM', i: 'fa-video' }, { n: 'Audio / Micrófonos', p: 'MIC', i: 'fa-microphone' },
    { n: 'Cómputo', p: 'PC', i: 'fa-desktop' }, { n: 'Energía / Plantas', p: 'ENE', i: 'fa-plug' },
    { n: 'Cables', p: 'CAB', i: 'fa-ethernet' }, { n: 'Iluminación', p: 'LUZ', i: 'fa-lightbulb' },
    { n: 'Accesorios', p: 'ACC', i: 'fa-toolbox' }, { n: 'Otros', p: 'OTR', i: 'fa-box' }
];
const INV_ESTADOS = {
    bueno: { l: 'Bueno', i: 'fa-circle-check', badge: 'bg-emerald-100 text-emerald-700', chip: 'bg-emerald-50 text-emerald-800', borde: 'border-emerald-200' },
    novedad: { l: 'Con novedad', i: 'fa-triangle-exclamation', badge: 'bg-amber-100 text-amber-700', chip: 'bg-amber-50 text-amber-800', borde: 'border-amber-300' },
    malo: { l: 'Malo', i: 'fa-circle-xmark', badge: 'bg-red-100 text-red-700', chip: 'bg-red-50 text-red-800', borde: 'border-red-300' }
};
let inventario = { equipos: [], reportes: [] }, invEstadoCarga = 'cargando', invFiltroEstado = '';
let invEditando = null, invReportando = null, invResolviendo = null, invCodigoAuto = '';
let invVista = (() => { try { return localStorage.getItem('inv_vista') === 'lista' ? 'lista' : 'tarjetas'; } catch (e) { return 'tarjetas'; } })();
const invAbiertos = new Set();   // filas desplegadas en la vista lista
function normalizarInventario(d) {
    return { equipos: Array.isArray(d && d.equipos) ? d.equipos : [], reportes: Array.isArray(d && d.reportes) ? d.reportes : [] };
}
const esAdminInv = () => !!(currentUser || (auth && auth.currentUser));
const catDe = (n) => INV_CATEGORIAS.find(c => c.n === n) || INV_CATEGORIAS[INV_CATEGORIAS.length - 1];
const fechaCorta = (iso) => { if (!iso) return ''; const [y, m, d] = iso.split('-'); return `${d}/${m}/${y}`; };
const fechaHora = (ms) => new Intl.DateTimeFormat('es-CO', { timeZone: 'America/Bogota', day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' }).format(new Date(ms)).replace(/\s+/g, ' ');
window.cerrarModalInv = (id) => { document.getElementById(id).classList.remove('open'); document.body.classList.remove('overflow-hidden'); };
const abrirModalInv = (id) => { document.getElementById(id).classList.add('open'); document.body.classList.add('overflow-hidden'); };

async function apiInventario(accion, datos = {}, conSesion = false) {
    const headers = { 'Content-Type': 'application/json' };
    if (conSesion) {
        const u = auth && auth.currentUser;
        if (!u) throw new Error('Inicia sesión como administrador.');
        headers.Authorization = 'Bearer ' + await u.getIdToken();
    }
    let r;
    try { r = await fetch('/api/inventario', { method: 'POST', headers, body: JSON.stringify({ accion, ...datos }) }); }
    catch (e) { throw new Error('Sin conexión con el servidor. Revisa tu internet e inténtalo de nuevo.'); }
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(j.error || ('Error ' + r.status));
    return j;
}
async function conBoton(btn, fn) {
    const orig = btn.innerHTML; btn.disabled = true; btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin mr-2"></i>Un momento…';
    try { return await fn(); } finally { btn.disabled = false; btn.innerHTML = orig; }
}

window.loginInventario = () => {
    if (!auth || !db) { showAlert('No disponible', 'La administración del inventario necesita la conexión con Firebase.', true); return; }
    if (esAdminInv()) { renderInventario(); return; }
    pendingAfterLogin = 'inventario';
    document.getElementById('admin-pass-input').value = '';
    document.getElementById('admin-pass-error').classList.add('hidden');
    document.getElementById('password-modal').classList.add('open');
    document.getElementById('admin-email-input').focus();
};

function equiposFiltrados() {
    const q = sinTildes(document.getElementById('inv-buscar').value.trim());
    const fe = invFiltroEstado || document.getElementById('inv-f-estado').value;
    const fc = document.getElementById('inv-f-categoria').value, fu = document.getElementById('inv-f-uso').value;
    return inventario.equipos.filter(e => {
        if (fe && e.estado !== fe) return false;
        if (fc && (e.categoria || 'Otros') !== fc) return false;
        if (fu && !!e.enUso !== (fu === 'si')) return false;
        if (q && !sinTildes([e.codigo, e.nombre, e.marca, e.referencia, e.serie, e.ubicacion, e.categoria, e.observaciones].join(' ')).includes(q)) return false;
        return true;
    }).sort((a, b) => {
        const orden = { malo: 0, novedad: 1, bueno: 2 };
        return (orden[a.estado] - orden[b.estado]) || String(a.codigo || a.nombre).localeCompare(String(b.codigo || b.nombre), 'es', { numeric: true });
    });
}

function renderInventario() {
    const lista = document.getElementById('inv-lista'); if (!lista) return;
    const admin = esAdminInv();
    document.getElementById('inv-admin-bar').classList.toggle('hidden', !admin);
    document.getElementById('inv-login-btn').classList.toggle('hidden', admin);

    // Resumen (los recuadros también sirven de filtro)
    const eqs = inventario.equipos;
    const cuenta = (f) => eqs.filter(f).length;
    const chips = [
        { k: '', l: 'Equipos', n: eqs.length, c: 'bg-white text-slate-800 border-slate-200', i: 'fa-boxes-stacked' },
        { k: 'bueno', l: 'Bueno', n: cuenta(e => e.estado === 'bueno'), c: INV_ESTADOS.bueno.chip, i: INV_ESTADOS.bueno.i },
        { k: 'novedad', l: 'Con novedad', n: cuenta(e => e.estado === 'novedad'), c: INV_ESTADOS.novedad.chip, i: INV_ESTADOS.novedad.i },
        { k: 'malo', l: 'Malo', n: cuenta(e => e.estado === 'malo'), c: INV_ESTADOS.malo.chip, i: INV_ESTADOS.malo.i },
        { k: 'uso', l: 'En uso', n: cuenta(e => e.enUso), c: 'bg-sky-50 text-sky-800', i: 'fa-plug-circle-check' }
    ];
    const fuso = document.getElementById('inv-f-uso').value;
    document.getElementById('inv-resumen').innerHTML = chips.map((c, idx) => `<button type="button" data-chip="${c.k}" class="inv-chip ${c.c} ${idx === 0 ? 'col-span-2 sm:col-span-1' : ''} ${(c.k === 'uso' ? fuso === 'si' : (c.k && invFiltroEstado === c.k)) ? 'sel' : ''}">
        <div class="text-xs font-bold opacity-80"><i class="fa-solid ${c.i} mr-1"></i>${c.l}</div><div class="text-2xl font-extrabold leading-tight">${c.n}</div></button>`).join('');
    document.querySelectorAll('#inv-resumen [data-chip]').forEach(b => b.addEventListener('click', () => {
        const k = b.dataset.chip;
        if (k === 'uso') { const f = document.getElementById('inv-f-uso'); f.value = f.value === 'si' ? '' : 'si'; }
        else if (!k) { invFiltroEstado = ''; ['inv-f-estado', 'inv-f-categoria', 'inv-f-uso'].forEach(id => document.getElementById(id).value = ''); document.getElementById('inv-buscar').value = ''; }
        else { invFiltroEstado = invFiltroEstado === k ? '' : k; document.getElementById('inv-f-estado').value = invFiltroEstado; }
        renderInventario();
    }));

    // Categorías presentes para el filtro
    const selCat = document.getElementById('inv-f-categoria'), catActual = selCat.value;
    const cats = [...new Set(eqs.map(e => e.categoria || 'Otros'))].sort((a, b) => INV_CATEGORIAS.findIndex(c => c.n === a) - INV_CATEGORIAS.findIndex(c => c.n === b));
    selCat.innerHTML = '<option value="">Categoría</option>' + cats.map(c => `<option ${c === catActual ? 'selected' : ''}>${esc(c)}</option>`).join('');

    const vacio = document.getElementById('inv-vacio');
    document.getElementById('inv-conteo').textContent = '';
    if (invEstadoCarga !== 'ok') {
        lista.innerHTML = ''; lista.className = 'hidden'; vacio.classList.remove('hidden');
        vacio.innerHTML = invEstadoCarga === 'error' ? '<i class="fa-solid fa-triangle-exclamation mr-1 text-amber-500"></i> No se pudo cargar el inventario. Revisa tu conexión.' : (db ? '<i class="fa-solid fa-spinner fa-spin mr-1"></i> Cargando inventario…' : 'El inventario necesita la conexión con Firebase.');
        return;
    }
    const filtrados = equiposFiltrados();
    if (!filtrados.length) {
        lista.innerHTML = ''; lista.className = 'hidden'; vacio.classList.remove('hidden');
        vacio.innerHTML = eqs.length ? '<i class="fa-regular fa-face-meh mr-1"></i> Ningún equipo coincide con la búsqueda o los filtros.'
            : (admin ? '<i class="fa-solid fa-box-open mr-1"></i> Aún no hay equipos. Toca <strong>Agregar equipo</strong> para empezar.' : '<i class="fa-solid fa-box-open mr-1"></i> Aún no hay equipos registrados.');
        return;
    }
    vacio.classList.add('hidden');
    document.getElementById('inv-conteo').textContent = filtrados.length === eqs.length ? `${eqs.length} equipo${eqs.length === 1 ? '' : 's'}` : `${filtrados.length} de ${eqs.length} equipos`;
    if (invVista === 'lista') {
        lista.className = 'bg-white border border-orange-100 rounded-2xl shadow-sm overflow-hidden divide-y divide-orange-100';
        lista.innerHTML = `<div class="inv-lista-enc hidden md:grid gap-[.6rem] px-[.9rem] py-2 bg-orange-50 text-[11px] font-extrabold uppercase text-orange-800">
                <span>Código</span><span>Equipo</span><span>Marca · Referencia</span><span>Ubicación</span><span>Cant.</span><span>Estado</span><span>Uso</span><span></span></div>`
            + filtrados.map(e => filaEquipo(e, admin)).join('');
        lista.querySelectorAll('[data-fila]').forEach(b => b.addEventListener('click', () => {
            const id = b.dataset.fila;
            invAbiertos.has(id) ? invAbiertos.delete(id) : invAbiertos.add(id);
            renderInventario();
        }));
    } else {
        lista.className = 'grid gap-3 md:grid-cols-2';
        lista.innerHTML = filtrados.map(e => tarjetaEquipo(e, admin)).join('');
    }
    lista.querySelectorAll('[data-acc]').forEach(b => b.addEventListener('click', () => accionInv(b.dataset.acc, b.dataset.id, b)));
}

// Vista en lista: una fila compacta por equipo; al tocarla se despliega la tarjeta completa con todas sus acciones.
function filaEquipo(e, admin) {
    const est = INV_ESTADOS[e.estado] || INV_ESTADOS.bueno, cat = catDe(e.categoria);
    const abiertos = inventario.reportes.filter(r => r.equipoId === e.id && r.estado !== 'resuelto').length;
    const abierto = invAbiertos.has(e.id);
    const mr = [e.marca, e.referencia].filter(Boolean).map(esc).join(' · ');
    return `<div class="${abierto ? 'bg-orange-50/60' : ''}">
        <button type="button" data-fila="${esc(e.id)}" class="inv-fila-cab" aria-expanded="${abierto}">
            <span class="text-[11px] font-extrabold ${e.codigo ? 'bg-slate-800 text-white' : 'bg-slate-100 text-slate-400'} rounded px-1.5 py-0.5 justify-self-start">${e.codigo ? esc(e.codigo) : '—'}</span>
            <span class="min-w-0">
                <span class="block font-bold text-slate-800 truncate"><i class="fa-solid ${cat.i} text-orange-400 mr-1.5 md:hidden"></i>${esc(e.nombre)}${e.cantidad > 1 ? ` <span class="text-xs text-slate-500 md:hidden">× ${e.cantidad}</span>` : ''}</span>
                <span class="block text-xs text-slate-500 truncate">${esc(e.categoria || 'Otros')}${abiertos ? ` · <span class="text-amber-700 font-bold"><i class="fa-solid fa-triangle-exclamation"></i> ${abiertos} novedad${abiertos === 1 ? '' : 'es'}</span>` : ''}</span>
            </span>
            <span class="md-col text-sm text-slate-600 truncate">${mr || '<span class="text-slate-300">—</span>'}</span>
            <span class="md-col text-sm text-slate-600 truncate">${esc(e.ubicacion) || '<span class="text-slate-300">—</span>'}</span>
            <span class="md-col text-sm text-slate-600">${e.cantidad || 1}</span>
            <span class="text-[11px] font-extrabold rounded-full px-2 py-1 whitespace-nowrap ${est.badge}"><i class="fa-solid ${est.i} md:mr-1"></i><span class="hidden md:inline">${est.l}</span></span>
            <span class="hidden md:inline text-xs font-bold ${e.enUso ? 'text-sky-700' : 'text-slate-400'}"><i class="fa-solid ${e.enUso ? 'fa-toggle-on' : 'fa-toggle-off'} mr-1"></i>${e.enUso ? 'En uso' : 'Sin usar'}</span>
            <i class="fa-solid fa-chevron-down text-slate-400 transition-transform ${abierto ? 'rotate-180' : ''}"></i>
        </button>
        ${abierto ? `<div class="px-3 pb-3">${tarjetaEquipo(e, admin)}</div>` : ''}
    </div>`;
}

function tarjetaEquipo(e, admin) {
    const est = INV_ESTADOS[e.estado] || INV_ESTADOS.bueno, cat = catDe(e.categoria);
    const reps = inventario.reportes.filter(r => r.equipoId === e.id);
    const abiertos = reps.filter(r => r.estado !== 'resuelto').sort((a, b) => b.fecha - a.fecha);
    const resueltos = reps.filter(r => r.estado === 'resuelto').sort((a, b) => (b.resuelto || 0) - (a.resuelto || 0));
    const detalle = [e.marca, e.referencia].filter(Boolean).map(esc).join(' · ');
    const dato = (ic, t) => t ? `<span class="inline-flex items-center gap-1"><i class="fa-solid ${ic} text-slate-400"></i>${t}</span>` : '';
    return `<article class="bg-white border ${est.borde} rounded-2xl p-4 shadow-sm flex flex-col gap-3">
        <div class="flex items-start gap-3">
            <div class="w-11 h-11 rounded-xl bg-orange-100 text-orange-600 flex items-center justify-center text-lg shrink-0"><i class="fa-solid ${cat.i}"></i></div>
            <div class="min-w-0 flex-1">
                <div class="flex flex-wrap items-center gap-x-2 text-xs font-bold text-slate-500">${e.codigo ? `<span class="bg-slate-800 text-white rounded px-1.5 py-0.5">${esc(e.codigo)}</span>` : ''}<span>${esc(e.categoria || 'Otros')}</span></div>
                <h3 class="font-extrabold text-slate-800 text-lg leading-tight mt-0.5">${esc(e.nombre)}${e.cantidad > 1 ? ` <span class="text-sm font-bold text-slate-500">× ${e.cantidad}</span>` : ''}</h3>
                ${detalle ? `<p class="text-sm text-slate-600">${detalle}</p>` : ''}
            </div>
            <span class="shrink-0 text-xs font-extrabold rounded-full px-2.5 py-1 ${est.badge}"><i class="fa-solid ${est.i} mr-1"></i>${est.l}</span>
        </div>
        <div class="flex flex-wrap gap-x-4 gap-y-1 text-xs font-semibold text-slate-600">
            ${dato('fa-location-dot', esc(e.ubicacion))}${dato('fa-calendar-plus', e.fechaIngreso ? 'Ingreso ' + fechaCorta(e.fechaIngreso) : '')}${dato('fa-barcode', e.serie ? 'Serie ' + esc(e.serie) : '')}
            ${admin ? `<button type="button" data-acc="uso" data-id="${esc(e.id)}" class="inline-flex items-center gap-2 font-bold ${e.enUso ? 'text-sky-700' : 'text-slate-500'}" title="Cambiar «En uso»"><span class="inv-switch ${e.enUso ? 'on' : ''}"></span>${e.enUso ? 'En uso' : 'Sin usar'}</button>`
                : `<span class="inline-flex items-center gap-1 font-bold ${e.enUso ? 'text-sky-700' : 'text-slate-400'}"><i class="fa-solid ${e.enUso ? 'fa-toggle-on' : 'fa-toggle-off'}"></i>${e.enUso ? 'En uso' : 'Sin usar'}</span>`}
        </div>
        ${e.observaciones ? `<p class="text-sm text-slate-600 bg-slate-50 rounded-lg px-3 py-2 whitespace-pre-line">${esc(e.observaciones)}</p>` : ''}
        ${abiertos.length ? `<div class="bg-amber-50 border border-amber-200 rounded-xl p-3 space-y-2">
            <p class="text-xs font-extrabold uppercase text-amber-700"><i class="fa-solid fa-triangle-exclamation mr-1"></i>Novedades abiertas (${abiertos.length})</p>
            ${abiertos.map(r => `<div class="text-sm text-slate-700 border-t border-amber-200/70 pt-2 first-of-type:border-0 first-of-type:pt-0">
                <p class="font-semibold">${esc(r.texto)}</p>
                <p class="text-xs text-slate-500">${esc(r.autor)} · ${fechaHora(r.fecha)}</p>
                ${admin ? `<div class="flex gap-2 mt-1.5"><button type="button" data-acc="resolver" data-id="${esc(r.id)}" class="text-xs font-bold px-2.5 py-1 rounded-lg bg-emerald-600 text-white hover:bg-emerald-700"><i class="fa-solid fa-check mr-1"></i>Resuelta</button><button type="button" data-acc="borrarRep" data-id="${esc(r.id)}" class="text-xs font-bold px-2.5 py-1 rounded-lg bg-white border border-slate-300 text-slate-600 hover:bg-slate-100"><i class="fa-solid fa-trash mr-1"></i>Borrar</button></div>` : ''}
            </div>`).join('')}
        </div>` : ''}
        ${resueltos.length ? `<details class="text-sm"><summary class="cursor-pointer text-xs font-bold text-slate-500 hover:text-slate-700"><i class="fa-solid fa-clock-rotate-left mr-1"></i>Historial de novedades (${resueltos.length})</summary>
            <ul class="mt-2 space-y-2">${resueltos.map(r => `<li class="border-l-2 border-emerald-300 pl-3">
                <p class="text-slate-700">${esc(r.texto)} <span class="text-xs text-slate-400">— ${esc(r.autor)}, ${fechaHora(r.fecha)}</span></p>
                <p class="text-xs text-emerald-700 font-semibold"><i class="fa-solid fa-check mr-1"></i>Resuelta ${fechaHora(r.resuelto)}${r.nota ? ': ' + esc(r.nota) : ''}</p></li>`).join('')}</ul></details>` : ''}
        <div class="flex flex-wrap gap-2 mt-auto pt-1">
            <button type="button" data-acc="reportar" data-id="${esc(e.id)}" class="inline-flex items-center gap-2 px-3 py-2 rounded-lg border-2 border-amber-300 text-amber-700 hover:bg-amber-50 font-bold text-sm"><i class="fa-solid fa-triangle-exclamation"></i> Reportar novedad</button>
            ${admin ? `<button type="button" data-acc="editar" data-id="${esc(e.id)}" class="inline-flex items-center gap-2 px-3 py-2 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-sm"><i class="fa-solid fa-pen"></i> Editar</button>
            <button type="button" data-acc="eliminar" data-id="${esc(e.id)}" class="inline-flex items-center gap-2 px-3 py-2 rounded-lg text-red-500 hover:bg-red-50 font-bold text-sm ml-auto" title="Eliminar equipo"><i class="fa-solid fa-trash"></i></button>` : ''}
        </div>
    </article>`;
}

['inv-buscar', 'inv-f-categoria', 'inv-f-uso'].forEach(id => document.getElementById(id).addEventListener('input', () => renderInventario()));
document.getElementById('inv-f-estado').addEventListener('input', (ev) => { invFiltroEstado = ev.target.value; renderInventario(); });
function pintarVistaInv() {
    document.querySelectorAll('.inv-vista-btn').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.vista === invVista)));
}
document.querySelectorAll('.inv-vista-btn').forEach(b => b.addEventListener('click', () => {
    invVista = b.dataset.vista;
    try { localStorage.setItem('inv_vista', invVista); } catch (e) {}
    pintarVistaInv(); renderInventario();
}));
pintarVistaInv();
renderInventario();

async function accionInv(acc, id, btn) {
    const eq = inventario.equipos.find(e => e.id === id);
    try {
        if (acc === 'reportar') return abrirReporteInv(eq);
        if (acc === 'editar') return window.abrirEquipoInv(eq);
        if (acc === 'eliminar') {
            if (!confirm(`¿Eliminar «${eq.nombre}» del inventario? También se borrarán sus novedades.`)) return;
            await conBoton(btn, () => apiInventario('eliminarEquipo', { id }, true));
            return;
        }
        if (acc === 'uso') { await conBoton(btn, () => apiInventario('guardarEquipo', { equipo: { ...eq, enUso: !eq.enUso } }, true)); return; }
        if (acc === 'resolver') return abrirResolverInv(inventario.reportes.find(r => r.id === id));
        if (acc === 'borrarRep') {
            if (!confirm('¿Borrar este reporte? Úsalo solo si el reporte es un error.')) return;
            await conBoton(btn, () => apiInventario('eliminarReporte', { reporteId: id }, true));
        }
    } catch (e) { showAlert('No se pudo completar', e.message, true); }
}

// --- Agregar / editar equipo ---
function siguienteCodigo(categoria) {
    const pre = catDe(categoria).p;
    const nums = inventario.equipos.map(e => String(e.codigo || '').toUpperCase().match(new RegExp('^' + pre + '-(\\d+)$'))).filter(Boolean).map(m => +m[1]);
    return `${pre}-${String((nums.length ? Math.max(...nums) : 0) + 1).padStart(2, '0')}`;
}
window.abrirEquipoInv = (eq) => {
    invEditando = eq || null;
    const e = eq || { categoria: 'Cámaras', cantidad: 1, estado: 'bueno', enUso: true, fechaIngreso: new Date().toLocaleDateString('en-CA', { timeZone: 'America/Bogota' }) };
    document.getElementById('inv-equipo-titulo').innerHTML = `<i class="fa-solid fa-box text-orange-400 mr-2"></i>${eq ? 'Editar equipo' : 'Agregar equipo'}`;
    const sel = document.getElementById('inv-categoria');
    const cats = INV_CATEGORIAS.map(c => c.n); if (e.categoria && !cats.includes(e.categoria)) cats.push(e.categoria);
    sel.innerHTML = cats.map(c => `<option ${c === (e.categoria || 'Otros') ? 'selected' : ''}>${esc(c)}</option>`).join('');
    const val = (id, v) => { document.getElementById(id).value = v == null ? '' : v; };
    val('inv-nombre', e.nombre); val('inv-marca', e.marca); val('inv-referencia', e.referencia); val('inv-serie', e.serie);
    val('inv-ubicacion', e.ubicacion); val('inv-cantidad', e.cantidad || 1); val('inv-fecha', e.fechaIngreso); val('inv-observaciones', e.observaciones);
    invCodigoAuto = eq ? '' : siguienteCodigo(e.categoria);
    val('inv-codigo', eq ? e.codigo : invCodigoAuto);
    document.querySelectorAll('input[name="inv-estado"]').forEach(r => r.checked = r.value === (e.estado || 'bueno'));
    document.getElementById('inv-enuso').checked = !!e.enUso;
    document.getElementById('inv-ubicaciones').innerHTML = [...new Set(inventario.equipos.map(x => x.ubicacion).filter(Boolean))].map(u => `<option value="${esc(u)}">`).join('');
    abrirModalInv('inv-equipo-modal');
    setTimeout(() => document.getElementById('inv-nombre').focus(), 50);
};
document.getElementById('inv-categoria').addEventListener('change', (ev) => {
    const c = document.getElementById('inv-codigo');
    if (!c.value.trim() || c.value === invCodigoAuto) { invCodigoAuto = siguienteCodigo(ev.target.value); c.value = invCodigoAuto; }
});
window.guardarEquipoInv = async () => {
    const v = (id) => document.getElementById(id).value;
    const equipo = {
        ...(invEditando ? { id: invEditando.id } : {}),
        nombre: v('inv-nombre').trim(), codigo: v('inv-codigo').trim(), categoria: v('inv-categoria'), marca: v('inv-marca').trim(),
        referencia: v('inv-referencia').trim(), serie: v('inv-serie').trim(), ubicacion: v('inv-ubicacion').trim(),
        cantidad: +v('inv-cantidad') || 1, fechaIngreso: v('inv-fecha'), observaciones: v('inv-observaciones').trim(),
        estado: (document.querySelector('input[name="inv-estado"]:checked') || {}).value || 'bueno',
        enUso: document.getElementById('inv-enuso').checked
    };
    if (!equipo.nombre) { showAlert('Falta el nombre', 'Escribe el nombre del equipo.', true); return; }
    try {
        await conBoton(document.getElementById('inv-guardar-btn'), () => apiInventario('guardarEquipo', { equipo }, true));
        window.cerrarModalInv('inv-equipo-modal');
    } catch (e) { showAlert('No se pudo guardar', e.message, true); }
};

// --- Reportar novedad (cualquier miembro) ---
const leerLS = (k) => { try { return localStorage.getItem(k) || ''; } catch (e) { return ''; } };
const guardarLS = (k, v) => { try { localStorage.setItem(k, v); } catch (e) {} };
function abrirReporteInv(eq) {
    if (!eq) return;
    invReportando = eq;
    document.getElementById('inv-rep-equipo').innerHTML = `<i class="fa-solid ${catDe(eq.categoria).i} text-orange-500 mr-1"></i>${eq.codigo ? esc(eq.codigo) + ' · ' : ''}${esc(eq.nombre)}`;
    const nombres = [...new Set((equipoInfo.miembros || []).filter(m => m.activo && String(m.nombre || '').trim()).map(m => m.nombre.trim()))].sort((a, b) => a.localeCompare(b, 'es'));
    const guardado = leerLS('inv_autor');
    const sel = document.getElementById('inv-rep-autor'), otro = document.getElementById('inv-rep-autor-otro');
    sel.innerHTML = '<option value="">— Elige tu nombre —</option>' + nombres.map(n => `<option ${n === guardado ? 'selected' : ''}>${esc(n)}</option>`).join('') + '<option value="__otro">Otra persona…</option>';
    if (guardado && !nombres.includes(guardado)) { sel.value = '__otro'; otro.value = guardado; } else otro.value = '';
    otro.classList.toggle('hidden', sel.value !== '__otro');
    document.getElementById('inv-rep-texto').value = '';
    document.getElementById('inv-rep-codigo').value = leerLS('inv_codigo');
    abrirModalInv('inv-reporte-modal');
}
document.getElementById('inv-rep-autor').addEventListener('change', (ev) => {
    const otro = document.getElementById('inv-rep-autor-otro');
    otro.classList.toggle('hidden', ev.target.value !== '__otro'); if (ev.target.value === '__otro') otro.focus();
});
window.enviarReporteInv = async () => {
    const sel = document.getElementById('inv-rep-autor').value;
    const autor = (sel === '__otro' ? document.getElementById('inv-rep-autor-otro').value : sel).trim();
    const texto = document.getElementById('inv-rep-texto').value.trim(), codigo = document.getElementById('inv-rep-codigo').value.trim();
    if (autor.length < 2) { showAlert('Falta tu nombre', 'Elige tu nombre de la lista (o escríbelo).', true); return; }
    if (texto.length < 3) { showAlert('Falta la novedad', 'Describe qué le pasa al equipo.', true); return; }
    if (!codigo) { showAlert('Falta el código', 'Escribe el código del grupo. Si no lo tienes, pídeselo al líder del equipo.', true); return; }
    try {
        await conBoton(document.getElementById('inv-rep-btn'), () => apiInventario('reportar', { equipoId: invReportando.id, autor, texto, codigo }));
        guardarLS('inv_autor', autor); guardarLS('inv_codigo', codigo);
        window.cerrarModalInv('inv-reporte-modal');
        showAlert('¡Reporte enviado!', `Gracias, ${autor}. La novedad de «${invReportando.nombre}» quedó registrada y el administrador fue avisado.`);
    } catch (e) {
        if (/código/i.test(e.message)) guardarLS('inv_codigo', '');
        showAlert('No se pudo enviar', e.message, true);
    }
};

// --- Resolver novedad (administrador) ---
function abrirResolverInv(rep) {
    if (!rep) return;
    invResolviendo = rep;
    const eq = inventario.equipos.find(e => e.id === rep.equipoId) || {};
    const otrosAbiertos = inventario.reportes.filter(r => r.equipoId === rep.equipoId && r.estado !== 'resuelto' && r.id !== rep.id).length;
    document.getElementById('inv-res-detalle').innerHTML = `<p class="font-bold">${esc(eq.nombre || '')}</p><p>${esc(rep.texto)}</p><p class="text-xs text-slate-500 mt-1">${esc(rep.autor)} · ${fechaHora(rep.fecha)}</p>`;
    document.getElementById('inv-res-nota').value = '';
    document.getElementById('inv-res-estado').value = otrosAbiertos ? 'novedad' : (eq.estado === 'malo' ? 'malo' : 'bueno');
    const aviso = document.getElementById('inv-res-aviso');
    aviso.classList.toggle('hidden', !otrosAbiertos);
    aviso.textContent = otrosAbiertos ? `Este equipo tiene ${otrosAbiertos} novedad(es) abierta(s) más.` : '';
    abrirModalInv('inv-resolver-modal');
}
window.confirmarResolverInv = async () => {
    try {
        await conBoton(document.getElementById('inv-res-btn'), () => apiInventario('resolverReporte', {
            reporteId: invResolviendo.id, nota: document.getElementById('inv-res-nota').value.trim(), estadoFinal: document.getElementById('inv-res-estado').value
        }, true));
        window.cerrarModalInv('inv-resolver-modal');
    } catch (e) { showAlert('No se pudo guardar', e.message, true); }
};

// --- Código del grupo (Configurar → Equipo) ---
async function actualizarEstadoCodigoInv() {
    const p = document.getElementById('cfg-inv-codigo-estado'); if (!p) return;
    if (!esAdminInv()) { p.textContent = ''; return; }
    p.className = 'text-xs font-bold text-slate-500 mb-2'; p.textContent = 'Consultando…';
    try {
        const r = await apiInventario('estado', { dispositivoId: pushIdGuardado() }, true);
        p.className = 'text-xs font-bold mb-2 ' + (r.codigoDefinido ? 'text-emerald-700' : 'text-amber-700');
        p.innerHTML = r.codigoDefinido ? '<i class="fa-solid fa-circle-check mr-1"></i>Hay un código definido.' : '<i class="fa-solid fa-triangle-exclamation mr-1"></i>Aún no hay código: los miembros no pueden reportar hasta que lo definas.';
    } catch (e) { p.className = 'text-xs font-bold text-slate-400 mb-2'; p.textContent = 'No se pudo consultar el código (' + e.message + ')'; }
}
window.guardarCodigoInventario = async () => {
    const codigo = document.getElementById('cfg-inv-codigo').value.trim();
    if (!/^[A-Za-z0-9]{4,12}$/.test(codigo)) { showAlert('Código no válido', 'El código debe tener entre 4 y 12 letras o números, sin espacios.', true); return; }
    try {
        await conBoton(document.getElementById('cfg-inv-codigo-btn'), () => apiInventario('cambiarCodigo', { codigo }, true));
        document.getElementById('cfg-inv-codigo').value = '';
        actualizarEstadoCodigoInv();
        showAlert('Código guardado', `El nuevo código para reportar novedades es «${codigo}». Compártelo con el grupo; el anterior deja de funcionar.`);
    } catch (e) { showAlert('No se pudo guardar el código', e.message, true); }
};

// --- Avisos de nuevos reportes en el celular del administrador ---
async function refrescarAvisosInv() {
    const box = document.getElementById('inv-avisos'); if (!box) return;
    if (!esAdminInv() || !pushVapid) { box.classList.add('hidden'); return; }
    box.classList.remove('hidden');
    let activo = false;
    if (pushActivo()) { try { activo = !!(await apiInventario('estado', { dispositivoId: pushIdGuardado() }, true)).avisosEnEsteDispositivo; } catch (e) {} }
    box.innerHTML = activo
        ? '<span class="text-emerald-300 font-bold"><i class="fa-solid fa-bell mr-1"></i>Recibes en este celular los avisos de nuevas novedades.</span>'
        : '<span><i class="fa-regular fa-bell-slash mr-1"></i>Este celular no recibe avisos de nuevas novedades.</span><button type="button" onclick="activarAvisosInv(this)" class="px-2.5 py-1 rounded-lg bg-white/15 hover:bg-white/25 text-white font-bold">Recibir avisos aquí</button>';
}
window.activarAvisosInv = async (btn) => {
    if (!pushActivo()) { await window.toggleNotificaciones(); if (!pushActivo()) return; }
    try {
        await conBoton(btn, () => apiInventario('registrarAvisos', { dispositivoId: pushIdGuardado() }, true));
        showAlert('Avisos activados', 'Te llegará una notificación a este celular cada vez que alguien reporte una novedad de un equipo.');
    } catch (e) { showAlert('No se pudieron activar', e.message, true); }
    refrescarAvisosInv();
};

// --- Exportar ---
const COLUMNAS_INV = [['Código', e => e.codigo || ''], ['Nombre', e => e.nombre], ['Categoría', e => e.categoria || 'Otros'], ['Marca', e => e.marca || ''],
    ['Referencia', e => e.referencia || ''], ['N.º de serie', e => e.serie || ''], ['Ubicación', e => e.ubicacion || ''], ['Cantidad', e => e.cantidad || 1],
    ['Fecha de ingreso', e => fechaCorta(e.fechaIngreso)], ['Estado', e => (INV_ESTADOS[e.estado] || INV_ESTADOS.bueno).l], ['En uso', e => e.enUso ? 'Sí' : 'No'], ['Observaciones', e => e.observaciones || '']];
const equiposParaInforme = () => [...inventario.equipos].sort((a, b) => String(a.codigo || a.nombre).localeCompare(String(b.codigo || b.nombre), 'es', { numeric: true }));
const hoyCO = () => new Date().toLocaleDateString('en-CA', { timeZone: 'America/Bogota' });
function cargarScript(src) {
    return new Promise((ok, mal) => { const sc = document.createElement('script'); sc.src = src; sc.onload = ok; sc.onerror = () => mal(new Error('No se pudo descargar la herramienta de Excel. Revisa tu conexión.')); document.head.appendChild(sc); });
}
window.exportarInventarioExcel = async () => {
    if (!inventario.equipos.length) { showAlert('Sin equipos', 'Aún no hay equipos para exportar.', true); return; }
    try {
        if (!window.XLSX) await cargarScript('https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js');
        const filas = equiposParaInforme().map(e => Object.fromEntries(COLUMNAS_INV.map(([k, f]) => [k, f(e)])));
        const hoja = XLSX.utils.json_to_sheet(filas, { header: COLUMNAS_INV.map(c => c[0]) });
        hoja['!cols'] = [10, 28, 18, 14, 16, 14, 14, 9, 14, 13, 8, 40].map(w => ({ wch: w }));
        hoja['!autofilter'] = { ref: hoja['!ref'] };
        const libro = XLSX.utils.book_new();
        XLSX.utils.book_append_sheet(libro, hoja, 'Equipos');
        XLSX.writeFile(libro, `Inventario de equipos ${hoyCO()}.xlsx`);
    } catch (e) { showAlert('No se pudo exportar', e.message, true); }
};
window.imprimirInventario = () => {
    if (!inventario.equipos.length) { showAlert('Sin equipos', 'Aún no hay equipos para el informe.', true); return; }
    const eqs = equiposParaInforme();
    const n = (k) => eqs.filter(e => e.estado === k).length;
    const [y, m, d] = hoyCO().split('-');
    document.getElementById('inv-print').innerHTML = `
        <div style="display:flex;justify-content:space-between;align-items:flex-end;border-bottom:3px solid #ea580c;padding-bottom:6px;margin-bottom:10px">
            <div><div style="font-size:11px;font-weight:800;color:#c2410c;letter-spacing:.05em">MMM BOSTON MEDELLÍN · COMUNICACIONES</div>
            <div style="font-size:22px;font-weight:800">Inventario de equipos</div></div>
            <div style="font-size:11px;color:#475569;text-align:right">Fecha: ${d}/${m}/${y}<br>Total: ${eqs.length} · Bueno: ${n('bueno')} · Con novedad: ${n('novedad')} · Malo: ${n('malo')} · En uso: ${eqs.filter(e => e.enUso).length}</div>
        </div>
        <table><colgroup>${[6, 13, 9, 7, 8, 7, 7, 5, 7, 7, 4, 20].map(w => `<col style="width:${w}%">`).join('')}</colgroup><thead><tr>${COLUMNAS_INV.map(c => `<th>${c[0]}</th>`).join('')}</tr></thead>
        <tbody>${eqs.map(e => `<tr>${COLUMNAS_INV.map(([k, f]) => `<td${k === 'Estado' ? ` style="font-weight:800;color:${e.estado === 'malo' ? '#b91c1c' : e.estado === 'novedad' ? '#b45309' : '#047857'}"` : ''}>${esc(f(e))}</td>`).join('')}</tr>`).join('')}</tbody></table>`;
    document.body.classList.add('imprimiendo-inv');
    const fin = () => { document.body.classList.remove('imprimiendo-inv'); window.removeEventListener('afterprint', fin); };
    window.addEventListener('afterprint', fin);
    setTimeout(() => { window.print(); setTimeout(fin, 1000); }, 50);
};

// ================= NOTIFICACIONES PUSH =================
// Cada persona activa los avisos desde el botón de la campana. Su dispositivo queda registrado en Firebase
// (artifacts/{appId}/public/data/dispositivos) y, cuando el administrador guarda un cambio en la programación,
// el servidor (/api/notify en Vercel) envía la notificación a todos los dispositivos registrados.
let pushVapid = '';
const PUSH_ID_KEY = 'push_dispositivo_id';
const esIOS = /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const esInstalada = () => window.matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
const pushSoportado = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
const pushIdGuardado = () => { try { return localStorage.getItem(PUSH_ID_KEY) || ''; } catch (e) { return ''; } };
const pushActivo = () => pushSoportado() && Notification.permission === 'granted' && !!pushIdGuardado();
let messagingMod = null;
async function pushMessaging() {
    if (!messagingMod) messagingMod = await import("https://www.gstatic.com/firebasejs/11.6.1/firebase-messaging.js");
    if (!(await messagingMod.isSupported())) throw new Error('no-soportado');
    return { m: messagingMod, messaging: messagingMod.getMessaging(app) };
}
async function pushIdDe(token) {
    const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(token));
    return Array.from(new Uint8Array(buf)).map(b => b.toString(16).padStart(2, '0')).join('').slice(0, 40);
}
async function pushRegistrar() {
    const { m, messaging } = await pushMessaging();
    await navigator.serviceWorker.register('/sw.js', { scope: '/' });
    const reg = await navigator.serviceWorker.ready;
    const token = await m.getToken(messaging, { vapidKey: pushVapid, serviceWorkerRegistration: reg });
    if (!token) throw new Error('sin-token');
    const id = await pushIdDe(token);
    const anterior = pushIdGuardado();
    await setDoc(doc(db, 'artifacts', appId, 'public', 'data', 'dispositivos', id), {
        token, plataforma: esIOS ? 'ios' : (/android/i.test(navigator.userAgent) ? 'android' : 'otro'), actualizado: Date.now()
    });
    if (anterior && anterior !== id) deleteDoc(doc(db, 'artifacts', appId, 'public', 'data', 'dispositivos', anterior)).catch(() => {});
    try { localStorage.setItem(PUSH_ID_KEY, id); } catch (e) {}
}
function pintarBotonNotif() {
    const b = document.getElementById('notif-btn'); if (!b) return;
    const w = document.getElementById('cfg-notificar-wrap'); if (w) w.style.display = pushVapid ? 'flex' : 'none';
    const visible = !!pushVapid && !!db && (pushSoportado() || (esIOS && !esInstalada()));
    b.style.display = visible ? '' : 'none';
    const on = pushActivo();
    b.classList.toggle('notif-on', on);
    b.title = on ? 'Notificaciones activadas' : 'Activar notificaciones';
    b.querySelector('i').className = on ? 'fa-solid fa-bell' : 'fa-regular fa-bell';
}
window.toggleNotificaciones = async () => {
    if (esIOS && !pushSoportado()) {
        showAlert('Instala la app primero', 'En iPhone las notificaciones solo funcionan con la app instalada (iOS 16.4 o superior). Toca el botón Compartir de Safari → «Agregar a pantalla de inicio», abre la app desde ese ícono y vuelve a tocar la campana.', true);
        return;
    }
    if (!pushSoportado()) { showAlert('No disponible', 'Este navegador no permite notificaciones. Prueba con Chrome (Android) o con la app instalada en iPhone.', true); return; }
    if (pushActivo()) {
        if (!confirm('¿Desactivar las notificaciones en este dispositivo?')) return;
        try {
            const { m, messaging } = await pushMessaging();
            await m.deleteToken(messaging).catch(() => {});
            await deleteDoc(doc(db, 'artifacts', appId, 'public', 'data', 'dispositivos', pushIdGuardado())).catch(() => {});
        } catch (e) { console.warn(e); }
        try { localStorage.removeItem(PUSH_ID_KEY); } catch (e) {}
        pintarBotonNotif();
        showAlert('Notificaciones desactivadas', 'Ya no recibirás avisos en este dispositivo. Puedes volver a activarlas cuando quieras con la campana.');
        return;
    }
    if (Notification.permission === 'denied') {
        showAlert('Notificaciones bloqueadas', 'Las bloqueaste para esta app. Actívalas en los ajustes del teléfono (o del sitio en el navegador) y vuelve a tocar la campana.', true);
        return;
    }
    const permiso = await Notification.requestPermission();
    if (permiso !== 'granted') { showAlert('Sin permiso', 'No se activaron las notificaciones porque no se dio el permiso.', true); return; }
    try {
        await pushRegistrar();
        pintarBotonNotif();
        showAlert('¡Notificaciones activadas!', 'Te avisaremos en este dispositivo cada vez que se actualice la programación.');
    } catch (e) {
        console.error('Error activando notificaciones', e);
        const code = (e && (e.code || e.message)) || '';
        showAlert('No se pudieron activar', /permission-denied/.test(code)
            ? 'Firebase no permitió registrar este dispositivo. Falta la regla de Firestore para «dispositivos».'
            : 'Revisa tu conexión a internet e inténtalo de nuevo.', true);
    }
};
async function notificarProgramacion(titulo) {
    const extra = (txt) => {
        const msg = document.getElementById('alert-msg');
        if (msg && document.getElementById('alert-modal').classList.contains('open')) msg.innerText += '\n\n' + txt;
    };
    try {
        const u = auth && auth.currentUser; if (!u) return;
        const r = await fetch('/api/notify', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + await u.getIdToken() },
            body: JSON.stringify({ titulo: titulo || '' })
        });
        const j = await r.json().catch(() => ({}));
        if (r.ok) extra(j.enviados ? `🔔 Se envió un aviso a ${j.enviados} dispositivo(s).` : '🔔 Aún no hay dispositivos con las notificaciones activadas.');
        else extra('⚠️ No se pudo enviar el aviso: ' + (j.error || ('error ' + r.status)));
    } catch (e) { console.warn('Aviso no enviado', e); extra('⚠️ No se pudo enviar el aviso (sin conexión con el servidor).'); }
}
// Aviso manual de un evento (botón "Enviar notificación ahora" en Configurar → Eventos)
async function enviarAvisoEvento(e, btn) {
    const ev = { id: e.id, titulo: (e.titulo || '').trim(), fecha: e.fecha || '', hora: e.hora || '', descripcion: (e.descripcion || '').trim() };
    const t = inicioEvento(ev);
    if (!ev.titulo || !Number.isFinite(t)) { showAlert('Falta información', 'Para enviar la notificación, el evento necesita nombre, fecha y hora.', true); return; }
    if (t <= Date.now()) { showAlert('Evento pasado', 'Este evento ya empezó o ya pasó; no se envía la notificación.', true); return; }
    if (!confirm('¿Enviar ahora una notificación del evento «' + ev.titulo + '» a todo el equipo?')) return;
    const u = auth && auth.currentUser;
    if (!u) { showAlert('Sesión requerida', 'Inicia sesión como administrador para enviar notificaciones.', true); return; }
    const original = btn.innerHTML;
    btn.disabled = true; btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Enviando…';
    try {
        const r = await fetch('/api/notify', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + await u.getIdToken() },
            body: JSON.stringify({ tipo: 'evento', evento: ev })
        });
        const j = await r.json().catch(() => ({}));
        const guardado = (semanaInfo.eventos || []).some(x => x.id === ev.id && stable({ titulo: x.titulo, fecha: x.fecha, hora: x.hora, descripcion: x.descripcion || '' }) === stable({ titulo: ev.titulo, fecha: ev.fecha, hora: ev.hora, descripcion: ev.descripcion }));
        const nota = guardado ? '' : '\n\nRecuerda tocar «Guardar Cambios» para que el equipo también vea el evento en la app.';
        if (r.ok) showAlert('Notificación enviada', (j.enviados ? `🔔 Se envió el aviso de «${ev.titulo}» a ${j.enviados} dispositivo(s).` : '🔔 Aún no hay dispositivos con las notificaciones activadas.') + nota);
        else showAlert('No se pudo enviar', j.error || ('Error ' + r.status), true);
    } catch (err) {
        showAlert('No se pudo enviar', 'Sin conexión con el servidor. Revisa tu internet e inténtalo de nuevo.', true);
    } finally { btn.disabled = false; btn.innerHTML = original; }
}

// Respaldo de los recordatorios automáticos: cada vez que alguien abre la app (como mucho cada 5 minutos por
// dispositivo) se pide al servidor que envíe los recordatorios pendientes. Es seguro: nunca se envían dos veces.
const REVISION_KEY = 'recordatorios_ultima_revision';
function revisarRecordatorios() {
    if (!pushVapid || document.visibilityState === 'hidden') return;
    let ultima = 0; try { ultima = +localStorage.getItem(REVISION_KEY) || 0; } catch (e) {}
    if (Date.now() - ultima < 5 * 60 * 1000) return;
    try { localStorage.setItem(REVISION_KEY, String(Date.now())); } catch (e) {}
    fetch('/api/recordatorios', { method: 'POST', keepalive: true }).catch(() => {});
}
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') revisarRecordatorios(); });

// ================= VERSIÓN DE LA APP =================
// Evita que una copia vieja de la app (abierta desde antes de una actualización) guarde y borre datos nuevos.
let versionCargada = null;
async function versionPublicada() {
    if (location.protocol !== 'https:' && location.hostname !== 'localhost') return '';
    try { const r = await fetch('/api/version', { cache: 'no-store' }); if (!r.ok) return ''; return String(((await r.json()) || {}).version || ''); }
    catch (e) { return ''; }
}
async function hayVersionNueva() {
    if (!versionCargada) return false;             // sin referencia (o sin conexión): no se bloquea nada
    const v = await versionPublicada();
    return !!v && v !== versionCargada;
}
versionPublicada().then(v => { versionCargada = v; });
// Al volver a la app después de tenerla en segundo plano: si hay versión nueva y no se está editando nada, se recarga sola
document.addEventListener('visibilitychange', async () => {
    if (document.visibilityState !== 'visible') return;
    if (!(await hayVersionNueva())) return;
    const editando = [...document.querySelectorAll('.modal-overlay.open')].some(m => m.id !== 'weekly-modal' && m.id !== 'more-sheet');
    if (!editando) location.reload();
});

async function iniciarNotificaciones() {
    if (location.protocol !== 'https:' && location.hostname !== 'localhost') return;
    try {
        const r = await fetch('/api/push-config', { cache: 'no-store' });
        if (r.ok) pushVapid = String(((await r.json()) || {}).vapidKey || '');
    } catch (e) { pushVapid = ''; }
    pintarBotonNotif();
    revisarRecordatorios();
    refrescarAvisosInv();
    // Si ya estaban activadas, se renueva el registro en silencio (los tokens pueden cambiar con el tiempo)
    if (pushVapid && db && pushActivo()) pushRegistrar().then(pintarBotonNotif).catch(e => console.warn('No se renovó el registro de avisos', e));
}
// Al tocar una notificación se abre la programación
if ('serviceWorker' in navigator) navigator.serviceWorker.addEventListener('message', (ev) => {
    if (!ev.data) return;
    if (ev.data.tipo === 'abrir-inventario') { window.closeWeekly && window.closeWeekly(); window.openTab('inventario'); }
    else if (ev.data.tipo === 'abrir-programacion' && window.openWeekly) window.openWeekly();
});
iniciarNotificaciones();

// Inicializar app principal
initApp();
