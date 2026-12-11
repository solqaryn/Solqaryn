import { expect, test, request as apiRequest } from '@playwright/test';
import type { APIRequestContext } from '@playwright/test';
import { randomUUID } from 'node:crypto';
import { QA_CLOSURE_READER, QA_CATALOG_DENIED } from './qa-closure-reader';
const api='http://127.0.0.1:5005';
if(process.env.CI!=='true'||process.env.GITHUB_REPOSITORY!=='solqaryn/Solqaryn'||process.env.GITHUB_REF!=='refs/heads/qa'||process.env.GITHUB_RUN_ATTEMPT!=='1'||process.env.PHASE7_API_URL!==api||process.env.E2E_TENANT_ID!=='1'||!/^Server=127[.]0[.]0[.]1;Port=3306;Database=solqaryn_qa_route_audit;User=root;Password=[^;]+;SslMode=Required;$/.test(process.env.ConnectionStrings__DefaultConnection||'')) throw Error('QA local descartable exclusivamente');
type Receipt={id:number;codigo?:string;numero?:string;concepto?:string;nombre?:string;totalDebe?:number;totalHaber?:number;cuentaPadreId?:number;subcuentas?:Receipt[];activo?:boolean;estado?:number|string};
type Paged={items:Receipt[]};
async function data<T>(r:{ok():boolean;status():number;json():Promise<unknown>},label:string):Promise<T>{
  expect(r.ok(),label+' HTTP '+r.status()).toBe(true);
  const j=await r.json() as {success:boolean;data:T};expect(j.success,label).toBe(true);expect(j.data).not.toBeNull();return j.data;
}
async function actor(tenant:number,user='e2e_admin'){
  const login=await apiRequest.newContext({baseURL:api});
  try{
    const auth=await data<{token:string}>(await login.post('/auth/login',{data:{nombreUsuario:user,password:process.env.PHASE7_ADMIN_PASSWORD},maxRedirects:0}),'login');
    const ctx=await apiRequest.newContext({baseURL:api,extraHTTPHeaders:{Authorization:'Bearer '+auth.token,'X-Empresa-Id':String(tenant)}});
    try{
      const scope=await data<{empresaId:number;esAdministrador:boolean}>(await ctx.get('/tenant-context/'+tenant,{maxRedirects:0}),'tenant');
      expect(scope.empresaId).toBe(tenant);
      expect(scope.esAdministrador).toBe(user==='e2e_admin');
      return ctx;
    }catch(e){await ctx.dispose();throw e;}
  }finally{await login.dispose();}
}
const accounts='/cuentas-contables',periods='/api/periodos-contables',entries='/asientos-contables',centers='/centros-costo';
function account(code:string,name:string,parent?:number){return {codigo:code,nombre:name,tipo:1,cuentaPadreId:parent,aceptaMovimientos:true,activa:true};}
function period(start:string,end:string){return {fechaInicio:start+'T00:00:00Z',fechaFin:end+'T23:59:59Z'};}
async function post(ctx:APIRequestContext,path:string,body:unknown,label:string){return data<Receipt>(await ctx.post(path,{data:body,maxRedirects:0}),label);}
async function get(ctx:APIRequestContext,path:string){return data<Receipt>(await ctx.get(path,{maxRedirects:0}),path);}
test('contabilidad V11 escrituras y segregacion empresarial',async()=>{
  test.setTimeout(240000);
  const a=await actor(1),b=await actor(2),reader=await actor(1,QA_CLOSURE_READER),denied=await actor(1,QA_CATALOG_DENIED);
  const key='QA20-'+randomUUID().slice(0,8);
  try{
    const a1=await post(a,accounts,account(key+'-A1','Cuenta propia A1'),'alta cuenta A');
    const a2=await post(a,accounts,account(key+'-A2','Cuenta propia A2',a1.id),'subcuenta A');
    const b1=await post(b,accounts,account(key+'-B1','Cuenta propia B1'),'alta cuenta B');
    const b2=await post(b,accounts,account(key+'-B2','Cuenta propia B2'),'alta cuenta B2');
    expect((await get(a,accounts+'/'+a2.id)).cuentaPadreId).toBe(a1.id);
    expect((await b.get(accounts+'/'+a1.id)).status()).toBe(404);
    expect((await a.get(accounts+'/'+b1.id)).status()).toBe(404);
    expect((await b.put(accounts+'/'+a1.id,{data:account(key+'-ALTER','Ajena')})).status()).toBe(404);
    expect((await b.post(accounts,{data:account(key+'-CRUZADA','Ajena',a1.id)})).status()).toBe(404);
    const sameAccount=await post(b,accounts,account(key+'-A1','Cuenta B con mismo código'),'código independiente B');
    expect(sameAccount.id).not.toBe(a1.id);
    expect((await a.get(accounts+'/'+sameAccount.id)).status()).toBe(404);
    expect((await b.post(accounts,{data:account(key+'-A1','Duplicado propio')})).status()).toBe(409);
    const ownTree=await data<Receipt[]>(await a.get(accounts),'árbol A');
    const flatten=(nodes:Receipt[]):Receipt[]=>nodes.flatMap(n=>[n,...flatten(n.subcuentas??[])]);
    expect(flatten(ownTree).map(x=>x.id)).toEqual(expect.arrayContaining([a1.id,a2.id]));
    expect(flatten(ownTree).map(x=>x.id)).not.toContain(b1.id);
    expect((await reader.post(accounts,{data:account(key+'-LECTOR','Denegada')})).status()).toBe(403);
    expect((await denied.get(accounts)).status()).toBe(403);
    const changed=await data<Receipt>(await a.put(accounts+'/'+a2.id,{data:account(key+'-A2','Cuenta A2 actualizada',a1.id)}),'edición A');
    expect(changed.nombre).toBe('Cuenta A2 actualizada');
    expect((await get(a,accounts+'/'+a2.id)).nombre).toBe(changed.nombre);
    console.log('QA_LOTE20_ACCOUNTS=PASS own=PASS tree=PASS rbac=PASS foreign=DENIED natural_unique=EMPRESA');

    const pa=await post(a,periods,period('2091-01-01','2091-01-31'),'período A');
    const pb=await post(b,periods,period('2091-02-01','2091-02-28'),'período B');
    expect((await b.get(periods+'/'+pa.id)).status()).toBe(404);
    expect((await a.get(periods+'/'+pb.id)).status()).toBe(404);
    expect((await b.post(periods+'/'+pa.id+'/cerrar')).status()).toBe(404);
    expect((await a.post(periods,{data:period('2091-01-15','2091-02-03')})).status()).toBe(409);
    const samePeriod=await post(b,periods,period('2091-01-01','2091-01-31'),'rango independiente B');
    expect(samePeriod.id).not.toBe(pa.id);
    expect((await a.get(periods+'/'+samePeriod.id)).status()).toBe(404);
    expect((await b.post(periods,{data:period('2091-01-01','2091-01-31')})).status()).toBe(409);
    const races=await Promise.all([a.post(periods,{data:period('2091-03-01','2091-03-31')}),a.post(periods,{data:period('2091-03-15','2091-04-01')})]);
    expect(races.filter(x=>x.ok())).toHaveLength(1);expect(races.find(x=>!x.ok())?.status()).toBe(409);
    const closures=await Promise.all([a.post(periods+'/'+pa.id+'/cerrar'),a.post(periods+'/'+pa.id+'/cerrar')]);
    expect(closures.filter(x=>x.ok())).toHaveLength(1);expect(closures.find(x=>!x.ok())?.status()).toBe(409);
    const paged=await data<Paged>(await a.get(periods+'?page=1&pageSize=200'),'períodos A');
    expect(paged.items.some(x=>x.id===pa.id)).toBe(true);expect(paged.items.some(x=>x.id===pb.id)).toBe(false);
    const closed=await get(a,periods+'/'+pa.id);
    expect([2,'Cerrado']).toContain(closed.estado);
    console.log('QA_LOTE20_PERIODS=PASS own=PASS overlap=PASS concurrent_close=PASS foreign=DENIED natural_unique=EMPRESA');

    const initialEntries=await data<Paged>(await a.get(entries+'?numero='+encodeURIComponent(key+'-ASI-A'),{maxRedirects:0}),'activación MVC y lectura asientos');
    expect(initialEntries.items).toEqual([]);
    expect((await denied.get(entries,{maxRedirects:0})).status()).toBe(403);
    const asiento=(number:string,ids:number[],concept='Asiento propio')=>({numero:number,concepto:concept,detalles:[{cuentaContableId:ids[0],debe:15.25,haber:0},{cuentaContableId:ids[1],debe:0,haber:15.25}]});
    const body=asiento(key+'-ASI-A',[a1.id,a2.id]);
    const pair=await Promise.all([a.post(entries,{data:body}),a.post(entries,{data:body})]);
    expect(pair.map(r=>r.status()).sort((x,y)=>x-y),'alta y reintento HTTP concurrentes').toEqual([200,201]);
    const receipts=await Promise.all(pair.map(r=>data<Receipt>(r,'replay A')));
    expect(receipts[0].id).toBe(receipts[1].id);
    for(const receipt of receipts){expect(receipt.totalDebe).toBe(15.25);expect(receipt.totalHaber).toBe(15.25);}
    const persisted=await get(a,entries+'/'+receipts[0].id);
    expect(persisted.totalDebe).toBe(15.25);expect(persisted.totalHaber).toBe(15.25);
    expect((await a.post(entries,{data:{...body,concepto:'Otra operación'}})).status()).toBe(409);
    expect((await a.post(entries,{data:{...body,detalles:[{cuentaContableId:a1.id,debe:16.25,haber:0},{cuentaContableId:a2.id,debe:0,haber:16.25}]}})).status()).toBe(409);
    expect((await b.get(entries+'/'+receipts[0].id)).status()).toBe(404);
    expect((await b.post(entries,{data:asiento(key+'-CROSS',[a1.id,b1.id])})).status()).toBe(404);
    const sameEntry=await post(b,entries,asiento(key+'-ASI-A',[b1.id,b2.id]),'número independiente B');
    expect(sameEntry.id).not.toBe(receipts[0].id);
    expect((await a.get(entries+'/'+sameEntry.id)).status()).toBe(404);
    expect((await b.post(entries,{data:asiento(key+'-ASI-A',[b1.id,b2.id],'Otra operación B')})).status()).toBe(409);
    const replayB=await data<Receipt>(await b.post(entries,{data:asiento(key+'-ASI-A',[b1.id,b2.id])}),'replay B');
    expect(replayB.id).toBe(sameEntry.id);
    const readB=await get(b,entries+'/'+sameEntry.id);
    expect(readB.totalDebe).toBe(15.25);expect(readB.totalHaber).toBe(15.25);
    expect((await a.post(entries,{data:{...asiento(key+'-SOURCE',[a1.id,a2.id]),tipoDocumentoOrigen:'Venta',documentoOrigenId:2147483647}})).status()).toBe(404);
    const ownB=await post(b,entries,asiento(key+'-ASI-B',[b1.id,b2.id]),'asiento B');
    expect((await a.get(entries+'/'+ownB.id)).status()).toBe(404);
    const list=await data<Paged>(await a.get(entries+'?numero='+encodeURIComponent(key+'-ASI-A')),'asientos A');
    expect(list.items.map(x=>x.id)).toEqual([receipts[0].id]);
    expect((await denied.get(entries)).status()).toBe(403);
    expect((await reader.post(entries,{data:asiento(key+'-DENIED',[a1.id,a2.id])})).status()).toBe(403);
    console.log('QA_LOTE20_ENTRIES=PASS concurrent_replay=PASS divergence=409 foreign=DENIED readback=PASS');

    const center=await post(a,centers,{codigo:key+'-CC',nombre:'Proyecto QA',tipo:3},'centro A');
    const other=await post(b,centers,{codigo:key+'-CCB',nombre:'Proyecto B',tipo:3},'centro B');
    expect((await b.get(centers+'/'+center.id)).status()).toBe(404);
    expect((await a.get(centers+'/'+other.id)).status()).toBe(404);
    expect((await a.patch(centers+'/'+center.id+'/desactivar')).ok()).toBe(true);
    expect((await get(a,centers+'/'+center.id)).activo).toBe(false);
    expect((await a.patch(centers+'/'+center.id+'/activar')).ok()).toBe(true);
    expect((await get(a,centers+'/'+center.id)).activo).toBe(true);
    expect((await b.delete(centers+'/'+center.id)).status()).toBe(404);
    expect((await a.delete(centers+'/'+center.id)).ok()).toBe(true);
    expect((await a.get(centers+'/'+center.id)).status()).toBe(404);
    expect((await get(b,centers+'/'+other.id)).id).toBe(other.id);
    console.log('QA_LOTE20_COST_CENTERS=PASS lifecycle=PASS foreign=DENIED');
    console.log('QA_LOTE20_V11_OPERATIONS=PASS');
  }finally{await Promise.all([a.dispose(),b.dispose(),reader.dispose(),denied.dispose()]);}
});
