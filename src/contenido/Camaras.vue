<!-- Módulo de Cámaras. Contenido fijo: se edita aquí directamente. -->
<script setup lang="ts">
const abrir = (t: string) => window.openTab(t);
</script>

<template>
<h2 class="text-3xl font-extrabold text-orange-800 mb-2 flex items-center gap-3"><i class="fa-solid fa-video text-orange-500"></i> Manejo de Cámaras</h2>
<div class="bg-orange-100 border border-orange-200 text-orange-900 rounded-xl px-4 py-3 mb-6 text-sm font-semibold">
    <i class="fa-solid fa-bullseye mr-2"></i>Regla de oro: en todo momento debe haber <strong>al menos una cámara apuntando al público y otra al altar</strong>.
</div>
<div class="bg-white border-2 border-orange-300 rounded-xl px-4 py-3 mb-6 text-sm text-slate-700">
    <p class="font-extrabold text-orange-800 mb-1"><i class="fa-solid fa-bullhorn mr-2 text-orange-500"></i>Cámara 2: tomas del público solo generales</p>
    <ul class="space-y-1">
        <li><i class="fa-solid fa-check text-emerald-600 mr-2"></i><strong>Público:</strong> solo tomas generales, desde una de las 2 esquinas del frente, mirando hacia donde están sentados los hermanos.</li>
        <li><i class="fa-solid fa-check text-emerald-600 mr-2"></i><strong>Alabanza y predicador:</strong> tomas libres (ángulos, acercamientos, detalles).</li>
        <li><i class="fa-solid fa-xmark text-red-600 mr-2"></i>Nada de tomas individuales ni de 2 personas del público, ni moverse por toda la iglesia.</li>
    </ul>
</div>

<div class="grid grid-cols-1 md:grid-cols-2 gap-6">
    <div class="bg-white rounded-xl p-6 shadow-sm border-l-4 border-orange-500">
        <h3 class="text-xl font-bold text-orange-700 mb-3"><i class="fa-regular fa-clock mr-2"></i>1. Preparación Previa</h3>
        <p class="text-slate-600 mb-2">Llegar con al menos <strong>1 hora de anticipación</strong> los domingos y media hora en semana.</p>
        <ul class="list-disc pl-5 text-slate-600 space-y-1">
            <li>Poner a cargar la <strong>Cámara 2</strong>.</li>
            <li>Poner a cargar la <strong>Power Bank</strong> (alimenta el transmisor de la Cámara 2).</li>
            <li>Solicitar el <strong>chaleco y el radio</strong>.</li>
            <li>Revisar el correcto estado y funcionamiento de los <strong>trípodes</strong>.</li>
            <li>Prender las cámaras y hacer el <strong>balance de blancos</strong> en las cámaras 1 y 2 si es necesario.</li>
            <li>Ubicar las cámaras en <strong>posición de inicio</strong> y tenerlas listas <strong>5 minutos antes</strong> de iniciar el culto.</li>
        </ul>
    </div>
    <div class="bg-white rounded-xl p-6 shadow-sm border-l-4 border-orange-500">
        <h3 class="text-xl font-bold text-orange-700 mb-3"><i class="fa-solid fa-headset mr-2"></i>2. Comunicación</h3>
        <ul class="list-disc pl-5 text-slate-600 space-y-1">
            <li>Tener el radio debidamente cargado.</li>
            <li>Uso obligatorio de audífonos.</li>
            <li>Mantener una comunicación continua con el operador en cabina.</li>
            <li>Estar atento a los <strong>cambios del culto</strong>: dirección, alabanza, predicación, ministración.</li>
            <li>Solo salir del templo cuando sea <strong>estrictamente necesario</strong>.</li>
            <li>Si te vas a sentar, usa la <strong>silla alta</strong> (aplica para la cámara principal).</li>
        </ul>
    </div>
</div>

<h3 class="text-2xl font-bold text-orange-800 mt-8 mb-4">3. Configuración por Cámara</h3>
<div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
    <div class="bg-orange-50 p-5 rounded-xl border border-orange-200">
        <h4 class="font-bold text-orange-900 mb-2">Cámara 1 (Centro)</h4>
        <ul class="text-sm text-slate-700 space-y-1 list-disc pl-4">
            <li>Llevar la cámara al centro del templo y apuntar hacia el altar.</li>
            <li>Conectar las 2 fuentes de energía: cámara y convertidor.</li>
            <li>Quitar el protector del lente y encender la cámara.</li>
            <li><strong>Presionar el obturador</strong> para quitar las letras de la pantalla.</li>
        </ul>
    </div>
    <div class="bg-orange-50 p-5 rounded-xl border border-orange-200">
        <h4 class="font-bold text-orange-900 mb-2">Cámara 2 (Esquinas)</h4>
        <ul class="text-sm text-slate-700 space-y-1 list-disc pl-4">
            <li>Revisar estado de la batería.</li>
            <li>Verificar que esté conectado el cable HDMI al transmisor.</li>
            <li>Transmisor conectado a la Power Bank (Luz Verde activa).</li>
            <li>Ubicarse en una de las <strong>2 esquinas del frente</strong> de la iglesia, mirando hacia donde están sentados los hermanos.</li>
            <li>Público: <strong>solo tomas generales</strong> de todos los que están en la iglesia. Sin tomas individuales ni de 2 personas, y sin moverse por toda la iglesia.</li>
            <li>Alabanza y predicador: tomas libres (paneos, zoom, detalles).</li>
        </ul>
    </div>
    <div class="bg-orange-50 p-5 rounded-xl border border-orange-200">
        <h4 class="font-bold text-orange-900 mb-2">Cámara Altar</h4>
        <ul class="text-sm text-slate-700 space-y-1 list-disc pl-4">
            <li>Mantener encuadre fijo todo el culto con toma general.</li>
            <li>Conectar los 2 cables cargadores.</li>
        </ul>
    </div>
    <div class="bg-orange-50 p-5 rounded-xl border border-orange-200">
        <h4 class="font-bold text-orange-900 mb-2">Cámara Cabina</h4>
        <ul class="text-sm text-slate-700 space-y-1 list-disc pl-4">
            <li>Conectar 2 cables bajo el escritorio.</li>
            <li>Ajustar encuadre según el momento del culto.</li>
        </ul>
    </div>
