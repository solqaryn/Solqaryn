import {test,expect,Page} from '@playwright/test';
import {execFileSync} from 'node:child_process';
const front='http://127.0.0.1:4200',api='http://127.0.0.1:5005';
const local=/^Server=127\.0\.0\.1;Port=3306;Database=solqaryn_qa_route_audit;User=root;Password=([^;]+);SslMode=Required;$/.exec(process.env.ConnectionStrings__DefaultConnection||'');
if(process.env.CI!=='true'||process.env.GITHUB_REPOSITORY!=='solqaryn/Solqaryn'||process.env.GITHUB_REF!=='refs/heads/qa'||process.env.PHASE7_API_URL!==api||process.env.PLAYWRIGHT_TEST_BASE_URL!==front||!local)throw Error('QA isolated only');
const widths=[320,360,375,390,412,414,430,480,768,1024,1280,1440,1920,2048,2400,2560];
function sql(query:string){return execFileSync('mysql',['--protocol=tcp','-h','127.0.0.1','-P','3306','-u','root','--batch','--skip-column-names','solqaryn_qa_route_audit'],{input:query,encoding:'utf8',timeout:15000,env:{...process.env,MYSQL_PWD:local![1]}}).trim();}
test.beforeAll(()=>{
 if(sql("SELECT COUNT(*) FROM Usuarios WHERE NombreUsuario IN ('qa_vis03_platform_reader','qa_vis03_company_reader') AND Activo=1") === '2'){
   expect(sql("SELECT COUNT(*) FROM Empresas WHERE Nombre='QA VIS03 empresa B' AND Activa=1 AND Eliminado=0")).toBe('1');
   expect(sql("SELECT COUNT(*) FROM RolPermisos p JOIN Roles r ON p.RolId=r.Id WHERE r.Nombre IN ('QA VIS03 plataforma lector','QA VIS03 empresa lector')")).toBe('3');return;
 }
 expect(sql("SELECT COUNT(*) FROM Permisos WHERE Codigo='CONFIGURACIONPLATAFORMA.VER' AND Ambito=2 AND Activo=1 AND Eliminado=0")).toBe('1');
 expect(sql("SELECT COUNT(*) FROM Permisos WHERE Codigo IN ('CONFIGURACION.VER','DASHBOARD.VER') AND Ambito=1 AND Activo=1 AND Eliminado=0")).toBe('2');
 const result=sql(`START TRANSACTION;
 INSERT INTO Roles(Nombre,NombreNormalizado,Descripcion,EsSistema,EsAdministrador,Ambito,EmpresaId,Activo,Eliminado,FechaCreacion) VALUES('QA VIS03 plataforma lector','QA VIS03 PLATAFORMA LECTOR','QA desechable',0,0,2,NULL,1,0,UTC_TIMESTAMP());
 SET @pr=LAST_INSERT_ID();
 INSERT INTO Usuarios(NombreUsuario,NombreCompleto,PasswordHash,RolId,Activo,Bloqueado,Eliminado,FechaCreacion) SELECT 'qa_vis03_platform_reader','QA VIS03 lector plataforma',PasswordHash,@pr,1,0,0,UTC_TIMESTAMP() FROM Usuarios WHERE NombreUsuario='qa_platform_master' AND Activo=1;
 SET @pu=LAST_INSERT_ID(); INSERT INTO UsuarioRolesPlataforma(UsuarioId,RolId,Activa,FechaCreacion,FechaActualizacion) VALUES(@pu,@pr,1,UTC_TIMESTAMP(),UTC_TIMESTAMP());
 INSERT INTO RolPermisos(RolId,PermisoId) SELECT @pr,Id FROM Permisos WHERE Codigo='CONFIGURACIONPLATAFORMA.VER' AND Ambito=2 AND Activo=1 AND Eliminado=0;
 INSERT INTO Roles(Nombre,NombreNormalizado,Descripcion,EsSistema,EsAdministrador,Ambito,EmpresaId,Activo,Eliminado,FechaCreacion) VALUES('QA VIS03 empresa lector','QA VIS03 EMPRESA LECTOR','QA desechable',0,0,1,1,1,0,UTC_TIMESTAMP());
 SET @er=LAST_INSERT_ID();
 INSERT INTO Usuarios(NombreUsuario,NombreCompleto,PasswordHash,RolId,Activo,Bloqueado,Eliminado,FechaCreacion) SELECT 'qa_vis03_company_reader','QA VIS03 lector empresa',PasswordHash,@er,1,0,0,UTC_TIMESTAMP() FROM Usuarios WHERE NombreUsuario='e2e_admin' AND Activo=1;
 SET @eu=LAST_INSERT_ID(); INSERT INTO UsuarioEmpresas(UsuarioId,EmpresaId,RolId,Activa,FechaCreacion,FechaActualizacion) VALUES(@eu,1,@er,1,UTC_TIMESTAMP(),UTC_TIMESTAMP());
 INSERT INTO RolPermisos(RolId,PermisoId) SELECT @er,Id FROM Permisos WHERE Codigo IN ('CONFIGURACION.VER','DASHBOARD.VER') AND Ambito=1 AND Activo=1 AND Eliminado=0;
 INSERT INTO Empresas(Nombre,Activa,Eliminado,FechaCreacion,FechaActualizacion) VALUES('QA VIS03 empresa B',1,0,UTC_TIMESTAMP(),UTC_TIMESTAMP());
 SET @eb=LAST_INSERT_ID();
 INSERT INTO Suscripciones(EmpresaId,PlanId,Estado,InicioUtc,FechaCreacion,FechaActualizacion) SELECT @eb,PlanId,1,UTC_TIMESTAMP(),UTC_TIMESTAMP(),UTC_TIMESTAMP() FROM Suscripciones WHERE EmpresaId=1 AND Estado=1 AND FinUtc IS NULL LIMIT 1;
 INSERT INTO Roles(Nombre,NombreNormalizado,Descripcion,EsSistema,EsAdministrador,Ambito,EmpresaId,Activo,Eliminado,FechaCreacion) VALUES('QA VIS03 empresa B editor','QA VIS03 EMPRESA B EDITOR','QA descartable',0,0,1,@eb,1,0,UTC_TIMESTAMP());
 SET @br=LAST_INSERT_ID();
 INSERT INTO Usuarios(NombreUsuario,NombreCompleto,PasswordHash,RolId,Activo,Bloqueado,Eliminado,FechaCreacion) SELECT 'qa_vis03_company_b','QA VIS03 editor B',PasswordHash,@br,1,0,0,UTC_TIMESTAMP() FROM Usuarios WHERE NombreUsuario='e2e_admin' AND Activo=1;
 SET @bu=LAST_INSERT_ID(); INSERT INTO UsuarioEmpresas(UsuarioId,EmpresaId,RolId,Activa,FechaCreacion,FechaActualizacion) VALUES(@bu,@eb,@br,1,UTC_TIMESTAMP(),UTC_TIMESTAMP());
 INSERT INTO RolPermisos(RolId,PermisoId) SELECT @br,Id FROM Permisos WHERE Codigo IN ('CONFIGURACION.VER','CONFIGURACION.EDITAR','DASHBOARD.VER') AND Ambito=1 AND Activo=1 AND Eliminado=0;
 COMMIT; SELECT CONCAT((SELECT COUNT(*) FROM RolPermisos WHERE RolId=@pr),':',(SELECT COUNT(*) FROM RolPermisos WHERE RolId=@er),':',(SELECT COUNT(*) FROM RolPermisos WHERE RolId=@br));`);
 expect(result).toBe('1:2:3');
});
async function login(page:Page,scope:'plataforma'|'empresa',reader:boolean,empresaB=false,allowThemeWrite=false){
 const user=empresaB?'qa_vis03_company_b':reader?(scope==='plataforma'?'qa_vis03_platform_reader':'qa_vis03_company_reader'):(scope==='plataforma'?process.env.SeedAdmin__Username:process.env.PHASE7_BROWSER_ADMIN_USERNAME);
 const password=process.env.PHASE7_ADMIN_PASSWORD; expect(user&&password).toBeTruthy();
 const writes:string[]=[];
 await page.context().route('**/*',async route=>{
  const u=new URL(route.request().url()),m=route.request().method();
  if(![front,api,'http://localhost:5005'].includes(u.origin))return route.abort();
  if(['GET','HEAD','OPTIONS'].includes(m)||(m==='POST'&&['/auth/login','/auth/renovar','/auth/seleccionar-empresa','/auth/actividad'].includes(u.pathname)))return route.continue();
  writes.push(m+' '+u.pathname);
  if(allowThemeWrite&&empresaB&&m==='PUT'&&u.pathname==='/empresa-configuracion/tenant/'+sql("SELECT Id FROM Empresas WHERE Nombre='QA VIS03 empresa B' AND Activa=1 AND Eliminado=0")){
    if(route.request().postDataJSON()?.seccion==='tema')return route.continue();
  }
  return route.abort();
 });
 await page.goto('/login');
 await page.locator('input[formcontrolname="nombreUsuario"]').fill(user!);
 await page.locator('input[formcontrolname="password"]').fill(password!);
 const [r]=await Promise.all([page.waitForResponse(r=>r.request().method()==='POST'&&new URL(r.url()).pathname==='/auth/login',{timeout:45000}),page.locator('form button[type=submit]').click()]);
 expect(r.ok()).toBe(true);const data=(await r.json()).data;
 expect(data.sesionPlataforma===true).toBe(scope==='plataforma');
 if(scope==='empresa')expect(data.empresaEntradaId).toBe(empresaB?Number(sql("SELECT Id FROM Empresas WHERE Nombre='QA VIS03 empresa B' AND Activa=1 AND Eliminado=0")):1);
 await page.waitForURL(u=>u.pathname!=='/login',{timeout:45000});
 await page.goto(scope==='plataforma'?'/plataforma/configuracion':'/configuracion');
 return writes;
}
const cases=[['plataforma',false,false],['plataforma',true,false],['empresa',false,false],['empresa',true,false],['empresa',false,true]] as const;
for(const [scope,reader,empresaB] of cases){
 test(scope+' '+(reader?'lector':'editor')+(empresaB?' B':' A')+' VIS03 herencia y restauración selectiva aislada',async({page})=>{
  test.setTimeout(90000);page.setDefaultTimeout(15000);
  const writes=await login(page,scope,reader,empresaB);
  const editor=page.locator('app-identidad-visual-editor');await expect(editor).toBeVisible({timeout:45000});
  const frame=editor.locator('.preview-frame'),style=()=>frame.evaluate(el=>el.getAttribute('style'));
  if(scope==='empresa')await expect(editor.getByText('Herencia sin confirmar',{exact:false})).toHaveCount(0);
  const initial=await style();expect(initial).toContain('--preview-primary');
  if(empresaB){await expect(editor.locator('.editor-context')).toContainText('QA VIS03 empresa B');expect(initial).not.toContain('#223344');expect(initial).not.toContain('#445566');}
  for(const detail of await editor.locator('details').all())if(!(await detail.evaluate(el=>(el as HTMLDetailsElement).open)))await detail.locator('summary').click();
  await expect(editor.locator('[data-campo-origen]')).toHaveCount(15);
  const orig=editor.locator('[data-campo-origen=colorPrimario]');
  const primary=scope==='plataforma'?editor.getByRole('textbox',{name:'Color primario en formato hexadecimal',exact:true}):editor.locator('mat-form-field').filter({hasText:'Color primario'}).locator('input');
  const secondary=scope==='plataforma'?editor.getByRole('textbox',{name:'Color secundario en formato hexadecimal',exact:true}):editor.locator('mat-form-field').filter({hasText:'Color secundario'}).locator('input');
  if(scope==='empresa')await expect(orig).not.toContainText('sin confirmar');
  const initialPrimary=await primary.inputValue();
  if(reader){
    await expect(primary).toBeDisabled();
    await expect(editor.getByRole('button',{name:'Restaurar campo Color primario',exact:true})).toBeDisabled();
    if(scope==='empresa')await expect(editor.getByRole('button',{name:'Heredar Color primario',exact:true})).toBeDisabled();
  }else{
    await primary.fill('#223344');await secondary.fill('#445566');
    await expect(orig).toContainText('Borrador propio');await expect(orig).toContainText('#223344');
    await primary.fill('#xyz');await expect(orig).toContainText('HEX inválido');
    await expect(editor.getByRole('button',{name:scope==='plataforma'?'Guardar colores':'Guardar tema',exact:true})).toBeDisabled();
    await primary.fill('#abc');await expect(orig).toContainText('#aabbcc');
    await editor.getByRole('button',{name:'Restaurar campo Color primario',exact:true}).click();
    await expect(primary).toHaveValue(initialPrimary);await expect(secondary).toHaveValue('#445566');
    if(scope==='empresa'){
      await primary.fill('#223344');
      await editor.getByRole('button',{name:'Heredar Color primario',exact:true}).click();
      await expect(primary).toHaveValue('');await expect(orig).toContainText('Heredado de plataforma');
      await expect(secondary).toHaveValue('#445566');
      const global=await (await page.request.get(api+'/tema-visual')).json();
      await expect(orig).toContainText(global.data.colorPrimario.toLowerCase());
      await expect.poll(()=>frame.evaluate(el=>(el as HTMLElement).style.getPropertyValue('--preview-primary'))).toBe(global.data.colorPrimario.toLowerCase());
      const visual=editor.getByLabel('Color primario selector visual',{exact:true});
      await visual.fill('#334455');await expect(primary).toHaveValue('#334455');
    }
    await secondary.focus();await page.keyboard.press('Tab');expect(await page.evaluate(()=>document.activeElement!==document.body)).toBe(true);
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
    await expect(editor.getByText('Sin cambios pendientes',{exact:false})).toBeVisible();await expect.poll(style).toBe(initial);
  }
  expect(writes).toEqual([]);console.log('QA_VIS03_CASE_PASS '+scope+' '+reader+' '+empresaB);
 });
}

