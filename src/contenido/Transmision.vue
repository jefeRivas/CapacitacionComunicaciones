<!-- Módulo de Transmisión (vMix, ATEM y redes). Contenido fijo: se edita aquí directamente. -->
<script setup lang="ts">
const abrir = (t: string) => window.openTab(t);
</script>

<template>
<h2 class="text-3xl font-extrabold text-orange-800 mb-6 flex items-center gap-3"><i class="fa-solid fa-satellite-dish text-orange-500"></i> Transmisión (vMix / ATEM)</h2>
<div class="space-y-6">
    <div class="bg-white p-6 rounded-xl border-l-4 border-orange-500 shadow-sm">
        <h3 class="text-xl font-bold text-orange-700 mb-2">1. Encendido de equipos</h3>
        <div class="grid md:grid-cols-2 gap-x-8">
            <ul class="list-disc pl-5 text-slate-600">
                <li>Destapar todos los equipos.</li>
                <li>Encender los interruptores de energía: 3 de piso (Largo blanco, Cuadrado negro, Cuadrado blanco).</li>
                <li>Poner a cargar los radios.</li>
                <li>Prender las plantas de sonido.</li>
            </ul>
            <ul class="list-disc pl-5 text-slate-600">
                <li>Prender el computador principal (Transmisión) y su monitor.</li>
                <li>Conectar los televisores del templo.</li>
                <li>Prender el computador Blackmagic y el televisor pequeño.</li>
                <li>Receptor inalámbrico HDMI (conectar cargador bajo el escritorio).</li>
            </ul>
        </div>
    </div>

    <div class="bg-white p-6 rounded-xl border border-orange-100 shadow-sm">
        <h3 class="text-xl font-bold text-orange-700 mb-4">2. Programas y configuración</h3>
        <div class="grid md:grid-cols-3 gap-6">
            <div>
                <h4 class="font-bold text-slate-800 mb-2"><i class="fa-solid fa-display text-orange-500 mr-1"></i> Abrir programas:</h4>
                <ul class="text-sm text-slate-600 space-y-1 list-disc pl-4">
                    <li>Archivo <strong>TRANSMISION</strong> de vMix.</li>
                    <li>Programa de Blackmagic en el computador de Blackmagic.</li>
                    <li>Configurar el número de <strong>IP</strong> en los canales de texto (clic derecho en la entrada) y garantizar que se vean correctamente.</li>
                </ul>
            </div>
            <div>
                <h4 class="font-bold text-slate-800 mb-2"><i class="fa-brands fa-youtube text-red-500 mr-1"></i> En YouTube Studio:</h4>
                <ul class="text-sm text-slate-600 space-y-1 list-disc pl-4">
                    <li>Crear evento en vivo.</li>
                    <li><strong>Título y Descripción:</strong> tomar del Bloc de notas.</li>
                    <li><strong>Cargar la miniatura</strong> que corresponda al culto.</li>
                    <li>Copiar <strong>Clave de Transmisión</strong>.</li>
                </ul>
            </div>
            <div>
                <h4 class="font-bold text-slate-800 mb-2"><i class="fa-brands fa-facebook text-blue-600 mr-1"></i> En Facebook:</h4>
                <ul class="text-sm text-slate-600 space-y-1 list-disc pl-4">
                    <li>Crear el evento en vivo con las configuraciones pertinentes.</li>
                </ul>
                <h4 class="font-bold text-slate-800 mt-4 mb-2"><i class="fa-solid fa-gear text-orange-500 mr-1"></i> En vMix:</h4>
                <ul class="text-sm text-slate-600 space-y-1 list-disc pl-4">
                    <li>Tuerca junto a 'Stream' > Perfil <strong>Channel 2</strong>.</li>
                    <li>Pegar clave de transmisión, guardar y cerrar.</li>
                </ul>
            </div>
        </div>
        <p class="mt-4 text-sm text-slate-600"><i class="fa-solid fa-walkie-talkie text-orange-500 mr-1"></i> <strong>Radios:</strong> entrega chalecos y radios a los camarógrafos y garantiza que se puedan comunicar bien.</p>
    </div>

    <div class="bg-slate-800 text-white p-6 rounded-xl shadow-md">
        <h3 class="text-xl font-bold mb-2">3. Inicio y cierre (Controles de Teclado vMix)</h3>
        <div class="grid md:grid-cols-2 gap-4 mt-4">
            <div class="bg-slate-700 p-4 rounded border border-slate-600">
                <div class="font-mono text-lg mb-1">Tecla I <i class="fa-solid fa-arrow-right mx-2 text-orange-400"></i> Video Intro</div>
                <p class="text-sm text-slate-300">Presiónala <strong>justo antes</strong> de iniciar la transmisión: habilita el intro en las redes y el intro del templo en los televisores internos.</p>
            </div>
            <div class="bg-slate-700 p-4 rounded border border-slate-600">
                <div class="font-mono text-lg mb-1">Tecla F <i class="fa-solid fa-arrow-right mx-2 text-orange-400"></i> Video Cierre</div>
                <p class="text-sm text-slate-300">Al finalizar la oración final (o si el pastor indica salir antes): <strong>mutea</strong> el sonido que sale a las redes y pone el video de fin, mientras en el templo queda la imagen de las cámaras.</p>
            </div>
        </div>
        <p class="mt-4 text-sm text-slate-300"><i class="fa-solid fa-clock"></i> Iniciar transmisión <strong>5 minutos antes</strong> del inicio del culto (por ejemplo, a las X:55).</p>
    </div>

    <div class="bg-white p-6 rounded-xl border border-orange-100 shadow-sm">
        <h3 class="text-xl font-bold text-orange-700 mb-4">4. Durante el culto</h3>
        <div class="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
            <div class="bg-orange-50 border border-orange-200 rounded-xl p-4">
                <h4 class="font-bold text-orange-900 mb-1"><i class="fa-solid fa-shuffle mr-1"></i> Ritmo de tomas</h4>
                <ul class="text-sm text-slate-700 list-disc pl-4 space-y-1">
                    <li>Cambiar de toma cada <strong>30 segundos máximo</strong>.</li>
                    <li>Tomas del público: <strong>solo generales</strong> (Cámara 2 desde una de las esquinas del frente, hacia los hermanos), <strong>máximo 5 segundos</strong>.</li>
                </ul>
            </div>
            <div class="bg-orange-50 border border-orange-200 rounded-xl p-4">
                <h4 class="font-bold text-orange-900 mb-1"><i class="fa-solid fa-eye mr-1"></i> Monitoreo</h4>
                <ul class="text-sm text-slate-700 list-disc pl-4 space-y-1">
                    <li>Verificar que la transmisión en las redes esté bien y que el sonido sea correcto.</li>
                    <li>Monitorear los comentarios y responder cuando sea necesario.</li>
                </ul>
            </div>
            <div class="bg-orange-50 border border-orange-200 rounded-xl p-4">
                <h4 class="font-bold text-orange-900 mb-1"><i class="fa-solid fa-pen mr-1"></i> Detalles en vivo</h4>
                <ul class="text-sm text-slate-700 list-disc pl-4 space-y-1">
                    <li>Actualizar el <strong>nombre del video</strong> cuando el predicador indique el nombre de la prédica.</li>
                    <li>Anotar <strong>peticiones</strong> y personas que envían <strong>saludos</strong>.</li>
                </ul>
            </div>
        </div>
        <div class="mt-4 bg-red-50 border border-red-200 rounded-xl p-4 text-sm text-red-900">
            <i class="fa-solid fa-lightbulb text-red-500 mr-2"></i><strong>Faltando 10 minutos para finalizar el culto:</strong> enciende la <strong>luz roja</strong> y envía la lista de peticiones y saludos al grupo de WhatsApp.
        </div>
    </div>

    <div class="bg-white p-6 rounded-xl border-l-4 border-slate-500 shadow-sm">
        <h3 class="text-xl font-bold text-slate-700 mb-2">5. Cierre y apagado</h3>
        <ol class="list-decimal pl-5 text-slate-600 space-y-1">
            <li>Presionar <strong>Tecla F</strong> al finalizar la oración final.</li>
            <li>Esperar a que termine por completo el video de fin y <strong>finalizar la transmisión</strong>.</li>
            <li>Asegurarse de que la transmisión se haya detenido en las redes.</li>
            <li>Apagar los equipos, desconectar los televisores del templo y apagar las plantas.</li>
            <li>Recibir los chalecos y radios, revisando que estén en buen estado.</li>
            <li>Apagar los interruptores de energía y tapar los equipos.</li>
        </ol>
    </div>
</div>
<div class="mt-6 text-center"><button @click="abrir('checklist')" class="text-orange-700 font-bold underline hover:text-orange-900"><i class="fa-solid fa-list-check mr-1"></i>Ir al checklist de Transmisión</button></div>
</template>
