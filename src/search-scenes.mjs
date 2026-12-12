import { readFile } from 'node:fs/promises';
import {searchScenes} from './scene-engine.mjs';
const [file,from,to]=process.argv.slice(2);try{const result=await searchScenes(JSON.parse(await readFile(file,'utf8')),from,to);console.log(JSON.stringify(result,null,2));if(!result.complete)console.error('Consulta parcial.');}catch(e){console.error(e.message);process.exitCode=1}
