---
name: stage-author
description: Crea, dirige y revisa una presentación local de STAGE. Úsala al diseñar escenas, editar el ritmo de un deck, importar una secuencia visual o exportar PDF y MP4 desde stage.py.
---

# Autoría de una presentación

Lee AGENTS.md y docs/DIRECCION.md en la raíz de la herramienta. Mantén por separado herramienta, fuente de la presentación y compilaciones. Trabaja con una carpeta externa y una salida nueva en cada iteración. Con un proyecto existente inspecciona el manifiesto y revisa el código antes de ejecutarlo. Solo crea una plantilla si aún no hay presentación.

1. Resume el público, la idea de cierre y los datos autorizados. Para cada parada identifica una afirmación comprobable, su evidencia y qué debe quedar visible en el PDF. Identifica gráficos de ejemplo y simulaciones.
2. Dibuja la secuencia como una tabla de punto, plano, posición del texto, duración de entrada y pausa. Reserva los movimientos largos para explicar cambios espaciales. Si hay una sola pieza importante, deja que la cámara se acerque y mantén quieto el rótulo durante su lectura.
3. Edita deck.json, scene.js, scene.css y assets/ en el proyecto. Usa Motion.phase y Motion.mix con posición absoluta. Para secuencias de imágenes usa Motion.sequence y ready(). No dupliques una curva ya aplicada. Nunca envíes recursos a terceros. Los datos públicos y los privados solo se separan por el campo notes.
4. Ejecuta desde la herramienta `uv run --frozen python stage.py build ../proyecto ../revision-01 --review`. Inspecciona storyboard.jpg y las bandas de review/. Abre el PDF en otro visor. Si el título cruza el sujeto, ajusta la ventana de opacidad y repite. Si un dato clave vive solo a mitad de camino añade un punto estable.
5. Comprueba en studio.html los cambios de dirección, la curva y los márgenes. En index.html ensaya avance, pausa, vuelta y cierre de la salida pública. Para una revisión humana sigue docs/TALLER.md. Si se solicita vídeo, genera otra salida con --movie y valida duración, códec y decodificación con los comandos de docs/DIRECCION.md.
6. Entrega los artefactos solicitados y distingue simulaciones, material real, verificaciones y pendientes. El paquete del ponente contiene notas y recursos originales. Publica únicamente los archivos autorizados.

Para edición humana lee docs/CAPAS.md. Registra textos y objetos seleccionables con identificadores estables y verifica un arrastre en el Taller. Carga los GLB derivados si hay STL. Para el traspaso editable genera una copia .stg con `uv run --frozen python stage.py pack ../proyecto ../revision.stg` y comprueba su apertura. El .stg incluye código y notas privadas.
