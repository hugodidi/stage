# Autoría y mantenimiento

Mantén la herramienta independiente del contenido. Trabaja en un proyecto externo creado con `uv run --frozen python stage.py init ../estudio`. No copies proyectos reales, marcas, notas, capturas, grabaciones ni rutas de clientes al repositorio. Usa solo ejemplos sintéticos para probar el núcleo.

- En deck.json usa version 1 y una lista points en orden narrativo. Cada punto lleva title no vacío y notes opcional como texto privado. Todos los demás campos son públicos. Usa texto plano mediante textContent.
- Implementa createScene(root, points) en scene.js. Devuelve un objeto con draw(position) síncrono. Cada entero desde 0 corresponde a un punto. Las fracciones representan la transición. Calcula todo desde la posición, sin acumular cambios ni usar el reloj del sistema. El reproductor detiene el dibujo al llegar al destino.
- Para un ejemplo 2D mínimo crea un h1 dentro de root y en draw asigna points[Math.round(position)].title a su textContent. Cambia scene.css en el mismo proyecto. El lienzo mide 1920 × 1080 y se centra con bandas negras.
- Usa assets/ para recursos locales públicos. Si necesitas cargar recursos de forma asíncrona, gestiona el redibujado en la escena y expón ready() que resuelva tras el fotograma estable para captura. La exportación espera también fuentes e imágenes DOM. Evita red, scripts en línea y dependencias globales del sistema.
- Compila según README.md. Revisa cada página, títulos largos, contraste, márgenes y navegación en ambas direcciones. Para cambios del núcleo ejecuta python -m unittest -v. Mantén las pruebas independientes de proyectos externos.

## Flujo de producción

Consulta [.agents/skills/stage-author/SKILL.md](.agents/skills/stage-author/SKILL.md), [dirección de escenas](docs/DIRECCION.md) y [Taller](docs/TALLER.md). Genera una primera salida con `uv run --frozen python stage.py build ../pieza ../revision --review`. Inspecciona storyboard.jpg, review/ y el PDF. Para película usa una salida nueva con --movie. Las duraciones se expresan en milisegundos. La posición que llega a draw ya incluye la curva del tramo. Usa linear si el material ya lleva aceleración. Mantén en el proyecto externo el manifiesto y los recursos que permitan repetir el resultado.
