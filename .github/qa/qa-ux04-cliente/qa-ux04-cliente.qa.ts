import { expect, test, request as apiRequest } from '@playwright/test';
import type { APIRequestContext, Page, Locator } from '@playwright/test';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { QA_CLOSURE_READER } from './qa-closure-reader';
import type { RouteFixtureManifest } from './qa-route-fixtures';

const api='http://127.0.0.1:5005',front='http://127.0.0.1:4200';
if(process.env.CI!=='true'||process.env.GITHUB_REPOSITORY!=='solqaryn/Solqaryn'||
   process.env.GITHUB_REF!=='refs/heads/qa'||process.env.GITHUB_RUN_ATTEMPT!=='1'||
   process.env.E2E_TENANT_ID!=='1'||process.env.PHASE7_API_URL!==api||process.env.PLAYWRIGHT_TEST_BASE_URL!==front||
   !/^Server=127\.0\.0\.1;Port=3306;Database=solqaryn_qa_route_audit;User=root;Password=[^;]+;SslMode=Required;$/.test(process.env.ConnectionStrings__DefaultConnection||''))throw Error('QA local only');
type Envelope<T>={success:boolean;data:T};
function fixture(path:string){
  const m=JSON.parse(process.env.QA_ROUTE_FIXTURE_MANIFEST||'{}') as RouteFixtureManifest;
  const item=m[path],id=item&&'url' in item?Number(/\/(\d+)(?:\/[^/]+)?$/.exec(item.url)?.[1]):NaN;
  expect(Number.isSafeInteger(id)&&id>0).toBe(true);return id;
}
function match(u:URL,path:string){return u.protocol==='http:'&&['127.0.0.1','localhost'].includes(u.hostname)&&u.port==='5005'&&u.pathname===path&&!u.username&&!u.password;}
async function data<T>(r:{ok():boolean;status():number;json():Promise<unknown>},stage:string){
  const j=await r.json() as Envelope<T>&{message?:string;title?:string;detail?:string};
  expect(r.ok(),stage+' HTTP '+r.status()+': '+String(j.message??j.detail??j.title??'sin detalle').slice(0,160)).toBe(true);
  expect(j.success,stage).toBe(true);expect(j.data).not.toBeNull();return j.data;
}
async function actor(tenant:number,user:string,administrador=user==='e2e_admin'){
  const login=await apiRequest.newContext({baseURL:api});
  try{
    const a=await data<{token:string}>(await login.post('/auth/login',{data:{nombreUsuario:user,password:process.env.PHASE7_ADMIN_PASSWORD},maxRedirects:0}),'login');
    const ctx=await apiRequest.newContext({baseURL:api,extraHTTPHeaders:{Authorization:'Bearer '+a.token,'X-Empresa-Id':String(tenant)}});
    try{const actual=await data<{empresaId:number;esAdministrador:boolean}>(await ctx.get('/tenant-context/'+tenant,{maxRedirects:0}),'tenant');
      expect(actual.empresaId).toBe(tenant);expect(actual.esAdministrador).toBe(administrador);return ctx;
    }catch(e){await ctx.dispose();throw e;}
  }finally{await login.dispose();}
}



const route='/devoluciones-clientes';
type ReturnLine={ventaDetalleId:number;cantidad:number;montoReferencia:number;precioUnitarioSnapshot?:number;resolucion:number};
type Devolucion={id:number;ventaId:number;facturaId:number;observaciones:string;estado:number|string;montoReferencia:number;motivoAnulacion?:string;detalles:ReturnLine[]};
const tag=(s:string)=>'QA60-'+s+'-'+process.env.GITHUB_RUN_ID;
const form=(p:Page)=>p.locator('app-devolucion-cliente-form'),detail=(p:Page)=>p.locator('app-devolucion-cliente-detail');
const state=(r:Devolucion,n:number,name:string)=>r.estado===n||r.estado===name;
async function start(p:Page,user='e2e_admin'){await p.goto('/login');await p.locator('input[formcontrolname="nombreUsuario"]').fill(user);await p.locator('input[formcontrolname="password"]').fill(process.env.PHASE7_ADMIN_PASSWORD!);await p.locator('button[type="submit"]').click();
 const selector=p.locator('app-tenant-selector');
 await Promise.race([p.waitForURL(u=>u.pathname==='/dashboard',{timeout:45000}),selector.waitFor({state:'visible',timeout:45000})]);
 if(await selector.isVisible()){
  await selector.getByLabel('ID de empresa',{exact:true}).fill('1');
  await selector.getByRole('button',{name:'Entrar a la empresa',exact:true}).click();
 }
 await p.waitForURL(u=>u.pathname==='/dashboard',{timeout:45000});}
