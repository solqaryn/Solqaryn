import { createHash } from 'node:crypto';
import { expect, test, request as apiRequest } from '@playwright/test';
import type { APIRequestContext, Page, Locator } from '@playwright/test';
import type { RouteFixtureManifest } from './qa-route-fixtures';

const api='http://127.0.0.1:5005',front='http://127.0.0.1:4200';
if(process.env.CI!=='true'||process.env.GITHUB_REPOSITORY!=='solqaryn/Solqaryn'||
   process.env.GITHUB_REF!=='refs/heads/qa'||process.env.GITHUB_RUN_ATTEMPT!=='1'||
   process.env.E2E_TENANT_ID!=='1'||process.env.PHASE7_API_URL!==api||process.env.PLAYWRIGHT_TEST_BASE_URL!==front||
   !/^Server=127\.0\.0\.1;Port=3306;Database=solqaryn_qa_route_audit;User=root;Password=[^;]+;SslMode=Required;$/.test(process.env.ConnectionStrings__DefaultConnection||''))throw Error('QA local only');
type Doc={id:number;estado:number|string;clienteId?:number;ventaId?:number;detalles?:{productoId:number;productoVarianteId?:number;cantidad:number;precioUnitario:number}[]};
type Listing={items:Doc[];page:number;pageSize:number;totalCount:number;totalPages:number};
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
async function actor(tenant:number,user:string){
  const login=await apiRequest.newContext({baseURL:api});
  try{
    const a=await data<{token:string}>(await login.post('/auth/login',{data:{nombreUsuario:user,password:process.env.PHASE7_ADMIN_PASSWORD},maxRedirects:0}),'login');
    const ctx=await apiRequest.newContext({baseURL:api,extraHTTPHeaders:{Authorization:'Bearer '+a.token,'X-Empresa-Id':String(tenant)}});
    try{const actual=await data<{empresaId:number;esAdministrador:boolean}>(await ctx.get('/tenant-context/'+tenant,{maxRedirects:0}),'tenant');
      expect(actual.empresaId).toBe(tenant);expect(actual.esAdministrador).toBe(user==='e2e_admin');return ctx;
    }catch(e){await ctx.dispose();throw e;}
  }finally{await login.dispose();}
}
async function post(ctx:APIRequestContext,path:string,body:Record<string,unknown>={},key?:string){
 return data<Doc>(await ctx.post(path,{data:body,headers:key?{'Idempotency-Key':key}:undefined,maxRedirects:0}),path);
}


async function start(p:Page,user='e2e_admin'){
 await p.goto('/login');await p.locator('input[formcontrolname="nombreUsuario"]').fill(user);
 await p.locator('input[formcontrolname="password"]').fill(process.env.PHASE7_ADMIN_PASSWORD!);
 await p.locator('button[type="submit"]').click();
 const selector=p.locator('app-tenant-selector');
 await Promise.race([p.waitForURL(u=>u.pathname==='/dashboard',{timeout:45000}),selector.waitFor({state:'visible',timeout:45000})]);
 if(await selector.isVisible()){
  await selector.getByLabel('ID de empresa',{exact:true}).fill('1');
  await selector.getByRole('button',{name:'Entrar a la empresa',exact:true}).click();
 }
 await p.waitForURL(u=>u.pathname==='/dashboard',{timeout:45000});
}
function response(p:Page,path:string,method:string){return p.waitForResponse(r=>match(new URL(r.url()),path)&&r.request().method()===method,{timeout:45000});}
async function ancho(p:Page,width:number){
 await p.setViewportSize({width,height:900});await expect.poll(()=>p.evaluate(()=>document.documentElement.scrollWidth-innerWidth)).toBeLessThanOrEqual(2);
}

