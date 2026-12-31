import { expect, test, request as apiRequest } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import type { Page, Locator } from '@playwright/test';
import { ensureSeedAdminTenantMembershipForCi } from './tenant-bootstrap';
const api='http://127.0.0.1:5005',front='http://127.0.0.1:4200';
if(process.env.CI!=='true'||process.env.GITHUB_REPOSITORY!=='solqaryn/Solqaryn'||process.env.GITHUB_REF!=='refs/heads/qa'||process.env.GITHUB_RUN_ATTEMPT!=='1'||process.env.E2E_TENANT_ID!=='1'||process.env.PHASE7_API_URL!==api||process.env.PLAYWRIGHT_TEST_BASE_URL!==front||!/^Server=127\.0\.0\.1;Port=3306;Database=solqaryn_qa_route_audit;User=root;Password=[^;]+;SslMode=Required;$/.test(process.env.ConnectionStrings__DefaultConnection||''))throw Error('QA local only');
type Envelope<T>={success:boolean;data:T};
function match(u:URL,path:string){return u.protocol==='http:'&&['127.0.0.1','localhost'].includes(u.hostname)&&u.port==='5005'&&u.pathname===path&&!u.username&&!u.password;}
async function data<T>(r:{ok():boolean;status():number;json():Promise<unknown>},stage:string){
 const j=await r.json().catch(()=>({})) as Envelope<T>&{message?:string;title?:string;detail?:string;code?:string};
 expect(r.ok(),stage+' HTTP '+r.status()+': '+String(j.message??j.detail??j.title??j.code??'sin detalle JSON').slice(0,180)).toBe(true);expect(j.success,stage).toBe(true);expect(j.data).not.toBeNull();return j.data;
}
function pending(page:Page,path:string){return page.waitForResponse(r=>r.request().method()==='GET'&&match(new URL(r.url()),path),{timeout:45000});}
async function login(page:Page,user:string,empresa?:number){
 await page.goto('/login',{waitUntil:'domcontentloaded'});
 await expect.poll(()=>page.evaluate(()=>localStorage.getItem('solqaryn_empresa_solicitada_id'))).toBeNull();
 const form=page.locator('app-login form').filter({has:page.locator('input[formcontrolname="nombreUsuario"]')});
 await expect(form).toBeVisible();
 await form.locator('input[formcontrolname="nombreUsuario"]').fill(user);
 await form.locator('input[formcontrolname="password"]').fill(process.env.PHASE7_ADMIN_PASSWORD!);
 const reply=page.waitForResponse(r=>r.request().method()==='POST'&&match(new URL(r.url()),'/auth/login'),{timeout:45000});
 const tenantReply=empresa ? pending(page,'/tenant-context/'+empresa) : null;
 const permissionReply=empresa ? pending(page,'/permisos/mis-permisos/empresa/'+empresa) : null;
 await form.locator('button[type="submit"]').click();
 const authenticated=await data<{token:string}>(await reply,'browser login');
 expect(typeof authenticated.token==='string'&&authenticated.token.length>0).toBe(true);
 if(empresa && tenantReply && permissionReply){
   const tenantResponse=await tenantReply;
   expect((await tenantResponse.request().allHeaders()).authorization?.startsWith('Bearer ')).toBe(true);
   const tenant=await data<{empresaId:number;usuarioId:number;rolId:number;esAdministrador:boolean}>(tenantResponse,'browser tenant');
   expect(tenant.empresaId).toBe(empresa);expect(tenant.usuarioId).toBeGreaterThan(0);expect(tenant.rolId).toBeGreaterThan(0);expect(tenant.esAdministrador).toBe(true);
   const permsResponse=await permissionReply;
   const headers=await permsResponse.request().allHeaders();expect(headers.authorization?.startsWith('Bearer ')).toBe(true);expect(headers['x-empresa-id']).toBe(String(empresa));
   const perms=await data<{permisos:string[];esAdministrador:boolean}>(permsResponse,'browser grants');
   expect(perms.esAdministrador).toBe(true);expect(Array.isArray(perms.permisos)&&perms.permisos.length>0).toBe(true);
   await page.waitForURL(u=>u.origin===front&&u.pathname==='/dashboard',{timeout:45000,waitUntil:'domcontentloaded'});
 }else{
   await page.waitForURL(u=>u.origin===front&&u.pathname==='/plataforma',{timeout:45000,waitUntil:'domcontentloaded'});
 }
 await expect(page.locator('app-tenant-selector')).toHaveCount(0);
 console.log('QA_UX04H_DIRECT_LOGIN=PASS scope='+ (empresa?'empresa':'plataforma'));
}

