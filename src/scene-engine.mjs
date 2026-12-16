
function archiveEndpoint(configured) {
  const env = typeof process !== 'undefined' ? process.env : {};
  const base = configured ?? globalThis.DELTAX_MRV_API ?? env.DELTAX_MRV_API ?? globalThis.DELTAX_EARTHENGINE_API ?? env.DELTAX_EARTHENGINE_API;
  if (!base) throw new Error('Configure el servicio privado de DeltaX-MRV o DeltaX-EarthEngine; sin consulta satelital directa.');
  return new URL('api/satellite/search', base.replace(/\/?$/, '/')).href;
}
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
    preview: scene.assets?.thumbnail?.href ?? scene.assets?.preview?.href ?? null,
  };
}

export async function searchScenes(input, from, to, { fetchPage = fetch, archiveBase } = {}) {
  const intersects = parcelGeometry(input);
  const start = startOfDay(from);
  const end = startOfDay(to) + 86_400_000 - 1;
  if (start > end) throw new Error('La fecha inicial debe preceder o coincidir con la final.');
  if (end >= startOfDay(new Date().toISOString().slice(0, 10)) + 86_400_000) {
    throw new Error('El catálogo histórico admite fechas hasta el día actual en UTC.');
  }
  const endpoint = archiveEndpoint(archiveBase);

  const datetime = [start, end].map(time => new Date(time).toISOString()).join('/');
  const query = { collections: [collection], intersects, datetime, limit: 100 };
  const scenes = new Map();
  let next = { url: endpoint, method: 'POST', body: query };
  let pages = 0;
  let source = null;
  const visited = new Set();
  while (next) {
    const key = JSON.stringify(next);
    if (visited.has(key)) throw new Error('Paginación repetida en el archivo central.');
    visited.add(key);
    const response = await fetchPage(next.url, {
      method: next.method,
      headers: next.body ? { 'Content-Type': 'application/json' } : undefined,
      body: next.body ? JSON.stringify(next.body) : undefined,
      redirect: 'error',
    });
    if (!response.ok) throw new Error('DeltaX-MRV respondió HTTP ' + response.status + '.');
    const page = await response.json();
    if (page.source && !['DeltaX-MRV','DeltaX-EarthEngine'].includes(page.source)) throw new Error('Fuente satelital no autorizada.');
    source = page.source ?? source;
    if (!Array.isArray(page.features)) throw new Error('La respuesta del catálogo carece de escenas.');
    for (const scene of page.features) {
      const m=sceneMetadata(scene);
      for (const field of ['sceneClassificationAsset','preview']) {
        if (m[field] && new URL(m[field],endpoint).origin !== new URL(endpoint).origin) m[field]=null;
      }
      scenes.set(scene.id,m);
    }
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
    source: source ?? 'Archivo central DeltaX',
    endpoint,
    collection,
    datetime,
    queriedAt: new Date().toISOString(),
    pages,
    complete: next === null,
    scenes: [...scenes.values()].sort((a, b) => (a.acquiredAt ?? '').localeCompare(b.acquiredAt ?? '')),
  };
}