function response(p:Page,path:string,method:string){return p.waitForResponse(r=>match(new URL(r.url()),path)&&r.request().method()===method,{timeout:45000});}
const read=async(c:APIRequestContext,id:number)=>data<Devolucion>(await c.get(route+'/'+id,{maxRedirects:0}),'devolución persistida');
async function confirmarBorrador(p:Page,accion:Locator,path:string,method:'POST'|'PUT',campo?:Locator){
 let escrituras=0;const anterior=campo?await campo.inputValue():null;
 const observar=(r:import('@playwright/test').Request)=>{if(r.method()===method&&match(new URL(r.url()),path))escrituras++;};
 p.on('request',observar);
 const alerta=p.locator('app-alert-dialog'),titulo=method==='PUT'?'Confirmar actualización':'Confirmar creación';
 try {
  await accion.click();await expect(alerta.getByRole('heading',{name:titulo,exact:true})).toBeVisible();
  expect(escrituras).toBe(0);
  await alerta.getByRole('button',{name:'Cancelar',exact:true}).click();
  await expect(alerta).toHaveCount(0);await expect(accion).toBeEnabled();
  if(campo)await expect(campo).toHaveValue(anterior!);
  expect(escrituras).toBe(0);
  await accion.click();await expect(alerta.getByRole('heading',{name:titulo,exact:true})).toBeVisible();
  expect(escrituras).toBe(0);await alerta.getByRole('button',{name:'Guardar',exact:true}).click();
 }finally{p.off('request',observar);}
}
async function seed(c:APIRequestContext,label:string){
 const base=await read(c,fixture('/devoluciones-clientes/1'));
 expect(base.ventaId).toBe(fixture('/ventas/1'));expect(base.facturaId).toBe(fixture('/facturas/1'));
 const venta=await data<{estado:string;detalles:{id:number;cantidad:number;precioUnitario:number}[]}>(await c.get('/ventas/'+base.ventaId,{maxRedirects:0}),'venta directa base');
 expect(venta.estado).toBe('Confirmada');expect(venta.detalles).toHaveLength(1);
 const linea=venta.detalles[0];expect(linea.id).toBeGreaterThan(0);expect(linea.cantidad).toBeGreaterThanOrEqual(1);expect(linea.precioUnitario).toBeGreaterThan(0);
 return {venta,facturaId:base.facturaId,body:{ventaId:base.ventaId,facturaId:base.facturaId,observaciones:tag(label),detalles:[{ventaDetalleId:linea.id,cantidad:1,resolucion:3}]}};
}
async function create(c:APIRequestContext,body:Awaited<ReturnType<typeof seed>>['body'],key:string){
 return data<Devolucion>(await c.post(route,{data:body,headers:{'Idempotency-Key':key},maxRedirects:0}),'alta');
}


async function decision(p:Page,b:Locator,titulo:string,yes:string,accept:boolean,writes:string[]){
 const n=writes.length;await expect(b).toBeEnabled();await b.click();
 const alert=p.locator('app-alert-dialog');await expect(alert.getByRole('heading',{name:titulo,exact:true})).toBeVisible();
 expect(writes).toHaveLength(n);await alert.getByRole('button',{name:accept?yes:'Volver',exact:true}).click();await expect(alert).toHaveCount(0);
 if(!accept)expect(writes).toHaveLength(n);
}
type Nota={id:number;facturaId:number;estado:string;saldoAFavor:number;importeAplicado:number;aplicaciones:{id:number;facturaId:number;importe:number;claveOperacion?:string|null;revertidaUtc?:string|null}[]};
const nc='/notas-credito-cliente';
async function readNota(c:APIRequestContext,id:number){return data<Nota>(await c.get(nc+'/'+id,{maxRedirects:0}),'nota persistida');}
async function ancho(p:Page,width:number){await p.setViewportSize({width,height:900});await expect.poll(()=>p.evaluate(()=>document.documentElement.scrollWidth-innerWidth)).toBeLessThanOrEqual(2);}

