import { fromArrayBuffer } from 'geotiff';
import clip, { type MultiPolygon, type Pair } from 'polygon-clipping';
import proj4 from 'proj4';

export type Parcel = { type: 'Polygon'; coordinates: Pair[][] }
  | { type: 'MultiPolygon'; coordinates: Pair[][][] };

function ringArea(ring: Pair[]) {
  const [x, y] = ring[0];
  let twiceArea = 0;
  for (let i = 1; i < ring.length; i++) {
    const [leftX, leftY] = ring[i - 1];
    const [rightX, rightY] = ring[i];
    twiceArea += (leftX - x) * (rightY - y) - (rightX - x) * (leftY - y);
  }
  return Math.abs(twiceArea) / 2;
}

function area(polygons: MultiPolygon) {
  return polygons.reduce((total, [exterior, ...holes]) =>
    total + ringArea(exterior) - holes.reduce((sum, hole) => sum + ringArea(hole), 0), 0);
}

export async function measureParcel(parcel: Parcel, buffer: ArrayBuffer) {
  const image = await (await fromArrayBuffer(buffer)).getImage();
  const epsg = image.getGeoKeys()?.ProjectedCSTypeGeoKey;
  if (typeof epsg !== 'number' || !((epsg >= 32601 && epsg <= 32660) ||
    (epsg >= 32701 && epsg <= 32760))) {
    throw new Error('La cuadrícula SCL requiere una proyección UTM WGS84.');
  }
  const projection = '+proj=utm +zone=' + (epsg % 100) + (epsg >= 32700 ? ' +south' : '') +
    ' +datum=WGS84 +units=m +no_defs';
  const convert = proj4('EPSG:4326', projection);
  const source = parcel.type === 'Polygon' ? [parcel.coordinates] : parcel.coordinates;
  const polygons: MultiPolygon = source.map(polygon => polygon.map(ring =>
    ring.map(([lon, lat]) => convert.forward([lon, lat]))));
  const total = area(polygons);
  if (!(total > 0)) throw new Error('El polígono debe tener superficie positiva.');

  const [originX, originY] = image.getOrigin();
  const [stepX, stepY] = image.getResolution();
  if (!(stepX > 0 && stepY < 0) || image.fileDirectory.hasTag('ModelTransformation')) {
    throw new Error('La orientación de la capa SCL no es compatible.');
  }
  let minCol = Infinity, minRow = Infinity, maxCol = -Infinity, maxRow = -Infinity;
  for (const polygon of polygons) for (const ring of polygon) for (const [x, y] of ring) {
    const col = (x - originX) / stepX;
    const row = (y - originY) / stepY;
    minCol = Math.min(minCol, col);
    maxCol = Math.max(maxCol, col);
    minRow = Math.min(minRow, row);
    maxRow = Math.max(maxRow, row);
  }
  const left = Math.max(0, Math.floor(minCol));
  const right = Math.min(image.getWidth(), Math.ceil(maxCol));
  const top = Math.max(0, Math.floor(minRow));
  const bottom = Math.min(image.getHeight(), Math.ceil(maxRow));
  const width = right - left;
  const height = bottom - top;
  if (width <= 0 || height <= 0) return { coverage: 0, cloud: 0, shadow: 0, missing: 100 };
  if (width * height > 250_000) throw new Error('Selecciona una finca más pequeña para el análisis por píxel.');

  const values = await image.readRasters({window: [left, top, right, bottom], samples: [0], interleave: true});
  let valid = 0, cloudy = 0, shaded = 0;
  for (let row = top; row < bottom; row++) {
    for (let col = left; col < right; col++) {
      const code = values[(row - top) * width + col - left];
      if (code < 2 || code > 11) continue;
      const x = originX + col * stepX, y = originY + row * stepY;
      const cell: Pair[] = [[x, y], [x + stepX, y], [x + stepX, y + stepY], [x, y + stepY], [x, y]];
      const overlap = area(clip.intersection(polygons, [cell]));
      valid += overlap;
      if (code >= 8 && code <= 10) cloudy += overlap;
      if (code === 3) shaded += overlap;
    }
  }
  const percentage = (value: number) => Math.max(0, Math.min(100, 100 * value / total));
  return {
    coverage: percentage(valid), cloud: percentage(cloudy), shadow: percentage(shaded),
    missing: percentage(total - valid),
  };
}
