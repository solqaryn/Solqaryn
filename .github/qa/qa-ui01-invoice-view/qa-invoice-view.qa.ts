import { readFile } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import { expect, test, request as apiRequest } from '@playwright/test';
import type { APIRequestContext, Page, Response, Route } from '@playwright/test';
import { QA_CLOSURE_READER, QA_CATALOG_DENIED } from './qa-closure-reader';
import type { RouteFixtureManifest } from './qa-route-fixtures';
import { RESPONSIVE_VIEWPORTS } from '../src/app/testing/qa-responsive-catalog';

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
  expect(r.ok(),stage+' HTTP '+r.status()).toBe(true);const j=await r.json() as Envelope<T>;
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

const path='/cuentas-por-cobrar';
type Invoice={id:number;ventaId:number;numeroFactura:string;moneda:string;estado:string;total:number;totalPagado:number;saldoPendiente:number;cobroIdempotente:boolean;pagos:{id:number;monto:number;anulado:boolean;motivoAnulacion?:string}[]};
async function read<T>(ctx:APIRequestContext,endpoint:string){return data<T>(await ctx.get(endpoint,{maxRedirects:0}),'GET '+endpoint);}
function pending(page:Page,endpoint=path){
 return page.waitForResponse(r=>r.request().method()==='GET'&&match(new URL(r.url()),endpoint),{timeout:45000});
}
async function login(page:Page,user:string,protectedInvoicePath:string){
 const profile=user==='e2e_admin'?'admin':'reader';
 // The inherited storageState seeds tenant intent. Only a real protected
 // navigation invokes authGuard and clears it before the company gate.
 const requests:string[]=[];
 const track=(r:import('@playwright/test').Request)=>{
  const u=new URL(r.url());
  if(match(u,protectedInvoicePath)||match(u,protectedInvoicePath+'/pdf')||match(u,protectedInvoicePath+'/pagos')||match(u,'/pagos-online'))requests.push(r.method());
 };
 page.on('request',track);
 try{
  await page.goto(protectedInvoicePath,{waitUntil:'domcontentloaded'});
  await page.waitForURL(u=>u.origin===front&&u.pathname==='/login',{timeout:30000});
  await page.goto('/login',{waitUntil:'domcontentloaded'});
  await expect.poll(()=>page.evaluate(()=>localStorage.getItem('solqaryn_empresa_solicitada_id'))).toBeNull();
  await expect(page.locator('app-factura-view')).toHaveCount(0);
  expect(requests).toEqual([]);
  console.log('QA_INVOICE_ANONYMOUS_GUARD=PASS profile='+profile+' tenant_intent=ABSENT business_requests=0');
 }finally{page.off('request',track);}
 const form=page.locator('app-login form').filter({has:page.locator('input[formcontrolname="nombreUsuario"]')});
 await expect(form).toBeVisible();
 await form.locator('input[formcontrolname="nombreUsuario"]').fill(user);
 await form.locator('input[formcontrolname="password"]').fill(process.env.PHASE7_ADMIN_PASSWORD!);
 const reply=page.waitForResponse(r=>r.request().method()==='POST'&&match(new URL(r.url()),'/auth/login'),{timeout:45000});
 await form.locator('button[type="submit"]').click();
 const authenticated=await data<{token:string}>(await reply,'browser login '+profile);
 expect(typeof authenticated.token==='string'&&authenticated.token.length>0).toBe(true);
 console.log('QA_INVOICE_LOGIN=PASS profile='+profile);
 const selector=page.locator('app-tenant-selector');
 await expect(selector).toBeVisible();
 await expect(selector.getByRole('heading',{name:'Selecciona tu empresa',exact:true})).toBeVisible();
 await expect(page.locator('app-factura-view')).toHaveCount(0);
 await expect(page).toHaveURL(/\/login$/);
 await selector.getByLabel('ID de empresa',{exact:true}).fill('1');
 const tenantReply=pending(page,'/tenant-context/1');
 const permissionReply=pending(page,'/permisos/mis-permisos/empresa/1');
 await selector.getByRole('button',{name:'Entrar a la empresa',exact:true}).click();
 const tenantResponse=await tenantReply;
 const tenantHeaders=await tenantResponse.request().allHeaders();
 expect(tenantHeaders.authorization?.startsWith('Bearer ')===true).toBe(true);
 const tenant=await data<{empresaId:number;usuarioId:number;rolId:number;esAdministrador:boolean}>(tenantResponse,'browser tenant '+profile);
 expect(tenant.empresaId).toBe(1);
 expect(Number.isSafeInteger(tenant.usuarioId)&&tenant.usuarioId>0).toBe(true);
 expect(Number.isSafeInteger(tenant.rolId)&&tenant.rolId>0).toBe(true);
 expect(tenant.esAdministrador).toBe(user==='e2e_admin');
 const permsResponse=await permissionReply;
 const permsHeaders=await permsResponse.request().allHeaders();
 expect(permsHeaders.authorization?.startsWith('Bearer ')===true).toBe(true);
 expect(permsHeaders['x-empresa-id']).toBe('1');
 const perms=await data<{permisos:string[];esAdministrador:boolean}>(permsResponse,'browser grants '+profile);
 expect(perms.esAdministrador).toBe(user==='e2e_admin');
 expect(Array.isArray(perms.permisos)).toBe(true);
 if(profile==='reader'){
  expect(perms.permisos).toContain('Facturacion:Ver');
  expect(perms.permisos).not.toContain('Facturacion:Aplicar');
 }
 await page.waitForURL(u=>u.origin===front&&u.pathname==='/dashboard',{timeout:30000,waitUntil:'domcontentloaded'});
 await expect(selector).toHaveCount(0);
 console.log('QA_INVOICE_TENANT_GATE=PASS profile='+profile+' tenant=1');
}

