# DeltaX-Satellite
Monitoreo satelital de fincas. Visualiza sobrevuelos e imágenes disponibles en un globo 3D y calcula la cobertura y nubosidad dentro de cada parcela.

## Aplicación

Ejecuta `python3 -m http.server 8150` en el repositorio y abre `http://localhost:8150`. Selecciona el país e importa un CSV UTF-8 con encabezados `parcela,escena,fecha,sensor,pixeles_parcela,pixeles_validos,pixeles_nube,fuente`. Carga conteos de una máscara de calidad ya recortada a la parcela. Cuenta las nubes dentro de los píxeles válidos. El procesamiento y la exportación son locales al navegador.
