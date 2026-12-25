import {fromUrl,type GeoTIFF} from 'geotiff';
import proj4 from 'proj4';
import type {Parcel} from './parcel-scene';
type XY=[number,number];
type Grid={epsg:number;origin:XY;step:XY;width:number;height:number};
type Frame={width:number;height:number;before:Uint8ClampedArray;after:Uint8ClampedArray;epsg:number;resolution:number};
export function windowPair(a:Grid,b:Grid,points:XY[]){
 if(a.epsg!==b.epsg||a.step[0]!==b.step[0]||a.step[1]!==b.step[1]||a.step[0]<=0||a.step[1]>=0)throw Error('Las escenas requieren la misma cuadrícula UTM y resolución.');
 const [dx,dy]=a.step,offsetX=(a.origin[0]-b.origin[0])/dx,offsetY=(a.origin[1]-b.origin[1])/dy;
 if(Math.abs(offsetX-Math.round(offsetX))>1e-6||Math.abs(offsetY-Math.round(offsetY))>1e-6)throw Error('Cuadrículas no alineadas.');
 const xs=points.map(p=>(p[0]-a.origin[0])/dx),ys=points.map(p=>(p[1]-a.origin[1])/dy);
 const w=[Math.floor(Math.min(...xs)),Math.floor(Math.min(...ys)),Math.ceil(Math.max(...xs)),Math.ceil(Math.max(...ys))];
 const v=[w[0]+Math.round(offsetX),w[1]+Math.round(offsetY),w[2]+Math.round(offsetX),w[3]+Math.round(offsetY)];
 const fits=(q:number[],g:Grid)=>q[0]>=0&&q[1]>=0&&q[2]<=g.width&&q[3]<=g.height&&q[2]>q[0]&&q[3]>q[1];
 if(!fits(w,a)||!fits(v,b))throw Error('El área completa debe quedar dentro de ambas escenas; mosaico no disponible.');
 return [w,v];
}
// Reads the smallest stored overview that still covers the output, so the area has no size limit.
export async function readScaled(tiff:Pick<GeoTIFF,'getImage'|'getImageCount'>,grid:Pick<Grid,'width'|'height'>,win:number[],width:number,height:number,signal?:AbortSignal){
 const base=await tiff.getImage(0);let best=base;
 for(let i=1,n=await tiff.getImageCount();i<n;i++){
  const im=await tiff.getImage(i),sx=im.getWidth()/grid.width,sy=im.getHeight()/grid.height;
  if(im.getSamplesPerPixel()!==base.getSamplesPerPixel()||Math.abs(sx/sy-1)>.01)continue;
  if(im.getWidth()<best.getWidth()&&(win[2]-win[0])*sx>=width&&(win[3]-win[1])*sy>=height)best=im;
 }
 const sx=best.getWidth()/grid.width,sy=best.getHeight()/grid.height;
 const l=Math.floor(win[0]*sx),t=Math.floor(win[1]*sy),r=Math.min(best.getWidth(),Math.ceil(win[2]*sx)),b=Math.min(best.getHeight(),Math.ceil(win[3]*sy));
 const data=await best.readRGB({window:[l,t,r,b],signal,interleave:true}),out=new Uint8ClampedArray(width*height*3);
 for(let y=0;y<height;y++){const row=Math.min(b-t-1,Math.floor((win[1]+(y+.5)*(win[3]-win[1])/height)*sy)-t);
  for(let x=0;x<width;x++){const col=Math.min(r-l-1,Math.floor((win[0]+(x+.5)*(win[2]-win[0])/width)*sx)-l);
   for(let k=0;k<3;k++)out[(y*width+x)*3+k]=Number(data[(row*(r-l)+col)*3+k]);
  }}
 return out;
}
function inside(p:XY,ring:XY[]){let hit=false;for(let i=0,j=ring.length-1;i<ring.length;j=i++){const [x,y]=ring[i],[u,v]=ring[j];if((y>p[1])!==(v>p[1])&&p[0]<(u-x)*(p[1]-y)/(v-y)+x)hit=!hit}return hit}
export function maskPoint(p:XY,polygons:XY[][][]){return polygons.some(([shell,...holes])=>inside(p,shell)&&!holes.some(h=>inside(p,h)))}
export async function compareVisual(before:string,after:string,parcel:Parcel,signal:AbortSignal):Promise<Frame>{
 const a=await fromUrl(before,{allowFullFile:false},signal);
 try{const b=await fromUrl(after,{allowFullFile:false},signal);
 try{
 const images=await Promise.all([a.getImage(),b.getImage()]);
 const grids=images.map(im=>{
  const epsg=im.getGeoKeys()?.ProjectedCSTypeGeoKey;
  if(typeof epsg!=='number'||!((epsg>=32601&&epsg<=32660)||(epsg>=32701&&epsg<=32760))||im.fileDirectory.hasTag('ModelTransformation'))throw Error('Se requiere cuadrícula UTM WGS84 sin rotación.');
  const [x,y]=im.getOrigin(),[dx,dy]=im.getResolution();
  return {epsg,origin:[x,y] as XY,step:[dx,dy] as XY,width:im.getWidth(),height:im.getHeight()};
 });
 const g=grids[0],proj='+proj=utm +zone='+(g.epsg%100)+(g.epsg>=32700?' +south':'')+' +datum=WGS84 +units=m +no_defs';
 const source=parcel.type==='Polygon'?[parcel.coordinates]:parcel.coordinates;
 const polygons:XY[][][]=source.map(p=>p.map(r=>r.map(([x,y])=>proj4('EPSG:4326',proj,[x,y]) as XY)));
 const [w,v]=windowPair(g,grids[1],polygons.flat(2));
 const nativeWidth=w[2]-w[0],nativeHeight=w[3]-w[1];
 const scale=Math.min(1,900/Math.max(nativeWidth,nativeHeight)),width=Math.max(1,Math.round(nativeWidth*scale)),height=Math.max(1,Math.round(nativeHeight*scale));
 const rgb=await Promise.all([a,b].map((tiff,i)=>readScaled(tiff,grids[i],i?v:w,width,height,signal)));
 const buffers=rgb.map(data=>{const out=new Uint8ClampedArray(width*height*4);for(let y=0;y<height;y++)for(let x=0;x<width;x++){
  const j=y*width+x,px=g.origin[0]+(w[0]+(x+.5)*nativeWidth/width)*g.step[0],py=g.origin[1]+(w[1]+(y+.5)*nativeHeight/height)*g.step[1];
  if(!maskPoint([px,py],polygons))continue;
  out[j*4]=Number(data[j*3]);out[j*4+1]=Number(data[j*3+1]);out[j*4+2]=Number(data[j*3+2]);out[j*4+3]=255;
 }return out});
 return {width,height,before:buffers[0],after:buffers[1],epsg:g.epsg,resolution:g.step[0]};
 }finally{await b.close()}}finally{await a.close()}
}
export function paintComparison(canvas:HTMLCanvasElement,frame:Frame,percent:number){
 const ctx=canvas.getContext('2d');if(!ctx)throw Error('Canvas no disponible');
 canvas.width=frame.width;canvas.height=frame.height;
 const a=ctx.createImageData(frame.width,frame.height),b=ctx.createImageData(frame.width,frame.height);
 a.data.set(frame.before);b.data.set(frame.after);ctx.putImageData(b,0,0);
 const split=Math.round(frame.width*Math.min(100,Math.max(0,percent))/100);
 if(split>0)ctx.putImageData(a,0,0,0,0,split,frame.height);
 if(split>0&&split<frame.width){ctx.fillStyle='#ffffff';ctx.fillRect(split-1,0,2,frame.height)}
}
