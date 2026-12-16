import { auditQaUi02 } from '../../frontend/e2e/qa-ui02-audit.ts';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { readFileSync, writeFileSync } from 'node:fs';
import assert from 'node:assert/strict';
const env=process.env,base='https://solqarynqa-nu.vercel.app',endpoint='/api/facturas',missing=2147483647;
assert(env.CI==='true'&&env.GITHUB_REPOSITORY==='solqaryn/Solqaryn'&&env.GITHUB_REF==='refs/heads/qa'&&env.GITHUB_EVENT_NAME==='push'&&env.GITHUB_RUN_ATTEMPT==='1'&&env.GITHUB_WORKFLOW==='QA - Accesibilidad por lectura en QA');
assert(env.QA_LIVE_USERNAME&&env.QA_LIVE_PASSWORD&&/^[1-9]\d{0,9}$/.test(env.QA_LIVE_TENANT||''));
const tenant=env.QA_LIVE_TENANT,pair=JSON.parse(readFileSync(resolve(env.RUNNER_TEMP,'qa-ui02-identity.json'),'utf8'));
assert(pair.head===env.GITHUB_SHA&&pair.front===pair.head&&/^[a-f0-9]{40}$/.test(pair.back));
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
  assert(g.data.esAdministrador||g.data.permisos.includes('Facturacion:Ver'));
  await page.waitForURL(u=>u.origin===base&&u.pathname!=='/login');mark('TENANT_AUTHORITY');
  const headers={Authorization:'Bearer '+auth.data.token,'X-Empresa-Id':tenant,'Cache-Control':'no-cache'};

  const checkContentFocus=async()=>{
    for(let step=1;step<=64;step++){
      await page.keyboard.press('Tab');
      const x=await page.evaluate(()=>{
        const el=document.activeElement;
        if(!el||!el.closest('#main-content form')||!el.matches('input:not([type=hidden]),textarea,select,[role=combobox],[role=switch]'))return null;
        const r=el.getBoundingClientRect(),clip={left:Math.max(0,r.left),right:Math.min(innerWidth,r.right),top:Math.max(0,r.top),bottom:Math.min(innerHeight,r.bottom)};
        if(clip.right<=clip.left||clip.bottom<=clip.top)return {unobscured:false,focusVisible:el.matches(':focus-visible')};
        const visible=[.16,.5,.84].some(dx=>[.16,.5,.84].some(dy=>{
          const hit=document.elementFromPoint(clip.left+(clip.right-clip.left)*dx,clip.top+(clip.bottom-clip.top)*dy);
          return hit===el||Boolean(hit&&el.contains(hit));
        }));
        return {unobscured:visible,focusVisible:el.matches(':focus-visible')};
      });
      if(x){const name=await page.locator(':focus').ariaSnapshot();return {...x,step,named:/^\s*- [a-z]+ "(?:[^"\\]|\\.)+"/.test(name)};}
    }
    return null;
  };
  const id=missing-1, productId=2147483611, variantId=2147483612, marker='QA UI02 venta sintética';
  const apiPath='/api/ventas/'+id;
  stage='verify-fixture-absence';
  qa(await ctx.request.get(base+apiPath,{headers,maxRedirects:0}),404);
  const variant={id:variantId,productoId:productId,sku:'QA56-SINTETICO',cantidad:30,costo:12,precio:100,activo:true,estaAgotada:false,colorNombre:'QA'};
  const product={id:productId,nombre:'QA producto sintético',marca:'QA',modelo:'56',cantidad:30,costo:12,precio:100,activo:true,estaAgotado:false,usaVariantes:true,variantes:[variant]};
  const sale={id,numeroVenta:'QA56-BORRADOR',clienteNombre:'QA cliente sintético',estado:'Borrador',estadoPago:'Pendiente',metodoPago:'Efectivo',notas:marker,fecha:'2026-12-16T12:00:00Z',fechaCreacion:'2026-12-16T12:00:00Z',utilidadBruta:88,detalles:[{id:1,productoId:productId,productoVarianteId:variantId,productoNombre:product.nombre,cantidad:1,precioUnitario:100,subtotal:100}],importeBruto:100,importeProductos:100,subtotal:100,descuentosAplicados:[],totalDescuento:0,impuestosAplicados:[],totalImpuesto:0,impuestoIncluido:0,impuestoAdicional:0,costoEnvio:0,envioExonerado:true,motivoExoneracionEnvio:'Retiro en mostrador QA',total:100,descuento:0,impuesto:0};
  const routes=[
    ['/ventas/1','/ventas/'+id,apiPath,sale,'app-venta-detail',false],
    ['/ventas/1/editar','/ventas/'+id+'/editar',apiPath,sale,'app-venta-form',true]
  ];
  stage='synthetic-read-fixtures';
  for(const width of [390,1280])for(const [route,url,api,data,selector,isForm] of routes){
    const item={route,width,fixture:'SIMULADO_GET_NO_PERSISTIDO'};evidence.cases.push(item);
    let hits=0,phase='synthetic-identity';
    const known=new Map([[api,data]]);
    if(isForm)known.set('/api/productos/'+productId,product);
    const pattern=u=>u.origin===base&&known.has(u.pathname);
    const mock=async r=>{
      if(r.request().method()!=='GET')return r.fallback();
      const h=await r.request().allHeaders();
      assert(h.authorization?.startsWith('Bearer ')&&h['x-empresa-id']===tenant);
      const path=new URL(r.request().url()).pathname;if(path===api)hits++;
      await r.fulfill({status:200,headers:{'x-solqaryn-environment':'QA'},json:{success:true,data:known.get(path),message:'',errors:[]}});
    };
    try{
      await page.route(pattern,mock);await page.setViewportSize({width,height:900});
      const [response,doc]=await Promise.all([page.waitForResponse(r=>isApi(r,api),{timeout:25000}),page.goto(base+url,{waitUntil:'domcontentloaded'})]);
      qa(response);assert(doc?.ok());
      await page.waitForURL(u=>u.origin===base&&u.pathname===url,{timeout:12000});
      phase='visible-synthetic-content';
      const host=page.locator(selector);await expect(host).toBeVisible();
      await expect(host.getByRole('heading',{level:1}).first()).toBeVisible({timeout:12000});
      if(isForm){
        const form=host.locator('form:visible').first();await expect(form).toBeVisible();
        await expect(form.locator('[formcontrolname="notas"]').first()).toHaveValue(marker,{timeout:15000});
      }else{
        await expect(host.getByRole('heading',{name:'QA56-BORRADOR',exact:true})).toBeVisible();
        await expect(host.getByRole('cell',{name:'QA producto sintético',exact:true})).toBeVisible({timeout:12000});
      }
      phase='measure';assert(hits>=1);
      if(isForm)item.contentFocus=await checkContentFocus();
      item.measurement=await auditQaUi02(page);
      const focus=item.contentFocus;
      if(isForm&&(!focus||!focus.named||!focus.unobscured||!focus.focusVisible))item.measurement.findings.push({rule:'foco-de-teclado-en-campo-nombrado-y-no-obstruido',count:1});
    }catch(error){item.failure=error.name;item.phase=phase;}
    finally{await page.unroute(pattern,mock);item.mockReads=hits;}
  }
  const measured=evidence.cases.filter(c=>c.measurement).length, findings=evidence.cases.filter(c=>c.measurement?.findings.length).length;
  console.log('QAUI02_READONLY_SWEEP expected=4 measured='+measured+' affected='+findings+' writes='+evidence.unexpectedWrites);
  for(const c of evidence.cases)console.log('QAUI02_READONLY_ROUTE '+JSON.stringify({route:c.route,width:c.width,findings:c.measurement?.findings??null,failure:c.failure??null,phase:c.phase??null,http:c.http??null,contentFocus:c.contentFocus??null,fixture:c.fixture,mockReads:c.mockReads}));
  assert(evidence.cases.length===4&&evidence.unexpectedWrites===0);
  stage='logout';
  await page.setViewportSize({width:1280,height:900});
  await page.getByRole('button',{name:'Cerrar sesión',exact:true}).click();await page.waitForURL(loginUrl);
  await expect(login).toBeVisible();mark('LOGOUT');evidence.result=measured===4&&findings===0?'PASS':'FINDINGS';await ctx.close();
}catch(error){
 evidence.failureStage=stage;
 const frame=String(error?.stack??'').match(/qa-ui02-rutas-lectura\.mjs:(\d+):\d+/);
 console.error('QAUI02_FAILURE_STAGE='+stage+' class='+error.name+' line='+(frame?.[1]??'unknown'));
 process.exitCode=1;
}
finally{await browser.close();writeFileSync(resolve(env.RUNNER_TEMP,'qa-ui02-evidence.json'),JSON.stringify(evidence)+'\n');}
