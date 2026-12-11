import { expect, test, request as apiRequest } from '@playwright/test';
import type { APIRequestContext, Page } from '@playwright/test';
import { QA_CLOSURE_READER, QA_CATALOG_DENIED } from './qa-closure-reader';
import { RESPONSIVE_VIEWPORTS } from '../src/app/testing/qa-responsive-catalog';

const api = 'http://127.0.0.1:5005', front = 'http://127.0.0.1:4200';
if (process.env.CI !== 'true' || process.env.GITHUB_REPOSITORY !== 'solqaryn/Solqaryn' ||
    process.env.GITHUB_REF !== 'refs/heads/qa' || process.env.GITHUB_RUN_ATTEMPT !== '1' ||
    process.env.E2E_TENANT_ID !== '1' || process.env.PHASE7_API_URL !== api ||
    process.env.PLAYWRIGHT_TEST_BASE_URL !== front ||
    !/^Server=127[.]0[.]0[.]1;Port=3306;Database=solqaryn_qa_route_audit;User=root;Password=[^;]+;SslMode=Required;$/.test(process.env.ConnectionStrings__DefaultConnection || ''))
  throw Error('QA Finanzas: local descartable exclusivamente');

type Movement = {id:number; concepto:string; monto:number; estado:string; esAutomatico:boolean; motivoAnulacion?:string; metodoPago?:string; metodoPagoCodigo?:string};
type Revision = {id:number; fechaDesde:string; fechaHasta:string; estadoRevision:string; observaciones?:string};
type Envelope<T> = {success:boolean; data:T};
async function data<T>(r:{ok():boolean;status():number;json():Promise<unknown>}, label:string):Promise<T>{
  expect(r.ok(), label+' HTTP '+r.status()).toBe(true);
  const j = await r.json() as Envelope<T>;
  expect(j.success, label).toBe(true);
  expect(j.data).not.toBeNull();
  return j.data;
}
async function actor(tenant:number,user:string){
  const login = await apiRequest.newContext({baseURL:api});
  try {
    const auth = await data<{token:string}>(await login.post('/auth/login',{
      data:{nombreUsuario:user,password:process.env.PHASE7_ADMIN_PASSWORD},maxRedirects:0}),'login');
    const ctx = await apiRequest.newContext({baseURL:api,extraHTTPHeaders:{Authorization:'Bearer '+auth.token,'X-Empresa-Id':String(tenant)}});
    try {
      const scope = await data<{empresaId:number;esAdministrador:boolean}>(await ctx.get('/tenant-context/'+tenant,{maxRedirects:0}),'tenant');
      expect(scope.empresaId).toBe(tenant);
      expect(scope.esAdministrador).toBe(user==='e2e_admin');
      return ctx;
    } catch(e) { await ctx.dispose(); throw e; }
  } finally { await login.dispose(); }
}
const base = '/finanzas';
async function movements(ctx:APIRequestContext){
  return data<Movement[]>(await ctx.get(base+'/movimientos',{maxRedirects:0}),'movimientos');
}
async function revisions(ctx:APIRequestContext){
  return data<Revision[]>(await ctx.get(base+'/revisiones',{maxRedirects:0}),'revisiones');
}
async function create(ctx:APIRequestContext,concepto:string,monto:number){
  return data<Movement>(await ctx.post(base+'/movimientos/manual',{data:{tipo:'Egreso',categoria:'GastoOperativo',concepto,monto},maxRedirects:0}),'alta manual');
}
async function login(page:Page,user:string){
  await page.goto('/login');
  await page.locator('input[formcontrolname="nombreUsuario"]').fill(user);
  await page.locator('input[formcontrolname="password"]').fill(process.env.PHASE7_ADMIN_PASSWORD!);
  await page.locator('button[type="submit"]').click();
  await page.waitForURL(u=>u.pathname==='/dashboard',{timeout:30000});
}
function reply(page:Page,endpoint:string,method='GET'){
  return page.waitForResponse(r=>{
    const u=new URL(r.url());
    return r.request().method()===method && u.protocol==='http:' &&
      ['127.0.0.1','localhost'].includes(u.hostname) && u.port==='5005' && u.pathname===endpoint;
  },{timeout:45000});
}

