import {test,expect} from 'vitest';import {windowPair,maskPoint,readScaled} from './compare-visual';
const a={epsg:32616,origin:[0,100] as [number,number],step:[10,-10] as [number,number],width:10,height:10};
test('common window with aligned offsets',()=>{const b={...a,origin:[-10,110] as [number,number]};expect(windowPair(a,b,[[20,80],[40,60]])).toEqual([[2,2,4,4],[3,3,5,5]])});
test('reject different grids or incomplete scenes',()=>{expect(()=>windowPair(a,{...a,epsg:32617},[[20,80],[40,60]])).toThrow();expect(()=>windowPair(a,a,[[20,80],[120,60]])).toThrow()});
const level=(width:number,read:number[],samples=3)=>({getWidth:()=>width,getHeight:()=>width,getSamplesPerPixel:()=>samples,readRGB:async({window:[l,t,r,b]}:{window:number[]})=>{read.push(width);const d=[];for(let y=t;y<b;y++)for(let x=l;x<r;x++)d.push(Math.floor(x*160/width),Math.floor(y*160/width),0);return d}});
const file=(images:ReturnType<typeof level>[])=>({getImageCount:async()=>images.length,getImage:async(i=0)=>images[i]}) as unknown as Parameters<typeof readScaled>[0];
test('large areas are read from an overview, small ones at native resolution',async()=>{
 const read:number[]=[],grid={width:10240,height:10240},tiff=file([level(10240,read),level(5120,read),level(10,read,1),level(2560,read),level(1280,read)]);
 const large=await readScaled(tiff,grid,[1024,2048,9216,10240],90,90);
 expect(read).toEqual([1280]);
 for(const [x,y] of [[0,0],[89,0],[44,71],[89,89]])for(const [k,first] of [[0,1024],[1,2048]])expect(Math.abs(large[(y*90+x)*3+k]-(first+((k?y:x)+.5)*8192/90)/64)).toBeLessThanOrEqual(1.1);
 read.length=0;const small=await readScaled(tiff,grid,[640,1280,650,1290],10,10);
 expect(read).toEqual([10240]);expect([...small.slice(0,3)]).toEqual([10,20,0]);
});
test('mask exterior and holes',()=>{const p:[number,number][][][]=[[[[0,0],[10,0],[10,10],[0,10],[0,0]],[[2,2],[4,2],[4,4],[2,4],[2,2]]]];expect(maskPoint([1,1],p)).toBe(true);expect(maskPoint([3,3],p)).toBe(false);expect(maskPoint([11,1],p)).toBe(false)});