type Format={codigo:string;nombre:string;descripcion:string;anchoMm:number;altoMm:number|null;esContinuo:boolean;usoRecomendado:string};
type Detail=Invoice&{empresaNombre:string;clienteNombre:string;numeroVentaOrigen:string;detalles:{productoNombre:string;cantidad:number;subtotal:number}[]};
const expectedFormats=[
 ['a4',595.28,841.89],['carta',612,792],['legal',612,1008],['oficio',612,936],['a5',419.53,595.28],['pos58',164.41,null],['pos80',226.77,null]
] as const;
const formatEndpoint='/facturas/formatos-pdf';
function mediaBox(bytes:Buffer){
  expect(bytes.length).toBeGreaterThan(3000);
  expect(bytes.subarray(0,4).toString('ascii')).toBe('%PDF');
  const m=/\/MediaBox\s*\[\s*0(?:\.0+)?\s+0(?:\.0+)?\s+([0-9]+(?:\.[0-9]+)?)\s+([0-9]+(?:\.[0-9]+)?)\s*\]/.exec(bytes.toString('latin1'));
  expect(Boolean(m),'PDF must expose MediaBox').toBe(true);
  return [Number(m![1]),Number(m![2])];
}
test('invoice real detail, seven PDF downloads, preference and authorization',async({page,browser})=>{
  test.setTimeout(480000);
  const id=fixture('/facturas/1'), detailPath='/facturas/'+id, paymentPath=detailPath+'/pagos', pdfPath=detailPath+'/pdf';
  const admin=await actor(1,'e2e_admin'), other=await actor(2,'e2e_admin'), reader=await actor(1,QA_CLOSURE_READER), denied=await actor(1,QA_CATALOG_DENIED);
  try{
    const invoice=await read<Detail>(admin,detailPath);
    expect(invoice.id).toBe(id);expect(invoice.detalles.length).toBeGreaterThan(0);expect(invoice.total).toBeGreaterThan(0);
    const formats=await read<Format[]>(admin,formatEndpoint);
    expect(formats.map(f=>f.codigo)).toEqual(expectedFormats.map(f=>f[0]));
    for(let i=0;i<formats.length;i++){
      const f=formats[i],e=expectedFormats[i];
      expect(Math.abs(f.anchoMm*72/25.4-e[1])).toBeLessThanOrEqual(2.5);
      expect(f.esContinuo).toBe(e[2]===null);
      if(e[2]===null)expect(f.altoMm).toBeNull();
      else expect(Math.abs(f.altoMm!*72/25.4-e[2])).toBeLessThanOrEqual(2.5);
    }
    const invalid=await admin.get(pdfPath+'?formato=papel-inexistente',{maxRedirects:0});
    expect(invalid.status()).toBe(400);expect((await invalid.json()).success).toBe(false);
    await page.setViewportSize({width:1280,height:900});
    await login(page,'e2e_admin',detailPath);
    const view=page.locator('app-factura-view');
    const sheet=view.locator('.factura-sheet');
    const select=view.getByRole('combobox',{name:'Formato de papel para la factura'});
    const toolbar=view.locator('.toolbar');
    const businessMatch=(u:URL)=>match(u,detailPath)||match(u,pdfPath)||match(u,paymentPath)||match(u,'/pagos-online');
    let businessWrites=0;
    const preventWrite=async(route:Route)=>{if(!['GET','HEAD','OPTIONS'].includes(route.request().method())){businessWrites++;await route.abort();return;}await route.fallback();};
    await page.route(businessMatch,preventWrite);
    // Hold an actual successful detail response to observe the real loading state.
    let release!:()=>void;
    const gate=new Promise<void>(resolve=>{release=resolve;});
    const hold=async(route:Route)=>{if(route.request().method()!=='GET')return route.fallback();const upstream=await route.fetch({maxRedirects:0});expect(upstream.ok()).toBe(true);await gate;await route.fulfill({response:upstream});};
    const detailMatch=(u:URL)=>match(u,detailPath);
    await page.route(detailMatch,hold);
    try{
      const q=pending(page,detailPath);await page.goto(detailPath,{waitUntil:'domcontentloaded'});
      await expect(view.locator('.loading')).toBeVisible();await expect(sheet).toHaveCount(0);
      release();expect((await data<Detail>(await q,'real detail')).id).toBe(id);
    }finally{release();await page.unroute(detailMatch,hold);}
    await expect(sheet).toBeVisible();
    await expect(sheet.locator('.factura-meta .numero')).toHaveText(invoice.numeroFactura);
    await expect(sheet.locator('.factura-meta .estado')).toHaveText(invoice.estado);
    await expect(sheet.locator('.empresa h1')).toHaveText(invoice.empresaNombre);
    await expect(sheet.locator('.datos-grid')).toContainText(invoice.clienteNombre);
    await expect(sheet.locator('.tabla-productos tbody tr')).toHaveCount(invoice.detalles.length);
    for(let i=0;i<invoice.detalles.length;i++){
      const row=sheet.locator('.tabla-productos tbody tr').nth(i);
      await expect(row.locator('.col-producto')).toContainText(invoice.detalles[i].productoNombre);
      await expect(row.locator('.col-cantidad')).toHaveText(String(invoice.detalles[i].cantidad));
    }
    await expect(sheet.locator('.resumen .total')).toBeVisible();
    expect(Number((await sheet.locator('.resumen .total span').last().innerText()).replace(/\D/g,''))).toBe(Math.round(invoice.total*100));
    console.log('QA_INVOICE_DETAIL=PASS loading=PASS persisted=PASS lines=PASS total=PASS');
    // API catalogue and visible choices must agree exactly.
    await select.click();
    await expect(page.getByRole('listbox').getByRole('option')).toHaveText(formats.map(f=>f.nombre+' — '+f.descripcion));
    await page.keyboard.press('Escape');await expect(page.getByRole('listbox')).toHaveCount(0);
    async function choose(f:Format){
      await select.click();
      await page.getByRole('listbox').getByRole('option',{name:f.nombre+' — '+f.descripcion,exact:true}).click();
      await expect(page.getByRole('listbox')).toHaveCount(0);
      await expect(sheet).toHaveAttribute('data-formato',f.codigo);
      await expect(view.locator('.profile-summary strong')).toHaveText(f.nombre);
      await expect(view.locator('.profile-badge')).toHaveText(f.esContinuo?'Rollo continuo':'Página fija');
      await expect.poll(()=>page.evaluate(()=>localStorage.getItem('solqaryn_factura_formato_pdf'))).toBe(f.codigo);
      if(f.esContinuo)await expect(view.locator('.thermal-driver-warning')).toBeVisible();
      else await expect(view.locator('.thermal-driver-warning')).toHaveCount(0);
    }
    // Select another format first so the subsequent A4 selection emits change.
    await choose(formats[1]);await choose(formats[0]);
    const pdfMatch=(u:URL)=>match(u,pdfPath);
    let downloads=0;
    const countDownload=()=>{downloads++;};page.on('download',countDownload);
    const rejectPdf=async(route:Route)=>{await route.fulfill({status:503,contentType:'application/json',headers:{'access-control-allow-origin':front},json:{success:false,data:null,message:'QA PDF no disponible'}});};
    const a4Button=toolbar.getByRole('button',{name:'Descargar A4',exact:true});
    await page.route(pdfMatch,rejectPdf);
    try{
      const q=pending(page,pdfPath);await a4Button.click();expect((await q).status()).toBe(503);
      await expect(page.getByText('No se pudo generar el PDF A4 de la factura.',{exact:true})).toBeVisible();
      await expect(a4Button).toBeEnabled();expect(downloads).toBe(0);
    }finally{await page.unroute(pdfMatch,rejectPdf);}
    for(let i=0;i<formats.length;i++){
      const f=formats[i],e=expectedFormats[i];
      if(i!==0)await choose(f);
      const button=toolbar.getByRole('button',{name:'Descargar '+f.nombre,exact:true});
      await expect(button).toBeEnabled();
      const response=pending(page,pdfPath);
      const downloadPromise=page.waitForEvent('download',{timeout:45000});
      await button.click();
      const r=await response;
      expect(r.status()).toBe(200);
      expect(new URL(r.url()).searchParams.get('formato')).toBe(f.codigo);
      const h=await r.allHeaders();
      expect(h['content-type']).toContain('application/pdf');
      expect(h['x-factura-formato']).toBe(f.codigo);
      expect(h['cache-control']).toContain('private');expect(h['cache-control']).toContain('no-store');
      expect(h['x-content-type-options']).toBe('nosniff');
      expect(h['content-disposition']).toContain('attachment');
      const bytes=await r.body();
      const [width,height]=mediaBox(bytes);
      expect(Math.abs(width-e[1])).toBeLessThanOrEqual(2.5);
      if(e[2]!==null)expect(Math.abs(height-e[2])).toBeLessThanOrEqual(2.5);
      else {expect(height).toBeGreaterThan(0);await expect(view.locator('.profile-measure')).toBeVisible();}
      const dl=await downloadPromise;expect(await dl.failure()).toBeNull();
      expect(dl.suggestedFilename().endsWith('-'+f.codigo+'.pdf')).toBe(true);
      const downloaded=await dl.path();expect(downloaded!==null).toBe(true);
      expect((await readFile(downloaded!)).equals(bytes)).toBe(true);
      await dl.delete();
      await expect(button).toBeEnabled();
      console.log('QA_INVOICE_PDF=PASS format='+f.codigo);
    }
    expect(downloads).toBe(7);page.off('download',countDownload);
    console.log('QA_INVOICE_EXPORT=PASS real_files=7 rejected_format=PASS retry=PASS private=PASS');
    // Last selection POS80 survives a genuine navigation and reload.
    const reload=pending(page,detailPath);await page.reload({waitUntil:'domcontentloaded'});
    expect((await data<Detail>(await reload,'preference reload')).id).toBe(id);
    await expect(sheet).toHaveAttribute('data-formato','pos80');
    await expect(view.locator('.thermal-driver-warning')).toBeVisible();
    for(const f of [formats[0],formats[6]]){
      await choose(f);
      for(const v of RESPONSIVE_VIEWPORTS){
        await page.setViewportSize({width:v.width,height:v.height});
        await expect.poll(()=>page.evaluate(()=>[innerWidth,innerHeight])).toEqual([v.width,v.height]);
        await page.evaluate(()=>new Promise<void>(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve()))));
        await expect(sheet).toBeVisible();
        await expect(sheet).toHaveAttribute('data-formato',f.codigo);
        await expect.poll(()=>page.evaluate(()=>Math.max(document.documentElement.scrollWidth,document.body.scrollWidth)-document.documentElement.clientWidth)).toBeLessThanOrEqual(2);
        console.log('QA_INVOICE_VIEWPORT=PASS format='+f.codigo+' width='+v.width);
      }
    }
    await page.setViewportSize({width:1280,height:900});
    const historyPath=detailPath+'/historial-envios';
    const historyReply=pending(page,historyPath);
    await toolbar.getByRole('button',{name:'Historial de envíos',exact:true}).click();
    const history=await data<unknown[]>(await historyReply,'real history');
    expect(Array.isArray(history)).toBe(true);
    const panel=view.locator('.panel-historial');
    await expect(panel).toBeVisible();
    if(history.length)await expect(panel.locator('tbody tr')).toHaveCount(history.length);
    else await expect(panel.getByText('Esta factura no se ha compartido todavía.',{exact:true})).toBeVisible();
    await toolbar.getByRole('button',{name:'Historial de envíos',exact:true}).click();await expect(panel).toHaveCount(0);
    const paymentLink=toolbar.getByRole('link',{name:'Pagos y saldo',exact:true});
    await expect(paymentLink).toHaveAttribute('href',paymentPath);
    const paymentRead=pending(page,detailPath);await paymentLink.click();
    await page.waitForURL(u=>u.origin===front&&u.pathname===paymentPath);
    expect((await data<Detail>(await paymentRead,'payment route invoice')).id).toBe(id);
    await expect(page.locator('app-factura-pagos')).toBeVisible();
    const back=pending(page,detailPath);await page.goBack({waitUntil:'domcontentloaded'});
    expect((await data<Detail>(await back,'back detail')).id).toBe(id);
    await expect(sheet).toHaveAttribute('data-formato','pos80');
    console.log('QA_INVOICE_NAVIGATION=PASS history=PASS payment_link=PASS preference=PASS');
    const final=await read<Detail>(admin,detailPath);
    expect(final.saldoPendiente).toBe(invoice.saldoPendiente);expect(final.total).toBe(invoice.total);expect(final.pagos).toEqual(invoice.pagos);
    expect(businessWrites).toBe(0);
    console.log('QA_INVOICE_ADMIN=PASS invoice_unchanged=PASS writes=0');
  }finally{await Promise.all([admin.dispose(),other.dispose(),reader.dispose(),denied.dispose()]);}
});