const SEGUNDO_ADMIN='e2e_qa_nc_otro_admin';
function prepararOtroAdmin(){
 const local=/^Server=127\.0\.0\.1;Port=3306;Database=solqaryn_qa_route_audit;User=root;Password=([^;]+);SslMode=Required;$/.exec(process.env.ConnectionStrings__DefaultConnection??'');
 if(!local||process.env.CI!=='true'||process.env.GITHUB_REF!=='refs/heads/qa'||process.env.PHASE7_API_URL!==api)throw Error('Fixture fuera del runner local');
 const q=(input:string)=>execFileSync('mysql',['--protocol=tcp','--host=127.0.0.1','--port=3306','--user=root','--batch','--skip-column-names','solqaryn_qa_route_audit'],{input,encoding:'utf8',timeout:15000,env:{...process.env,MYSQL_PWD:local[1]}}).trim();
 expect(q(`SELECT COUNT(*) FROM Usuarios u JOIN UsuarioEmpresas m ON m.UsuarioId=u.Id JOIN Roles r ON r.Id=m.RolId WHERE u.NombreUsuario='e2e_admin' AND m.EmpresaId=1 AND m.Activa=1 AND r.EsAdministrador=1 AND r.Activo=1 AND r.Eliminado=0 AND r.Ambito=1 AND (r.EmpresaId IS NULL OR r.EmpresaId=1);`)).toBe('1');
 expect(q(`START TRANSACTION;
 INSERT INTO Usuarios (NombreUsuario,NombreCompleto,PasswordHash,RolId,Activo,Bloqueado,Eliminado,FechaCreacion)
 SELECT 'e2e_qa_nc_otro_admin','QA segundo administrador descartable',u.PasswordHash,m.RolId,1,0,0,UTC_TIMESTAMP()
 FROM Usuarios u JOIN UsuarioEmpresas m ON m.UsuarioId=u.Id JOIN Roles r ON r.Id=m.RolId
 WHERE u.NombreUsuario='e2e_admin' AND m.EmpresaId=1 AND m.Activa=1 AND r.EsAdministrador=1 AND r.Activo=1 AND r.Eliminado=0 AND r.Ambito=1 AND (r.EmpresaId IS NULL OR r.EmpresaId=1);
 SET @creados=ROW_COUNT(); SET @otro=LAST_INSERT_ID();
 INSERT INTO UsuarioEmpresas (UsuarioId,EmpresaId,RolId,Activa,FechaCreacion,FechaActualizacion)
 SELECT Id,1,RolId,1,UTC_TIMESTAMP(),UTC_TIMESTAMP() FROM Usuarios WHERE Id=@otro AND @creados=1;
 SET @membresias=ROW_COUNT(); COMMIT; SELECT CONCAT(@creados,':',@membresias);`)).toBe('1:1');
 expect(q("SELECT COUNT(*) FROM UsuarioEmpresas m JOIN Usuarios u ON u.Id=m.UsuarioId WHERE u.NombreUsuario='e2e_qa_nc_otro_admin' AND m.Activa=1 AND m.EmpresaId=1;")).toBe('1');
}

