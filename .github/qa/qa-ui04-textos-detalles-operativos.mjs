import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { readFileSync, writeFileSync } from 'node:fs';
import assert from 'node:assert/strict';
const env=process.env,base='https://solqarynqa-nu.vercel.app',endpoint='/api/productos',missing=2147483647;
assert(env.CI==='true'&&env.GITHUB_REPOSITORY==='solqaryn/Solqaryn'&&env.GITHUB_REF==='refs/heads/qa'&&env.GITHUB_EVENT_NAME==='push'&&env.GITHUB_RUN_ATTEMPT==='1'&&env.GITHUB_WORKFLOW==='QA-UI-04 Textos de Detalles Operativos');
assert(env.QA_LIVE_USERNAME&&env.QA_LIVE_PASSWORD&&/^[1-9]\d{0,9}$/.test(env.QA_LIVE_TENANT||''));
const tenant=env.QA_LIVE_TENANT,pair=JSON.parse(readFileSync(resolve(env.RUNNER_TEMP,'qa-ui02-identity.json'),'utf8'));
assert(pair.head===env.GITHUB_SHA&&pair.front==='8b138de959602d0c15f208f9746e599a4b1dd5ae'&&/^[a-f0-9]{40}$/.test(pair.back));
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



  stage='detalles-operativos-simulado-lectura';
  const configs=[
    {route:'/devoluciones-clientes/1',endpoint:'/api/devoluciones-clientes',make:id=>{const data={id,ventaId:id,facturaId:id,estado:1,observaciones:'Observaciones sintéticas QA',montoReferencia:25,fechaCreacion:'2026-12-16T00:00:00Z',detalles:[{id,ventaDetalleId:id,productoId:id,productoNombreSnapshot:'Producto sintético QA',cantidad:2,resolucion:3,montoReferencia:25}]};return data;},verify:async(page,data,id)=>{
      const host=page.locator('app-devolucion-cliente-detail'),input=host.getByRole('link',{name:'Volver',exact:true});
      await expect(host.getByRole('heading',{name:'Devolución #'+id,level:1,exact:true})).toBeVisible();
      await expect(host.getByText(data.observaciones,{exact:true})).toBeVisible();
      await expect(host.getByRole('cell',{name:'Producto sintético QA',exact:true})).toBeVisible();
      return host;
    }},
    {route:'/inventario/conteos/1',endpoint:'/api/conteos-inventario',make:id=>{const data={id,numero:'CONTEO-SINTETICO-QA',tipo:5,tipoNombre:'Selectivo',estado:1,almacenId:id-1,almacenNombre:'Almacén sintético QA',esCiego:true,observaciones:'Conteo sintético QA',cantidadLineas:1,cantidadCapturadas:0,cantidadConDiferencia:0,diferenciaNeta:0,detalles:[{id,conteoInventarioId:id,productoVarianteId:id,productoSku:'SKU-CONTEO-QA',productoNombre:'Producto sintético QA',almacenId:id-1,ubicacionAlmacenId:null,stockEsperado:null,cantidadContada:null,diferencia:null}]};return data;},verify:async(page,data,id)=>{
      const host=page.locator('app-conteo-inventario-detail'),input=host.getByRole('region',{name:'Detalle de conteos',exact:true});
      await expect(host.getByRole('heading',{name:data.numero,level:1,exact:true})).toBeVisible();
      await expect(host.getByText(new RegExp(data.almacenNombre))).toBeVisible();
      await expect(input.getByRole('cell',{name:/SKU-CONTEO-QA/})).toBeVisible();
      return host;
    }},
    {route:'/devoluciones-proveedor/1',endpoint:'/api/devoluciones-proveedor',make:id=>{const data={id,numeroDevolucion:'DEV-SINTETICA-QA',proveedorId:id,ordenCompraId:id,recepcionCompraId:id,facturaProveedorId:id,proveedorNombreSnapshot:'Proveedor sintético QA',motivo:'Motivo sintético QA',observaciones:'Ensayo sin escritura',estado:1,moneda:'HNL',subtotalCredito:25,impuestoCredito:0,totalCredito:25,detalles:[{id,productoId:id,recepcionCompraDetalleId:id,productoSkuSnapshot:'SKU-QA',productoNombreSnapshot:'Producto sintético QA',cantidad:2,costoUnitarioSnapshot:12.5,impuestoUnitarioSnapshot:0,totalCredito:25}]};return data;},verify:async(page,data,id)=>{
      const host=page.locator('app-devolucion-proveedor-detail'),input=host.getByRole('link',{name:'Volver',exact:true});
      await expect(host.getByRole('heading',{name:data.numeroDevolucion,level:1,exact:true})).toBeVisible();
      await expect(host.getByText('Motivo sintético QA',{exact:true})).toBeVisible();
      await expect(host.getByRole('cell',{name:/Producto sintético QA/})).toBeVisible();
      return host;
    }},
    {route:'/notas-credito-cliente/1',endpoint:'/api/notas-credito-cliente',make:id=>{const data={id,facturaId:id,ventaId:id,moneda:'HNL',montoCredito:25,motivo:'Motivo sintético QA',observaciones:'Observaciones sintéticas QA',fechaCreacion:'2026-12-16T00:00:00Z',fechaActualizacion:'2026-12-16T00:00:00Z'};return data;},verify:async(page,data,id)=>{
      const host=page.locator('app-nota-credito-cliente-detail'),input=host.getByRole('link',{name:'Volver',exact:true});
      await expect(host.getByRole('heading',{name:'Detalle de nota de crédito',level:1,exact:true})).toBeVisible();
      await expect(host.getByRole('article',{name:'Detalle de la nota de crédito',exact:true})).toContainText(data.motivo);
      await expect(host.getByRole('article',{name:'Detalle de la nota de crédito',exact:true})).toContainText(data.observaciones);
      return host;
    }},
    {route:'/inventario/transferencias/1',endpoint:'/api/transferencias-inventario',make:id=>{const data={id,numero:'TR-SINTETICA-QA',estado:'Borrador',almacenOrigenId:id-1,almacenDestinoId:id-2,almacenOrigenNombre:'Origen sintético QA',almacenDestinoNombre:'Destino sintético QA',observaciones:'Transferencia sintética QA',detalles:[{id,productoVarianteId:id,productoSkuSnapshot:'SKU-TR-QA',cantidadSolicitada:2,cantidadAprobada:0,cantidadDespachada:0,cantidadRecibida:0,cantidadDanada:0,cantidadFaltante:0,cantidadSobrante:0}]};return data;},verify:async(page,data,id)=>{
      const host=page.locator('app-transferencia-detail'),input=host.getByRole('region',{name:'Detalle de transferencias',exact:true});
      await expect(host.getByRole('heading',{name:data.numero,level:1,exact:true})).toBeVisible();
      await expect(host.getByText(data.almacenOrigenNombre,{exact:true})).toBeVisible();
      await expect(host.getByText(data.almacenDestinoNombre,{exact:true})).toBeVisible();
      await expect(input.getByRole('cell',{name:'SKU-TR-QA',exact:true})).toBeVisible();
      return host;
    }},
    {route:'/recepciones-compra/1',endpoint:'/api/recepciones-compra',make:id=>{const data={id,numeroRecepcion:'REC-SINTETICA-QA',ordenCompraId:id,numeroOrdenCompra:'OC-SINTETICA-QA',estado:1,cantidadRecibidaTotal:2,cantidadAceptadaTotal:2,cantidadDanadaTotal:0,cantidadFaltanteTotal:0,cantidadSobranteTotal:0,observaciones:'Observaciones sintéticas QA',detalles:[{id,productoId:id,almacenId:id,productoSkuSnapshot:'SKU-QA',productoNombreSnapshot:'Producto sintético QA',cantidadRecibida:2,cantidadAceptada:2,cantidadDanada:0,cantidadFaltante:0,cantidadSobrante:0}]};return data;},verify:async(page,data,id)=>{
      const host=page.locator('app-recepcion-compra-detail'),input=host.getByRole('button',{name:'Volver',exact:true});
      await expect(host.getByRole('heading',{name:'Detalle de recepción',level:1,exact:true})).toBeVisible();
      await expect(host.getByText(data.numeroRecepcion,{exact:true})).toBeVisible();
      await expect(host.getByRole('cell',{name:/Producto sintético QA/})).toBeVisible();
      return host;
    }},
    {route:'/notas-credito-proveedor/1',endpoint:'/api/notas-credito-proveedor',make:id=>{const data={id,numeroNotaCredito:'NC-SINTETICA-QA',proveedorId:id,facturaProveedorId:id,devolucionProveedorId:null,proveedorNombreSnapshot:'Proveedor sintético QA',fechaEmisionUtc:'2026-12-16T00:00:00Z',motivo:'Motivo sintético QA',observaciones:'Ensayo sin escritura',estado:1,moneda:'HNL',subtotalCredito:25,impuestoCredito:0,totalCredito:25};return data;},verify:async(page,data,id)=>{
      const host=page.locator('app-nota-credito-proveedor-detail'),input=host.getByRole('link',{name:'Volver',exact:true});
      await expect(host.getByRole('heading',{name:'Nota de crédito '+data.numeroNotaCredito,level:1,exact:true})).toBeVisible();
      await expect(host.getByText('Motivo sintético QA',{exact:true})).toBeVisible();
      await expect(host.getByText('Borrador',{exact:true})).toBeVisible();
      return host;
    }}
  ];
  for(const spec of configs)for(const width of [390,1280]){
    const id=2147483646,route=spec.route,url=route.replace(/\/1$/,'/'+id);
    const api=spec.endpoint+'/'+id,resource=base+api,data=spec.make(id);
    const c={route,width,checks:[],fixture:'LECTURA_SIMULADA_NO_PERSISTIDA'};evidence.cases.push(c);
    let phase='lectura-controlada',hits=0;
    const mock=async r=>{
      const req=r.request(),h=await req.allHeaders(),u=new URL(req.url());
      if(req.method()!=='GET'||u.origin!==base||u.pathname!==api||h['x-empresa-id']!==tenant||!h.authorization?.startsWith('Bearer '))return r.fallback();
      hits++;
      return r.fulfill({status:200,contentType:'application/json',headers:{'x-solqaryn-environment':'QA','cache-control':'no-store'},body:JSON.stringify({success:true,data})});
    };
    await page.route(resource,mock);
    try{
      await page.setViewportSize({width,height:900});
      const [response,doc]=await Promise.all([page.waitForResponse(r=>isApi(r,api),{timeout:45000}),page.goto(base+url,{waitUntil:'domcontentloaded',timeout:60000})]);
      qa(response);assert(doc?.ok()&&hits>0);
      await page.waitForURL(u=>u.origin===base&&u.pathname===url);
      phase='titulo-y-texto-del-detalle';
      const host=await spec.verify(page,data,id);
      phase='codificacion-renderizada';
      assert(!/[\uFFFD]|[ÃÂ][\u0080-\u00BF]/u.test(await host.innerText()));
      c.checks.push('TITULO_EXACTO','TEXTO_ENTIDAD_O_ESTADO','SIN_CORRUPCION_VISIBLE');
      c.pass=true;
    }catch(error){c.phase=phase;c.failure=error.name;}finally{await page.unroute(resource,mock);}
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
