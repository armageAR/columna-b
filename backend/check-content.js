import {readFile} from 'node:fs/promises';
import {validateLibrary} from './validate.js';
try{const data=JSON.parse(await readFile(process.argv[2]||new URL('./content/library.json',import.meta.url),'utf8'));const errors=validateLibrary(data);if(errors.length){console.error(errors.join('\n'));process.exitCode=1;}else console.log('Contenido válido');}catch(e){console.error(e.message);process.exitCode=1;}
