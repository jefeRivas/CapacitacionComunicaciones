<!-- Inicio: bienvenida, cómo usar la plataforma, elegir rol y video de inducción. Contenido fijo: se edita aquí directamente. -->
<script setup lang="ts">
const abrir = (t: string) => window.openTab(t);
</script>

<template>
<div class="bg-white rounded-2xl shadow-sm border border-orange-100 p-6 sm:p-10 text-center">
    <h2 class="text-3xl font-extrabold text-orange-800 mb-4">¡Hola! Bienvenido al equipo 🤝</h2>
    <p class="text-lg text-slate-600 max-w-2xl mx-auto mb-8">
        Esta es tu plataforma de capacitación. Aquí encontrarás guías paso a paso para operar los equipos durante los servicios. Elige tu rol, estudia el módulo y úsalo como guía durante el servicio con el <strong>Checklist</strong>.
    </p>

    <!-- Cómo usar -->
    <div class="grid sm:grid-cols-3 gap-4 max-w-4xl mx-auto mb-10 text-left">
        <div class="bg-orange-50 border border-orange-200 rounded-xl p-4">
            <div class="w-9 h-9 rounded-full bg-orange-500 text-white font-extrabold flex items-center justify-center mb-2">1</div>
            <h3 class="font-bold text-orange-800">Estudia tu módulo</h3>
            <p class="text-sm text-slate-600 mt-1">Elige tu rol abajo y lee el paso a paso con calma antes del servicio.</p>
        </div>
        <div class="bg-orange-50 border border-orange-200 rounded-xl p-4">
            <div class="w-9 h-9 rounded-full bg-orange-500 text-white font-extrabold flex items-center justify-center mb-2">2</div>
            <h3 class="font-bold text-orange-800">Usa el Checklist</h3>
            <p class="text-sm text-slate-600 mt-1">El día del servicio marca lo que vas completando: <em>Antes, Durante y Después</em>. Tu avance se guarda en tu dispositivo.</p>
        </div>
        <div class="bg-orange-50 border border-orange-200 rounded-xl p-4">
            <div class="w-9 h-9 rounded-full bg-emerald-500 text-white font-extrabold flex items-center justify-center mb-2">3</div>
            <h3 class="font-bold text-emerald-800">Evalúate</h3>
            <p class="text-sm text-slate-600 mt-1">Responde la Evaluación y recibe recomendaciones de qué módulo repasar.</p>
        </div>
    </div>

    <!-- Elige tu rol -->
    <h3 class="text-xl font-bold text-orange-800 mb-4">¿Cuál es tu rol hoy?</h3>
    <div class="grid grid-cols-2 lg:grid-cols-4 gap-4 max-w-4xl mx-auto mb-10">
        <button @click="abrir('camaras')" class="group bg-white border-2 border-orange-200 hover:border-orange-500 hover:shadow-md rounded-xl p-5 transition-all">
            <i class="fa-solid fa-video text-3xl text-orange-500 mb-2"></i>
            <div class="font-extrabold text-slate-800">Cámaras</div>
            <div class="text-xs text-slate-500 mt-1">Cubrir público y altar</div>
        </button>
        <button @click="abrir('textos')" class="group bg-white border-2 border-orange-200 hover:border-orange-500 hover:shadow-md rounded-xl p-5 transition-all">
            <i class="fa-solid fa-project-diagram text-3xl text-amber-500 mb-2"></i>
            <div class="font-extrabold text-slate-800">Textos</div>
            <div class="text-xs text-slate-500 mt-1">Letras y citas en Holyrics</div>
        </button>
        <button @click="abrir('transmision')" class="group bg-white border-2 border-orange-200 hover:border-orange-500 hover:shadow-md rounded-xl p-5 transition-all">
            <i class="fa-solid fa-satellite-dish text-3xl text-emerald-600 mb-2"></i>
            <div class="font-extrabold text-slate-800">Transmisión</div>
            <div class="text-xs text-slate-500 mt-1">vMix, ATEM y redes</div>
        </button>
        <button @click="abrir('sonido')" class="group bg-white border-2 border-orange-200 hover:border-orange-500 hover:shadow-md rounded-xl p-5 transition-all">
            <i class="fa-solid fa-sliders text-3xl text-slate-700 mb-2"></i>
            <div class="font-extrabold text-slate-800">Sonido</div>
            <div class="text-xs text-slate-500 mt-1">Consola X32</div>
        </button>
    </div>

    <div class="flex flex-wrap justify-center gap-3 mb-10">
        <button @click="abrir('checklist')" class="bg-orange-500 hover:bg-orange-600 text-white font-bold py-2.5 px-6 rounded-full shadow transition-transform hover:-translate-y-0.5"><i class="fa-solid fa-list-check mr-2"></i>Ir al Checklist</button>
        <button @click="abrir('esquema')" class="bg-white border-2 border-orange-300 text-orange-700 hover:bg-orange-50 font-bold py-2.5 px-6 rounded-full transition-colors"><i class="fa-solid fa-timeline mr-2"></i>Ver línea de tiempo del servicio</button>
        <button @click="abrir('problemas')" class="bg-white border-2 border-slate-300 text-slate-600 hover:bg-slate-50 font-bold py-2.5 px-6 rounded-full transition-colors"><i class="fa-solid fa-screwdriver-wrench mr-2"></i>Algo falló</button>
    </div>

    <div class="aspect-video w-full max-w-3xl mx-auto bg-slate-100 rounded-xl overflow-hidden shadow-inner border border-slate-200">
      <iframe
        class="w-full h-full"
        src="https://www.youtube.com/embed/u1klCPSyoFw?si=CCIW4UeDulbUmhle"
        title="YouTube video player"
        frameborder="0"
        allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
        referrerpolicy="strict-origin-when-cross-origin"
        allowfullscreen>
      </iframe>
    </div>
    <p class="text-sm text-slate-400 mt-3"><i class="fa-solid fa-info-circle"></i> Observa el video de inducción general antes de comenzar.</p>
    <p class="text-xs text-slate-400 mt-2">Tip: en el celular puedes deslizar hacia los lados para cambiar de sección.</p>
</div>
</template>
