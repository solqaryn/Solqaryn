import {test,expect,Page} from '@playwright/test';
import {execFileSync} from 'node:child_process';
const front='http://127.0.0.1:4200',api='http://127.0.0.1:5005';
const local=/^Server=127\.0\.0\.1;Port=3306;Database=solqaryn_qa_route_audit;User=root;Password=([^;]+);SslMode=Required;$/.exec(process.env.ConnectionStrings__DefaultConnection||'');
if(process.env.CI!=='true'||process.env.GITHUB_REPOSITORY!=='solqaryn/Solqaryn'||process.env.GITHUB_REF!=='refs/heads/qa'||process.env.PHASE7_API_URL!==api||process.env.PLAYWRIGHT_TEST_BASE_URL!==front||!local)throw Error('QA isolated only');
const widths=[320,360,375,390,412,414,430,480,768,1024,1280,1440,1920,2048,2400,2560];
function sql(query:string){return execFileSync('mysql',['--protocol=tcp','-h','127.0.0.1','-P','3306','-u','root','--batch','--skip-column-names','solqaryn_qa_route_audit'],{input:query,encoding:'utf8',timeout:15000,env:{...process.env,MYSQL_PWD:local![1]}}).trim();}
test.beforeAll(()=>{
 if(sql("SELECT COUNT(*) FROM Usuarios WHERE NombreUsuario IN ('qa_vis06_platform_reader','qa_vis06_company_reader') AND Activo=1") === '2'){
   expect(sql("SELECT COUNT(*) FROM Empresas WHERE Nombre='QA VIS06 empresa B' AND Activa=1 AND Eliminado=0")).toBe('1');
   expect(sql("SELECT COUNT(*) FROM RolPermisos p JOIN Roles r ON p.RolId=r.Id WHERE r.Nombre IN ('QA VIS06 plataforma lector','QA VIS06 empresa lector')")).toBe('3');return;
 }
 expect(sql("SELECT COUNT(*) FROM Permisos WHERE Codigo='CONFIGURACIONPLATAFORMA.VER' AND Ambito=2 AND Activo=1 AND Eliminado=0")).toBe('1');
 expect(sql("SELECT COUNT(*) FROM Permisos WHERE Codigo IN ('CONFIGURACION.VER','DASHBOARD.VER') AND Ambito=1 AND Activo=1 AND Eliminado=0")).toBe('2');
 const result=sql(`START TRANSACTION;
 INSERT INTO Roles(Nombre,NombreNormalizado,Descripcion,EsSistema,EsAdministrador,Ambito,EmpresaId,Activo,Eliminado,FechaCreacion) VALUES('QA VIS06 plataforma lector','QA VIS06 PLATAFORMA LECTOR','QA desechable',0,0,2,NULL,1,0,UTC_TIMESTAMP());
 SET @pr=LAST_INSERT_ID();
 INSERT INTO Usuarios(NombreUsuario,NombreCompleto,PasswordHash,RolId,Activo,Bloqueado,Eliminado,FechaCreacion) SELECT 'qa_vis06_platform_reader','QA VIS06 lector plataforma',PasswordHash,@pr,1,0,0,UTC_TIMESTAMP() FROM Usuarios WHERE NombreUsuario='qa_platform_master' AND Activo=1;
 SET @pu=LAST_INSERT_ID(); INSERT INTO UsuarioRolesPlataforma(UsuarioId,RolId,Activa,FechaCreacion,FechaActualizacion) VALUES(@pu,@pr,1,UTC_TIMESTAMP(),UTC_TIMESTAMP());
 INSERT INTO RolPermisos(RolId,PermisoId) SELECT @pr,Id FROM Permisos WHERE Codigo='CONFIGURACIONPLATAFORMA.VER' AND Ambito=2 AND Activo=1 AND Eliminado=0;
 INSERT INTO Roles(Nombre,NombreNormalizado,Descripcion,EsSistema,EsAdministrador,Ambito,EmpresaId,Activo,Eliminado,FechaCreacion) VALUES('QA VIS06 empresa lector','QA VIS06 EMPRESA LECTOR','QA desechable',0,0,1,1,1,0,UTC_TIMESTAMP());
 SET @er=LAST_INSERT_ID();
 INSERT INTO Usuarios(NombreUsuario,NombreCompleto,PasswordHash,RolId,Activo,Bloqueado,Eliminado,FechaCreacion) SELECT 'qa_vis06_company_reader','QA VIS06 lector empresa',PasswordHash,@er,1,0,0,UTC_TIMESTAMP() FROM Usuarios WHERE NombreUsuario='e2e_admin' AND Activo=1;
 SET @eu=LAST_INSERT_ID(); INSERT INTO UsuarioEmpresas(UsuarioId,EmpresaId,RolId,Activa,FechaCreacion,FechaActualizacion) VALUES(@eu,1,@er,1,UTC_TIMESTAMP(),UTC_TIMESTAMP());
 INSERT INTO RolPermisos(RolId,PermisoId) SELECT @er,Id FROM Permisos WHERE Codigo IN ('CONFIGURACION.VER','DASHBOARD.VER') AND Ambito=1 AND Activo=1 AND Eliminado=0;
 INSERT INTO Empresas(Nombre,Activa,Eliminado,FechaCreacion,FechaActualizacion) VALUES('QA VIS06 empresa B',1,0,UTC_TIMESTAMP(),UTC_TIMESTAMP());
 SET @eb=LAST_INSERT_ID();
 INSERT INTO Suscripciones(EmpresaId,PlanId,Estado,InicioUtc,FechaCreacion,FechaActualizacion) SELECT @eb,PlanId,1,UTC_TIMESTAMP(),UTC_TIMESTAMP(),UTC_TIMESTAMP() FROM Suscripciones WHERE EmpresaId=1 AND Estado=1 AND FinUtc IS NULL LIMIT 1;
 INSERT INTO Roles(Nombre,NombreNormalizado,Descripcion,EsSistema,EsAdministrador,Ambito,EmpresaId,Activo,Eliminado,FechaCreacion) VALUES('QA VIS06 empresa B editor','QA VIS06 EMPRESA B EDITOR','QA descartable',0,0,1,@eb,1,0,UTC_TIMESTAMP());
 SET @br=LAST_INSERT_ID();
 INSERT INTO Usuarios(NombreUsuario,NombreCompleto,PasswordHash,RolId,Activo,Bloqueado,Eliminado,FechaCreacion) SELECT 'qa_vis06_company_b','QA VIS06 editor B',PasswordHash,@br,1,0,0,UTC_TIMESTAMP() FROM Usuarios WHERE NombreUsuario='e2e_admin' AND Activo=1;
 SET @bu=LAST_INSERT_ID(); INSERT INTO UsuarioEmpresas(UsuarioId,EmpresaId,RolId,Activa,FechaCreacion,FechaActualizacion) VALUES(@bu,@eb,@br,1,UTC_TIMESTAMP(),UTC_TIMESTAMP());
 INSERT INTO RolPermisos(RolId,PermisoId) SELECT @br,Id FROM Permisos WHERE Codigo IN ('CONFIGURACION.VER','CONFIGURACION.EDITAR','DASHBOARD.VER') AND Ambito=1 AND Activo=1 AND Eliminado=0;
 COMMIT; SELECT CONCAT((SELECT COUNT(*) FROM RolPermisos WHERE RolId=@pr),':',(SELECT COUNT(*) FROM RolPermisos WHERE RolId=@er),':',(SELECT COUNT(*) FROM RolPermisos WHERE RolId=@br));`);
 expect(result).toBe('1:2:3');
});
async function login(page:Page,scope:'plataforma'|'empresa',reader:boolean,empresaB=false,allowCalendarWrite=false){
 const user=empresaB?'qa_vis06_company_b':reader?(scope==='plataforma'?'qa_vis06_platform_reader':'qa_vis06_company_reader'):(scope==='plataforma'?process.env.SeedAdmin__Username:process.env.PHASE7_BROWSER_ADMIN_USERNAME);
 const password=process.env.PHASE7_ADMIN_PASSWORD; expect(user&&password).toBeTruthy();
 const writes:string[]=[];
 await page.context().route('**/*',async route=>{
  const u=new URL(route.request().url()),m=route.request().method();
  if(![front,api,'http://localhost:5005'].includes(u.origin))return route.abort();
  if(['GET','HEAD','OPTIONS'].includes(m)||(m==='POST'&&['/auth/login','/auth/renovar','/auth/seleccionar-empresa','/auth/actividad'].includes(u.pathname)))return route.continue();
  writes.push(m+' '+u.pathname);
  const path=scope==='plataforma'?'/tema-calendario/plataforma':'/tema-calendario/empresa/'+(empresaB?sql("SELECT Id FROM Empresas WHERE Nombre='QA VIS06 empresa B' AND Activa=1 AND Eliminado=0"):'1');
  if(allowCalendarWrite&&((m==='PUT'&&u.pathname===path)||(m==='POST'&&u.pathname===path+'/restaurar')))return route.continue();
  return route.abort();
 });
 await page.goto('/login');
 await page.locator('input[formcontrolname="nombreUsuario"]').fill(user!);
 await page.locator('input[formcontrolname="password"]').fill(password!);
 const [r]=await Promise.all([page.waitForResponse(r=>r.request().method()==='POST'&&new URL(r.url()).pathname==='/auth/login',{timeout:45000}),page.locator('form button[type=submit]').click()]);
 expect(r.ok()).toBe(true);const data=(await r.json()).data;
 expect(data.sesionPlataforma===true).toBe(scope==='plataforma');
 if(scope==='empresa')expect(data.empresaEntradaId).toBe(empresaB?Number(sql("SELECT Id FROM Empresas WHERE Nombre='QA VIS06 empresa B' AND Activa=1 AND Eliminado=0")):1);
 await page.waitForURL(u=>u.pathname!=='/login',{timeout:45000});
 await page.goto(scope==='plataforma'?'/plataforma/configuracion':'/configuracion');
 return writes;
}

