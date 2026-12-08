import test from 'node:test';import assert from 'node:assert/strict';import {validateLibrary} from './validate.js';
const sample=()=>({schemaVersion:1,sources:[{id:'pdf-1',type:'pdf',title:'Ejemplo',url:'https://example.org/example.pdf'},{id:'video-1',type:'youtube',title:'Ejemplo',url:'https://youtu.be/example'}],collections:[{id:'demo',title:'Demo',questions:[{id:'q1',question:'Pregunta',answer:'Respuesta',references:[{sourceId:'pdf-1',pageStart:2,pageEnd:3},{sourceId:'video-1',startSeconds:0,endSeconds:30}]}]}]});
test('valid library',()=>assert.deepEqual(validateLibrary(sample()),[]));
test('missing source',()=>{const d=sample();d.collections[0].questions[0].references[0].sourceId='missing';assert.match(validateLibrary(d).join(),/fuente inexistente/);});
test('invalid range',()=>{const d=sample();d.collections[0].questions[0].references[0].pageEnd=1;assert.match(validateLibrary(d).join(),/rango inválido/);});
test('unsafe url',()=>{const d=sample();d.sources[0].url='javascript:alert(1)';assert.match(validateLibrary(d).join(),/URL HTTP/);});
test('duplicate question',()=>{const d=sample();d.collections[0].questions.push(d.collections[0].questions[0]);assert.match(validateLibrary(d).join(),/duplicado/);});
test('bad shape',()=>assert.ok(validateLibrary(null).length));
