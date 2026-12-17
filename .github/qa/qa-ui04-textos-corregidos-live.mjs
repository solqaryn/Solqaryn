import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { readFileSync, writeFileSync } from 'node:fs';
import assert from 'node:assert/strict';
const env=process.env,base='https://solqarynqa-nu.vercel.app',endpoint='/api/productos',missing=2147483647;
assert(env.CI==='true'&&env.GITHUB_REPOSITORY==='solqaryn/Solqaryn'&&env.GITHUB_REF==='refs/heads/qa'&&env.GITHUB_EVENT_NAME==='push'&&env.GITHUB_RUN_ATTEMPT==='1'&&env.GITHUB_WORKFLOW==='QA-UI-04 Textos Corregidos en QA');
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




  stage='flujos-comerciales-lectura-simulada';
  const id=missing-1, productId=2147483611, variantId=2147483612, clienteId=2147483610, marker='QA UI02 borrador sintético';
  const line={id:31,productoId:productId,productoNombreSnapshot:'QA producto sintético',cantidad:2,precioUnitario:12.5,total:25};
  const quote={id,clienteId,clienteNombreSnapshot:'QA cliente sintético',estado:1,total:25,observaciones:marker,detalles:[line]};
  const order={...quote,cotizacionId:clienteId,facturado:false,detalles:[{...line,productoVarianteId:variantId}]};
  const variant={id:variantId,productoId:productId,sku:'QA56-SINTETICO',cantidad:30,costo:12,precio:100,activo:true,estaAgotada:false,colorNombre:'QA'};
  const product={id:productId,nombre:'QA producto sintético',marca:'QA',modelo:'56',cantidad:30,costo:12,precio:100,activo:true,estaAgotado:false,usaVariantes:true,variantes:[variant]};
  const sale={id,numeroVenta:'QA56-BORRADOR',clienteNombre:'QA cliente sintético',estado:'Borrador',estadoPago:'Pendiente',metodoPago:'Efectivo',notas:marker,fecha:'2026-12-16T12:00:00Z',fechaCreacion:'2026-12-16T12:00:00Z',utilidadBruta:88,detalles:[{id:1,productoId:productId,productoVarianteId:variantId,productoNombre:product.nombre,cantidad:1,precioUnitario:100,subtotal:100}],importeBruto:100,importeProductos:100,subtotal:100,descuentosAplicados:[],totalDescuento:0,impuestosAplicados:[],totalImpuesto:0,impuestoIncluido:0,impuestoAdicional:0,costoEnvio:0,envioExonerado:true,motivoExoneracionEnvio:'Retiro en mostrador QA',total:100,descuento:0,impuesto:0};
  const row={id:missing-2,pedidoVentaId:id,reservaInventarioId:missing-3,estado:6,detalles:[{id:1,productoVarianteId:missing-4,almacenId:missing-5,ubicacionAlmacenId:null,cantidadPreparar:2,productoSkuSnapshot:'QA59-SINTETICO'}]};

  const configs=[["/cotizaciones/1","/api/cotizaciones/","app-cotizacion-detail","Cotización COT-","quoteDetail"],["/pedidos-venta/1","/api/pedidos-venta/","app-pedido-venta-detail","Pedido PED-","orderDetail"]];
  for(const [route,endpoint,tag,title,kind] of configs)for(const width of [390,1280]){
    const c={route,width,checks:[],fixture:'LECTURA_SIMULADA_NO_PERSISTIDA'};evidence.cases.push(c);
    const api=endpoint+id,url=route.replace(/\/1(?=\/|$)/,'/'+id);
    const reason='Motivo sintético de revisión';
    const payloads={quoteDetail:{...quote,estado:4,motivoRechazo:reason},quoteEdit:quote,orderDetail:{...order,estado:3,motivoAnulacion:reason},orderEdit:order,prep:row,saleDetail:sale,saleEdit:sale};
    const known=new Map([[api,payloads[kind]]]);
    if(kind==='quoteEdit'){
      known.set('/api/clientes/activos',[{id:clienteId,nombre:'QA cliente sintético'}]);
      known.set('/api/productos',{items:[{id:productId,nombre:'QA producto sintético',precio:12.5,activo:true}],page:1,pageSize:100,totalCount:1,totalPages:1});
    }
    if(kind==='saleEdit')known.set('/api/productos/'+productId,product);
    const pattern=u=>u.origin===base&&known.has(u.pathname);
    let phase='lectura-controlada',hits=0;
    const mock=async r=>{
      const req=r.request(),u=new URL(req.url()),h=await req.allHeaders();
      if(req.method()!=='GET'||h['x-empresa-id']!==tenant||!h.authorization?.startsWith('Bearer '))return r.fallback();
      if(u.pathname===api)hits++;
      await r.fulfill({status:200,headers:{'x-solqaryn-environment':'QA','cache-control':'no-store'},json:{success:true,data:known.get(u.pathname),message:'',errors:[]}});
    };
    await page.route(pattern,mock);
    try{
      await page.setViewportSize({width,height:900});
      const [response,doc]=await Promise.all([page.waitForResponse(r=>isApi(r,api),{timeout:45000}),page.goto(base+url,{waitUntil:'domcontentloaded',timeout:60000})]);
      qa(response);assert(doc?.ok()&&hits>0);
      await page.waitForURL(u=>u.origin===base&&u.pathname===url);
      const host=page.locator(tag);
      phase='titulo';
      const withId=kind==='quoteDetail'||kind==='orderDetail';
      await expect(host.getByRole('heading',{name:title+(withId?id:''),level:1,exact:true})).toBeVisible();
      phase='texto-condicionado-o-etiqueta';
      if(withId){
        const label=kind==='quoteDetail'?'Motivo de rechazo:':'Motivo de anulación:';
        phase='etiqueta-del-motivo';
        const heading=host.locator('strong').and(host.getByText(label,{exact:true}));
        await expect(heading).toBeVisible();
        c.checks.push('ETIQUETA_ACTUAL_VISIBLE');
        phase='valor-del-motivo';
        const paragraph=heading.locator('xpath=parent::p');
        await expect(paragraph).toHaveText(label+' '+reason);
        c.checks.push('MOTIVO_SIMULADO_VISIBLE');
        c.checks.push('PREPOSICION_CORREGIDA');
      }else if(kind==='prep'){
        await expect(host.getByText('Preparación cancelada',{exact:true})).toBeVisible();
        await expect(host.getByText('Sin motivo registrado.',{exact:true})).toBeVisible();
      }else if(kind==='saleDetail'){
        await expect(host.getByRole('cell',{name:'QA producto sintético',exact:true})).toBeVisible();
      }else if(kind==='saleEdit'){
        await expect(host.getByRole('textbox',{name:'Notas (opcional)',exact:true})).toHaveValue(sale.notas);
      }else{
        await expect(host.getByRole('textbox',{name:'Observaciones',exact:true})).toHaveValue(marker);
      }
      assert(!/[\uFFFD]|[ÃÂ][\u0080-\u00BF]/u.test(await host.innerText()));
      c.checks.push('TITULO_EXACTO','TEXTO_CONDICIONADO_O_ETIQUETA','SIN_CORRUPCION_VISIBLE');c.pass=true;
    }catch(error){c.phase=phase;c.failure=error.name;}finally{await page.unroute(pattern,mock);}
    console.log('QAUI04_ROUTE_CASE '+JSON.stringify(c));
  }
  stage='textos-reportes';
  const reportConfigs=[["/centro-reportes/inventario/valorizacion","app-reporte-inventario-valorizacion","Valorización de inventario",2,"Consulta el valor de las existencias y los importes disponibles para tus permisos.",false],["/centro-reportes/inventario/kardex","app-reporte-inventario-kardex","Kardex de inventario",2,"Consulta los movimientos de inventario por producto, almacén y período.",false],["/centro-reportes/inventario/stock-health","app-reporte-stock-health","Salud de inventario",2,"Consulta existencias bajas, productos agotados o sin movimiento, antigüedad y rotación de inventario.",false],["/centro-reportes/inventario/reconciliacion","app-reporte-reconciliacion","Reconciliación de inventario",2,"Revisa el historial de conteos, transferencias y ajustes. Los importes se muestran según tus permisos.",false],["/centro-reportes/compras","app-reportes-compras","Reporte de compras",1,"Consulta órdenes de compra, recepciones, facturas y devoluciones registradas.",false]];
  for(const [route,tag,title,level,subtitle,editorialReview] of reportConfigs)for(const width of [390,1280]){
    const c={route,width,checks:[]};evidence.cases.push(c);
    let phase='navigation';
    try{
      await page.setViewportSize({width,height:900});
      assert((await page.goto(base+route,{waitUntil:'domcontentloaded',timeout:60000}))?.ok());
      await page.waitForURL(u=>u.origin===base&&u.pathname===route);
      const host=page.locator(tag);
      phase='titulo';
      await expect(host.getByRole('heading',{name:title,level,exact:true})).toBeVisible({timeout:45000});
      phase='descripcion';
      await expect(host.getByText(subtitle,{exact:true})).toBeVisible();
      c.checks.push('TITULO_EXACTO','DESCRIPCION_VISIBLE','SIN_CORRUPCION_EN_TITULO_Y_DESCRIPCION');
      assert(!/[\uFFFD]|[ÃÂ][\u0080-\u00BF]/u.test(await host.getByText(subtitle,{exact:true}).innerText()));
      // Observed does not mean accepted: technical wording stays on the editorial queue.
      if(editorialReview)c.editorialReview='DESCRIPCION_TECNICA';
      c.pass=true;
    }catch(error){c.phase=phase;c.failure=error.name;}
    console.log('QAUI04_ROUTE_CASE '+JSON.stringify(c));
  }
  stage='logout';
  await page.setViewportSize({width:1280,height:900});
  await page.getByRole('button',{name:'Cerrar sesión',exact:true}).click();await page.waitForURL(loginUrl);
  await expect(login).toBeVisible();mark('LOGOUT');
  evidence.result=evidence.cases.length===14&&evidence.cases.every(c=>c.pass)&&evidence.unexpectedWrites===0?'PASS':'FINDINGS';
  await ctx.close();
}catch(error){
 console.error('QAUI04_FAILURE_STAGE='+stage+' class='+error.name);
 process.exitCode=1;
}
finally{await browser.close();writeFileSync(resolve(env.RUNNER_TEMP,'qa-ui02-evidence.json'),JSON.stringify(evidence)+'\n');}
