import {createServer,request} from 'node:http';
import {readFile} from 'node:fs/promises';
import {resolve,extname,sep} from 'node:path';
const root=resolve('dist');
const backend=new URL(process.env.BACKEND_URL||'http://localhost:3001');
const types={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.svg':'image/svg+xml','.json':'application/json','.png':'image/png','.ico':'image/x-icon'};
createServer(async(req,res)=>{
 const url=new URL(req.url,'http://localhost');
 if(url.pathname.startsWith('/api/')){
 const upstream=request(new URL(url.pathname+url.search,backend),{method:req.method,headers:{accept:'application/json'}},r=>{res.writeHead(r.statusCode||502,r.headers);r.pipe(res);});
 upstream.on('error',()=>{if(!res.headersSent)res.writeHead(502,{'Content-Type':'application/json'});res.end(JSON.stringify({error:'Backend no disponible'}));});upstream.setTimeout(15000,()=>upstream.destroy());req.pipe(upstream);return;
 }
 try{let path=resolve(root,'.'+decodeURIComponent(url.pathname));if(path!==root&&!path.startsWith(root+sep)){res.writeHead(403);return res.end();}if(url.pathname==='/'||!extname(path))path=resolve(root,'index.html');const data=await readFile(path);res.writeHead(200,{'Content-Type':types[extname(path)]||'application/octet-stream','Cache-Control':path.endsWith('index.html')?'no-cache':'public, max-age=3600'});res.end(data);}catch{res.writeHead(404);res.end('No encontrado');}
}).listen(Number(process.env.PORT||8080),'::',()=>console.log('Frontend listo'));
