# DeltaX-Satellite

Monitoreo satelital de fincas. El primer incremento consulta el historial de escenas Sentinel-2 L2A cuyos perímetros intersectan el polígono de una finca.

## Ejecutar la consulta histórica

Con Node.js 22 o posterior y acceso HTTPS a Earth Search:

```bash
node src/search-scenes.mjs parcela.geojson 2025-12-01 2025-12-31 > escenas.json
```

El archivo debe contener un Polygon, MultiPolygon o Feature con una de esas geometrías, en longitud y latitud WGS84. La consulta envía la geometría a [Element 84 Earth Search](https://github.com/Element84/earth-search). Las fechas incluyen ambos días completos en UTC.

Cada resultado conserva el identificador, la colección, la fecha de captura, la plataforma, la geometría de la escena, el enlace del catálogo y el enlace a la clasificación de píxeles (SCL), cuando están disponibles. `sceneCloudPercent` es la nubosidad de la escena completa. El porcentaje cubierto y la nubosidad dentro de la finca se calcularán en la siguiente etapa. `complete: false` indica que el límite de diez páginas dejó resultados sin consultar.

## Motor de referencia

[Watched Earth](https://github.com/dev-Armaan/satellites) de Armaan Gupta, [licencia MIT](https://github.com/dev-Armaan/satellites/blob/main/LICENSE). Su [motor orbital](https://github.com/dev-Armaan/satellites/blob/main/src/engine/passes.ts) usa satellite.js y SGP4 para consultar pasos sobre un punto. El [enlace entre escenas y pasos](https://github.com/dev-Armaan/satellites/blob/main/src/engine/match.ts) combina identidad del satélite y tiempo. Su [serie histórica](https://github.com/dev-Armaan/satellites/blob/main/src/imagery/timelapse.ts) usa recortes alineados sobre un área fija. El primer incremento es código propio. Al incorporar módulos de Watched Earth se conservarán el aviso de copyright y la licencia MIT.

| Etapa | Estado |
| --- | --- |
| Verificar acceso al repositorio y revisar licencia y motor de referencia | OK |
| Consultar escenas históricas Sentinel-2 por polígono y conservar trazabilidad | Implementado |
| Verificar en San Carlos Dos con el polígono autorizado | Pendiente |
| Medir cobertura y nubosidad intraparcela con clasificación por píxel | Pendiente |
| Adaptar el motor orbital a fincas con elementos fechados y distinguir pasada prevista de captura confirmada | Pendiente |
| Incorporar globo 3D con la identidad DeltaX y reproducir fechas usando un encuadre y una cuadrícula comunes | Pendiente |
