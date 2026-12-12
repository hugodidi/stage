<p align="center"><img src="runtime/logo.svg" width="128" alt=""></p>

# STAGE

Base experimental para presentaciones web programables. El repositorio mantiene el reproductor, el compilador y una plantilla sintética. Crea y versiona cada presentación en su propio directorio externo.

## Herramientas de autoría

- [Taller para el ponente](docs/TALLER.md) permite editar textos, figuras y líneas, ajustar AutoSmooth en mallas compatibles, guardar .stg y exportar PDF, MP4 o JSON.
- [Guía de dirección](docs/DIRECCION.md) incluye ejemplos de animación reversible, gráficos y secuencias prerrenderizadas.
- [Skill stage-author](.agents/skills/stage-author/SKILL.md) describe la creación, revisión y entrega desde un proyecto externo.

## Abrir el Taller completo

Desde el repositorio con uv y Chromium instalados ejecuta el siguiente comando.

```sh
uv run --frozen python stage_player.py example/Antes-del-gesto.stg --studio
```

**Abrir** carga otra presentación. **Guardar** descarga una copia .stg y regenera el PDF y las miniaturas. **Exportar** permite obtener PDF, vídeo MP4 con FFmpeg o el manifiesto JSON. **Presentar** permite elegir **Una ventana** a pantalla completa o **Dos ventanas** con consola privada y salida pública. Puedes cambiar de modo sin guardar ni perder la diapositiva. El Taller utiliza el servidor local de stage_player.py y las dependencias de este repositorio.

## Proyección automática

Con el repositorio completo y uv, el lanzador inicia una sesión temporal de Chromium. **Presentar → Dos ventanas** coloca la consola en la pantalla principal y solicita pantalla completa en la segunda. Si hay varias, se prioriza la externa de mayor resolución lógica. Los permisos de gestión de ventanas se limitan al origen local de esa sesión.

