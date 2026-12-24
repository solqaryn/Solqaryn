import { expect, test, request as apiRequest } from '@playwright/test';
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
 console.log('QA_UX03B4_LOGIN=PASS profile='+profile);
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
 console.log('QA_UX03B4_TENANT_GATE=PASS profile='+profile+' tenant=1');
}


test('UX03-B4 producto, categoría, rol y usuario: apertura y descarte real',async({page},testInfo)=>{
 test.setTimeout(360000);
 ensureSeedAdminTenantMembershipForCi('1');
 const auth=await apiRequest.newContext({baseURL:api});
 const a=await data<{token:string}>(await auth.post('/auth/login',{data:{nombreUsuario:'e2e_admin',password:process.env.PHASE7_ADMIN_PASSWORD},maxRedirects:0}),'login fixture');
 const ctx=await apiRequest.newContext({baseURL:api,extraHTTPHeaders:{Authorization:'Bearer '+a.token,'X-Empresa-Id':'1'}});
 try {
  const categoria=await data<{id:number;nombre:string}>(await ctx.post('/categorias',{data:{nombre:'Categoría UX03 QA',descripcion:'Sintética',activa:true}}),'categoría fixture');
  const rol=await data<{id:number;nombre:string}>(await ctx.post('/roles',{data:{nombre:'Rol UX03 QA',descripcion:'Sintético',esAdministrador:false}}),'rol fixture');
  const color=await data<{id:number}>(await ctx.post('/colores',{data:{nombre:'Color UX03 QA',codigoVisual:'#355C7D'}}),'color fixture');
  const producto=await data<{id:number;nombre:string}>(await ctx.post('/productos',{multipart:{
    Nombre:'Producto UX03 QA',Descripcion:'Sintético',Cantidad:'0',Costo:'10',Precio:'20',UmbralStockBajo:'0',
    'Variantes[0].ColorId':String(color.id),'Variantes[0].Sku':'UX03QA-SKU','Variantes[0].Cantidad':'0',
    'Variantes[0].Costo':'10','Variantes[0].Precio':'20','Variantes[0].UmbralStockBajo':'0','Variantes[0].Activo':'true'
  }}),'producto sin existencias ni imágenes');
  await page.route('**/*',route=>{const u=new URL(route.request().url());return u.origin===front||u.origin===api||u.origin==='http://localhost:5005'||u.protocol==='blob:'||u.protocol==='data:'?route.continue():route.abort();});
  await login(page,'e2e_admin');
  const writes:string[]=[];
  page.on('request',r=>{const u=new URL(r.url());if([api,'http://localhost:5005'].includes(u.origin)&&['POST','PUT','PATCH','DELETE'].includes(r.method())&&u.pathname!=='/auth/renovar')writes.push(r.method()+' '+u.pathname);});
  const alerta=page.locator('.solqaryn-modal--s');
  const usuarioEditor=page.locator('.solqaryn-modal--l').filter({has:page.locator('input[formcontrolname=nombreUsuario]')});
  const casos=[
    ['/productos','Nuevo producto','app-producto-form','nombre'],
    ['/categorias','Nueva categoría','app-categoria-form','nombre'],
    ['/roles','Nuevo rol','app-rol-form','nombre'],
    ['/usuarios','Nuevo usuario',null,'nombreUsuario']
  ] as const;
  async function decision(accion:Locator,titulo:string,boton:string){
    await expect(accion).toBeEnabled();await accion.click();
    await expect(alerta.getByRole('heading',{name:titulo,exact:true})).toBeVisible();
    await alerta.getByRole('button',{name:boton,exact:true}).click();
    await expect(alerta).toHaveCount(0);expect(writes).toHaveLength(0);
  }
  async function abrir(accion:Locator,editor:Locator,editar=false){
    await decision(accion,editar?'Abrir edición':'Abrir formulario de alta','Volver');
    await expect(editor).toHaveCount(0);await expect(accion).toBeFocused();
    await accion.click();await expect(alerta.getByRole('heading',{name:editar?'Abrir edición':'Abrir formulario de alta',exact:true})).toBeVisible();
    await expect(editor).toHaveCount(0);
    await alerta.getByRole('button',{name:editar?'Editar':'Abrir formulario',exact:true}).click();
    await expect(editor).toBeVisible();expect(writes).toHaveLength(0);
  }
  async function descartar(editor:Locator,campo:Locator,valor:string){
    await expect(campo).toBeEnabled();await campo.fill(valor);
    const cancelar=editor.getByRole('button',{name:'Cancelar',exact:true});
    await cancelar.click();await expect(alerta.getByRole('heading',{name:'Descartar cambios',exact:true})).toBeVisible();
    await expect(alerta.getByRole('button',{name:'Continuar editando',exact:true})).toBeFocused();
    await page.keyboard.press('Escape');await expect(alerta).toHaveCount(0);
    await expect(editor).toBeVisible();await expect(campo).toHaveValue(valor);await expect(cancelar).toBeFocused();
    expect(writes).toHaveLength(0);
    await cancelar.click();await alerta.getByRole('button',{name:'Descartar cambios',exact:true}).click();
    await expect(editor).toHaveCount(0);expect(writes).toHaveLength(0);
  }
  for(const [ruta,label,selector,nombre] of casos){
    await page.goto(ruta,{waitUntil:'domcontentloaded'});
    const accion=page.getByRole('button',{name:label,exact:true}),editor=selector?page.locator(selector):usuarioEditor;
    for(const ancho of [320,390,1280]){
      console.log('QA_UX03B4_INICIO ruta='+ruta+' ancho='+ancho);
      await page.setViewportSize({width:ancho,height:900});await abrir(accion,editor);
      await descartar(editor,editor.locator('input[formcontrolname='+nombre+']'),ruta==='/usuarios'?'ux03.borrador':'Borrador UX03');
      await expect(accion).toBeFocused();console.log('QA_UX03B4_EDITOR=PASS ruta='+ruta+' ancho='+ancho);
    }
  }
  for(const [ruta,registro,selector] of [['/productos',producto,'app-producto-form'],['/categorias',categoria,'app-categoria-form'],['/roles',rol,'app-rol-form']] as const){
    await page.goto(ruta,{waitUntil:'domcontentloaded'});
    const fila=page.locator('tbody tr').filter({hasText:registro.nombre}),editor=page.locator(selector);
    const accion=fila.locator('button[title="Editar"]');
    await abrir(accion,editor,true);
    const campo=editor.locator('input[formcontrolname=nombre]');
    await expect(campo).toHaveValue(registro.nombre);await descartar(editor,campo,'Borrador editado QA');
    expect((await data<{nombre:string}>(await ctx.get(ruta+'/'+registro.id),'lectura independiente')).nombre).toBe(registro.nombre);
    console.log('QA_UX03B4_EDICION=PASS ruta='+ruta);
  }
  await page.goto('/productos',{waitUntil:'domcontentloaded'});
  const filaProducto=page.locator('tbody tr').filter({hasText:producto.nombre});
  const variantes=page.locator('app-producto-variantes');
  await abrir(filaProducto.locator('button[title="Administrar variantes"]'),variantes,true);
  await variantes.getByRole('button',{name:'Cerrar',exact:true}).click();
  await expect(alerta.getByRole('heading',{name:'Cerrar edición',exact:true})).toBeVisible();
  await alerta.getByRole('button',{name:'Cerrar edición',exact:true}).click();
  await expect(variantes).toHaveCount(0);expect(writes).toHaveLength(0);
  await filaProducto.locator('button[title="Ver detalle"]').click();
  const detalle=page.locator('app-producto-detail');await expect(detalle).toBeVisible();
  await expect(alerta).toHaveCount(0);await detalle.getByRole('button',{name:'Cerrar',exact:true}).click();
  await expect(detalle).toHaveCount(0);expect(writes).toHaveLength(0);
  console.log('QA_UX03B4_VARIANTES_CONSULTA=PASS');
  await page.goto('/usuarios',{waitUntil:'domcontentloaded'});
  const gestion=page.locator('tbody tr').filter({hasText:'e2e_admin'}).locator('button[title="Gestionar empresas y roles"]');
  const panel=page.locator('.solqaryn-modal--xl').filter({has:page.getByRole('heading',{name:/^Empresas de /})});
  await abrir(gestion,panel,true);
  await panel.getByRole('button',{name:'Cerrar',exact:true}).click();
  await expect(panel).toHaveCount(0);await expect(alerta).toHaveCount(0);expect(writes).toHaveLength(0);await expect(gestion).toBeFocused();
  console.log('QA_UX03B4_MEMBRESIA=PASS');
  await page.screenshot({path:testInfo.outputPath('resultado.png')});
 }finally{await ctx.dispose();await auth.dispose();}
});
