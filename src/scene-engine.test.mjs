import test from 'node:test';import assert from 'node:assert/strict';import {searchScenes,readArchivedScenes,ARCHIVES} from './scene-engine.mjs';
const poly={type:'Polygon',coordinates:[[[-80,8],[-79.99,8],[-79.99,8.01],[-80,8.01],[-80,8]]]};
const outside={type:'Polygon',coordinates:[[[0,0],[1,0],[1,1],[0,1],[0,0]]]};
test('read both central static archives; preserve zero and reject external URLs and out-of-scope records',async()=>{
 const requested=[];
 const fetchPage=async(url,opt)=>{requested.push(url);assert.equal(opt.redirect,'error');const source=ARCHIVES.find(a=>a.url===url).source;return {ok:true,json:async()=>({source,scope:'archive only',features:[{id:source,collection:'sentinel-2-l2a',geometry:poly,properties:{datetime:'2025-01-01T12:00:00Z','eo:cloud_cover':0},assets:{thumbnail:{href:'https://outside.example.invalid/image'}}},{id:'outside',collection:'sentinel-2-l2a',geometry:outside,properties:{datetime:'2025-01-01T12:00:00Z'}}]})}};
 const r=await searchScenes(poly,'2025-01-01','2025-01-02',{fetchPage});assert.equal(r.scenes.length,2);assert.equal(r.scenes[0].sceneCloudPercent,0);assert.equal(r.scenes[0].preview,null);assert.deepEqual(requested.sort(),ARCHIVES.map(a=>a.url).sort());assert.equal(r.complete,true);
});
test('all unavailable reports error without fallback',async()=>{await assert.rejects(readArchivedScenes(poly,'2025-01-01','2025-01-02',{fetchPage:async()=>({ok:false,status:404})}),/no disponibles/)});
