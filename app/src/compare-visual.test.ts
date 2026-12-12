import {test,expect} from 'vitest';import {windowPair,maskPoint} from './compare-visual';
const a={epsg:32616,origin:[0,100] as [number,number],step:[10,-10] as [number,number],width:10,height:10};
test('common window with aligned offsets',()=>{const b={...a,origin:[-10,110] as [number,number]};expect(windowPair(a,b,[[20,80],[40,60]])).toEqual([[2,2,4,4],[3,3,5,5]])});
test('reject different grids or incomplete scenes',()=>{expect(()=>windowPair(a,{...a,epsg:32617},[[20,80],[40,60]])).toThrow();expect(()=>windowPair(a,a,[[20,80],[120,60]])).toThrow()});
test('mask exterior and holes',()=>{const p:[number,number][][][]=[[[[0,0],[10,0],[10,10],[0,10],[0,0]],[[2,2],[4,2],[4,4],[2,4],[2,2]]]];expect(maskPoint([1,1],p)).toBe(true);expect(maskPoint([3,3],p)).toBe(false);expect(maskPoint([11,1],p)).toBe(false)});