function sql(q:string){return execFileSync('mysql',['--protocol=tcp','-h','127.0.0.1','-P','3306','-u','root','solqaryn_qa_route_audit','--batch','--skip-column-names','-e',q],{env:{...process.env,MYSQL_PWD:'qa-local-fixture-only'},encoding:'utf8'}).trim();}
function response(p:Page,path:string,method:string){return p.waitForResponse(r=>r.request().method()===method&&match(new URL(r.url()),path),{timeout:45000});}
async function decision(p:Page,b:Locator,title:string,yes:string,accept:boolean,writes:string[],no='Volver'){
 const n=writes.length;await expect(b).toBeEnabled();await b.click();
 const modal=p.locator('app-alert-dialog');await expect(modal.getByRole('heading',{name:title,exact:true})).toBeVisible();
 expect(writes).toHaveLength(n);await modal.getByRole('button',{name:accept?yes:no,exact:true}).click();await expect(modal.getByRole('heading',{name:title,exact:true})).toHaveCount(0);
 if(!accept){await expect(modal).toHaveCount(0);expect(writes).toHaveLength(n);}
}
async function ancho(p:Page,width:number){await p.setViewportSize({width,height:900});await expect.poll(()=>p.evaluate(()=>document.documentElement.scrollWidth-innerWidth)).toBeLessThanOrEqual(2);}
test('UX04H configuración: confirmación de correo, empresa, secuencia y suscripción',async({page,browser})=>{
 test.setTimeout(360000);
 ensureSeedAdminTenantMembershipForCi('1');ensureSeedAdminTenantMembershipForCi('2');
 const auth=await apiRequest.newContext({baseURL:api});
 const iniciar=async(nombreUsuario:string,accesoDirecto=false)=>data<{token:string;sesionPlataforma?:boolean;empresaEntradaId?:number|null}>(await auth.post('/auth/login',{data:{nombreUsuario,password:process.env.PHASE7_ADMIN_PASSWORD,accesoDirecto},maxRedirects:0}),'login fixture');
 const a=await iniciar(process.env.PHASE7_ADMIN_USERNAME!);
 const global=await iniciar(process.env.SeedAdmin__Username!,true);
 expect(global.sesionPlataforma).toBe(true);expect(global.empresaEntradaId??null).toBeNull();
 const plat=await apiRequest.newContext({baseURL:api,extraHTTPHeaders:{Authorization:'Bearer '+global.token}});
 const clienteBrowser=process.env.PHASE7_BROWSER_ADMIN_USERNAME!;
 const ctx=await apiRequest.newContext({baseURL:api,extraHTTPHeaders:{Authorization:'Bearer '+a.token,'X-Empresa-Id':'1'}});
 const other=await apiRequest.newContext({baseURL:api,extraHTTPHeaders:{Authorization:'Bearer '+a.token,'X-Empresa-Id':'2'}});
 const second=await browser.newContext({baseURL:front});
 const third=await browser.newContext({baseURL:front});
 const label='UX04H-'+process.env.GITHUB_RUN_ID;expect(/^UX04H-\d+$/.test(label)).toBe(true);
 const writes:string[]=[];
 let restoreRevision: (()=>void)|undefined;
 const guard=(p:Page)=>{p.on('request',r=>{const u=new URL(r.url());if(['POST','PUT','PATCH','DELETE'].includes(r.method())&&u.port==='5005'&&u.pathname!=='/auth/login')writes.push(r.method()+' '+u.pathname);});return p.route('**/*',r=>{const u=new URL(r.request().url());return [front,api,'http://localhost:5005'].includes(u.origin)||['blob:','data:'].includes(u.protocol)?r.continue():r.abort();});};
 try{
  const caps=await data<{ver:boolean;crear:boolean;editar:boolean;activar:boolean;desactivar:boolean}>(await plat.get('/empresa-configuracion/plataforma/capacidades'),'autoridad global');
  expect(caps).toMatchObject({ver:true,crear:true,editar:true,activar:true,desactivar:true});
  const una=await data<{empresaId:number}>(await ctx.get('/tenant-context/1'),'empresa uno'),dos=await data<{empresaId:number}>(await other.get('/tenant-context/2'),'empresa dos');expect(una.empresaId).toBe(1);expect(dos.empresaId).toBe(2);
  const created=await data<{id:number;nombre:string;activa:boolean}>(await plat.post('/empresas',{data:{nombre:label},maxRedirects:0}),'empresa descartable');
  expect(created.activa).toBe(true);expect([1,2]).not.toContain(created.id);
  expect(sql(`SELECT COUNT(*) FROM SecuenciasDocumento WHERE TipoDocumento='${label}';`)).toBe('0');
  sql(`INSERT INTO SecuenciasDocumento(EmpresaId,SucursalId,TipoDocumento,UltimoValor,Prefijo,LongitudNumero,Activa,FechaCreacion,FechaActualizacion) VALUES(1,NULL,'${label}',10,'QA-',6,1,UTC_TIMESTAMP(6),UTC_TIMESTAMP(6)),(2,NULL,'${label}',20,'QB-',6,1,UTC_TIMESTAMP(6),UTC_TIMESTAMP(6));`);
  await guard(page);await login(page,process.env.SeedAdmin__Username!);await ancho(page,320);
  await page.getByRole('button',{name:'Empresas y módulos',exact:true}).click();
  await page.getByRole('button',{name:'Gestionar empresas',exact:true}).click();
  const empresas=page.locator('app-empresa-administracion-card');
  const row=empresas.locator('tbody tr').filter({hasText:label});
  const des=row.getByRole('switch',{name:'Desactivar empresa',exact:true});
  const ent='/empresas/'+created.id;
  const leerEmpresa=async()=>data<{id:number;activa:boolean}>(await plat.get('/empresas/plataforma/'+created.id),'empresa');
  await decision(page,des,'Desactivar empresa','Desactivar',false,writes);expect((await leerEmpresa()).activa).toBe(true);
  const d=response(page,ent+'/desactivar','PATCH');await decision(page,des,'Desactivar empresa','Desactivar',true,writes);expect((await data<{activa:boolean}>(await d,'desactivar')).activa).toBe(false);
  await expect(page.locator('app-alert-dialog').getByRole('heading',{name:'Estado actualizado'})).toBeVisible();await page.locator('app-alert-dialog').getByRole('button',{name:'Aceptar',exact:true}).click();
  const act=row.getByRole('switch',{name:'Activar empresa',exact:true});
  await decision(page,act,'Activar empresa','Activar',false,writes);expect((await leerEmpresa()).activa).toBe(false);
  const u=response(page,ent+'/activar','PATCH');await decision(page,act,'Activar empresa','Activar',true,writes);expect((await data<{activa:boolean}>(await u,'activar')).activa).toBe(true);
  await expect(page.locator('app-alert-dialog').getByRole('heading',{name:'Estado actualizado'})).toBeVisible();await page.locator('app-alert-dialog').getByRole('button',{name:'Aceptar',exact:true}).click();
  await page.getByRole('dialog',{name:'Gestionar empresas',exact:true}).getByRole('button',{name:'Cerrar',exact:true}).click();
  await page.getByRole('dialog',{name:'Empresas y módulos',exact:true}).getByRole('button',{name:'Cerrar',exact:true}).click();
  // Sólo en la base del runner descartable: verificar guardado independiente y
  // que el login principal consume la identidad persistida, nunca el borrador.
  type ConfigGlobal={eslogan?:string;piePaginaTexto?:string;revision?:string};
  const anteriorCfg=await data<ConfigGlobal>(await plat.get('/empresa-configuracion'),'configuración global original');
  const nuevoEslogan=label+' slogan',nuevoPie=label+' pie';
  await page.goto('/plataforma/configuracion');await ancho(page,1280);
  const general=page.locator('[data-config-card="general"]');
  await general.click();
  const campoEslogan=page.locator('input[formcontrolname="eslogan"]');
  await expect(campoEslogan).toHaveValue(anteriorCfg.eslogan??'');
  await campoEslogan.fill(nuevoEslogan);
  await page.getByRole('button',{name:'Volver a configuración',exact:true}).click();
  await page.locator('[data-config-card="textos"]').click();
  await page.locator('textarea[formcontrolname="piePaginaTexto"]').fill(nuevoPie);
  const guardarTexto=page.getByRole('button',{name:'Guardar textos',exact:true});
  const rt=response(page,'/empresa-configuracion','PUT');
  await decision(page,guardarTexto,'Confirmar cambios','Guardar cambios',true,writes);
  const textoR=await rt;const textoDto=textoR.request().postDataJSON();
  expect(textoDto.seccion).toBe('textos');expect(textoDto.eslogan??'').toBe(anteriorCfg.eslogan??'');
  await data<ConfigGlobal>(textoR,'guardar únicamente textos');
  await expect(page.locator('app-alert-dialog').getByRole('heading',{name:'Configuración guardada',exact:true})).toBeVisible();
  await page.locator('app-alert-dialog').getByRole('button',{name:'Aceptar',exact:true}).click();
  const soloTexto=await data<ConfigGlobal>(await plat.get('/empresa-configuracion'),'estado persistido de textos');
  expect(soloTexto.eslogan??'').toBe(anteriorCfg.eslogan??'');expect(soloTexto.piePaginaTexto).toBe(nuevoPie);
  await page.getByRole('button',{name:'Volver a configuración',exact:true}).click();await general.click();
  await expect(campoEslogan).toHaveValue(nuevoEslogan);
  const loginContext=await browser.newContext({baseURL:front,viewport:{width:1440,height:900}});
  try {
    const visual=await loginContext.newPage();await guard(visual);await visual.goto('/login');
    await expect(visual.locator('app-login form')).toBeVisible();
    await expect(visual.locator('.login-intro')).toBeVisible();
    expect((await data<ConfigGlobal>(await auth.get('/empresa-configuracion/publica'),'identidad pública antes de guardar')).eslogan??'').toBe(anteriorCfg.eslogan??'');
    await expect(visual.locator('.login-intro')).not.toContainText(nuevoEslogan);
    const rg=response(page,'/empresa-configuracion','PUT');
    await decision(page,page.getByRole('button',{name:'Guardar general',exact:true}),'Confirmar cambios','Guardar cambios',true,writes);
    const generalR=await rg;expect(generalR.request().postDataJSON().seccion).toBe('general');await data<ConfigGlobal>(generalR,'guardar general');
    await expect(page.locator('app-alert-dialog').getByRole('heading',{name:'Configuración guardada',exact:true})).toBeVisible();await page.locator('app-alert-dialog').getByRole('button',{name:'Aceptar',exact:true}).click();
    const persistida=await data<ConfigGlobal>(await plat.get('/empresa-configuracion'),'general persistido');
    expect(persistida.eslogan).toBe(nuevoEslogan);expect(persistida.piePaginaTexto).toBe(nuevoPie);
    await visual.reload();await expect(visual.locator('.login-intro .intro-eyebrow')).toHaveText(nuevoEslogan);
    console.log('QA_CONFIG_PREMIUM_SAVE_INDEPENDIENTE_LOGIN=PASS');
  } finally {await loginContext.close();}
  await page.goto('/plataforma');
  const p=await second.newPage();await guard(p);await login(p,clienteBrowser,1);await p.goto('/configuracion');await ancho(p,390);
  await p.locator('[data-config-card="numeraciones"]').click();
  const sec=p.locator('app-secuencia-documento-card');
  await sec.locator('input[formcontrolname="tipoDocumento"]').fill(label);
  await sec.getByRole('button',{name:'Consultar',exact:true}).click();
  const reserve=sec.getByRole('button',{name:'Reservar siguiente número',exact:true});
  await decision(p,reserve,'Confirmar reserva de número','Reservar número',false,writes);
  expect(sql(`SELECT CONCAT(EmpresaId,':',UltimoValor) FROM SecuenciasDocumento WHERE TipoDocumento='${label}' ORDER BY EmpresaId;`)).toBe('1:10\n2:20');
  const rr=response(p,'/secuencias-documento/siguiente','POST');await decision(p,reserve,'Confirmar reserva de número','Reservar número',true,writes);
  expect((await data<{valor:number;numero:string}>(await rr,'reserva')).valor).toBe(11);
  expect(sql(`SELECT CONCAT(EmpresaId,':',UltimoValor) FROM SecuenciasDocumento WHERE TipoDocumento='${label}' ORDER BY EmpresaId;`)).toBe('1:11\n2:20');
  await p.getByRole('button',{name:'Volver a configuración',exact:true}).click();
  await p.locator('[data-config-card="correo"]').click();
  const email=p.locator('app-email-empresarial-card');await ancho(p,1280);
  await email.getByLabel('Destinatario',{exact:true}).fill('qa@example.invalid');
  await email.getByLabel('Asunto',{exact:true}).fill(label);
  await email.getByLabel('Contenido HTML',{exact:true}).fill('<p>Fixture aislado</p>');
  await email.getByRole('region',{name:'Nuevo envío',exact:true}).getByLabel(/Correlation ID/).fill(label);
  const mail=email.getByRole('button',{name:'Registrar en cola',exact:true}),ep='/email-empresarial/tenants/1';
  const listMail=async()=>data<{items:unknown[];total:number}>(await ctx.get(ep,{params:{pagina:1,tamano:20,correlationId:label}}),'correo filtrado');
  expect((await listMail()).total).toBe(0);
  await decision(p,mail,'Confirmar registro de correo','Registrar correo',false,writes);expect((await listMail()).total).toBe(0);
  const responseMail=response(p,ep,'POST');await decision(p,mail,'Confirmar registro de correo','Registrar correo',true,writes);
  const registro=await data<{empresaId:number;mensajeId:string;destinatario:string}>(await responseMail,'registro durable local');
  expect(registro.empresaId).toBe(1);expect(registro.mensajeId).toBeTruthy();expect((await listMail()).total).toBe(1);
  const foreignMail=await data<{total:number}>(await other.get('/email-empresarial/tenants/2',{params:{pagina:1,tamano:20,correlationId:label}}),'empresa distinta');expect(foreignMail.total).toBe(0);
  // La empresa no contrata un plan por sí misma. Plataforma asigna; ambos
  // administradores empresariales conservan consulta de su propia suscripción.
  type Plan={id:number;codigo:string;nombre:string;activo:boolean;modulos:string[]};
  type Suscripcion={id:number;planCodigo:string};
  const firstPlan=await data<Suscripcion>(await ctx.get('/saas/tenants/1/suscripcion'),'plan original A');
  const secondPlan=await data<Suscripcion>(await other.get('/saas/tenants/2/suscripcion'),'plan original B');
  const planes=await data<Plan[]>(await plat.get('/saas/plataforma/planes'),'planes globales');
  const original=planes.find(plan=>plan.codigo===firstPlan.planCodigo);
  expect(original).toBeTruthy();
  // El catálogo vigente incluye Activos Fijos, excluido expresamente del seed
  // de grants de revisión. Primero comprobar denegación y ausencia de efectos.
  expect(original!.modulos).toContain('ACTIVOSFIJOS');
  const planBody={id:0,codigo:label,nombre:label,activo:true,modulos:original!.modulos};
  const denied=await plat.post('/saas/plataforma/planes',{data:planBody});
  expect(denied.status(),'plan sin autoridad explícita').toBe(403);
  expect((await data<Plan[]>(await plat.get('/saas/plataforma/planes'),'planes tras rechazo')).some(p=>p.codigo===label)).toBe(false);
  expect(process.env.SeedAdmin__Username).toBe('qa_platform_master');
  const role=sql("SELECT r.Id FROM Roles r JOIN UsuarioRolesPlataforma a ON a.RolId=r.Id AND a.Activa=1 JOIN Usuarios u ON u.Id=a.UsuarioId WHERE u.NombreUsuario='qa_platform_master' AND r.Ambito=2 AND r.EmpresaId IS NULL AND r.EsSistema=1 AND r.EsAdministrador=1 AND r.Activo=1 AND r.Eliminado=0");
  expect(role).toMatch(/^[1-9][0-9]*$/);
  const missing=sql("SELECT GROUP_CONCAT(p.Id ORDER BY p.Id) FROM Permisos p WHERE p.Modulo=38 AND p.Ambito=1 AND p.Activo=1 AND p.Eliminado=0 AND p.Codigo LIKE 'ACTIVOSFIJOS.%' AND NOT EXISTS(SELECT 1 FROM RolPermisosRevisionPlataforma rp WHERE rp.RolPlataformaId="+role+" AND rp.PermisoEmpresaId=p.Id)");
  expect(missing).toMatch(/^[1-9][0-9]*(,[1-9][0-9]*)*$/);
  expect(sql("SELECT COUNT(*) FROM RolPermisosRevisionPlataforma WHERE RolPlataformaId="+role+" AND PermisoEmpresaId IN ("+missing+")")).toBe('0');
  // Grant explícito únicamente de los permisos faltantes de ese módulo, en
  // el MySQL efímero protegido por la barrera CI; no modifica código ni QA real.
  restoreRevision=()=>{
    sql("DELETE FROM RolPermisosRevisionPlataforma WHERE RolPlataformaId="+role+" AND PermisoEmpresaId IN ("+missing+")");
    expect(sql("SELECT COUNT(*) FROM RolPermisosRevisionPlataforma WHERE RolPlataformaId="+role+" AND PermisoEmpresaId IN ("+missing+")")).toBe('0');
    console.log('QA_UX04H_LOCAL_REVISION_REVOKED=PASS');
  };
  sql("INSERT INTO RolPermisosRevisionPlataforma(RolPlataformaId,PermisoEmpresaId,AmbitoRol,AmbitoPermiso) SELECT "+role+",p.Id,2,1 FROM Permisos p WHERE p.Id IN ("+missing+") AND p.Modulo=38 AND p.Ambito=1 AND p.Activo=1 AND p.Eliminado=0");
  expect(sql("SELECT COUNT(*) FROM RolPermisosRevisionPlataforma WHERE RolPlataformaId="+role+" AND PermisoEmpresaId IN ("+missing+")")).toBe(String(missing.split(',').length));
  const plan=await data<Plan>(await plat.post('/saas/plataforma/planes',{data:planBody}),'plan QA nuevo con autoridad explícita');
  console.log('QA_UX04H_PLAN_AUTHORITY=PASS negative=403 positive=200 grants='+missing.split(',').length);
  expect(plan.id).not.toBe(original!.id);
  const planPath='/saas/plataforma/empresas/2/plan';
  expect((await ctx.put(planPath,{data:{planId:plan.id}})).status()).toBe(403);
  const empresasGlobales=await data<{id:number;nombre:string}[]>(await plat.get('/empresas/plataforma'),'empresas QA');
  const b=empresasGlobales.find(e=>e.id===2);expect(b).toBeTruthy();
  await page.getByRole('button',{name:'Actualizar',exact:true}).click();
  await page.getByRole('button',{name:'Empresas y módulos',exact:true}).click();
  const asignar=page.getByRole('button',{name:'Asignar módulos a '+b!.nombre,exact:true});
  const beforeOpen=writes.length;await asignar.click();
  const asignacion=page.getByRole('dialog',{name:'Asignar módulos a empresa',exact:true});
  await expect(asignacion).toBeVisible();expect(writes).toHaveLength(beforeOpen);await expect(page.locator('app-alert-dialog')).toHaveCount(0);
  const vigente=planes.find(p=>p.codigo===secondPlan.planCodigo);expect(vigente).toBeTruthy();
  await expect(asignacion.getByRole('combobox',{name:'Plan autorizado'})).toContainText(vigente!.nombre);
  await expect(asignacion.getByRole('button',{name:'Asignar plan',exact:true})).toBeDisabled();
  await asignacion.getByLabel('Plan autorizado',{exact:true}).click();
  await page.getByRole('option',{name:label+' ('+plan.modulos.length+' módulos)',exact:true}).click();
  const enviar=asignacion.getByRole('button',{name:'Asignar plan',exact:true});
  await decision(page,enviar,'Confirmar cambios','Guardar cambios',false,writes,'Continuar editando');
  expect((await data<Suscripcion>(await other.get('/saas/tenants/2/suscripcion'),'plan sin cambio')).id).toBe(secondPlan.id);
  const ob=response(page,planPath,'PUT');
  await decision(page,enviar,'Confirmar cambios','Guardar cambios',true,writes,'Continuar editando');
  await expect(page.locator('app-alert-dialog').getByRole('heading',{name:'Operación confirmada'})).toBeVisible();await page.locator('app-alert-dialog').getByRole('button',{name:'Aceptar',exact:true}).click();
  const nuevo=await data<Suscripcion>(await ob,'plan B autorizado');expect(nuevo.planCodigo).toBe(plan.codigo);expect(nuevo.id).not.toBe(secondPlan.id);
  expect((await data<Suscripcion>(await ctx.get('/saas/tenants/1/suscripcion'),'plan original')).id).toBe(firstPlan.id);
  expect((await data<Suscripcion>(await other.get('/saas/tenants/2/suscripcion'),'plan nuevo')).id).toBe(nuevo.id);
  const p2=await third.newPage();await guard(p2);await login(p2,clienteBrowser+'_2',2);await p2.goto('/configuracion');await ancho(p2,390);
  await p2.locator('[data-config-card="suscripcion"]').click();
  const subscription=p2.locator('app-suscripcion-saas-card');
  const actual=subscription.locator('article.subscription');
  await expect(actual).toBeVisible();
  await expect(actual.locator('.plan-code')).toHaveText(plan.codigo);
  await expect(subscription.getByRole('heading',{name:'Módulos del plan',exact:true})).toBeVisible();
  await expect(subscription.getByRole('button',{name:'Iniciar suscripción'})).toHaveCount(0);
  await expect(subscription.locator('.onboarding-form')).toHaveCount(0);
 }finally{try{restoreRevision?.();}finally{await Promise.all([ctx.dispose(),other.dispose(),plat.dispose(),auth.dispose(),second.close(),third.close()]);}}
});
