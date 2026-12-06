import { readFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';

const endpoint = 'https://earth-search.aws.element84.com/v1/search';
const collection = 'sentinel-2-l2a';

function isPosition(point) {
  return Array.isArray(point) && point.length >= 2 &&
    point.every(Number.isFinite) && Math.abs(point[0]) <= 180 && Math.abs(point[1]) <= 90;
}

function isRing(ring) {
  return Array.isArray(ring) && ring.length >= 4 && ring.every(isPosition) &&
    ring[0].length === ring.at(-1).length &&
    ring[0].every((coordinate, index) => coordinate === ring.at(-1)[index]);
}

function parcelGeometry(input) {
  const geometry = input?.type === 'Feature' ? input.geometry : input;
  const polygons = geometry?.type === 'Polygon' ? [geometry.coordinates] : geometry?.coordinates;
  if (!['Polygon', 'MultiPolygon'].includes(geometry?.type) ||
      !Array.isArray(polygons) || !polygons.length ||
      !polygons.every(polygon => Array.isArray(polygon) && polygon.length && polygon.every(isRing))) {
    throw new Error('Se requiere un Polygon o MultiPolygon GeoJSON WGS84 con anillos cerrados.');
  }
  return { type: geometry.type, coordinates: geometry.coordinates };
}

function startOfDay(date) {
  if (typeof date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    throw new Error('Usa fechas válidas en formato AAAA-MM-DD.');
  }
  const timestamp = Date.parse(date + 'T00:00:00.000Z');
  if (!Number.isFinite(timestamp) || new Date(timestamp).toISOString().slice(0, 10) !== date) {
    throw new Error('Usa fechas válidas en formato AAAA-MM-DD.');
  }
  return timestamp;
}

function sceneMetadata(scene) {
  const properties = scene.properties ?? {};
  return {
    id: scene.id,
    collection: scene.collection,
    acquiredAt: properties.datetime ?? null,
    platform: properties.platform ?? null,
    sceneCloudPercent: properties['eo:cloud_cover'] ?? null,
    footprint: scene.geometry ?? null,
    catalogItem: scene.links?.find(link => link.rel === 'self')?.href ?? null,
    sceneClassificationAsset: scene.assets?.scl?.href ?? null,
  };
}

export async function searchScenes(input, from, to, { fetchPage = fetch, maxPages = 10 } = {}) {
  const intersects = parcelGeometry(input);
  const start = startOfDay(from);
  const end = startOfDay(to) + 86_400_000 - 1;
  if (start > end) throw new Error('La fecha inicial debe preceder o coincidir con la final.');
  if (end >= startOfDay(new Date().toISOString().slice(0, 10)) + 86_400_000) {
    throw new Error('El catálogo histórico admite fechas hasta el día actual en UTC.');
  }
  if (!Number.isInteger(maxPages) || maxPages < 1) throw new Error('Límite de páginas inválido.');

  const datetime = [start, end].map(time => new Date(time).toISOString()).join('/');
  const query = { collections: [collection], intersects, datetime, limit: 100 };
  const scenes = new Map();
  let next = { url: endpoint, method: 'POST', body: query };
  let pages = 0;
  while (next && pages < maxPages) {
    const response = await fetchPage(next.url, {
      method: next.method,
      headers: next.body ? { 'Content-Type': 'application/json' } : undefined,
      body: next.body ? JSON.stringify(next.body) : undefined,
      signal: AbortSignal.timeout(20_000),
      redirect: 'error',
    });
    if (!response.ok) throw new Error('Earth Search respondió HTTP ' + response.status + '.');
    const page = await response.json();
    if (!Array.isArray(page.features)) throw new Error('La respuesta del catálogo carece de escenas.');
    for (const scene of page.features) scenes.set(scene.id, sceneMetadata(scene));
    pages += 1;
    const link = page.links?.find(item => item.rel === 'next');
    next = null;
    if (link) {
      const url = new URL(link.href, response.url || endpoint);
      const method = (link.method ?? 'GET').toUpperCase();
      if (url.origin !== new URL(endpoint).origin || !['GET', 'POST'].includes(method)) {
        throw new Error('El catálogo devolvió un enlace de paginación inesperado.');
      }
      next = {
        url: url.href,
        method,
        body: method === 'POST' ? (link.merge ? { ...query, ...link.body } : link.body) : undefined,
      };
    }
  }
  return {
    source: 'Element 84 Earth Search v1',
    endpoint,
    collection,
    datetime,
    queriedAt: new Date().toISOString(),
    pages,
    complete: next === null,
    scenes: [...scenes.values()].sort((a, b) => (a.acquiredAt ?? '').localeCompare(b.acquiredAt ?? '')),
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const [file, from, to, ...extra] = process.argv.slice(2);
    if (!file || !from || !to || extra.length) {
      throw new Error('Uso: node src/search-scenes.mjs parcela.geojson AAAA-MM-DD AAAA-MM-DD');
    }
    const result = await searchScenes(JSON.parse(await readFile(file, 'utf8')), from, to);
    console.log(JSON.stringify(result, null, 2));
    if (!result.complete) console.error('Consulta parcial. Reduce el intervalo para recuperar todas las páginas.');
  } catch (error) {
    console.error('DeltaX-Satellite: ' + error.message);
    process.exitCode = 1;
  }
}