test('UX04F cliente: devolución y nota con confirmaciones y recuperación real',async({page})=>{
 test.setTimeout(240000);
 prepararOtroAdmin();
 const admin=await actor(1,'e2e_admin'),foreign=await actor(2,'e2e_admin'),reader=await actor(1,QA_CLOSURE_READER),otro=await actor(1,SEGUNDO_ADMIN,true);
 const writes:string[]=[];page.on('request',r=>{const u=new URL(r.url());if(r.method()==='POST'&&u.port==='5005'&&(u.pathname.startsWith(route+'/')||u.pathname.startsWith(nc+'/')))writes.push(u.pathname);});
 try{
  const {body,venta}=await seed(admin,'UX04F');
  const d=await create(admin,body,tag('UX04F'));
  const ap=route+'/'+d.id,orig=await read(admin,d.id);
  const facturaAntes=await data<{id:number;ventaId:number;saldoPendiente:number;total:number}>(await admin.get('/facturas/'+body.facturaId,{maxRedirects:0}),'factura');
  expect(facturaAntes.saldoPendiente).toBeGreaterThanOrEqual(1);
  await start(page);await page.goto(ap);await ancho(page,320);
  const host=detail(page),confirm=host.getByTestId('confirmar-devolucion-cliente');
  await decision(page,confirm,'Confirmar devolución de cliente','Confirmar',false,writes);expect(await read(admin,d.id)).toEqual(orig);
  const rp=response(page,ap+'/confirmar','POST');
  await decision(page,confirm,'Confirmar devolución de cliente','Confirmar',true,writes);
  expect(state(await data<Devolucion>(await rp,'confirmación'),2,'Confirmada')).toBe(true);
  expect(state(await read(admin,d.id),2,'Confirmada')).toBe(true);
  expect((await foreign.get(ap,{maxRedirects:0})).status()).toBe(404);
  await host.getByLabel('Motivo de anulación').fill(tag('motivo'));
  const cancel=host.getByRole('button',{name:'Anular',exact:true});
  await decision(page,cancel,'Anular devolución de cliente','Anular',false,writes);
  expect(state(await read(admin,d.id),2,'Confirmada')).toBe(true);
  const cp=response(page,ap+'/anular','POST');await decision(page,cancel,'Anular devolución de cliente','Anular',true,writes);
  expect(state(await data<Devolucion>(await cp,'anulación'),3,'Anulada')).toBe(true);
  expect(state(await read(admin,d.id),3,'Anulada')).toBe(true);
  await page.reload();await expect(host.getByText('Venta #'+body.ventaId+' · Estado Anulada',{exact:true})).toBeVisible();
  const n=await data<Nota>(await admin.post(nc,{data:{facturaId:body.facturaId,montoCredito:1,motivo:tag('nota')},maxRedirects:0}),'crear nota');
  const endpoint=nc+'/'+n.id;
  await page.goto(endpoint);await ancho(page,390);
  const note=page.locator('app-nota-credito-cliente-detail'),emitir=note.getByTestId('emitir-nota');
  await decision(page,emitir,'Emitir nota de crédito de cliente','Emitir',false,writes);expect((await readNota(admin,n.id)).estado).toBe('Borrador');
  const ep=response(page,endpoint+'/emitir','POST');await decision(page,emitir,'Emitir nota de crédito de cliente','Emitir',true,writes);
  const emit=await data<Nota>(await ep,'emisión');expect(emit.estado).toBe('Emitida');expect(emit.saldoAFavor).toBe(1);
  const input=note.getByLabel('Importe a aplicar',{exact:true}),apply=note.getByTestId('aplicar-nota');
  await input.fill('0.5');await decision(page,apply,'Aplicar nota de crédito','Aplicar',false,writes);
  expect((await readNota(admin,n.id)).aplicaciones).toEqual([]);
  const application=endpoint+'/aplicaciones',matches=(u:URL)=>match(u,application);
  let payload:{facturaId:number;importe:number;claveOperacion:string}|undefined,applied:Nota|undefined;
  await page.route(matches,async route=>{
   payload=route.request().postDataJSON();applied=await data<Nota>(await route.fetch({maxRedirects:0}),'aplicación real');
   await route.abort('failed');
  });
  await decision(page,apply,'Aplicar nota de crédito','Aplicar',true,writes);
  await expect.poll(()=>applied?.saldoAFavor).toBe(0.5);
  await expect(note.getByRole('button',{name:'Reintentar esta operación'})).toBeVisible();
  const marker=()=>page.evaluate(()=>Object.entries(sessionStorage).filter(([k])=>k.startsWith('solqaryn.nc-cliente.v1:')));
  const m=await marker();expect(m).toHaveLength(1);
  expect(JSON.parse(m[0][1])).toEqual({clave:payload!.claveOperacion,huella:createHash('sha256').update(JSON.stringify([payload!.facturaId,payload!.importe])).digest('hex')});
  expect(applied!.aplicaciones).toHaveLength(1);expect(applied!.aplicaciones[0].claveOperacion).toBe(payload!.claveOperacion);
  expect((await reader.get(endpoint,{maxRedirects:0})).status()).toBe(404);
  const lecturaAjena=await readNota(otro,n.id);expect(lecturaAjena.aplicaciones).toHaveLength(1);expect(lecturaAjena.aplicaciones[0].claveOperacion??null).toBeNull();
  expect((await foreign.get(endpoint,{maxRedirects:0})).status()).toBe(404);
  await page.unroute(matches);await page.reload();await expect(note.getByTestId('estado-nota')).toHaveText('Emitida');
  await expect.poll(marker).toHaveLength(0);expect((await readNota(admin,n.id)).aplicaciones).toHaveLength(1);
  const replay=await data<Nota>(await admin.post(application,{data:payload,maxRedirects:0}),'repetición exacta');expect(replay.aplicaciones).toHaveLength(1);
  const applicationId=replay.aplicaciones[0].id;
  await ancho(page,1280);
  await note.getByLabel('Motivo para revertir aplicación '+applicationId).fill(tag('reversion'));
  const rev=note.getByRole('button',{name:'Revertir aplicación',exact:true});
  await decision(page,rev,'Revertir aplicación de crédito','Revertir',false,writes);
  expect((await readNota(admin,n.id)).importeAplicado).toBe(0.5);
  const vp=response(page,application+'/'+applicationId+'/revertir','POST');await decision(page,rev,'Revertir aplicación de crédito','Revertir',true,writes);
  expect((await data<Nota>(await vp,'reversión')).importeAplicado).toBe(0);
  // Segundo caso: otro administrador revierte la aplicación mientras el primer
  // navegador conserva una respuesta incierta. El reenvío debe reconocer el histórico.
  await input.fill('0.25');let segunda:{facturaId:number;importe:number;claveOperacion:string}|undefined,segundoResultado:Nota|undefined;
  await page.route(matches,async route=>{
    segunda=route.request().postDataJSON();
    segundoResultado=await data<Nota>(await route.fetch({maxRedirects:0}),'segunda aplicación');
    await route.abort('failed');
  });
  await decision(page,apply,'Aplicar nota de crédito','Aplicar',true,writes);
  await expect.poll(()=>segundoResultado?.importeAplicado).toBe(0.25);
  await expect(note.getByRole('button',{name:'Reintentar esta operación'})).toBeVisible();
  const segundaId=segundoResultado!.aplicaciones.find(a=>a.claveOperacion===segunda!.claveOperacion)?.id;
  expect(segundaId).toBeGreaterThan(0);
  const revertida=await data<Nota>(await otro.post(application+'/'+segundaId+'/revertir',{data:{motivo:tag('otro-revierte')},maxRedirects:0}),'otro operador revierte');
  expect(revertida.importeAplicado).toBe(0);expect(revertida.saldoAFavor).toBe(1);
  await page.unroute(matches);
  const retry=response(page,application,'POST');
  await decision(page,note.getByRole('button',{name:'Reintentar esta operación'}),'Reintentar operación de crédito','Reintentar',true,writes);
  expect((await retry).request().postDataJSON()).toEqual(segunda);
  const conciliada=await data<Nota>(await retry,'repetición de aplicación revertida');
  expect(conciliada.aplicaciones).toHaveLength(2);
  expect(conciliada.aplicaciones.find(x=>x.id===segundaId)?.revertidaUtc).toBeTruthy();
  expect(conciliada.importeAplicado).toBe(0);
  await expect(note.getByText('Solicitud conciliada: la aplicación anterior ya fue revertida.',{exact:true})).toBeVisible();
  await expect.poll(marker).toHaveLength(0);
  await note.getByLabel('Motivo de anulación',{exact:true}).fill(tag('anular'));
  const anul=note.getByTestId('anular-nota');
  await decision(page,anul,'Anular nota de crédito de cliente','Anular',false,writes);expect((await readNota(admin,n.id)).estado).toBe('Emitida');
  const np=response(page,endpoint+'/anular','POST');await decision(page,anul,'Anular nota de crédito de cliente','Anular',true,writes);
  expect((await data<Nota>(await np,'anulación nota')).estado).toBe('Anulada');await page.reload();await expect(note.getByTestId('estado-nota')).toHaveText('Anulada');
  expect((await readNota(admin,n.id)).aplicaciones).toHaveLength(2);
  expect(writes.filter(x=>x===application)).toHaveLength(3);
  const final=await data<{saldoPendiente:number}>(await admin.get('/facturas/'+body.facturaId,{maxRedirects:0}),'factura final');
  expect(final.saldoPendiente).toBe(facturaAntes.saldoPendiente);
 }finally{await Promise.all([admin.dispose(),foreign.dispose(),reader.dispose(),otro.dispose()]);}
});
