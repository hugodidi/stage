# Del primer ensayo al vídeo

## Abrir el Taller

Con uv y Chromium configurados según el README, ejecuta desde la carpeta de la herramienta el siguiente comando. Puedes sustituir la ruta por otro .stg de confianza.

```sh
uv run --frozen python stage_player.py example/Antes-del-gesto.stg --studio
```

El Taller abre el archivo en una copia de trabajo local. Mantén abierta la terminal. A la izquierda están las diapositivas, en el centro el lienzo y a la derecha las propiedades de la selección. Los botones inferiores permiten avanzar, retroceder o ensayar el montaje.

- **Abrir** o **Ctrl+O** carga otro .stg en la misma ventana. Guarda antes de cambiar de archivo. Abre solo archivos de confianza porque cada presentación puede incluir JavaScript.
- **Guardar** o **Ctrl+S** genera una copia .stg con todos los recursos y notas, actualiza miniaturas, consola y PDF y descarga el resultado. Conserva el original en disco. La copia omite los vídeos y las tiras de revisión del montaje previo.
- **Exportar** genera un PDF o un MP4 sin sonido a 24 fps con los cambios actuales. El vídeo necesita FFmpeg con libx264 y puede tardar varios minutos. También puedes descargar el manifiesto JSON con las notas privadas.
- **Presentar** permite elegir entre una y dos ventanas desde la diapositiva actual. Incluye los cambios pendientes de guardar.

La versión servida como carpeta estática permite descargar el JSON. Las operaciones de archivo requieren el servidor local de stage_player.py. Para guardar .stg y exportar PDF o vídeo utiliza el repositorio completo con uv.

## Montar sin editar código

1. Pulsa una miniatura para situarte en una parada. Arrastra la barra para inspeccionar el recorrido y pulsa **Reproducir** para ensayarlo seguido. Al cruzar la mitad de una transición se selecciona el punto más cercano.
2. Crea cuadros con **Texto** o **Texto libre**. Haz doble clic sobre el texto para escribir en el lienzo. El nombre del índice identifica el punto en la consola y algunas escenas también lo dibujan. Las notas son privadas. Las miniaturas son capturas de la última compilación.
3. **Entrada** controla los milisegundos desde el punto anterior. Empieza con 1200 ms para cambiar la composición o 3000 ms para una órbita. La primera parada carece de entrada. La curva suave de quinto grado reduce la aceleración al inicio y al final. Para material ya animado elige lineal.
4. **Pausa en vídeo** fija cuánto tiempo se mantiene el punto en la reproducción continua y en el MP4. En la presentación en vivo decides tú cuándo avanzar. Deja tiempo para leer la frase en voz alta. Para evitar que el último fotograma quede fuera del vídeo, da a la última pausa al menos un fotograma.
5. Activa **Márgenes**. Revisa esquinas, pies de gráfico y anotaciones. Es una guía privada. No aparece en la exportación.
6. Pulsa **Guardar** antes de abandonar la pestaña. El navegador iniciará la descarga al terminar de regenerar las vistas.

## Compilación opcional desde el manifiesto

Si prefieres usar la terminal, elige **Exportar → Manifiesto JSON**. Conserva scene.js, scene.css y assets/ del proyecto. Indica la ruta de la descarga y usa una carpeta de salida nueva.

```sh
uv run --frozen python stage.py build ../pieza ../corte-02 --manifest ~/Downloads/deck.json --review
uv run --frozen python stage.py build ../pieza ../entrega --manifest ~/Downloads/deck.json --movie --fps 24
```

Revisa storyboard.jpg, las tiras de review/ y slides.pdf antes de generar la versión final. Guarda la descarga aprobada en el proyecto como deck.json tras conservar copia de la anterior. Para el vídeo se necesita FFmpeg con libx264. La salida es silenciosa.

## En sala

Para ensayar en privado, pulsa **Consola** en el panel de propiedades. Al presentar desde el Taller elige uno de estos modos.

- **Presentar → Una ventana** ocupa la pantalla con la presentación. Pulsa **2** para abrir una ventana pública separada o **Esc** para volver al Taller.
- **Presentar → Dos ventanas** conserva la consola en la pantalla del ponente. El lanzador de escritorio intenta proyectar automáticamente. Si el navegador bloquea la apertura, permite las ventanas emergentes para el servidor local de STAGE.
- Para cambiar de dos ventanas a una, pulsa **Una ventana** o **1** en la consola. La ventana pública se cierra y la presentación ocupa la pantalla del ponente. El cambio conserva la diapositiva. Si cierras solo la ventana pública, la consola vuelve al ensayo privado. **Terminar** devuelve el control al Taller.

La consola muestra la diapositiva actual, las notas privadas, el tiempo transcurrido y una vista de la siguiente diapositiva. Las miniaturas proceden del último guardado. Usa las flechas, **P** para pausar una transición y **B** para activar o desactivar la pantalla negra.

### Pantallas duplicadas y proyectores

Cuando el escritorio está clonado, las dos pantallas comparten una imagen. El lanzador puede pedir permiso para cambiar temporalmente de duplicación a extensión si detecta exactamente dos salidas en espejo. El sistema puede mostrar el fondo de escritorio o ventanas abiertas durante ese cambio. Cierra antes el contenido sensible.

