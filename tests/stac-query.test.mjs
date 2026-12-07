import test from 'node:test';
import assert from 'node:assert/strict';
import { makeQuery,queryCatalog,searchStacPages } from '../stac-query.mjs';
const base='https://stac.dataspace.copernicus.eu/v1/search';
const options={west:-89,south:13,east:-88,north:14,start:'2026-11-01',end:'2026-11-30',cloud:30};
const feature=id=>({type:'Feature',id,properties:{datetime:'2026-11-01T12:00:00Z','eo:cloud_cover':5}});
const page=(ids,next,matched)=>({type:'FeatureCollection',features:ids.map(feature),links:next?[{rel:'next',href:next}]:[],numberMatched:matched});
const response=data=>({ok:true,json:async()=>data});
test('query parameters and strict validation',()=>{
  const u=new URL(makeQuery(options));
  assert.equal(u.searchParams.get('bbox'),'-89,13,-88,14');
  assert.equal(u.searchParams.get('collections'),'sentinel-2-l2a');
  assert.equal(u.searchParams.get('filter'),'eo:cloud_cover <= 30');
  assert.throws(()=>makeQuery({...options,west:''}),/coordenadas/);
  assert.throws(()=>makeQuery({...options,start:'2026-02-30'}),/Fecha/);
  assert.throws(()=>makeQuery({...options,cloud:101}),/Filtro/);
});
test('follows next, deduplicates and preserves provenance',async()=>{
  const requested=[];
  const result=await queryCatalog(options,{},async url=>{
    requested.push(url);
    return response(requested.length===1?page(['a','b'],'?page=2',3):page(['b','c'],null,3));
  });
  assert.deepEqual(result.response.features.map(f=>f.id),['a','b','c']);
  assert.equal(result.pagination.pages,2);
  assert.equal(result.pagination.duplicates,1);
  assert.equal(result.pagination.complete,true);
  assert.equal(result.source,'Copernicus CDSE STAC');
  assert.equal(requested[1],base+'?page=2');
});
test('rejects incomplete or unsafe responses',async()=>{
  await assert.rejects(()=>searchStacPages(base,{},async()=>response(page(['a'],base))),/Ciclo/);
  await assert.rejects(()=>searchStacPages(base,{},async()=>response(page(['a'],'https://example.org/v1/search'))),/no autorizado/);
  await assert.rejects(()=>searchStacPages(base,{},async()=>response(page(['a'],null,2))),/no coincide/);
  await assert.rejects(()=>searchStacPages(base,{maxPages:1},async()=>response(page(['a'],'?page=2'))),/Límite/);
  await assert.rejects(()=>searchStacPages(base,{},async()=>({ok:false,status:503})),/503/);
});
