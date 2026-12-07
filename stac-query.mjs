// Public Copernicus STAC metadata only; no pixel or image downloads.
const endpoint='https://stac.dataspace.copernicus.eu/v1/search';
export function makeQuery({west,south,east,north,start,end,cloud=100,limit=100}){
  const b=[west,south,east,north];
  if(b.some(v=>v===''||v==null||!Number.isFinite(Number(v))))throw Error('Completa las cuatro coordenadas.');
  const [w,s,e,n]=b.map(Number);
  if(w< -180||e>180||s< -90||n>90||w>=e||s>=n||e-w>=180)throw Error('Extensión WGS84 inválida.');
  for(const d of [start,end])if(!/^\d{4}-\d{2}-\d{2}$/.test(d)||!Number.isFinite(Date.parse(d))||new Date(d).toISOString().slice(0,10)!==d)throw Error('Fecha inválida.');
  if(start>end)throw Error('Intervalo invertido.');
  if(cloud===''||cloud==null||!Number.isFinite(Number(cloud))||Number(cloud)<0||Number(cloud)>100||!Number.isInteger(limit)||limit<1||limit>100)throw Error('Filtro inválido.');
  const u=new URL(endpoint);
  for(const [k,v] of Object.entries({collections:'sentinel-2-l2a',bbox:[w,s,e,n].join(','),datetime:start+'T00:00:00Z/'+end+'T23:59:59Z',limit,'filter-lang':'cql2-text',filter:'eo:cloud_cover <= '+Number(cloud)}))u.searchParams.set(k,String(v));
  return u.href;
}
export async function queryCatalog(options,settings={},fetcher=fetch){
  const query=makeQuery(options);
  const {raw,pagination}=await searchStacPages(query,settings,fetcher);
  return {source:'Copernicus CDSE STAC',query,retrieved_at:new Date().toISOString(),response:raw,pagination};
}
export async function searchStacPages(initialUrl,{maxPages=1000,onProgress=()=>{},signal}={},fetcher=fetch){
  if(!Number.isInteger(maxPages)||maxPages<1||maxPages>1000)throw Error("Límite de páginas inválido");
  const origin="https://stac.dataspace.copernicus.eu";
  function safeUrl(href,base){
    const u=new URL(href,base);
    if(u.origin!==origin||u.pathname!=="/v1/search"||u.username||u.password||u.hash)throw Error("Enlace STAC no autorizado");
    return u.href;
  }
  let next=safeUrl(initialUrl,origin),first=null,pages=0,matched=null,duplicates=0;
  const visited=new Set(),features=new Map(),requests=[];
  while(next){
    if(visited.has(next))throw Error("Ciclo de paginación STAC; consulta incompleta");
    if(pages>=maxPages)throw Error("Límite de páginas alcanzado; divide el período o territorio");
    visited.add(next);
    const timeout=typeof AbortSignal.timeout==="function"?AbortSignal.timeout(30000):undefined;
    const requestSignal=signal&&timeout&&typeof AbortSignal.any==="function"?AbortSignal.any([signal,timeout]):signal||timeout;
    const r=await fetcher(next,{signal:requestSignal,redirect:"error"});
    if(!r.ok)throw Error("Copernicus HTTP "+r.status+"; consulta incompleta");
    const data=await r.json();
    if(!Array.isArray(data.features)||!Array.isArray(data.links??[]))throw Error("Respuesta STAC no reconocida");
    if(first===null)first=data;
    const reported=data.numberMatched??data.context?.matched;
    if(Number.isSafeInteger(reported)&&reported>=0){
      if(matched!==null&&matched!==reported)throw Error("El total del catálogo cambió durante la consulta; repite la búsqueda");
      matched=reported;
    }
    for(const f of data.features){
      if(typeof f?.id!=="string"||!f.id.trim())throw Error("Escena STAC sin identificador");
      if(features.has(f.id)){duplicates++;continue;}
      features.set(f.id,f);
    }
    pages++;requests.push({url:next,returned:data.features.length});
    const links=(data.links??[]).filter(l=>l?.rel==="next");
    if(links.length>1)throw Error("Paginación STAC ambigua");
    if(links.length){
      const link=links[0];
      if(typeof link.href!=="string"||!link.href.trim()||(link.method??"GET").toUpperCase()!=="GET"||link.body!=null||link.headers!=null)throw Error("Enlace de paginación STAC no compatible");
      next=safeUrl(link.href,next);
    }else next=null;
    onProgress({pages,scenes:features.size,duplicates});
  }
  if(matched!==null&&matched!==features.size)throw Error("Total del catálogo no coincide; consulta incompleta");
  if(features.size>=10000)throw Error("Posible límite del catálogo; divide el período o territorio");
  const all=[...features.values()];
  const raw={...first,features:all,numberReturned:all.length,links:(first.links??[]).filter(l=>!["next","prev","first","last"].includes(l.rel))};
  if(raw.context)raw.context={...raw.context,returned:all.length};
  return {raw,pagination:{complete:true,pages,duplicates,matched,returned:all.length,requests}};
}
