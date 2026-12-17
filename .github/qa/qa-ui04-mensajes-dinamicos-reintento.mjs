import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { readFileSync, writeFileSync } from 'node:fs';
import assert from 'node:assert/strict';
const env=process.env,base='https://solqarynqa-nu.vercel.app',endpoint='/api/productos',missing=2147483647;
assert(env.CI==='true'&&env.GITHUB_REPOSITORY==='solqaryn/Solqaryn'&&env.GITHUB_REF==='refs/heads/qa'&&env.GITHUB_EVENT_NAME==='push'&&env.GITHUB_RUN_ATTEMPT==='1'&&env.GITHUB_WORKFLOW==='QA-UI-04 Reintento de Mensajes Dinámicos');
assert(env.QA_LIVE_USERNAME&&env.QA_LIVE_PASSWORD&&/^[1-9]\d{0,9}$/.test(env.QA_LIVE_TENANT||''));
const tenant=env.QA_LIVE_TENANT,pair=JSON.parse(readFileSync(resolve(env.RUNNER_TEMP,'qa-ui02-identity.json'),'utf8'));
assert(pair.head===env.GITHUB_SHA&&pair.front==='c8965a9ce029111d07699c957bee0bc28c8555fc'&&/^[a-f0-9]{40}$/.test(pair.back));
const require=createRequire(resolve('frontend/package.json'));
const {chromium}=require('playwright'),{expect:baseExpect}=require('@playwright/test');
const expect=baseExpect.configure({timeout:20000});
const evidence={cases:[],head:pair.head,backend:pair.back,frontend:pair.front,checks:[],authenticReads:0,simulatedSaves:0,unexpectedWrites:0,result:'FAIL'};
const widths=[320,360,375,390,412,414,430,480,768,1024,1280,1440,1920,2048,2400,2560];
const mark=n=>{evidence.checks.push(n);console.log('QAUI02_'+n+'=PASS');};
const isApi=(r,p,m='GET')=>{const u=new URL(r.url());return u.origin===base&&u.pathname===p&&r.request().method()===m;};
const qa=(r,status=200)=>{const marker=r.headers()['x-solqaryn-environment']==='QA';if(r.status()!==status||!marker)console.error('QAUI02_HTTP_DIAG stage='+stage+' http='+r.status()+' expected='+status+' qaMarker='+marker);assert(r.status()===status&&marker);};
const loginUrl=u=>u.origin===base&&u.pathname==='/login';


