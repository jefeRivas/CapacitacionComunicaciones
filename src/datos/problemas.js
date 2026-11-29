// Lista inicial de "Solución de problemas". Se usa solo si la base de datos aún no tiene problemas guardados;
// después se administran desde Configurar → Problemas.
export const DEFAULT_PROBLEMAS = [
    {
"id": "p1",
"problema": "No hay audio en YouTube / redes",
"causas": "Entrada de audio desactualizada en vMix, Cable USB, audio silenciado en vMix, enrutamiento de la X32, tecla F presionada.",
"revisar": "Buscar la entrada de audio en vMix y darle clic derecho y reset, Cable USB conectado; entrada de audio y Master activos (sin mute) en vMix; medidor de audio moviéndose; salida USB asignada en la X32."
    },
    {
"id": "p2",
"problema": "Los textos no aparecen en la transmisión",
"causas": "IP cambió, plugin desactivado, equipos en distinta red.",
"revisar": "Plugin activo en Holyrics (Herramientas > Plugins); copiar IP nuevamente y actualizarla en vMix (clic derecho en la entrada); ambos PCs en la misma red."
    },
    {
"id": "p3",
"problema": "Los textos salen tarde",
"causas": "Delay de Holyrics, aviso tardío.",
"revisar": "Da el clic o Enter justo antes de que se necesite el cambio; avisa a Transmisión oportunamente; ante una cita bíblica, búscala rápido."
    },
    {
"id": "p4",
"problema": "La letra se ve desordenada o cortada",
"causas": "Más de 4 renglones, minúsculas, signos al final.",
"revisar": "Máximo 4 renglones (salvo cánticos especiales); todo en MAYÚSCULAS; sin puntos, comas ni espacios al final de cada renglón."
    },
    {
"id": "p5",
"problema": "Se oyen los videos del PC en la transmisión pero no en la sala (o al revés)",
"causas": "Grupo de muteo del PC en la posición equivocada.",
"revisar": "Grupo de Muteo 4 (sonido de PC Textos) activo; cable de audio del PC a la consola firme; canal del PC con nivel."
    },
    {
"id": "p6",
"problema": "No se escucha al pastor",
"causas": "Micrófono apagado o sin batería, Grupo 2 muteado, canal 7.",
"revisar": "Micrófono conectado y encendido (receptor al lado de los instrumentos); pilas; canal 7 sin mute y Grupo 2 activo; fader y ganancia del canal."
    },
    {
"id": "p7",
"problema": "La alabanza no escucha su monitor o in-ear",
"causas": "Monitor sin conectar, volumen bajo, in-ear sin señal.",
"revisar": "Monitor de alabanza conectado y encendido; planta de monitores encendida; envíos de monitor en la X32; batería y conexión del in-ear; repetir la prueba de sonido."
    },
    {
"id": "p8",
"problema": "Cámara 2 se congela o se pixela",
"causas": "Pérdida de señal inalámbrica, batería baja, interferencia.",
"revisar": "Luz verde del transmisor y Power Bank; línea de vista con el receptor (cargador conectado bajo el escritorio); cable HDMI firme; batería de la cámara."
    },
    {
"id": "p9",
"problema": "Los camarógrafos no escuchan por radio",
"causas": "Radio sin carga, audífonos mal conectados.",
"revisar": "Radios puestos a cargar desde el inicio; audífonos conectados; prueba de comunicación antes de empezar."
    },
    {
"id": "p10",
"problema": "Audio y video desfasados",
"causas": "Retardo de la Cámara 2 o del procesamiento.",
"revisar": "Aplicar retraso de audio (Audio Delay) en vMix hasta sincronizar con los labios."
    },
    {
"id": "p11",
"problema": "La transmisión se corta o se ve entrecortada",
"causas": "Poco ancho de banda de subida, Wi-Fi, CPU saturada.",
"revisar": "Cable de red conectado; otros dispositivos usando internet; uso de CPU en vMix; reiniciar el stream y revisar YouTube Studio."
    },
    {
"id": "p12",
"problema": "La transmisión no aparece en YouTube o Facebook",
"causas": "Clave de transmisión incorrecta, evento no creado.",
"revisar": "Evento creado en YouTube y Facebook; clave pegada en el perfil Channel 2 de vMix; stream iniciado."
    },
    {
"id": "p13",
"problema": "Silbido / acople",
"causas": "Micrófono cerca de un parlante o monitor, ganancia o volumen muy alto.",
"revisar": "Bajar el fader del canal que acopla; alejar el micrófono; revisar la ecualización."
    },
    {
"id": "p14",
"problema": "Micrófono inalámbrico no suena",
"causas": "Baterías, canal muteado, grupo de muteo activo.",
"revisar": "Pilas nuevas; micrófono encendido; canal y grupo de muteo en la X32; receptor con señal."
    },
    {
"id": "p15",
"problema": "Se oye ruido o zumbido",
"causas": "Cable defectuoso o mal conectado, interferencia.",
"revisar": "Desconectar uno a uno para localizar el canal; cambiar el cable; separar cables de audio y de corriente."
    },
    {
"id": "p16",
"problema": "Pantallas del templo en negro",
"causas": "Splitter HDMI sin energía, televisores sin conectar, cable suelto, salida del PC.",
"revisar": "Televisores del templo conectados; splitter encendido; cables HDMI de los TVs; salida de video del PC de transmisión."
    },
    {
"id": "p17",
"problema": "Aparecen letras/avisos en la imagen de la Cámara 1",
"causas": "Información en pantalla (OSD) activada.",
"revisar": "Presionar el obturador para ocultarla."
    },
    {
"id": "p18",
"problema": "La Cámara 1 se ve negra",
"causas": "Protector del lente puesto, cámara apagada, falta de energía.",
"revisar": "Quitar el protector; que la cámara esté encendida; las 2 fuentes de energía (cámara y convertidor) conectadas."
    },
    {
"id": "p19",
"problema": "La imagen de una cámara se ve amarilla o azulada",
"causas": "Balance de blancos.",
"revisar": "Hacer el balance de blancos en las cámaras 1 y 2."
    }
];
