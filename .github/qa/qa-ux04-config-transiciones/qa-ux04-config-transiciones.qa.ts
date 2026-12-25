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
async function login(page:Page,user:string,empresa=1){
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
 console.log('QA_UX04H_LOGIN=PASS profile='+profile);
 const selector=page.locator('app-tenant-selector');
 await expect(selector).toBeVisible();
 await expect(selector.getByRole('heading',{name:'Selecciona tu empresa',exact:true})).toBeVisible();
 await expect(page.locator('app-cuentas-por-cobrar')).toHaveCount(0);
 await expect(page).toHaveURL(/\/login$/);
 await selector.getByLabel('ID de empresa',{exact:true}).fill(String(empresa));
 const tenantReply=pending(page,'/tenant-context/'+empresa);
 const permissionReply=pending(page,'/permisos/mis-permisos/empresa/'+empresa);
 await selector.getByRole('button',{name:'Entrar a la empresa',exact:true}).click();
 const tenantResponse=await tenantReply;
 const tenantHeaders=await tenantResponse.request().allHeaders();
 expect(tenantHeaders.authorization?.startsWith('Bearer ')===true).toBe(true);
 const tenant=await data<{empresaId:number;usuarioId:number;rolId:number;esAdministrador:boolean}>(tenantResponse,'browser tenant '+profile);
 expect(tenant.empresaId).toBe(empresa);
 expect(Number.isSafeInteger(tenant.usuarioId)&&tenant.usuarioId>0).toBe(true);
 expect(Number.isSafeInteger(tenant.rolId)&&tenant.rolId>0).toBe(true);
 expect(tenant.esAdministrador).toBe(user==='e2e_admin');
 const permsResponse=await permissionReply;
 const permsHeaders=await permsResponse.request().allHeaders();
 expect(permsHeaders.authorization?.startsWith('Bearer ')===true).toBe(true);
 expect(permsHeaders['x-empresa-id']).toBe(String(empresa));
 const perms=await data<{permisos:string[];esAdministrador:boolean}>(permsResponse,'browser grants '+profile);
 expect(perms.esAdministrador).toBe(user==='e2e_admin');
 expect(Array.isArray(perms.permisos)).toBe(true);

 await page.waitForURL(u=>u.origin===front&&u.pathname==='/dashboard',{timeout:30000,waitUntil:'domcontentloaded'});
 await expect(selector).toHaveCount(0);
 console.log('QA_UX04H_TENANT_GATE=PASS profile='+profile+' tenant=1');
}

// A platform administrator is distinct from a tenant administrator. Materialize
// only three exact platform permissions for the disposable local identity.
function otorgarPlataformaLocal() {
  const sql = `
    INSERT INTO Roles (Nombre,NombreNormalizado,Descripcion,EsSistema,EsAdministrador,Ambito,EmpresaId,Activo,Eliminado,FechaCreacion)
    VALUES ('UX04H QA plataforma','UX04H QA PLATAFORMA','Prueba local',0,0,2,NULL,1,0,UTC_TIMESTAMP());
    SET @rol=LAST_INSERT_ID();
    INSERT INTO RolPermisos (RolId,PermisoId)
    SELECT @rol,Id FROM Permisos WHERE Modulo=32 AND Accion IN (1,2,3,8,9) AND Ambito=2 AND Activo=1 AND Eliminado=0;
    INSERT INTO UsuarioRolesPlataforma (UsuarioId,RolId,Activa,FechaCreacion,FechaActualizacion)
    SELECT Id,@rol,1,UTC_TIMESTAMP(),UTC_TIMESTAMP() FROM Usuarios WHERE NombreUsuario='e2e_admin';
    SELECT COUNT(*) FROM RolPermisos WHERE RolId=@rol;`;
  const count=execFileSync('mysql',['--protocol=tcp','-h','127.0.0.1','-P','3306','-u','root','solqaryn_qa_route_audit','--batch','--skip-column-names','-e',sql],
    {env:{...process.env,MYSQL_PWD:'qa-local-fixture-only'},encoding:'utf8'}).trim();
  expect(count).toBe('5');
}

