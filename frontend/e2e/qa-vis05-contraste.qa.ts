import {test,expect,Page} from '@playwright/test';
import {execFileSync} from 'node:child_process';
const front='http://127.0.0.1:4200',api='http://127.0.0.1:5005';
const local=/^Server=127\.0\.0\.1;Port=3306;Database=solqaryn_qa_route_audit;User=root;Password=([^;]+);SslMode=Required;$/.exec(process.env.ConnectionStrings__DefaultConnection||'');
if(process.env.CI!=='true'||process.env.GITHUB_REPOSITORY!=='solqaryn/Solqaryn'||process.env.GITHUB_REF!=='refs/heads/qa'||process.env.PHASE7_API_URL!==api||process.env.PLAYWRIGHT_TEST_BASE_URL!==front||!local)throw Error('QA isolated only');
const widths=[320,360,375,390,412,414,430,480,768,1024,1280,1440,1920,2048,2400,2560];
function sql(query:string){return execFileSync('mysql',['--protocol=tcp','-h','127.0.0.1','-P','3306','-u','root','--batch','--skip-column-names','solqaryn_qa_route_audit'],{input:query,encoding:'utf8',timeout:15000,env:{...process.env,MYSQL_PWD:local![1]}}).trim();}
test.beforeAll(()=>{
 if(sql("SELECT COUNT(*) FROM Usuarios WHERE NombreUsuario IN ('qa_vis05_platform_reader','qa_vis05_company_reader') AND Activo=1") === '2'){
   expect(sql("SELECT COUNT(*) FROM Empresas WHERE Nombre='QA VIS05 empresa B' AND Activa=1 AND Eliminado=0")).toBe('1');
   expect(sql("SELECT COUNT(*) FROM RolPermisos p JOIN Roles r ON p.RolId=r.Id WHERE r.Nombre IN ('QA VIS05 plataforma lector','QA VIS05 empresa lector')")).toBe('3');return;
 }
 expect(sql("SELECT COUNT(*) FROM Permisos WHERE Codigo='CONFIGURACIONPLATAFORMA.VER' AND Ambito=2 AND Activo=1 AND Eliminado=0")).toBe('1');
 expect(sql("SELECT COUNT(*) FROM Permisos WHERE Codigo IN ('CONFIGURACION.VER','DASHBOARD.VER') AND Ambito=1 AND Activo=1 AND Eliminado=0")).toBe('2');
 const result=sql(`START TRANSACTION;
 INSERT INTO Roles(Nombre,NombreNormalizado,Descripcion,EsSistema,EsAdministrador,Ambito,EmpresaId,Activo,Eliminado,FechaCreacion) VALUES('QA VIS05 plataforma lector','QA VIS05 PLATAFORMA LECTOR','QA desechable',0,0,2,NULL,1,0,UTC_TIMESTAMP());
 SET @pr=LAST_INSERT_ID();
 INSERT INTO Usuarios(NombreUsuario,NombreCompleto,PasswordHash,RolId,Activo,Bloqueado,Eliminado,FechaCreacion) SELECT 'qa_vis05_platform_reader','QA VIS05 lector plataforma',PasswordHash,@pr,1,0,0,UTC_TIMESTAMP() FROM Usuarios WHERE NombreUsuario='qa_platform_master' AND Activo=1;
 SET @pu=LAST_INSERT_ID(); INSERT INTO UsuarioRolesPlataforma(UsuarioId,RolId,Activa,FechaCreacion,FechaActualizacion) VALUES(@pu,@pr,1,UTC_TIMESTAMP(),UTC_TIMESTAMP());
 INSERT INTO RolPermisos(RolId,PermisoId) SELECT @pr,Id FROM Permisos WHERE Codigo='CONFIGURACIONPLATAFORMA.VER' AND Ambito=2 AND Activo=1 AND Eliminado=0;
 INSERT INTO Roles(Nombre,NombreNormalizado,Descripcion,EsSistema,EsAdministrador,Ambito,EmpresaId,Activo,Eliminado,FechaCreacion) VALUES('QA VIS05 empresa lector','QA VIS05 EMPRESA LECTOR','QA desechable',0,0,1,1,1,0,UTC_TIMESTAMP());
 SET @er=LAST_INSERT_ID();
 INSERT INTO Usuarios(NombreUsuario,NombreCompleto,PasswordHash,RolId,Activo,Bloqueado,Eliminado,FechaCreacion) SELECT 'qa_vis05_company_reader','QA VIS05 lector empresa',PasswordHash,@er,1,0,0,UTC_TIMESTAMP() FROM Usuarios WHERE NombreUsuario='e2e_admin' AND Activo=1;
 SET @eu=LAST_INSERT_ID(); INSERT INTO UsuarioEmpresas(UsuarioId,EmpresaId,RolId,Activa,FechaCreacion,FechaActualizacion) VALUES(@eu,1,@er,1,UTC_TIMESTAMP(),UTC_TIMESTAMP());
 INSERT INTO RolPermisos(RolId,PermisoId) SELECT @er,Id FROM Permisos WHERE Codigo IN ('CONFIGURACION.VER','DASHBOARD.VER') AND Ambito=1 AND Activo=1 AND Eliminado=0;
 INSERT INTO Empresas(Nombre,Activa,Eliminado,FechaCreacion,FechaActualizacion) VALUES('QA VIS05 empresa B',1,0,UTC_TIMESTAMP(),UTC_TIMESTAMP());
 SET @eb=LAST_INSERT_ID();
 INSERT INTO Suscripciones(EmpresaId,PlanId,Estado,InicioUtc,FechaCreacion,FechaActualizacion) SELECT @eb,PlanId,1,UTC_TIMESTAMP(),UTC_TIMESTAMP(),UTC_TIMESTAMP() FROM Suscripciones WHERE EmpresaId=1 AND Estado=1 AND FinUtc IS NULL LIMIT 1;
 INSERT INTO Roles(Nombre,NombreNormalizado,Descripcion,EsSistema,EsAdministrador,Ambito,EmpresaId,Activo,Eliminado,FechaCreacion) VALUES('QA VIS05 empresa B editor','QA VIS05 EMPRESA B EDITOR','QA descartable',0,0,1,@eb,1,0,UTC_TIMESTAMP());
 SET @br=LAST_INSERT_ID();
 INSERT INTO Usuarios(NombreUsuario,NombreCompleto,PasswordHash,RolId,Activo,Bloqueado,Eliminado,FechaCreacion) SELECT 'qa_vis05_company_b','QA VIS05 editor B',PasswordHash,@br,1,0,0,UTC_TIMESTAMP() FROM Usuarios WHERE NombreUsuario='e2e_admin' AND Activo=1;
 SET @bu=LAST_INSERT_ID(); INSERT INTO UsuarioEmpresas(UsuarioId,EmpresaId,RolId,Activa,FechaCreacion,FechaActualizacion) VALUES(@bu,@eb,@br,1,UTC_TIMESTAMP(),UTC_TIMESTAMP());
 INSERT INTO RolPermisos(RolId,PermisoId) SELECT @br,Id FROM Permisos WHERE Codigo IN ('CONFIGURACION.VER','CONFIGURACION.EDITAR','DASHBOARD.VER') AND Ambito=1 AND Activo=1 AND Eliminado=0;
 COMMIT; SELECT CONCAT((SELECT COUNT(*) FROM RolPermisos WHERE RolId=@pr),':',(SELECT COUNT(*) FROM RolPermisos WHERE RolId=@er),':',(SELECT COUNT(*) FROM RolPermisos WHERE RolId=@br));`);
 expect(result).toBe('1:2:3');
});
async function login(page:Page,scope:'plataforma'|'empresa',reader:boolean,empresaB=false,allowThemeWrite=false){
 const user=empresaB?'qa_vis05_company_b':reader?(scope==='plataforma'?'qa_vis05_platform_reader':'qa_vis05_company_reader'):(scope==='plataforma'?process.env.SeedAdmin__Username:process.env.PHASE7_BROWSER_ADMIN_USERNAME);
 const password=process.env.PHASE7_ADMIN_PASSWORD; expect(user&&password).toBeTruthy();
 const writes:string[]=[];
 await page.context().route('**/*',async route=>{
  const u=new URL(route.request().url()),m=route.request().method();
  if(![front,api,'http://localhost:5005'].includes(u.origin))return route.abort();
  if(['GET','HEAD','OPTIONS'].includes(m)||(m==='POST'&&['/auth/login','/auth/renovar','/auth/seleccionar-empresa','/auth/actividad'].includes(u.pathname)))return route.continue();
  writes.push(m+' '+u.pathname);
  if(allowThemeWrite&&m==='PUT'&&((scope==='plataforma'&&u.pathname==='/tema-visual')||(empresaB&&u.pathname==='/empresa-configuracion/tenant/'+sql("SELECT Id FROM Empresas WHERE Nombre='QA VIS05 empresa B' AND Activa=1 AND Eliminado=0")&&route.request().postDataJSON()?.seccion==='tema')))return route.continue();
  return route.abort();
 });
 await page.goto('/login');
 await page.locator('input[formcontrolname="nombreUsuario"]').fill(user!);
 await page.locator('input[formcontrolname="password"]').fill(password!);
 const [r]=await Promise.all([page.waitForResponse(r=>r.request().method()==='POST'&&new URL(r.url()).pathname==='/auth/login',{timeout:45000}),page.locator('form button[type=submit]').click()]);
 expect(r.ok()).toBe(true);const data=(await r.json()).data;
 expect(data.sesionPlataforma===true).toBe(scope==='plataforma');
 if(scope==='empresa')expect(data.empresaEntradaId).toBe(empresaB?Number(sql("SELECT Id FROM Empresas WHERE Nombre='QA VIS05 empresa B' AND Activa=1 AND Eliminado=0")):1);
 await page.waitForURL(u=>u.pathname!=='/login',{timeout:45000});
 await page.goto(scope==='plataforma'?'/plataforma/configuracion':'/configuracion');
 return writes;
}
const cases=[['plataforma',false,false],['plataforma',true,false],['empresa',false,false],['empresa',true,false],['empresa',false,true]] as const;
function input(e:ReturnType<Page['locator']>,scope:'plataforma'|'empresa',label:string){
 return scope==='plataforma'?e.getByRole('textbox',{name:label+' en formato hexadecimal',exact:true}):e.locator('mat-form-field').filter({hasText:label}).locator('input');
}
async function openGroups(e:ReturnType<Page['locator']>){for(const detail of await e.locator('details').all())if(!(await detail.evaluate(el=>(el as HTMLDetailsElement).open)))await detail.locator('summary').click();}
async function ratio(el:ReturnType<Page['locator']>,outline=false){
 return await el.evaluate((node,isOutline)=>{
  const css=getComputedStyle(node),rgb=(color:string)=>color.match(/[\d.]+/g)!.slice(0,3).map(Number).map(v=>v/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4),l=(c:string)=>{const [r,g,b]=rgb(c);return .2126*r+.7152*g+.0722*b;};
  const a=l(isOutline?css.outlineColor:css.color),b=l(css.backgroundColor);return (Math.max(a,b)+.05)/(Math.min(a,b)+.05);
 },outline);
}
for(const [scope,reader,empresaB] of cases){
 test(scope+' '+(reader?'lector':'editor')+(empresaB?' B':' A')+' VIS05 contraste y estados',async({page})=>{
  test.setTimeout(120000);page.setDefaultTimeout(15000);const writes=await login(page,scope,reader,empresaB);
  const e=page.locator('app-identidad-visual-editor');await expect(e).toBeVisible({timeout:45000});
  if(scope==='empresa')await expect(e.getByText('Herencia sin confirmar',{exact:false})).toHaveCount(0);
  const panel=e.getByRole('region',{name:'Contraste accesible del borrador'}),status=panel.locator('[data-contraste-guardar]');
  await expect(panel.locator('.contrast-list li')).toHaveCount(17);await openGroups(e);
  const frame=e.locator('.preview-frame'),initial=await frame.getAttribute('style'),root=await page.evaluate(()=>document.documentElement.style.cssText);
  await expect(frame.getByText('Cargando ejemplo',{exact:true})).toBeVisible();await expect(frame.locator('.sample-placeholder-states span').filter({hasText:'Sin registros de ejemplo'})).toBeVisible();
  await page.emulateMedia({reducedMotion:'reduce'});await expect.poll(()=>frame.locator('.sample-skeleton').evaluate(el=>getComputedStyle(el).animationName)).toBe('none');
  for(const c of ['success','warning','danger','info']){await expect(frame.locator('.sample-'+c)).toBeVisible();expect(await ratio(frame.locator('.sample-'+c))).toBeGreaterThanOrEqual(4.5);}
  expect(await ratio(frame.locator('.sample-form input.sample-focus'),true)).toBeGreaterThanOrEqual(3);
  if(reader){await expect(input(e,scope,'Texto principal')).toBeDisabled();await expect(e.getByRole('button',{name:'Festiva',exact:true})).toBeDisabled();}
  else{
   const main=input(e,scope,'Texto principal'),secondary=input(e,scope,'Texto secundario'),heading=input(e,scope,'Encabezados'),bg=input(e,scope,'Fondo principal'),surface=input(e,scope,'Fondo de tarjetas');
   await e.getByRole('button',{name:'Festiva',exact:true}).click();await expect(status).toHaveAttribute('data-contraste-guardar','ok');
   await bg.fill('#121212');await surface.fill('#1d1d1d');await main.fill('#ffffff');await secondary.fill('#d1d5db');await heading.fill('#f8fafc');await expect(status).toHaveAttribute('data-contraste-guardar','ok');
   await bg.fill('#ffffff');await surface.fill('#000000');for(const x of [main,secondary,heading])await x.fill('#757575');await expect(status).toHaveAttribute('data-contraste-guardar','ok');
   await e.getByRole('button',{name:'Institucional',exact:true}).click();await expect(status).toHaveAttribute('data-contraste-guardar','ok');
   await secondary.fill('#6b7280');await expect(status).toHaveAttribute('data-contraste-guardar','bloqueado');await expect(panel.locator('.contrast-list li').filter({hasText:'Texto secundario / Fondo principal'})).toContainText('4.49');
   await secondary.fill('#5b6472');await main.fill('#ffffff');await expect(status).toHaveAttribute('data-contraste-guardar','bloqueado');
   await expect(main).toHaveValue('#ffffff');await expect(e.getByRole('button',{name:scope==='plataforma'?'Guardar colores':'Guardar tema',exact:true})).toBeDisabled();
   const suggestion=panel.getByRole('button',{name:'Aplicar sugerencia Texto principal',exact:true});await expect(suggestion).toBeEnabled();
   await suggestion.focus();await page.keyboard.press('Enter');await expect(main).not.toHaveValue('#ffffff');await expect(status).toHaveAttribute('data-contraste-guardar','ok');
   expect(await page.evaluate(()=>document.documentElement.style.cssText)).toBe(root);
  }
  await e.getByRole('button',{name:'Web pública',exact:true}).click();await e.getByRole('button',{name:'Móvil',exact:true}).click();await expect(frame.locator('.sample-public')).toBeVisible();
  expect(await ratio(frame.locator('.sample-action'))).toBeGreaterThanOrEqual(4.5);
  expect(await ratio(frame.locator('.sample-categories span').first())).toBeGreaterThanOrEqual(4.5);
  for(const width of widths){await page.setViewportSize({width,height:900});await expect.poll(()=>page.evaluate(()=>document.documentElement.scrollWidth-innerWidth),{message:'Ancho '+width}).toBeLessThanOrEqual(2);
    for(const part of await e.locator('.editor-layout,.editor-panel,.preview-frame,details,.palette-grid').all())expect(await part.evaluate(el=>el.scrollWidth<=el.clientWidth+2)).toBe(true);}
  if(!reader){await e.getByRole('button',{name:scope==='plataforma'?'Cancelar':'Cancelar cambios de tema',exact:true}).click();const dialog=page.locator('.solqaryn-modal--s');await expect(dialog).toBeVisible();await dialog.getByRole('button',{name:'Descartar cambios',exact:true}).click();await expect(e.getByText('Sin cambios pendientes',{exact:false})).toBeVisible();await expect.poll(()=>frame.getAttribute('style')).toBe(initial);}
  expect(writes).toEqual([]);console.log('QA_VIS05_CASE_PASS '+scope+' '+reader+' '+empresaB);
 });
}
for(const scope of ['plataforma','empresa'] as const){
 test(scope+' VIS05 API rechaza contraste insuficiente',async({page})=>{
  test.setTimeout(90000);const b=scope==='empresa';const writes=await login(page,scope,false,b,true);
  const e=page.locator('app-identidad-visual-editor');await expect(e).toBeVisible({timeout:45000});
  await e.getByRole('button',{name:'Festiva',exact:true}).click();
  const target=b?'/empresa-configuracion/tenant/'+sql("SELECT Id FROM Empresas WHERE Nombre='QA VIS05 empresa B' AND Activa=1 AND Eliminado=0"):'/tema-visual';
  await e.getByRole('button',{name:b?'Guardar tema':'Guardar colores',exact:true}).click();const dlg=page.locator('.solqaryn-modal--s');await expect(dlg).toBeVisible();
  const [ok]=await Promise.all([page.waitForResponse(r=>r.request().method()==='PUT'&&new URL(r.url()).pathname===target),dlg.getByRole('button',{name:'Guardar cambios',exact:true}).click()]);
  expect(ok.ok()).toBe(true);const req=ok.request(),all=await req.allHeaders(),payload=req.postDataJSON(),response=(await ok.json()).data;
  const headers=Object.fromEntries(Object.entries(all).filter(([k])=>['authorization','cookie','origin','content-type','x-empresa-id','x-tenant-id'].includes(k)));
  const bad=b?{...payload,version:response.version,identidadVisual:{...payload.identidadVisual,tema:{...payload.identidadVisual.tema,textoPrincipal:'#ffffff',fondoPrincipal:'#ffffff'}}}:{...payload,textoPrincipal:'#ffffff',fondoPrincipal:'#ffffff'};
  const rejected=await page.request.put(api+target,{headers,data:bad});expect(rejected.status()).toBe(400);
  const readback=await page.request.get(api+target,{headers});expect(readback.ok()).toBe(true);
  const saved=(await readback.json()).data;
  expect(b?saved.identidadVisual.tema.textoPrincipal:saved.textoPrincipal).toBe('#111827');
  if(b)expect(saved.version).toBe(response.version);
  expect(writes).toEqual(['PUT '+target]);console.log('QA_VIS05_API_CONTRAST_PASS '+scope);
 });
}
