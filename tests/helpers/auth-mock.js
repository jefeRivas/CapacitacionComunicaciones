export * from './real-firebase-auth.js';
import { getAuth as _g } from './real-firebase-auth.js';
const user = { email: 'admin@iglesia.com', uid: 'u1', getIdToken: async () => 'ID-TOKEN-ADMIN' };
export function getAuth(app) { const a = _g(app); return new Proxy(a, { get: (t, k) => k === 'currentUser' ? user : Reflect.get(t, k) }); }
export function onAuthStateChanged(auth, cb) { setTimeout(() => cb(user), 30); return () => {}; }
