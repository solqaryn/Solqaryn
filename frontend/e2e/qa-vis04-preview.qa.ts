import {test,expect,Page} from '@playwright/test';
import {execFileSync} from 'node:child_process';
const front='http://127.0.0.1:4200',api='http://127.0.0.1:5005';
const local=/^Server=127\.0\.0\.1;Port=3306;Database=solqaryn_qa_route_audit;User=root;Password=([^;]+);SslMode=Required;$/.exec(process.env.ConnectionStrings__DefaultConnection||'');
if(process.env.CI!=='true'||process.env.GITHUB_REPOSITORY!=='solqaryn/Solqaryn'||process.env.GITHUB_REF!=='refs/heads/qa'||process.env.PHASE7_API_URL!==api||process.env.PLAYWRIGHT_TEST_BASE_URL!==front||!local)throw Error('QA isolated only');
const widths=[320,360,375,390,412,414,430,480,768,1024,1280,1440,1920,2048,2400,2560];
function sql(query:string){return execFileSync('mysql',['--protocol=tcp','-h','127.0.0.1','-P','3306','-u','root','--batch','--skip-column-names','solqaryn_qa_route_audit'],{input:query,encoding:'utf8',timeout:15000,env:{...process.env,MYSQL_PWD:local![1]}}).trim();}
test.beforeAll(()=>{
 if(sql("SELECT COUNT(*) FROM Usuarios WHERE NombreUsuario IN ('qa_vis04_platform_reader','qa_vis04_company_reader') AND Activo=1") === '2'){
   expect(sql("SELECT COUNT(*) FROM Empresas WHERE Nombre='QA VIS04 empresa B' AND Activa=1 AND Eliminado=0")).toBe('1');
   expect(sql("SELECT COUNT(*) FROM RolPermisos p JOIN Roles r ON p.RolId=r.Id WHERE r.Nombre IN ('QA VIS04 plataforma lector','QA VIS04 empresa lector')")).toBe('3');return;
 }
 expect(sql("SELECT COUNT(*) FROM Permisos WHERE Codigo='CONFIGURACIONPLATAFORMA.VER' AND Ambito=2 AND Activo=1 AND Eliminado=0")).toBe('1');
 expect(sql("SELECT COUNT(*) FROM Permisos WHERE Codigo IN ('CONFIGURACION.VER','DASHBOARD.VER') AND Ambito=1 AND Activo=1 AND Eliminado=0")).toBe('2');
 const result=sql(`START TRANSACTION;
 INSERT INTO Roles(Nombre,NombreNormalizado,Descripcion,EsSistema,EsAdministrador,Ambito,EmpresaId,Activo,Eliminado,FechaCreacion) VALUES('QA VIS04 plataforma lector','QA VIS04 PLATAFORMA LECTOR','QA desechable',0,0,2,NULL,1,0,UTC_TIMESTAMP());
 SET @pr=LAST_INSERT_ID();
 INSERT INTO Usuarios(NombreUsuario,NombreCompleto,PasswordHash,RolId,Activo,Bloqueado,Eliminado,FechaCreacion) SELECT 'qa_vis04_platform_reader','QA VIS04 lector plataforma',PasswordHash,@pr,1,0,0,UTC_TIMESTAMP() FROM Usuarios WHERE NombreUsuario='qa_platform_master' AND Activo=1;
 SET @pu=LAST_INSERT_ID(); INSERT INTO UsuarioRolesPlataforma(UsuarioId,RolId,Activa,FechaCreacion,FechaActualizacion) VALUES(@pu,@pr,1,UTC_TIMESTAMP(),UTC_TIMESTAMP());
 INSERT INTO RolPermisos(RolId,PermisoId) SELECT @pr,Id FROM Permisos WHERE Codigo='CONFIGURACIONPLATAFORMA.VER' AND Ambito=2 AND Activo=1 AND Eliminado=0;
 INSERT INTO Roles(Nombre,NombreNormalizado,Descripcion,EsSistema,EsAdministrador,Ambito,EmpresaId,Activo,Eliminado,FechaCreacion) VALUES('QA VIS04 empresa lector','QA VIS04 EMPRESA LECTOR','QA desechable',0,0,1,1,1,0,UTC_TIMESTAMP());
 SET @er=LAST_INSERT_ID();
 INSERT INTO Usuarios(NombreUsuario,NombreCompleto,PasswordHash,RolId,Activo,Bloqueado,Eliminado,FechaCreacion) SELECT 'qa_vis04_company_reader','QA VIS04 lector empresa',PasswordHash,@er,1,0,0,UTC_TIMESTAMP() FROM Usuarios WHERE NombreUsuario='e2e_admin' AND Activo=1;
 SET @eu=LAST_INSERT_ID(); INSERT INTO UsuarioEmpresas(UsuarioId,EmpresaId,RolId,Activa,FechaCreacion,FechaActualizacion) VALUES(@eu,1,@er,1,UTC_TIMESTAMP(),UTC_TIMESTAMP());
 INSERT INTO RolPermisos(RolId,PermisoId) SELECT @er,Id FROM Permisos WHERE Codigo IN ('CONFIGURACION.VER','DASHBOARD.VER') AND Ambito=1 AND Activo=1 AND Eliminado=0;
 INSERT INTO Empresas(Nombre,Activa,Eliminado,FechaCreacion,FechaActualizacion) VALUES('QA VIS04 empresa B',1,0,UTC_TIMESTAMP(),UTC_TIMESTAMP());
 SET @eb=LAST_INSERT_ID();
 INSERT INTO Suscripciones(EmpresaId,PlanId,Estado,InicioUtc,FechaCreacion,FechaActualizacion) SELECT @eb,PlanId,1,UTC_TIMESTAMP(),UTC_TIMESTAMP(),UTC_TIMESTAMP() FROM Suscripciones WHERE EmpresaId=1 AND Estado=1 AND FinUtc IS NULL LIMIT 1;
 INSERT INTO Roles(Nombre,NombreNormalizado,Descripcion,EsSistema,EsAdministrador,Ambito,EmpresaId,Activo,Eliminado,FechaCreacion) VALUES('QA VIS04 empresa B editor','QA VIS04 EMPRESA B EDITOR','QA descartable',0,0,1,@eb,1,0,UTC_TIMESTAMP());
 SET @br=LAST_INSERT_ID();
 INSERT INTO Usuarios(NombreUsuario,NombreCompleto,PasswordHash,RolId,Activo,Bloqueado,Eliminado,FechaCreacion) SELECT 'qa_vis04_company_b','QA VIS04 editor B',PasswordHash,@br,1,0,0,UTC_TIMESTAMP() FROM Usuarios WHERE NombreUsuario='e2e_admin' AND Activo=1;
 SET @bu=LAST_INSERT_ID(); INSERT INTO UsuarioEmpresas(UsuarioId,EmpresaId,RolId,Activa,FechaCreacion,FechaActualizacion) VALUES(@bu,@eb,@br,1,UTC_TIMESTAMP(),UTC_TIMESTAMP());
 INSERT INTO RolPermisos(RolId,PermisoId) SELECT @br,Id FROM Permisos WHERE Codigo IN ('CONFIGURACION.VER','CONFIGURACION.EDITAR','DASHBOARD.VER') AND Ambito=1 AND Activo=1 AND Eliminado=0;
 COMMIT; SELECT CONCAT((SELECT COUNT(*) FROM RolPermisos WHERE RolId=@pr),':',(SELECT COUNT(*) FROM RolPermisos WHERE RolId=@er),':',(SELECT COUNT(*) FROM RolPermisos WHERE RolId=@br));`);
 expect(result).toBe('1:2:3');
});
async function login(page:Page,scope:'plataforma'|'empresa',reader:boolean,empresaB=false){
 const user=empresaB?'qa_vis04_company_b':reader?(scope==='plataforma'?'qa_vis04_platform_reader':'qa_vis04_company_reader'):(scope==='plataforma'?process.env.SeedAdmin__Username:process.env.PHASE7_BROWSER_ADMIN_USERNAME);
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
 if(scope==='empresa')expect(data.empresaEntradaId).toBe(empresaB?Number(sql("SELECT Id FROM Empresas WHERE Nombre='QA VIS04 empresa B' AND Activa=1 AND Eliminado=0")):1);
 await page.waitForURL(u=>u.pathname!=='/login',{timeout:45000});
 await page.goto(scope==='plataforma'?'/plataforma/configuracion':'/configuracion');
 return writes;
}
const fields=[
 ['Color primario','--preview-primary','.sample-brand','backgroundColor'],
 ['Color secundario','--preview-primary-dark','.sample-bars i','backgroundColor'],
 ['Color de acento','--preview-accent','.sample-image','backgroundColor'],
 ['Fondo principal','--preview-bg','.sample-main','backgroundColor'],
 ['Fondo de tarjetas','--preview-surface','.sample-cards article','backgroundColor'],
 ['Menú lateral','--preview-sidebar','.sample-menu','backgroundColor'],
 ['Barra superior','--preview-topbar','.sample-bar','backgroundColor'],
 ['Encabezados','--preview-heading','.sample-main h4','color'],
 ['Botones principales','--preview-button','.sample-form .sample-action','backgroundColor'],
 ['Texto principal','--preview-text','.sample-form input','color'],
 ['Texto secundario','--preview-text-muted','.sample-cards span','color'],
 ['Éxito','--preview-success','.sample-success','backgroundColor'],
 ['Advertencia','--preview-warning','.sample-warning','backgroundColor'],
 ['Error','--preview-danger','.sample-danger','backgroundColor'],
 ['Información','--preview-info','.sample-info','backgroundColor']
] as const;
const rgb=(hex:string)=>'rgb('+[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16)).join(', ')+')';
const testColors=['#112233','#223344','#334455','#445566','#556677','#667788','#778899','#8899aa','#99aabb','#aabbcc','#bbccdd','#137346','#a65c12','#b83042','#2957ab'];
const cases=[['plataforma',false,false],['plataforma',true,false],['empresa',false,false],['empresa',true,false],['empresa',false,true]] as const;
for(const [scope,reader,empresaB] of cases){
 test(scope+' '+(reader?'lector':'editor')+(empresaB?' B':' A')+' VIS04 sandbox de preview',async({page})=>{
  test.setTimeout(120000);page.setDefaultTimeout(15000);
  const writes=await login(page,scope,reader,empresaB);
  const e=page.locator('app-identidad-visual-editor');await expect(e).toBeVisible({timeout:45000});
  if(scope==='empresa')await expect(e.getByText('Herencia sin confirmar',{exact:false})).toHaveCount(0);
  const frame=e.locator('.preview-frame'),style=()=>frame.evaluate(el=>el.getAttribute('style'));
  const initial=await style(),root=await page.evaluate(()=>document.documentElement.style.cssText),url=page.url();
  expect(initial).toContain('--preview-primary');if(empresaB){await expect(e.locator('.editor-context')).toContainText('QA VIS04 empresa B');expect(initial).not.toContain('#112233');}
  await expect(frame.locator('.sample-form input[readonly]')).toBeVisible();await expect(frame.locator('a,form,button[type=submit]')).toHaveCount(0);
  for(const detail of await e.locator('details').all())if(!(await detail.evaluate(el=>(el as HTMLDetailsElement).open)))await detail.locator('summary').click();
  const primary=scope==='plataforma'?e.getByRole('textbox',{name:'Color primario en formato hexadecimal',exact:true}):e.locator('mat-form-field').filter({hasText:'Color primario'}).locator('input');
  if(reader){await expect(primary).toBeDisabled();await expect(e.getByRole('button',{name:'Natural',exact:true})).toBeDisabled();}
  else{
    await e.getByRole('button',{name:empresaB?'Natural':'Elegante',exact:true}).click();
    await expect.poll(()=>frame.evaluate(el=>(el as HTMLElement).style.getPropertyValue('--preview-primary'))).toBe(empresaB?'#14532d':'#0b2d62');
    for(const [n,[label]] of fields.entries()){
      const control=scope==='plataforma'?e.getByRole('textbox',{name:label+' en formato hexadecimal',exact:true}):e.locator('mat-form-field').filter({hasText:label}).locator('input');
      await control.fill(testColors[n]);
    }
    for(const [n,[,token,selector,property]] of fields.entries()){
      await expect.poll(()=>frame.evaluate((el,key)=>(el as HTMLElement).style.getPropertyValue(key),token)).toBe(testColors[n]);
      if(token==='--preview-accent')continue;
      await expect.poll(()=>frame.locator(selector).first().evaluate((el,key)=>getComputedStyle(el)[key as 'color'|'backgroundColor'],property)).toBe(rgb(testColors[n]));
    }
    await expect(e.getByText('Cambios sin guardar',{exact:false})).toBeVisible();
    expect(await page.evaluate(()=>document.documentElement.style.cssText)).toBe(root);
  }
  await e.getByRole('button',{name:'Web pública',exact:true}).click();await e.getByRole('button',{name:'Móvil',exact:true}).click();
  await expect(frame.locator('.sample-public')).toBeVisible();await expect(frame.locator('.sample-search input[readonly]')).toBeVisible();
  await expect(frame.locator('.sample-categories span')).toHaveCount(3);await expect(frame.locator('.sample-product')).toBeVisible();
  await expect(frame.locator('a,form,button[type=submit]')).toHaveCount(0);
  if(!reader){
    await expect.poll(()=>frame.locator('.sample-image').evaluate(el=>getComputedStyle(el).backgroundColor)).toBe(rgb(testColors[2]));
    await expect.poll(()=>frame.locator('.sample-categories span').first().evaluate(el=>getComputedStyle(el).backgroundColor)).toBe(rgb(testColors[1]));
    await expect.poll(()=>frame.locator('.sample-action').evaluate(el=>getComputedStyle(el).backgroundColor)).toBe(rgb(testColors[8]));
  }
  for(const width of widths){await page.setViewportSize({width,height:900});await expect.poll(()=>page.evaluate(()=>document.documentElement.scrollWidth-innerWidth),{message:'Ancho '+width}).toBeLessThanOrEqual(2);
    for(const part of await e.locator('.editor-layout,.editor-panel,.preview-frame,details,.palette-grid').all())expect(await part.evaluate(el=>el.scrollWidth<=el.clientWidth+2)).toBe(true);
  }
  await e.getByRole('button',{name:'ERP',exact:true}).click();await e.getByRole('button',{name:'Escritorio',exact:true}).click();await expect(frame.locator('.sample-erp')).toBeVisible();
  await expect(frame).not.toHaveClass(/mobile/);
  expect(page.url()).toBe(url);
  if(!reader){
    await e.getByRole('button',{name:'Guardado',exact:true}).click();await expect.poll(style).toBe(initial);
    await e.getByRole('button',{name:'Borrador',exact:true}).click();
    await e.getByRole('button',{name:scope==='plataforma'?'Cancelar':'Cancelar cambios de tema',exact:true}).click();
    const dialog=page.locator('.solqaryn-modal--s');await expect(dialog).toBeVisible();await dialog.getByRole('button',{name:'Descartar cambios',exact:true}).click();
    await expect(e.getByText('Sin cambios pendientes',{exact:false})).toBeVisible();await expect.poll(style).toBe(initial);
  }
  expect(await page.evaluate(()=>document.documentElement.style.cssText)).toBe(root);
  expect(writes).toEqual([]);console.log('QA_VIS04_CASE_PASS '+scope+' '+reader+' '+empresaB);
 });
}
