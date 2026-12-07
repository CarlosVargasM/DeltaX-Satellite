import { encodeCsv } from './csv.mjs';

const input = document.querySelector('#catalog-file');
const load = document.querySelector('#catalog-load');
const download = document.querySelector('#catalog-export');
const status = document.querySelector('#catalog-status');
const table = document.querySelector('#catalog-results');
let generation = 0;
let catalog;

function readEvidence(evidence) {
    const response = evidence?.response;
    const query = new URL(evidence?.query);
    const searchFields = new Set(['collections', 'bbox', 'datetime', 'limit', 'filter-lang', 'filter']);
    if (evidence?.source !== 'Copernicus CDSE STAC' ||
        query.origin !== 'https://stac.dataspace.copernicus.eu' ||
        query.pathname !== '/v1/search' || query.username || query.password || query.hash ||
        query.searchParams.get('collections') !== 'sentinel-2-l2a' ||
        [...query.searchParams.keys()].some(field => !searchFields.has(field)) ||
        response?.type !== 'FeatureCollection' || !Array.isArray(response.features) ||
        !Number.isFinite(Date.parse(evidence.retrieved_at))) {
        throw new Error('Usa una evidencia de búsqueda Sentinel-2 L2A exportada desde DeltaX MRV.');
    }
    const ids = new Set();
    const rows = response.features.map((feature, index) => {
        const { id, type, properties, collection } = feature ?? {};
        const date = properties?.datetime;
        const clouds = properties?.['eo:cloud_cover'] ?? null;
        if (type !== 'Feature' || (collection != null && collection !== 'sentinel-2-l2a') ||
            typeof id !== 'string' || !id.trim() || ids.has(id) ||
            typeof date !== 'string' || !Number.isFinite(Date.parse(date)) ||
            (clouds !== null && (!Number.isFinite(clouds) || clouds < 0 || clouds > 100))) {
            throw new Error('Escena inválida o repetida en la posición ' + (index + 1) + '.');
        }
        ids.add(id);
        return [id, new Date(date).toISOString(), clouds ?? ''];
    });
    return { rows, queriedAt: evidence.retrieved_at, query: query.href,
        hasNext: Array.isArray(response.links) && response.links.some(link => link?.rel === 'next') };
}

function reset() {
    generation++;
    catalog = undefined;
    table.hidden = true;
    download.disabled = true;
    status.textContent = '';
}

input.addEventListener('change', reset);
load.addEventListener('click', async () => {
    reset();
    const request = generation;
    try {
        const file = input.files[0];
        if (!file || file.size > 10_000_000) throw new Error('Selecciona una evidencia JSON de hasta 10 MB.');
        const content = await file.text();
        if (request !== generation) return;
        catalog = readEvidence(JSON.parse(content));
        table.tBodies[0].replaceChildren();
        for (const [id, datetime, clouds] of catalog.rows.slice(0, 500)) {
            const row = table.tBodies[0].insertRow();
            for (const value of [id, datetime, clouds === '' ? 'Sin dato' : clouds]) row.insertCell().textContent = value;
        }
        table.hidden = !catalog.rows.length;
        download.disabled = !catalog.rows.length;
        status.textContent = catalog.rows.length + ' escenas en el archivo' +
            (catalog.hasNext ? ' · El catálogo indica que existen más páginas' : '') +
            (catalog.rows.length > 500 ? ' · Vista de las primeras 500' : '') + '.';
    } catch (error) {
        if (request !== generation) return;
        status.textContent = error instanceof SyntaxError || error instanceof TypeError ?
            'El archivo no contiene una evidencia STAC válida de MRV.' : error.message;
    }
});

download.addEventListener('click', () => {
    if (!catalog) return;
    const rows = [['escena', 'fecha_utc', 'nubosidad_escena_pct', 'fuente', 'consulta', 'recuperado_utc'],
        ...catalog.rows.map(scene => [...scene, 'Copernicus CDSE STAC', catalog.query, catalog.queriedAt])];
    const url = URL.createObjectURL(new Blob([encodeCsv(rows)], { type: 'text/csv;charset=utf-8' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = 'DeltaX-Satellite-escenas.csv';
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
});