function sql(q:string){return execFileSync('mysql',['--protocol=tcp','-h','127.0.0.1','-P','3306','-u','root','solqaryn_qa_route_audit','--batch','--skip-column-names','-e',q],{env:{...process.env,MYSQL_PWD:'qa-local-fixture-only'},encoding:'utf8'}).trim();}
function response(p:Page,path:string,method:string){return p.waitForResponse(r=>r.request().method()===method&&match(new URL(r.url()),path),{timeout:45000});}
async function decision(p:Page,b:Locator,title:string,yes:string,accept:boolean,writes:string[]){
 const n=writes.length;await expect(b).toBeEnabled();await b.click();
 const modal=p.locator('app-alert-dialog');await expect(modal.getByRole('heading',{name:title,exact:true})).toBeVisible();
 expect(writes).toHaveLength(n);await modal.getByRole('button',{name:accept?yes:'Volver',exact:true}).click();await expect(modal).toHaveCount(0);
 if(!accept)expect(writes).toHaveLength(n);
}
async function ancho(p:Page,width:number){await p.setViewportSize({width,height:900});await expect.poll(()=>p.evaluate(()=>document.documentElement.scrollWidth-innerWidth)).toBeLessThanOrEqual(2);}
test('UX04H configuración: confirmación de correo, empresa, secuencia y suscripción',async({page,browser})=>{
 test.setTimeout(360000);
 ensureSeedAdminTenantMembershipForCi('1');otorgarPlataformaLocal();
 const auth=await apiRequest.newContext({baseURL:api});
 const a=await data<{token:string}>(await auth.post('/auth/login',{data:{nombreUsuario:'e2e_admin',password:process.env.PHASE7_ADMIN_PASSWORD},maxRedirects:0}),'login fixture');
 const ctx=await apiRequest.newContext({baseURL:api,extraHTTPHeaders:{Authorization:'Bearer '+a.token,'X-Empresa-Id':'1'}});
 const other=await apiRequest.newContext({baseURL:api,extraHTTPHeaders:{Authorization:'Bearer '+a.token,'X-Empresa-Id':'2'}});
 const second=await browser.newContext({baseURL:front});
 const label='UX04H-'+process.env.GITHUB_RUN_ID;expect(/^UX04H-\d+$/.test(label)).toBe(true);
 const writes:string[]=[];
 const guard=(p:Page)=>{p.on('request',r=>{const u=new URL(r.url());if(['POST','PUT','PATCH','DELETE'].includes(r.method())&&u.port==='5005'&&u.pathname!=='/auth/login')writes.push(r.method()+' '+u.pathname);});return p.route('**/*',r=>{const u=new URL(r.request().url());return [front,api,'http://localhost:5005'].includes(u.origin)||['blob:','data:'].includes(u.protocol)?r.continue():r.abort();});};
 try{
  const caps=await data<{ver:boolean;crear:boolean;editar:boolean;activar:boolean;desactivar:boolean}>(await ctx.get('/empresa-configuracion/plataforma/capacidades'),'autoridad global');
  expect(caps).toMatchObject({ver:true,crear:true,editar:true,activar:true,desactivar:true});
  const una=await data<{empresaId:number}>(await ctx.get('/tenant-context/1'),'empresa uno'),dos=await data<{empresaId:number}>(await other.get('/tenant-context/2'),'empresa dos');expect(una.empresaId).toBe(1);expect(dos.empresaId).toBe(2);
  const created=await data<{id:number;nombre:string;activa:boolean}>(await ctx.post('/empresas',{data:{nombre:label},maxRedirects:0}),'empresa descartable');
  expect(created.activa).toBe(true);expect([1,2]).not.toContain(created.id);
  expect(sql(`SELECT COUNT(*) FROM SecuenciasDocumento WHERE TipoDocumento='${label}';`)).toBe('0');
  sql(`INSERT INTO SecuenciasDocumento(EmpresaId,SucursalId,TipoDocumento,UltimoValor,Prefijo,LongitudNumero,Activa,FechaCreacion,FechaActualizacion) VALUES(1,NULL,'${label}',10,'QA-',6,1,UTC_TIMESTAMP(6),UTC_TIMESTAMP(6)),(2,NULL,'${label}',20,'QB-',6,1,UTC_TIMESTAMP(6),UTC_TIMESTAMP(6));`);
  await guard(page);await login(page,'e2e_admin');await page.goto('/configuracion');await ancho(page,320);
  const empresas=page.locator('app-empresa-administracion-card');
  const row=empresas.locator('tbody tr').filter({hasText:label});
  const des=row.getByRole('button',{name:'Desactivar empresa',exact:true});
  const ent='/empresas/'+created.id;
  const leerEmpresa=async()=>data<{id:number;activa:boolean}>(await ctx.get('/empresas/plataforma/'+created.id),'empresa');
  await decision(page,des,'Desactivar empresa','Desactivar',false,writes);expect((await leerEmpresa()).activa).toBe(true);
  const d=response(page,ent+'/desactivar','PATCH');await decision(page,des,'Desactivar empresa','Desactivar',true,writes);expect((await data<{activa:boolean}>(await d,'desactivar')).activa).toBe(false);
  const act=row.getByRole('button',{name:'Activar empresa',exact:true});
  await decision(page,act,'Activar empresa','Activar',false,writes);expect((await leerEmpresa()).activa).toBe(false);
  const u=response(page,ent+'/activar','PATCH');await decision(page,act,'Activar empresa','Activar',true,writes);expect((await data<{activa:boolean}>(await u,'activar')).activa).toBe(true);
  const sec=page.locator('app-secuencia-documento-card');await ancho(page,390);
  await sec.locator('input[formcontrolname="tipoDocumento"]').fill(label);
  await sec.getByRole('button',{name:'Consultar',exact:true}).click();
  const reserve=sec.getByRole('button',{name:'Reservar siguiente número',exact:true});
  await decision(page,reserve,'Confirmar reserva de número','Reservar número',false,writes);
  expect(sql(`SELECT CONCAT(EmpresaId,':',UltimoValor) FROM SecuenciasDocumento WHERE TipoDocumento='${label}' ORDER BY EmpresaId;`)).toBe('1:10\n2:20');
  const rr=response(page,'/secuencias-documento/siguiente','POST');await decision(page,reserve,'Confirmar reserva de número','Reservar número',true,writes);
  expect((await data<{valor:number;numero:string}>(await rr,'reserva')).valor).toBe(11);
  expect(sql(`SELECT CONCAT(EmpresaId,':',UltimoValor) FROM SecuenciasDocumento WHERE TipoDocumento='${label}' ORDER BY EmpresaId;`)).toBe('1:11\n2:20');
  const email=page.locator('app-email-empresarial-card');await ancho(page,1280);
  await email.getByLabel('Destinatario',{exact:true}).fill('qa@example.invalid');
  await email.getByLabel('Asunto',{exact:true}).fill(label);
  await email.getByLabel('Contenido HTML',{exact:true}).fill('<p>Fixture aislado</p>');
  await email.getByRole('region',{name:'Nuevo envío',exact:true}).getByLabel(/Correlation ID/).fill(label);
  const mail=email.getByRole('button',{name:'Registrar en cola',exact:true}),ep='/email-empresarial/tenants/1';
  const listMail=async()=>data<{items:unknown[];total:number}>(await ctx.get(ep,{params:{pagina:1,tamano:20,correlationId:label}}),'correo filtrado');
  expect((await listMail()).total).toBe(0);
  await decision(page,mail,'Confirmar registro de correo','Registrar correo',false,writes);expect((await listMail()).total).toBe(0);
  const responseMail=response(page,ep,'POST');await decision(page,mail,'Confirmar registro de correo','Registrar correo',true,writes);
  const registro=await data<{empresaId:number;mensajeId:string;destinatario:string}>(await responseMail,'registro durable local');
  expect(registro.empresaId).toBe(1);expect(registro.mensajeId).toBeTruthy();expect((await listMail()).total).toBe(1);
  const foreignMail=await data<{total:number}>(await other.get('/email-empresarial/tenants/2',{params:{pagina:1,tamano:20,correlationId:label}}),'empresa distinta');expect(foreignMail.total).toBe(0);
  // La empresa uno ya tiene la suscripción inicial de la matriz aislada; no se modifica.
  const firstPlan=await data<{id:number;planCodigo:string}>(await ctx.get('/saas/tenants/1/suscripcion'),'plan original');
  expect((await other.get('/saas/tenants/2/suscripcion',{maxRedirects:0})).status()).toBe(404);
  const p=await second.newPage();await guard(p);await login(p,'e2e_admin',2);await p.goto('/configuracion');await ancho(p,390);
  const subscription=p.locator('app-suscripcion-saas-card');await subscription.getByLabel('Código del plan',{exact:true}).fill(firstPlan.planCodigo);
  await subscription.getByLabel('Inicio',{exact:true}).fill('2026-12-23T10:00');
  const onboard=subscription.getByRole('button',{name:'Iniciar suscripción',exact:true});
  await decision(p,onboard,'Confirmar inicio de suscripción','Iniciar suscripción',false,writes);expect((await other.get('/saas/tenants/2/suscripcion',{maxRedirects:0})).status()).toBe(404);
  const ob=response(p,'/saas/tenants/2/onboarding','POST');await decision(p,onboard,'Confirmar inicio de suscripción','Iniciar suscripción',true,writes);
  const plan=await data<{id:number;planCodigo:string}>(await ob,'suscripción aislada');expect(plan.planCodigo).toBe(firstPlan.planCodigo);expect(plan.id).not.toBe(firstPlan.id);
  expect((await data<{id:number}>(await ctx.get('/saas/tenants/1/suscripcion'),'plan original')).id).toBe(firstPlan.id);
  expect((await data<{id:number}>(await other.get('/saas/tenants/2/suscripcion'),'plan nuevo')).id).toBe(plan.id);
 }finally{await Promise.all([ctx.dispose(),other.dispose(),auth.dispose(),second.close()]);}
});
