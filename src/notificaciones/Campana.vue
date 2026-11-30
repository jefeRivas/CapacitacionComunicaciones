<!-- Botón de la campana en el encabezado: activa o desactiva las notificaciones en este dispositivo.
     Solo aparece cuando las notificaciones están configuradas en el servidor. -->
<script setup lang="ts">
import { computed } from 'vue';
import { estado } from '../estado.ts';
import { db } from '../firebase.ts';
import { esIOS, esInstalada, pushSoportado, pushActivo, alternarNotificaciones } from './push.ts';

const visible = computed(() => !!estado.pushVapid && !!db && (pushSoportado() || (esIOS && !esInstalada())));
const activo = computed(() => (estado.pushCambio, pushActivo()));   // se recalcula cuando cambia el registro
</script>

<template>
    <button id="notif-btn" :class="['hdr-btn', { 'notif-on': activo }]" :style="{ display: visible ? '' : 'none' }" aria-label="Notificaciones" :title="activo ? 'Notificaciones activadas' : 'Activar notificaciones'" @click="alternarNotificaciones">
        <i :class="activo ? 'fa-solid fa-bell' : 'fa-regular fa-bell'"></i><span class="hidden md:inline">Avisos</span>
    </button>
</template>
