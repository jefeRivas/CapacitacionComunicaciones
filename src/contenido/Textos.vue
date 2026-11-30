<!-- Módulo de Textos y Proyección (Holyrics). Contenido fijo: se edita aquí directamente. -->
<script setup lang="ts">
const abrir = (t: string) => window.openTab(t);
</script>

<template>
<h2 class="text-3xl font-extrabold text-orange-800 mb-2 flex items-center gap-3"><i class="fa-solid fa-project-diagram text-orange-500"></i> Proyección (Holyrics)</h2>
<div class="bg-red-50 border border-red-200 text-red-900 rounded-xl px-4 py-3 mb-6 text-sm">
    <i class="fa-solid fa-triangle-exclamation mr-2 text-red-500"></i><strong>Mucha responsabilidad:</strong> si un texto sale mal o no sale a tiempo, la responsabilidad es de quien esté en este rol. Hay personas nuevas que no llevan Biblia ni se saben los cánticos: <strong>dependen totalmente de ti</strong>.
</div>

<div class="bg-white rounded-xl shadow-sm border border-orange-100 overflow-hidden">
    <div class="p-6 border-b border-slate-100">
        <h3 class="text-xl font-bold text-orange-700 mb-2"><i class="fa-solid fa-power-off mr-2"></i>Antes del culto</h3>
        <ol class="list-decimal pl-5 text-slate-600 space-y-1">
            <li>Encender el <strong>computador 3</strong> y abrir el programa <strong>Holyrics</strong>.</li>
            <li>Informar al de transmisión el <strong>último número de la IP</strong> (ver abajo).</li>
            <li>Poner música para reproducir en el templo (sale por el <strong>Grupo de Muteo 4</strong>).</li>
            <li>Agregar las letras de los cánticos del día y revisar que estén bien.</li>
        </ol>
    </div>
    <div class="p-6 border-b border-slate-100">
        <h3 class="text-xl font-bold text-orange-700 mb-2"><i class="fa-solid fa-music mr-2"></i>Formato de Canciones</h3>
        <p class="text-slate-600 mb-3">Si una canción no está, búscala en Google y escríbela respetando la <strong>Regla de Oro:</strong></p>
        <div class="bg-amber-100 border-l-4 border-amber-500 text-amber-800 p-4 rounded font-semibold space-y-1">
            <div>1. Todo en <strong>MAYÚSCULAS</strong>.</div>
            <div>2. Máximo <strong>4 renglones</strong> por diapositiva (excepto en cánticos especiales).</div>
            <div>3. Sin puntos, comas ni espacios al final de un renglón.</div>
        </div>
    </div>
    <div class="p-6 border-b border-slate-100 bg-slate-50">
        <h3 class="text-xl font-bold text-orange-700 mb-2"><i class="fa-solid fa-network-wired mr-2"></i>Conexión a Transmisión</h3>
        <ol class="list-decimal pl-5 text-slate-600 space-y-2">
            <li>En Holyrics: Menú <strong>Herramientas > Plugins</strong>.</li>
            <li>Verificar que esté Activo.</li>
            <li>Copiar la <strong>dirección IP</strong> e informar al operador de vMix <strong>el último número</strong>.</li>
        </ol>
    </div>
    <div class="p-6">
        <h3 class="text-xl font-bold text-orange-700 mb-3"><i class="fa-solid fa-book-bible mr-2"></i>Durante el Culto</h3>
        <div class="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
            <div class="bg-white border border-slate-200 p-4 rounded-lg shadow-sm">
                <h4 class="font-bold text-slate-800"><i class="fa-solid fa-comments text-orange-500 mr-1"></i> Avisa oportunamente</h4>
                <p class="text-sm text-slate-600 mt-1">Avisa al de transmisión cada vez que se necesite poner o quitar un texto. Hazlo a tiempo.</p>
            </div>
            <div class="bg-white border border-slate-200 p-4 rounded-lg shadow-sm">
                <h4 class="font-bold text-slate-800"><i class="fa-solid fa-stopwatch text-orange-500 mr-1"></i> Cuenta con el delay</h4>
                <p class="text-sm text-slate-600 mt-1">Después de poner el texto hay un retraso de unos milisegundos. Da el clic o Enter <strong>justo antes</strong> de que se necesite el cambio.</p>
            </div>
            <div class="bg-white border border-slate-200 p-4 rounded-lg shadow-sm">
                <h4 class="font-bold text-slate-800"><i class="fa-solid fa-book-bible text-orange-500 mr-1"></i> Predicación</h4>
                <p class="text-sm text-slate-600 mt-1">Usa Biblia Reina Valera 1960. Sé proactivo: si el predicador menciona parte de un texto bíblico, búscalo y ponlo a la mayor brevedad.</p>
            </div>
            <div class="bg-white border border-slate-200 p-4 rounded-lg shadow-sm">
                <h4 class="font-bold text-slate-800"><i class="fa-solid fa-mobile-screen text-orange-500 mr-1"></i> Uso del celular</h4>
                <p class="text-sm text-slate-600 mt-1">Úsalo <strong>solo</strong> para buscar una cita bíblica y poner el texto. Para nada más.</p>
            </div>
            <div class="bg-white border border-slate-200 p-4 rounded-lg shadow-sm sm:col-span-2 lg:col-span-1">
                <h4 class="font-bold text-slate-800"><i class="fa-solid fa-volume-high text-orange-500 mr-1"></i> Videos/Audio</h4>
                <p class="text-sm text-slate-600 mt-1">El audio del PC debe ir a la consola usando el <strong>Grupo de Muteo 4</strong>.</p>
            </div>
        </div>
    </div>
</div>
<div class="mt-6 text-center"><button @click="abrir('checklist')" class="text-orange-700 font-bold underline hover:text-orange-900"><i class="fa-solid fa-list-check mr-1"></i>Ir al checklist de Textos</button></div>
</template>
