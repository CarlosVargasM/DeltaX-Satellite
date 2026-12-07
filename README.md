# DeltaX-Satellite
Monitoreo satelital de fincas. Visualiza sobrevuelos e imágenes disponibles en un globo 3D y calcula la cobertura y nubosidad dentro de cada parcela.

## Aplicación

Ejecuta `python3 -m http.server 8150` en el repositorio y abre `http://localhost:8150`. Selecciona el país e importa un CSV UTF-8 con encabezados `parcela,escena,fecha,sensor,pixeles_parcela,pixeles_validos,pixeles_nube,fuente`. Carga conteos de una máscara de calidad ya recortada a la parcela. Cuenta las nubes dentro de los píxeles válidos. El procesamiento y la exportación son locales al navegador.

## Escenas recuperadas por MRV

Usa **Exportar evidencia JSON** en una consulta Sentinel-2 L2A de DeltaX MRV y abre el archivo en **Escenas Sentinel-2 del catálogo**. Satellite muestra la nubosidad declarada para cada escena, indica si hay más páginas y exporta los metadatos con la consulta y fecha de recuperación. Puedes revisar el archivo sin conexión a Copernicus. Para estimar nubosidad dentro de una parcela, el formulario de cobertura requiere conteos de una máscara recortada al área.
