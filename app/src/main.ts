import { readArchivedScenes, centralAsset as archiveAsset } from '../../src/scene-engine.mjs';
import { BufferGeometry, Color, Line, LineBasicMaterial, Mesh, MeshBasicMaterial, PerspectiveCamera, Quaternion, Raycaster, Scene, SphereGeometry, SRGBColorSpace, TextureLoader, Vector2, Vector3, WebGLRenderer } from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { getRow, ingestCatalog, rowEpochMs, compactCatalog, installCatalog } from './engine/catalog';
import { findPasses, passTargetFor } from './engine/passes';
import { MATCH_AFTER_MS, MATCH_BEFORE_MS, captureNorad, passForCapture } from './engine/match';
import { latLonToWorld, worldToLatLon } from './lib/geo';
import catalogData from '../public/data/catalog.json';
import type { CatalogFile } from './types';
import type { Parcel } from './parcel-scene';
import './style.css';

type Position = [number, number];
const get = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const status = get('status');
const results = get('results');
const from = get<HTMLInputElement>('from');
const to = get<HTMLInputElement>('to');
const passButton = get<HTMLButtonElement>('passes');
const search = get<HTMLFormElement>('search');
const parcelInput = get<HTMLInputElement>('parcel');
const selectTerritory = get<HTMLButtonElement>('select-territory');
const country = get<HTMLSelectElement>('country');
const countryCenters: Record<string, Position> = {'El Salvador':[-89.0,13.7],'República Dominicana':[-70.5,18.9],'Perú':[-75.0,-9.2],'Panamá':[-80,8.6]};
let territoryConfirmed = false;
let selecting = false;
let firstCorner: Position | undefined;
function stopSelection() { selecting=false;firstCorner=undefined;selectTerritory.setAttribute('aria-pressed','false'); }
let parcel: Parcel = {type:'Polygon', coordinates:[[[-89.23,13.67],[-89.19,13.67],[-89.19,13.71],[-89.23,13.71],[-89.23,13.67]]]};
const url = (path: string) => import.meta.env.BASE_URL + path;
let catalog = ingestCatalog(catalogData as CatalogFile);
const end = new Date(catalog.fetchedAt).toISOString().slice(0,10);
const start = new Date(Date.parse(end) - 6 * 86_400_000).toISOString().slice(0,10);
from.value = start;
to.value = end;

function rings(shape: Parcel) {
  return shape.type === 'Polygon' ? shape.coordinates : shape.coordinates.flat();
}

function isPosition(value: unknown): value is Position {
  return Array.isArray(value) && value.length >= 2 && value.every(Number.isFinite)
    && Math.abs(value[0]) <= 180 && Math.abs(value[1]) <= 90;
}

function readGeometry(value: unknown): Parcel {
  const input = value as { type?: string; geometry?: unknown; coordinates?: unknown };
  const shape = (input?.type === 'Feature' ? input.geometry : input) as Parcel;
  if (!shape || !['Polygon', 'MultiPolygon'].includes(shape.type)) throw new Error('Carga un Polygon o MultiPolygon GeoJSON.');
  const polygons = shape.type === 'Polygon' ? [shape.coordinates] : shape.coordinates;
  if (!Array.isArray(polygons) || !polygons.length || !polygons.every(polygon =>
    Array.isArray(polygon) && polygon.length && polygon.every(ring =>
      Array.isArray(ring) && ring.length >= 4 && ring.every(isPosition)
      && ring[0][0] === ring[ring.length-1][0] && ring[0][1] === ring[ring.length-1][1]))) {
    throw new Error('El GeoJSON requiere coordenadas válidas y anillos cerrados.');
  }
  return shape;
}

