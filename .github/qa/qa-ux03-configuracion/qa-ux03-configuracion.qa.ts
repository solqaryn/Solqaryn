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
 console.log('QA_UX03_LOGIN=PASS profile='+profile);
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
 console.log('QA_UX03_TENANT_GATE=PASS profile='+profile+' tenant=1');
}

// A platform administrator is distinct from a tenant administrator. Materialize
// only two exact platform permissions for the disposable local identity.
function otorgarPlataformaLocal() {
  const sql = `
    INSERT INTO Roles (Nombre,NombreNormalizado,Descripcion,EsSistema,EsAdministrador,Ambito,EmpresaId,Activo,Eliminado,FechaCreacion)
    VALUES ('UX03 QA plataforma','UX03 QA PLATAFORMA','Prueba local',0,0,2,NULL,1,0,UTC_TIMESTAMP());
    SET @rol=LAST_INSERT_ID();
    INSERT INTO RolPermisos (RolId,PermisoId)
    SELECT @rol,Id FROM Permisos WHERE Modulo=32 AND Accion IN (1,3) AND Ambito=2 AND Activo=1 AND Eliminado=0;
    INSERT INTO UsuarioRolesPlataforma (UsuarioId,RolId,Activa,FechaCreacion,FechaActualizacion)
    SELECT Id,@rol,1,UTC_TIMESTAMP(),UTC_TIMESTAMP() FROM Usuarios WHERE NombreUsuario='e2e_admin';
    SELECT COUNT(*) FROM RolPermisos WHERE RolId=@rol;`;
  const count=execFileSync('mysql',['--protocol=tcp','-h','127.0.0.1','-P','3306','-u','root','solqaryn_qa_route_audit','--batch','--skip-column-names','-e',sql],
    {env:{...process.env,MYSQL_PWD:'qa-local-fixture-only'},encoding:'utf8'}).trim();
  expect(count).toBe('2');
}
test('UX03-A configuración, plantillas y perfil: rechazo sin escrituras y acuse real',async({page},testInfo)=>{
  test.setTimeout(360000);
  ensureSeedAdminTenantMembershipForCi('1');
  otorgarPlataformaLocal();
  const auth=await apiRequest.newContext({baseURL:api});
  const a=await data<{token:string}>(await auth.post('/auth/login',{data:{nombreUsuario:'e2e_admin',password:process.env.PHASE7_ADMIN_PASSWORD},maxRedirects:0}),'login fixture');
  const ctx=await apiRequest.newContext({baseURL:api,extraHTTPHeaders:{Authorization:'Bearer '+a.token,'X-Empresa-Id':'1'}});
  try {
    const capacidades=await data<{ver:boolean;editar:boolean}>(await ctx.get('/empresa-configuracion/plataforma/capacidades'),'autorización global separada');
    expect(capacidades).toMatchObject({ver:true,editar:true});
    // Do not make live third-party media/message requests from this browser.
    await page.route('**/*',route=>{
      const u=new URL(route.request().url());
      if(u.origin===front||u.origin===api||u.origin==='http://localhost:5005'||u.protocol==='blob:'||u.protocol==='data:')return route.continue();
      return route.abort();
    });
    await login(page,'e2e_admin');
    const writes:string[]=[];
    page.on('request',r=>{
      const u=new URL(r.url());
      if((u.origin===api||u.origin==='http://localhost:5005')&&['POST','PUT','PATCH','DELETE'].includes(r.method()))writes.push(r.method()+' '+u.pathname);
    });
    const dialog=page.locator('.solqaryn-modal--s');
    async function rechazo(b:Locator,decision='Continuar editando') {
      const antes=writes.length;
      await b.scrollIntoViewIfNeeded(); await b.click();
      await expect(dialog).toBeVisible();
      const boton=dialog.getByRole('button',{name:decision,exact:true});
      await expect(boton).toBeFocused();
      expect(writes.length).toBe(antes);
      await boton.click();
      await expect(dialog).toHaveCount(0);
      expect(writes.length).toBe(antes);
      await expect(b).toBeFocused();
    }
    async function confirmacion(b:Locator,method:string,path:string,decision='Guardar cambios') {
      const antes=writes.length;
      await b.click(); await expect(dialog).toBeVisible();
      expect(writes.length).toBe(antes);
      const response=page.waitForResponse(r=>r.request().method()===method&&match(new URL(r.url()),path));
      await dialog.getByRole('button',{name:decision,exact:true}).click();
      await data<object>(await response,'confirmación '+path);
      await expect(dialog).toHaveCount(0);
      expect(writes.slice(antes)).toEqual([method+' '+path]);
    }
    await page.goto('/configuracion',{waitUntil:'domcontentloaded'});
    const global=page.getByRole('button',{name:'Guardar configuración',exact:true});
    const tenant=page.locator('app-empresa-configuracion-tenant-card');
    const guardarEmpresa=tenant.getByRole('button',{name:'Guardar configuración de la empresa',exact:true});
    const nombreGlobal=page.locator('input[formcontrolname="nombreComercial"]');
    const nombreEmpresa=tenant.locator('input[formcontrolname="nombre"]');
    await expect(global).toBeEnabled(); await expect(guardarEmpresa).toBeEnabled();
    const original=await data<{nombreComercial:string}>(await ctx.get('/empresa-configuracion'),'lectura global');
    const originalEmpresa=await data<{nombre:string;version:number}>(await ctx.get('/empresa-configuracion/tenant/1'),'lectura empresarial');
    await nombreGlobal.fill('UX03 Plataforma QA');
    await nombreEmpresa.fill('UX03 Empresa QA');
    for(const width of [320,390,1280]){
      await page.setViewportSize({width,height:900});
      await rechazo(global); await rechazo(guardarEmpresa);
      expect((await data<{nombreComercial:string}>(await ctx.get('/empresa-configuracion'),'rechazo global')).nombreComercial).toBe(original.nombreComercial);
      expect((await data<{nombre:string;version:number}>(await ctx.get('/empresa-configuracion/tenant/1'),'rechazo empresa'))).toMatchObject(originalEmpresa);
      console.log('QA_UX03_CONFIG_RECHAZO=PASS ancho='+width);
    }
    // Select real image bytes but reject before any upload. The transport for
    // accepted media uses unit stubs; this run never contacts Cloudinary.
    const foto={name:'foto.png',mimeType:'image/png',buffer:Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVQIHWP4z8DwHwAFgAI/ScLbtAAAAABJRU5ErkJggg==','base64')};
    await page.locator('#logo-file').setInputFiles(foto);
    await rechazo(page.getByRole('button',{name:'Guardar logo',exact:true}));
    const antesLogo=writes.length;
    await tenant.locator('input[type=file]').setInputFiles(foto);
    await expect(dialog).toBeVisible();
    expect(writes.length).toBe(antesLogo);
    await dialog.getByRole('button',{name:'Continuar editando',exact:true}).click();
    await expect(dialog).toHaveCount(0); expect(writes.length).toBe(antesLogo);
    await confirmacion(global,'PUT','/empresa-configuracion');
    expect((await data<{nombreComercial:string}>(await ctx.get('/empresa-configuracion'),'acuse global')).nombreComercial).toBe('UX03 Plataforma QA');
    await confirmacion(guardarEmpresa,'PUT','/empresa-configuracion/tenant/1');
    expect((await data<{nombre:string;version:number}>(await ctx.get('/empresa-configuracion/tenant/1'),'acuse empresa')).nombre).toBe('UX03 Empresa QA');
    console.log('QA_UX03_CONFIG_UNICO=PASS');
    // Plantillas: no correo real, solo configuración. Recarga la versión
    // vigente antes de guardar el nuevo registro de ensayo.
    const plantillas=page.locator('app-empresa-configuracion-plantillas-tenant-card');
    await plantillas.getByRole('button',{name:'Recargar',exact:true}).click();
    const tipo=plantillas.locator('input[formcontrolname="tipoPlantilla"]');
    await expect(tipo).toBeEnabled();
    await tipo.fill('FACTURA'); await plantillas.locator('input[formcontrolname="asunto"]').fill('Asunto QA UX03');
    await plantillas.locator('textarea[formcontrolname="cuerpo"]').fill('Texto sintético QA UX03');
    const guardarPlantilla=plantillas.getByRole('button',{name:'Guardar plantilla',exact:true});
    await rechazo(guardarPlantilla,'Cancelar');
    await rechazo(plantillas.getByRole('button',{name:'Cancelar',exact:true}));
    await confirmacion(guardarPlantilla,'PUT','/empresa-configuracion/tenant/1/plantillas/FACTURA','Crear');
    const plantilla=await data<{plantillasCorreo:{tipoPlantilla:string;asunto:string}[]}>(await ctx.get('/empresa-configuracion/tenant/1'),'acuse plantilla');
    expect(plantilla.plantillasCorreo.some(p=>p.tipoPlantilla==='FACTURA'&&p.asunto==='Asunto QA UX03')).toBe(true);
    console.log('QA_UX03_PLANTILLA=PASS');
    await page.goto('/perfil',{waitUntil:'domcontentloaded'});
    const nombrePerfil=page.locator('input[formcontrolname="nombreCompleto"]');
    await expect(nombrePerfil).toBeEnabled();
    const originalPerfil=await data<{id:number;nombreCompleto:string}>(await ctx.get('/perfil'),'perfil antes');
    await nombrePerfil.fill('Persona QA UX03');
    const guardarPerfil=page.getByRole('button',{name:'Guardar cambios',exact:true});
    for(const width of [320,390,1280]){
      await page.setViewportSize({width,height:900}); await rechazo(guardarPerfil);
      expect((await data<{id:number;nombreCompleto:string}>(await ctx.get('/perfil'),'rechazo perfil'))).toMatchObject(originalPerfil);
      console.log('QA_UX03_PERFIL_RECHAZO=PASS ancho='+width);
    }
    await page.locator('app-perfil input[type=file]').setInputFiles(foto);
    await rechazo(page.getByRole('button',{name:'Guardar foto',exact:true}));
    await rechazo(page.getByRole('button',{name:'Cancelar selección',exact:true}));
    await confirmacion(guardarPerfil,'PUT','/perfil');
    await expect(page.getByText('Perfil actualizado y verificado correctamente.')).toBeVisible();
    expect((await data<{id:number;nombreCompleto:string}>(await ctx.get('/perfil'),'acuse perfil'))).toMatchObject({id:originalPerfil.id,nombreCompleto:'Persona QA UX03'});
    console.log('QA_UX03_PERFIL_UNICO=PASS');
    await page.goto('/descuentos/nuevo',{waitUntil:'domcontentloaded'});
    const nombre=page.locator('input[formcontrolname="nombre"]');
    await expect(nombre).toBeEnabled(); await nombre.fill('Borrador UX03');
    const cancelar=page.getByRole('button',{name:'Cancelar',exact:true});
    await rechazo(cancelar); await expect(nombre).toHaveValue('Borrador UX03');
    const antes=writes.length;
    await cancelar.click(); await dialog.getByRole('button',{name:'Descartar cambios',exact:true}).click();
    await expect(page).toHaveURL(/\/descuentos$/); expect(writes.length).toBe(antes);
    console.log('QA_UX03_DESCARTE=PASS');
    await page.screenshot({path:testInfo.outputPath('resultado.png')});
  }finally{await ctx.dispose();await auth.dispose();}
});
