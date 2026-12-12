# Del primer ensayo al vídeo

## Preparar el proyecto

Con Python y Chromium configurados según el README, ejecuta desde la carpeta de la herramienta los comandos siguientes. Para un proyecto existente omite la primera línea y sustituye las rutas.

```sh
uv run --frozen python stage.py init ../pieza
uv run --frozen python stage.py build ../pieza ../prueba
uv run --frozen python -m http.server 3000 --bind 127.0.0.1 --directory ../prueba
```

En Chromium abre el puerto 3000 de 127.0.0.1 y elige **Taller**. Si recibes una carpeta ya compilada, solo necesitas el último comando con esa carpeta.

## Montar sin editar código

1. Pulsa una miniatura para situarte en una parada. Arrastra la barra para inspeccionar el recorrido y pulsa **Reproducir** para ensayarlo seguido. Al cruzar la mitad de una transición se selecciona el punto más cercano.
2. Crea cuadros con **＋ Texto** o **＋ Texto libre**. Haz doble clic sobre el texto para escribir en el lienzo. El nombre del índice identifica el punto en la consola y algunas escenas también lo dibujan. Las notas son privadas. Las miniaturas son capturas de la última compilación.
3. **Entrada** controla los milisegundos desde el punto anterior. Empieza con 1200 ms para cambiar la composición o 3000 ms para una órbita. La primera parada carece de entrada. La curva suave de quinto grado reduce la aceleración al inicio y al final. Para material ya animado elige lineal.
4. **Pausa en vídeo** fija cuánto tiempo se mantiene el punto en la reproducción continua y en el MP4. En la presentación en vivo decides tú cuándo avanzar. Deja tiempo para leer la frase en voz alta. Para evitar que el último fotograma quede fuera del vídeo, da a la última pausa al menos un fotograma.
5. Activa **Margen 5 %**. Revisa esquinas, pies de gráfico y anotaciones. Es una guía privada. No aparece en la exportación.
6. Pulsa **Descargar deck.json** antes de abandonar la pestaña. El navegador descarga una copia privada con la lista de puntos y sus campos, incluidas las notas. Los cambios viven en memoria y la consola original sigue intacta. Conserva el manifiesto original si tiene metadatos adicionales en la raíz.

## Aplicar cambios

En otra terminal, indica la ruta de la descarga y usa una carpeta de salida nueva. Conserva scene.js, scene.css y assets/ del proyecto. Puedes usar una carpeta compilada como fuente de estos tres elementos si suministras el manifiesto descargado.

```sh
uv run --frozen python stage.py build ../pieza ../corte-02 --manifest ~/Downloads/deck.json --review
uv run --frozen python stage.py build ../pieza ../entrega --manifest ~/Downloads/deck.json --movie --fps 24
```

Revisa storyboard.jpg, las tiras de review/ y slides.pdf antes de generar la versión final. Guarda la descarga aprobada en el proyecto como deck.json tras conservar copia de la anterior. Para el vídeo se necesita FFmpeg con libx264. La salida es silenciosa.

## En sala

Abre la consola de la nueva compilación y prueba las flechas, P para pausar y B para pantalla negra. Mueve la ventana pública al proyector y pulsa F allí. Comprueba que las notas solo están en la pantalla privada. Cierra la ventana pública para ensayar la recuperación. Mantén una copia de slides.pdf fuera del equipo. No compartas la carpeta del ponente con el público.

## Componer una diapositiva

Pulsa una miniatura para detenerte exactamente en un punto. Arrastra un rótulo o un modelo dentro de la previsualización. Usa **Capa activa** si hay elementos superpuestos. Para ajustar tras un clic sobre la capa, las flechas desplazan un píxel y Mayús con flechas desplaza diez. Las coordenadas relativas se expresan en el lienzo de 1920 × 1080.

### Texto y formato

- Pulsa **＋ Texto** para crear un cuadro en la diapositiva actual. Escribe una o varias líneas. Con **Esc**, **Ctrl+Intro** o un clic fuera terminas la edición. Para volver a escribir haz doble clic en el cuadro o usa el campo **Texto**.
- En **Estilos de texto de la presentación** elige la fuente, el tamaño, el peso y el color de cada estilo. El cambio se aplica a todos los cuadros Markdown del documento. Coloca un espacio después de `#` o `##`. El selector **Formato** cambia el estilo de la primera línea.
- En **＋ Texto libre** puedes escoger fuente, tamaño, peso y color propios. Los signos de Markdown se muestran literalmente. Para que la tipografía se conserve en otro ordenador, elige una fuente incluida en la escena o instalada en ambos equipos.
- Arrastra el cuadro para colocarlo. Arrastra la esquina inferior derecha para redimensionarlo o escribe **Ancho** y **Alto**. Si aparece el aviso de recorte, aumenta la altura o reduce el tamaño de letra. Puedes alinear el texto a la izquierda, al centro o a la derecha.
- Pulsa **Eliminar texto** o **Supr** con el cuadro seleccionado en el lienzo. Los rótulos que la escena registra también se pueden editar. Si les aplicas Markdown, dimensiones o alineación propias pasan a ser cuadros fijos sobre la escena en ese punto. Los textos incrustados en imágenes o vídeos quedan fuera del editor.

Prueba estas tres líneas en un cuadro Markdown amplio.

```md
# Primer plano
## El detalle que cambia
Un gesto **breve** y una pausa *larga*.
```

### AutoSmooth

Selecciona el modelo en **Capa activa**. Debajo de **Giro** puedes activar **AutoSmooth** y mover **Ángulo de suavizado**. Compara los reflejos en el mismo plano. Reduce el ángulo para conservar aristas y súbelo para disimular facetas. Apagar el interruptor muestra caras planas y conserva el último ángulo. **Original** recupera las normales iniciales. Se guarda por modelo y por diapositiva. El control aparece en mallas que registran su ángulo y aplican el ajuste. Consulta [CAPAS.md](CAPAS.md) para integrar una malla.

### Historial y guardado

**Ctrl+Z** deshace y **Ctrl+Mayús+Z** rehace. En macOS usa **⌘** en lugar de Ctrl. También puedes usar los botones de la cabecera. Un arrastre completo cuenta como un cambio. El historial conserva hasta 200 cambios en la pestaña y se vacía al recargar.

Para guardar, descarga el manifiesto desde el Taller y crea un nuevo .stg. El archivo que abriste se conserva intacto.

```sh
uv run --frozen python stage.py pack ../charla.stg ../editada.stg --manifest ../deck.json
uv run --frozen python stage.py open ../editada.stg
```
