import { test as base, expect, request } from '@playwright/test';
import type { APIRequestContext, Browser, BrowserContext, Page, Response, Locator } from '@playwright/test';
import { casos, exigirQA, localApi, lector, editor, permisosLectura, permisosEdicion } from './qa-priority54-contract';
import type { Caso } from './qa-priority54-contract';
import { QA_CATALOG_DENIED } from './qa-closure-reader';
import type { RouteFixtureManifest } from './qa-route-fixtures';

exigirQA();
const apiOrigin='http://127.0.0.1:5005', frontendOrigin='http://127.0.0.1:4200';
type Row=Record<string,unknown> & {id:number;nombre?:string};
type Envelope<T>={success:boolean;data:T};
type ApiReply={ok():boolean;status():number;json():Promise<unknown>};
async function datos<T>(response:ApiReply, label:string):Promise<T>{
  expect(response.ok(),label+' HTTP '+response.status()).toBe(true);
  const body=await response.json() as Envelope<T>;
  expect(body.success,label+' contrato exitoso').toBe(true);
  expect(body.data,label+' datos ausentes').not.toBeNull();
  expect(body.data).not.toBeUndefined();
  return body.data;
}
function password():string{
  const p=process.env.PHASE7_ADMIN_PASSWORD;
  if(!p)throw Error('Credencial descartable ausente');
  return p;
}
async function autenticada(user:string,empresa:number,expected?:string[]):Promise<APIRequestContext>{
  const initial=await request.newContext({baseURL:apiOrigin});
  try{
    const a=await datos<{token:string}>(await initial.post('/auth/login',{data:{nombreUsuario:user,password:password()}}),'login QA');
    if(!a.token)throw Error('Token no acreditado');
    const ctx=await request.newContext({baseURL:apiOrigin,extraHTTPHeaders:{Authorization:'Bearer '+a.token,'X-Empresa-Id':String(empresa)}});
    try{
      const tenant=await datos<{empresaId:number;esAdministrador:boolean}>(await ctx.get('/tenant-context/'+empresa),'contexto real');
      expect(tenant.empresaId).toBe(empresa);
      expect(tenant.esAdministrador).toBe(expected===undefined);
      if(expected){
        const p=await datos<{permisos:string[];esAdministrador:boolean}>(await ctx.get('/permisos/mis-permisos/empresa/'+empresa),'permisos efectivos');
        expect(p.esAdministrador).toBe(false);
        expect([...new Set(p.permisos)].sort()).toEqual([...new Set(expected)].sort());
      }
      return ctx;
    }catch(error){await ctx.dispose();throw error;}
  }finally{await initial.dispose();}
}
async function browserActor(browser:Browser,user:string):Promise<BrowserContext>{
  const width=Number(process.env.QA_RESPONSIVE_WIDTHS?.split(',')[0]);
  if(![320,412,768,1920].includes(width))throw Error('Grupo de resoluciones QA inválido');
  const ctx=await browser.newContext({baseURL:frontendOrigin,viewport:{width,height:width<768?844:900},storageState:{cookies:[],origins:[{origin:frontendOrigin,localStorage:[{name:'solqaryn_empresa_solicitada_id',value:'1'}]}]}});
  try{
    const page=await ctx.newPage();
    try{
      await page.goto('/login');
      await page.locator('input[formcontrolname="nombreUsuario"]').fill(user);
      await page.locator('input[formcontrolname="password"]').fill(password());
      await page.locator('button[type="submit"]').click();
      await page.waitForURL(u=>u.pathname==='/dashboard',{timeout:30000});
    }finally{await page.close();}
    return ctx;
  }catch(error){await ctx.close();throw error;}
}
type Actores={a:APIRequestContext;b:APIRequestContext;read:APIRequestContext;edit:APIRequestContext;denied:APIRequestContext;anon:APIRequestContext;readBrowser:BrowserContext;editBrowser:BrowserContext;deniedBrowser:BrowserContext;adminBrowser:BrowserContext};
const test=base.extend<{}, {actores:Actores}>({
  actores:[async({browser},use)=>{
    const contexts:APIRequestContext[]=[], browsers:BrowserContext[]=[];
    async function a(user:string,empresa:number,permisos?:string[]){const x=await autenticada(user,empresa,permisos);contexts.push(x);return x;}
    async function b(user:string){const x=await browserActor(browser,user);browsers.push(x);return x;}
    try{
      const admin=process.env.PHASE7_ADMIN_USERNAME!;
      const a1=await a(admin,1),a2=await a(admin,2);
      const read=await a(lector,1,permisosLectura),edit=await a(editor,1,permisosEdicion),denied=await a(QA_CATALOG_DENIED,1,['Dashboard:Ver']);
      const anon=await request.newContext({baseURL:apiOrigin});contexts.push(anon);
      const readBrowser=await b(lector),editBrowser=await b(editor),deniedBrowser=await b(QA_CATALOG_DENIED),adminBrowser=await b(admin);
      await use({a:a1,b:a2,read,edit,denied,anon,readBrowser,editBrowser,deniedBrowser,adminBrowser});
    }finally{for(const ctx of browsers)await ctx.close();for(const ctx of contexts)await ctx.dispose();}
  },{scope:'worker',timeout:180000}]
});
function manifest(){return JSON.parse(process.env.QA_ROUTE_FIXTURE_MANIFEST||'{}') as RouteFixtureManifest;}
function fixtureId(route:string,payment=false):number{
  const item=manifest()[route];
  if(!item||!('url' in item))throw Error('Fixture no acreditado: '+route);
  const id=payment?item.paymentMethod?.id:Number(/\/(\d+)(?:\/[^/]+)?$/.exec(item.url)?.[1]);
  if(!Number.isSafeInteger(id)||!id||id<=0)throw Error('Identidad persistida inválida: '+route);
  return id;
}
function tag(){return 'Q54'+Date.now().toString(36).slice(-6)+Math.random().toString(36).slice(2,7);}
async function responseFor(page:Page,path:string,method='GET'):Promise<Response>{
  const seen:string[]=[];
  const observe=(r:Response)=>{
    const u=new URL(r.url());
    if(localApi(u)&&seen.length<25)seen.push(r.request().method()+' '+u.pathname+' '+r.status());
  };
  page.on('response',observe);
  try{
    return await page.waitForResponse(r=>{const u=new URL(r.url());return localApi(u)&&u.pathname===path&&r.request().method()===method;},{timeout:25000});
  }catch(error){
    const location=page.url().startsWith(frontendOrigin)?new URL(page.url()).pathname:'fuera de frontend QA';
    throw Error('Respuesta QA no observada: '+method+' '+path+'; navegación='+location+'; respuestas locales='+seen.join(', '),{cause:error});
  }finally{page.off('response',observe);}
}
async function checkTenant(response:Response){
  const headers=await response.request().allHeaders();
  expect(headers['x-empresa-id']).toBe('1');
  expect(headers.authorization?.startsWith('Bearer '),'La respuesta corresponde a sesión real').toBe(true);
}
async function visibleAny(locators:Locator[]){
  await expect.poll(async()=>{for(const loc of locators)for(const candidate of await loc.all())if(await candidate.isVisible())return true;return false;},{timeout:15000}).toBe(true);
}
async function deniedRoute(context:BrowserContext,route:string,api:string){
  const p=await context.newPage();
  const accesses:string[]=[];
  const capture=(req:import('@playwright/test').Request)=>{const u=new URL(req.url());if(localApi(u)&&(u.pathname===api||u.pathname.startsWith(api+'/')))accesses.push(req.method());};
  p.on('request',capture);
  try{
    await p.goto(route);
    await expect(p).toHaveURL(u=>u.pathname==='/dashboard');
    expect(accesses,'Lectura o mutación de superficie denegada '+route).toEqual([]);
  }finally{p.off('request',capture);await p.close();}
}
async function noEnabled(loc:Locator){for(const button of await loc.all())if(await button.isVisible())await expect(button).toBeDisabled();}
async function create(ctx:APIRequestContext,path:string,body?:Record<string,unknown>){
  const row=await datos<Row>(await ctx.post(path,{data:body,maxRedirects:0}),'preparación '+path);
  expect(Number.isSafeInteger(row.id)&&row.id>0).toBe(true);return row;
}
async function seed(c:Caso,actors:Actores):Promise<{id:number;parent?:number}>{
  const name=tag();
  if(c.fixture)return {id:fixtureId(c.fixture,c.payment)};
  switch(c.seed){
    case 'Color':return {id:(await create(actors.a,c.api,{nombre:name,codigoVisual:'#355C7D',orden:1})).id};
    case 'Talla':case 'Marca':return {id:(await create(actors.a,c.api,{nombre:name,orden:1})).id};
    case 'Modelo':{
      const parent=(await create(actors.a,'/marcas',{nombre:name+'-MARCA',orden:1})).id;
      return {id:(await create(actors.a,c.api,{nombre:name,catalogoPadreId:parent,orden:1})).id,parent};
    }
    case 'Solicitud':return {id:(await create(actors.a,c.api,{notas:name,detalles:[{productoId:fixtureId('/productos/1'),cantidadSolicitada:1}]})).id};
    case 'Centro':return {id:(await create(actors.a,c.api,{codigo:name,nombre:name,tipo:1,sucursalId:fixtureId('/sucursales/1/editar')})).id};
    case 'Evaluacion':return {id:(await create(actors.a,c.api+'/recepciones/'+fixtureId('/recepciones-compra/1')+'/generar')).id};
    case 'CxP':return {id:(await create(actors.a,c.api+'/generar',{facturaProveedorId:fixtureId('/facturas-proveedor/1'),condicionPago:2,fechaVencimientoUtc:new Date(Date.now()+30*86400000).toISOString()})).id};
    default:throw Error('Semilla no inventariada '+c.r);
  }
}
async function checkRead(c:Caso,actors:Actores,route:string,id?:number,parent?:number){
  const ctx=c.adminOnly?actors.adminBrowser:actors.readBrowser;
  const page=await ctx.newPage();
  const writes:string[]=[];
  const capture=(req:import('@playwright/test').Request)=>{const u=new URL(req.url());if(localApi(u)&&(u.pathname===c.api||u.pathname.startsWith(c.api+'/'))&&['POST','PUT','PATCH','DELETE'].includes(req.method()))writes.push(req.method());};
  page.on('request',capture);
  const endpoint=c.mode==='Detalle'?c.api+'/'+id:c.api;
  try{
    const [res]=await Promise.all([responseFor(page,endpoint),page.goto(route)]);
    await checkTenant(res);
    const value=await datos<Row|Row[]|{items:Row[]}>(res,'UI '+c.r);
    await expect(page).toHaveURL(u=>u.pathname===route);
    // El shell conserva el único landmark main. El plan es una región nombrada.
    const main=c.r==='/plan-cuentas'
      ? page.locator('#main-content').getByRole('region',{name:'Plan de cuentas',exact:true})
      : page.locator('main');
    if(c.r==='/plan-cuentas'){
      await expect(page.getByRole('main')).toHaveCount(1);
      await expect(main).toHaveCount(1);
      await expect(main.getByRole('button',{name:/Nueva cuenta/})).toHaveCount(0);
      await expect(main.getByRole('button',{name:/^Editar /})).toHaveCount(0);
    }
    await expect(main).toBeVisible();
    if(c.mode==='Detalle'){
      const row=value as Row;
      expect(row.id).toBe(id);
      expect(row[c.field!]).toBeDefined();
      await expect(main.getByRole('heading',{name:(c.heading??'')+String(row[c.field!]),exact:true})).toBeVisible();
      await noEnabled(main.getByRole('button',{name:/^(Registrar|Confirmar|Anular)$/i}));
      await noEnabled(main.getByRole('link',{name:/^Editar$/i}));
    }else{
      const rows=Array.isArray(value)?value:(value as {items:Row[]}).items;
      expect(Array.isArray(rows),'Colección real '+c.r).toBe(true);
      if(rows.length){
        const values=rows.slice(0,10).map(r=>r[c.field!]).filter(v=>v!==undefined&&v!==null&&String(v).trim());
        expect(values.length,'Identidad visible '+c.r).toBeGreaterThan(0);
        const locators=values.map(v=>c.button?main.getByRole('button',{name:c.button+String(v),exact:true}):main.getByText((c.prefix??'')+String(v),{exact:true}));
        await visibleAny(locators);
      }else{
        expect(!!c.empty,'Vacío real sin contrato visible: '+c.r).toBe(true);
        await expect(main.getByText(c.empty!,{exact:true}).first()).toBeVisible();
        expect(!c.fixture&&!c.seed,'Fixture poblado no representado: '+c.r).toBe(true);
      }
      if(!c.adminOnly){
        // El enlace de alta/edición no debe quedar habilitado para un lector.
        const links=main.locator('a[href]');
        for(const link of await links.all()){
          const href=await link.getAttribute('href');
          if(href&&(href===c.r+'/nuevo'||href===c.r+'/nueva'||(href.startsWith(c.r+'/')&&href.endsWith('/editar')))&&await link.isVisible()){
            await expect(link).toHaveAttribute('aria-disabled','true');
          }
        }
        if(['Colores','Tallas','Marcas','Modelos'].includes(c.mod)){
          const singular={Colores:'color',Tallas:'talla',Marcas:'marca',Modelos:'modelo'}[c.mod]!;
          await noEnabled(main.getByRole('button',{name:'Nuevo '+singular,exact:true}));
          const activePath=c.mod==='Marcas'?c.api+'/activas':c.mod==='Modelos'?c.api+'/activos?marcaId='+parent:c.api+'/activos';
          const available=await datos<Row[]>(await actors.read.get(activePath),'Dependencia activa '+c.r);
          expect(available.some(x=>x.id===id)).toBe(true);
          if(id)expect((await datos<Row>(await actors.read.get(c.api+'/'+id),'Maestro propio')).id).toBe(id);
          const foreignResponse=await actors.b.get(activePath,{maxRedirects:0});
          if(c.mod==='Modelos'&&[403,404].includes(foreignResponse.status())){
            // La marca de A no pertenece a B; se admite denegación explícita.
            expect(foreignResponse.ok()).toBe(false);
          }else{
            const foreign=await datos<Row[]>(foreignResponse,'Catálogo de la otra empresa');
            expect(foreign.some(x=>x.id===id)).toBe(false);
          }
        }
      }
    }
    expect(writes,'La consulta no debe escribir '+c.r).toEqual([]);
  }finally{page.off('request',capture);await page.close();}
}
async function formFixture(c:Caso,ctx:APIRequestContext,name:string):Promise<Row>{
  if(c.mod==='Sucursales')return create(ctx,c.api,{codigo:name,nombre:name,direccion:'QA descartable',zonaHoraria:'America/Tegucigalpa'});
  if(c.mod==='TiposClientes')return create(ctx,c.api,{nombre:name,descripcion:'QA descartable',colorHex:'#355C7D',activo:true,orden:92,esPredeterminado:false});
  return create(ctx,c.api,{nombre:name,...(['Clientes','Proveedores'].includes(c.mod)?{correo:'qa@example.invalid'}:{descripcion:'QA descartable'})});
}
async function saveForm(c:Caso,actors:Actores){
  const name=tag();
  const existing=c.mode==='Editar'?await formFixture(c,actors.a,name+'-base'):undefined;
  const route=existing?c.api+'/'+existing.id+'/editar':c.r;
  const endpoint=existing?c.api+'/'+existing.id:c.api;
  await deniedRoute(actors.readBrowser,route,c.api);
  const page=await actors.editBrowser.newPage();
  try{
    await page.goto(route);
    await expect(page).toHaveURL(u=>u.pathname===route);
    const form=page.locator(c.host!).locator('form#'+c.form);
    const input=form.locator('input[formControlName="nombre"]');
    const save=form.locator('button[type="submit"]');
    await expect(input).toBeEnabled();
    if(existing)await expect(input).toHaveValue(existing.nombre!);
    else await expect(input).toHaveValue('');
    await input.fill(name);
    if(!existing&&c.mod==='Sucursales'){
      const companies=await datos<{id:number;nombre:string;activa:boolean}[]>(await actors.edit.get('/empresas'),'Empresas del editor');
      const own=companies.find(x=>x.id===1&&x.activa);
      expect(own).toBeDefined();
      await form.locator('input[formControlName="codigo"]').fill(name);
      const select=form.locator('mat-select[formControlName="empresaId"]');
      await expect(select).toBeVisible();
      await select.locator('.mat-mdc-select-arrow-wrapper').click();
      await page.getByRole('option',{name:own!.nombre,exact:true}).click();
    }
    await expect(save).toBeEnabled();
    const modal=page.locator('.solqaryn-modal--s');
    const method=existing?'PUT':'POST';
    const matches=(url:URL)=>localApi(url)&&url.pathname===endpoint;
    // El contrato de escritura no puede interpretar HTTP 200 como éxito
    // si el envelope rechaza la operación o identifica otro registro.
    for(const envelope of [
      {success:false,data:{id:existing?.id??1}},
      {success:true,data:{id:existing?existing.id+1000000:0}}
    ]){
      await page.route(matches,async intercepted=>{
        if(intercepted.request().method()!==method){await intercepted.continue();return;}
        await intercepted.fulfill({status:200,contentType:'application/json',
          headers:{'access-control-allow-origin':frontendOrigin,'access-control-allow-credentials':'true'},
          body:JSON.stringify({...envelope,message:'QA rechazo controlado',errors:[]})});
      });
      try{
        await save.click();
        await expect(modal.getByRole('heading',{name:existing?'Confirmar actualización':'Confirmar creación',exact:true})).toBeVisible();
        const [rejected]=await Promise.all([responseFor(page,endpoint,method),modal.getByRole('button',{name:'Guardar',exact:true}).click()]);
        expect(rejected.status()).toBe(200);
        await expect(page.locator(c.host!).getByRole('alert').filter({hasText:'No se confirmó el guardado del registro.'})).toBeVisible();
        await expect(page).toHaveURL(u=>u.pathname===route);
        await expect(input).toHaveValue(name);
        await expect(save).toBeEnabled();
        if(existing)expect(await datos<Row>(await actors.a.get(endpoint),'Registro previo intacto')).toMatchObject({id:existing.id,nombre:existing.nombre});
      }finally{await page.unroute(matches);}
    }
    await save.click();
    await expect(modal.getByRole('heading',{name:existing?'Confirmar actualización':'Confirmar creación',exact:true})).toBeVisible();
    const [res]=await Promise.all([responseFor(page,endpoint,method),modal.getByRole('button',{name:'Guardar',exact:true}).click()]);
    await checkTenant(res);
    const saved=await datos<Row>(res,'Guardado por editor no administrador '+c.r);
    expect(Number.isSafeInteger(saved.id)&&saved.id>0).toBe(true);
    if(existing)expect(saved.id).toBe(existing.id);
    const detail=c.api+'/'+saved.id;
    const original=await datos<Row>(await actors.a.get(detail),'Readback persistido');
    expect(original).toMatchObject({id:saved.id,nombre:name});
    const payload=res.request().postDataJSON() as Record<string,unknown>;
    const denied=await actors.read.fetch(endpoint,{method:existing?'PUT':'POST',data:{...payload,nombre:name+'-no'},maxRedirects:0});
    expect(denied.status()).toBe(403);
    expect([403,404]).toContain((await actors.b.get(detail,{maxRedirects:0})).status());
    expect(await datos<Row>(await actors.a.get(detail),'Registro preservado')).toMatchObject({id:saved.id,nombre:name});
    await expect(page).toHaveURL(u=>u.pathname===c.api);
  }finally{await page.close();}
}

