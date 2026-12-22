# Plan pendiente: guía de OBS (Mac Mini M4)

**Estado: en pausa.** Nada de esto está aplicado en la app, que hoy explica vMix.
Fecha de estas notas: 22 de diciembre de 2026.

El computador Windows con vMix está fallando, así que se transmite con OBS desde la Mac Mini M4 (vMix no se puede instalar en Mac).
La meta es volver a vMix si se logra reparar. Falta decidir si se sigue con OBS o con vMix.

**Para retomarlo:** completar la sección 3, compartir los archivos en el chat y pedir: *"Lee OBS.md y ejecuta el plan"*.

> ⚠️ **Este repositorio es público.** Nunca subir aquí la clave de transmisión, el archivo `service.json`, direcciones IP, contraseñas ni la copia del perfil de OBS.

## 1. Cómo se transmite hoy

Marcas: ✅ confirmado por el líder o por el archivo de configuración · ❓ falta confirmar.

### Conexiones
- ✅ Cámara 1 (principal), Cámara 2 (móvil del templo) y Cámara 3 (cabina): cada una con su capturadora, a un hub USB y de ahí a la Mac. **No se usa el ATEM.**
- ✅ Sonido: cable USB de la X32 directo a la Mac.
- ✅ Holyrics entrega dos salidas:
  - **Subtítulos:** van abajo en la imagen, para internet.
  - **Textos:** el texto completo, para los televisores del templo.
- ✅ El computador de Holyrics tiene IP fija: ya no hay que cambiarla en cada culto.
- ✅ Salidas de la Mac: monitor principal (OBS), monitor auxiliar (todas las escenas) y televisores del templo (con el proyector de OBS).

### Configuración de OBS
- ✅ Perfil `IglesiaMMM`, 1920x1080 a 30 cuadros, audio 48 kHz estéreo a 160 kbps, codificador de video de Apple (H.264).
- ✅ Reconexión automática: 25 intentos, cada 2 segundos.
- ✅ YouTube se transmite desde OBS; Facebook, desde un plugin ❓ (nombre pendiente).
- ✅ Otro plugin ejecuta reglas automáticas (disparadores) para que los televisores muestren el texto completo y a internet vayan los subtítulos ❓ (nombre y reglas pendientes).

### Teclas

| Tecla | Qué hace | ¿Necesita Enter? |
|---|---|---|
| ⌘ I | Pone el video de intro al aire. También se usa para el cierre | No |
| 1 | Cámara 1 (principal), en la vista previa | Sí |
| 2 | Cámara 2 (móvil del templo), en la vista previa | Sí |
| 3 | Cámara 3 (cabina), en la vista previa | Sí |
| 5 | Lema, en la vista previa ❓ | Sí ❓ |
| Enter | Pasa la vista previa al aire | — |
| ⌘ T | Pone los textos sobre la escena que está al aire | No |
| ⌘ S | Quita los textos | No |

- ✅ En el perfil, ⌘ I está asignada a **Iniciar transmisión** y a **Transición**. La selección de la escena del intro debe estar en el archivo de escenas ❓.
- ✅ No hay tecla para detener la transmisión.

### Inicio
1. Presionar **⌘ I**: el intro sale al aire de inmediato, con su propio sonido y sin el de la X32.
2. Iniciar también la transmisión de Facebook en el plugin.
3. Verificar imagen y sonido en YouTube y Facebook.

### Durante el culto
1. Presionar 1, 2 o 3 y revisar la toma en la vista previa.
2. Presionar **Enter** para sacarla al aire.
3. **⌘ T** para poner los textos y **⌘ S** para quitarlos.

### Cierre
1. Presionar **⌘ I**: se usa el mismo video del intro, porque aún no está cargado el de cierre. A internet deja de salir el sonido del templo.
2. Al terminar el video, detener YouTube en OBS y Facebook en el plugin ❓.
3. Confirmar que la transmisión se detuvo en las dos redes.

## 2. Diferencias con vMix

| | vMix | OBS |
|---|---|---|
| Intro | Tecla I | ⌘ I |
| Cierre | Tecla F, con video de fin | ⌘ I, con el mismo video del intro |
| Cámaras | ATEM y receptor HDMI | Tres capturadoras por USB |
| Facebook | — | Plugin aparte |
| IP de Holyrics | Se ajustaba en cada culto | Fija |

