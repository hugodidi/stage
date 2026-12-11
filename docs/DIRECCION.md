# Dirección de escenas reproducibles

## Guion de ejemplo

| Punto | Pregunta | Plano y texto | Entrada | Pausa |
|---|---|---|---:|---:|
| 0 | ¿Qué estoy viendo? | Objeto a la derecha y una frase a la izquierda | — | 2400 ms |
| 1 | ¿Cómo se reparte? | Plano general a la izquierda y gráfico a la derecha | 2600 ms | 3800 ms |
| 2 | ¿Qué cambia? | Detalle de una pieza, ángulo y unidad al lado | 3200 ms | 2600 ms |
| 3 | ¿Qué debo recordar? | Objeto centrado y conclusión en el espacio libre | 2400 ms | 3200 ms |

Haz que el encuadre explique el dato. Conserva la dirección de la luz y comprueba la orientación de las normales. Si algo blanco parece plano, reduce el brillo especular y busca detalle en las sombras. En gráficos usa una escala común, unidades, procedencia y valores legibles. Señala una simulación junto a la cifra.

## Contrato de movimiento

Cada índice entero de points define una parada estable. El punto de llegada con índice mayor define durationMs (1 a 600000, predeterminado 800) y ease (linear, smooth o cinematic) para ambos sentidos. holdMs (0 a 600000, predeterminado 2000) añade tiempo de lectura exclusivamente al montaje automático. El reproductor interpola una posición. Las escenas la reciben en draw(position). Si inviertes el sentido, las mismas posiciones deben producir los mismos píxeles.

Ejemplo completo de scene.js para dos puntos. La figura se mueve al centro antes de que aparezca la segunda frase. Mantén scene.css vacío y configura la entrada como linear para controlar la curva localmente.

```js
function createScene(root, points) {
  const title = document.createElement('h1')
  const ball = document.createElement('div')
  root.append(title, ball)
  root.style.background = '#101624'
  title.style.cssText = 'position:absolute;left:120px;top:380px;color:white;font:76px Arial;max-width:680px'
  ball.style.cssText = 'position:absolute;top:360px;width:360px;height:360px;border-radius:50%;background:#76e3ca'
  return {draw(x) {
    const t = Motion.phase(x, 0, 1)
    ball.style.left = Motion.mix(1460, 900, t)+'px'
    title.textContent = points[Math.round(x)].title
    title.style.opacity = 1-Motion.phase(x,.1,.4)+Motion.phase(x,.6,.95)
  }}
}
```

Motion.phase recorta al intervalo 0–1 y aplica por defecto una curva de quinto grado. Motion.mix interpola dos números. Para una cámara 3D interpola posición y objetivo por separado y usa interpolación esférica para cuaterniones. Evita acumular rotaciones por fotograma. Recalcula la proyección de las etiquetas con la cámara actual.

## Secuencia prerrenderizada

Si una escena 3D es demasiado costosa en directo, renderiza sus vistas en una carpeta externa assets/frames/. Con 2 segundos por transición a 24 fps usa 48 intervalos y 49 imágenes incluyendo los extremos. Comparte la última imagen con el tramo siguiente. Verifica los derechos sobre los activos. Para un movimiento ya suavizado mantén ease en linear.

```js
function createScene(root, points) {
  const canvas = document.createElement('canvas')
  canvas.width = 1920
  canvas.height = 1080
  root.append(canvas)
  const ctx = canvas.getContext('2d')
  return Motion.sequence(
    x => 'assets/frames/'+String(Math.round(x*48)).padStart(4,'0')+'.jpg',
    (image, x) => {
      ctx.drawImage(image, 0, 0, 1920, 1080)
      ctx.font = '56px Arial'
      ctx.fillStyle = 'white'
      ctx.fillText(points[Math.round(x)].title, 110, 150)
    }
  )
}
```

La función de pintura es síncrona. Motion.sequence decodifica cada imagen antes de pintar, descarta respuestas anteriores a la última presentada y expone ready() para exportar. Si usas fuentes en Canvas, espera también document.fonts.load antes de pintar. El tamaño en disco aumenta con los fotogramas. Prueba la reproducción en el equipo objetivo.

## Revisión

Con --review cada tira muestra el 0, 25, 50, 75 y 100 % del tiempo de una transición. Busca cruces de texto, saltos y recortes entre paradas. Revisa además la reproducción completa. Usa un visor independiente para el PDF y verifica el vídeo con FFmpeg.

```sh
ffprobe -v error -show_entries stream=codec_name,width,height,nb_frames,duration ../entrega/film.mp4
ffmpeg -v error -i ../entrega/film.mp4 -f null -
```

La duración esperada en ms es la suma de las pausas y todas las entradas salvo la primera. El codificador redondea hacia arriba a un fotograma completo.
