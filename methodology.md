# Satellite — fuentes y alcance
- [Element 84 Earth Search v1](https://earth-search.aws.element84.com/v1), Sentinel-2 L2A: catálogo STAC, fechas UTC, huellas y metadatos de escena, paginación con límite explícito. Intersección no significa cobertura total ni ausencia de nubes en finca.
- [Copernicus Sentinel-2](https://sentinels.copernicus.eu/web/sentinel/missions/sentinel-2): observación multiespectral. Motor original de medición SCL por píxel ponderado por fracción de superficie preservado en app/src/parcel-scene.ts.
- [Watched Earth](app/README.md): motor SGP4, catálogo de elementos de referencia y licencia MIT; órbitas futuras necesitan elementos vigentes. Se conserva textura y atribución. Build 3D en CI, no se declara desplegado hasta verificar.
- GeoSearch/Clay recuperado de la rama original; no se ejecuta inferencia desde terminal estática.
- [Estándar territorial](https://github.com/CarlosVargasM/DeltaX-AgroEconomy/blob/main/docs/designs/territorial-standard.json): cuatro países, selección de rectángulo WGS84, no límite oficial de cantón. Consulta transmite geometría pública/declarada al catálogo; no enviar geometría privada sin autorización.
