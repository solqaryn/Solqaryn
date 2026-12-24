import { readFile } from 'node:fs/promises';
import { QA_CATALOG_DENIED } from './qa-closure-reader';
import { test, expect, request as apiRequest } from '@playwright/test';
import type { APIRequestContext, APIResponse, Page, Locator, Response } from '@playwright/test';
import type { RouteFixtureManifest } from './qa-route-fixtures';

// Administrative route regression against disposable QA only. All fixture writes are against the disposable
// MySQL/API runner; no synthetic auth, no writes to deployed business data.
const apiOrigin='http://127.0.0.1:5005';
const frontendOrigin='http://127.0.0.1:4200';
if(process.env.CI!=='true'||process.env.GITHUB_REPOSITORY!=='solqaryn/Solqaryn'||
   process.env.GITHUB_REF!=='refs/heads/qa'||process.env.E2E_TENANT_ID!=='1'||
   process.env.PHASE7_API_URL!==apiOrigin||process.env.PLAYWRIGHT_TEST_BASE_URL!==frontendOrigin||
   !/^Server=127\.0\.0\.1;Port=3306;Database=solqaryn_qa_route_audit;User=root;Password=[^;]+;SslMode=Required;$/.test(process.env.ConnectionStrings__DefaultConnection||'')){
  throw Error('QA residual requires the isolated runner');
}
type Row={id:number;nombre:string;activo:boolean;catalogoPadreId?:number|null};
type Envelope<T>={success:boolean;data:T};
type PageData={items:Row[];totalCount:number};
function local(u:URL){return u.protocol==='http:'&&['127.0.0.1','localhost'].includes(u.hostname)&&u.port==='5005'&&!u.username&&!u.password;}
function password(){const p=process.env.PHASE7_ADMIN_PASSWORD;if(!p)throw Error('Missing disposable password');return p;}
function label(){return 'QRES'+Date.now().toString(36)+Math.random().toString(36).slice(2,9);}
async function data<T>(r:APIResponse|Response,stage:string):Promise<T>{
  expect(r.ok(),stage+' HTTP '+r.status()).toBe(true);
  const j=await r.json() as Envelope<T>;
  expect(j.success,stage+' envelope').toBe(true);
  expect(j.data,stage+' data').not.toBeNull();
  expect(j.data).not.toBeUndefined();
  return j.data;
}
async function actors<T>(fn:(a:APIRequestContext,b:APIRequestContext)=>Promise<T>):Promise<T>{
  const login=await apiRequest.newContext({baseURL:apiOrigin});
  const contexts:APIRequestContext[]=[];
  try{
    const auth=await data<{token:string}>(await login.post('/auth/login',{data:{nombreUsuario:process.env.PHASE7_ADMIN_USERNAME,password:password()},maxRedirects:0}),'local login');
    expect(auth.token).toBeTruthy();
    for(const tenant of [1,2]){
      const ctx=await apiRequest.newContext({baseURL:apiOrigin,extraHTTPHeaders:{Authorization:'Bearer '+auth.token,'X-Empresa-Id':String(tenant)}});
      contexts.push(ctx);
      const identity=await data<{empresaId:number;esAdministrador:boolean}>(await ctx.get('/tenant-context/'+tenant,{maxRedirects:0}),'tenant');
      expect(identity.empresaId).toBe(tenant);
      expect(identity.esAdministrador).toBe(true);
    }
    return await fn(contexts[0],contexts[1]);
  }finally{
    await Promise.all(contexts.map(x=>x.dispose()));
    await login.dispose();
  }
}
async function create(ctx:APIRequestContext,path:string,body:Record<string,unknown>){
  const response=await ctx.post(path,{data:body,maxRedirects:0});
  expect(response.status(),'create '+path).toBe(201);
  const row=await data<Row>(response,path);
  expect(Number.isSafeInteger(row.id)&&row.id>0).toBe(true);
  expect(row.nombre).toBe(body.nombre);
  return row;
}
async function uiLogin(page:Page,width:number){
  await page.setViewportSize({width,height:width<768?844:900});
  await page.goto('/login');
  await page.locator('input[formcontrolname="nombreUsuario"]').fill(process.env.PHASE7_ADMIN_USERNAME!);
  await page.locator('input[formcontrolname="password"]').fill(password());
  await page.locator('button[type="submit"]').click();
  await page.waitForURL(u=>u.pathname==='/dashboard',{timeout:30000});
}
function responseFor(page:Page,path:string,params:Record<string,string|null>={}):Promise<Response>{
  return page.waitForResponse(r=>{const u=new URL(r.url());return local(u)&&u.pathname===path&&r.request().method()==='GET'&&Object.entries(params).every(([k,v])=>u.searchParams.get(k)===v);},{timeout:30000});
}
async function browserData<T>(r:Response,stage:string):Promise<T>{
  const h=await r.request().allHeaders();
  expect(h['x-empresa-id'],stage+' tenant').toBe('1');
  expect(h.authorization?.startsWith('Bearer '),stage+' actual authentication').toBe(true);
  return data<T>(r,stage);
}
async function choose(page:Page,select:Locator,name:string,absent:string[]=[]){
  await expect(select).toBeVisible();
  await expect(select).not.toHaveAttribute('aria-disabled','true');
  await select.locator('.mat-mdc-select-arrow-wrapper').click();
  for(const text of absent)await expect(page.getByRole('option',{name:text,exact:true})).toHaveCount(0);
  await page.getByRole('option',{name,exact:true}).click();
  await expect(select).toHaveAttribute('aria-expanded','false');
}
function trackWrites(page:Page,paths:string[]){
  const found:string[]=[];
  page.on('request',r=>{const u=new URL(r.url());if(local(u)&&paths.some(p=>u.pathname===p||u.pathname.startsWith(p+'/'))&&['POST','PUT','PATCH','DELETE'].includes(r.method()))found.push(r.method()+' '+u.pathname);});
  return found;
}

