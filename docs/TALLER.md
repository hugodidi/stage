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
2. Ajusta título y subtítulo. La escena debe leer esos campos al dibujar. Los textos escritos directamente en scene.js permanecen fijos. Las notas son privadas. Las miniaturas son capturas de la última compilación.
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

Cambia **Texto en pantalla** o la escala del elemento. En los modelos también puedes girar el conjunto. Restablecer devuelve la transformación inicial y conserva el texto. Las capas dependen de la escena. Solo se pueden mover los elementos que esta registra. Para añadirlos consulta CAPAS.md.

Para guardar, descarga el manifiesto desde el Taller y crea un nuevo .stg. El archivo que abriste se conserva intacto.

```sh
uv run --frozen python stage.py pack ../charla.stg ../editada.stg --manifest ../deck.json
uv run --frozen python stage.py open ../editada.stg
```