test('empresa B VIS03 concurrencia, formato y autorización en API aislada',async({browser})=>{
 test.setTimeout(120000);
 const a=await browser.newContext(),b=await browser.newContext();
 try{
   const p=await a.newPage(),q=await b.newPage();
   const writesA=await login(p,'empresa',false,true,true),writesB=await login(q,'empresa',false,true,true);
   const ea=p.locator('app-identidad-visual-editor'),eb=q.locator('app-identidad-visual-editor');
   await expect(ea).toBeVisible({timeout:45000});await expect(eb).toBeVisible({timeout:45000});
   const primary=(page:Page)=>page.locator('app-identidad-visual-editor mat-form-field').filter({hasText:'Color primario'}).locator('input');
   const id=sql("SELECT Id FROM Empresas WHERE Nombre='QA VIS03 empresa B' AND Activa=1 AND Eliminado=0");
   const route='/empresa-configuracion/tenant/'+id;
   await primary(p).fill('#223344');await primary(q).fill('#445566');
   async function submit(page:Page){
     const ed=page.locator('app-identidad-visual-editor');
     await ed.getByRole('button',{name:'Guardar tema',exact:true}).click();
     const dialog=page.locator('.solqaryn-modal--s');await expect(dialog).toBeVisible();
     const [res]=await Promise.all([page.waitForResponse(r=>r.request().method()==='PUT'&&new URL(r.url()).pathname===route),dialog.getByRole('button',{name:'Guardar cambios',exact:true}).click()]);
     return res;
   }
   const r1=await submit(p);expect(r1.ok()).toBe(true);
   const fresh=(await r1.json()).data;expect(fresh.identidadVisual.tema.colorPrimario).toBe('#223344');
   const req=r1.request(),all=await req.allHeaders(),payload=req.postDataJSON();
   const headers=Object.fromEntries(Object.entries(all).filter(([k])=>['authorization','cookie','origin','content-type','x-empresa-id','x-tenant-id'].includes(k)));
   const r2=await submit(q);expect(r2.status()).toBe(409);
   await expect(eb.getByRole('button',{name:'Guardar tema',exact:true})).toBeDisabled();
   const invalid={...payload,version:fresh.version,identidadVisual:{...payload.identidadVisual,tema:{...payload.identidadVisual.tema,colorPrimario:'invalid'}}};
   const bad=await a.request.put(api+route,{headers,data:invalid});expect(bad.status()).toBe(400);
   const cross=await a.request.put(api+'/empresa-configuracion/tenant/1',{headers,data:{...payload,version:fresh.version}});expect(cross.status()).toBe(403);
   const recheck=await a.request.get(api+route,{headers});expect(recheck.ok()).toBe(true);const stored=(await recheck.json()).data;
   expect(stored.version).toBe(fresh.version);expect(stored.identidadVisual.tema.colorPrimario).toBe('#223344');
   expect(writesA).toEqual(['PUT '+route]);expect(writesB).toEqual(['PUT '+route]);
   console.log('QA_VIS03_CONCURRENCY_FORMAT_RBAC=PASS');
 }finally{await a.close();await b.close();}
});
