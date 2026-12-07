// Territory selection matches DeltaX-MRV's two-corner search rectangle.
const $=id=>document.getElementById(id);
const fields=['west','south','east','north'];
const centers={'El Salvador':[13.7,-89.0,8],'República Dominicana':[18.9,-70.5,8],'Perú':[-9.2,-75.0,5]};
let map,rectangle,marker,first=null,selecting=false,writing=false;
const status=$('catalog-map-status'),button=$('catalog-map-select'),country=$('catalog-country');
function clearSelection(){
 first=null;selecting=false;
 if(marker){marker.remove();marker=null;}
}
function clearRectangle(){if(rectangle){rectangle.remove();rectangle=null;}}
function bounds(){
 const inputs=fields.map(k=>$('catalog-'+k).value);
 if(inputs.some(v=>String(v).trim()===''))return null;
 const b=inputs.map(Number);
 if(!b.every(Number.isFinite)||b[0]<-180||b[2]>180||b[1]<-90||b[3]>90||b[0]>=b[2]||b[1]>=b[3]||b[2]-b[0]>=180)return null;
 return b;
}
function draw(fit=false){
 clearRectangle();const b=bounds();
 if(map&&b){rectangle=L.rectangle([[b[1],b[0]],[b[3],b[2]]],{color:'#ad842b',weight:2}).addTo(map);if(fit)map.fitBounds(rectangle.getBounds());}
}
function write(b){
 writing=true;
 try{fields.forEach((k,i)=>{const input=$('catalog-'+k);input.value=b?b[i].toFixed(6):'';input.dispatchEvent(new Event('input',{bubbles:true}));});}
 finally{writing=false;}
}
if(globalThis.L){
 const focus=centers[country.value];map=L.map('catalog-map').setView(focus.slice(0,2),focus[2]);
 L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',{maxZoom:19,attribution:'&copy; OpenStreetMap contributors'}).addTo(map);
 button.addEventListener('click',()=>{clearSelection();selecting=true;status.textContent='Selecciona la primera esquina del territorio.';});
 map.on('click',event=>{
  if(!selecting)return;
  const p=event.latlng;
  const point={lat:p.lat,lng:((p.lng+180)%360+360)%360-180};
  if(!first){first=point;marker=L.circleMarker([point.lat,point.lng],{radius:5,color:'#ad842b'}).addTo(map);status.textContent='Selecciona la esquina opuesta.';return;}
  const b=[Math.min(first.lng,point.lng),Math.min(first.lat,point.lat),Math.max(first.lng,point.lng),Math.max(first.lat,point.lat)].map(v=>Number(v.toFixed(6)));
  if(b[0]===b[2]||b[1]===b[3]||b[2]-b[0]>=180){clearSelection();status.textContent='Rectángulo inválido; selecciona nuevamente.';return;}
  clearSelection();write(b);draw(true);status.textContent='Territorio seleccionado. Define el período y consulta Copernicus.';
 });
 draw();
}else{button.disabled=true;status.textContent='Mapa no disponible; puedes utilizar la selección manual existente.';}
for(const k of fields)$('catalog-'+k).addEventListener('input',()=>{if(writing)return;clearSelection();draw();status.textContent=bounds()?'Rectángulo de búsqueda actualizado.':'Completa una extensión válida.';});
country.addEventListener('change',()=>{clearSelection();write(null);clearRectangle();if(map){const focus=centers[country.value];map.setView(focus.slice(0,2),focus[2]);}status.textContent=map?'Selecciona un territorio en el nuevo país.':'Mapa no disponible; usa coordenadas manuales.';});
