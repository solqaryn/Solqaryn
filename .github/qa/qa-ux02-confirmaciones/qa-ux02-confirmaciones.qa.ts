import { expect, test, request as apiRequest } from '@playwright/test';
import type { Page } from '@playwright/test';
import { ensureSeedAdminTenantMembershipForCi } from './tenant-bootstrap';
import { RESPONSIVE_VIEWPORTS } from '../src/app/testing/qa-responsive-catalog';
const api='http://127.0.0.1:5005',front='http://127.0.0.1:4200';
if(process.env.CI!=='true'||process.env.GITHUB_REPOSITORY!=='solqaryn/Solqaryn'||process.env.GITHUB_REF!=='refs/heads/qa'||process.env.GITHUB_RUN_ATTEMPT!=='1'||process.env.E2E_TENANT_ID!=='1'||process.env.PHASE7_API_URL!==api||process.env.PLAYWRIGHT_TEST_BASE_URL!==front||!/^Server=127\.0\.0\.1;Port=3306;Database=solqaryn_qa_route_audit;User=root;Password=[^;]+;SslMode=Required;$/.test(process.env.ConnectionStrings__DefaultConnection||''))throw Error('QA local only');
type Envelope<T>={success:boolean;data:T};
function match(u:URL,path:string){return u.protocol==='http:'&&['127.0.0.1','localhost'].includes(u.hostname)&&u.port==='5005'&&u.pathname===path&&!u.username&&!u.password;}
async function data<T>(r:{ok():boolean;status():number;json():Promise<unknown>},stage:string){
 expect(r.ok(),stage+' HTTP '+r.status()).toBe(true);const j=await r.json() as Envelope<T>;expect(j.success,stage).toBe(true);expect(j.data).not.toBeNull();return j.data;
}
function pending(page:Page,path:string){return page.waitForResponse(r=>r.request().method()==='GET'&&match(new URL(r.url()),path),{timeout:45000});}
async function login(page:Page,user:string){
 const profile='admin';
 // The anonymous guard revokes tenant intent. Use the real company gate.
 await page.goto('/login',{waitUntil:'domcontentloaded'});
 await expect.poll(()=>page.evaluate(()=>localStorage.getItem('solqaryn_empresa_solicitada_id'))).toBeNull();
 const form=page.locator('app-login form').filter({has:page.locator('input[formcontrolname="nombreUsuario"]')});
 await expect(form).toBeVisible();
 await form.locator('input[formcontrolname="nombreUsuario"]').fill(user);
 await form.locator('input[formcontrolname="password"]').fill(process.env.PHASE7_ADMIN_PASSWORD!);
 const reply=page.waitForResponse(r=>r.request().method()==='POST'&&match(new URL(r.url()),'/auth/login'),{timeout:45000});
 await form.locator('button[type="submit"]').click();
 const authenticated=await data<{token:string}>(await reply,'browser login '+profile);
 expect(typeof authenticated.token==='string'&&authenticated.token.length>0).toBe(true);
 console.log('QA_UX02_LOGIN=PASS profile='+profile);
 const selector=page.locator('app-tenant-selector');
 await expect(selector).toBeVisible();
 await expect(selector.getByRole('heading',{name:'Selecciona tu empresa',exact:true})).toBeVisible();
 await expect(page.locator('app-cuentas-por-cobrar')).toHaveCount(0);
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

 await page.waitForURL(u=>u.origin===front&&u.pathname==='/dashboard',{timeout:30000,waitUntil:'domcontentloaded'});
 await expect(selector).toHaveCount(0);
 console.log('QA_UX02_TENANT_GATE=PASS profile='+profile+' tenant=1');
}

