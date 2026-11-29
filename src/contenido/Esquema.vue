<!-- Esquema de conexiones y línea de tiempo del servicio. Contenido fijo: se edita aquí directamente. -->
<template>
<h2 class="text-3xl font-extrabold text-orange-800 mb-6 flex items-center gap-3"><i class="fa-solid fa-network-wired text-orange-500"></i> Esquema Técnico</h2>
<div class="grid md:grid-cols-2 gap-8">
    <div class="bg-white rounded-xl shadow-sm border border-orange-100 overflow-hidden">
        <div class="bg-orange-600 text-white px-5 py-3 font-bold text-lg">Ruta de Video</div>
        <div class="p-5">
            <ul class="space-y-4">
                <li class="border-b border-slate-100 pb-2">
                    <span class="font-bold text-slate-800">ATEM Blackmagic recibe:</span><br>
                    <span class="text-sm text-slate-600">Cam 1 (Templo), Cam Altar, Cam Cabina, PC Textos.</span>
                </li>
                <li class="border-b border-slate-100 pb-2">
                    <span class="font-bold text-slate-800">PC Transmisión (vMix) recibe:</span><br>
                    <span class="text-sm text-slate-600">Salida de ATEM (SDI), Cam 2 (Receptor HDMI).</span>
                </li>
                <li>
                    <span class="font-bold text-slate-800">Monitores Templo:</span><br>
                    <span class="text-sm text-slate-600">PC Transmisión ➡️ Splitter HDMI ➡️ 4 TVs.</span>
                </li>
            </ul>
        </div>
    </div>
    <div class="bg-white rounded-xl shadow-sm border border-orange-100 overflow-hidden">
        <div class="bg-slate-800 text-white px-5 py-3 font-bold text-lg">Ruta de Audio (X32)</div>
        <div class="p-5">
            <ul class="space-y-4">
                <li class="border-b border-slate-100 pb-2">
                    <span class="font-bold text-slate-800">Salidas Físicas:</span><br>
                    <span class="text-sm text-slate-600">Planta 1 (Templo), Planta 2 (Monitores Altar), Bafle 2do piso, Audífonos.</span>
                </li>
                <li>
                    <span class="font-bold text-orange-600">Salida Streaming:</span><br>
                    <span class="text-sm text-slate-600">Cable USB directo a PC Transmisión.</span>
                </li>
            </ul>
        </div>
    </div>
</div>

<!-- Línea de tiempo -->
<div class="mt-8 bg-white rounded-xl shadow-sm border border-orange-100 p-6">
    <h3 class="text-2xl font-bold text-orange-800 mb-1"><i class="fa-solid fa-timeline text-orange-500 mr-2"></i>Línea de tiempo del servicio</h3>
    <p class="text-sm text-slate-500 mb-6">Quién hace qué y cuándo. Las horas son relativas al inicio del culto.</p>
    <ul class="timeline">
        <li>
            <div class="font-extrabold text-orange-700">1 hora antes (domingos) · 30 min antes (entre semana)</div>
            <p class="text-sm text-slate-600"><strong>Todos llegan.</strong> Transmisión destapa y enciende equipos y entrega chalecos y radios. Cámaras ponen a cargar la Cámara 2 y la Power Bank. Sonido enciende la consola. Textos enciende el computador 3 y abre Holyrics.</p>
        </li>
        <li>
            <div class="font-extrabold text-orange-700">Antes de empezar</div>
            <p class="text-sm text-slate-600">Textos informa a Transmisión el último número de la IP. Sonido prueba micrófonos, monitores, in-ear, talk back y sonido de internet. Transmisión crea los eventos en YouTube y Facebook.</p>
        </li>
        <li>
            <div class="font-extrabold text-orange-700">5 minutos antes</div>
            <p class="text-sm text-slate-600"><strong>Cámaras listas</strong> en posición de inicio. Transmisión presiona la <strong>tecla I</strong> e inicia la transmisión.</p>
        </li>
        <li>
            <div class="font-extrabold text-orange-700">Inicio del culto · oración inicial</div>
            <p class="text-sm text-slate-600">Música en el templo hasta que inicia la oración (Grupo de Muteo 4). Cámara 1 sobre quien dirige.</p>
        </li>
        <li>
            <div class="font-extrabold text-orange-700">Alabanza</div>
            <p class="text-sm text-slate-600">Sonido: Grupo 1 activo, sonido ambiente en aplausos y cuando paran los instrumentos. Textos: letras a tiempo. Cámaras: grupo de alabanza y tomas generales del público.</p>
        </li>
        <li>
            <div class="font-extrabold text-orange-700">Predicación</div>
            <p class="text-sm text-slate-600">Sonido: Grupo 2 activo y Grupo 1 muteado. Textos: citas bíblicas apenas se mencionen. Transmisión: actualiza el nombre del video.</p>
        </li>
        <li>
            <div class="font-extrabold text-red-600">10 minutos antes de terminar</div>
            <p class="text-sm text-slate-600">Transmisión enciende la <strong>luz roja</strong> y manda la lista de peticiones y saludos al grupo de WhatsApp.</p>
        </li>
        <li>
            <div class="font-extrabold text-orange-700">Fin del culto</div>
            <p class="text-sm text-slate-600"><strong>Tecla F</strong> tras la oración final. Cuando termina el video de fin, se finaliza la transmisión. Luego cada área apaga y guarda sus equipos según su checklist.</p>
        </li>
    </ul>
</div>

<div class="mt-6 bg-blue-50 text-blue-800 p-4 rounded-xl text-sm flex gap-3 border border-blue-200">
    <i class="fa-solid fa-lightbulb text-xl text-blue-500 flex-shrink-0"></i>
    <p><strong>Recuerda:</strong> Este trabajo es para el Señor, hazlo con amor y compromiso.</p>
</div>
</template>