const worldPoint = (lat: number, lon: number, radius = 1.003) => latLonToWorld(lat, lon, radius);
function referenceCenter(shape: Parcel) {
  const exterior = shape.type === 'Polygon' ? shape.coordinates[0] : shape.coordinates[0][0];
  const vector = exterior.slice(0, -1).reduce((sum, [lon, lat]) => sum.add(worldPoint(lat,lon,1)), new Vector3());
  if (vector.lengthSq() < 1e-10) throw new Error('La geometría no permite elegir un centro de referencia.');
  vector.normalize();
  return { vector, lat: Math.asin(vector.y) * 180 / Math.PI, lon: Math.atan2(-vector.z, vector.x) * 180 / Math.PI };
}

function initGlobe() {
  const host = get('world');
  const scene = new Scene();
  scene.background = new Color('#E5EBDF');
  const camera = new PerspectiveCamera(36, 1, .0001, 50);
  const renderer = new WebGLRenderer({antialias:true});
  renderer.setPixelRatio(Math.min(devicePixelRatio,2));
  host.append(renderer.domElement);
  const controls = new OrbitControls(camera,renderer.domElement);
  controls.enablePan = false;
  controls.minDistance = 1.004;
  controls.maxDistance = 7;
  const material = new MeshBasicMaterial({color:'#6F8F5E'});
  const earth = new Mesh(new SphereGeometry(1,80,48),material);
  scene.add(earth);
  new TextureLoader().load(url('textures/earth-day-1k.webp'), texture => {
    texture.colorSpace = SRGBColorSpace;
    material.color.set('#ffffff');
    material.map = texture;
    material.needsUpdate = true;
    draw();
  });
  const lines: Line[] = [];
  const draw = () => renderer.render(scene,camera);
  let cameraFlight = 0;
  const motionPreference = matchMedia('(prefers-reduced-motion: reduce)');
  function stopCamera() {
    if(cameraFlight) cancelAnimationFrame(cameraFlight);
    cameraFlight=0;
  }
  function moveCamera(target: Vector3, immediate = false) {
    stopCamera();
    const origin=camera.position.clone(), fromRadius=origin.length(), toRadius=target.length();
    if(immediate||motionPreference.matches||fromRadius<1.004||toRadius<1.004){
      camera.position.copy(target);controls.update();draw();return;
    }
    const from=origin.clone().normalize(),to=target.clone().normalize();
    const rotation=new Quaternion().setFromUnitVectors(from,to);
    const start=performance.now(),duration=1900;
    const step=(now:number)=>{
      const t=Math.min(1,Math.max(0,(now-start)/duration));
      const easing=t*t*(3-2*t);
      const direction=from.clone().applyQuaternion(new Quaternion().slerp(rotation,easing)).normalize();
      const radius=fromRadius+(toRadius-fromRadius)*easing;
      camera.position.copy(direction.multiplyScalar(Math.max(1.004,radius)));
      controls.update();draw();
      if(t<1)cameraFlight=requestAnimationFrame(step);else cameraFlight=0;
    };
    cameraFlight=requestAnimationFrame(step);
  }
  controls.addEventListener('start',stopCamera);
  function addLine(points: Vector3[], color: string) {
    const line = new Line(new BufferGeometry().setFromPoints(points),new LineBasicMaterial({color}));
    scene.add(line);
    lines.push(line);
  }
  function center(distance = 1.008) {
    moveCamera(referenceCenter(parcel).vector.multiplyScalar(distance));
  }
  function show(track: {lat:number;lon:number}[] = []) {
    for (const line of lines.splice(0)) {
      scene.remove(line);
      line.geometry.dispose();
      (line.material as LineBasicMaterial).dispose();
    }
    if (territoryConfirmed) for (const ring of rings(parcel)) addLine(ring.map(([lon,lat]) => worldPoint(lat,lon)), '#f3ca73');
    if (track.length) addLine(track.map(({lat,lon}) => worldPoint(lat,lon,1.012)), '#80daa0');
    draw();
  }
  new ResizeObserver(() => {
    const {clientWidth:w,clientHeight:h} = host;
    if (!w || !h) return;
    camera.aspect = w/h;
    camera.updateProjectionMatrix();
    renderer.setSize(w,h,false);
    draw();
  }).observe(host);
  controls.addEventListener('change',draw);
  function focusCountry(immediate=false) {
    const [lon,lat] = countryCenters[country.value];
    moveCamera(worldPoint(lat,lon,1).multiplyScalar(country.value==='Perú'?1.28:1.10),immediate);
  }
  const ray = new Raycaster();
  let pointerStart: {x:number;y:number;id:number} | undefined;
  renderer.domElement.addEventListener('pointerdown', event => {
    pointerStart={x:event.clientX,y:event.clientY,id:event.pointerId};
  });
  renderer.domElement.addEventListener('pointercancel',()=>{pointerStart=undefined;});
  renderer.domElement.addEventListener('pointerup',event=>{
    const p=pointerStart;pointerStart=undefined;
    if(!selecting||!p||p.id!==event.pointerId||Math.hypot(p.x-event.clientX,p.y-event.clientY)>5)return;
    const box=renderer.domElement.getBoundingClientRect();
    if(!box.width||!box.height)return;
    ray.setFromCamera(new Vector2((event.clientX-box.left)/box.width*2-1,1-(event.clientY-box.top)/box.height*2),camera);
    const hit=ray.intersectObject(earth,false)[0];
    if(!hit)return;
    const {lat,lon}=worldToLatLon(hit.point);
    if(!firstCorner){firstCorner=[lon,lat];status.textContent='Selecciona la esquina opuesta del territorio.';return;}
    const [x,y]=firstCorner;
    const w=Math.min(x,lon),e=Math.max(x,lon),s=Math.min(y,lat),n=Math.max(y,lat);
    stopSelection();
    if(e-w<1e-7||n-s<1e-7||e-w>=180){status.textContent='Rectángulo inválido. Selecciona nuevamente.';return;}
    parcel={type:'Polygon',coordinates:[[[w,s],[e,s],[e,n],[w,n],[w,s]]]};
    territoryConfirmed=true;
    parcelInput.value='';
    get('area').textContent='Territorio seleccionado · '+country.value;
    results.replaceChildren();clearCompare();
    show();center();
    status.textContent='Territorio confirmado. Selecciona las fechas de consulta.';
  });
  focusCountry(true);
  show();
  return {center,show,focusCountry,stopCamera};
}