/** La UI real debe distinguir un rechazo de guardado de un éxito, conservar
 * la edición y bloquear cambios mientras hay una operación en vuelo. */
async function checkPlanWrites(actors:Actores){
  const path='/cuentas-contables';
  const page=await actors.adminBrowser.newPage();
  type Cuenta=Row & {codigo:string;subcuentas:Cuenta[]};
  const flatten=(nodes:Cuenta[]):Cuenta[]=>nodes.flatMap(n=>[n,...flatten(n.subcuentas)]);
  const code=tag(),name=code+' cuenta',updated=name+' editada';
  const matches=(u:URL)=>localApi(u)&&u.pathname===path;
  try{
    const [initial]=await Promise.all([responseFor(page,path),page.goto('/plan-cuentas')]);
    await checkTenant(initial);await datos<Cuenta[]>(initial,'Plan inicial');
    const region=page.locator('#main-content').getByRole('region',{name:'Plan de cuentas',exact:true});
    await expect(page.getByRole('main')).toHaveCount(1);
    const add=region.getByRole('button',{name:/Nueva cuenta/});
    await add.click();
    await page.locator('app-alert-dialog').getByRole('button',{name:'Abrir formulario',exact:true}).click();
    const form=region.locator('form');
    const codigo=form.locator('input[formcontrolname="codigo"]');
    const nombre=form.locator('input[formcontrolname="nombre"]');
    const save=form.locator('button[type="submit"]');
    const cancel=region.getByRole('button',{name:'Cancelar',exact:true});
    await expect(save).toBeDisabled();
    await codigo.fill(code);await nombre.fill(name);
    await expect(save).toBeEnabled();
    let release!:()=>void;
    const held=new Promise<void>(resolve=>{release=resolve;});
    let intercepted=0;
    await page.route(matches,async route=>{
      if(route.request().method()!=='POST'){await route.continue();return;}
      intercepted++;
      await held;
      await route.fulfill({status:200,contentType:'application/json',body:JSON.stringify({success:false,data:null,message:'Guardado no confirmado',errors:[]})});
    });
    try{
      const rejected=responseFor(page,path,'POST');
      await save.click();
      await page.locator('app-alert-dialog').getByRole('button',{name:'Crear',exact:true}).click();
      try{
        await expect(save).toBeDisabled();
        await expect(save).toHaveAttribute('aria-busy','true');
        await expect(add).toBeDisabled();
        await expect(cancel).toBeDisabled();
        await expect(codigo).toBeDisabled();
        await expect(nombre).toBeDisabled();
      }finally{release();}
      expect((await rejected).status()).toBe(200);
      expect(intercepted).toBe(1);
      await expect(region.getByRole('alert').filter({hasText:'No se confirmó el guardado de la cuenta.'})).toBeVisible();
      await expect(region.getByText('Cuenta creada correctamente.',{exact:true})).toHaveCount(0);
      await expect(nombre).toHaveValue(name);
      await expect(save).toBeEnabled();
      expect(flatten(await datos<Cuenta[]>(await actors.a.get(path),'Rechazo sin persistencia')).some(x=>x.codigo===code)).toBe(false);
    }finally{release();await page.unroute(matches);}
    const pendingCreated=responseFor(page,path,'POST');await save.click();await page.locator('app-alert-dialog').getByRole('button',{name:'Crear',exact:true}).click();const created=await pendingCreated;
    await checkTenant(created);
    const saved=await datos<Cuenta>(created,'Alta real de cuenta');
    expect(saved).toMatchObject({codigo:code,nombre:name});
    await expect(region.getByText('Cuenta creada correctamente.',{exact:true})).toBeVisible();
    await expect(form).toHaveCount(0);
    const detail=path+'/'+saved.id;
    const edit=region.getByRole('button',{name:'Editar '+name,exact:true});
    await edit.click();
    await page.locator('app-alert-dialog').getByRole('button',{name:'Editar',exact:true}).click();
    await expect(nombre).toHaveValue(name);
    await nombre.fill(updated);
    const pendingEdited=responseFor(page,detail,'PUT');await save.click();await page.locator('app-alert-dialog').getByRole('button',{name:'Guardar cambios',exact:true}).click();const edited=await pendingEdited;
    await checkTenant(edited);
    expect(await datos<Cuenta>(edited,'Edición real')).toMatchObject({id:saved.id,codigo:code,nombre:updated});
    await expect(region.getByText('Cuenta actualizada correctamente.',{exact:true})).toBeVisible();
    await expect(form).toHaveCount(0);
    await expect(region.getByRole('row').filter({has:page.getByText(updated,{exact:true})})).toBeVisible();
    const body=edited.request().postDataJSON() as Record<string,unknown>;
    expect((await actors.read.post(path,{data:{...body,codigo:code+'-NO'},maxRedirects:0})).status()).toBe(403);
    expect((await actors.read.put(detail,{data:{...body,nombre:'No autorizado'},maxRedirects:0})).status()).toBe(403);
    expect(await datos<Cuenta>(await actors.a.get(detail),'Lectura persistida tras rechazo')).toMatchObject({id:saved.id,codigo:code,nombre:updated});
    // Cancelar una edición sin petición ni modificación persistida.
    await region.getByRole('button',{name:'Editar '+updated,exact:true}).click();
    await page.locator('app-alert-dialog').getByRole('button',{name:'Editar',exact:true}).click();
    await nombre.fill('Cancelado');
    await cancel.click();
    await page.locator('app-alert-dialog').getByRole('button',{name:'Descartar cambios',exact:true}).click();
    await expect(form).toHaveCount(0);
    expect(await datos<Cuenta>(await actors.a.get(detail),'Cancelación preservada')).toMatchObject({id:saved.id,nombre:updated});
  }finally{await page.close();}
}