function fechaLocal(utc:string,zona:string,delta:number):string {
  const parts=new Intl.DateTimeFormat('en-CA',{timeZone:zona,year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).formatToParts(new Date(new Date(utc).getTime()+delta*60000));
  const p=(k:string)=>parts.find(x=>x.type===k)!.value;
  return p('year')+'-'+p('month')+'-'+p('day')+'T'+p('hour')+':'+p('minute');
}
async function abrir(page:Page,path:string){
 const e=page.locator('app-identidad-visual-editor');await expect(e).toBeVisible({timeout:45000});
 const [r]=await Promise.all([page.waitForResponse(x=>x.request().method()==='GET'&&new URL(x.url()).pathname===path,{timeout:45000}),e.getByRole('button',{name:'Abrir calendario estacional',exact:true}).click()]);
 expect(r.ok()).toBe(true);
 const headers=Object.fromEntries(Object.entries(await r.request().allHeaders()).filter(([k])=>['authorization','cookie','origin','content-type','x-empresa-id','x-tenant-id'].includes(k)));
 const data=(await r.json()).data;
 const c=page.locator('app-tema-calendario');await expect(c).toBeVisible();await expect(c.getByText('Versión '+data.version+' · Zona horaria:',{exact:false})).toBeVisible();
 return {c,headers,data};
}
for(const [scope,empresaB] of [['plataforma',false],['empresa',true]] as const){
 test(scope+' VIS06 calendario guardar, conflicto, recarga y restaurar',async({page})=>{
   test.setTimeout(160000);page.setDefaultTimeout(15000);
   const writes=await login(page,scope,false,empresaB,true);
   const id=empresaB?Number(sql("SELECT Id FROM Empresas WHERE Nombre='QA VIS06 empresa B' AND Activa=1 AND Eliminado=0")):null;
   const path=scope==='plataforma'?'/tema-calendario/plataforma':'/tema-calendario/empresa/'+id;
   const activePath=id===null?'/tema-visual':'/tenant-context/'+id+'/tema';
   const {c,headers,data}=await abrir(page,path);
   expect(data.version).toBe(0);expect(data.zonaHoraria).toBeTruthy();
   const base=await page.request.get(api+activePath,{headers});expect(base.ok()).toBe(true);
   const baseColor=(await base.json()).data.colorPrimario;
   const selectedPalette=baseColor==='#14532d'?'Elegante':'Natural';
   const selectedPrimary=selectedPalette==='Elegante'?'#0b2d62':'#14532d';
   await expect.poll(()=>page.evaluate(()=>document.documentElement.style.getPropertyValue('--color-primary'))).not.toBe('');
   const root=await page.evaluate(()=>document.documentElement.style.cssText);
   await c.getByRole('button',{name:'Agregar temporada',exact:true}).click();
   const row=c.locator('.temporada');await expect(row).toHaveCount(1);
   await row.getByLabel('Nombre',{exact:true}).fill('VIS06 temporada sintética');
   await row.getByLabel('Inicio local',{exact:true}).fill(fechaLocal(data.ahoraUtc,data.zonaHoraria,-60));
   await row.getByLabel('Fin local',{exact:true}).fill(fechaLocal(data.ahoraUtc,data.zonaHoraria,60));
   await row.getByLabel('Prioridad',{exact:true}).fill('5');
   await row.getByLabel('Paleta',{exact:true}).selectOption(selectedPalette);
   await row.getByRole('switch').click();
   await expect(c.getByRole('region',{name:'Programación por temporada'})).toBeVisible();
   await expect(c.getByLabel('Vista previa estacional sin publicar')).toBeVisible();
   expect(await page.evaluate(()=>document.documentElement.style.cssText)).toBe(root);
   expect(writes).toEqual([]);
   for(const width of widths){await page.setViewportSize({width,height:900});await expect.poll(()=>page.evaluate(()=>document.documentElement.scrollWidth-innerWidth)).toBeLessThanOrEqual(2);
    expect(await c.evaluate(e=>e.scrollWidth<=e.clientWidth+2)).toBe(true);}
   await page.setViewportSize({width:1280,height:900});
   await c.getByRole('button',{name:'Guardar calendario',exact:true}).click();
   const modal=page.locator('.solqaryn-modal--s');await expect(modal).toBeVisible();
   const [saved]=await Promise.all([page.waitForResponse(r=>r.request().method()==='PUT'&&new URL(r.url()).pathname===path),modal.getByRole('button',{name:'Guardar cambios',exact:true}).click()]);
   expect(saved.ok()).toBe(true);const stored=(await saved.json()).data;
   expect(stored.version).toBe(1);expect(stored.programacionVigente).toBe(stored.programaciones[0].id);
   await expect(c.getByText('Versión 1 · Zona horaria:',{exact:false})).toBeVisible();
   const effective=await page.request.get(api+activePath,{headers});expect(effective.ok()).toBe(true);const theme=(await effective.json()).data;
   expect(theme.colorPrimario).toBe(selectedPrimary);expect(theme.colorPrimario).not.toBe(baseColor);expect(Date.parse(theme.proximoCambioUtc)).toBeGreaterThan(Date.parse(data.ahoraUtc));
   const baseRead=await page.request.get(api+'/tema-visual/base',{headers});expect(baseRead.ok()).toBe(true);
   if(scope==='plataforma')expect((await baseRead.json()).data.colorPrimario).toBe(baseColor);
   const sent=saved.request().postDataJSON();
   const stale=await page.request.put(api+path,{headers,data:sent});expect(stale.status()).toBe(409);
   const overlap=await page.request.put(api+path,{headers,data:{version:1,programaciones:[sent.programaciones[0],{...sent.programaciones[0],id:'12345678-1234-4123-8123-123456789abc'}]}});expect(overlap.status()).toBe(400);
   const read=await page.request.get(api+path,{headers});expect((await read.json()).data.version).toBe(1);
   if(id!==null){const cross=await page.request.get(api+'/tema-calendario/empresa/1',{headers});expect(cross.status()).toBe(403);}
   await page.reload();const restored=await abrir(page,path);expect(restored.data.version).toBe(1);
   expect(restored.data.versionesRestaurables).toContain(0);
   await restored.c.getByLabel('Restaurar versión',{exact:true}).selectOption({label:'Versión 0'});
   await restored.c.getByRole('button',{name:'Restaurar revisión de calendario',exact:true}).click();
   const [back]=await Promise.all([page.waitForResponse(r=>r.request().method()==='POST'&&new URL(r.url()).pathname===path+'/restaurar'),modal.getByRole('button',{name:'Restaurar',exact:true}).click()]);
   expect(back.ok()).toBe(true);const done=(await back.json()).data;
   expect(done.version).toBe(2);expect(done.programaciones).toEqual([]);expect(done.versionesRestaurables).toContain(1);
   const fallback=await page.request.get(api+activePath,{headers:restored.headers});expect((await fallback.json()).data.colorPrimario).toBe(baseColor);
   expect(writes).toEqual(['PUT '+path,'POST '+path+'/restaurar']);
   console.log('QA_VIS06_CALENDAR_EDITOR_PASS '+scope);
 });
}
for(const scope of ['plataforma','empresa'] as const){
 test(scope+' VIS06 calendario lector y permisos negativos',async({page})=>{
   test.setTimeout(90000);const writes=await login(page,scope,true,false);
   const path=scope==='plataforma'?'/tema-calendario/plataforma':'/tema-calendario/empresa/1';
   const {c,headers,data}=await abrir(page,path);
   await expect(c.getByRole('button',{name:'Agregar temporada',exact:true})).toHaveCount(0);
   await expect(c.getByRole('button',{name:'Guardar calendario',exact:true})).toHaveCount(0);
   const denied=await page.request.put(api+path,{headers,data:{version:data.version,programaciones:[]}});expect(denied.status()).toBe(403);
   expect((await (await page.request.get(api+path,{headers})).json()).data.version).toBe(data.version);
   expect(writes).toEqual([]);console.log('QA_VIS06_CALENDAR_READER_PASS '+scope);
 });
}