let globe: ReturnType<typeof initGlobe> | undefined;
try { globe = initGlobe(); } catch {
  get('world').textContent = 'La vista 3D requiere WebGL. Las consultas siguen disponibles.';
  get<HTMLButtonElement>('center').disabled = true;
  selectTerritory.disabled = true;
}
get('center').onclick = () => territoryConfirmed?globe?.center():globe?.focusCountry();
selectTerritory.onclick=()=>{
  if(selecting){stopSelection();status.textContent='Selección cancelada.';return;}
  showGlobe();selecting=true;firstCorner=undefined;selectTerritory.setAttribute('aria-pressed','true');
  status.textContent='Selecciona la primera esquina; acerca el globo si es necesario.';
};
country.onchange=()=>{stopSelection();territoryConfirmed=false;parcelInput.value='';results.replaceChildren();clearCompare();get('area').textContent='Sin territorio confirmado · '+country.value;showGlobe();globe?.show();globe?.focusCountry();status.textContent='Selecciona el territorio del nuevo país.';};

const scenePreview = get('scene-preview');
const sceneImage = get<HTMLImageElement>('scene-image');
const sceneRaster = get<HTMLCanvasElement>('scene-raster');
const sceneCaption = get('scene-caption');
let previewRequest: AbortController | undefined;
let compareRequest:AbortController|undefined;
const compareControls=get('compare-controls'),comparison=get('comparison'),compareA=get<HTMLSelectElement>('compare-a'),compareB=get<HTMLSelectElement>('compare-b');
const comparisonSlider=get<HTMLInputElement>('comparison-slider');
type CompareScene={id:string;label:string;visual:string};
let compareScenes:CompareScene[]=[];
function clearCompare(){compareRequest?.abort();compareScenes=[];compareControls.hidden=true;compareA.replaceChildren();compareB.replaceChildren();get('compare-status').textContent='';}
function addCompare(s:CompareScene){compareScenes.push(s);for(const select of [compareA,compareB])select.add(new Option(s.label,s.id));if(compareScenes.length>1){compareB.selectedIndex=1;compareControls.hidden=false}}
get('compare-run').onclick=async()=>{const a=compareScenes.find(x=>x.id===compareA.value),b=compareScenes.find(x=>x.id===compareB.value);if(!a||!b||a.id===b.id){get('compare-status').textContent='Selecciona dos escenas distintas.';return}showGlobe();const request=new AbortController();compareRequest=request;const detail=get('compare-status');detail.textContent='Leyendo imágenes georreferenciadas…';try{const {compareVisual,paintComparison}=await import('./compare-visual');const frame=await compareVisual(a.visual,b.visual,parcel,AbortSignal.any([request.signal,AbortSignal.timeout(60000)]));if(request.signal.aborted)return;globe?.stopCamera();get('world').hidden=true;get('center').hidden=true;get('view-globe').hidden=false;comparison.hidden=false;comparisonSlider.value='50';const draw=()=>paintComparison(get<HTMLCanvasElement>('comparison-canvas'),frame,Number(comparisonSlider.value));comparisonSlider.oninput=draw;draw();get('comparison-caption').textContent=a.label+' | '+b.label+' · EPSG:'+frame.epsg+' · píxel nativo '+frame.resolution+' m · RGB sin máscara de nubes';detail.textContent='Comparación alineada; fuera del polígono transparente.'}catch(e){if(!request.signal.aborted)detail.textContent=e instanceof Error?e.message:'Comparación no disponible'}};

