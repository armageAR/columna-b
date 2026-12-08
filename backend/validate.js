export function validateLibrary(data){
 const errors=[]; const fail=(p,m)=>errors.push(p+': '+m);
 const obj=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
 const str=x=>typeof x==='string'&&x.trim().length>0;
 const int=(x,min)=>Number.isSafeInteger(x)&&x>=min;
 const url=x=>{try{return typeof x==='string'&&['https:','http:'].includes(new URL(x).protocol)}catch{return false}};
 if(!obj(data))return ['library: debe ser un objeto'];
 if(data.schemaVersion!==1)fail('schemaVersion','debe ser 1');
 if(!Array.isArray(data.sources)||!Array.isArray(data.collections))return [...errors,'sources y collections deben ser arrays'];
 const sources=new Map(),collections=new Set(),questions=new Set();
 function id(x,p,set){if(!str(x)||!/^[a-z0-9][a-z0-9-]*$/.test(x))fail(p,'identificador inválido');else if(set.has(x))fail(p,'identificador duplicado');else return true;return false;}
 function optional(o,k,p){if(o[k]!==undefined&&!str(o[k]))fail(p+'.'+k,'texto no vacío esperado');}
 data.sources.forEach((s,i)=>{const p='sources['+i+']';if(!obj(s)){fail(p,'objeto esperado');return;}
 if(id(s.id,p+'.id',sources))sources.set(s.id,s);
 if(!str(s.title))fail(p+'.title','obligatorio');
 if(!['book','pdf','youtube','web','podcast'].includes(s.type))fail(p+'.type','tipo inválido');
 optional(s,'author',p);optional(s,'edition',p);
 if((s.type!=='book'||s.url!==undefined)&&!url(s.url))fail(p+'.url','URL HTTP(S) requerida');
 if(s.type==='youtube'&&url(s.url)&&!['youtube.com','www.youtube.com','m.youtube.com','youtu.be'].includes(new URL(s.url).hostname))fail(p+'.url','dominio YouTube esperado');
 });
 data.collections.forEach((c,i)=>{const p='collections['+i+']';if(!obj(c)){fail(p,'objeto esperado');return;}
 if(id(c.id,p+'.id',collections))collections.add(c.id);
 if(!str(c.title))fail(p+'.title','obligatorio');optional(c,'description',p);
 if(!Array.isArray(c.questions)||!c.questions.length){fail(p+'.questions','array no vacío requerido');return;}
 c.questions.forEach((q,j)=>{const qp=p+'.questions['+j+']';if(!obj(q)){fail(qp,'objeto esperado');return;}
 if(id(q.id,qp+'.id',questions))questions.add(q.id);
 for(const k of ['question','answer'])if(!str(q[k]))fail(qp+'.'+k,'obligatorio');
 optional(q,'comment',qp);
 if(!Array.isArray(q.references)){fail(qp+'.references','array requerido');return;}
 q.references.forEach((r,k)=>{const rp=qp+'.references['+k+']';if(!obj(r)){fail(rp,'objeto esperado');return;}
 const s=sources.get(r.sourceId);if(!s)fail(rp+'.sourceId','fuente inexistente');
 for(const [a,b,min] of [['pageStart','pageEnd',1],['startSeconds','endSeconds',0]]){
 if(r[a]!==undefined&&!int(r[a],min))fail(rp+'.'+a,'entero inválido');
 if(r[b]!==undefined&&(!int(r[b],min)||!int(r[a],min)||r[b]<r[a]))fail(rp+'.'+b,'rango inválido');
 }
 if(s&&['youtube','podcast'].includes(s.type)&&!int(r.startSeconds,0))fail(rp+'.startSeconds','inicio requerido');
 if(s&&['book','pdf'].includes(s.type)&&!int(r.pageStart,1))fail(rp+'.pageStart','página requerida');
 });
 });
 });return errors;
}
