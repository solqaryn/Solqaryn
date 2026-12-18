import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { readFileSync, writeFileSync } from 'node:fs';
import assert from 'node:assert/strict';
const env=process.env,base='https://solqarynqa-nu.vercel.app',endpoint='/api/productos',missing=2147483647;
assert(env.CI==='true'&&env.GITHUB_REPOSITORY==='solqaryn/Solqaryn'&&env.GITHUB_REF==='refs/heads/qa'&&env.GITHUB_EVENT_NAME==='push'&&env.GITHUB_RUN_ATTEMPT==='1'&&env.GITHUB_WORKFLOW==='QA-UI-04 Textos del lote conjunto en QA');
assert(env.QA_LIVE_USERNAME&&env.QA_LIVE_PASSWORD&&/^[1-9]\d{0,9}$/.test(env.QA_LIVE_TENANT||''));
const tenant=env.QA_LIVE_TENANT,pair=JSON.parse(readFileSync(resolve(env.RUNNER_TEMP,'qa-ui02-identity.json'),'utf8'));
assert(pair.head===env.GITHUB_SHA&&pair.front==='e8abc5413371e84cdaaff9a09005a484a09e30bc'&&/^[a-f0-9]{40}$/.test(pair.back));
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
  if(u.origin===base&&u.pathname==='/api/empresa-configuracion/tenant/'+tenant){await route.abort();return;}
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





 const id=missing-1,api='/api/productos/'+id,mail='/api/email-empresarial/tenants/'+tenant,ware='/api/almacenes/activos';
 const nombre='Producto sintético QA';
 const producto={id,nombre,descripcion:'Lectura simulada QA',activo:true,cantidad:7,costo:30,precio:45,imagenes:[],variantes:[{id:id-1,productoId:id,productoNombre:nombre,sku:'QA-LING',etiqueta:'QA-LING',activo:true,eliminado:false,esTecnica:false,cantidad:7,costo:30,precio:45,umbralStockBajo:1,estadoInventario:'Disponible',imagenes:[]}]};
 const success=data=>({status:200,json:{success:true,data}});
 const routes=[
  {scenario:'CORREO_CONTEXTO',path:'/configuracion',mock:mail,status:403,code:'EMAIL_TENANT_CONTEXT_MISMATCH',copy:'La empresa activa no coincide con la de la solicitud.'},
  {scenario:'CORREO_ACCESO',path:'/configuracion',mock:mail,status:403,code:'EMAIL_TENANT_FORBIDDEN',copy:'No tienes acceso a la empresa solicitada.'},
  {scenario:'PRODUCTO_DETALLE',path:'/productos/'+id,mock:api,data:{...producto,variantes:[]},tag:'app-producto-detail',copy:'Producto sin variantes. Puede seguir operando con sus existencias generales.'},
  {scenario:'PRODUCTO_EDICION',path:'/productos/'+id+'/editar',mock:api,data:producto,tag:'app-producto-form',copy:'La identidad exacta es Producto + Marca + Modelo + Color + Talla. Usa el mantenimiento de variantes para editarlas o ajustar sus existencias.'},
  {scenario:'INVENTARIO_ANTIGUEDAD',path:'/centro-reportes/inventario/stock-health',tag:'app-reporte-stock-health'}
 ];
 for(const c of routes.filter(c=>c.scenario==='INVENTARIO_ANTIGUEDAD'))for(const width of [390,1280]){
  const item={scenario:c.scenario,width,checks:[],mode:c.mock?'GET_SIMULADO':'LECTURA_QA'};evidence.cases.push(item);
  let phase='navigation',hits=0;
  const match=u=>u.origin===base&&u.pathname===c.mock;
  const mock=async r=>{
   const req=r.request(),h=await req.allHeaders();
   if(req.method()!=='GET'||h['x-empresa-id']!==tenant||!h.authorization?.startsWith('Bearer '))return r.abort();
   hits++;
   return r.fulfill({...c.code?{status:403,json:{code:c.code,detail:'Respuesta sintética de QA',title:'Respuesta sintética de QA'}}:success(c.data),headers:{'x-solqaryn-environment':'QA','cache-control':'no-store'}});
  };
  if(c.mock)await page.route(match,mock);
  try{
   await page.setViewportSize({width,height:900});
   if(c.mock){
    const [r,d]=await Promise.all([page.waitForResponse(resp=>isApi(resp,c.mock),{timeout:45000}),page.goto(base+c.path,{waitUntil:'domcontentloaded',timeout:60000})]);
    qa(r,c.status??200);assert(d?.ok()&&hits>0);
   } else {
    const d=await page.goto(base+c.path,{waitUntil:'domcontentloaded',timeout:60000});
    assert(d?.ok());
   }
   phase='texto';
   if(c.code){
    await expect(page.locator('app-email-empresarial-card').getByRole('alert').filter({hasText:c.copy})).toBeVisible();
   }else if(c.copy){
    await expect(page.locator(c.tag).getByText(c.copy,{exact:true})).toBeVisible();
   }else {
    const host=page.locator(c.tag), select=host.locator('select[formcontrolname="tipoReporte"]');
    phase='filtro_visible';
    await expect(host.getByRole('heading',{name:'Salud de inventario',exact:true})).toBeVisible();
    await expect(select).toBeVisible();
    phase='seleccionar_antiguedad';
    await select.selectOption({label:'Antigüedad'});
    await expect(select.locator('option:checked')).toHaveText('Antigüedad');
    phase='consultar_filtro_4';
    const endpoint='/api/inventario/reportes/stock-health';
    const [r]=await Promise.all([page.waitForResponse(resp=>isApi(resp,endpoint)&&new URL(resp.url()).searchParams.get('tipoReporte')==='4'),host.getByRole('button',{name:'Consultar',exact:true}).click()]);
    qa(r);
    item.checks.push('FILTRO_4');
   }
   item.checks.push('TEXTO_CORREGIDO');item.pass=true;
  }catch(error){item.phase=phase;item.failure=error.name;}
  finally{if(c.mock)await page.unroute(match,mock);}
  console.log('QAUI04_ROUTE_CASE '+JSON.stringify(item));
 }
  stage='logout';
  await page.setViewportSize({width:1280,height:900});
  await page.getByRole('button',{name:'Cerrar sesión',exact:true}).click();await page.waitForURL(loginUrl);
  await expect(login).toBeVisible();mark('LOGOUT');
  evidence.result=evidence.cases.length===2&&evidence.cases.every(c=>c.pass)&&evidence.unexpectedWrites===0?'PASS':'FINDINGS';
  await ctx.close();
}catch(error){
 console.error('QAUI04_FAILURE_STAGE='+stage+' class='+error.name);
 process.exitCode=1;
}
finally{await browser.close();writeFileSync(resolve(env.RUNNER_TEMP,'qa-ui02-evidence.json'),JSON.stringify(evidence)+'\n');}
