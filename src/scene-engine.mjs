// Static read-only archive. No additional server or external satellite provider.
export const ARCHIVES=Object.freeze([
 {source:'DeltaX-MRV',url:'https://raw.githubusercontent.com/CarlosVargasM/DeltaX-MRV/shared-satellite-archive/data/scenes.json'},
 {source:'DeltaX-EarthEngine',url:'https://raw.githubusercontent.com/CarlosVargasM/DeltaX-EarthEngine/shared-satellite-archive/data/scenes.json'}
]);
const collection='sentinel-2-l2a';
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


const polys=g=>g.type==='Polygon'?[g.coordinates]:g.coordinates;
const cross=(a,b,c)=>(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]);
const on=(a,b,p)=>Math.abs(cross(a,b,p))<1e-12&&p[0]>=Math.min(a[0],b[0])-1e-12&&p[0]<=Math.max(a[0],b[0])+1e-12&&p[1]>=Math.min(a[1],b[1])-1e-12&&p[1]<=Math.max(a[1],b[1])+1e-12;
function segments(a,b,c,d){const x=cross(a,b,c),y=cross(a,b,d),z=cross(c,d,a),w=cross(c,d,b);return (x*y<0&&z*w<0)||on(a,b,c)||on(a,b,d)||on(c,d,a)||on(c,d,b)}
function ringContains(r,p){let hit=false;for(let i=1;i<r.length;i++){const a=r[i-1],b=r[i];if(on(a,b,p))return 2;if((a[1]>p[1])!==(b[1]>p[1])&&p[0]<(b[0]-a[0])*(p[1]-a[1])/(b[1]-a[1])+a[0])hit=!hit}return Number(hit)}
function inPoly(poly,p){const n=ringContains(poly[0],p);return n===2||n===1&&!poly.slice(1).some(r=>ringContains(r,p)===1)}
function intersectsGeometry(a,b){return polys(a).some(p=>polys(b).some(q=>{
 for(const r of p)for(const s of q)for(let i=1;i<r.length;i++)for(let j=1;j<s.length;j++)if(segments(r[i-1],r[i],s[j-1],s[j]))return true;
 return inPoly(p,q[0][0])||inPoly(q,p[0][0]);
}));}
export function centralAsset(value){if(typeof value!=='string')return undefined;try{const u=new URL(value);return u.protocol==='https:'&&u.hostname==='raw.githubusercontent.com'&&/^\/CarlosVargasM\/DeltaX-(MRV|EarthEngine)\/shared-satellite-archive\/data\//.test(u.pathname)?u.href:undefined}catch{return undefined}}
export async function readArchivedScenes(input,from,to,{fetchPage=fetch}={}){
 const area=parcelGeometry(input),start=startOfDay(from),end=startOfDay(to)+86400000-1;
 if(start>end)throw Error('La fecha inicial debe preceder a la final.');
 const outcomes=await Promise.all(ARCHIVES.map(async a=>{try{
  const r=await fetchPage(a.url,{redirect:'error'});if(!r.ok)throw Error('HTTP '+r.status);
  const p=await r.json();if(p.source!==a.source||!Array.isArray(p.features))throw Error('Procedencia o formato no reconocido');
  const features=p.features.filter(f=>f.collection===collection&&f.geometry&&Date.parse(f.properties?.datetime)>=start&&Date.parse(f.properties?.datetime)<=end&&intersectsGeometry(area,parcelGeometry(f.geometry))).map(f=>({...f,properties:{...f.properties,archive_source:a.source,archive_scope:p.scope},assets:Object.fromEntries(Object.entries(f.assets??{}).filter(([k,v])=>centralAsset(v?.href))),links:[]}));
  return {source:a.source,features};
 }catch(e){return {source:a.source,error:String(e.message??e),features:[]}}}));
 const features=outcomes.flatMap(o=>o.features).sort((a,b)=>Date.parse(a.properties.datetime)-Date.parse(b.properties.datetime));
 if(outcomes.every(o=>o.error))throw Error('Archivos centrales no disponibles: '+outcomes.map(o=>o.source+' '+o.error).join('; '));
 return {type:'FeatureCollection',features,numberMatched:features.length,source:'MRV / EarthEngine',archives:outcomes.map(({source,error})=>({source,error:error??null})),complete:outcomes.every(o=>!o.error),scope:'Solo escenas almacenadas; no acredita cobertura completa ni ausencia de adquisiciones.',links:[]};
}
export async function searchScenes(input,from,to,options={}){
 const r=await readArchivedScenes(input,from,to,options);
 return {source:r.source,collection,datetime:from+'/'+to,queriedAt:new Date().toISOString(),pages:r.archives.length,complete:r.complete,archives:r.archives,scope:r.scope,scenes:r.features.map(f=>({...sceneMetadata(f),archiveSource:f.properties.archive_source}))};
}
