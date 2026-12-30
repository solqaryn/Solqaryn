import {test,expect} from '@playwright/test';
import {createRequire} from 'node:module';
import {execFileSync} from 'node:child_process';
import {readFile,stat,mkdir,writeFile} from 'node:fs/promises';
import {resolve,extname} from 'node:path';
import {ensureSeedAdminTenantMembershipForCi} from './tenant-bootstrap';
const api='http://127.0.0.1:5005',front='http://127.0.0.1:4200',root='solqarynqa.cloud';
if(process.env.CI!=='true'||process.env.GITHUB_REPOSITORY!=='solqaryn/Solqaryn'||process.env.GITHUB_REF!=='refs/heads/qa'||process.env.GITHUB_RUN_ATTEMPT!=='1'||process.env.PHASE7_API_URL!==api||process.env.PLAYWRIGHT_TEST_BASE_URL!==front||process.env.ConnectionStrings__DefaultConnection!=='Server=127.0.0.1;Port=3306;Database=solqaryn_qa_route_audit;User=root;Password=qa-local-fixture-only;SslMode=Required;')throw Error('QA local only');
const req=createRequire(resolve('package.json'));
const {dispatch}=req('./server/public-edge.js'),{dispatchJourneyApi}=req('./server/public-journey-api.js');
const binding={...req('./server/hosting-publication-binding.js').QA,apiUpstream:api};
const dist=resolve('dist/solqaryn-public-qa/browser'), out=resolve(process.env.RUNNER_TEMP!,'qa-aud10-gateway');
const entities=[{id:1,k:'A',slug:'aud10-local-a',host:'aud10-a.example.com',price:100},{id:2,k:'B',slug:'aud10-local-b',host:'aud10-b.example.com',price:230}];
const customHosts=entities.map(e=>e.host);
const name=(e:typeof entities[number])=>'QA AUD10 LOCAL PRODUCTO '+e.k;
const sku=(e:typeof entities[number])=>'AUD10LOCAL-'+e.k;
const sql=(q:string)=>execFileSync('mysql',['--protocol=tcp','-h','127.0.0.1','-P','3306','-u','root','solqaryn_qa_route_audit','--batch','--skip-column-names','-e',q],{env:{...process.env,MYSQL_PWD:'qa-local-fixture-only'},encoding:'utf8'}).trim();
const report={scope:'isolated-local-mysql-api-real-public-edge',sha:process.env.GITHUB_SHA,modeChecks:[] as unknown[],negative:0,orders:0,result:'FAIL'};
async function localFetch(url:URL,o:RequestInit){if(new URL(url).origin!==api)throw Error('outside local API');return fetch(url,o);}
function modeRoutes(e:typeof entities[number]){return [['slug','https://'+root,'/'+e.slug],['subdominio','https://'+e.slug+'.'+root,''],['dominio','https://'+e.host,'']];}
test('AUD10 gateway público real con MySQL descartable A/B',async({browser})=>{
 test.setTimeout(240000);await mkdir(out,{recursive:true});
 ensureSeedAdminTenantMembershipForCi('1');ensureSeedAdminTenantMembershipForCi('2');
 const ids:Record<string,number>={};
 for(const e of entities){
  expect(sql("SELECT COUNT(*) FROM Empresas WHERE Id="+e.id+" AND Activa=1 AND Eliminado=0")).toBe('1');
  expect(sql("SELECT COUNT(*) FROM TiendasPublicadas WHERE EmpresaId="+e.id)).toBe('0');
  expect(sql("SELECT COUNT(*) FROM Productos WHERE EmpresaId="+e.id+" AND Nombre='"+name(e)+"'")).toBe('0');
  const statements=[
   "START TRANSACTION",
   "UPDATE Empresas SET Nombre='QA AUD10 LOCAL EMPRESA "+e.k+"',FechaActualizacion=UTC_TIMESTAMP() WHERE Id="+e.id+" AND Activa=1 AND Eliminado=0",
   "INSERT INTO TiendasPublicadas(EmpresaId,Slug,Publicada,SlugAutorizado,SubdominioAutorizado,DominioPropioAutorizado,SlugHabilitado,SubdominioHabilitado,DominioPropioHabilitado,DominioPropio,DominioProveedorVerificado,DominioVerificadoUtc,DominioValidoHastaUtc,Principal,Version) VALUES("+e.id+",'"+e.slug+"',1,1,1,1,1,1,1,'"+e.host+"','vercel-qa',UTC_TIMESTAMP()-INTERVAL 1 MINUTE,UTC_TIMESTAMP()+INTERVAL 1 HOUR,'slug',REPLACE(UUID(),'-',''))",
   "INSERT INTO Categorias(EmpresaId,Nombre,Activa,Eliminada,FechaCreacion,FechaActualizacion) VALUES("+e.id+",'QA AUD10 LOCAL CATEGORIA "+e.k+"',1,0,UTC_TIMESTAMP(),UTC_TIMESTAMP())","SET @c=LAST_INSERT_ID()",
   "INSERT INTO Sucursales(EmpresaId,Codigo,Nombre,Activa,Eliminado,ZonaHoraria,FechaCreacion,FechaActualizacion) VALUES("+e.id+",'"+sku(e)+"S','QA AUD10 LOCAL SUCURSAL "+e.k+"',1,0,'America/Tegucigalpa',UTC_TIMESTAMP(),UTC_TIMESTAMP())","SET @s=LAST_INSERT_ID()",
   "INSERT INTO Almacenes(SucursalId,Codigo,Nombre,Tipo,Activo,Eliminado,FechaCreacion,FechaActualizacion) VALUES(@s,'"+sku(e)+"W','QA AUD10 LOCAL ALMACEN "+e.k+"',1,1,0,UTC_TIMESTAMP(),UTC_TIMESTAMP())","SET @w=LAST_INSERT_ID()",
   "INSERT INTO Productos(EmpresaId,CategoriaId,Nombre,Marca,Modelo,Descripcion,TipoInventario,Cantidad,Costo,Precio,UmbralStockBajo,Activo,EsDestacado,Eliminado,FechaCreacion,FechaActualizacion) VALUES("+e.id+",@c,'"+name(e)+"','','','QA sintético aislado',1,3,30,"+e.price+",1,1,1,0,UTC_TIMESTAMP(),UTC_TIMESTAMP())","SET @p=LAST_INSERT_ID()",
   "INSERT INTO ProductoVariantes(EmpresaId,ProductoId,Sku,Cantidad,UmbralStockBajo,Costo,Precio,Activo,Eliminado,EsTecnica,FechaCreacion,FechaActualizacion) VALUES("+e.id+",@p,'"+sku(e)+"',3,1,30,"+e.price+",1,0,1,UTC_TIMESTAMP(),UTC_TIMESTAMP())","SET @v=LAST_INSERT_ID()",
   "INSERT INTO ExistenciasVariante(EmpresaId,ProductoVarianteId,AlmacenId,StockFisico,StockReservado,StockTransito,StockMinimo,FechaCreacion,FechaActualizacion) VALUES("+e.id+",@v,@w,3,0,0,1,UTC_TIMESTAMP(),UTC_TIMESTAMP())","COMMIT","SELECT @p"
  ]; const id=Number(sql(statements.join(';')+';'));expect(Number.isSafeInteger(id)&&id>0).toBe(true);ids[e.k]=id;
 }
 const scopes:Record<string,string>={};
 try{
  for(const e of entities){
   const other=entities.find(x=>x.id!==e.id)!;
   for(const [mode,origin,base] of modeRoutes(e)){
    const ctx=await browser.newContext({viewport:{width:mode==='slug'?390:1280,height:900},serviceWorkers:'block',reducedMotion:'reduce'});
    try{
     await ctx.route('**/*',async rt=>{
      const r=rt.request(),u=new URL(r.url());if(u.origin!==origin)return rt.abort('blockedbyclient');
      const input={headers:{...r.headers(),host:u.hostname},method:r.method(),path:u.pathname,query:Object.fromEntries(u.searchParams)};
      if(u.pathname==='/servicio-publicacion-direccion'){const v=await dispatch(input,{binding,customHosts,fetchImpl:localFetch});return rt.fulfill({status:v.status,contentType:'application/json',body:JSON.stringify(v)});}
      if(u.pathname.startsWith('/servicio-publico/')){
       const op=u.pathname.slice('/servicio-publico/'.length);
       if(r.method()!=='GET'&&!(r.method()==='POST'&&op==='catalogo/productos/contexto'))return rt.abort('blockedbyclient');
       const v=await dispatchJourneyApi({...input,query:{...input.query,operacion:op},body:r.method()==='POST'?r.postDataJSON():undefined},{binding,customHosts,fetchImpl:localFetch});
       return rt.fulfill({status:v.status,contentType:'application/json',body:JSON.stringify(v.body)});
      }
      if(u.pathname.startsWith('/api/')||r.method()!=='GET')return rt.fulfill({status:404});
      const f=resolve(dist,'.'+u.pathname);if(f!==dist&&!f.startsWith(dist+'/'))return rt.fulfill({status:404});
      if(await stat(f).then(s=>s.isFile(),()=>false)){const m:Record<string,string>={'.js':'application/javascript','.css':'text/css','.html':'text/html','.woff2':'font/woff2','.svg':'image/svg+xml'};return rt.fulfill({status:200,contentType:m[extname(f)]||'application/octet-stream',body:await readFile(f)});}
      const v=await dispatch(input,{binding,customHosts,fetchImpl:localFetch});return rt.fulfill({status:v.status,contentType:'text/html',body:v.status===200?await readFile(resolve(dist,'index.html')):''});
     });
     const p=await ctx.newPage();const resolution=p.waitForResponse(r=>new URL(r.url()).pathname==='/servicio-publicacion-direccion'&&r.request().method()==='GET');
     await p.goto(origin+(base||'/'));
     const rr=await resolution;expect(rr.status(),mode+' resolver').toBe(200);const v=await rr.json();expect(v.slug).toBe(e.slug);expect(v.portada.identidad.nombreComercial).toBe('QA AUD10 LOCAL EMPRESA '+e.k);expect(v.ambito).toMatch(/^[a-f0-9]{64}$/);if(scopes[e.k])expect(v.ambito).toBe(scopes[e.k]);else scopes[e.k]=v.ambito;
     await p.getByRole('link',{name:'QA AUD10 LOCAL EMPRESA '+e.k+', inicio',exact:true}).waitFor({timeout:45000});
     await p.goto(origin+base+'/productos');const card=p.locator('article.product-card').filter({hasText:name(e)});await expect(card).toHaveCount(1,{timeout:45000});await expect(p.locator('article.product-card').filter({hasText:name(other)})).toHaveCount(0);
     await card.getByRole('link',{name:'Ver producto',exact:true}).click();await expect(p.getByRole('heading',{name:name(e),exact:true})).toBeVisible({timeout:45000});
     expect(new URL(p.url()).origin).toBe(origin);await p.screenshot({path:resolve(out,e.k+'-'+mode+'.png'),fullPage:true});
     report.modeChecks.push({tenant:e.k,mode,product:ids[e.k],origin:origin.replace('solqarynqa.cloud','qa-root'),result:'PASS'});
     console.log('QA_AUD10_GATEWAY_MODE=PASS tenant='+e.k+' mode='+mode);
    }finally{await ctx.close();}
   }
  }
  expect(scopes.A).not.toBe(scopes.B);
  const mismatch=await dispatchJourneyApi({method:'GET',headers:{host:entities[1].host,'x-storefront-scope':scopes.A},query:{ruta:'/',operacion:'catalogo/productos'}},{binding,customHosts,fetchImpl:localFetch});
  expect(mismatch.status).toBe(404);report.negative++;
  expect(sql('SELECT COUNT(*) FROM PedidosVenta WHERE EmpresaId IN (1,2)')).toBe('0');expect(sql('SELECT COUNT(*) FROM Facturas WHERE EmpresaId IN (1,2)')).toBe('0');report.result='PASS';
 }finally{await writeFile(resolve(out,'result.json'),JSON.stringify(report,null,2)+'\n');}
});