// Exercise both ownership branches on the existing isolated fixture.
// No permission or application changes; restore the exact original owner.
function ownershipFixture(id:number){
  const local=/^Server=127\.0\.0\.1;Port=3306;Database=solqaryn_qa_route_audit;User=root;Password=([^;]+);SslMode=Required;$/.exec(process.env.ConnectionStrings__DefaultConnection||'');
  if(!local||!Number.isSafeInteger(id)||id<=0)throw Error('QA ownership fixture outside disposable database');
  const sql=(input:string)=>execFileSync('mysql',['--protocol=tcp','--host=127.0.0.1','--port=3306','--user=root','--batch','--skip-column-names','solqaryn_qa_route_audit'],{input,encoding:'utf8',timeout:15000,env:{...process.env,MYSQL_PWD:local[1]}}).trim();
  const readerId=Number(sql("SELECT u.Id FROM Usuarios u JOIN UsuarioEmpresas ue ON ue.UsuarioId=u.Id JOIN Roles r ON r.Id=ue.RolId WHERE u.NombreUsuario='e2e_qa_cierre_lector' AND u.Activo=1 AND u.Eliminado=0 AND u.Bloqueado=0 AND ue.EmpresaId=1 AND ue.Activa=1 AND r.EsAdministrador=0 AND r.Activo=1 AND r.Eliminado=0;"));
  expect(Number.isSafeInteger(readerId)&&readerId>0).toBe(true);
  const select="SELECT CONCAT(f.VendedorUsuarioId,':',COALESCE(f.GeneradaPorUsuarioId,0),':',COALESCE(v.CreadoPorUsuarioId,0)) FROM Facturas f JOIN Ventas v ON v.Id=f.VentaId WHERE f.Id="+id+" AND f.EmpresaId=1 AND v.EmpresaId=1;";
  const before=sql(select);
  expect(before).toMatch(/^[1-9]\d*:\d+:\d+$/);
  const owners=before.split(':').map(Number);
  expect(owners).not.toContain(readerId);
  const old=owners[1]===0?'NULL':String(owners[1]);
  const update=(from:string,to:string)=>sql('UPDATE Facturas SET GeneradaPorUsuarioId='+to+' WHERE Id='+id+' AND EmpresaId=1 AND GeneradaPorUsuarioId <=> '+from+'; SELECT ROW_COUNT();');
  let changed=false;
  return {
    readerId,
    grantFixtureOwnership(){
      const result=update(old,String(readerId));
      changed=result==='1';
      expect(result).toBe('1');
      expect(sql(select)).toBe([owners[0],readerId,owners[2]].join(':'));
    },
    restore(){
      if(changed){
        expect(update(String(readerId),old)).toBe('1');changed=false;
      }
      expect(sql(select)).toBe(before);
    }
  };
}