</div>

<h3 class="text-2xl font-bold text-orange-800 mb-4">4. Buenas tomas</h3>
<div class="grid sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
    <div class="bg-white border border-orange-100 rounded-xl p-4 shadow-sm">
        <i class="fa-solid fa-arrows-left-right text-orange-500 text-xl mb-2"></i>
        <h4 class="font-bold text-slate-800">Varía los planos</h4>
        <p class="text-sm text-slate-600 mt-1">Paneos horizontales, zoom y tomas estáticas de diferentes planos, según la necesidad del momento.</p>
    </div>
    <div class="bg-white border border-orange-100 rounded-xl p-4 shadow-sm">
        <i class="fa-solid fa-hands-clapping text-orange-500 text-xl mb-2"></i>
        <h4 class="font-bold text-slate-800">Atento al momento</h4>
        <p class="text-sm text-slate-600 mt-1">En los aplausos, toma general del público. Si mencionan a alguien en específico, enfócalo cuando esté en el altar.</p>
    </div>
    <div class="bg-white border border-orange-100 rounded-xl p-4 shadow-sm">
        <i class="fa-solid fa-magnifying-glass-plus text-orange-500 text-xl mb-2"></i>
        <h4 class="font-bold text-slate-800">Planos detalle</h4>
        <p class="text-sm text-slate-600 mt-1">Cuando se hable de un elemento de la iglesia (por ejemplo la revista o la viña), haz un plano detalle.</p>
    </div>
    <div class="bg-white border border-orange-100 rounded-xl p-4 shadow-sm">
        <i class="fa-solid fa-users text-orange-500 text-xl mb-2"></i>
        <h4 class="font-bold text-slate-800">Público</h4>
        <p class="text-sm text-slate-600 mt-1">Solo tomas generales con la Cámara 2, desde una de las 2 esquinas del frente hacia los hermanos. Nada de tomas individuales ni de 2 personas. En transmisión, estas tomas duran máximo 5 segundos.</p>
    </div>
</div>

<h3 class="text-2xl font-bold text-orange-800 mb-4">5. Durante la Transmisión</h3>
<div class="table-wrapper bg-white mb-8">
    <table>
        <thead>
            <tr><th>Momento</th><th>Acción de Cámara</th></tr>
        </thead>
        <tbody>
            <tr><td>Inicio / Dirección</td><td>Mantener enfocada a la persona que dirige.</td></tr>
            <tr><td>Alabanza</td><td>Enfocar grupo de alabanza oportunamente con cámara 1. Cámara 2: tomas libres de la alabanza o toma general del público desde una esquina.</td></tr>
            <tr><td>Oración / Ofrendas</td><td>Enfocar al director con la cámara 2 mientras la cámara 1 continúa con la alabanza.</td></tr>
            <tr><td>Predicación</td><td><strong>Cámara 1:</strong> Fija al predicador.<br><strong>Cámara 2:</strong> Tomas de apoyo del predicador y del altar, o toma general del público desde una esquina.</td></tr>
            <tr><td>Aplausos o menciones</td><td>Toma general del público que aplaude. A la persona mencionada, si está en el altar.</td></tr>
        </tbody>
    </table>
</div>

<h3 class="text-2xl font-bold text-orange-800 mb-4">6. Al Finalizar</h3>
<div class="bg-white rounded-xl p-6 shadow-sm border-l-4 border-slate-500">
    <ol class="list-decimal pl-5 text-slate-600 space-y-1">
        <li>Apagar bien las cámaras y desconectarlas de la energía.</li>
        <li>Desconectar la <strong>Power Bank</strong> del transmisor.</li>
        <li>Tapar bien las cámaras y ubicarlas en sus puestos.</li>
        <li>Entregar al de transmisión el <strong>chaleco y el radio</strong>, garantizando su buen estado.</li>
    </ol>
</div>
<div class="mt-6 text-center"><button @click="abrir('checklist')" class="text-orange-700 font-bold underline hover:text-orange-900"><i class="fa-solid fa-list-check mr-1"></i>Ir al checklist de Cámaras</button></div>
</template>
