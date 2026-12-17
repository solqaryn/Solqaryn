import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { readFileSync, writeFileSync } from 'node:fs';
import assert from 'node:assert/strict';
const env=process.env,base='https://solqarynqa-nu.vercel.app',endpoint='/api/productos',missing=2147483647;
assert(env.CI==='true'&&env.GITHUB_REPOSITORY==='solqaryn/Solqaryn'&&env.GITHUB_REF==='refs/heads/qa'&&env.GITHUB_EVENT_NAME==='push'&&env.GITHUB_RUN_ATTEMPT==='1'&&env.GITHUB_WORKFLOW==='QA-UI-04 Textos de Documentos Restantes');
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








  stage='textos-documentos-restantes';
  const configs=[(()=>{
  const id=2147483646;
  const order={id,estado:'Borrador',proveedorId:id,moneda:'USD',condicionesCompra:'Condición sintética QA',observaciones:'Orden sintética QA',detalles:[{productoId:id,cantidadOrdenada:3,precioUnitario:12.5,descuento:0,impuesto:0,observacion:'Línea sintética QA'}]};
  const paged=items=>({items,page:1,pageSize:100,totalCount:items.length,totalPages:1});
  const catalogs=new Map([
    ['/api/proveedores/activos',[{id,nombre:'Proveedor sintético QA',nombreComercial:'Proveedor sintético QA',razonSocial:'Proveedor sintético QA',activo:true}]],
    ['/api/solicitudes-compra?page=1&pageSize=100&estado=Aprobada',paged([])],
    ['/api/productos?page=1&pageSize=100&sortBy=Nombre&sortDirection=asc&activo=true',paged([{id,nombre:'Producto sintético QA',activo:true}])],
    ['/api/productos/'+id+'/variantes?incluirInactivas=true',[]]
  ]);
  const routes=[
    ['ordenes-compra','app-orden-compra-form','Editar orden de compra',order,false,catalogs,'moneda']
  ];
  return routes.map(([kind,tag,title,data,gallery,catalogs,field])=>{const suffix=field===null?'':'/editar';return {route:'/'+kind+'/1'+suffix,url:'/'+kind+'/'+id+suffix,api:'/api/'+kind+'/'+id,tag,title,data,catalogs,field};});})(),
(()=>{
  const id=2147483646;
  const purchase={id,numeroCompra:'COMPRA-SINTETICA-QA',fecha:'2026-12-16T00:00:00Z',fechaCreacion:'2026-12-16T00:00:00Z',proveedorNombre:'Proveedor sintético QA',estado:'Borrador',estadoPago:'Pendiente',metodoPago:'Efectivo',subtotal:25,descuento:0,impuesto:0,total:25,impuestosAplicados:[],detalles:[{id,productoId:id,productoNombre:'Producto sintético QA',productoMarca:'',productoModelo:'',cantidad:2,costoUnitario:12.5,subtotal:25}]};
  const catalogs=new Map([['/api/compras/'+id+'/documentos',[]]]);
  const routes=[
    ['compras','app-compra-detail',purchase.numeroCompra,purchase,false,catalogs,null]
  ];
  return routes.map(([kind,tag,title,data,gallery,catalogs,field])=>{const suffix=field===null?'':'/editar';return {route:'/'+kind+'/1'+suffix,url:'/'+kind+'/'+id+suffix,api:'/api/'+kind+'/'+id,tag,title,data,catalogs,field};});})(),
(()=>{
  const id=2147483646;
  const prod=id-1;
  const purchase={id,numeroCompra:'COMPRA-SINTETICA-QA',documentoReferencia:'QA-FACTURA-FICTICIA',fecha:'2026-12-16T00:00:00Z',fechaCreacion:'2026-12-16T00:00:00Z',proveedorId:id,proveedorNombre:'Proveedor sintético QA',estado:'Borrador',estadoPago:'Pendiente',metodoPago:'Efectivo',subtotal:25,descuento:0,impuesto:0,total:25,impuestosAplicados:[],detalles:[{id,productoId:prod,productoNombre:'Producto sintético QA',productoMarca:'',productoModelo:'',cantidad:2,costoUnitario:12.5,subtotal:25}]};
  const catalogs=new Map([['/api/productos/'+prod,{id:prod,nombre:'Producto sintético QA',activo:true,usaVariantes:false,variantes:[]}],['/api/metodos-pago/activos',[{id,codigo:'Efectivo',nombre:'Efectivo',activo:true,orden:1}]]]);
  const routes=[
    ['compras','app-compra-form','Editar compra (Borrador)',purchase,false,catalogs,'documentoReferencia']
  ];
  return routes.map(([kind,tag,title,data,gallery,catalogs,field])=>{const suffix=field===null?'':'/editar';return {route:'/'+kind+'/1'+suffix,url:'/'+kind+'/'+id+suffix,api:'/api/'+kind+'/'+id,tag,title,data,catalogs,field};});})(),
(()=>{
  const id=2147483646;
  const factura={id,numeroFactura:'FP-SINTETICA-QA',proveedorId:id,ordenCompraId:id,proveedorNombreSnapshot:'Proveedor sintético QA',moneda:'HNL',fechaEmisionUtc:'2026-12-16T00:00:00Z',estado:'Borrador',esEditable:true,subtotal:25,descuento:0,impuesto:0,total:25,detalles:[{id,productoId:id,ordenCompraDetalleId:id,productoNombreSnapshot:'Producto sintético QA',cantidadFacturada:2,precioUnitario:12.5,descuento:0,impuesto:0,subtotal:25,total:25}]};
  const routes=[
    ['facturas-proveedor','app-factura-proveedor-detail','Factura '+factura.numeroFactura,factura,false,new Map(),null]
  ];
  return routes.map(([kind,tag,title,data,gallery,catalogs,field])=>{const suffix=field===null?'':'/editar';return {route:'/'+kind+'/1'+suffix,url:'/'+kind+'/'+id+suffix,api:'/api/'+kind+'/'+id,tag,title,data,catalogs,field};});})(),
(()=>{
  const id=2147483646;
  const factura={id,numeroFactura:'FP-SINTETICA-QA',proveedorId:id,ordenCompraId:id,proveedorNombreSnapshot:'Proveedor sintético QA',moneda:'HNL',fechaEmisionUtc:'2026-12-16T00:00:00Z',estado:'Borrador',esEditable:true,subtotal:25,descuento:0,impuesto:0,total:25,detalles:[{id,productoId:id,ordenCompraDetalleId:id,productoNombreSnapshot:'Producto sintético QA',cantidadFacturada:2,precioUnitario:12.5,descuento:0,impuesto:0,subtotal:25,total:25}]};
  const orden={id,proveedorId:id,numeroOrden:'OC-SINTETICA-QA',moneda:'HNL',estado:'Aprobada',detalles:[{id,productoId:id,productoNombreSnapshot:'Producto sintético QA',cantidadOrdenada:2,precioUnitario:12.5,descuento:0,impuesto:0}]};
  const catalogs=new Map([['/api/proveedores/activos',[{id,nombre:'Proveedor sintético QA',activo:true}]],['/api/ordenes-compra?page=1&pageSize=100&proveedorId='+id,{items:[orden],page:1,pageSize:100,totalCount:1,totalPages:1}],['/api/ordenes-compra/'+id,orden]]);
  const routes=[
    ['facturas-proveedor','app-factura-proveedor-form','Editar factura de proveedor',factura,false,catalogs,'numeroFactura']
  ];
  return routes.map(([kind,tag,title,data,gallery,catalogs,field])=>{const suffix=field===null?'':'/editar';return {route:'/'+kind+'/1'+suffix,url:'/'+kind+'/'+id+suffix,api:'/api/'+kind+'/'+id,tag,title,data,catalogs,field};});})(),(()=>{const id=2147483646;  const message='Diferencia de cantidad (fixture QA)';
  const data={ordenCompraId:id,estado:2,discrepancias:[{ordenCompraDetalleId:27,tipo:1,esperadoOrdenado:4,valorRecepcion:0,valorFacturado:0,mensaje:message}]};
return [{...{"route":"/ordenes-compra/1/three-way-match","tag":"app-three-way-match","title":"Conciliación de orden de compra","field":null},url:"/ordenes-compra/1/three-way-match".replace('/1/','/'+id+'/'),api:'/api/conciliacion/ordenes-compra/'+id+'/three-way-match',data,catalogs:new Map()}];})(),
(()=>{const id=2147483646;  const data={id,numeroDevolucion:'DEV-SINTETICA-QA',proveedorId:id,ordenCompraId:id,recepcionCompraId:id,facturaProveedorId:id,proveedorNombreSnapshot:'Proveedor sintético QA',motivo:'Motivo sintético QA',observaciones:'Ensayo sin escritura',estado:1,moneda:'HNL',subtotalCredito:25,impuestoCredito:0,totalCredito:25,detalles:[{id,productoId:id,recepcionCompraDetalleId:id,productoSkuSnapshot:'SKU-QA',productoNombreSnapshot:'Producto sintético QA',cantidad:2,costoUnitarioSnapshot:12.5,impuestoUnitarioSnapshot:0,totalCredito:25}]};
  const receipt={id:data.recepcionCompraId,ordenCompraId:data.ordenCompraId,numeroRecepcion:'REC-SINTETICA-QA',estado:2,detalles:[{id,productoId:id,productoNombreSnapshot:'Producto sintético QA',cantidadAceptada:4}]};
  const receiptApi='/api/recepciones-compra/'+receipt.id;
return [{...{"route":"/devoluciones-proveedor/1/editar","tag":"app-devolucion-proveedor-form","title":"Editar devolución","field":"motivo"},url:"/devoluciones-proveedor/1/editar".replace('/1/','/'+id+'/'),api:'/api/devoluciones-proveedor/'+id,data,catalogs:new Map([[receiptApi,receipt]])}];})(),
(()=>{const id=2147483646;  const data={id,numeroNotaCredito:'NC-SINTETICA-QA',proveedorId:id,facturaProveedorId:id,devolucionProveedorId:null,proveedorNombreSnapshot:'Proveedor sintético QA',fechaEmisionUtc:'2026-12-16T00:00:00Z',motivo:'Motivo sintético QA',observaciones:'Ensayo sin escritura',estado:1,moneda:'HNL',subtotalCredito:25,impuestoCredito:0,totalCredito:25};
return [{...{"route":"/notas-credito-proveedor/1/editar","tag":"app-nota-credito-proveedor-form","title":"Editar nota de crédito","field":"motivo"},url:"/notas-credito-proveedor/1/editar".replace('/1/','/'+id+'/'),api:'/api/notas-credito-proveedor/'+id,data,catalogs:new Map()}];})(),
    [["/facturas-proveedor/nueva","app-factura-proveedor-form","Nueva factura de proveedor","textbox","Número"],["/devoluciones-proveedor/nueva","app-devolucion-proveedor-form","Nueva devolución a proveedor","textbox","Motivo"],["/notas-credito-proveedor/nueva","app-nota-credito-proveedor-form","Nueva nota de crédito","textbox","Motivo"],["/cotizaciones/nueva","app-cotizacion-form","Nueva cotización","textbox","Observaciones"],["/pedidos-venta/nuevo","app-pedido-venta-form","Nuevo pedido de venta","spinbutton","ID de cotización aceptada"],["/notas-credito-cliente/nueva","app-nota-credito-cliente-form","Nueva nota de crédito de cliente","spinbutton","Monto de crédito"]].map(([route,tag,title,role,name])=>({route,tag,title,role,name,catalogs:new Map()})),
    [{route:'/facturas/1',url:'/facturas/9',tag:'app-factura-view',live:true,catalogs:new Map()},
     {route:'/facturas/1/pagos',url:'/facturas/9/pagos',tag:'app-factura-pagos',live:true,catalogs:new Map()}]
  ].flat();
  assert(configs.length===16&&new Set(configs.map(c=>c.route)).size===16);
  for(const c of configs)for(const width of [390,1280]){
    const {route,api,data,catalogs}=c,url=c.url??route;
    const item={route,width,checks:[],fixture:api?'LECTURA_SIMULADA_NO_PERSISTIDA':c.live?'DATO_QA_AUTORIZADO_SOLO_LECTURA':'ALTA_SIN_GUARDADO'};evidence.cases.push(item);
    let phase='navigation',hits=0;
    const cm=u=>u.origin===base&&(u.pathname+u.search===api||catalogs.has(u.pathname+u.search));
    const mock=async r=>{
      const req=r.request(),h=await req.allHeaders(),u=new URL(req.url());
      if(req.method()!=='GET'||u.origin!==base||h['x-empresa-id']!==tenant||!h.authorization?.startsWith('Bearer '))return r.fallback();
      const k=u.pathname+u.search,v=k===api?data:catalogs.get(k);
      if(v===undefined)return r.fallback();
      if(k===api)hits++;
      return r.fulfill({status:200,contentType:'application/json',headers:{'x-solqaryn-environment':'QA','cache-control':'no-store'},body:JSON.stringify({success:true,data:v})});
    };
    const isEditPurchase=route==='/compras/1/editar',id=data?.id,prod=data?.detalles?.[0]?.productoId;
    const calcUrl=base+'/api/compras/calcular';
    const calc=async r=>{
      const req=r.request(),h=await req.allHeaders();
      if(req.method()!=='POST'||req.url()!==calcUrl||h['x-empresa-id']!==tenant||!h.authorization?.startsWith('Bearer '))return r.fallback();
      let payload; try{payload=req.postDataJSON();}catch{return r.fallback();}
      const line=payload?.detalles?.[0];
      if(payload?.proveedorId!==id||payload?.detalles?.length!==1||line?.productoId!==prod||line?.productoVarianteId!=null||line?.cantidad!==2||line?.precioUnitario!==12.5)return r.fallback();
      item.simulatedCalculation=(item.simulatedCalculation??0)+1;
      return r.fulfill({status:200,contentType:'application/json',headers:{'x-solqaryn-environment':'QA','cache-control':'no-store'},body:JSON.stringify({success:true,data:{importeBruto:25,subtotal:25,subtotalNeto:25,totalDescuento:0,totalImpuesto:0,total:25,descuentosAplicados:[],impuestosAplicados:[]}})});
    };

    await page.route(cm,mock);
    if(isEditPurchase)await page.route(calcUrl,calc);
    try{
      if(c.live)assert.equal(tenant,'1');
      await page.setViewportSize({width,height:900});
      const open=()=>page.goto(base+url,{waitUntil:'domcontentloaded',timeout:60000});
      if(api||c.live){const [r,doc]=await Promise.all([page.waitForResponse(resp=>isApi(resp,c.live?'/api/facturas/9':api),{timeout:62000}),open()]);qa(r);assert(doc?.ok()&&(c.live||hits>0));}
      else assert((await open())?.ok());
      await page.waitForURL(u=>u.origin===base&&u.pathname===url);
      const host=page.locator(c.tag);phase='titulo-y-texto';
      if(c.live){
        if(route==='/facturas/1'){
          await expect(host.getByRole('heading',{name:'FACTURA',level:2,exact:true})).toBeVisible();
          await expect(host.getByRole('link',{name:'Pagos y saldo',exact:true})).toBeVisible();
        }else{
          await expect(host.getByRole('heading',{name:/^Pagos de /,level:1})).toBeVisible();
          await expect(host.getByText('Saldo pendiente',{exact:true})).toBeVisible();
          await expect(host.getByRole('heading',{name:'Historial de pagos',level:2,exact:true})).toBeVisible();
        }
      }else{
        await expect(host.getByRole('heading',{name:c.title,level:1,exact:true})).toBeVisible({timeout:35000});
        if(!api)await expect(host.getByRole(c.role,{name:c.name,exact:true})).toBeVisible();
        else if(route.endsWith('/three-way-match')){
          await expect(host.getByText('Discrepancia',{exact:true})).toBeVisible();
          await expect(host.getByRole('cell',{name:data.discrepancias[0].mensaje,exact:true})).toBeVisible();
        }else if(c.field===null){
          await expect(host.getByText(data.detalles[0].productoNombre??data.detalles[0].productoNombreSnapshot,{exact:true})).toBeVisible();
        }else{
          await expect(host.locator('[formcontrolname="'+c.field+'"]')).toHaveValue(data[c.field]);
          if(isEditPurchase)await expect(host.getByRole('button',{name:'Quitar proveedor seleccionado',exact:true})).toBeVisible();
        }
      }
      item.checks.push('TITULO_Y_ETIQUETA_O_TEXTO_CONDICIONADO');item.pass=true;
    }catch(error){item.failure=error.name;item.phase=phase;}
    finally{await page.unroute(cm,mock);if(isEditPurchase)await page.unroute(calcUrl,calc);}
    console.log('QAUI04_ROUTE_CASE '+JSON.stringify(item));
  }
  stage='logout';
  await page.setViewportSize({width:1280,height:900});
  await page.getByRole('button',{name:'Cerrar sesión',exact:true}).click();await page.waitForURL(loginUrl);
  await expect(login).toBeVisible();mark('LOGOUT');
  evidence.result=evidence.cases.length===32&&evidence.cases.every(c=>c.pass)&&evidence.unexpectedWrites===0?'PASS':'FINDINGS';
  await ctx.close();
}catch(error){
 console.error('QAUI04_FAILURE_STAGE='+stage+' class='+error.name);
 process.exitCode=1;
}
finally{await browser.close();writeFileSync(resolve(env.RUNNER_TEMP,'qa-ui02-evidence.json'),JSON.stringify(evidence)+'\n');}
