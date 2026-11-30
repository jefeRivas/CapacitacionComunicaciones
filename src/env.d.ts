// Tipos de lo que TypeScript no puede saber por sí solo.

// Firebase se carga desde su sitio oficial (gstatic) en una versión fija; los tipos vienen del paquete "firebase" de la misma versión.
declare module 'https://www.gstatic.com/firebasejs/11.6.1/firebase-app.js' { export * from 'firebase/app'; }
declare module 'https://www.gstatic.com/firebasejs/11.6.1/firebase-auth.js' { export * from 'firebase/auth'; }
declare module 'https://www.gstatic.com/firebasejs/11.6.1/firebase-firestore.js' { export * from 'firebase/firestore'; }
declare module 'https://www.gstatic.com/firebasejs/11.6.1/firebase-messaging.js' { export * from 'firebase/messaging'; }

// Funciones globales que usan los botones de index.html (data-accion) y algunas partes de la app
interface Window {
    openTab: (tab: string) => void;
    openWeekly: () => void;
    closeWeekly: () => void;
    openMore: () => void;
    closeMore: () => void;
    closeAlert: () => void;
    openPasswordPrompt: () => void;
    closePasswordPrompt: () => void;
    verifyPassword: () => Promise<void>;
    logoutAdmin: () => Promise<void>;
    openAdminModal: () => void;
    closeAdminModal: () => void;
    openAportes: () => void;
    closeAportes: () => void;
    startQuiz: () => void;
}
// iPhone: la app abierta desde la pantalla de inicio
interface Navigator { standalone?: boolean }

// Estilos importados desde el código (Vite los empaqueta)
declare module '*.css';