const path='/cuentas-por-pagar';
type Account={id:number;facturaProveedorId:number;proveedorId:number;moneda:string;estado:number;condicionPago:number;saldo:number;montoOriginal:number;montoAplicado:number;aplicaciones:{id:number;idempotencyKey:string;tipo:number;monto:number;referenciaExterna:string|null;revertida:boolean}[]};
type AccountPage={items:Account[];page:number;pageSize:number;totalCount:number;totalPages:number};
async function read<T>(ctx:APIRequestContext,endpoint:string,params:Record<string,string|number>={}){
 return data<T>(await ctx.get(endpoint,{params,maxRedirects:0}),'read '+endpoint);
}
async function create<T>(ctx:APIRequestContext,endpoint:string,body:Record<string,unknown>,key?:string){
 return data<T>(await ctx.post(endpoint,{data:body,headers:key?{'Idempotency-Key':key}:undefined,maxRedirects:0}),'write '+endpoint);
}
async function createInvoice(admin:APIRequestContext){
 const source=await read<{proveedorId:number;detalles:{productoId:number;productoVarianteId:number|null}[]}>(admin,'/ordenes-compra/'+fixture('/ordenes-compra/1/editar'));
 expect(source.detalles).not.toHaveLength(0);
 const almacenId=fixture('/almacenes/1/editar');
 const line=source.detalles[0],proveedorId=source.proveedorId;
 expect(proveedorId).toBeGreaterThan(0);expect(line.productoId).toBeGreaterThan(0);
 const tag='QA-CXP-'+Date.now().toString(36);
 const label=tag+'-UX04D';
  const order=await create<{id:number}>(admin,'/ordenes-compra',{proveedorId,moneda:'HNL',observaciones:label,
   fechaEsperadaUtc:new Date(Date.now()+7*86400000).toISOString(),detalles:[{productoId:line.productoId,productoVarianteId:line.productoVarianteId,cantidadOrdenada:2,precioUnitario:100,descuento:0,impuesto:0}]},label+'-OC');
  await create(admin,'/ordenes-compra/'+order.id+'/enviar-aprobacion',{});
  await create(admin,'/ordenes-compra/'+order.id+'/aprobar',{});
  const approved=await read<{estado:number|string;detalles:{id:number}[]}>(admin,'/ordenes-compra/'+order.id);
  expect([3,'Aprobada']).toContain(approved.estado);expect(approved.detalles).toHaveLength(1);
  const ordenCompraDetalleId=approved.detalles[0].id;
  const receipt=await create<{id:number}>(admin,'/recepciones-compra',{ordenCompraId:order.id,observaciones:label,
   detalles:[{ordenCompraDetalleId,almacenId,cantidadRecibida:2,cantidadDanada:0,cantidadFaltante:0,cantidadSobrante:0}]},label+'-RC');
  await create(admin,'/recepciones-compra/'+receipt.id+'/confirmar',{});
  const received=await read<{estado:number|string}>(admin,'/recepciones-compra/'+receipt.id);
  expect([2,'Recibida']).toContain(received.estado);
  const invoice=await create<{id:number}>(admin,'/facturas-proveedor',{proveedorId,ordenCompraId:order.id,numeroFactura:label,
   fechaEmisionUtc:new Date().toISOString(),moneda:'HNL',observaciones:label,detalles:[{ordenCompraDetalleId,cantidadFacturada:2,precioUnitario:100,descuento:0,impuesto:0}]});
  await create(admin,'/facturas-proveedor/'+invoice.id+'/registrar',{});
  const registered=await read<{estado:number|string;total:number}>(admin,'/facturas-proveedor/'+invoice.id);
  expect([2,'Registrada']).toContain(registered.estado);
 return {invoice:invoice.id,total:registered.total};
}

