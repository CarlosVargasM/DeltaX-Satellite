# Validación de DeltaX-Satellite en San Carlos Dos

Polígono PILOT-10HA, versión 2026-12-02, de SQL 026 en DeltaX-MRV. Ventana de catálogo del 29 de noviembre al 5 de diciembre de 2026 en UTC. Escena Sentinel-2 L2A `S2C_16PCA_20261201_0_L2A`, adquirida el 1 de diciembre de 2026 a las 16:29:39 UTC.

| Medición | Resultado |
| --- | --- |
| Área geodésica del polígono WGS84 | 10,00 ha |
| Intersección de finca y huella STAC | 10,00 ha (100 %) |
| Cobertura válida de la capa SCL dentro de la finca | 100 % |
| Nubes y cirros dentro de la finca (SCL 8, 9, 10) | 0 % |
| Sombras de nube (SCL 3) | 0 % |
| Sin datos o píxeles defectuosos (SCL 0, 1) | 0 % |
| Área con clasificación SCL 4 (vegetación) | 100 % a la precisión mostrada |
| Nubosidad de la escena completa según STAC | 18,371625 % |

Se recortó localmente la capa original SCL de 20 m en EPSG:32616. Se intersectaron los 289 píxeles con solapamiento positivo y se ponderó cada clase por el área geodésica de su fracción dentro de la finca. La suma de áreas de las clases coincidió con el área de la finca dentro de 0,1 m². Los porcentajes intraparcela usan el área total de la finca como denominador.

[Clases SCL de Copernicus](https://s2.pages.eopf.copernicus.eu/msi/s2msi/main/PDFS_ADFS/L2/PDFS_S2_MSI_L2.html). SHA-256 del TIFF SCL: `feb5df03d826f5046a21497a149ba8326b4bb7be92e3d1ce36ab23049f02011f`.

La validación de referencia se ejecutó localmente con áreas geodésicas. El panel web reproduce estos porcentajes a dos decimales con áreas proyectadas en la cuadrícula UTM. La prueba en Chromium utilizó la respuesta archivada de Earth Search y el TIFF original de la escena.