## 3. Lo que falta

**Archivos y datos (cuando se tenga la Mac a la mano):**
- [ ] Archivo de escenas: en OBS, *Colección de escenas > Exportar*. Compartirlo en el chat, **no subirlo al repositorio**.
- [ ] Nombre del plugin de Facebook y cómo se inicia y se detiene. Tapar la clave en las capturas.
- [ ] Nombre del plugin de reglas y captura de cada regla.
- [ ] Video de cierre, si se va a cargar uno propio.

**Preguntas:**
- [ ] ¿Los televisores del templo muestran el video al presionar ⌘ I, tanto en el inicio como en el cierre?
- [ ] ¿⌘ T y ⌘ S también cambian lo que se ve en los televisores, o eso lo hacen solo las reglas?
- [ ] ¿La tecla 5 (lema) va primero a la vista previa, como las cámaras?
- [ ] ¿La Cámara 2 sigue usando el transmisor y el receptor HDMI inalámbricos?
- [ ] ¿Se sigue prendiendo el computador de Blackmagic y el televisor pequeño para algo?
- [ ] ¿La clave de YouTube es siempre la misma o se crea un evento con clave nueva en cada culto?
- [ ] ¿Se graba el culto en la Mac?
- [ ] ¿Qué problemas han tenido con OBS y cómo los resolvieron?

**Seguridad y pruebas (sin transmitir en público):**
- [ ] Restablecer la clave de YouTube, porque se compartió en un chat, y comprobar que OBS conecta con la nueva.
- [ ] Escribir un número en un comentario de YouTube y ver si OBS cambia la vista previa.
- [ ] Presionar ⌘ T y ⌘ S con el navegador al frente: también son atajos del navegador (pestaña nueva y guardar).
- [ ] Guardar en un lugar privado una copia de las escenas y del perfil. El perfil puede incluir la clave.

## 4. Plan para la app

### Decisión previa
- **Opción A (recomendada): las dos guías.** En Configurar se elige el programa activo y la app muestra *"Hoy transmitimos con: OBS"* o *"vMix"*. La otra guía queda como respaldo.
- **Opción B: solo OBS.** Se reemplaza lo de vMix.
- **Opción C: volver a vMix.** No se crea la guía de OBS; solo se revisa si la IP fija cambia los pasos de Textos.

### Qué se debe ajustar

| Archivo | Qué cambiar |
|---|---|
| `src/contenido/Transmision.vue` | Título, encendido (Blackmagic, receptor HDMI), programas, IP, teclas y cierre |
| `src/contenido/Esquema.vue` | Rutas de video y audio, y línea de tiempo (IP, teclas I y F) |
| `src/contenido/Textos.vue` | Pasos de informar la IP |
| `src/contenido/Inicio.vue` | Descripción "vMix, ATEM y redes" |
| `src/datos/checklist.ts` | Transmisión: `x-a7`, `x-a8`, `x-a9`, `x-a11`, `x-a14`, `x-a16`, `x-d1`, `x-d4`, `x-d5`. Textos: `t-a3`. Según la Cámara 2: `c-a8`, `c-d2` |
| `src/datos/problemas.ts` | `p1`, `p2`, `p10`, `p11`, `p12`, y sumar los problemas propios de OBS (capturadora, hub USB, plugins) |
| `src/datos/evaluacion.ts` | Preguntas sobre la tecla I, la tecla F, los 10 minutos finales (menciona vMix), cuándo se inicia y el software central (hoy marca "OBS Studio" como incorrecta) |

**Ojo con Problemas:** `problemas.ts` es solo la lista inicial. Si ya hay problemas guardados en la base de datos, se editan desde *Configurar → Problemas*; cambiar el archivo no basta.

### Orden de trabajo
1. Completar la sección 3 y corregir la sección 1.
2. Elegir la opción A, B o C.
3. Hacer los cambios en una rama, sin borrar lo de vMix si se elige la A.
4. Actualizar las pruebas y correrlas todas.
5. Mostrar capturas al líder y pasar a `main` solo con su aprobación.
6. Después, el **reto de la semana** y el simulador **"¿Qué harías?"**, con preguntas del programa activo.

Condiciones de siempre: solo planes gratuitos y sin afectar el resto de la aplicación.
