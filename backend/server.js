import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {validateLibrary} from './validate.js';
const port=Number(process.env.PORT || 3001);
createServer(async (req,res)=>{
  res.setHeader('Content-Type','application/json; charset=utf-8');
  if(req.method!=='GET'){res.writeHead(405,{Allow:'GET'});return res.end(JSON.stringify({error:'Método no permitido'}));}
  if(req.url==='/api/health') return res.end(JSON.stringify({status:'ok'}));
  if(req.url!=='/api/library'){res.writeHead(404);return res.end(JSON.stringify({error:'No encontrado'}));}
  try {const data=await readFile(new URL('./content/library.json',import.meta.url),'utf8'); const errors=validateLibrary(JSON.parse(data)); if(errors.length){console.error(errors);throw Error('Invalid library');} res.end(data);}
  catch {res.writeHead(500);res.end(JSON.stringify({error:'No se pudo cargar la biblioteca'}));}
}).listen(port,()=>console.log('API en puerto '+port));
