# DeltaX-Satellite

Monitoreo satelital de fincas basado en Watched Earth.

## Aplicación

La [aplicación web](app/README.md) permite abrir el globo 3D, cargar una finca en GeoJSON, consultar escenas Sentinel-2 y ver trayectorias orbitales estimadas con el catálogo de referencia. La interfaz sigue la paleta de DeltaX FTW revisión 07.

## Proyecto fuente

La [evaluación de Watched Earth](docs/evaluacion-watched-earth.md) fija la revisión estudiada, describe qué código se puede reutilizar y qué debe adaptarse para fincas, y registra los resultados de instalación, pruebas y compilación.

| Etapa | Estado |
| --- | --- |
| Investigar el código fuente, la licencia MIT y las dependencias | OK |
| Reproducir la instalación, las pruebas y el servidor local de Watched Earth | OK |
| Verificar compilación de producción con los ajustes documentados | OK |
| Portar el motor orbital SGP4 y sus pruebas | OK |
| Validar carga local de un polígono y cálculo de sobrevuelos | OK |
| Cobertura válida y nubosidad dentro de cada territorio del maestro | OK. Serie mensual de [DeltaX-EarthEngine](https://carlosvargasm.github.io/DeltaX-EarthEngine/) |
| Globo 3D y panel de resultados con identidad DeltaX | OK |
| Animación histórica y pronósticos con catálogo actualizado | Pendiente |

La utilidad de consulta histórica es una prueba técnica de acceso a Sentinel-2 por polígono.

## Prueba técnica de consulta histórica

Con Node.js 22 o posterior y acceso HTTPS a GitHub:

```bash
node src/search-scenes.mjs parcela.geojson 2025-12-01 2025-12-31 > escenas.json
```

El archivo debe contener un Polygon, MultiPolygon o Feature con una de esas geometrías, en longitud y latitud WGS84. La consulta lee las escenas archivadas por DeltaX-MRV y DeltaX-EarthEngine y no transmite la geometría. Las fechas incluyen ambos días completos en UTC.

Cada resultado conserva el identificador, la colección, la fecha de captura, la plataforma, la geometría de la escena, el enlace del catálogo y el enlace a la clasificación de píxeles (SCL), cuando están disponibles. `sceneCloudPercent` es la nubosidad de la escena completa. El porcentaje cubierto y la nubosidad dentro de la finca se calcularán en la siguiente etapa. `complete: false` indica que no se pudo leer alguno de los dos archivos.

## Terminal
[Metodología y fuentes](methodology.md). Catálogo histórico disponible en index.html; globo en app/.