test('confirmación institucional real con rechazo y efecto único',async({page},testInfo)=>{
 test.setTimeout(240000);
 // Test-only membership, inside the exact disposable connection guard above.
 ensureSeedAdminTenantMembershipForCi('1');
 const auth=await apiRequest.newContext({baseURL:api});
 const a=await data<{token:string}>(await auth.post('/auth/login',{data:{nombreUsuario:'e2e_admin',password:process.env.PHASE7_ADMIN_PASSWORD},maxRedirects:0}),'login de fixture');
 const ctx=await apiRequest.newContext({baseURL:api,extraHTTPHeaders:{Authorization:'Bearer '+a.token,'X-Empresa-Id':'1'}});
 try {
  expect((await data<{empresaId:number}>(await ctx.get('/tenant-context/1'),'empresa fixture')).empresaId).toBe(1);
  const nombre='QA UX02 '+Date.now().toString(36);
  const item=await data<{id:number;nombre:string;activo:boolean}>(await ctx.post('/tipo-clientes',{data:{nombre,descripcion:'Clasificación sintética QA',colorHex:'#2F6F8F',activo:true,orden:30,esPredeterminado:false}}),'crear clasificación sintética');
  expect(item.id).toBeGreaterThan(0);expect(item.nombre).toBe(nombre);
  const endpoint='/tipo-clientes/'+item.id;
  const writes:string[]=[];
  await login(page,'e2e_admin');
  page.on('request',r=>{const u=new URL(r.url());if(match(u,endpoint)&&r.method()!=='GET')writes.push(r.method());});
  await page.goto('/tipo-clientes',{waitUntil:'domcontentloaded'});
  const fila=page.locator('tbody tr').filter({hasText:nombre});
  const eliminar=fila.locator('button[title="Eliminar"]');
  await expect(eliminar).toBeVisible();
  const alerta=page.locator('.solqaryn-modal--s');
  let tested=0;
  for(const v of RESPONSIVE_VIEWPORTS){
    await page.setViewportSize({width:v.width,height:v.height});
    await eliminar.scrollIntoViewIfNeeded();
    await eliminar.click();
    await expect(alerta).toBeVisible();
    const cancelar=alerta.getByRole('button',{name:'Cancelar',exact:true});
    await expect(cancelar).toBeFocused();
    const dialogo=alerta.getByRole('dialog');
    await expect(dialogo).toHaveAccessibleName('Eliminar clasificación');
    await expect(dialogo).toHaveAccessibleDescription(new RegExp('clasificación de cliente'));
    const rect=await alerta.boundingBox();expect(rect).not.toBeNull();expect(rect!.x).toBeGreaterThanOrEqual(-1);expect(rect!.x+rect!.width).toBeLessThanOrEqual(v.width+1);
    expect(writes).toHaveLength(0);
    if(tested%2===0)await page.keyboard.press('Escape');else await cancelar.click();
    await expect(alerta).toHaveCount(0);await expect(eliminar).toBeFocused();await expect(eliminar).toBeEnabled();
    expect(writes).toHaveLength(0);
    expect((await data<{id:number}>(await ctx.get(endpoint),'lectura luego de rechazo')).id).toBe(item.id);
    tested++;console.log('QA_UX02_RECHAZO=PASS ancho='+v.width+' escrituras=0 foco=restaurado');
  }
  expect(tested).toBe(16);
  await eliminar.click();await expect(alerta).toBeVisible();
  await alerta.getByRole('button',{name:'Eliminar',exact:true}).focus();
  const response=page.waitForResponse(r=>r.request().method()==='DELETE'&&match(new URL(r.url()),endpoint));
  await page.keyboard.press('Enter');
  await data<object>(await response,'eliminación confirmada');
  await expect(alerta).toHaveCount(0);await expect(fila).toHaveCount(0);expect(writes).toEqual(['DELETE']);
  const list=await data<{id:number}[]>(await ctx.get('/tipo-clientes'),'lectura final');
  expect(list.some(t=>t.id===item.id)).toBe(false);
  console.log('QA_UX02_UNICO=PASS aceptada=1 escrituras=1 anchos='+tested);
  await page.screenshot({path:testInfo.outputPath('resultado.png')});
 } finally {await ctx.dispose();await auth.dispose();}
});