function showGlobe() {
  previewRequest?.abort();
  compareRequest?.abort();comparison.hidden=true;comparisonSlider.oninput=null;
  sceneImage.onload = sceneImage.onerror = null;
  sceneImage.removeAttribute('src');
  scenePreview.hidden = true;
  get('world').hidden = false;
  get('view-globe').hidden = true;
  get('center').hidden = false;
}
get('view-globe').onclick = showGlobe;

async function openScene(label: string, thumbnail?: string, visual?: string) {
  previewRequest?.abort();
  compareRequest?.abort();comparison.hidden=true;comparisonSlider.oninput=null;
  const request = new AbortController();
  previewRequest = request;
  const signal = AbortSignal.any([request.signal, AbortSignal.timeout(30_000)]);
  globe?.stopCamera();
  get('world').hidden = true;
  get('center').hidden = true;
  get('view-globe').hidden = false;
  scenePreview.hidden = false;
  sceneImage.onload = sceneImage.onerror = null;
  sceneImage.hidden = sceneRaster.hidden = true;
  sceneImage.removeAttribute('src');
  sceneCaption.textContent = 'Cargando vista de '+label+'…';
  const loaded = () => { sceneCaption.textContent = label+' · Escena completa · Copernicus Sentinel‑2'; };
  const rasterFallback = async () => {
    try {
      if (!visual) throw new Error('Vista de escena no disponible.');
      const { drawScene } = await import('./scene-preview');
      // A separate canvas prevents an older request from replacing the selected scene.
      const frame = document.createElement('canvas');
      await drawScene(visual, frame, signal);
      if (request.signal.aborted) return;
      sceneRaster.width = frame.width;
      sceneRaster.height = frame.height;
      sceneRaster.getContext('2d')?.drawImage(frame, 0, 0);
      sceneRaster.hidden = false;
      loaded();
    } catch {
      if (!request.signal.aborted) sceneCaption.textContent = 'Vista de la escena no disponible · '+label;
    }
  };
  if (thumbnail) {
    sceneImage.alt = 'Vista de la escena '+label;
    sceneImage.onload = () => {
      if (request.signal.aborted) return;
      sceneImage.hidden = false;
      loaded();
    };
    sceneImage.onerror = rasterFallback;
    sceneImage.src = thumbnail;
  } else {
    await rasterFallback();
  }
}