for(const c of casos){
  test('QA-UI-01 prioridad 54 '+c.r,async({actores})=>{
    test.setTimeout(120000);
    if(c.mode==='Crear'||c.mode==='Editar'){await saveForm(c,actores);return;}
    const seeded=c.fixture||c.seed?await seed(c,actores):undefined;
    const id=seeded?.id;
    const route=c.mode==='Detalle'?c.api+'/'+id:c.r;
    const endpoint=c.mode==='Detalle'?route:c.api;
    // La denegación específica de los cuatro maestros ya está en el barrido causal anterior.
    if(!['Colores','Tallas','Marcas','Modelos'].includes(c.mod)){
      await deniedRoute(actores.deniedBrowser,route,c.api);
      expect((await actores.denied.get(endpoint,{maxRedirects:0})).status()).toBe(403);
      expect((await actores.anon.get(endpoint,{maxRedirects:0})).status()).toBe(401);
    }
    if(c.adminOnly){
      await deniedRoute(actores.readBrowser,route,c.api);
      expect((await actores.read.get(endpoint,{maxRedirects:0})).status()).toBe(403);
    }
    if(id){
      const detail=c.api+'/'+id;
      const prior=await datos<Row>(await actores.read.get(detail),'Lectura propia '+c.r);
      expect(prior.id).toBe(id);
      if(['/compras','/ventas','/devoluciones-clientes'].includes(c.r)){
        // Otro usuario no administrador tiene el mismo permiso Ver en la misma
        // empresa, pero no es titular. El 404 correcto no debe convertirse en 200.
        expect((await actores.edit.get(detail,{maxRedirects:0})).status(),c.r+' titularidad por usuario').toBe(404);
        expect((await datos<Row>(await actores.a.get(detail),'Administrador de la empresa')).id).toBe(id);
      }
      if(c.owned)expect([403,404]).toContain((await actores.b.get(detail,{maxRedirects:0})).status());
      // Endpoints sin cuerpo obligatorio: el rechazo debe ser permiso 403, no validación 400.
      for(const operation of c.block??[]){
        const [method,suffix]=operation.split(' ');
        const response=await actores.read.fetch(detail+(suffix??''),{method,maxRedirects:0});
        expect(response.status(),c.r+' '+operation).toBe(403);
      }
      expect((await datos<Row>(await actores.read.get(detail),'Identidad preservada')).id).toBe(id);
    }
    await checkRead(c,actores,route,id,seeded?.parent);
    if(c.r==='/plan-cuentas')await checkPlanWrites(actores);
  });
}
