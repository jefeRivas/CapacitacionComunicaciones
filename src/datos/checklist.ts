// Puntos del Checklist por rol (Antes / Durante / Después). Cada punto tiene un identificador fijo:
// si se cambia el sentido de un punto, conviene darle un identificador nuevo para que aparezca sin marcar.
export type Punto = [string, string];   // [id, texto]
export interface SeccionCheck { id: string; title: string; icon: string; head: string; track: string; bar: string; antes: Punto[]; durante: Punto[]; despues: Punto[] }
export interface ColumnaCheck { key: 'antes' | 'durante' | 'despues'; label: string; icon: string; cls: string }
export const CHECK_DATA: SeccionCheck[] = [
    {
        id: 'cam', title: 'Cámaras', icon: 'fa-video',
        head: 'bg-orange-600', track: 'bg-orange-100', bar: 'bg-orange-500',
        antes: [
            ['c-a1', 'Llegar a tiempo (1 hora antes los domingos, media hora entre semana)'],
            ['c-a2', 'Solicitar chaleco y radio; radio cargado y audífonos puestos; probar comunicación con el operador en cabina'],
            ['c-a3', 'Poner a cargar la Cámara 2 y la Power Bank del transmisor'],
            ['c-a4', 'Revisar el estado y funcionamiento de los trípodes'],
            ['c-a5', 'Cámara 1: llevarla al centro del templo apuntando al altar, conectar las 2 fuentes de energía (cámara y convertidor), quitar el protector del lente y encenderla'],
            ['c-a6', 'Cámara 1: presionar el obturador para quitar las letras de la pantalla'],
            ['c-a7', 'Cámara 2: revisar batería, cable HDMI al transmisor y transmisor en la Power Bank con luz verde'],
            ['c-a8', 'Receptor inalámbrico HDMI encendido, con el cargador conectado bajo el escritorio'],
            ['c-a9', 'Cámara Altar: toma general fija y los 2 cables cargadores conectados'],
            ['c-a10', 'Cámara Cabina: 2 cables bajo el escritorio conectados y encuadre ajustado'],
            ['c-a11', 'Hacer balance de blancos a las cámaras 1 y 2 si es necesario'],
            ['c-a12', 'Cámaras en posición de inicio y listas 5 minutos antes del culto']
        ],
        durante: [
            ['c-u1', 'Siempre al menos una cámara apuntando al público y otra al altar'],
            ['c-u2b', 'Alabanza y predicador: variar tomas libremente (paneos horizontales, zoom y estáticas de diferentes planos)'],
            ['c-u3b', 'Público: solo tomas generales con la Cámara 2 desde una de las 2 esquinas del frente, mirando hacia los hermanos (sin tomas individuales ni de 2 personas, sin moverse por toda la iglesia)'],
            ['c-u4b', 'En los aplausos, toma general del público; a la persona mencionada, si está en el altar'],
            ['c-u5', 'Hacer planos detalle cuando se hable de un elemento de la iglesia (revista, viña)'],
            ['c-u6', 'Estar atento a los cambios del culto: dirección, alabanza, predicación, ministración'],
            ['c-u7', 'No salir del templo salvo que sea estrictamente necesario; si te sientas, usar la silla alta (cámara principal)']
        ],
        despues: [
            ['c-d1', 'Apagar bien la Cámara 1, la Cámara del Altar, la de Cabina y la Cámara 2'],
            ['c-d2', 'Apagar el transmisor de la Cámara 2 y el receptor inalámbrico HDMI; desconectar la Power Bank del transmisor'],
            ['c-d3', 'Poner el protector al lente de la Cámara 1'],
            ['c-d4', 'Poner los cobertores a las cámaras 1 y 2'],
            ['c-d5', 'Desconectar los cables de las cámaras y ubicarlas en el lugar correspondiente'],
            ['c-d6', 'Entregar al de transmisión el chaleco y el radio en buen estado'],
            ['c-d7', 'Notificar cualquier novedad o mejora que se pueda aplicar para el servicio']
        ]
    },
    {
        id: 'son', title: 'Sonido', icon: 'fa-sliders',
        head: 'bg-slate-800', track: 'bg-slate-200', bar: 'bg-slate-700',
        antes: [
            ['s-a1', 'Encender la consola X32 y luego confirmar que las plantas de monitores y exteriores estén encendidas'],
            ['s-a2', 'Conectar y encender el monitor de alabanza en el piso del altar'],
            ['s-a3', 'Conectar el micrófono del pastor (receptor ubicado al lado de los instrumentos)'],
            ['s-a4', 'Probar los micrófonos de alabanza y de dirección'],
            ['s-a5', 'Probar que monitores y exteriores suenen correctamente'],
            ['s-a6', 'Probar el sonido y el in-ear de cada músico y el micrófono de talk back'],
            ['s-a7', 'Revisar los grupos de muteo: 1 alabanza e instrumentos, 2 pastor, 3 dirección general, 4 sonido del PC'],
            ['s-a8', 'Verificar que el cable USB al PC de transmisión esté conectado y que el sonido llegue bien a internet'],
            ['s-a9', 'Poner música mientras inicia la oración en el templo (auxiliares, computador 3, Grupo de Muteo 4)']
        ],
        durante: [
            ['s-u1', 'Alabanza: bajar el monitor izquierdo del altar, activar Grupo 1, mutear Grupo 3 y cerrar canales sin uso'],
            ['s-u2', 'Habilitar el sonido ambiente cuando se detengan los instrumentos y en los aplausos'],
            ['s-u3', 'Predicación: subir el monitor izquierdo, activar Grupo 2 y mutear Grupo 1'],
            ['s-u4', 'Ecualizar los micrófonos cuando sea necesario'],
            ['s-u5', 'Recorrer el templo para que el sonido en exteriores y monitores no esté ni muy fuerte ni muy bajo'],
            ['s-u6', 'Visitar el altar en la alabanza y la predicación para recibir indicaciones (subir o bajar micrófonos o monitores)'],
            ['s-u7', 'Revisar que el sonido esté saliendo correctamente en internet']
        ],
        despues: [
            ['s-d1', 'Bajar los faders y mutear los canales antes de apagar'],
            ['s-d2', 'Apagar primero las plantas de potencia y después la consola'],
            ['s-d3', 'Apagar los micrófonos'],
            ['s-d4', 'Apagar y desconectar el monitor de alabanza y el receptor del micrófono del pastor'],
            ['s-d5', 'Revisar que los pianos y la batería estén apagados y desconectados'],
            ['s-d6', 'Cerrar y guardar los auriculares de la consola'],
            ['s-d7', 'Anotar fallas o mejoras de sonido para el próximo servicio']
        ]
    },
    {
        id: 'txt', title: 'Textos (Holyrics)', icon: 'fa-project-diagram',
        head: 'bg-amber-600', track: 'bg-amber-100', bar: 'bg-amber-500',
        antes: [
            ['t-a1', 'Encender el computador 3 y abrir Holyrics'],
            ['t-a2', 'Plugin de textos activo (Herramientas > Plugins)'],
            ['t-a3', 'Informar al de transmisión el último número de la IP'],
            ['t-a4', 'Poner música para reproducir en el templo (Grupo de Muteo 4)'],
            ['t-a5', 'Agregar las letras de los cánticos del día'],
            ['t-a6', 'Revisar las letras: todo en MAYÚSCULAS, máximo 4 renglones (salvo cánticos especiales), sin puntos, comas ni espacios al final del renglón'],
            ['t-a7', 'Biblia Reina Valera 1960 lista para la predicación y celular a la mano solo para buscar citas']
        ],
        durante: [
            ['t-u1', 'Avisar oportunamente al de transmisión cada vez que un texto deba ponerse o quitarse'],
            ['t-u2', 'Dar clic o Enter justo antes de que se necesite el cambio (tener en cuenta el delay)'],
            ['t-u3', 'Estar atento a la predicación: si mencionan parte de un texto bíblico, buscarlo y ponerlo a la mayor brevedad'],
            ['t-u4', 'Usar el celular únicamente para buscar citas bíblicas']
        ],
        despues: [
            ['t-d1', 'Cerrar Holyrics'],
            ['t-d2', 'Apagar correctamente el computador de textos'],
            ['t-d3', 'Anotar canciones nuevas o letras por corregir para el próximo servicio'],
            ['t-d4', 'Anotar fallas o mejoras de textos para el próximo servicio']
        ]
    },
    {
        id: 'trx', title: 'Transmisión (vMix / ATEM)', icon: 'fa-satellite-dish',
        head: 'bg-emerald-700', track: 'bg-emerald-100', bar: 'bg-emerald-600',
        antes: [
            ['x-a1', 'Destapar todos los equipos'],
            ['x-a2', 'Encender los interruptores de energía (3 de piso: largo blanco, cuadrado negro, cuadrado blanco)'],
            ['x-a3', 'Poner a cargar los radios'],
            ['x-a4', 'Prender las plantas de sonido'],
            ['x-a5', 'Prender el computador principal (transmisión) y su monitor'],
            ['x-a6', 'Conectar los televisores del templo'],
            ['x-a7', 'Prender el computador Blackmagic y el televisor pequeño'],
            ['x-a8', 'Abrir el archivo TRANSMISION de vMix y el programa de Blackmagic'],
            ['x-a9', 'Configurar el número de IP en los canales de texto y garantizar que se vean correctamente'],
            ['x-a10', 'YouTube Studio: crear el evento en vivo con título y descripción del Bloc de notas, cargar la miniatura que corresponda y copiar la clave de transmisión'],
            ['x-a11', 'vMix: perfil Channel 2, pegar la clave de transmisión, guardar y cerrar'],
            ['x-a12', 'Crear el evento en Facebook con las configuraciones pertinentes'],
            ['x-a13', 'Entregar chalecos y radios a los camarógrafos y garantizar que se puedan comunicar bien'],
            ['x-a14', 'Probar el video de intro (tecla I) y el de cierre (tecla F)'],
            ['x-a15', 'Iniciar grabación (si aplica)'],
            ['x-a16', 'Presionar la tecla I justo antes de iniciar e iniciar la transmisión 5 minutos antes del culto (X:55); verificar imagen y audio en las redes']
        ],
        durante: [
            ['x-u0', 'Revisar el sonido en las redes (YouTube y Facebook) y garantizar que esté saliendo bien'],
            ['x-u1', 'Cambiar de toma cada 30 segundos máximo'],
            ['x-u2b', 'Tomas del público: solo generales y de máximo 5 segundos'],
            ['x-u3', 'Actualizar el nombre del video cuando el predicador indique el nombre de la prédica'],
            ['x-u4', 'Monitorear que la transmisión en las redes se esté haciendo correctamente y que el sonido esté bien'],
            ['x-u5', 'Monitorear los comentarios en las redes y responder cuando sea necesario'],
            ['x-u6', 'Anotar peticiones y personas que envían saludos'],
            ['x-u7', 'Faltando 10 minutos para finalizar: encender la luz roja y mandar la lista de peticiones y saludos al grupo de WhatsApp']
        ],
        despues: [
            ['x-d1', 'Al finalizar la oración final (o si el pastor lo indica antes) presionar la tecla F'],
            ['x-d2', 'Cuando termine por completo el video de fin, finalizar la grabación (si aplica) y finalizar la transmisión'],
            ['x-d3', 'Asegurarse de que la transmisión se detuvo en YouTube y Facebook'],
            ['x-d4', 'Cerrar el navegador y vMix'],
            ['x-d5', 'Apagar correctamente los computadores y pantallas (transmisión y Blackmagic)'],
            ['x-d6', 'Desconectar los televisores del templo y apagar las plantas'],
            ['x-d7', 'Recibir los chalecos y radios, revisando que estén en buen estado'],
            ['x-d8', 'Apagar los interruptores de energía y tapar los equipos'],
            ['x-d9', 'Anotar fallas o mejoras de transmisión para el próximo servicio']
        ]
    }
];

export const COLS: ColumnaCheck[] = [
    { key: 'antes',   label: 'Antes',   icon: 'fa-regular fa-clock',  cls: 'text-orange-700' },
    { key: 'durante', label: 'Durante', icon: 'fa-solid fa-play',     cls: 'text-emerald-700' },
    { key: 'despues', label: 'Después', icon: 'fa-solid fa-power-off', cls: 'text-slate-700' }
];