Si el sistema informa de dos monitores duplicados, STAGE pide confirmación para extender el escritorio durante la presentación. Al cerrar la ventana pública intenta recuperar la duplicación. Se incluyen adaptadores para GNOME, Windows y macOS. El funcionamiento depende de los permisos y del controlador gráfico. Consulta [las indicaciones para cada sistema y el modo manual](docs/TALLER.md#en-sala).

El parámetro `--browser` permite usar el navegador predeterminado y colocar las ventanas a mano.

## Reproducción portátil

Un archivo .stg es un ZIP de STAGE v1. Contiene stage.json, los archivos editables en source/ y la presentación compilada en player/. La identificación interna comprueba formato y versión, sin autenticar al autor. Abre solo archivos de confianza. El lanzador necesita Python 3.11 o posterior y un navegador moderno. Las escenas WebGL 2 necesitan aceleración gráfica para una reproducción fluida.

| Sistema | Abrir la presentación |
|---|---|
| Windows | `py stage_player.py charla.stg` |
| macOS y Linux | `python3 stage_player.py charla.stg` |
| Con uv | `uv run --no-project --python 3.12 stage_player.py charla.stg` |

Cada paquete incluye su propio Taller. El reproductor del repositorio usa la interfaz local actualizada al abrirlo. Para actualizar una presentación antigua recompílala con `uv run --frozen python stage.py pack ../charla.stg ../actualizada.stg`.

El lanzador extrae una copia temporal y abre un servidor en la interfaz local. Mantén abierta la terminal. En la sesión gestionada puedes salir cerrando la ventana principal. En modo navegador finaliza el servidor con Ctrl+C. Se ha probado en Linux con Chromium y monitores virtuales. La integración con pantallas físicas queda por comprobar.

## Compilar con uv

Instala uv y ejecuta estos comandos desde el repositorio. Usa Chromium en PATH, especifica su ruta en la variable CHROMIUM o instala la versión de Playwright con `uv run --frozen playwright install chromium`. Si no hay ninguno, se usa Google Chrome del sistema. La primera instalación requiere conexión.

```sh
uv sync --frozen
uv run --frozen python stage.py init ../estudio
uv run --frozen python stage.py pack ../estudio ../charla.stg
uv run --frozen python stage.py open ../charla.stg
```

Para recuperar los archivos editables usa `uv run --frozen python stage.py unpack ../charla.stg ../copia`. Para aplicar una descarga del Taller usa `uv run --frozen python stage.py pack ../charla.stg ../revision.stg --manifest ../deck.json`. Conserva el original. La salida requiere una ruta nueva.

También puedes compilar una carpeta en vez de un archivo.

```sh
uv run --frozen python stage.py build ../estudio ../ensayo-01
uv run --frozen python -m http.server 3000 --bind 127.0.0.1 --directory ../ensayo-01
```

Abre el puerto 3000 de 127.0.0.1 en Chromium. El servidor solo distribuye archivos locales. Para repetir la compilación elige otro destino nuevo. Para presentar sin Internet lleva el directorio completo, Python y Chromium ya instalados y una copia independiente de slides.pdf. Comprueba el PDF en otro visor.

Pulsa **Dos ventanas** o **2** para separar la proyección. Si hace falta, mueve la ventana pública al proyector y pulsa **F** dentro de ella para entrar en pantalla completa. Pulsa **Una ventana** o **1** en la consola para volver al modo de una sola pantalla. Esc sale de pantalla completa. Usa flechas izquierda/derecha, PageUp/PageDown o espacio para avanzar. P congela o reanuda la transición, B oculta la salida. El reloj mide el tiempo desde la apertura o el primer cambio en ensayo. Las miniaturas saltan al destino. Al cerrar la ventana pública se recupera el ensayo en la consola.

**Privacidad.** El paquete de ensayo contiene notas privadas y todos los archivos de assets. Distribuye solo el PDF revisado. Usa únicamente proyectos de confianza. Las escenas son JavaScript con el mismo origen que la consola y sus permisos web. La política de contenido limita recursos, pero no aísla código hostil.

## STL y controles de escena

Al compilar, AutoSmooth genera un GLB junto a cada STL de assets/. Respeta coordenadas y aristas marcadas. Las escenas deben cargar el GLB para mostrar las normales suaves. El Taller edita texto y transformaciones de las capas que registra la escena. Consulta [las APIs de edición y geometría](docs/CAPAS.md).

## Exportar y revisar

Cada compilación incluye slides.pdf y storyboard.jpg. Añade --review para inspeccionar cinco muestras por transición. Para obtener también film.mp4 instala FFmpeg con libx264 y usa --movie. El vídeo se genera a 1920 × 1080 sin sonido. Se admiten 24, 25, 30 y 60 fps. --manifest permite usar la descarga del Taller sin reemplazar el archivo original.

```sh
uv run --frozen python stage.py build ../estudio ../revision --review
uv run --frozen python stage.py build ../estudio ../pelicula --movie --fps 24
```

## Decisiones provisionales

- HTML y JavaScript clásico mantienen el reproductor pequeño y permiten proyectar sin instalar una aplicación de escritorio. La colocación de ventanas es manual. Evaluar una aplicación nativa si se necesita selección automática de monitores.
- Una posición absoluta permite reconstruir cualquier punto. El reproductor interpola posiciones adyacentes durante 800 ms por defecto. Una nueva orden interrumpe desde la posición visible, con salto inmediato si queda más de una unidad. La consola conserva el destino mientras la ventana pública dibuja. En vivo solo se renderiza una escena y la consola muestra una miniatura del destino.
- Chromium y Playwright capturan cada punto a 1920 × 1080. Pillow ensambla un PDF rasterizado sin texto seleccionable. El uso de memoria durante la compilación crece con el número de páginas. La plantilla proyecta geometría 3D con Canvas 2D y ordenación por profundidad. No necesita motor WebGL.

## Verificación y límites

Ejecuta `uv run --frozen python -m unittest -v`. Se comprueban el Taller, las curvas, la exportación de vídeo (con FFmpeg y ffprobe), el manifiesto vacío, compilación sin recursos externos, cambio de ventana, navegación reversible con igualdad de capturas, pantalla negra y recuperación de ensayo. Prueba manualmente el mando, el proyector y la legibilidad. Pendientes la restauración tras reinicio, validación de desbordamientos, presupuestos de recursos, importación de escenas glTF arbitrarias y extensiones de datos. No hay certificación de uso en directo.
