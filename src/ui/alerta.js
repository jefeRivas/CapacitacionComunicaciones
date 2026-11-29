// Ventana de aviso de la app (éxito o advertencia). La ventana está en index.html (#alert-modal).
export function showAlert(title, msg, isError = false) {
    document.getElementById('alert-title').innerText = title;
    document.getElementById('alert-msg').innerText = msg;
    const ic = document.getElementById('alert-icon');
    ic.className = 'w-16 h-16 rounded-full flex items-center justify-center text-3xl mx-auto mb-4 ' + (isError ? 'bg-amber-100 text-amber-500' : 'bg-emerald-100 text-emerald-500');
    ic.innerHTML = isError ? '<i class="fa-solid fa-triangle-exclamation"></i>' : '<i class="fa-solid fa-check"></i>';
    document.getElementById('alert-modal').classList.add('open');
}