async function decision(page:Page,button:Locator,title:string,yes:string,no:string,accept:boolean,writes:string[]){
 const n=writes.length;await expect(button).toBeEnabled();await button.click();
 const dialog=page.locator('app-alert-dialog');await expect(dialog.getByRole('heading',{name:title,exact:true})).toBeVisible();
 expect(writes).toHaveLength(n);await dialog.getByRole('button',{name:accept?yes:no,exact:true}).click();await expect(dialog).toHaveCount(0);
 if(!accept)expect(writes).toHaveLength(n);
}
test('UX04D finanzas y CxP: confirmación antes de efectos reales',async({page})=>{
 test.setTimeout(240000);
 const a=await actor(1,'e2e_admin'),b=await actor(2,'e2e_admin');
 const label='UX04D-'+process.env.GITHUB_RUN_ID;
 const writes:string[]=[];page.on('request',r=>{const u=new URL(r.url());if(r.method()==='POST'&&u.port==='5005'&&(u.pathname.startsWith('/finanzas/')||u.pathname.startsWith(path)))writes.push(u.pathname);});
 try {
  await start(page);await page.goto('/finanzas');const host=page.locator('app-finanzas');
  await expect(host.locator('.stats-grid')).toBeVisible();await ancho(page,320);
  const newMovement=host.getByRole('button',{name:'Nuevo movimiento manual',exact:true});
  await decision(page,newMovement,'Abrir movimiento manual','Abrir formulario','Volver',false,writes);
  await decision(page,newMovement,'Abrir movimiento manual','Abrir formulario','Volver',true,writes);
  const mf=host.locator('.movimiento-form');
  await mf.locator('input[formcontrolname="concepto"]').fill(label);
  await mf.locator('input[formcontrolname="monto"]').fill('31.25');
  const close=host.getByRole('button',{name:'Cancelar',exact:true});
  await decision(page,close,'Descartar cambios','Descartar cambios','Continuar editando',false,writes);
  await expect(mf.locator('input[formcontrolname="concepto"]')).toHaveValue(label);
  const reg=mf.getByRole('button',{name:'Registrar',exact:true});
  const slots=()=>page.evaluate(()=>Object.keys(sessionStorage).filter(k=>k.startsWith('solqaryn_finanzas_solicitud:')).length);
  const initial=await slots();
  await decision(page,reg,'Confirmar movimiento financiero','Registrar','Volver',false,writes);expect(await slots()).toBe(initial);
  const m=response(page,'/finanzas/movimientos/manual','POST');await decision(page,reg,'Confirmar movimiento financiero','Registrar','Volver',true,writes);
  const movement=await data<{id:number;concepto:string;monto:number}>(await m,'movimiento');expect(movement.concepto).toBe(label);expect(movement.monto).toBe(31.25);await expect(mf).toHaveCount(0);await expect.poll(slots).toBe(initial);
  const otherMov=await data<{id:number;concepto:string}[]>(await b.get('/finanzas/movimientos'),'aislamiento de movimiento');expect(otherMov.some(x=>x.concepto===label)).toBe(false);
  await ancho(page,390);
  const reviewOpen=host.getByRole('button',{name:'Marcar período como revisado',exact:true});
  await decision(page,reviewOpen,'Abrir revisión financiera','Abrir formulario','Volver',true,writes);
  const rf=host.locator('.revision-form');await rf.locator('input[formcontrolname="fechaDesde"]').fill('2026-12-01');
  await rf.locator('input[formcontrolname="fechaHasta"]').fill('2026-12-10');await rf.locator('textarea[formcontrolname="observaciones"]').fill(label);
  const review=rf.getByRole('button',{name:'Guardar revisión',exact:true});
  await decision(page,review,'Confirmar revisión financiera','Registrar','Volver',false,writes);expect(await slots()).toBe(initial);
  const rp=response(page,'/finanzas/revisiones','POST');await decision(page,review,'Confirmar revisión financiera','Registrar','Volver',true,writes);
  const rev=await data<{id:number;observaciones:string}>(await rp,'revisión');expect(rev.observaciones).toBe(label);await expect(rf).toHaveCount(0);await expect.poll(slots).toBe(initial);
  const invoice=await createInvoice(a);await page.goto(path);await ancho(page,1280);
  const cxp=page.locator('app-cuentas-por-pagar');await cxp.getByLabel('Factura proveedor ID').fill(String(invoice.invoice));
  await cxp.getByLabel('Vencimiento',{exact:true}).fill('2027-01-25');
  const generate=cxp.getByRole('button',{name:'Generar',exact:true});
  await decision(page,generate,'Confirmar cuenta por pagar','Generar','Volver',false,writes);
  const g=response(page,path+'/generar','POST');await decision(page,generate,'Confirmar cuenta por pagar','Generar','Volver',true,writes);
  const account=await data<Account>(await g,'generación real');expect(account.facturaProveedorId).toBe(invoice.invoice);expect(account.saldo).toBe(invoice.total);expect(account.aplicaciones).toEqual([]);
  const detail=cxp.locator('mat-card.detail');await expect(detail.locator('mat-card-title')).toContainText('Cuenta #'+account.id+' ·');
  expect([403,404]).toContain((await b.get(path+'/'+account.id)).status());
  const form=detail.locator('.apply-form');await form.getByRole('spinbutton',{name:'Monto'}).fill('10');await form.getByRole('textbox',{name:'Referencia'}).fill(label);
  const apply=form.getByRole('button',{name:'Aplicar',exact:true});
  await decision(page,apply,'Confirmar aplicación','Aplicar','Volver',false,writes);
  expect((await read<Account>(a,path+'/'+account.id)).aplicaciones).toEqual([]);
  const apPath=path+'/'+account.id+'/aplicaciones',apMatch=(u:URL)=>match(u,apPath);
  let payload:Record<string,unknown>|undefined,applied:Account|undefined;
  await page.route(apMatch,async route=>{
    payload=route.request().postDataJSON() as Record<string,unknown>;
    applied=await data<Account>(await route.fetch({maxRedirects:0}),'aplicación real');
    await route.abort('failed');
  });
  await decision(page,apply,'Confirmar aplicación','Aplicar','Volver',true,writes);
  await expect.poll(()=>applied?.saldo).toBe(invoice.total-10);
  await expect(cxp.getByRole('button',{name:'Reintentar detalle',exact:true})).toBeVisible();
  expect(applied!.aplicaciones).toHaveLength(1);
  const marker=()=>page.evaluate(()=>Object.entries(sessionStorage).filter(([k])=>k.startsWith('solqaryn.cxp.v1:')));
  const slotsAntes=await marker();expect(slotsAntes).toHaveLength(1);expect(slotsAntes[0][1]).not.toContain(label);expect(JSON.parse(slotsAntes[0][1]).huella).toBe(createHash('sha256').update(JSON.stringify([payload!.tipo,payload!.monto,payload!.referenciaExterna??null,payload!.cuentaBancariaOrigenId??null,payload!.cajaSesionOrigenId??null])).digest('hex'));
  await page.unroute(apMatch);
  await page.reload();
  const row=cxp.getByRole('row').filter({has:page.getByRole('cell',{name:String(account.id),exact:true})});
  await row.getByRole('button',{name:'Ver detalle de cuenta por pagar'}).click();
  await expect(detail.locator('.application')).toHaveCount(1);await expect.poll(marker).toHaveLength(0);
  expect((await read<Account>(a,path+'/'+account.id)).saldo).toBe(invoice.total-10);
  const replay=await create<Account>(a,apPath,payload!);expect(replay.aplicaciones).toHaveLength(1);expect(replay.saldo).toBe(applied!.saldo);
 }finally{await Promise.all([a.dispose(),b.dispose()]);}
});
