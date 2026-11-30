<!-- Módulo de Sonido (consola X32). Contenido fijo: se edita aquí directamente. -->
<script setup lang="ts">
const abrir = (t: string) => window.openTab(t);
</script>

<template>
<h2 class="text-3xl font-extrabold text-orange-800 mb-6 flex items-center gap-3"><i class="fa-solid fa-sliders text-orange-500"></i> Sonido (X32)</h2>
<div class="grid lg:grid-cols-3 gap-6 mb-6">
    <div class="lg:col-span-1 bg-white rounded-xl shadow-sm p-6 border-t-4 border-red-500">
        <h3 class="font-bold text-lg text-slate-800 mb-3"><i class="fa-solid fa-power-off text-red-500 mr-2"></i>Encendido/Apagado</h3>
        <div class="bg-slate-50 p-3 rounded border border-slate-200 mb-2 text-sm">
            <strong class="text-emerald-600">Encender:</strong> 1. Consola ➡️ 2. Plantas de potencia (monitores y exteriores).
        </div>
        <div class="bg-slate-50 p-3 rounded border border-slate-200 text-sm">
            <strong class="text-red-600">Apagar:</strong> 1. Plantas de potencia ➡️ 2. Consola.
        </div>
    </div>
    <div class="lg:col-span-2 bg-white rounded-xl shadow-sm p-0 overflow-hidden border border-orange-100">
        <div class="bg-orange-50 px-6 py-4 border-b border-orange-100">
            <h3 class="font-bold text-lg text-orange-800"><i class="fa-solid fa-layer-group mr-2"></i>Grupos de Muteo</h3>
        </div>
        <div class="p-6">
            <div class="grid grid-cols-2 gap-4">
                <div class="border border-orange-200 rounded p-3 text-center bg-white shadow-sm">
                    <div class="text-2xl font-black text-orange-600">Grupo 1</div>
                    <div class="text-sm font-bold text-slate-700 mt-1">Alabanza e instrumentos</div>
                </div>
                <div class="border border-orange-200 rounded p-3 text-center bg-white shadow-sm">
                    <div class="text-2xl font-black text-orange-600">Grupo 2</div>
                    <div class="text-sm font-bold text-slate-700 mt-1">Pastor (canal 7)</div>
                </div>
                <div class="border border-orange-200 rounded p-3 text-center bg-white shadow-sm">
                    <div class="text-2xl font-black text-orange-600">Grupo 3</div>
                    <div class="text-sm font-bold text-slate-700 mt-1">Dirección General</div>
                </div>
                <div class="border border-orange-200 rounded p-3 text-center bg-white shadow-sm">
                    <div class="text-2xl font-black text-orange-600">Grupo 4</div>
                    <div class="text-sm font-bold text-slate-700 mt-1">Sonido de PC Textos (computador 3, música y videos)</div>
                </div>
            </div>
        </div>
    </div>
</div>

<div class="bg-white p-6 rounded-xl shadow-sm border border-orange-100 mb-6">
    <h3 class="font-bold text-orange-800 mb-3"><i class="fa-solid fa-vial mr-2"></i>Pruebas antes del culto</h3>
    <div class="grid sm:grid-cols-2 gap-x-8">
        <ul class="space-y-2 text-slate-600 text-sm">
            <li class="flex items-start"><i class="fa-solid fa-check-circle text-orange-500 mt-1 mr-2"></i><span>Confirmar que las plantas de <strong>monitores y exteriores</strong> estén encendidas.</span></li>
            <li class="flex items-start"><i class="fa-solid fa-check-circle text-orange-500 mt-1 mr-2"></i><span>Probar los <strong>micrófonos de alabanza y dirección</strong>.</span></li>
            <li class="flex items-start"><i class="fa-solid fa-check-circle text-orange-500 mt-1 mr-2"></i><span>Probar que <strong>monitores y exteriores</strong> suenen correctamente.</span></li>
        </ul>
        <ul class="space-y-2 text-slate-600 text-sm">
            <li class="flex items-start"><i class="fa-solid fa-check-circle text-orange-500 mt-1 mr-2"></i><span>Probar que el <strong>sonido para internet</strong> esté viajando correctamente.</span></li>
            <li class="flex items-start"><i class="fa-solid fa-check-circle text-orange-500 mt-1 mr-2"></i><span>Garantizar que los <strong>in-ear</strong> de los músicos y el micrófono de <strong>talk back</strong> funcionen.</span></li>
            <li class="flex items-start"><i class="fa-solid fa-check-circle text-orange-500 mt-1 mr-2"></i><span>Poner <strong>música</strong> mientras inicia la oración en el templo (desde auxiliares, computador 3, Grupo de Muteo 4).</span></li>
        </ul>
    </div>
</div>

<div class="bg-white p-6 rounded-xl shadow-sm border border-orange-100">
    <h3 class="font-bold text-orange-800 mb-3"><i class="fa-solid fa-church mr-2"></i>Dinámica Durante el Culto</h3>
    <ul class="space-y-3 text-slate-600">
        <li class="flex items-start"><i class="fa-solid fa-check-circle text-orange-500 mt-1 mr-2"></i> <span><strong>Al Iniciar:</strong> Conectar y encender monitor de alabanza, conectar micrófono del pastor (receptor al lado de los instrumentos), probar sonido e in-ear de alabanza.</span></li>
        <li class="flex items-start"><i class="fa-solid fa-check-circle text-orange-500 mt-1 mr-2"></i> <span><strong>Alabanza:</strong> Bajar monitor izquierdo del altar. Activar Grupo 1, mutear Grupo 3. Cerrar canales sin uso. <strong>Habilitar el sonido ambiente</strong> cuando se detengan los instrumentos y en los momentos de aplausos.</span></li>
        <li class="flex items-start"><i class="fa-solid fa-check-circle text-orange-500 mt-1 mr-2"></i> <span><strong>Predicación:</strong> Subir monitor izquierdo. Activar Grupo 2. Mutear Grupo 1.</span></li>
        <li class="flex items-start"><i class="fa-solid fa-check-circle text-orange-500 mt-1 mr-2"></i> <span><strong>Altar:</strong> Visita el altar en la alabanza y la predicación para recibir indicaciones de los músicos o el predicador (subir o bajar algún micrófono o monitor).</span></li>
        <li class="flex items-start"><i class="fa-solid fa-check-circle text-orange-500 mt-1 mr-2"></i> <span><strong>Todo el culto:</strong> Ecualizar los micrófonos cuando sea necesario. Habilitar y deshabilitar grupos de muteo según el momento. <strong>Recorrer el templo</strong> para garantizar un sonido ideal en exteriores y monitores (ni muy fuerte ni muy bajo).</span></li>
    </ul>
</div>
<div class="mt-6 text-center"><button @click="abrir('checklist')" class="text-orange-700 font-bold underline hover:text-orange-900"><i class="fa-solid fa-list-check mr-1"></i>Ir al checklist de Sonido</button></div>
</template>
