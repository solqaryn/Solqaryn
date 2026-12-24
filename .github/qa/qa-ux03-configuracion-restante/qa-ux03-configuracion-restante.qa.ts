import { expect, test, request as apiRequest } from '@playwright/test';
import { execFileSync } from 'node:child_process';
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
 console.log('QA_UX03A2_LOGIN=PASS profile='+profile);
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
 console.log('QA_UX03A2_TENANT_GATE=PASS profile='+profile+' tenant=1');
}

// A platform administrator is distinct from a tenant administrator. Materialize
// only three exact platform permissions for the disposable local identity.
function otorgarPlataformaLocal() {
  const sql = `
    INSERT INTO Roles (Nombre,NombreNormalizado,Descripcion,EsSistema,EsAdministrador,Ambito,EmpresaId,Activo,Eliminado,FechaCreacion)
    VALUES ('UX03 B QA plataforma','UX03 B QA PLATAFORMA','Prueba local',0,0,2,NULL,1,0,UTC_TIMESTAMP());
    SET @rol=LAST_INSERT_ID();
    INSERT INTO RolPermisos (RolId,PermisoId)
    SELECT @rol,Id FROM Permisos WHERE Modulo=32 AND Accion IN (1,2,3) AND Ambito=2 AND Activo=1 AND Eliminado=0;
    INSERT INTO UsuarioRolesPlataforma (UsuarioId,RolId,Activa,FechaCreacion,FechaActualizacion)
    SELECT Id,@rol,1,UTC_TIMESTAMP(),UTC_TIMESTAMP() FROM Usuarios WHERE NombreUsuario='e2e_admin';
    SELECT COUNT(*) FROM RolPermisos WHERE RolId=@rol;`;
  const count=execFileSync('mysql',['--protocol=tcp','-h','127.0.0.1','-P','3306','-u','root','solqaryn_qa_route_audit','--batch','--skip-column-names','-e',sql],
    {env:{...process.env,MYSQL_PWD:'qa-local-fixture-only'},encoding:'utf8'}).trim();
  expect(count).toBe('3');
}
test('UX03-A2 publicación, automatización y empresas: confirmar y rechazar',async({page},testInfo)=>{
  test.setTimeout(360000);
  ensureSeedAdminTenantMembershipForCi('1'); otorgarPlataformaLocal();
  const auth=await apiRequest.newContext({baseURL:api});
  const a=await data<{token:string}>(await auth.post('/auth/login',{data:{nombreUsuario:'e2e_admin',password:process.env.PHASE7_ADMIN_PASSWORD},maxRedirects:0}),'login fixture');
  const ctx=await apiRequest.newContext({baseURL:api,extraHTTPHeaders:{Authorization:'Bearer '+a.token,'X-Empresa-Id':'1'}});
  try{
    const caps=await data<{ver:boolean;crear:boolean;editar:boolean;activar:boolean;desactivar:boolean}>(await ctx.get('/empresa-configuracion/plataforma/capacidades'),'autoridad global');
    expect(caps).toMatchObject({ver:true,crear:true,editar:true,activar:false,desactivar:false});
    await page.route('**/*',route=>{const u=new URL(route.request().url());return u.origin===front||u.origin===api||u.origin==='http://localhost:5005'||u.protocol==='blob:'||u.protocol==='data:'?route.continue():route.abort();});
    await login(page,'e2e_admin');
    const writes:string[]=[];
    page.on('request',r=>{const u=new URL(r.url());if([api,'http://localhost:5005'].includes(u.origin)&&['POST','PUT','PATCH','DELETE'].includes(r.method()))writes.push(r.method()+' '+u.pathname);});
    const dialog=page.locator('.solqaryn-modal--s');
    async function rechazo(b:Locator,decision='Continuar editando'){
      const antes=writes.length;await b.scrollIntoViewIfNeeded();await b.click();await expect(dialog).toBeVisible();
      const cancelar=dialog.getByRole('button',{name:decision,exact:true});await expect(cancelar).toBeFocused();
      expect(writes.length).toBe(antes);await cancelar.click();await expect(dialog).toHaveCount(0);
      expect(writes.length).toBe(antes);await expect(b).toBeFocused();
    }
    async function aceptar(b:Locator,decision:string,method?:string,path?:string){
      const antes=writes.length;await b.click();await expect(dialog).toBeVisible();expect(writes.length).toBe(antes);
      const response=method&&path?page.waitForResponse(r=>r.request().method()===method&&match(new URL(r.url()),path)):null;
      await dialog.getByRole('button',{name:decision,exact:true}).click();
      if(response){await data<object>(await response,'operación confirmada');expect(writes.slice(antes)).toEqual([method+' '+path]);}
      else expect(writes.length).toBe(antes);
      await expect(dialog).toHaveCount(0);
    }
    await page.goto('/configuracion',{waitUntil:'domcontentloaded'});
    const pub=page.locator('app-tienda-publicacion-card');
    const auto=page.locator('app-automatizacion-configuracion-card');
    const empresas=page.locator('app-empresa-administracion-card');
    const guardarPub=pub.getByRole('button',{name:'Guardar registro',exact:true});
    const guardarAuto=auto.getByRole('button',{name:'Guardar automatización',exact:true});
    const nueva=empresas.getByRole('button',{name:'Nueva empresa',exact:true});
    await expect(guardarPub).toBeEnabled();await expect(guardarAuto).toBeEnabled();await expect(nueva).toBeEnabled();
    const endpoint='/empresa-configuracion/tenant/1/tienda-publicada';
    const original=await data<{slug:string;publicada:boolean;version:string|null}>(await ctx.get(endpoint),'registro anterior');
    const originalAuto=await data<{limiteSugerencias:number}>(await ctx.get('/automatizaciones/configuracion'),'automatización anterior');
    const nombre='Empresa QA UX03 A2';
    await pub.locator('input[name=slug]').fill('ux03-a2-qa');
    // Reserved example.com is a synthetic name only. The test rejects verify
    // before any request, and never uses external DNS, HTTPS or a real company.
    await pub.locator('input[name=dominio]').fill('qa-ux03.example.com');
    await expect(pub.locator('input[name=publicada]')).not.toBeChecked();
    const limite=originalAuto.limiteSugerencias===25?26:25;
    await auto.locator('input[formcontrolname=limiteSugerencias]').fill(String(limite));
    for(const width of [320,390,1280]){
      await page.setViewportSize({width,height:900});
      await rechazo(guardarPub);await rechazo(guardarAuto);await rechazo(nueva,'Volver');
      await expect(empresas.getByRole('form',{name:'Formulario de empresa'})).toHaveCount(0);
      expect((await data<{slug:string;publicada:boolean;version:string|null}>(await ctx.get(endpoint),'rechazo publicación'))).toMatchObject(original);
      expect((await data<{limiteSugerencias:number}>(await ctx.get('/automatizaciones/configuracion'),'rechazo automatización')).limiteSugerencias).toBe(originalAuto.limiteSugerencias);
      console.log('QA_UX03A2_RECHAZO=PASS ancho='+width);
    }
    await aceptar(guardarPub,'Guardar cambios','PUT',endpoint);
    const actual=await data<{slug:string;publicada:boolean;estadoDominio:string}>(await ctx.get(endpoint),'lectura publicación');
    expect(actual).toMatchObject({slug:'ux03-a2-qa',publicada:false,estadoDominio:'pendiente'});
    await rechazo(pub.getByRole('button',{name:'Verificar dominio guardado',exact:true}));
    // Clear the synthetic domain, keeping the publication disabled.
    await pub.locator('input[name=dominio]').fill('');
    await aceptar(guardarPub,'Guardar cambios','PUT',endpoint);
    expect((await data<{publicada:boolean;dominioPropio:string|null}>(await ctx.get(endpoint),'conciliación publicación')).dominioPropio).toBeNull();
    console.log('QA_UX03A2_PUBLICACION=PASS verificacion_rechazada=1');
    await aceptar(guardarAuto,'Guardar cambios','PUT','/automatizaciones/configuracion');
    expect((await data<{limiteSugerencias:number}>(await ctx.get('/automatizaciones/configuracion'),'lectura automatización')).limiteSugerencias).toBe(limite);
    console.log('QA_UX03A2_AUTOMATIZACION=PASS');
    await aceptar(nueva,'Abrir formulario');
    const form=empresas.getByRole('form',{name:'Formulario de empresa'});
    await expect(form).toBeVisible();await form.locator('input').fill(nombre);
    await rechazo(form.getByRole('button',{name:'Crear empresa',exact:true}),'Cancelar');
    await rechazo(form.getByRole('button',{name:'Cancelar',exact:true}));
    await expect(form.locator('input')).toHaveValue(nombre);
    await aceptar(form.getByRole('button',{name:'Crear empresa',exact:true}),'Crear','POST','/empresas');
    const rows=await data<{id:number;nombre:string}[]>(await ctx.get('/empresas/plataforma'),'directorio tras alta');
    const fila=rows.find(row=>row.nombre===nombre);expect(fila?.id).toBeGreaterThan(0);
    const tr=empresas.locator('tbody tr').filter({hasText:nombre});
    const editar=tr.getByRole('button',{name:'Editar empresa',exact:true});
    await rechazo(editar,'Volver');await aceptar(editar,'Editar');
    await form.locator('input').fill(nombre+' editada');
    await rechazo(form.getByRole('button',{name:'Guardar cambios',exact:true}));
    await aceptar(form.getByRole('button',{name:'Guardar cambios',exact:true}),'Guardar cambios','PUT','/empresas/'+fila!.id);
    expect((await data<{id:number;nombre:string}>(await ctx.get('/empresas/plataforma/'+fila!.id),'lectura tras edición')).nombre).toBe(nombre+' editada');
    await expect(empresas.getByText(nombre+' editada',{exact:true})).toBeVisible();
    console.log('QA_UX03A2_EMPRESAS=PASS');
    await page.screenshot({path:testInfo.outputPath('resultado.png')});
  }finally{await ctx.dispose();await auth.dispose();}
});
