import { encodeCsv } from './csv.mjs';
import { queryCatalog } from './stac-query.mjs';

const input = document.querySelector('#catalog-file');
const load = document.querySelector('#catalog-load');
const download = document.querySelector('#catalog-export');
const status = document.querySelector('#catalog-status');
const table = document.querySelector('#catalog-results');
let generation = 0;
let catalog;
let activeController;
const live = document.querySelector('#catalog-live');
const fields = ['west','south','east','north','start','end','cloud'];

function readEvidence(evidence) {
    const response = evidence?.response;
    const query = new URL(evidence?.query);
    const searchFields = new Set(['collections', 'intersects', 'bbox', 'datetime', 'limit', 'filter-lang', 'filter']);
    if (evidence?.source !== 'Copernicus CDSE STAC' ||
        query.origin !== 'https://stac.dataspace.copernicus.eu' ||
        query.pathname !== '/v1/search' || query.username || query.password || query.hash ||
        query.searchParams.get('collections') !== 'sentinel-2-l2a' ||
        [...query.searchParams.keys()].some(field => !searchFields.has(field)) ||
        response?.type !== 'FeatureCollection' || !Array.isArray(response.features) ||
        !Number.isFinite(Date.parse(evidence.retrieved_at))) {
        throw new Error('Se requiere una evidencia válida de búsqueda Sentinel-2 L2A de Copernicus.');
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
        pagination: evidence.pagination ?? null,
        hasNext: Array.isArray(response.links) && response.links.some(link => link?.rel === 'next') };
}

function reset() {
    generation++;
    activeController?.abort();
    activeController = undefined;
    catalog = undefined;
    table.hidden = true;
    download.disabled = true;
    status.textContent = '';
}

function showCatalog() {
    table.tBodies[0].replaceChildren();
    for (const [id, datetime, clouds] of catalog.rows.slice(0, 500)) {
        const row = table.tBodies[0].insertRow();
        for (const value of [id, datetime, clouds === '' ? 'Sin dato' : clouds]) row.insertCell().textContent = value;
    }
    table.hidden = !catalog.rows.length;
    download.disabled = !catalog.rows.length;
    status.textContent = catalog.rows.length + ' escenas' +
        (catalog.pagination?.complete ? ' · '+catalog.pagination.pages+' páginas consultadas' : ' · Integridad de paginación no acreditada') +
        (catalog.hasNext ? ' · El catálogo indica que existen más páginas' : '') +
        (catalog.rows.length > 500 ? ' · Vista de las primeras 500' : '') + '.';
}
input.addEventListener('change', reset);
for(const field of fields) document.querySelector('#catalog-'+field).addEventListener('input',reset);
document.querySelector('#catalog-country').addEventListener('change',reset);
live.addEventListener('click',async()=>{
    reset();
    const request=generation;
    activeController=new AbortController();
    live.disabled=true;
    status.textContent='Consultando Copernicus…';
    try{
        const options=Object.fromEntries(fields.map(k=>[k,document.querySelector('#catalog-'+k).value]));
        const evidence=await queryCatalog(options,{signal:activeController.signal,onProgress:({pages,scenes})=>{
            if(request===generation)status.textContent=pages+' páginas · '+scenes+' escenas únicas';
        }});
        if(request!==generation)return;
        catalog=readEvidence(evidence);
        showCatalog();
    }catch(error){
        if(request===generation)status.textContent='Consulta no completada: '+error.message;
    }finally{live.disabled=false;}
});
load.addEventListener('click', async () => {
    reset();
    const request = generation;
    try {
        const file = input.files[0];
        if (!file || file.size > 10_000_000) throw new Error('Selecciona una evidencia JSON de hasta 10 MB.');
        const content = await file.text();
        if (request !== generation) return;
        catalog = readEvidence(JSON.parse(content));
        showCatalog();
    } catch (error) {
        if (request !== generation) return;
        status.textContent = error instanceof SyntaxError || error instanceof TypeError ?
            'El archivo no contiene una evidencia STAC válida de MRV.' : error.message;
    }
});

download.addEventListener('click', () => {
    if (!catalog) return;
    const rows = [['escena', 'fecha_utc', 'nubosidad_escena_pct', 'fuente', 'consulta', 'recuperado_utc', 'paginacion_completa', 'paginas'],
        ...catalog.rows.map(scene => [...scene, 'Copernicus CDSE STAC', catalog.query, catalog.queriedAt, catalog.pagination?.complete === true ? 'sí' : 'no acreditada', catalog.pagination?.pages ?? ''])];
    const url = URL.createObjectURL(new Blob([encodeCsv(rows)], { type: 'text/csv;charset=utf-8' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = 'DeltaX-Satellite-escenas.csv';
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
});