- **Ubuntu y GNOME** usan la interfaz DisplayConfig de Mutter a través de `busctl`. Se conservan el modo, la escala y la orientación activos. Para confirmar se utiliza Zenity o Tk.
- **Windows** usa la configuración de pantallas del sistema. **macOS** usa CoreGraphics para desactivar temporalmente la duplicación. Estos adaptadores se han probado con simulaciones.
- **Otros escritorios** pueden usar la colocación automática si ya están extendidos y Chromium permite identificar las pantallas. Algunos gestores de ventanas impiden moverlas por código.

STAGE intenta restaurar la duplicación cuando se cierra la ventana pública o termina la sesión. Si cambias la disposición manualmente, desconectas una pantalla o fuerzas el cierre del proceso, revisa la configuración del sistema. En Ubuntu puedes hacerlo en **Configuración → Pantallas**.

Comprueba la proyección antes de exponer. En la sesión gestionada, si STAGE no consigue confirmar la separación, mantiene ocultas las notas. En ese caso activa el escritorio extendido, mueve la ventana pública al proyector, pulsa **F** dentro de ella y comprueba la salida antes de pulsar **Mostrar notas**.

Para usar la gestión manual desde el principio ejecuta `uv run --frozen python stage_player.py ejemplo.stg --studio --browser`. También se usa el navegador predeterminado si falta el entorno de escritorio de STAGE. En este modo comprueba la separación antes de abrir la consola. Si compartes pantalla por videollamada, comparte únicamente la ventana pública. El archivo .stg y el manifiesto JSON contienen las notas.

## Componer una diapositiva

Pulsa una miniatura para detenerte exactamente en un punto. Arrastra un rótulo o un modelo dentro de la previsualización. Usa **Capa activa** si hay elementos superpuestos. Para ajustar tras un clic sobre la capa, las flechas desplazan un píxel y Mayús con flechas desplaza diez. Las coordenadas relativas se expresan en el lienzo de 1920 × 1080.

### Texto y formato

- Pulsa **Texto** para crear un cuadro en la diapositiva actual. Escribe una o varias líneas. Con **Esc**, **Ctrl+Intro** o un clic fuera terminas la edición. Para volver a escribir haz doble clic en el cuadro o usa el campo **Texto**.
- En **Estilos de texto** elige la fuente, el tamaño, el peso y el color de cada estilo. El cambio se aplica a todos los cuadros Markdown del documento. Coloca un espacio después de `#` o `##`. El selector **Formato** cambia el estilo de la primera línea.
- En **Texto libre** puedes escoger fuente, tamaño, peso y color propios. Los signos de Markdown se muestran literalmente. Para que la tipografía se conserve en otro ordenador, elige una fuente incluida en la escena o instalada en ambos equipos.
- Arrastra el cuadro para colocarlo. Arrastra la esquina inferior derecha para redimensionarlo o escribe **Ancho** y **Alto**. Si aparece el aviso de recorte, aumenta la altura o reduce el tamaño de letra. Puedes alinear el texto a la izquierda, al centro o a la derecha.
- Pulsa el icono de papelera o **Supr** con el cuadro seleccionado en el lienzo. Los rótulos que la escena registra también se pueden editar. Si les aplicas Markdown, dimensiones o alineación propias pasan a ser cuadros fijos sobre la escena en ese punto. Los textos incrustados en imágenes o vídeos quedan fuera del editor.

Prueba estas tres líneas en un cuadro Markdown amplio.

```md
# Primer plano
## El detalle que cambia
Un gesto **breve** y una pausa *larga*.
```

### Figuras y líneas

Pulsa **Figuras** y elige rectángulo, elipse, rombo, triángulo, línea o flecha. **Línea** también está en la barra superior. Arrastra la figura para moverla y la esquina inferior derecha para redimensionarla. Usa el panel de propiedades para cambiar el giro, el relleno, el borde, el grosor, la opacidad y el tipo de trazo. Los rectángulos admiten esquinas redondeadas. Haz doble clic para poner texto dentro.

Las curvas animadas mantienen la trayectoria que calcula la escena. El Taller permite modificar su trazo y sus dimensiones. En diapositivas con muchos elementos superpuestos usa **Capa activa**. Los estilos globales se ajustan en **Estilos de texto**. Cada cuadro puede tener una escala de letra y un color propios. Desactiva **Color propio** para recuperar el color global.

### AutoSmooth

Selecciona el modelo en **Capa activa**. Debajo de **Giro** puedes activar **AutoSmooth** y mover **Ángulo de suavizado**. Compara los reflejos en el mismo plano. Reduce el ángulo para conservar aristas y súbelo para disimular facetas. Apagar el interruptor muestra caras planas y conserva el último ángulo. **Original** recupera las normales iniciales. Se guarda por modelo y por diapositiva. El control aparece en mallas que registran su ángulo y aplican el ajuste. Consulta [CAPAS.md](CAPAS.md) para integrar una malla.

### Historial y guardado

**Ctrl+Z** deshace y **Ctrl+Mayús+Z** rehace. En macOS usa **⌘** en lugar de Ctrl. También puedes usar los botones de la cabecera. Un arrastre completo cuenta como un cambio. El historial conserva hasta 200 cambios en la pestaña y se vacía al recargar.

Los cambios viven en memoria hasta que pulses **Guardar**. Conserva la última descarga .stg para seguir trabajando otro día.
