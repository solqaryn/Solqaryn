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
 console.log('QA_UX03B2_LOGIN=PASS profile='+profile);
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
 console.log('QA_UX03B2_TENANT_GATE=PASS profile='+profile+' tenant=1');
}

test('UX03-B2 descarte institucional: 12 familias y perfil administrativo',async({page},testInfo)=>{
  test.setTimeout(480000);
  ensureSeedAdminTenantMembershipForCi('1');
  const auth=await apiRequest.newContext({baseURL:api});
  const a=await data<{token:string}>(await auth.post('/auth/login',{data:{nombreUsuario:'e2e_admin',password:process.env.PHASE7_ADMIN_PASSWORD},maxRedirects:0}),'login fixture');
  const ctx=await apiRequest.newContext({baseURL:api,extraHTTPHeaders:{Authorization:'Bearer '+a.token,'X-Empresa-Id':'1'}});
  try{
    const nombre='QA UX03 apertura';
    const item=await data<{id:number;nombre:string}>(await ctx.post('/tipo-clientes',{data:{nombre,descripcion:'Clasificación sintética QA',colorHex:'#2F6F8F',activo:true,orden:31,esPredeterminado:false}}),'clasificación fixture');
    const endpoint='/tipo-clientes/'+item.id;
    await page.route('**/*',route=>{const u=new URL(route.request().url());return u.origin===front||u.origin===api||u.origin==='http://localhost:5005'||u.protocol==='blob:'||u.protocol==='data:'?route.continue():route.abort();});
    await login(page,'e2e_admin');
    const writes:string[]=[];
    const registroReads:string[]=[];
    page.on('request',r=>{
      const u=new URL(r.url());
      if([api,'http://localhost:5005'].includes(u.origin)){
        if(['POST','PUT','PATCH','DELETE'].includes(r.method()) && u.pathname!=='/auth/renovar')writes.push(r.method()+' '+u.pathname);
        if(r.method()==='GET'&&u.pathname===endpoint)registroReads.push(u.pathname);
      }
    });
    const casos=[
      ['/almacenes','Nuevo almacén','app-almacen-form'],
      ['/categorias','Nueva categoría','app-categoria-form'],
      ['/clientes','Nuevo cliente','app-cliente-form'],
      ['/compras','Nueva compra','app-compra-form'],
      ['/descuentos','Nuevo descuento','app-descuento-form'],
      ['/impuestos','Nuevo impuesto','app-impuesto-form'],
      ['/inventario/conteos','Nuevo conteo','app-conteo-inventario-form'],
      ['/inventario/reservas','Nueva reserva','app-reserva-inventario-form'],
      ['/inventario/transferencias','Nueva transferencia','app-transferencia-form'],
      ['/proveedores','Nuevo proveedor','app-proveedor-form'],
      ['/roles','Nuevo rol','app-rol-form'],
      ['/sucursales','Nueva sucursal','app-sucursal-form'],
      ['/tipo-clientes','Nueva clasificación','app-tipo-cliente-form'],
      ['/ubicaciones-almacen','Nueva ubicación','app-ubicacion-almacen-form'],
      ['/ventas','Nueva venta','app-venta-form']
    ] as const;
    const dialog=page.locator('.solqaryn-modal--s');
    async function abrir(accion:Locator,editor:Locator,edicion=false){
      await accion.click();
      await expect(dialog.getByRole('heading',{name:edicion?'Abrir edición':'Abrir formulario de alta',exact:true})).toBeVisible();
      await dialog.getByRole('button',{name:edicion?'Editar':'Abrir formulario',exact:true}).click();
      await expect(editor).toBeVisible();
    }
    async function descartar(editor:Locator,escape:boolean){
      const antes=writes.length;
      const cancelar=editor.getByRole('button',{name:'Cancelar',exact:true});
      await expect(cancelar).toBeEnabled();await cancelar.click();
      await expect(dialog.getByRole('heading',{name:'Descartar cambios',exact:true})).toBeVisible();
      const continuar=dialog.getByRole('button',{name:'Continuar editando',exact:true});await expect(continuar).toBeFocused();
      if(escape)await page.keyboard.press('Escape');else await continuar.click();
      await expect(dialog).toHaveCount(0);await expect(editor).toBeVisible();await expect(cancelar).toBeFocused();
      expect(writes.length).toBe(antes);
    }
    async function cerrar(editor:Locator){
      const antes=writes.length;await editor.getByRole('button',{name:'Cancelar',exact:true}).click();
      await dialog.getByRole('button',{name:'Descartar cambios',exact:true}).click();
      await expect(editor).toHaveCount(0);expect(writes.length).toBe(antes);
    }
    for(const [ruta,label,selector] of casos){
      if(['/categorias','/roles','/descuentos'].includes(ruta))continue;
      await page.goto(ruta,{waitUntil:'domcontentloaded'});
      const accion=page.getByRole('button',{name:label,exact:true}),editor=page.locator(selector);
      await expect(accion).toBeEnabled();
      for(const ancho of [320,390,1280]){
        console.log('QA_UX03B2_INICIO ruta='+ruta+' ancho='+ancho);
        await page.setViewportSize({width:ancho,height:900});
        await expect(accion).toBeEnabled();await abrir(accion,editor);
        await descartar(editor,ancho===320);await cerrar(editor);
        await expect(accion).toBeFocused();expect(writes).toHaveLength(0);
        console.log('QA_UX03B2_DESCARTE=PASS ruta='+ruta+' ancho='+ancho);
      }
    }
    await page.goto('/tipo-clientes',{waitUntil:'domcontentloaded'});
    const fila=page.locator('tbody tr').filter({hasText:nombre});
    const editar=fila.locator('button[title="Editar"]'),editor=page.locator('app-tipo-cliente-form');
    await abrir(editar,editor,true);
    const campo=editor.locator('input[formcontrolname="nombre"]');
    await expect(campo).toHaveValue(nombre);await campo.fill('Borrador distinto');
    await descartar(editor,true);await expect(campo).toHaveValue('Borrador distinto');
    await cerrar(editor);
    expect((await data<{id:number;nombre:string}>(await ctx.get(endpoint),'lectura independiente')).nombre).toBe(nombre);
    console.log('QA_UX03B2_BORRADOR=PASS');
    await page.goto('/usuarios',{waitUntil:'domcontentloaded'});
    const usuario=page.locator('tbody tr').filter({hasText:'e2e_admin'});
    const usuarioEditor=page.locator('app-usuario-form');await abrir(usuario.locator('button[title="Editar usuario"]'),usuarioEditor,true);
    await descartar(usuarioEditor,true);await cerrar(usuarioEditor);expect(writes).toHaveLength(0);
    console.log('QA_UX03B2_USUARIO=PASS');
    await page.screenshot({path:testInfo.outputPath('resultado.png')});
  }finally{await ctx.dispose();await auth.dispose();}
});
