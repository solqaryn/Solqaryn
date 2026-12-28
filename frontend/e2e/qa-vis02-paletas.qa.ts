import {test,expect,Page} from '@playwright/test';
import {execFileSync} from 'node:child_process';
const front='http://127.0.0.1:4200',api='http://127.0.0.1:5005';
const local=/^Server=127\.0\.0\.1;Port=3306;Database=solqaryn_qa_route_audit;User=root;Password=([^;]+);SslMode=Required;$/.exec(process.env.ConnectionStrings__DefaultConnection||'');
if(process.env.CI!=='true'||process.env.GITHUB_REPOSITORY!=='solqaryn/Solqaryn'||process.env.GITHUB_REF!=='refs/heads/qa'||process.env.PHASE7_API_URL!==api||process.env.PLAYWRIGHT_TEST_BASE_URL!==front||!local)throw Error('QA isolated only');
const widths=[320,360,375,390,412,414,430,480,768,1024,1280,1440,1920,2048,2400,2560];
function sql(query:string){return execFileSync('mysql',['--protocol=tcp','-h','127.0.0.1','-P','3306','-u','root','--batch','--skip-column-names','solqaryn_qa_route_audit'],{input:query,encoding:'utf8',timeout:15000,env:{...process.env,MYSQL_PWD:local![1]}}).trim();}
test.beforeAll(()=>{
 if(sql("SELECT COUNT(*) FROM Usuarios WHERE NombreUsuario IN ('qa_vis02_platform_reader','qa_vis02_company_reader') AND Activo=1") === '2'){
   expect(sql("SELECT COUNT(*) FROM Empresas WHERE Nombre='QA VIS02 empresa B' AND Activa=1 AND Eliminado=0")).toBe('1');
   expect(sql("SELECT COUNT(*) FROM RolPermisos p JOIN Roles r ON p.RolId=r.Id WHERE r.Nombre IN ('QA VIS02 plataforma lector','QA VIS02 empresa lector')")).toBe('3');return;
 }
 expect(sql("SELECT COUNT(*) FROM Permisos WHERE Codigo='CONFIGURACIONPLATAFORMA.VER' AND Ambito=2 AND Activo=1 AND Eliminado=0")).toBe('1');
 expect(sql("SELECT COUNT(*) FROM Permisos WHERE Codigo IN ('CONFIGURACION.VER','DASHBOARD.VER') AND Ambito=1 AND Activo=1 AND Eliminado=0")).toBe('2');
 const result=sql(`START TRANSACTION;
 INSERT INTO Roles(Nombre,NombreNormalizado,Descripcion,EsSistema,EsAdministrador,Ambito,EmpresaId,Activo,Eliminado,FechaCreacion) VALUES('QA VIS02 plataforma lector','QA VIS02 PLATAFORMA LECTOR','QA desechable',0,0,2,NULL,1,0,UTC_TIMESTAMP());
 SET @pr=LAST_INSERT_ID();
 INSERT INTO Usuarios(NombreUsuario,NombreCompleto,PasswordHash,RolId,Activo,Bloqueado,Eliminado,FechaCreacion) SELECT 'qa_vis02_platform_reader','QA VIS02 lector plataforma',PasswordHash,@pr,1,0,0,UTC_TIMESTAMP() FROM Usuarios WHERE NombreUsuario='qa_platform_master' AND Activo=1;
 SET @pu=LAST_INSERT_ID(); INSERT INTO UsuarioRolesPlataforma(UsuarioId,RolId,Activa,FechaCreacion,FechaActualizacion) VALUES(@pu,@pr,1,UTC_TIMESTAMP(),UTC_TIMESTAMP());
 INSERT INTO RolPermisos(RolId,PermisoId) SELECT @pr,Id FROM Permisos WHERE Codigo='CONFIGURACIONPLATAFORMA.VER' AND Ambito=2 AND Activo=1 AND Eliminado=0;
 INSERT INTO Roles(Nombre,NombreNormalizado,Descripcion,EsSistema,EsAdministrador,Ambito,EmpresaId,Activo,Eliminado,FechaCreacion) VALUES('QA VIS02 empresa lector','QA VIS02 EMPRESA LECTOR','QA desechable',0,0,1,1,1,0,UTC_TIMESTAMP());
 SET @er=LAST_INSERT_ID();
 INSERT INTO Usuarios(NombreUsuario,NombreCompleto,PasswordHash,RolId,Activo,Bloqueado,Eliminado,FechaCreacion) SELECT 'qa_vis02_company_reader','QA VIS02 lector empresa',PasswordHash,@er,1,0,0,UTC_TIMESTAMP() FROM Usuarios WHERE NombreUsuario='e2e_admin' AND Activo=1;
 SET @eu=LAST_INSERT_ID(); INSERT INTO UsuarioEmpresas(UsuarioId,EmpresaId,RolId,Activa,FechaCreacion,FechaActualizacion) VALUES(@eu,1,@er,1,UTC_TIMESTAMP(),UTC_TIMESTAMP());
 INSERT INTO RolPermisos(RolId,PermisoId) SELECT @er,Id FROM Permisos WHERE Codigo IN ('CONFIGURACION.VER','DASHBOARD.VER') AND Ambito=1 AND Activo=1 AND Eliminado=0;
 INSERT INTO Empresas(Nombre,Activa,Eliminado,FechaCreacion,FechaActualizacion) VALUES('QA VIS02 empresa B',1,0,UTC_TIMESTAMP(),UTC_TIMESTAMP());
 SET @eb=LAST_INSERT_ID();
 INSERT INTO Suscripciones(EmpresaId,PlanId,Estado,InicioUtc,FechaCreacion,FechaActualizacion) SELECT @eb,PlanId,1,UTC_TIMESTAMP(),UTC_TIMESTAMP(),UTC_TIMESTAMP() FROM Suscripciones WHERE EmpresaId=1 AND Estado=1 AND FinUtc IS NULL LIMIT 1;
 INSERT INTO Roles(Nombre,NombreNormalizado,Descripcion,EsSistema,EsAdministrador,Ambito,EmpresaId,Activo,Eliminado,FechaCreacion) VALUES('QA VIS02 empresa B editor','QA VIS02 EMPRESA B EDITOR','QA descartable',0,0,1,@eb,1,0,UTC_TIMESTAMP());
 SET @br=LAST_INSERT_ID();
 INSERT INTO Usuarios(NombreUsuario,NombreCompleto,PasswordHash,RolId,Activo,Bloqueado,Eliminado,FechaCreacion) SELECT 'qa_vis02_company_b','QA VIS02 editor B',PasswordHash,@br,1,0,0,UTC_TIMESTAMP() FROM Usuarios WHERE NombreUsuario='e2e_admin' AND Activo=1;
 SET @bu=LAST_INSERT_ID(); INSERT INTO UsuarioEmpresas(UsuarioId,EmpresaId,RolId,Activa,FechaCreacion,FechaActualizacion) VALUES(@bu,@eb,@br,1,UTC_TIMESTAMP(),UTC_TIMESTAMP());
 INSERT INTO RolPermisos(RolId,PermisoId) SELECT @br,Id FROM Permisos WHERE Codigo IN ('CONFIGURACION.VER','CONFIGURACION.EDITAR','DASHBOARD.VER') AND Ambito=1 AND Activo=1 AND Eliminado=0;
 COMMIT; SELECT CONCAT((SELECT COUNT(*) FROM RolPermisos WHERE RolId=@pr),':',(SELECT COUNT(*) FROM RolPermisos WHERE RolId=@er),':',(SELECT COUNT(*) FROM RolPermisos WHERE RolId=@br));`);
 expect(result).toBe('1:2:3');
});
async function login(page:Page,scope:'plataforma'|'empresa',reader:boolean,empresaB=false){
 const user=empresaB?'qa_vis02_company_b':reader?(scope==='plataforma'?'qa_vis02_platform_reader':'qa_vis02_company_reader'):(scope==='plataforma'?process.env.SeedAdmin__Username:process.env.PHASE7_BROWSER_ADMIN_USERNAME);
 const password=process.env.PHASE7_ADMIN_PASSWORD; expect(user&&password).toBeTruthy();
 const writes:string[]=[];
 await page.context().route('**/*',async route=>{
  const u=new URL(route.request().url()),m=route.request().method();
  if(![front,api,'http://localhost:5005'].includes(u.origin))return route.abort();
  if(['GET','HEAD','OPTIONS'].includes(m)||(m==='POST'&&['/auth/login','/auth/renovar','/auth/seleccionar-empresa','/auth/actividad'].includes(u.pathname)))return route.continue();
  writes.push(m+' '+u.pathname);return route.abort();
 });
 await page.goto('/login');
 await page.locator('input[formcontrolname="nombreUsuario"]').fill(user!);
 await page.locator('input[formcontrolname="password"]').fill(password!);
 const [r]=await Promise.all([page.waitForResponse(r=>r.request().method()==='POST'&&new URL(r.url()).pathname==='/auth/login',{timeout:45000}),page.locator('form button[type=submit]').click()]);
 expect(r.ok()).toBe(true);const data=(await r.json()).data;
 expect(data.sesionPlataforma===true).toBe(scope==='plataforma');
 if(scope==='empresa')expect(data.empresaEntradaId).toBe(empresaB?Number(sql("SELECT Id FROM Empresas WHERE Nombre='QA VIS02 empresa B' AND Activa=1 AND Eliminado=0")):1);
 await page.waitForURL(u=>u.pathname!=='/login',{timeout:45000});
 await page.goto(scope==='plataforma'?'/plataforma/configuracion':'/configuracion');
 return writes;
}
const cases=[['plataforma',false,false],['plataforma',true,false],['empresa',false,false],['empresa',true,false],['empresa',false,true]] as const;
for(const [scope,reader,empresaB] of cases){
 test(scope+' '+(reader?'lector':'editor')+(empresaB?' B':' A')+' VIS02 paletas y comparación aislada',async({page})=>{
  test.setTimeout(90000);page.setDefaultTimeout(15000);
  const writes=await login(page,scope,reader,empresaB);
  const editor=page.locator('app-identidad-visual-editor');await expect(editor).toBeVisible({timeout:45000});
  const frame=editor.locator('.preview-frame'),style=()=>frame.evaluate(el=>el.getAttribute('style'));
  const initial=await style();expect(initial).toContain('--preview-primary');
  if(empresaB){await expect(editor.locator('.editor-context')).toContainText('QA VIS02 empresa B');expect(initial).not.toContain('#223344');expect(initial).not.toContain('#445566');}
  await editor.getByRole('button',{name:'Filtrar Todas',exact:true}).click();
  await expect(editor.getByRole('button',{name:'Filtrar Todas',exact:true})).toHaveAttribute('aria-pressed','true');
  await expect(editor.locator('.palette-grid button')).toHaveCount(20);
  await expect(editor.getByRole('button',{name:'Borgoña',exact:true})).toBeVisible();await expect(editor.getByRole('button',{name:'Champagne',exact:true})).toBeVisible();await expect(editor.getByRole('button',{name:'Plata',exact:true})).toBeVisible();
  const alt=editor.getByRole('button',{name:'Borgoña',exact:true});
  if(reader){
    await expect(alt).toBeDisabled();await expect(editor.getByRole('button',{name:'Personalizada',exact:true})).toBeDisabled();
    await editor.getByRole('button',{name:'Guardado',exact:true}).click();await editor.getByRole('button',{name:'Borrador',exact:true}).click();await expect.poll(style).toBe(initial);
  }else{
    for(const detail of await editor.locator('details').all())if(!(await detail.evaluate(el=>(el as HTMLDetailsElement).open)))await detail.locator('summary').click();
    const primary=scope==='plataforma'?editor.getByRole('textbox',{name:'Color primario en formato hexadecimal',exact:true}):editor.locator('mat-form-field').filter({hasText:'Color primario'}).locator('input');
    const secondary=scope==='plataforma'?editor.getByRole('textbox',{name:'Color secundario en formato hexadecimal',exact:true}):editor.locator('mat-form-field').filter({hasText:'Color secundario'}).locator('input');
    await primary.fill('#223344');await secondary.fill('#445566');
    await expect(editor.getByText('Cambios sin guardar',{exact:false})).toBeVisible();
    await expect.poll(()=>frame.evaluate(el=>(el as HTMLElement).style.getPropertyValue('--preview-primary-dark'))).toBe('#445566');
    await alt.click();await expect.poll(()=>frame.evaluate(el=>(el as HTMLElement).style.getPropertyValue('--preview-primary-dark'))).toBe('#5c243b');
    await editor.getByRole('button',{name:'Guardado',exact:true}).click();await expect.poll(style).toBe(initial);
    await editor.getByRole('button',{name:'Borrador',exact:true}).click();await expect.poll(()=>frame.evaluate(el=>(el as HTMLElement).style.getPropertyValue('--preview-primary-dark'))).toBe('#5c243b');
    await editor.getByRole('button',{name:'Personalizada',exact:true}).click();await expect.poll(()=>frame.evaluate(el=>(el as HTMLElement).style.getPropertyValue('--preview-primary-dark'))).toBe('#445566');
    await expect(editor.getByText('Cambios sin guardar',{exact:false})).toBeVisible();
  }
  await editor.getByRole('button',{name:'Web pública',exact:true}).click();await editor.getByRole('button',{name:'Móvil',exact:true}).click();
  await expect(editor.locator('.preview-frame.mobile .sample-public')).toBeVisible();
  for(const width of widths){await page.setViewportSize({width,height:900});await expect.poll(()=>page.evaluate(()=>document.documentElement.scrollWidth-innerWidth),{message:'Ancho '+width}).toBeLessThanOrEqual(2);
    for(const part of await editor.locator('.editor-layout,.editor-panel,.preview-frame,details,.palette-grid').all())expect(await part.evaluate(el=>el.scrollWidth<=el.clientWidth+2)).toBe(true);
  }
  if(!reader){
    await editor.getByRole('button',{name:scope==='plataforma'?'Cancelar':'Cancelar cambios de tema',exact:true}).click();
    const dialog=page.locator('.solqaryn-modal--s');await expect(dialog).toBeVisible();await dialog.getByRole('button',{name:'Descartar cambios',exact:true}).click();
    await expect(editor.getByText('Sin cambios pendientes',{exact:false})).toBeVisible();await expect.poll(style).toBe(initial);await expect(editor.getByRole('button',{name:'Personalizada',exact:true})).toBeDisabled();
  }
  expect(writes).toEqual([]);console.log('QA_VIS02_CASE_PASS '+scope+' '+reader+' '+empresaB);
 });
}
