import { expect, test, request as apiRequest } from '@playwright/test';
import type { Page, Locator } from '@playwright/test';
import { ensureSeedAdminTenantMembershipForCi } from './tenant-bootstrap';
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
 console.log('QA_UX03B3_LOGIN=PASS profile='+profile);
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
 console.log('QA_UX03B3_TENANT_GATE=PASS profile='+profile+' tenant=1');
}

test('UX03-B3 catálogos y método de pago: apertura y descarte real',async({page},testInfo)=>{
 test.setTimeout(360000);
 ensureSeedAdminTenantMembershipForCi('1');
 const auth=await apiRequest.newContext({baseURL:api});
 const a=await data<{token:string}>(await auth.post('/auth/login',{data:{nombreUsuario:'e2e_admin',password:process.env.PHASE7_ADMIN_PASSWORD},maxRedirects:0}),'login fixture');
 const ctx=await apiRequest.newContext({baseURL:api,extraHTTPHeaders:{Authorization:'Bearer '+a.token,'X-Empresa-Id':'1'}});
 try {
  const talla=await data<{id:number;nombre:string}>(await ctx.post('/tallas',{data:{nombre:'Talla UX03 QA',orden:1,descripcion:'Sintética'}}),'talla fixture');
  const metodo=await data<{id:number;nombre:string;codigo:string}>(await ctx.post('/metodos-pago',{data:{nombre:'Método UX03 QA',codigo:'UX03_QA',tipo:'Efectivo',activo:true,requiereReferencia:false,requiereBanco:false,permiteCambio:false,orden:30}}),'método sintético, sin cobros');
  await page.route('**/*',route=>{const u=new URL(route.request().url());return u.origin===front||u.origin===api||u.origin==='http://localhost:5005'||u.protocol==='blob:'||u.protocol==='data:'?route.continue():route.abort();});
  await login(page,'e2e_admin');
  const writes:string[]=[];
  page.on('request',r=>{const u=new URL(r.url());if([api,'http://localhost:5005'].includes(u.origin)&&['POST','PUT','PATCH','DELETE'].includes(r.method())&&u.pathname!=='/auth/renovar')writes.push(r.method()+' '+u.pathname);});
  const alerta=page.locator('.solqaryn-modal--s');
  const casos=[['/colores','Nuevo color','m'],['/tallas','Nuevo talla','m'],['/marcas','Nuevo marca','m'],['/modelos','Nuevo modelo','m'],['/metodos-pago','Nuevo método','l']] as const;
  async function rechazar(accion:Locator,editor:Locator,titulo:string,decision:string){
    await accion.click();await expect(alerta.getByRole('heading',{name:titulo,exact:true})).toBeVisible();
    await expect(alerta.getByRole('button',{name:decision,exact:true})).toBeFocused();
    expect(writes).toHaveLength(0);
    await alerta.getByRole('button',{name:decision,exact:true}).click();
    await expect(alerta).toHaveCount(0);await expect(accion).toBeFocused();
    expect(writes).toHaveLength(0);
  }
  async function abrir(accion:Locator,editor:Locator,editar=false){
    await accion.click();await expect(alerta.getByRole('heading',{name:editar?'Abrir edición':'Abrir formulario de alta',exact:true})).toBeVisible();
    await expect(editor).toHaveCount(0);
    await alerta.getByRole('button',{name:editar?'Editar':'Abrir formulario',exact:true}).click();
    await expect(editor).toBeVisible();expect(writes).toHaveLength(0);
  }
  async function descartar(editor:Locator,valor:string){
    const campo=editor.locator('input[formcontrolname=nombre]');
    await campo.fill(valor);
    const cancelar=editor.getByRole('button',{name:'Cancelar',exact:true});
    await rechazar(cancelar,editor,'Descartar cambios','Continuar editando');
    await expect(editor).toBeVisible();await expect(campo).toHaveValue(valor);
    await cancelar.click();await alerta.getByRole('button',{name:'Descartar cambios',exact:true}).click();
    await expect(editor).toHaveCount(0);expect(writes).toHaveLength(0);
  }
  for(const [ruta,label,tamano] of casos){
    await page.goto(ruta,{waitUntil:'domcontentloaded'});
    const accion=page.getByRole('button',{name:label,exact:true});
    const editor=page.locator('.solqaryn-modal--'+tamano).filter({has:page.locator('input[formcontrolname=nombre]')});
    await expect(accion).toBeEnabled();
    for(const ancho of [320,390,1280]){
      await page.setViewportSize({width:ancho,height:900});
      await rechazar(accion,editor,'Abrir formulario de alta','Volver');
      await expect(editor).toHaveCount(0);await abrir(accion,editor);await descartar(editor,'Borrador QA');
      console.log('QA_UX03B3_CATALOGO=PASS ruta='+ruta+' ancho='+ancho);
    }
  }
  for(const [ruta,registro,tamano] of [['/tallas',talla,'m'],['/metodos-pago',metodo,'l']] as const){
    await page.goto(ruta,{waitUntil:'domcontentloaded'});
    const fila=page.locator('tbody tr').filter({hasText:registro.nombre});
    const editar=fila.getByRole('button',{name:ruta==='/tallas'?'Editar '+registro.nombre:'Editar método',exact:true});
    const editor=page.locator('.solqaryn-modal--'+tamano).filter({has:page.locator('input[formcontrolname=nombre]')});
    await rechazar(editar,editor,'Abrir edición','Volver');await expect(editor).toHaveCount(0);
    await abrir(editar,editor,true);await expect(editor.locator('input[formcontrolname=nombre]')).toHaveValue(registro.nombre);
    await descartar(editor,'Borrador editado QA');
    expect((await data<{nombre:string}>(await ctx.get(ruta+'/'+registro.id),'lectura independiente')).nombre).toBe(registro.nombre);
    console.log('QA_UX03B3_EDICION=PASS ruta='+ruta);
  }
  await page.screenshot({path:testInfo.outputPath('resultado.png')});
 }finally{await ctx.dispose();await auth.dispose();}
});
