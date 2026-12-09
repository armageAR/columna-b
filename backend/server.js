import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {createHash,createHmac} from 'node:crypto';
import {validateLibrary} from './validate.js';

const port=Number(process.env.PORT || 3001);
const base=process.env.R2_PUBLIC_URL?.replace(/\/+$/,'');
const local=JSON.parse(await readFile(new URL('./content/library.json',import.meta.url),'utf8'));
function checked(data){const errors=validateLibrary(data);if(errors.length)throw Error(errors.join('; '));return data;}
checked(local);
const sha=x=>createHash('sha256').update(x).digest('hex');
const mac=(key,x)=>createHmac('sha256',key).update(x).digest();
const encode=x=>encodeURIComponent(x).replace(/[!'()*]/g,c=>'%'+c.charCodeAt(0).toString(16).toUpperCase());
const indexKey='published/index.json';
let cached=local,lastRefresh=0,inFlight,source='local';

async function s3(method,key,data,conditional=false){
 const endpoint=new URL(process.env.R2_ENDPOINT);
 if(endpoint.protocol!=='https:'||!endpoint.hostname.endsWith('.r2.cloudflarestorage.com'))throw Error('R2 endpoint inválido');
 const bucket=process.env.R2_BUCKET;
 const region=process.env.R2_REGION||'auto';
 const path='/'+[bucket,...key.split('/')].map(encode).join('/');
 const body=data===undefined?'':JSON.stringify(data);
 const stamp=new Date().toISOString().replace(/[:-]|\.\d{3}/g,'');
 const date=stamp.slice(0,8),scope=date+'/'+region+'/s3/aws4_request';
 const headers={'host':endpoint.host,'x-amz-content-sha256':sha(body),'x-amz-date':stamp};
 if(data!==undefined)headers['content-type']='application/json';
 if(conditional===true)headers['if-none-match']='*';
 if(typeof conditional==='string')headers['if-match']=conditional;
 const names=Object.keys(headers).sort();
 const canonical=method+'\n'+path+'\n\n'+names.map(k=>k+':'+headers[k]+'\n').join('')+'\n'+names.join(';')+'\n'+sha(body);
 const signingKey=mac(mac(mac(mac('AWS4'+process.env.R2_SECRET_ACCESS_KEY,date),region),'s3'),'aws4_request');
 headers.authorization='AWS4-HMAC-SHA256 Credential='+process.env.R2_ACCESS_KEY_ID+'/'+scope+', SignedHeaders='+names.join(';')+', Signature='+mac(signingKey,'AWS4-HMAC-SHA256\n'+stamp+'\n'+scope+'\n'+sha(canonical)).toString('hex');
 const r=await fetch(endpoint.origin+path,{method,headers,...(data!==undefined?{body}:{}),signal:AbortSignal.timeout(15000)});
 if(!r.ok&&r.status!==404&&r.status!==412)throw Error('R2 '+method+' HTTP '+r.status);
 return r;
}
async function seed(){
 if(process.env.RAILWAY_ENVIRONMENT_NAME!=='development'||process.env.R2_BOOTSTRAP!=='true')return;
 for(const k of ['R2_ENDPOINT','R2_BUCKET','R2_ACCESS_KEY_ID','R2_SECRET_ACCESS_KEY'])if(!process.env[k])throw Error('Variable requerida: '+k);
 const existing=await s3('HEAD',indexKey);
 if(existing.ok){console.log('R2: índice publicado existente; sin cambios');return;}
 if(existing.status!==404)throw Error('No se pudo comprobar el índice');
 const version=sha(JSON.stringify(local)).slice(0,24);
 const prefix='published/versions/'+version+'/';
 const sources=prefix+'sources.json';
 const collections=local.collections.map(c=>({id:c.id,path:prefix+'collections/'+c.id+'.json'}));
 for(const [key,value] of [[sources,local.sources],...local.collections.map((c,i)=>[collections[i].path,c])]){
  const r=await s3('PUT',key,value,true);if(!r.ok&&r.status!==412)throw Error('No se pudo publicar '+key);
 }
 const r=await s3('PUT',indexKey,{schemaVersion:1,version,sources,collections},true);
 if(!r.ok&&r.status!==412)throw Error('No se pudo publicar el índice');
 console.log('R2: publicación inicial completada ('+local.collections.reduce((n,c)=>n+c.questions.length,0)+' preguntas)');
}
async function publishImport(file){
 if(process.env.RAILWAY_ENVIRONMENT_NAME!=='development')return;
 const patch=JSON.parse(await readFile(new URL('./content/'+file,import.meta.url),'utf8'));
 const current=await s3('GET',indexKey);
 if(!current.ok)throw Error('No se pudo leer índice R2');
 const etag=current.headers.get('etag');if(!etag)throw Error('Índice sin ETag');
 const index=await current.json();
 if(index.schemaVersion!==1||!Array.isArray(index.collections)||! /^[a-f0-9]{24}$/.test(index.version))throw Error('Índice no válido');
 const prefix='published/versions/'+index.version+'/';
 if(index.sources!==prefix+'sources.json'||index.collections.some(c=>!c||! /^[a-z0-9][a-z0-9-]*$/.test(c.id)||c.path!==prefix+'collections/'+c.id+'.json'))throw Error('Rutas de índice no válidas');
 const signedJson=async key=>{const r=await s3('GET',key);if(!r.ok)throw Error('R2 GET '+r.status+' '+key);return r.json();};
 const [sources,...collections]=await Promise.all([signedJson(index.sources),...index.collections.map(c=>signedJson(c.path))]);
 let library=checked({schemaVersion:1,sources,collections});
 if(patch.library){
  const target=checked(patch.library);
  if(file==='review-2026-12-08.json'&&library.sources.some(s=>s.id==='catecismo-allende-469')){console.log(file+': revisión superada por catecismo; sin cambios');return;}
  if(JSON.stringify(library)===JSON.stringify(target)|| (file!=='review-categories-2026-12-09.json'&&target.collections.every(tc=>tc.questions.every(tq=>library.collections.some(lc=>lc.questions.some(lq=>lq.id===tq.id))))&&patch.removed.every(x=>!library.collections.some(lc=>lc.questions.some(lq=>lq.id===x.from))))){console.log(file+': revisión ya publicada; sin cambios');return;}
  if(patch.expectedVersion&&index.version!==patch.expectedVersion)throw Error('Versión de origen cambió: '+index.version+'; revisión detenida');
  if(library.collections.reduce((n,c)=>n+c.questions.length,0)!==patch.expectedCount||JSON.stringify(library.sources.map(s=>s.id))!==JSON.stringify(patch.expectedSourceIds))throw Error('Biblioteca de origen no coincide; revisión detenida');
  const oldIds=new Set(library.collections.flatMap(c=>c.questions.map(q=>q.id)));
  const newIds=new Set(target.collections.flatMap(c=>c.questions.map(q=>q.id)));
  const removed=new Set(patch.removed.map(x=>x.from));
  const added=new Set(patch.addedIds||[]);
  if([...oldIds].some(id=>!newIds.has(id)&&!removed.has(id))||[...newIds].some(id=>!oldIds.has(id)&&!added.has(id))||[...added].some(id=>oldIds.has(id)||!newIds.has(id))||patch.removed.some(x=>!oldIds.has(x.from)||newIds.has(x.from)||!newIds.has(x.into)))throw Error('Identificadores no coinciden con revisión');
  const refs=new Set(target.collections.flatMap(c=>c.questions.flatMap(q=>q.references.map(r=>JSON.stringify(r)))));
  if(library.collections.some(c=>c.questions.some(q=>q.references.some(r=>!refs.has(JSON.stringify(r))))))throw Error('La revisión pierde referencias');
  library=target;
 }else{

 if(patch.source?library.sources.some(s=>s.id===patch.source.id):patch.added.every(({card})=>library.collections.some(c=>c.questions.some(q=>q.id===card.id)))){console.log(file+': importación ya publicada; sin cambios');return;}
 if(patch.expectedVersion&&index.version!==patch.expectedVersion)throw Error('Versión de origen cambió: '+index.version+'; importación detenida');
 if(patch.requiresSource&&!library.sources.some(s=>s.id===patch.requiresSource))throw Error('Importación previa requerida: '+patch.requiresSource);
 if(patch.source)library.sources.push(patch.source);
 for(const collection of patch.newCollections){if(library.collections.some(c=>c.id===collection.id))throw Error('Categoría duplicada');library.collections.push(collection);}
 const questions=new Map(library.collections.flatMap(c=>c.questions.map(q=>[q.id,q])));
 for(const {collectionId,card} of patch.added){
  if(questions.has(card.id))throw Error('Pregunta duplicada: '+card.id);
  const collection=library.collections.find(c=>c.id===collectionId);if(!collection)throw Error('Categoría inexistente');
  collection.questions.push(card);questions.set(card.id,card);
 }
 for(const update of patch.updates){const q=questions.get(update.id);if(!q)throw Error('Pregunta a actualizar inexistente');const {appendComment,appendReferences,...replacement}=update;Object.assign(q,replacement);if(appendComment)q.comment=[q.comment,appendComment].filter(Boolean).join('\n\n');if(appendReferences)q.references.push(...appendReferences);}
 checked(library);
 }
 const count=library.collections.reduce((n,c)=>n+c.questions.length,0);if(count!==(patch.library?patch.expectedCount-patch.removed.length+(patch.addedIds?.length||0):patch.total||66))throw Error('Total inesperado: '+count);
 const version=sha(JSON.stringify(library)).slice(0,24);
 const nextPrefix='published/versions/'+version+'/';
 const nextSources=nextPrefix+'sources.json';
 const nextCollections=library.collections.map(c=>({id:c.id,path:nextPrefix+'collections/'+c.id+'.json'}));
 for(const [key,value] of [[nextSources,library.sources],...library.collections.map((c,i)=>[nextCollections[i].path,c])]){
  const r=await s3('PUT',key,value,true);if(!r.ok&&r.status!==412)throw Error('No se pudo publicar '+key);
  const actual=await signedJson(key);if(JSON.stringify(actual)!==JSON.stringify(value))throw Error('Objeto no coincide: '+key);
 }
 const nextIndex={schemaVersion:1,version,sources:nextSources,collections:nextCollections};
 // Only the development importer writes the index. Verify the origin immediately
 // before switching the pointer; R2 has rejected both If-Match representations.
 // This is a single-writer guard, not an atomic compare-and-swap.
 const latest=await s3('GET',indexKey);
 if(!latest.ok)throw Error('No se pudo verificar el índice antes de publicar');
 const latestIndex=await latest.json();
 if(latestIndex.version===version){console.log(file+': publicación ya confirmada: '+count+' preguntas');return;}
 if(JSON.stringify(latestIndex)!==JSON.stringify(index))throw Error('Conflicto de publicación; índice cambió');
 const result=await s3('PUT',indexKey,nextIndex);
 if(!result.ok)throw Error('Índice no actualizado: '+result.status+'; '+(await result.text()).slice(0,300));
 const readback=await signedJson(indexKey);if(readback.version!==version)throw Error('Versión publicada no coincide');
 console.log(file+': publicación confirmada: '+count+' preguntas; versión '+version);
}

async function getJson(key){
 if(typeof key!=='string'||!/^published\/(?:index\.json|versions\/[a-f0-9]{24}\/(?:sources\.json|collections\/[a-z0-9-]+\.json))$/.test(key))throw Error('Ruta de contenido inválida');
 const r=await fetch(base+'/'+key,{signal:AbortSignal.timeout(8000),cache:'no-store',redirect:'error'});
 if(!r.ok)throw Error('Contenido HTTP '+r.status+' en '+key+' (server='+ (r.headers.get('server')||'desconocido')+', cf-ray='+(r.headers.get('cf-ray')||'no')+')');
 return r.json();
}
async function refresh(){
 if(!base)return cached;
 if(Date.now()-lastRefresh<60000)return cached;
 if(inFlight)return inFlight;
 inFlight=(async()=>{
  try{
   const index=await getJson(indexKey);
   if(index.schemaVersion!==1||!Array.isArray(index.collections)||!index.collections.length||!/^([a-f0-9]{24})$/.test(index.version))throw Error('Índice inválido');
   const prefix='published/versions/'+index.version+'/';
   if(index.sources!==prefix+'sources.json'||index.collections.some(c=>!c||! /^[a-z0-9][a-z0-9-]*$/.test(c.id)||c.path!==prefix+'collections/'+c.id+'.json'))throw Error('Rutas de índice inválidas');
   const [sources,...collections]=await Promise.all([getJson(index.sources),...index.collections.map(c=>getJson(c.path))]);
   if(collections.some((c,i)=>c.id!==index.collections[i].id))throw Error('Colección incorrecta');
   cached=checked({schemaVersion:1,sources,collections});if(source!=='r2')console.log('R2 lectura confirmada: '+collections.reduce((n,c)=>n+c.questions.length,0)+' preguntas');source='r2';
  }catch(e){console.warn('R2 lectura: '+e.message+'; se conserva '+source);}
  finally{lastRefresh=Date.now();inFlight=undefined;}
  return cached;
 })();
 return inFlight;
}
createServer(async (req,res)=>{
 res.setHeader('Content-Type','application/json; charset=utf-8');
 res.setHeader('Cache-Control','no-store');
 if(req.method!=='GET'){res.writeHead(405,{Allow:'GET'});return res.end(JSON.stringify({error:'Método no permitido'}));}
 const path=new URL(req.url,'http://localhost').pathname.replace(/\/+$/,'');
 if(path==='/api/health'||path==='/health'){await refresh();return res.end(JSON.stringify({status:'ok',contentSource:source}));}
 if(path!=='/api/library'&&path!=='/library'){console.warn('Ruta API no encontrada: '+path);res.writeHead(404);return res.end(JSON.stringify({error:'No encontrado'}));}
 res.end(JSON.stringify(await refresh()));
}).listen(port,()=>{console.log('API en puerto '+port);(async()=>{try{await seed();await publishImport('import-vademecum-2015.json');await publishImport('import-terrones-33.json');await publishImport('import-pequenas-luces.json');await publishImport('import-columnas-dignidades.json');await publishImport('review-2026-12-08.json');await publishImport('import-marcha-aprendiz.json');await publishImport('review-catecismo-2026-12-09.json');await publishImport('review-categories-2026-12-09.json');}catch(e){console.error('R2 migración: '+e.message);}lastRefresh=0;await refresh();})()});