test('invoice ownership and reader authorization residual',async({page})=>{
  test.setTimeout(240000);
  const id=fixture('/facturas/1'), detailPath='/facturas/'+id, paymentPath=detailPath+'/pagos', pdfPath=detailPath+'/pdf';
  const admin=await actor(1,'e2e_admin'), other=await actor(2,'e2e_admin'), reader=await actor(1,QA_CLOSURE_READER), denied=await actor(1,QA_CATALOG_DENIED);
  try{
    const invoice=await read<Detail>(admin,detailPath);
    expect(invoice.id).toBe(id);
    const ownership=ownershipFixture(id);
    const effective=await read<{usuarioId:number;empresaId:number;esAdministrador:boolean}>(reader,'/tenant-context/1');
    expect(effective.usuarioId).toBe(ownership.readerId);expect(effective.empresaId).toBe(1);expect(effective.esAdministrador).toBe(false);
    const grants=await read<{permisos:string[];esAdministrador:boolean}>(reader,'/permisos/mis-permisos/empresa/1');
    expect(grants.esAdministrador).toBe(false);expect(grants.permisos).toContain('Facturacion:Ver');
    for(const p of ['Aplicar','Exportar','Imprimir','Compartir','CambiarEstado','Anular'])expect(grants.permisos).not.toContain('Facturacion:'+p);
    expect([403,404]).toContain((await other.get(detailPath,{maxRedirects:0})).status());
    expect([403,404]).toContain((await other.get(pdfPath+'?formato=a4',{maxRedirects:0})).status());
    expect((await denied.get(detailPath,{maxRedirects:0})).status()).toBe(403);
    const unrelated=await reader.get(detailPath,{maxRedirects:0});
    expect(unrelated.status()).toBe(404);expect((await unrelated.json()).success).toBe(false);
    expect((await reader.get(pdfPath+'?formato=a4',{maxRedirects:0})).status()).toBe(403);
    await login(page,QA_CLOSURE_READER,detailPath);
    const view=page.locator('app-factura-view'), sheet=view.locator('.factura-sheet');
    const q=pending(page,detailPath);await page.goto(detailPath,{waitUntil:'domcontentloaded'});
    expect((await q).status()).toBe(404);
    await expect(view).toBeAttached();await expect(view.locator('.loading')).toHaveCount(0);
    await expect(sheet).toHaveCount(0);await expect(view.locator('.print-profile')).toHaveCount(0);
    await expect(view.getByRole('link',{name:'Pagos y saldo',exact:true})).toHaveCount(0);
    expect((await view.innerText()).includes(invoice.numeroFactura)).toBe(false);
    console.log('QA_INVOICE_UNOWNED=PASS reader_http=404 no_document=PASS tenant=PASS denied=PASS');
    try{
      ownership.grantFixtureOwnership();
      const owned=await read<Detail>(reader,detailPath);
      expect(owned.id).toBe(id);expect(owned.numeroFactura).toBe(invoice.numeroFactura);expect(owned.total).toBe(invoice.total);
      expect((await reader.get(pdfPath+'?formato=a4',{maxRedirects:0})).status()).toBe(403);
      const loaded=pending(page,detailPath);await page.reload({waitUntil:'domcontentloaded'});
      expect((await data<Detail>(await loaded,'reader owned invoice')).id).toBe(id);
      await expect(sheet.locator('.factura-meta .numero')).toHaveText(invoice.numeroFactura);
      await expect(sheet.locator('.tabla-productos tbody tr')).toHaveCount(invoice.detalles.length);
      const toolbar=view.locator('.toolbar');
      for(const label of [/^Descargar /,/para imprimir$/,/Compartir por WhatsApp/,/Enviar por correo/,/Revocar enlaces/,/Historial de envíos/]){
        await expect(toolbar.getByRole('button',{name:label})).toHaveCount(0);
      }
      const requests:string[]=[];
      const track=(r:import('@playwright/test').Request)=>{
        const u=new URL(r.url());
        if(match(u,detailPath)||match(u,'/pagos-online')||match(u,pdfPath)||match(u,paymentPath))requests.push(r.method());
      };
      page.on('request',track);
      try{
        await toolbar.getByRole('link',{name:'Pagos y saldo',exact:true}).click();
        await page.waitForURL(u=>u.origin===front&&u.pathname==='/dashboard');
        await expect(page.locator('app-factura-pagos')).toHaveCount(0);expect(requests).toEqual([]);
      }finally{page.off('request',track);}
      console.log('QA_INVOICE_OWNED=PASS reader_http=200 actions_hidden=PASS guarded_payment=DENIED business_requests=0');
    }finally{ownership.restore();}
    expect((await reader.get(detailPath,{maxRedirects:0})).status()).toBe(404);
    const final=await read<Detail>(admin,detailPath);
    expect(final.saldoPendiente).toBe(invoice.saldoPendiente);expect(final.total).toBe(invoice.total);expect(final.pagos).toEqual(invoice.pagos);
    expect(final.detalles).toEqual(invoice.detalles);
    console.log('QA_INVOICE_RESTORED=PASS owner=ORIGINAL reader_http=404 invoice_unchanged=PASS');
    console.log('QA_INVOICE_RESIDUAL=PASS ownership=PASS rbac=PASS tenant=PASS restore=PASS');
  }finally{await Promise.all([admin.dispose(),other.dispose(),reader.dispose(),denied.dispose()]);}
});