parcelInput.onchange = async () => {
  const file = parcelInput.files?.[0];
  if (!file) return;
  try {
    const candidate = readGeometry(JSON.parse(await file.text()));
    referenceCenter(candidate);
    parcel = candidate;
    territoryConfirmed=true;
    stopSelection();
    get('area').textContent = file.name;
    results.replaceChildren();clearCompare();
    showGlobe();
    globe?.show();
    globe?.center();
    status.textContent = 'Polígono cargado.';
  } catch (error) {
    status.textContent = error instanceof Error ? error.message : 'No se pudo leer el polígono.';
    parcelInput.value = '';
  }
};

function interval() {
  const first = Date.parse(from.value);
  const last = Date.parse(to.value) + 86_400_000 - 1;
  if (!Number.isFinite(first) || !Number.isFinite(last) || last < first) throw new Error('Revisa el intervalo de fechas.');
  return {first,last};
}

function date(value: string | number) {
  return new Intl.DateTimeFormat('es-CL',{dateStyle:'medium',timeStyle:'short',timeZone:'UTC'}).format(new Date(value))+' UTC';
}

function addResult(content: string | HTMLElement) {
  const item = document.createElement('li');
  item.append(content);
  results.append(item);
}

search.onsubmit = async event => {
  event.preventDefault();
  if(!territoryConfirmed||selecting){status.textContent='Confirma primero un territorio.';return;}
  const submit = search.querySelector<HTMLButtonElement>('button[type=submit]')!;
  results.replaceChildren();clearCompare();
  showGlobe();
  globe?.show();
  submit.disabled = passButton.disabled = parcelInput.disabled = selectTerritory.disabled = country.disabled = true;
  status.textContent = 'Consultando archivo satelital central DeltaX…';
  try {
    const {last} = interval();
    if (last >= Date.now() + 86_400_000) throw new Error('El catálogo histórico admite fechas hasta hoy.');
    const page = await readArchivedScenes(parcel, from.value, to.value);
    status.textContent = page.features.length+' escenas almacenadas en MRV / EarthEngine · '+(page.complete?'Archivos consultados':'Archivo parcial')+' · No acredita cobertura satelital completa.';
    for (const feature of page.features) {
      const cloud = feature.properties['eo:cloud_cover'];
      const result = document.createElement('div');
      const title = document.createElement('div');
      title.textContent = 'Hora de catálogo: '+date(feature.properties.datetime)+' · '+feature.id;
      result.append(title);
      const centralAsset = (raw: unknown) => archiveAsset(raw);
      const thumbnail = centralAsset(feature.assets?.thumbnail?.href);
      const visual = centralAsset(feature.assets?.visual?.href);
      if(visual)addCompare({id:feature.id,label:date(feature.properties.datetime)+' · '+feature.id,visual});
      if (thumbnail || visual) {
        const preview = document.createElement('button');
        preview.type = 'button';
        preview.textContent = 'Ver imagen Sentinel-2';
        preview.onclick = () => void openScene(feature.id+' · '+date(feature.properties.datetime), thumbnail, visual);
        result.append(preview);
      }
      const archiveTime = Date.parse(feature.properties.datetime);
      const capture = {
        collection: 'sentinel-2-l2a' as const,
        datetime: archiveTime,
        platform: typeof feature.properties.platform === 'string' ? feature.properties.platform : '',
      };
      const norad = captureNorad(capture);
      const row = norad === undefined ? undefined : getRow(norad);
      const satellite = norad === undefined ? undefined : catalog.byNorad.get(norad);
      const target = row && satellite && passTargetFor(satellite, row);
      const catalogEnd = Date.parse(catalog.fetchedAt);
      const catalogStart = catalogEnd - 7 * 86_400_000;
      const t0 = archiveTime - MATCH_BEFORE_MS;
      const t1 = archiveTime + MATCH_AFTER_MS;
      const orbit = document.createElement('div');
      if (row && target && t0 >= catalogStart && t1 <= catalogEnd) {
        const passes = findPasses([target], { place: referenceCenter(parcel), t0, t1 });
        const pass = passForCapture(capture, passes);
        if (pass) {
          const track = document.createElement('button');
          track.type = 'button';
          track.textContent = 'Ver trayectoria estimada';
          track.onclick = () => { showGlobe(); globe?.show(pass.track); };
          orbit.textContent = 'Sobrevuelo estimado: '+date(pass.tClosest)+' · NORAD '+pass.norad+
            ' · Época orbital: '+date(rowEpochMs(row));
          result.append(orbit, track);
        } else {
          orbit.textContent = 'Sin sobrevuelo asociado para el punto de referencia.';
          result.append(orbit);
        }
      } else {
        orbit.textContent = 'Sin elementos del catálogo de referencia para asociar esta escena.';
        result.append(orbit);
      }
      const sceneCloud = document.createElement('small');
      sceneCloud.textContent = 'Nubes en la escena: '+(typeof cloud === 'number' ? cloud.toFixed(2)+' %' : 'sin dato');
      result.append(sceneCloud);
      const asset = centralAsset(feature.assets?.scl?.href);
      if (typeof asset === 'string' && asset.startsWith('https://')) {
        const measure = document.createElement('button');
        measure.type = 'button';
        measure.textContent = 'Medir dentro de la finca';
        const detail = document.createElement('div');
        detail.setAttribute('role', 'status');
        const queriedParcel = parcel;
        measure.onclick = async () => {
          measure.disabled = true;
          detail.textContent = 'Leyendo clasificación Sentinel-2…';
          try {
            const { measureParcel } = await import('./parcel-scene');
            const response = await fetch(asset, { signal: AbortSignal.timeout(30_000) });
            if (!response.ok) throw new Error('La capa SCL respondió HTTP '+response.status+'.');
            const metrics = await measureParcel(queriedParcel, await response.arrayBuffer());
            const pct = (value: number) => value.toLocaleString('es-CL', {maximumFractionDigits: 2})+' %';
            detail.textContent = 'Cobertura válida: '+pct(metrics.coverage)+' · Nubes y cirros: '+pct(metrics.cloud)+
              ' · Sombras de nube: '+pct(metrics.shadow)+' · Sin datos válidos: '+pct(metrics.missing)+
              ' · Porcentajes respecto del área total de la finca.';
          } catch (error) {
            detail.textContent = error instanceof Error ? error.message : 'No se pudo medir la finca.';
            measure.disabled = false;
          }
        };
        result.append(measure, detail);
      } else {
        const detail = document.createElement('p');
        detail.textContent = 'Esta escena no incluye capa de clasificación SCL.';
        result.append(detail);
      }
      addResult(result);
    }
  } catch (error) {
    status.textContent = error instanceof Error ? error.message : 'Falló la consulta.';
  } finally {
    submit.disabled = passButton.disabled = parcelInput.disabled = country.disabled = false;
    selectTerritory.disabled = !globe;
  }
};

