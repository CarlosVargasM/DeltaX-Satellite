# DeltaX-Satellite
Monitoreo satelital de fincas. Visualiza sobrevuelos e imágenes disponibles en un globo 3D y calcula la cobertura y nubosidad dentro de cada parcela.

## Aplicación

Ejecuta `python3 -m http.server 8150` en el repositorio y abre `http://localhost:8150`. Selecciona el país e importa un CSV UTF-8 con encabezados `parcela,escena,fecha,sensor,pixeles_parcela,pixeles_validos,pixeles_nube,fuente`. Carga conteos de una máscara de calidad ya recortada a la parcela. Cuenta las nubes dentro de los píxeles válidos. El procesamiento y la exportación son locales al navegador.

## Escenas recuperadas por MRV

Usa **Exportar evidencia JSON** en una consulta Sentinel-2 L2A de DeltaX MRV y abre el archivo en **Escenas Sentinel-2 del catálogo**. Satellite muestra la nubosidad declarada para cada escena, indica si hay más páginas y exporta los metadatos con la consulta y fecha de recuperación. Puedes revisar el archivo sin conexión a Copernicus. Para estimar nubosidad dentro de una parcela, el formulario de cobertura requiere conteos de una máscara recortada al área.

## Consulta independiente de Copernicus

La sección Escenas Sentinel-2 permite consultar directamente el catálogo público STAC mediante límites WGS84, intervalo de fechas y nubosidad máxima de escena. No requiere importar evidencias MRV ni descargar imágenes originales. Sigue enlaces de paginación, elimina duplicados, muestra progreso y rechaza consultas incompletas detectadas. La selección de país es referencial; no comprueba límites administrativos. Para consultas que alcanzan el límite de seguridad, subdividir el territorio o período. El CSV conserva la consulta, fecha, fuente y estado de paginación. La nubosidad de escena no es una medición de nubosidad de parcela.

Referencia: https://documentation.dataspace.copernicus.eu/APIs/STAC.html

Pruebas unitarias con respuestas controladas: `node --test tests/stac-query.test.mjs`. La conectividad real desde el navegador, selección cartográfica directa y validación de datos reales quedan por verificar; no se declara puesta en producción.
