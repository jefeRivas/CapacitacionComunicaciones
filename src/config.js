// Conexión con Firebase. Estos datos son públicos por diseño (identifican el proyecto, no dan permisos):
// lo que protege la información son las reglas de Firestore y el inicio de sesión del administrador.
export const MIS_CREDENCIALES_FIREBASE = {
  apiKey: "AIzaSyBP6OvaJJopQCn2PgHvWMXeQAwSoLK-7A0",
  authDomain: "comunicaciones-ff4ae.firebaseapp.com",
  projectId: "comunicaciones-ff4ae",
  storageBucket: "comunicaciones-ff4ae.firebasestorage.app",
  messagingSenderId: "49833566752",
  appId: "1:49833566752:web:dfc882d4a679b55a131245",
  measurementId: "G-3TL2DE0RYX"
};

// Carpeta de la app dentro de Firestore (artifacts/{appId}/…)
export const appId = 'comunicaciones-app';