passButton.onclick = () => {
  if(!territoryConfirmed||selecting){status.textContent='Confirma primero un territorio.';return;}
  results.replaceChildren();clearCompare();
  showGlobe();
  globe?.show();
  const {lat,lon} = referenceCenter(parcel);
  const targets = catalog.sats.filter(sat => /^SENTINEL-2|^LANDSAT [89]/i.test(sat.name)).flatMap(sat => {
    const row = getRow(sat.norad);
    const target = row && passTargetFor(sat,row);
    return target ? [target] : [];
  });
  const t1 = Date.parse(catalog.fetchedAt);
  const passes = findPasses(targets,{place:{lat,lon},t0:t1-7*86_400_000,t1});
  status.textContent = passes.length+' sobrevuelos estimados sobre el punto de referencia. Semana hasta '+date(catalog.fetchedAt)+'.';
  for (const pass of passes) {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = date(pass.tClosest)+' · '+(catalog.byNorad.get(pass.norad)?.name ?? pass.norad);
    button.onclick = () => globe?.show(pass.track);
    addResult(button);
  }
};

// Local observer position is used only in the browser; no location is transmitted.
const liveButton=document.createElement('button');liveButton.type='button';liveButton.textContent='Satélites sobre mi ubicación';passButton.after(liveButton);
liveButton.onclick=()=>{if(!navigator.geolocation){status.textContent='Geolocalización no disponible.';return}navigator.geolocation.getCurrentPosition(async ({coords})=>{try{const {satrecFromRow}=await import('./engine/sgp4');const {subPointAt}=await import('./engine/propagate');const {elevationDeg}=await import('./engine/geometry');const {haversineKm}=await import('./lib/geo');const now=Date.now();const place={lat:coords.latitude,lon:coords.longitude};const hits=[];for(const info of catalog.sats){const row=getRow(info.norad);if(!row)continue;const rec=satrecFromRow(row);if(!rec)continue;const sub=subPointAt(rec,now);if(!sub)continue;const elevation=elevationDeg(haversineKm(place,sub),sub.altKm);if(elevation>0)hits.push({name:info.displayName,elevation,epoch:rowEpochMs(row)})}results.replaceChildren();for(const h of hits.sort((a,b)=>b.elevation-a.elevation)){const li=document.createElement('li');li.textContent=h.name+' · elevación estimada '+h.elevation.toFixed(1)+'° · época '+new Date(h.epoch).toISOString();results.append(li)}status.textContent='Posición estimada SGP4 a '+new Date(now).toISOString()+' · catálogo '+catalog.fetchedAt+' · '+hits.length+' objetos geométricamente sobre el horizonte. No implica visibilidad óptica.'}catch(e){status.textContent=String(e)}},()=>{status.textContent='Ubicación no autorizada o no disponible.'})};