test('finanzas real alta revision anulacion permisos y responsive',async({page,browser})=>{
  test.setTimeout(480000);
  const admin=await actor(1,'e2e_admin');
  const other=await actor(2,'e2e_admin');
  const reader=await actor(1,QA_CLOSURE_READER);
  const denied=await actor(1,QA_CATALOG_DENIED);
  const label='QA-FIN-'+Date.now().toString(36);
  try {
    const foreign=await create(other,label+'-B',17);
    const race=await create(admin,label+'-R',23);
    expect((await movements(admin)).some(x=>x.id===foreign.id)).toBe(false);
    expect((await movements(other)).some(x=>x.id===race.id)).toBe(false);
    expect([403,404]).toContain((await other.post(base+'/movimientos/'+race.id+'/anular',{data:{motivoAnulacion:'No autorizado'}})).status());
    expect((await reader.post(base+'/movimientos/manual',{data:{tipo:'Egreso',categoria:'GastoOperativo',concepto:'No permitido',monto:1}})).status()).toBe(403);
    expect((await reader.post(base+'/movimientos/'+race.id+'/anular',{data:{motivoAnulacion:'No permitido'}})).status()).toBe(403);
    expect((await reader.get(base+'/revisiones')).status()).toBe(403);
    expect((await denied.get(base+'/resumen')).status()).toBe(403);
    const requests=await Promise.all(['Primero A','Primero B'].map(motivoAnulacion=>
      admin.post(base+'/movimientos/'+race.id+'/anular',{data:{motivoAnulacion},maxRedirects:0})));
    expect(requests.filter(r=>r.ok())).toHaveLength(1);
    expect([400,409]).toContain(requests.find(r=>!r.ok())!.status());
    const winning=await data<Movement>(requests.find(r=>r.ok())!,'anulacion concurrente');
    const persisted=(await movements(admin)).find(m=>m.id===race.id)!;
    expect(persisted.estado).toBe('Anulado');
    expect(persisted.motivoAnulacion).toBe(winning.motivoAnulacion);
    expect((await movements(other)).find(m=>m.id===foreign.id)?.estado).toBe('Pagado');
    console.log('QA_LOTE22_CONCURRENT_HTTP=PASS isolation=AB rbac=PASS');

    await login(page,'e2e_admin');
    const initial=reply(page,base+'/movimientos');
    await page.goto('/finanzas');
    await data<Movement[]>(await initial,'lectura navegador');
    const host=page.locator('app-finanzas');
    const table=host.getByRole('region',{name:'Movimientos financieros'});
    await expect(host.locator('.stats-grid')).toBeVisible();
    await host.getByRole('button',{name:'Nuevo movimiento manual'}).click();
    const form=host.locator('.movimiento-form');
    await form.locator('input[formcontrolname="concepto"]').fill(label+'-UI');
    await form.locator('input[formcontrolname="monto"]').fill('31.25');
    const method=form.locator('app-metodo-pago-select mat-select');
    await expect(method).toBeEnabled();
    await expect(form.getByRole('button',{name:'Registrar',exact:true})).toBeEnabled();
    const posted=reply(page,base+'/movimientos/manual','POST');
    await form.getByRole('button',{name:'Registrar',exact:true}).click();
    const postResponse=await posted;
    const submitted=postResponse.request().postDataJSON() as {metodoPago?:string};
    expect(typeof submitted.metodoPago).toBe('string');
    expect(submitted.metodoPago!.trim().length).toBeGreaterThan(0);
    const created=await data<Movement>(postResponse,'alta navegador');
    expect(created.metodoPagoCodigo?.toUpperCase()).toBe(submitted.metodoPago!.trim().toUpperCase());
    expect(created.metodoPago?.trim()).toBeTruthy();
    expect(created.concepto).toBe(label+'-UI');
    expect(created.monto).toBe(31.25);
    await expect(form).toHaveCount(0);
    const savedPayment=(await movements(admin)).find(m=>m.id===created.id)!;
    expect(savedPayment.monto).toBe(31.25);
    expect(savedPayment.metodoPagoCodigo).toBe(created.metodoPagoCodigo);
    expect(savedPayment.metodoPago).toBe(created.metodoPago);
    const row=table.locator('tbody tr').filter({hasText:label+'-UI'});
    await expect(row).toHaveCount(1);
    await row.getByRole('button',{name:'Ver movimiento '+created.id}).click();
    const detail=page.getByRole('dialog');
    await expect(detail).toContainText(label+'-UI');
    await detail.getByRole('button',{name:'Cerrar',exact:true}).click();
    await expect(detail).toHaveCount(0);

    await host.getByRole('button',{name:'Marcar período como revisado'}).click();
    const revForm=host.locator('.revision-form');
    await revForm.locator('input[formcontrolname="fechaDesde"]').fill('2026-12-01');
    await revForm.locator('input[formcontrolname="fechaHasta"]').fill('2026-12-10');
    await revForm.locator('textarea[formcontrolname="observaciones"]').fill(label);
    const reviewReply=reply(page,base+'/revisiones','POST');
    await revForm.getByRole('button',{name:'Guardar revisión'}).click();
    const review=await data<Revision>(await reviewReply,'revision navegador');
    await expect(revForm).toHaveCount(0);
    expect((await revisions(admin)).find(r=>r.id===review.id)?.observaciones).toBe(label);

    const cancel=row.getByRole('button',{name:'Anular movimiento '+created.id});
    await cancel.click();
    await page.getByRole('dialog').getByRole('button',{name:'Cancelar',exact:true}).click();
    await expect(page.getByRole('dialog')).toHaveCount(0);
    expect((await movements(admin)).find(m=>m.id===created.id)?.estado).toBe('Pagado');
    await cancel.click();
    await page.getByRole('dialog').locator('textarea').fill(label);
    const annulReply=reply(page,base+'/movimientos/'+created.id+'/anular','POST');
    await page.getByRole('dialog').getByRole('button',{name:'Anular',exact:true}).click();
    const annulled=await data<Movement>(await annulReply,'anulacion navegador');
    expect(annulled.id).toBe(created.id);
    expect(annulled.metodoPagoCodigo).toBe(created.metodoPagoCodigo);
    expect(annulled.metodoPago).toBe(created.metodoPago);
    await expect(row).toContainText('Anulado');
    await expect(cancel).toHaveCount(0);
    const persistedAnnul=(await movements(admin)).find(m=>m.id===created.id)!;
    expect(persistedAnnul.motivoAnulacion).toBe(label);
    expect(persistedAnnul.metodoPagoCodigo).toBe(created.metodoPagoCodigo);
    expect(persistedAnnul.metodoPago).toBe(created.metodoPago);
    console.log('QA_LOTE22_PAYMENT_IDENTITY=PASS selected=PASS readback=PASS annul=PASS');

    await host.getByRole('textbox',{name:'Buscar movimiento'}).fill(label+'-UI');
    await expect(table.locator('tbody tr')).toHaveCount(1);
    await expect(row).toBeVisible();
    const sort=table.getByRole('button',{name:'Monto',exact:true});
    await sort.focus();
    await sort.press('Enter');
    await expect(sort.locator('..')).toHaveAttribute('aria-sort','ascending');
    await host.getByRole('button',{name:'Limpiar filtros'}).click();

    const widths:number[]=[];
    for(const viewport of RESPONSIVE_VIEWPORTS){
      await page.setViewportSize({width:viewport.width,height:viewport.height});
      await expect(host.locator('.stats-grid')).toBeVisible();
      await expect(table).toBeVisible();
      await expect.poll(()=>page.evaluate(()=>Math.max(document.documentElement.scrollWidth,document.body.scrollWidth)-document.documentElement.clientWidth)).toBeLessThanOrEqual(2);
      widths.push(viewport.width);
    }
    expect(widths).toEqual([320,360,375,390,412,414,430,480,768,1024,1280,1440,1920,2048,2400,2560]);
    const readerPage=await browser.newPage({storageState:{cookies:[],origins:[{origin:front,localStorage:[{name:'solqaryn_empresa_solicitada_id',value:'1'}]}]}});
    try{
      await login(readerPage,QA_CLOSURE_READER);
      await readerPage.goto('/finanzas');
      const readerHost=readerPage.locator('app-finanzas');
      await expect(readerHost.locator('.stats-grid')).toBeVisible();
      await expect(readerHost.getByRole('button',{name:'Nuevo movimiento manual'})).toHaveCount(0);
      await expect(readerHost.getByRole('button',{name:'Marcar período como revisado'})).toHaveCount(0);
      await expect(readerHost.locator('.revision-card')).toHaveCount(0);
    }finally{await readerPage.close();}
    console.log('QA_LOTE22_LOCAL_INTEGRAL=PASS alta=PASS revision=PASS anulacion=PASS readback=PASS detail=PASS filtro=PASS teclado=PASS rbac=PASS isolation=PASS widths=16');
  }finally{await Promise.all([admin.dispose(),other.dispose(),reader.dispose(),denied.dispose()]);}
});
