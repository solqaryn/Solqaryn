import {test,expect,Page} from '@playwright/test';
import {execFileSync} from 'node:child_process';
const front='http://127.0.0.1:4200',api='http://127.0.0.1:5005';
const local=/^Server=127\.0\.0\.1;Port=3306;Database=solqaryn_qa_route_audit;User=root;Password=([^;]+);SslMode=Required;$/.exec(process.env.ConnectionStrings__DefaultConnection||'');
if(process.env.CI!=='true'||process.env.GITHUB_REPOSITORY!=='solqaryn/Solqaryn'||process.env.GITHUB_REF!=='refs/heads/qa'||process.env.PHASE7_API_URL!==api||process.env.PLAYWRIGHT_TEST_BASE_URL!==front||!local)throw Error('QA isolated only');
const widths=[320,360,375,390,412,414,430,480,768,1024,1280,1440,1920,2048,2400,2560];
function sql(query:string){return execFileSync('mysql',['--protocol=tcp','-h','127.0.0.1','-P','3306','-u','root','--batch','--skip-column-names','solqaryn_qa_route_audit'],{input:query,encoding:'utf8',timeout:15000,env:{...process.env,MYSQL_PWD:local![1]}}).trim();}
test.beforeAll(()=>{
 if(sql("SELECT COUNT(*) FROM Usuarios WHERE NombreUsuario IN ('qa_vis01_platform_reader','qa_vis01_company_reader') AND Activo=1") === '2'){
   expect(sql("SELECT COUNT(*) FROM RolPermisos p JOIN Roles r ON p.RolId=r.Id WHERE r.Nombre IN ('QA VIS01 plataforma lector','QA VIS01 empresa lector')")).toBe('3');return;
 }
 expect(sql("SELECT COUNT(*) FROM Permisos WHERE Codigo='CONFIGURACIONPLATAFORMA.VER' AND Ambito=2 AND Activo=1 AND Eliminado=0")).toBe('1');
 expect(sql("SELECT COUNT(*) FROM Permisos WHERE Codigo IN ('CONFIGURACION.VER','DASHBOARD.VER') AND Ambito=1 AND Activo=1 AND Eliminado=0")).toBe('2');
 const result=sql(`START TRANSACTION;
 INSERT INTO Roles(Nombre,NombreNormalizado,Descripcion,EsSistema,EsAdministrador,Ambito,EmpresaId,Activo,Eliminado,FechaCreacion) VALUES('QA VIS01 plataforma lector','QA VIS01 PLATAFORMA LECTOR','QA desechable',0,0,2,NULL,1,0,UTC_TIMESTAMP());
 SET @pr=LAST_INSERT_ID();
 INSERT INTO Usuarios(NombreUsuario,NombreCompleto,PasswordHash,RolId,Activo,Bloqueado,Eliminado,FechaCreacion) SELECT 'qa_vis01_platform_reader','QA lector plataforma',PasswordHash,@pr,1,0,0,UTC_TIMESTAMP() FROM Usuarios WHERE NombreUsuario='qa_platform_master' AND Activo=1;
 SET @pu=LAST_INSERT_ID(); INSERT INTO UsuarioRolesPlataforma(UsuarioId,RolId,Activa,FechaCreacion,FechaActualizacion) VALUES(@pu,@pr,1,UTC_TIMESTAMP(),UTC_TIMESTAMP());
 INSERT INTO RolPermisos(RolId,PermisoId) SELECT @pr,Id FROM Permisos WHERE Codigo='CONFIGURACIONPLATAFORMA.VER' AND Ambito=2 AND Activo=1 AND Eliminado=0;
 INSERT INTO Roles(Nombre,NombreNormalizado,Descripcion,EsSistema,EsAdministrador,Ambito,EmpresaId,Activo,Eliminado,FechaCreacion) VALUES('QA VIS01 empresa lector','QA VIS01 EMPRESA LECTOR','QA desechable',0,0,1,1,1,0,UTC_TIMESTAMP());
 SET @er=LAST_INSERT_ID();
 INSERT INTO Usuarios(NombreUsuario,NombreCompleto,PasswordHash,RolId,Activo,Bloqueado,Eliminado,FechaCreacion) SELECT 'qa_vis01_company_reader','QA lector empresa',PasswordHash,@er,1,0,0,UTC_TIMESTAMP() FROM Usuarios WHERE NombreUsuario='e2e_admin' AND Activo=1;
 SET @eu=LAST_INSERT_ID(); INSERT INTO UsuarioEmpresas(UsuarioId,EmpresaId,RolId,Activa,FechaCreacion,FechaActualizacion) VALUES(@eu,1,@er,1,UTC_TIMESTAMP(),UTC_TIMESTAMP());
 INSERT INTO RolPermisos(RolId,PermisoId) SELECT @er,Id FROM Permisos WHERE Codigo IN ('CONFIGURACION.VER','DASHBOARD.VER') AND Ambito=1 AND Activo=1 AND Eliminado=0;
 COMMIT; SELECT CONCAT((SELECT COUNT(*) FROM RolPermisos WHERE RolId=@pr),':',(SELECT COUNT(*) FROM RolPermisos WHERE RolId=@er));`);
 expect(result).toBe('1:2');
});
async function login(page:Page,scope:'plataforma'|'empresa',reader:boolean){
 const user=reader?(scope==='plataforma'?'qa_vis01_platform_reader':'qa_vis01_company_reader'):(scope==='plataforma'?process.env.SeedAdmin__Username:process.env.PHASE7_BROWSER_ADMIN_USERNAME);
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
 if(scope==='empresa')expect(data.empresaEntradaId).toBe(1);
 await page.waitForURL(u=>u.pathname!=='/login',{timeout:45000});
 await page.goto(scope==='plataforma'?'/plataforma/configuracion':'/configuracion');
 return writes;
}
for(const scope of ['plataforma','empresa'] as const)for(const reader of [false,true]){
 test(scope+' '+(reader?'lector':'editor')+' VIS01 16 anchos y borrador local',async({page})=>{
  test.setTimeout(90000);page.setDefaultTimeout(15000);
  const writes=await login(page,scope,reader);console.log('QA_VIS01_STEP_LOGIN '+scope+' '+reader);
  const editor=page.locator('app-identidad-visual-editor');
  await expect(editor).toBeVisible({timeout:45000});console.log('QA_VIS01_STEP_EDITOR '+scope+' '+reader);
  await expect(editor.getByRole('tab',{name:scope==='plataforma'?'Plataforma':'Mi empresa',exact:true})).toHaveAttribute('aria-selected','true');
  await expect(editor.getByRole('tab',{name:scope==='plataforma'?'Mi empresa':'Plataforma',exact:true})).toBeDisabled();
  const palette=editor.getByRole('button',{name:'Elegante',exact:true});
  if(reader)await expect(palette).toBeDisabled();else{
    await expect(palette).toBeEnabled();
    await palette.click();
    if(!(await editor.getByText('Cambios sin guardar',{exact:false}).isVisible()))await editor.getByRole('button',{name:'Festiva',exact:true}).click();
    await expect(editor.getByText('Cambios sin guardar',{exact:false})).toBeVisible();
    await expect(editor.getByRole('button',{name:scope==='plataforma'?'Guardar colores':'Guardar tema',exact:true})).toBeEnabled();
  }
  for(const detail of await editor.locator('details').all()) {
    if(!(await detail.evaluate(el=>(el as HTMLDetailsElement).open))) await detail.locator('summary').click({timeout:10000});
  }
  console.log('QA_VIS01_STEP_GROUPS '+scope+' '+reader);expect(await editor.locator('[editor-campos] input').count()).toBe(scope==='plataforma'?30:15);
  await editor.getByRole('button',{name:'Web pública',exact:true}).click();
  await editor.getByRole('button',{name:'Móvil',exact:true}).click();
  await expect(editor.locator('.preview-frame.mobile .sample-public')).toBeVisible();console.log('QA_VIS01_STEP_PREVIEW '+scope+' '+reader);
  const overflowWidths:string[]=[];
  for(const width of widths){
    await page.setViewportSize({width,height:900});
    try {
      await expect.poll(()=>page.evaluate(()=>document.documentElement.scrollWidth-innerWidth),{timeout:1800}).toBeLessThanOrEqual(2);
    } catch {
      const diagnosis=await page.evaluate(()=>{
        const viewport=innerWidth;
        const measured=Array.from(document.querySelectorAll<HTMLElement>('body *')).map(el=>{
          const r=el.getBoundingClientRect(), style=getComputedStyle(el);
          return {tag:el.tagName,cls:String(el.className).slice(0,160),parent:String(el.parentElement?.className??'').slice(0,120),left:Math.round(r.left),right:Math.round(r.right),width:Math.round(r.width),scroll:el.scrollWidth,client:el.clientWidth,overflow:style.overflowX,position:style.position};
        }).filter(e=>e.width>0&&(e.right>viewport+2||e.scroll>e.client+2)).sort((a,b)=>(b.scroll-b.client)-(a.scroll-a.client)).slice(0,45);
        const textOverflows:{tag:string;cls:string;parent:string;right:number;width:number}[]=[];
        const walker=document.createTreeWalker(document.body,NodeFilter.SHOW_TEXT);
        let node:Node|null;
        while((node=walker.nextNode())){
          if(!node.textContent?.trim()||!node.parentElement)continue;
          const range=document.createRange();range.selectNodeContents(node);
          for(const rect of Array.from(range.getClientRects())){
            if(rect.width>0&&rect.right>viewport+2)textOverflows.push({tag:node.parentElement.tagName,cls:String(node.parentElement.className).slice(0,160),parent:String(node.parentElement.parentElement?.className??'').slice(0,120),right:Math.round(rect.right),width:Math.round(rect.width)});
          }
        }
        return {viewport,document:document.documentElement.scrollWidth,body:document.body.scrollWidth,scrollX:window.scrollX,measured,textOverflows:textOverflows.slice(0,35)};
      });
      console.log('QA_VIS01_OVERFLOW '+scope+' '+reader+' '+JSON.stringify(diagnosis));
      overflowWidths.push(width+':'+diagnosis.document);
    }
    for(const part of await editor.locator('.editor-layout,.editor-panel,.preview-frame,details').all()){
      const metric=await part.evaluate(el=>({cls:String(el.className),scroll:el.scrollWidth,client:el.clientWidth}));
      if(metric.scroll>metric.client+2){console.log('QA_VIS01_PANEL_OVERFLOW '+scope+' '+reader+' '+width+' '+JSON.stringify(metric));overflowWidths.push(width+':'+metric.cls);}
    }
  }
  expect(overflowWidths).toEqual([]);
  console.log('QA_VIS01_STEP_RESPONSIVE '+scope+' '+reader);
  if(!reader){
    await editor.getByRole('button',{name:scope==='plataforma'?'Cancelar':'Cancelar cambios de tema',exact:true}).click();
    const dialog=page.locator('.solqaryn-modal--s');
    await expect(dialog).toBeVisible();await dialog.getByRole('button',{name:'Descartar cambios',exact:true}).click();
    await expect(editor.getByText('Sin cambios pendientes',{exact:false})).toBeVisible();
  }
  expect(writes).toEqual([]);
 });
}
