# Capas editables y modelos

El tercer argumento de `createScene(root, points, layers)` ofrece controles de composición. Usa identificadores estables por objeto y llama a estos métodos en draw. Los cambios se guardan en points[i].layers. Las posiciones, escalas y ángulos se interpolan entre paradas. Cada parada conserva su propio ajuste. Si hay que mantenerlo durante varios planos, repítelo en cada punto implicado.

## Texto

Para el DOM asigna el contenido y después registra el elemento. La plantilla contiene un ejemplo. Usa un contenedor separado si ya necesitas transformaciones CSS propias.

```js
heading.textContent = points[Math.round(position)].title
layers.dom('Cabecera', heading, 'title')
```

En Canvas 2D configura font, textAlign y fillStyle antes de dibujar. El ancho se expresa en píxeles. El último parámetro asocia el texto con el campo title o caption. Omítelo para guardar una etiqueta independiente por punto. Las cajas de selección asumen texto horizontal.

```js
layers.label('Cabecera', ctx, points[Math.round(position)].title, 110, 340, 950, 'title')
layers.label('Eje', ctx, 'Tiempo (s)', 160, 890, 500)
```

## Modelos

Registra el centro y el tamaño aproximado de la zona seleccionable en coordenadas del lienzo. Aplica la transformación devuelta al dibujar. Agrupa el objeto completo, incluidos sus marcadores, bajo la misma transformación.

```js
const edit = layers.model('Volumen', 1280, 540, 620, 740)
const center = [1280 + edit.x, 540 + edit.y]
const yawRadians = cameraAngle + edit.yaw * Math.PI / 180
const scale = baseScale * edit.scale
```

## AutoSmooth

La compilación de assets/pieza.stl escribe assets/pieza.stl.glb en la salida. El archivo incluye posiciones, normales e índices. Se conservan las unidades numéricas del STL sin asumir milímetros. Convierte a metros al importar si corresponde. No se altera el original. El nombre con sufijo .stl.glb queda reservado para la salida automática.

El algoritmo une esquinas que comparten una arista con exactamente dos caras de orientación coherente y un ángulo entre normales menor que el umbral. Pondera las normales por ángulo de esquina. Mantiene independientes las piezas que solo se tocan en un punto y descarta triángulos degenerados. El valor inicial es 45°. Usa un ángulo menor para superficies mecánicas con pliegues sutiles y uno mayor si la curvatura aparece facetada. No repara grietas ni orientaciones invertidas.

```sh
uv run --frozen python stage.py build ../pieza ../revision --smooth-angle 38
```

Con --no-smooth se omite la conversión. Para cargar una copia generada por STAGE desde una escena, usa `await StageMesh.fromSTL('assets/pieza.stl')` durante la preparación. El resultado contiene positions y normals como Float32Array e indices como Uint32Array. Guarda la última posición solicitada por draw y redibuja tras la carga. Devuelve la promesa de preparación desde ready para capturar un estado completo. Puedes usar también un cargador glTF estándar. Evita materiales de sombreado plano si quieres ver el suavizado.

Una escena con geometría precalculada puede usar directamente `autosmooth.smooth(triangles, angle)` en Python antes de empaquetar el modelo. Recibe un array de forma (caras, 3, 3) y devuelve vértices, normales e índices. Comprueba los reflejos con la misma cámara y luz antes y después.

### Suavizado editable en el Taller

Pasa la malla como sexto argumento de `layers.model`. El Taller usa su atributo `smoothAngle` para mostrar el control. En geometrías precalculadas pasa un objeto con el ángulo usado para generar las normales. El valor cero solicita sombreado plano. La escena debe enviar las nuevas posiciones, normales e índices a la GPU si cambia la malla.

```js
// Una vez, durante la carga de recursos
const mesh = await StageMesh.fromSTL('assets/pieza.stl')
const surface = StageMesh.surface(mesh)
let previous

// Dentro de draw, con recursos preparados
const edit = layers.model('Volumen', 1280, 540, 620, 740, mesh)
const geometry = surface(edit.smoothAngle)
if (geometry !== previous) {
  uploadBuffers(geometry.positions, geometry.normals, geometry.indices)
  previous = geometry
}
```

Implementa `uploadBuffers` con el renderizador de tu escena. Crea una función `surface` por malla. La primera edición prepara la conectividad y separa los vértices por esquina para poder endurecer aristas ya suavizadas. La función reutiliza el último resultado y devuelve los datos originales al recuperar el ángulo inicial. El ajuste de superficie cambia en el punto medio de cada transición. Las transformaciones mantienen la interpolación habitual.

## Cuadros superpuestos

El Taller guarda los formatos en `textStyles` en la raíz de deck.json y los cuadros en `points[i].textBoxes`. Las claves de estilo son `title`, `subtitle` y `body`. Cada una admite `font`, `size`, `weight` y `color`. Un cuadro lleva identificador único `id`, texto `text`, esquina superior izquierda `x` e `y`, ancho `w`, alto `h` y alineación opcional `align`. El campo opcional `free` contiene un estilo completo para texto literal. El reproductor añade los cuadros sobre la escena del punto más cercano. No hace falta registrarlos en draw. Las etiquetas de escena reemplazadas o eliminadas quedan ocultas mediante `layers[id].hidden`.

## Figuras y animación

Los cuadros pueden llevar un atributo `shape` con valor `rect`, `ellipse`, `triangle`, `diamond`, `line` o `arrow`. Usa `fill` y `stroke` como colores hexadecimales o null, `strokeWidth` en píxeles, `opacity` entre 0 y 1, `angle` en grados y `dash` vacío, `dashed` o `dotted`. El radio de esquina de un rectángulo es `radius`. El campo `text` puede quedar vacío. `fontScale` multiplica el tamaño del estilo y `tint` sustituye su color en ese cuadro.

Para controlar la animación desde una escena, añade un atributo `anchor` a los cuadros vinculados y llama a `layers.place` durante draw. Usa identificadores independientes del texto y conserva los valores del manifiesto al calcular cada fotograma. La escena decide en qué orden se dibujan las figuras. El texto se superpone y sigue la traslación y la opacidad del contexto.

```js
const box = points[i].textBoxes?.find(b => b.id === 'referencia')
if (box) {
  ctx.save()
  ctx.globalAlpha = avance
  layers.place(ctx, {...box, x:box.x + 60*(1-avance)})
  ctx.restore()
}
```

Para una curva de datos usa `shape: 'path'` y pasa como tercer argumento de `layers.place` la lista de pares de coordenadas normalizadas dentro del cuadro. El Taller mantiene el cálculo de la trayectoria en la escena.
