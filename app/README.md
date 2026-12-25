# DeltaX-Satellite

Aplicación de observación satelital. La aplicación inicia sin territorio confirmado: se marca en el globo o se carga un Polygon o MultiPolygon GeoJSON desde la interfaz.

```sh
npm ci
npm run dev
npm run build
npm test
```

Requiere Node.js 22.12 o posterior. La consulta lee las escenas archivadas por DeltaX-MRV y DeltaX-EarthEngine y compara la geometría en el navegador, sin transmitirla. Ver la imagen, comparar fechas y medir la finca exigen que la escena archivada incluya sus archivos de imagen. La nubosidad listada corresponde a toda la escena y la selección devuelve escenas intersectadas. La consulta orbital está separada: usa un punto de referencia y la última semana del catálogo orbital, que puede actualizarse desde CelesTrak. En cada escena con SCL, el botón **Medir dentro de la finca** descarga el GeoTIFF y calcula la cobertura válida, nubes y cirros, sombras de nube y superficie sin datos válidos. Los porcentajes se ponderan por la fracción de cada píxel dentro de la finca en la cuadrícula UTM de la escena. Los pronósticos con un catálogo actualizado quedan pendientes.

## Consultar una finca

Carga la finca, indica las fechas y consulta las escenas. Desde cada resultado puedes abrir la imagen Sentinel-2 de la escena completa, medir las condiciones dentro de la finca y abrir la trayectoria estimada asociada cuando existan elementos orbitales de referencia. La vista de imagen usa el activo de previsualización del catálogo y recurre al raster de color natural si la previsualización falla.

## Procedencia

- Motor orbital, utilidades, catálogo curado de prueba y pruebas de sobrevuelos de [Watched Earth, revisión 5b9cbd2](https://github.com/dev-Armaan/satellites/tree/5b9cbd240fbbcd5c91f5302841ee000e4f564037), por Armaan Gupta. Se conserva la [licencia MIT](LICENSE-WATCHED-EARTH). El catálogo incluye los objetos con nombre en la revisión y procede de CelesTrak GP, con observaciones de US Space Force.
- Textura de [Solar System Scope](https://www.solarsystemscope.com/textures/), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/), modificada por Watched Earth mediante remuestreo y recodificación.
