# Evaluación del proyecto fuente Watched Earth

Fuente: [dev-Armaan/satellites](https://github.com/dev-Armaan/satellites), revisión [5b9cbd2](https://github.com/dev-Armaan/satellites/tree/5b9cbd240fbbcd5c91f5302841ee000e4f564037). Evaluación para DeltaX-Satellite, 5 de diciembre de 2026.

## Base recomendada

Usar Watched Earth como base de código para el motor orbital y el globo 3D. Portar sus módulos junto con sus contratos y pruebas, conservando la revisión de origen. Adaptar después la consulta puntual a fincas y aplicar la identidad DeltaX. La utilidad de Earth Search del PR sirve como referencia de integración con un polígono. La primera implementación del producto debe partir de una copia reproducible de Watched Earth.

| Parte de la fuente | Lo comprobado en el código | Decisión para DeltaX |
| --- | --- | --- |
| [Catálogo y propagación](https://github.com/dev-Armaan/satellites/tree/5b9cbd240fbbcd5c91f5302841ee000e4f564037/src/engine) | `catalog.ts` lee elementos GP y `sgp4.ts` los convierte a OMM para satellite.js 7. `propagate.ts` transforma coordenadas TEME y devuelve posiciones WGS84. | Reutilizar los tres módulos con sus tipos y utilidades geográficas. Guardar la época del elemento, fuente y fecha de actualización para cada cálculo. |
| [Motor de sobrevuelos](https://github.com/dev-Armaan/satellites/blob/5b9cbd240fbbcd5c91f5302841ee000e4f564037/src/engine/passes.ts) | `PassQuery` recibe punto y rango. Busca pasos con un barrido adaptativo y refina sus tiempos según la geometría del sensor. `passes.test.ts` compara el resultado con muestreo de un segundo. | Conservar el motor puntual y sus pruebas como referencia. Añadir una búsqueda conservadora de candidatos para el área y comprobar después la intersección de la franja estimada con el polígono. Medir cobertura parcial y total. |
| [Catálogo de imágenes](https://github.com/dev-Armaan/satellites/blob/5b9cbd240fbbcd5c91f5302841ee000e4f564037/src/imagery/stac.ts) y [asociación](https://github.com/dev-Armaan/satellites/blob/5b9cbd240fbbcd5c91f5302841ee000e4f564037/src/engine/match.ts) | Usa Microsoft Planetary Computer como fuente principal y Earth Search como respaldo óptico. Relaciona escenas y pasos por plataforma/NORAD y hora. La marca temporal depende del proveedor y producto. | Adaptar la consulta STAC a Polygon y MultiPolygon. Registrar tiempo de catálogo y tiempo orbital por separado, revisar la ventana de asociación por colección y comprobar huella sobre la finca. Registrar por separado capturas publicadas, sobrevuelos estimados y casos sin asociación. |
| [Nubes y recortes](https://github.com/dev-Armaan/satellites/blob/5b9cbd240fbbcd5c91f5302841ee000e4f564037/docs/ARCHITECTURE.md) | La fuente comprueba nubes alrededor de un punto con datos SCL de Sentinel-2 y usa una cuadrícula común para recortes. El resumen de nubosidad del catálogo corresponde a toda la escena. | Leer la clasificación a su resolución nativa y recortarla con la finca. Reportar superficie observada, sin datos, nubes y sombras. Explicitar qué superficie se usa como denominador. |
| [Globo 3D](https://github.com/dev-Armaan/satellites/blob/5b9cbd240fbbcd5c91f5302841ee000e4f564037/src/globe/GlobeCanvas.tsx) | Three.js y React Three Fiber. `GlobeCanvas` depende del estado, paleta, traducciones y componentes de escena. Tiene recuperación por pérdida de contexto WebGL y alternativa estática. | Portar la escena con sus dependencias, mostrar límites de la finca, franja y huella, y aplicar el diseño DeltaX. Usar el motor SGP4 para cálculos, aunque el catálogo masivo se dibuje con una aproximación de GPU. |
| [Animación histórica](https://github.com/dev-Armaan/satellites/blob/5b9cbd240fbbcd5c91f5302841ee000e4f564037/src/imagery/timelapse.ts) | Selecciona una escena Sentinel-2 por año y la alinea sobre un recorte fijo de 10 km. | Reutilizar la alineación. Elegir fechas y periodos comparables para la finca, documentar los criterios de selección y mostrar las fechas faltantes. |

## Dependencias y licencias

- El código propio de Watched Earth está bajo [MIT](https://github.com/dev-Armaan/satellites/blob/5b9cbd240fbbcd5c91f5302841ee000e4f564037/LICENSE). Al copiar módulos, conservar el texto íntegro de la licencia y el copyright de Armaan Gupta. Revisar [avisos de terceros](https://github.com/dev-Armaan/satellites/blob/5b9cbd240fbbcd5c91f5302841ee000e4f564037/THIRD_PARTY_NOTICES.md) antes de incorporar texturas, fuentes o datos.
- La [guía de despliegue](https://github.com/dev-Armaan/satellites/blob/5b9cbd240fbbcd5c91f5302841ee000e4f564037/docs/SELF-HOSTING.md) documenta que el globo, el cálculo de pasos, la búsqueda de imágenes y la reproducción básica funcionan sin Supabase. Las tarjetas compartidas, telemetría, administración y caché Meteosat quedan fuera del primer port.
- El catálogo actual de CelesTrak se actualiza mediante GitHub Actions. Para reconstruir fechas antiguas hacen falta elementos cercanos a la fecha de cada evento. Para pronósticos, registrar también la distancia a la época de los elementos y definir el horizonte de previsión con pruebas de precisión.

## Verificación de la revisión fijada

- Instalación del archivo de bloqueo con Node.js 24 mediante `npm ci --ignore-scripts`, exitosa.
- `npm test`, 1.238 pruebas aprobadas en 106 archivos.
- Inicio local de Vite y respuesta HTTP 200 de la página inicial, verificados. Queda pendiente la validación visual del globo.
- `npm run build`, bloqueado en TypeScript por el tipo `WebAssembly` en `api/_lib/bundled.ts` y `api/_lib/ogRender.ts`. El fallo corresponde a módulos de tarjetas compartidas. Al añadir `DOM` a `compilerOptions.lib` en `tsconfig.node.json` en la copia local, TypeScript y ambos empaquetados Vite completaron. El ejecutable `tsx` falló al abrir un socket local en este entorno. La ejecución equivalente `node --import tsx scripts/build-seo.ts` completó y generó 2.087 páginas. El ajuste se verificó en la copia de auditoría.

## Secuencia de implementación y verificación

1. Fijar la revisión upstream y reproducir la instalación, compilación, ejecución local y pruebas de referencia.
2. Portar el motor SGP4 con sus pruebas, registrar la versión del catálogo y reproducir los casos de referencia de Watched Earth.
3. Validar con un polígono de prueba y con los territorios del maestro de DeltaX-MRV. Incluir casos de cobertura parcial, límites de escena, píxeles sin datos y escenas múltiples. Contrastar fecha, identificación y huella con el catálogo.
4. Adaptar el globo y la animación a las fincas con la identidad DeltaX. Verificar que la interfaz distingue previsión, captura publicada y nubosidad medida.