const refreshOrbital=document.createElement('button');refreshOrbital.type='button';refreshOrbital.textContent='Actualizar elementos orbitales';liveButton.after(refreshOrbital);refreshOrbital.onclick=async()=>{refreshOrbital.disabled=true;try{const response=await fetch('https://celestrak.org/NORAD/elements/gp.php?GROUP=active&FORMAT=json',{cache:'no-store'});if(!response.ok)throw Error('CelesTrak HTTP '+response.status);const raw=await response.json();if(!Array.isArray(raw)||!raw.length)throw Error('Catálogo vacío');const rows=raw.map(o=>[Number(o.NORAD_CAT_ID),String(o.OBJECT_NAME??''),String(o.OBJECT_ID??''),String(o.EPOCH??''),...['MEAN_MOTION','ECCENTRICITY','INCLINATION','RA_OF_ASC_NODE','ARG_OF_PERICENTER','MEAN_ANOMALY','BSTAR','MEAN_MOTION_DOT','MEAN_MOTION_DDOT'].map(k=>o[k]==null?NaN:Number(o[k]))]);const payload=compactCatalog({source:'CelesTrak GP',fetchedAt:new Date().toISOString(),count:rows.length,rows} as CatalogFile);if(!payload.count)throw Error('Sin elementos válidos');const next=installCatalog(payload);catalog=next;from.value=new Date(Date.parse(next.fetchedAt)-6*86400000).toISOString().slice(0,10);to.value=next.fetchedAt.slice(0,10);results.replaceChildren();status.textContent='Catálogo actualizado: '+next.count+' objetos · '+next.fetchedAt+' · consultar ubicación para proyectar posiciones.'}catch(e){status.textContent='Actualización no disponible: '+String(e)+' · se conserva catálogo archivado.'}finally{refreshOrbital.disabled=false}};