let stage='launch';
const browser=await chromium.launch({headless:true});
try{
 const ctx=await browser.newContext({viewport:{width:390,height:844},serviceWorkers:'block',acceptDownloads:false});
 const readPaths=new Set(['/api/facturas/formatos-pdf','/api/facturas/'+missing,'/api/facturas/9','/api/facturas/correo/estado','/api/pagos-online','/api/metodos-pago','/api/cuentas-bancarias','/api/costos-envio/administracion','/api/bancos','/api/tema-visual','/api/ordenes-compra','/api/periodos-contables','/api/cuentas-por-cobrar','/api/productos','/api/dashboard/resumen','/api/dashboard/kpis/configuracion','/api/dashboard/kpis/resueltos','/api/automatizaciones/sugerencias','/api/categorias','/api/marcas','/api/modelos','/api/colores','/api/tallas','/api/almacenes/activos','/api/proveedores/activos']);
 for(const path of ["/api/categorias","/api/sucursales","/api/almacenes","/api/ubicaciones-almacen","/api/centros-costo","/api/proveedores","/api/clientes","/api/tipo-clientes","/api/roles","/api/usuarios/paginado","/api/descuentos","/api/impuestos","/api/solicitudes-compra","/api/compras","/api/ventas","/api/devoluciones-clientes","/api/devoluciones-proveedor","/api/notas-credito-proveedor","/api/recepciones-compra","/api/almacenes/tipos","/api/almacenes/activos","/api/ubicaciones-almacen/tipos","/api/sucursales/activas","/api/proveedores/activos","/api/clientes/activos","/api/categorias/activas","/api/usuarios","/api/permisos","/api/tipo-clientes/activos","/api/centros-costo/activos"])readPaths.add(path);
 for(const path of ["/api/auditoria","/api/perfil","/api/cotizaciones","/api/pedidos-venta","/api/evaluaciones-proveedor","/api/facturas-proveedor","/api/cuentas-contables","/api/asientos-contables","/api/finanzas/resumen","/api/inventario/movimientos/paged","/api/transferencias-inventario","/api/conteos-inventario","/api/reservas-inventario","/api/inventario/ajustes","/api/existencias-variante","/api/costeo-inventario/politica-vigente","/api/inventario/movimientos","/api/costeo-inventario/politicas","/api/costeo-inventario/metodos","/api/finanzas/movimientos","/api/finanzas/revisiones","/api/cuentas-contables/raices","/api/ubicaciones-almacen/activas"])readPaths.add(path);
 for(const path of ["/api/categorias/activas","/api/empresas","/api/almacenes/tipos","/api/ubicaciones-almacen/tipos","/api/tipo-clientes/activos","/api/proveedores/activos","/api/metodos-pago/activos","/api/costos-envio","/api/ordenes-compra","/api/almacenes/activos","/api/existencias-variante","/api/productos","/api/colores","/api/colores/activos","/api/tallas","/api/tallas/activas","/api/marcas","/api/marcas/activas","/api/modelos","/api/metodos-pago","/api/productos/paged"])readPaths.add(path);
 for(const path of ['/api/colores/activos','/api/tallas/activos','/api/marcas/activas'])readPaths.add(path);
 for(const path of ["/api/proveedores/activos","/api/recepciones-compra","/api/clientes/activos","/api/cuentas-por-pagar","/api/facturas/9","/api/facturas-proveedor","/api/clientes","/api/ventas","/api/pedidos-venta","/api/cotizaciones","/api/devoluciones-clientes","/api/notas-credito-cliente","/api/notas-credito-proveedor","/api/preparaciones-pedido-venta","/api/facturas/formatos-pdf"])readPaths.add(path);
 for(const path of ["/api/cargas-masivas","/api/cargas-masivas/configuracion","/api/reportes-administrativos/resumen","/api/reportes-administrativos/usuarios-accesos","/api/reportes-administrativos/roles-permisos","/api/reportes-administrativos/auditoria-resumen","/api/inventario/reportes/valorizacion/resumen","/api/inventario/reportes/kardex","/api/inventario/reportes/stock-health","/api/inventario/reportes/reconciliacion","/api/ventas/reportes/resumen","/api/ventas/reportes/detalle","/api/compras/reportes/detalle","/api/ventas/rentabilidad","/api/estados-financieros/1","/api/estados-financieros/2","/api/estados-financieros/3","/api/estados-financieros/4"])readPaths.add(path);
 for(const path of ['/api/empresa-configuracion/plataforma/capacidades','/api/empresa-configuracion/tenant/'+tenant,'/api/empresa-configuracion','/api/empresa-configuracion/publica'])readPaths.add(path);
 await ctx.route('**/*',async route=>{
  const r=route.request(),u=new URL(r.url()),method=r.method();
  const localRead=u.origin===base&&['GET','HEAD','OPTIONS'].includes(method)&&(!u.pathname.startsWith('/api/')||readPaths.has(u.pathname)||/^(?:\/api\/)(?:tenant-context\/|permisos\/|sucursales\/|usuarios\/me|auth\/perfil)/.test(u.pathname));
  if(localRead||(method==='POST'&&u.origin===base&&['/api/auth/login','/api/auth/renovar'].includes(u.pathname))){await route.continue();return;}
  if(['GET','HEAD','OPTIONS'].includes(method)){await route.abort();return;}
  evidence.unexpectedWrites++;await route.abort();
 });
 const page=await ctx.newPage();page.setDefaultTimeout(30000);
 const login=page.locator('app-login form[aria-labelledby="login-title"]');
 const createPath='/dashboard';
 stage='anonymous';
 qa(await ctx.request.get(base+endpoint+'/'+missing,{maxRedirects:0}),401);
 await page.goto(base+createPath,{waitUntil:'domcontentloaded'});await page.waitForURL(loginUrl);await expect(login).toBeVisible();mark('ANONYMOUS');

  stage='login';
  await login.locator('input[autocomplete="username"]').fill(env.QA_LIVE_USERNAME);
  await login.locator('input[autocomplete="current-password"]').fill(env.QA_LIVE_PASSWORD);
  const [authenticated]=await Promise.all([page.waitForResponse(r=>isApi(r,'/api/auth/login','POST')),login.locator('button[type="submit"]').click()]);
  stage='login-response';qa(authenticated);const auth=await authenticated.json();
  assert(auth.success===true&&typeof auth.data?.token==='string'&&auth.data.token.trim()&&Date.parse(auth.data.expiraEn)>Date.now());
  const enterprise=page.locator('#empresa-id');await expect(enterprise).toBeVisible();await enterprise.fill(tenant);
  const [membership,grants]=await Promise.all([page.waitForResponse(r=>isApi(r,'/api/tenant-context/'+tenant),{timeout:90000}),
    page.waitForResponse(r=>isApi(r,'/api/permisos/mis-permisos/empresa/'+tenant),{timeout:90000}),
    page.getByRole('button',{name:'Entrar a la empresa',exact:true}).click()]);
  stage='membership-response';qa(membership);stage='grants-response';qa(grants);const m=await membership.json(),g=await grants.json();
  assert(m.success===true&&String(m.data?.empresaId)===tenant&&(await membership.request().allHeaders()).authorization?.startsWith('Bearer '));
  assert(g.success===true&&typeof g.data?.esAdministrador==='boolean'&&Array.isArray(g.data?.permisos));
  const gh=await grants.request().allHeaders();assert(gh.authorization?.startsWith('Bearer ')&&gh['x-empresa-id']===tenant);
  assert(g.data.esAdministrador===true || g.data.permisos.length>0);
  await page.waitForURL(u=>u.origin===base&&u.pathname!=='/login');mark('TENANT_AUTHORITY');









  stage='mensajes-dinamicos-sin-guardar';
  const productApi='/api/productos',historyApi='/api/cargas-masivas',productName='Producto sintético para reintento QA';
  const fixture={id:2147483646,nombre:productName,activo:true,cantidad:7,costo:30,precio:45,variantes:[],imagenes:[],totalImagenes:0};
  for(const route of ['/cargas-masivas','/perfil','/productos'])for(const width of [390,1280]){
    const item={route,width,checks:[]};evidence.cases.push(item);
    let phase='navigation',reads=0,release,abandoned=false;
    const pending=new Set(), handlerErrors=[];
    const deferred=new Promise(resolve=>release=resolve);
    const match=u=>u.origin===base&&(route==='/productos'?u.pathname===productApi&&Number(u.searchParams.get('pageSize'))>=1&&Number(u.searchParams.get('pageSize'))<=50:route==='/cargas-masivas'&&u.pathname===historyApi);
    const headers={'x-solqaryn-environment':'QA','cache-control':'no-store'};
    const respond=async handler=>{
      const req=handler.request(),u=new URL(req.url()),h=await req.allHeaders();
      if(req.method()!=='GET'||!match(u)||h['x-empresa-id']!==tenant||!h.authorization?.startsWith('Bearer '))return handler.fallback();
      reads++;
      if(route==='/productos'&&reads===1){await deferred;if(abandoned)return;return handler.fulfill({status:503,json:{success:false,message:'Detalle técnico sintético que no debe mostrarse'},headers});}
      const page=Number(u.searchParams.get('page')||'1'),pageSize=Number(u.searchParams.get('pageSize')||'10');
      const items=route==='/productos'?[fixture]:[];
      assert(Number.isSafeInteger(page)&&page>0&&Number.isSafeInteger(pageSize)&&pageSize>0);
      return handler.fulfill({status:200,headers,json:{success:true,data:{items,page,pageSize,totalCount:items.length,totalPages:items.length?1:0}}});
    };
    const mock=handler=>{
      const task=respond(handler).catch(error=>{if(!abandoned)handlerErrors.push(error.name);});
      pending.add(task);void task.finally(()=>pending.delete(task));return task;
    };
    if(route!=='/perfil')await page.route(match,mock);
    try{
      await page.setViewportSize({width,height:900});
      const opening=()=>page.goto(base+route,{waitUntil:'domcontentloaded',timeout:60000});
      if(route==='/productos'){
        const [theme,doc]=await Promise.all([page.waitForResponse(r=>isApi(r,'/api/tema-visual'),{timeout:45000}),opening()]);
        qa(theme);assert(doc?.ok());const value=await theme.json();assert(value.success===true&&typeof value.data?.fondoTarjetas==='string'&&value.data.fondoTarjetas.trim());
        await expect.poll(()=>page.evaluate(()=>document.documentElement.style.getPropertyValue('--color-surface').trim().toLowerCase())).toBe(value.data.fondoTarjetas.trim().toLowerCase());
      }else if(route==='/cargas-masivas'){
        const [history,doc]=await Promise.all([page.waitForResponse(r=>isApi(r,historyApi),{timeout:45000}),opening()]);qa(history);assert(doc?.ok());
      }else assert((await opening())?.ok());
      await page.waitForURL(u=>u.origin===base&&u.pathname===route);
      if(route==='/productos'){
        const host=page.locator('app-productos-list'),loading=host.locator('.app-feedback--loading'),error=host.locator('.app-feedback--error');
        phase='carga-peticion';await expect.poll(()=>reads).toBeGreaterThan(0);
        const scoped=loading.filter({has:page.getByRole('heading',{name:'Cargando productos',exact:true})});
        phase='carga-titulo';await expect(scoped).toBeVisible();
        phase='carga-semantica';await expect(scoped).toHaveAttribute('role','status');await expect(scoped).toHaveAttribute('aria-busy','true');
        item.checks.push('CARGA_TEXTO_Y_ROL');
        phase='error';const failed=page.waitForResponse(r=>isApi(r,productApi)&&match(new URL(r.url()))&&r.status()===503);
        release();qa(await failed,503);
        await expect(error.getByRole('heading',{name:'No fue posible cargar los productos',exact:true})).toBeVisible();
        await expect(error.getByText('No se pudieron cargar los productos.',{exact:true})).toBeVisible();
        await expect(error).toHaveAttribute('role','alert');
        await expect(host.getByText('Detalle técnico sintético que no debe mostrarse',{exact:true})).toHaveCount(0);
        item.checks.push('ERROR_CONTEXTUAL_SIN_DETALLE_TECNICO');
        phase='reintento';
        const retry=error.getByRole('button',{name:'Reintentar',exact:true});
        const [ok]=await Promise.all([page.waitForResponse(r=>isApi(r,productApi)&&r.status()===200),retry.click()]);qa(ok);
        await expect(host.getByText(productName,{exact:true}).filter({visible:true}).first()).toBeVisible();
        await expect(error).toHaveCount(0);assert(reads>=2&&handlerErrors.length===0);
        item.checks.push('RECUPERACION_VERIFICADA');
      }else if(route==='/cargas-masivas'){
        phase='vacio';
        const empty=page.locator('app-cargas-masivas .app-feedback--empty');
        await expect(empty.getByRole('heading',{name:'Todavía no hay cargas registradas',exact:true})).toBeVisible({timeout:45000});
        await expect(empty.getByText('Las validaciones e importaciones aparecerán aquí para mantener su trazabilidad.',{exact:true})).toBeVisible();
        await expect(empty).toHaveAttribute('role','status');assert(reads>=1);
        item.checks.push('VACIO_TEXTO_Y_ROL');
      }else{
        phase='validacion-local';
        const host=page.locator('app-perfil'),next=host.locator('[formcontrolname="passwordNueva"]'),confirmation=host.locator('[formcontrolname="passwordConfirmacion"]');
        await next.fill('Sintetica-QA-01!');await confirmation.fill('Sintetica-QA-02!');await confirmation.blur();
        const alert=host.getByText('Las contraseñas no coinciden.',{exact:true});
        await expect(alert).toBeVisible();await expect(alert).toHaveAttribute('role','alert');
        await expect(host.getByRole('button',{name:'Cambiar contraseña',exact:true})).toBeDisabled();
        await confirmation.fill('Sintetica-QA-01!');await confirmation.blur();await expect(alert).toHaveCount(0);
        await next.fill('');await confirmation.fill('');
        item.checks.push('VALIDACION_Y_RECUPERACION_LOCAL_SIN_ENVIO');
      }
      assert(handlerErrors.length===0);item.pass=true;
    }catch(error){item.phase=phase;item.failure=error.name;}
    finally{abandoned=true;release();await Promise.allSettled([...pending]);if(route!=='/perfil')await page.unroute(match,mock);item.matchedReads=reads;item.handlerErrors=handlerErrors;}
    console.log('QAUI04_ROUTE_CASE '+JSON.stringify(item));
  }
  stage='logout';
  await page.setViewportSize({width:1280,height:900});
  await page.getByRole('button',{name:'Cerrar sesión',exact:true}).click();await page.waitForURL(loginUrl);
  await expect(login).toBeVisible();mark('LOGOUT');
  evidence.result=evidence.cases.length===6&&evidence.cases.every(c=>c.pass)&&evidence.unexpectedWrites===0?'PASS':'FINDINGS';
  await ctx.close();
}catch(error){
 console.error('QAUI04_FAILURE_STAGE='+stage+' class='+error.name);
 process.exitCode=1;
}
finally{await browser.close();writeFileSync(resolve(env.RUNNER_TEMP,'qa-ui02-evidence.json'),JSON.stringify(evidence)+'\n');}
