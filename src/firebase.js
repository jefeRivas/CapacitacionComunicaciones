// Conexión con Firebase (una sola para toda la app). Firebase se carga desde su sitio oficial en una versión fija.
import { initializeApp } from "https://www.gstatic.com/firebasejs/11.6.1/firebase-app.js";
import { getAuth } from "https://www.gstatic.com/firebasejs/11.6.1/firebase-auth.js";
import { getFirestore } from "https://www.gstatic.com/firebasejs/11.6.1/firebase-firestore.js";
import { MIS_CREDENCIALES_FIREBASE } from './config.js';

export let app = null, db = null, auth = null;
if (Object.keys(MIS_CREDENCIALES_FIREBASE).length > 0) {
    try {
        app = initializeApp(MIS_CREDENCIALES_FIREBASE);
        db = getFirestore(app);
        auth = getAuth(app);
    } catch (e) { console.warn("Error Firebase", e); }
}

// ¿Hay sesión de administrador? (la sesión real la valida el servidor y las reglas de Firestore)
export const haySesion = (usuario) => !!(usuario || (auth && auth.currentUser));
