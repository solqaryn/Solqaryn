import {test,expect,Page} from '@playwright/test';
import {execFileSync} from 'node:child_process';
import {COM02_RESPONSIVE_ROUTES,RESPONSIVE_VIEWPORTS} from '../src/app/testing/qa-responsive-catalog';
const front='http://127.0.0.1:4200',api='http://127.0.0.1:5005',ruta=COM02_RESPONSIVE_ROUTES[0];
const local=/^Server=127\.0\.0\.1;Port=3306;Database=solqaryn_qa_route_audit;User=root;Password=([^;]+);SslMode=Required;$/.exec(process.env.ConnectionStrings__DefaultConnection||'');
if(process.env.CI!=='true'||process.env.GITHUB_REPOSITORY!=='solqaryn/Solqaryn'||process.env.GITHUB_REF!=='refs/heads/qa'||process.env.PHASE7_API_URL!==api||process.env.PLAYWRIGHT_TEST_BASE_URL!==front||!local)throw Error('QA isolated only');
test.describe.configure({mode:'serial'});
test.beforeEach(({page})=>{page.setDefaultTimeout(15000);});
const widths=RESPONSIVE_VIEWPORTS.map(v=>v.width);
function sql(query:string){return execFileSync('mysql',['--protocol=tcp','-h','127.0.0.1','-P','3306','-u','root','--batch','--skip-column-names','solqaryn_qa_route_audit'],{input:query,encoding:'utf8',timeout:15000,env:{...process.env,MYSQL_PWD:local![1]}}).trim();}
const empresa=(x:'A'|'B')=>Number(sql("SELECT Id FROM Empresas WHERE Nombre='QA COM02 EMPRESA "+x+"' AND Activa=1"));
const uri=(id:number)=>'/empresas/'+id+'/vitrina/campanas';
const conteo=(id:number)=>Number(sql('SELECT COUNT(*) FROM CampanasVitrina WHERE EmpresaId='+id));
test.beforeAll(()=>{
 expect(sql("SELECT COUNT(*) FROM Usuarios WHERE NombreUsuario='qa_platform_master' AND Activo=1")).toBe('1');
 expect(sql("SELECT COUNT(*) FROM Permisos WHERE Codigo IN ('VITRINACOMERCIAL.VER','VITRINACOMERCIAL.CREAR','VITRINACOMERCIAL.EDITAR','VITRINACOMERCIAL.ACTIVAR','VITRINACOMERCIAL.DESACTIVAR') AND Ambito=1 AND Activo=1 AND Eliminado=0")).toBe('5');
 const stmts=[
 "START TRANSACTION",
 "INSERT INTO Planes(Codigo,Nombre,Activo,Eliminado,FechaCreacion,FechaActualizacion) VALUES('QA-COM02-LOCAL','QA COM02 local',1,0,UTC_TIMESTAMP(),UTC_TIMESTAMP())",
 "SET @plan=LAST_INSERT_ID()",
 ...['USUARIOS','ROLES','PERMISOS','DASHBOARD','CONFIGURACION','VITRINACOMERCIAL','PRODUCTOS','CATEGORIAS'].map(m=>"INSERT INTO PlanModulos(PlanId,PlanCodigo,ModuloClave,Activo,FechaCreacion,FechaActualizacion) VALUES(@plan,'QA-COM02-LOCAL','"+m+"',1,UTC_TIMESTAMP(),UTC_TIMESTAMP())")
 ];
 for(const x of ['A','B'] as const){
  const v='@e'+x;
  stmts.push("INSERT INTO Empresas(Nombre,Activa,Eliminado,FechaCreacion,FechaActualizacion) VALUES('QA COM02 EMPRESA "+x+"',1,0,UTC_TIMESTAMP(),UTC_TIMESTAMP())","SET "+v+"=LAST_INSERT_ID()",
  "INSERT INTO Suscripciones(EmpresaId,PlanId,Estado,InicioUtc,FechaCreacion,FechaActualizacion) VALUES("+v+",@plan,1,UTC_TIMESTAMP(),UTC_TIMESTAMP(),UTC_TIMESTAMP())",
  "INSERT INTO ConfigEmpresas(EmpresaId,CorreoConfigurado,Version,FechaCreacion,FechaActualizacion) VALUES("+v+",0,1,UTC_TIMESTAMP(),UTC_TIMESTAMP())",
  "INSERT INTO Categorias(Nombre,Activa,Eliminada,EmpresaId,FechaCreacion,FechaActualizacion) VALUES('QA categoría "+x+"',1,0,"+v+",UTC_TIMESTAMP(),UTC_TIMESTAMP())","SET @cat=LAST_INSERT_ID()");
  for(let i=1;i<=(x==='A'?13:1);i++)stmts.push("INSERT INTO Productos(Nombre,Marca,Modelo,Cantidad,Costo,Precio,UmbralStockBajo,Activo,Eliminado,TipoInventario,EsDestacado,EmpresaId,CategoriaId,FechaCreacion,FechaActualizacion) VALUES('QA producto "+x+" "+String(i).padStart(2,'0')+"','QA','QA',0,0,10.25,0,1,0,1,0,"+v+",@cat,UTC_TIMESTAMP(),UTC_TIMESTAMP())");
  if(x==='B')for(let i=1;i<=11;i++)stmts.push("INSERT INTO CampanasVitrina(EmpresaId,Version,Tipo,Estado,Modo,Titulo,Prioridad,Limite,ActualizadaUtc) VALUES("+v+",1,1,1,1,'QA B semilla "+i+"',"+i+",10,UTC_TIMESTAMP())");
  for(const read of (x==='A'?[false,true]:[false])){
    const actor='qa_com02_'+x.toLowerCase()+(read?'_reader':'_editor'),rol='QA COM02 '+x+(read?' lector':' editor');
    stmts.push("INSERT INTO Roles(Nombre,NombreNormalizado,Descripcion,EsSistema,EsAdministrador,Ambito,EmpresaId,Activo,Eliminado,FechaCreacion) VALUES('"+rol+"','"+rol.toUpperCase()+"','QA descartable',0,0,1,"+v+",1,0,UTC_TIMESTAMP())","SET @r=LAST_INSERT_ID()",
      "INSERT INTO Usuarios(NombreUsuario,NombreCompleto,PasswordHash,RolId,Activo,Bloqueado,Eliminado,FechaCreacion,VersionSesion) SELECT '"+actor+"','QA COM02 sintético',PasswordHash,@r,1,0,0,UTC_TIMESTAMP(),1 FROM Usuarios WHERE NombreUsuario='qa_platform_master' AND Activo=1","SET @u=LAST_INSERT_ID()",
      "INSERT INTO UsuarioEmpresas(UsuarioId,EmpresaId,RolId,Activa,FechaCreacion,FechaActualizacion) VALUES(@u,"+v+",@r,1,UTC_TIMESTAMP(),UTC_TIMESTAMP())",
      "INSERT INTO RolPermisos(RolId,PermisoId) SELECT @r,Id FROM Permisos WHERE Ambito=1 AND Activo=1 AND Eliminado=0 AND Codigo IN ('DASHBOARD.VER','CONFIGURACION.VER','VITRINACOMERCIAL.VER'"+(read?"":",'VITRINACOMERCIAL.CREAR','VITRINACOMERCIAL.EDITAR','VITRINACOMERCIAL.ACTIVAR','VITRINACOMERCIAL.DESACTIVAR'")+")");
  }
 }
 stmts.push("COMMIT");
 sql(stmts.join(';\n')+';');
 expect(empresa('A')).toBeGreaterThan(0);expect(empresa('B')).toBeGreaterThan(0);
 expect(conteo(empresa('A'))).toBe(0);expect(conteo(empresa('B'))).toBe(11);
 expect(sql("SELECT COUNT(*) FROM RolPermisos p JOIN Roles r ON p.RolId=r.Id WHERE r.Nombre IN ('QA COM02 A editor','QA COM02 A lector','QA COM02 B editor')")).toBe('17');
});
async function login(page:Page,actor:string,id:number|null,writable:boolean){
 const writes:string[]=[];
 await page.context().route('**/*',async r=>{
  const u=new URL(r.request().url()),m=r.request().method();
  if(![front,api,'http://localhost:5005'].includes(u.origin))return r.abort();
  if(['GET','HEAD','OPTIONS'].includes(m)||(m==='POST'&&['/auth/login','/auth/renovar','/auth/seleccionar-empresa','/auth/actividad','/auth/logout'].includes(u.pathname)))return r.continue();
  writes.push(m+' '+u.pathname);
  if(writable&&id!==null&&((m==='POST'&&u.pathname===uri(id))||(m==='PUT'&&u.pathname.startsWith(uri(id)+'/')&&/^\d+$/.test(u.pathname.slice(uri(id).length+1))))) {
    const payload=r.request().postDataJSON();if(String(payload.titulo).startsWith('QA COM02 '))return r.continue();
  }
  return r.abort();
 });
 await page.goto('/login');await page.locator('input[formcontrolname="nombreUsuario"]').fill(actor);
 await page.locator('input[formcontrolname="password"]').fill(process.env.SeedAdmin__Password!);
 const [r]=await Promise.all([page.waitForResponse(r=>r.request().method()==='POST'&&new URL(r.url()).pathname==='/auth/login',{timeout:45000}),page.locator('form button[type=submit]').click()]);
 expect(r.ok()).toBe(true);const data=(await r.json()).data;
 expect(data.sesionPlataforma===true).toBe(id===null);if(id!==null)expect(data.empresaEntradaId).toBe(id);
 await page.waitForURL(u=>u.pathname!=='/login',{timeout:45000});
 await page.goto(ruta);return writes;
}
async function responsive(page:Page,selector:string){
 for(const width of widths){
  await page.setViewportSize({width,height:RESPONSIVE_VIEWPORTS.find(v=>v.width===width)!.height});
  await expect.poll(()=>page.locator(selector).evaluate(e=>e.scrollWidth<=e.clientWidth+2 && document.documentElement.scrollWidth<=innerWidth+2),{timeout:5000,message:'Ancho '+width}).toBe(true);
 }
 await page.setViewportSize({width:1280,height:900});
}
const list=(p:Page)=>p.getByRole('region',{name:'Listado de campañas'});
const editor=(p:Page)=>p.getByRole('region',{name:'Editor de campaña'});
async function confirmar(page:Page,etiqueta:string){await page.getByRole('dialog').getByRole('button',{name:etiqueta,exact:true}).click();}
async function editar(page:Page,titulo:string){await list(page).getByRole('button',{name:'Editar '+titulo,exact:true}).click();await expect(editor(page)).toBeVisible();}
async function guardar(page:Page){const b=editor(page).getByRole('button',{name:'Guardar campaña',exact:true});await expect(b).toBeEnabled({timeout:20000});await b.click();await confirmar(page,'Guardar cambios');await expect(list(page)).toBeVisible({timeout:30000});}
test('COM02 A ciclo completo y responsive',async({page})=>{
 test.setTimeout(180000);const id=empresa('A'),writes=await login(page,'qa_com02_a_editor',id,true);
 await expect(list(page).getByText('No hay campañas para mostrar.')).toBeVisible();
 await responsive(page,'app-vitrina-comercial');
 const nuevo=page.getByRole('button',{name:'Nueva campaña',exact:true});await nuevo.focus();await page.keyboard.press('Enter');
 await expect(editor(page)).toBeVisible();const e=editor(page);
 await e.getByLabel('Título',{exact:true}).fill('QA COM02 cancelada');await e.getByRole('button',{name:'Vista previa',exact:true}).click();
 await expect(e.getByRole('region',{name:'Vista previa de campaña'})).toContainText('QA COM02 cancelada');
 await e.getByRole('button',{name:'Descartar cambios',exact:true}).click();await confirmar(page,'Continuar editando');await expect(e).toBeVisible();expect(writes).toHaveLength(0);
 await e.getByRole('button',{name:'Descartar cambios',exact:true}).click();await confirmar(page,'Descartar cambios');await expect(list(page)).toBeVisible();expect(conteo(id)).toBe(0);expect(writes).toHaveLength(0);
 await nuevo.click();await e.getByLabel('Título',{exact:true}).fill('QA COM02 A campaña');
 await e.getByRole('combobox',{name:/^Tipo/}).selectOption({label:'Temporada'});
 await e.getByLabel('Prioridad (menor = primero)',{exact:true}).fill('3');await e.getByLabel('Cantidad máxima',{exact:true}).fill('5');
 await e.getByLabel('Inicio UTC',{exact:true}).fill('2020-01-01T00:00');await e.getByLabel('Fin UTC',{exact:true}).fill('2099-01-01T00:00');
 await expect(e.getByText('13 resultados',{exact:false})).toBeVisible();await e.getByRole('button',{name:'Página siguiente productos',exact:true}).click();
 await e.getByRole('button',{name:'Seleccionar QA producto A 13',exact:true}).click();
 await e.getByLabel('Buscar categorías',{exact:true}).fill('QA categoría A');await e.getByRole('button',{name:'Seleccionar QA categoría A',exact:true}).click();
 await expect(e.getByText('QA producto B 01',{exact:true})).toHaveCount(0);
 await responsive(page,'app-vitrina-comercial');
 const titulo=e.getByLabel('Título',{exact:true});await titulo.focus();await page.keyboard.press('Tab');
 expect(await page.evaluate(()=>document.activeElement?.matches(':focus-visible'))).toBe(true);
 await e.getByRole('button',{name:'Vista previa',exact:true}).click();await expect(e.getByRole('region',{name:'Vista previa de campaña'})).toContainText('QA producto A 13');expect(writes).toHaveLength(0);
 await guardar(page);await expect(list(page)).toContainText('QA COM02 A campaña');expect(conteo(id)).toBe(1);expect(writes).toHaveLength(1);
 await editar(page,'QA COM02 A campaña');await e.getByRole('combobox',{name:/^Estado/}).selectOption({label:'Publicada'});await guardar(page);await expect(list(page)).toContainText('Publicada — Vigente');
 await editar(page,'QA COM02 A campaña');await e.getByRole('combobox',{name:/^Estado/}).selectOption({label:'Pausada'});await guardar(page);await expect(list(page)).toContainText('Pausada — No vigente');
 expect(writes).toHaveLength(3);expect(sql("SELECT CONCAT(Version,':',Estado) FROM CampanasVitrina WHERE EmpresaId="+id)).toBe('3:3');
 expect(sql('SELECT COUNT(*) FROM RegistrosAuditoria WHERE EmpresaId='+id+" AND Modulo='VitrinaComercial' AND Resultado='Exito'")).toBe('3');
 expect(sql('SELECT COUNT(*) FROM Productos WHERE EmpresaId='+id+' AND Precio=10.25')).toBe('13');
});
test('COM02 B paginación error recuperación aislamiento',async({page})=>{
 test.setTimeout(120000);const id=empresa('B'),writes=await login(page,'qa_com02_b_editor',id,true);
 await expect(list(page).getByText('Página 1 · 11 campañas')).toBeVisible();await expect(list(page)).not.toContainText('QA COM02 A campaña');
 await list(page).getByRole('button',{name:'Página siguiente campañas'}).click();await expect(list(page).getByText('Página 2 · 11 campañas')).toBeVisible();
 await expect(list(page)).toContainText('QA B semilla 11');await expect(list(page).getByRole('heading',{name:'QA B semilla 1',exact:true})).toHaveCount(0);
 let falla=true;await page.route('**/vitrina/campanas/pagina?*',r=>falla?(falla=false,r.fulfill({status:503,body:'{}',contentType:'application/json'})):r.continue());
 await list(page).getByLabel('Buscar campañas',{exact:true}).fill('semilla 11');await expect(list(page).getByRole('alert')).toContainText('No se pudieron cargar');
 await list(page).getByRole('button',{name:'Reintentar campañas'}).click();await expect(list(page)).toContainText('QA B semilla 11');
 await list(page).getByLabel('Buscar campañas',{exact:true}).fill('QA COM02 B campaña');await expect(list(page)).toContainText('No hay campañas');
 await page.getByRole('button',{name:'Nueva campaña',exact:true}).click();await editor(page).getByLabel('Título',{exact:true}).fill('QA COM02 B campaña');
 await expect(editor(page).getByText('QA producto B 01',{exact:true})).toBeVisible();expect(await editor(page).getByText('QA producto A 01',{exact:true}).count()).toBe(0);
 await editor(page).getByRole('button',{name:'Seleccionar QA producto B 01',exact:true}).click();await guardar(page);
 await expect(list(page)).toContainText('QA COM02 B campaña');expect(writes).toHaveLength(1);
 expect(conteo(id)).toBe(12);expect(conteo(empresa('A'))).toBe(1);
});
test('COM02 lector y plataforma sin escritura',async({page,browser})=>{
 test.setTimeout(120000);const writes=await login(page,'qa_com02_a_reader',empresa('A'),false);
 await expect(list(page)).toContainText('QA COM02 A campaña');
 await expect(page.getByRole('button',{name:'Nueva campaña',exact:true})).toHaveCount(0);
 await expect(list(page).getByRole('button',{name:'Editar QA COM02 A campaña',exact:true})).toHaveCount(0);expect(writes).toHaveLength(0);
 const ctx=await browser.newContext();try{
  const p=await ctx.newPage();const denied=await login(p,'qa_platform_master',null,false);await expect(p.locator('app-vitrina-comercial')).toHaveCount(0);expect(denied).toHaveLength(0);
 }finally{await ctx.close();}
});
