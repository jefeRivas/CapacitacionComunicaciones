// Registro del service worker. Es un archivo aparte (y no parte de la app compilada) para que la app siga siendo
// instalable y funcione sin conexión aunque la lógica principal, que depende de Firebase, no pueda cargar.
if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) {
    window.addEventListener('load', function () {
        navigator.serviceWorker.register('/sw.js', { scope: '/' })
            .then(function (reg) { reg.update(); })
            .catch(function (e) { console.warn('Service worker no registrado', e); });
    });
}