import { RESPONSIVE_VIEWPORTS } from '../src/app/testing/qa-responsive-catalog';
type Period={id:number;fechaInicio:string;fechaFin:string;estado:number;cerradoEnUtc:string|null};
type Audit={id:number;descripcion:string;modulo:string;accion:string;resultado:string;correlationId?:string;referenciaId?:number;error?:string};
type Paged<T>={items:T[];totalCount:number;page:number;totalPages:number};
function writeResponse(page:Page,path:string){return page.waitForResponse(r=>local(new URL(r.url()))&&new URL(r.url()).pathname===path&&r.request().method()==='POST',{timeout:30000});}
async function width(page:Page,w:number){const v=RESPONSIVE_VIEWPORTS.find(v=>v.width===w)!;await page.setViewportSize({width:v.width,height:v.height});}
async function geometry(page:Page){await expect.poll(()=>page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBe(true);}
async function denied(paths:string[]){
 const auth=await apiRequest.newContext({baseURL:apiOrigin});
 const anonymous=await apiRequest.newContext({baseURL:apiOrigin});
 try{
  const session=await data<{token:string}>(await auth.post('/auth/login',{data:{nombreUsuario:QA_CATALOG_DENIED,password:password()},maxRedirects:0}),'existing denied fixture');
  const user=await apiRequest.newContext({baseURL:apiOrigin,extraHTTPHeaders:{Authorization:'Bearer '+session.token,'X-Empresa-Id':'1'}});
  try{for(const path of paths){expect((await user.get(path,{maxRedirects:0})).status()).toBe(403);expect((await anonymous.get(path,{maxRedirects:0})).status()).toBe(401);}}finally{await user.dispose();}
 }finally{await auth.dispose();await anonymous.dispose();}
}
test('administration periodos persistencia paginacion cierre',async({page})=>{
 test.setTimeout(240000);
 await actors(async(a)=>{
  const path='/api/periodos-contables',day=(i:number)=>'2042-01-'+String(i).padStart(2,'0');
  const get=async(id:number)=>data<Period>(await a.get(path+'/'+id,{maxRedirects:0}),'periodo persisted');
  const date=(i:number)=>({fechaInicio:day(i)+'T00:00:00Z',fechaFin:day(i)+'T23:59:59.999999Z'});
  const query={fechaDesde:day(1),fechaHasta:day(21)+'T23:59:59.999999Z'};
  const pre=await data<Paged<Period>>(await a.get(path,{params:query,maxRedirects:0}),'initial range');expect(pre.totalCount).toBe(0);
  for(let i=1;i<=20;i++){
   const res=await a.post(path,{data:date(i),maxRedirects:0});expect(res.status()).toBe(201);
   const record=await data<Period>(res,'period seed');expect(record.estado).toBe(1);
  }
  await uiLogin(page,1280);
  const pending=responseFor(page,path);await page.goto('/periodos-contables');await browserData(await pending,'period list');
  const host=page.locator('app-periodos-contables'),form=host.getByRole('form',{name:'Crear período contable'}),filters=host.getByRole('form',{name:'Filtros de períodos contables'});
  await host.getByRole('button',{name:'Nuevo período',exact:true}).click();
    await page.locator('app-alert-dialog').getByRole('button',{name:'Abrir formulario',exact:true}).click();
  await form.locator('input[formcontrolname="fechaInicio"]').fill(day(21));
  await form.locator('input[formcontrolname="fechaFin"]').fill(day(20));
  const writes=trackWrites(page,[path]);
  await form.getByRole('button',{name:'Guardar',exact:true}).click();
  await expect(page.getByText('La fecha inicial no puede ser posterior a la fecha final.',{exact:true})).toBeVisible();
  expect(writes).toEqual([]);
  await form.locator('input[formcontrolname="fechaFin"]').fill(day(21));
  const match=(u:URL)=>local(u)&&u.pathname===path;
  await page.route(match,r=>r.request().method()==='POST'?r.fulfill({status:200,json:{success:false,data:null,message:'QA alta rechazada',errors:[]}}):r.continue());
  await form.getByRole('button',{name:'Guardar',exact:true}).click();
  await page.locator('app-alert-dialog').getByRole('button',{name:'Crear',exact:true}).click();
  await expect(page.getByText('QA alta rechazada',{exact:true})).toBeVisible();
  await expect(form.locator('input[formcontrolname="fechaFin"]')).toHaveValue(day(21));
  await page.unroute(match);
  const created=writeResponse(page,path);await form.getByRole('button',{name:'Guardar',exact:true}).click();
  await page.locator('app-alert-dialog').getByRole('button',{name:'Crear',exact:true}).click();
  const response=await created;
  expect(response.status()).toBe(201);
  expect(response.request().postDataJSON()).toEqual(date(21));
  const own=await browserData<Period>(response,'created period');
  expect(await get(own.id)).toMatchObject({id:own.id,estado:1,cerradoEnUtc:null});
  await expect(form).toHaveCount(0);
  await filters.locator('input[formcontrolname="fechaDesde"]').fill(day(1));
  await filters.locator('input[formcontrolname="fechaHasta"]').fill(day(21));
  await choose(page,filters.locator('mat-select'),'Abierto');
  const apply=filters.getByRole('button',{name:'Aplicar',exact:true});
  const list=async(params:Record<string,string>,action:()=>Promise<void>)=>{const wait=responseFor(page,path,params);await action();return browserData<Paged<Period>>(await wait,'period filtered');};
  const first=await list({...query,page:'1',estado:'1'},()=>apply.click());
  expect(first.totalCount).toBe(21);expect(first.items).toHaveLength(20);
  await expect(host.getByText('Página 1 de 2',{exact:true})).toBeVisible();
  const second=await list({...query,page:'2',estado:'1'},()=>host.getByRole('button',{name:'Siguiente',exact:true}).click());
  expect(second.items).toHaveLength(1);expect(second.totalCount).toBe(21);
  expect(first.items.some(x=>x.id===second.items[0].id)).toBe(false);
  await list({...query,page:'1',estado:'1'},()=>host.getByRole('button',{name:'Anterior',exact:true}).click());
  const view=host.getByRole('button',{name:'Ver período '+own.id,exact:true});
  const row=view.locator('xpath=ancestor::tr');
  await expect(row).toContainText('Abierto');
  await view.click();const detail=page.getByRole('dialog');
  await expect(detail.getByText('Período contable #'+own.id,{exact:true})).toBeVisible();
  await detail.getByRole('button',{name:'Cerrar',exact:true}).click();
  const close=row.getByRole('button',{name:'Cerrar',exact:true});
  await close.click();const dialog=page.getByRole('dialog');await expect(dialog.getByText('Cerrar período contable',{exact:true})).toBeVisible();
  await dialog.getByRole('button',{name:'Cancelar',exact:true}).click();
  expect((await get(own.id)).estado).toBe(1);
  const closing=path+'/'+own.id+'/cerrar';
  const closeMatch=(u:URL)=>local(u)&&u.pathname===closing;
  await page.route(closeMatch,r=>r.request().method()==='POST'?r.fulfill({status:200,json:{success:false,data:null,message:'QA cierre rechazado',errors:[]}}):r.continue());
  await close.click();await dialog.getByRole('button',{name:'Cerrar período',exact:true}).click();
  await expect(page.getByText('QA cierre rechazado',{exact:true})).toBeVisible();expect((await get(own.id)).estado).toBe(1);
  await page.unroute(closeMatch);
  await close.click();const closed=writeResponse(page,closing);await dialog.getByRole('button',{name:'Cerrar período',exact:true}).click();
  expect((await closed).status()).toBe(200);
  const persisted=await get(own.id);expect(persisted.estado).toBe(2);expect(persisted.cerradoEnUtc).toBeTruthy();
  await expect(view).toHaveCount(0);
  await choose(page,filters.locator('mat-select'),'Cerrado');
  const done=await list({...query,page:'1',estado:'2'},()=>apply.click());expect(done.totalCount).toBe(1);expect(done.items[0].id).toBe(own.id);
  await expect(view.locator('xpath=ancestor::tr').getByRole('button',{name:'Cerrar',exact:true})).toBeDisabled();
  for(const v of RESPONSIVE_VIEWPORTS){await width(page,v.width);await expect(view).toBeVisible();await geometry(page);}
  await denied([path,path+'/'+own.id]);
 });
});
test('administration auditoria filtros paginacion detalle responsive',async({page})=>{
 test.setTimeout(240000);
 await actors(async(a,b)=>{
  const tag=label(),path='/auditoria';
  for(let i=0;i<26;i++)await create(a,'/colores',{nombre:tag+i,codigoVisual:'#355C7D',orden:i});
  const query={texto:tag,modulo:'Colores',accion:'Crear',resultado:'Exito'};
  const expected=await data<Paged<Audit>>(await a.get(path,{params:{...query,page:1,pageSize:25},maxRedirects:0}),'audit seed');
  expect(expected.totalCount).toBeGreaterThanOrEqual(26);
  const foreign=await data<Paged<Audit>>(await b.get(path,{params:{texto:tag,page:1,pageSize:25},maxRedirects:0}),'other tenant');
  expect(foreign.totalCount).toBe(0);
  await uiLogin(page,1280);const init=responseFor(page,path);await page.goto('/auditoria');await browserData(await init,'audit initial');
  const host=page.locator('.bitacora-section'),selects=host.locator('.filters mat-select'),search=host.getByPlaceholder('Texto libre...');
  await choose(page,selects.nth(0),'Colores');await choose(page,selects.nth(1),'Crear');await choose(page,selects.nth(2),'Éxito');
  const filtered=responseFor(page,path,query);await search.fill(tag);
  const first=await browserData<Paged<Audit>>(await filtered,'audit filtered');
  expect(first.totalCount).toBe(expected.totalCount);expect(first.items).toHaveLength(25);
  const pager=host.locator('mat-paginator');
  const next=responseFor(page,path,{...query,page:'2'});await pager.getByRole('button',{name:'Página siguiente',exact:true}).click();
  const second=await browserData<Paged<Audit>>(await next,'audit second page');
  expect(second.items.length).toBeGreaterThan(0);expect(first.items.some(x=>second.items.some(y=>x.id===y.id))).toBe(false);
  const record=second.items[0];
  for(const vp of RESPONSIVE_VIEWPORTS){
   await width(page,vp.width);
   const mobile=vp.width<=900;
   const row=host.locator(mobile?'.audit-card':'.table-desktop tbody tr').filter({hasText:record.descripcion}).first();
   await expect(row).toBeVisible();
   const action=mobile?row:row.getByRole('button');
   if(mobile){await row.focus();await page.keyboard.press('Enter');}else await action.click();
   await expect(action).toHaveAttribute('aria-expanded','true');
   const detail=host.locator('.detalle-panel:visible');
   await expect(detail).toContainText('Correlación:');
   await expect(detail).toContainText(record.correlationId||'—');
   if(record.error)await expect(detail).toContainText(record.error);
   if(mobile){await expect(row).toContainText('Resultado: '+record.resultado);await page.keyboard.press('Space');}else await action.click();
   await expect(action).toHaveAttribute('aria-expanded','false');await geometry(page);
  }
  const reset=responseFor(page,path,{texto:null,modulo:null,accion:null,resultado:null,page:'1'});
  await host.getByRole('button',{name:'Limpiar filtros',exact:true}).click();
  await browserData(await reset,'audit reset');await expect(search).toHaveValue('');
  await denied([path]);
 });
});
test('administration reportes recuperacion filtros y nueve exportaciones',async({page})=>{
 test.setTimeout(240000);
 const path='/reportes-administrativos';
 await uiLogin(page,1280);
 const summary=responseFor(page,path+'/resumen');
 await page.goto('/auditoria');const initial=await browserData<{usuariosTotales:number}>(await summary,'real summary');
 expect(initial.usuariosTotales).toBeGreaterThan(0);
 const host=page.locator('app-reportes-administrativos');
 await expect(host.locator('.metrics-grid')).toBeVisible();
 const match=(u:URL)=>local(u)&&u.pathname===path+'/resumen';
 await page.route(match,r=>r.request().method()==='GET'?r.fulfill({status:200,json:{success:false,data:null,message:'QA report rejected',errors:[]}}):r.continue());
 await host.getByRole('button',{name:'Actualizar',exact:true}).click();
 await expect(host.getByRole('alert')).toContainText('No se pudo verificar');
 await expect(host.locator('.metrics-grid')).toHaveCount(0);
 await page.unroute(match);
 const restored=responseFor(page,path+'/resumen');await host.getByRole('button',{name:'Actualizar',exact:true}).click();await browserData(await restored,'report recovered');
 await expect(host.locator('.metrics-grid')).toBeVisible();
 const tabs=[['Usuarios y accesos','usuarios'],['Roles y permisos','roles'],['Actividad de auditoría','auditoria']];
 for(const [tab,kind] of tabs){
  // Each action belongs to the active tab panel, not to the outgoing visible panel.
  const selected=host.getByRole('tab',{name:tab,exact:true});
  await selected.click();
  await expect(selected).toHaveAttribute('aria-selected','true');
  const controls=await selected.getAttribute('aria-controls');
  expect(controls,'selected tab controls').toBeTruthy();
  const panel=host.locator('[id='+JSON.stringify(controls)+']');
  await expect(panel).toHaveAttribute('role','tabpanel');
  await expect(panel).toHaveClass(/mat-mdc-tab-body-active/);
  await expect(panel).toBeVisible();
  if(kind==='usuarios'||kind==='roles'){
   const roles=kind==='roles';
   const input=panel.getByRole('textbox',{name:roles?'Buscar rol, nivel o estado':'Buscar usuario, nombre, rol o estado',exact:true});
   const table=panel.getByRole('table',{name:roles?'Reporte de roles y permisos':'Reporte de usuarios y accesos',exact:true});
   const rows=table.locator('tbody tr');
   await expect(rows.first()).toBeVisible();
   const count=await rows.count();
   const absent='QA-INEXISTENTE-'+label();
   await input.fill(absent);
   await expect(input).toHaveValue(absent);
   await expect(panel.getByText(roles?'No hay roles que coincidan con el filtro.':'No hay usuarios que coincidan con el filtro.',{exact:true})).toBeVisible();
   await expect(rows).toHaveCount(0);
   await input.fill('');
   await expect(input).toHaveValue('');
   await expect(rows).toHaveCount(count);
   if(roles){
    const detail=panel.getByRole('button',{name:/Ver permisos del rol/}).first();await detail.click();await expect(detail).toHaveAttribute('aria-expanded','true');await expect(panel.locator('.permission-detail')).toBeVisible();await detail.click();await expect(detail).toHaveAttribute('aria-expanded','false');await expect(panel.locator('.permission-detail')).toHaveCount(0);
   }
  }
  for(const [format,button] of [['csv',/CSV/],['xlsx',/Excel/],['pdf',/PDF/]] as const){
   const download=page.waitForEvent('download');
   const read=responseFor(page,path+'/exportar/'+kind,{formato:format});
   await panel.getByRole('button',{name:button}).click();
   const http=await read;expect(http.status()).toBe(200);
   expect((await http.request().allHeaders())['x-empresa-id']).toBe('1');
   const file=await download;expect(file.suggestedFilename().toLowerCase().endsWith('.'+format)).toBe(true);
   const location=await file.path();expect(location).toBeTruthy();
   const bytes=await readFile(location!);expect(bytes.length).toBeGreaterThan(4);
   if(format==='pdf')expect(bytes.subarray(0,4).toString()).toBe('%PDF');
   else if(format==='xlsx')expect(bytes.subarray(0,2).toString()).toBe('PK');
   else{const text=bytes.toString('utf8');expect(text).not.toContain('PasswordHash');expect(text).not.toContain(password());}
  }
 }
 const standalone=responseFor(page,path+'/resumen');await page.goto('/centro-reportes/administrativos');await browserData(await standalone,'standalone administrative reports');await expect(host.locator('.metrics-grid')).toBeVisible();
 for(const vp of RESPONSIVE_VIEWPORTS){await width(page,vp.width);await expect(host.locator('.metrics-grid')).toBeVisible();await geometry(page);}
 await denied([path+'/resumen',path+'/usuarios-accesos',path+'/roles-permisos',path+'/auditoria-resumen',path+'/exportar/usuarios?formato=csv']);
});
