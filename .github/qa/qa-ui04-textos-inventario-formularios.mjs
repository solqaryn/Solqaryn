import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { readFileSync, writeFileSync } from 'node:fs';
import assert from 'node:assert/strict';
const env=process.env,base='https://solqarynqa-nu.vercel.app',endpoint='/api/productos',missing=2147483647;
assert(env.CI==='true'&&env.GITHUB_REPOSITORY==='solqaryn/Solqaryn'&&env.GITHUB_REF==='refs/heads/qa'&&env.GITHUB_EVENT_NAME==='push'&&env.GITHUB_RUN_ATTEMPT==='1'&&env.GITHUB_WORKFLOW==='QA-UI-04 Textos de Formularios de Inventario');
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






  stage='formularios-y-detalles-inventario';
  const configs=[(()=>{
  const id=2147483646;
  const count={id,numero:'CONTEO-SINTETICO-QA',tipo:5,tipoNombre:'Selectivo',estado:1,almacenId:id-1,almacenNombre:'Almacén sintético QA',ubicacionAlmacenId:null,categoriaId:null,esCiego:true,observaciones:'Conteo sintético QA',cantidadLineas:1,cantidadCapturadas:0,cantidadConDiferencia:0,diferenciaNeta:0,detalles:[{id,conteoInventarioId:id,productoVarianteId:id,productoSku:'SKU-CONTEO-QA',productoNombre:'Producto sintético QA',almacenId:id-1,stockEsperado:null,cantidadContada:null,diferencia:null}]};
  const reserve={id,numero:'RESERVA-SINTETICA-QA',estado:'Borrador',ventaId:null,observaciones:'Reserva sintética QA',detalles:[{id,reservaInventarioId:id,productoVarianteId:id,almacenId:id-1,ubicacionAlmacenId:null,productoSku:'SKU-RESERVA-QA',cantidadReservada:2,cantidadConsumida:0}]};
  const configs=[
    {route:'/inventario/conteos/1/editar',url:'/inventario/conteos/'+id+'/editar',api:'/api/conteos-inventario/'+id,data:count,tag:'app-conteo-inventario-form',title:'Editar borrador',role:'textbox',name:'Observaciones',catalogs:new Map([['/api/almacenes/activos',[{id:id-1,codigo:'ALM-QA',nombre:count.almacenNombre,sucursalNombre:'Sucursal QA'}]],['/api/categorias/activas',[{id:id-2,nombre:'Categoría QA'}]],['/api/ubicaciones-almacen/activas',[]]])},
    {route:'/inventario/reservas/1',url:'/inventario/reservas/'+id,api:'/api/reservas-inventario/'+id,data:reserve,tag:'app-reserva-inventario-detail',title:reserve.numero,role:'region',name:'Detalle de reservas',catalogs:new Map()}
  ];
  return configs;})(),
(()=>{
  const id=2147483646;
  const reserve={id,numero:'RESERVA-SINTETICA-QA',estado:'Borrador',ventaId:null,fechaExpiracion:null,observaciones:'Reserva sintética QA',detalles:[{id,reservaInventarioId:id,productoVarianteId:id,almacenId:id-1,ubicacionAlmacenId:null,productoSku:'SKU-RESERVA-QA',cantidadReservada:2,cantidadConsumida:0}]};
  const stock={id:id-2,productoVarianteId:id,almacenId:id-1,ubicacionAlmacenId:null,stockDisponible:8,stockFisico:8,stockReservado:0,stockTransito:0,productoNombre:'Producto sintético QA',productoSku:'SKU-RESERVA-QA',almacenNombre:'Almacén QA'};
  const adjustment={id,numeroAjuste:'AJUSTE-SINTETICO-QA',motivo:'Motivo sintético QA',estado:'Borrador',fechaAjuste:'2026-12-16T00:00:00Z',impactoCostoTotalSnapshot:0,detalles:[{id,productoId:id,productoVarianteId:id,almacenId:id-1,nombreSnapshot:'Producto sintético QA',skuSnapshot:'SKU-AJUSTE-QA',cantidadObjetivo:8,cantidadAnteriorSnapshot:7,cantidadNuevaSnapshot:8,diferenciaSnapshot:1}]};
  const configs=[
    {route:'/inventario/reservas/1/editar',url:'/inventario/reservas/'+id+'/editar',api:'/api/reservas-inventario/'+id,data:reserve,tag:'app-reserva-inventario-form',title:'Editar reserva',role:'spinbutton',name:'Cantidad',catalogs:new Map([['/api/existencias-variante',{items:[stock],page:1,pageSize:200,totalCount:1,totalPages:1}]])},
    {route:'/inventario/ajustes/1',url:'/inventario/ajustes/'+id,api:'/api/inventario/ajustes/'+id,data:adjustment,tag:'app-ajuste-detail',title:adjustment.numeroAjuste,role:'link',name:'Volver',catalogs:new Map()}
  ];
  return configs;})(),
(()=>{
  const id=2147483646;
  const productId=id-3,stockId=id-2,warehouseId=id-1;
  const variant={id,productoId:productId,productoNombre:'Producto sintético QA',sku:'SKU-QA',activo:true,eliminado:false};
  const products=[{id:productId,nombre:'Producto sintético QA',variantes:[variant]}];
  const stock={id:stockId,productoVarianteId:id,almacenId:warehouseId,ubicacionAlmacenId:null,stockDisponible:8,stockFisico:8,stockReservado:0,stockTransito:0,stockMinimo:2,stockMaximo:20,productoNombre:'Producto sintético QA',varianteSku:'SKU-QA',almacenCodigo:'ALM-QA',almacenNombre:'Almacén QA'};
  const adjustment={id,numeroAjuste:'AJUSTE-SINTETICO-QA',motivo:'Motivo sintético QA',observaciones:'Ensayo QA',estado:'Borrador',fechaAjuste:'2026-12-16T00:00:00Z',impactoCostoTotalSnapshot:0,detalles:[{id,productoId:productId,productoVarianteId:id,almacenId:warehouseId,ubicacionAlmacenId:null,nombreSnapshot:'Producto sintético QA',skuSnapshot:'SKU-QA',cantidadObjetivo:8}]};
  const trace={productoVarianteId:id,controlaLote:true,controlaNumeroSerie:false,controlaFechaVencimiento:false,diasAlertaVencimiento:null};
  const pageOf=(items,pageSize)=>({items,page:1,pageSize,totalCount:items.length,totalPages:items.length?1:0});
  const configs=[
    {route:'/inventario/ajustes/1/editar',url:'/inventario/ajustes/'+id+'/editar',api:'/api/inventario/ajustes/'+id,data:adjustment,tag:'app-ajuste-form',title:'Editar borrador',role:'textbox',name:'Motivo',catalogs:new Map([['/api/productos',pageOf(products,50)],['/api/existencias-variante',pageOf([stock],200)]])},
    {route:'/inventario/existencias/1/editar',url:'/inventario/existencias/'+stockId+'/editar',api:'/api/existencias-variante/'+stockId,data:stock,tag:'app-existencia-variante-form',title:'Configurar existencia',role:'spinbutton',name:'Stock mínimo',catalogs:new Map([['/api/productos',pageOf(products,200)],['/api/almacenes/activos',[{id:warehouseId,codigo:'ALM-QA',nombre:'Almacén QA',sucursalNombre:'Sucursal QA',activo:true}]],['/api/productos/'+productId+'/variantes',[variant]],['/api/ubicaciones-almacen/activas',[]]])},
    {route:'/inventario/trazabilidad/1',url:'/inventario/trazabilidad/'+id,api:'/api/trazabilidad-inventario/variantes/'+id+'/configuracion',data:trace,tag:'app-trazabilidad-variante-page',title:'Trazabilidad de variante',role:'link',name:'Existencias',catalogs:new Map([['/api/trazabilidad-inventario/lotes',pageOf([{id:id-5,productoVarianteId:id,codigo:'LOTE-SINTETICO-QA',activo:true}],100)],['/api/trazabilidad-inventario/series',pageOf([],100)]])}
  ];
  return configs;})(),
(()=>{
  const id=2147483646;
  const productId=id-3,stockId=id-2,warehouseId=id-1;
  const variant={id,productoId:productId,productoNombre:'Producto sintético QA',sku:'SKU-QA',activo:true,eliminado:false};
  const products=[{id:productId,nombre:'Producto sintético QA',variantes:[variant]}];
  const stock={id:stockId,productoVarianteId:id,almacenId:warehouseId,ubicacionAlmacenId:null,stockDisponible:8,stockFisico:8,stockReservado:0,stockTransito:0,stockMinimo:2,stockMaximo:20,productoNombre:'Producto sintético QA',varianteSku:'SKU-QA',almacenCodigo:'ALM-QA',almacenNombre:'Almacén QA'};
  const warehouse=[{id:warehouseId,codigo:'ALM-QA',nombre:'Almacén QA',sucursalNombre:'Sucursal QA',activo:true},{id:id-5,codigo:'DEST-QA',nombre:'Destino QA',sucursalNombre:'Sucursal QA',activo:true}];
  const pageOf=(items,pageSize)=>({items,page:1,pageSize,totalCount:items.length,totalPages:items.length?1:0});
  const nombre='Producto QA Accesibilidad';
  const producto={id,nombre,descripcion:'Producto sintético de lectura QA',activo:true,cantidad:7,costo:30,precio:45,imagenes:[],variantes:[{id:2147483645,productoId:id,productoNombre:nombre,sku:'QA-A11Y-PROD',etiqueta:'QA-A11Y-PROD',activo:true,eliminado:false,esTecnica:false,cantidad:7,costo:30,precio:45,umbralStockBajo:1,estadoInventario:'Disponible',imagenes:[]}]};
  const configs=[
    {route:'/inventario/transferencias/nueva',tag:'app-transferencia-form',title:'Nueva transferencia',role:'textbox',name:'Observaciones',catalogs:new Map([['/api/productos',pageOf(products,200)],['/api/almacenes/activos',warehouse],['/api/ubicaciones-almacen/activas',[]]])},
    {route:'/inventario/conteos/nuevo',tag:'app-conteo-inventario-form',title:'Nuevo conteo',role:'textbox',name:'Observaciones',catalogs:new Map([['/api/almacenes/activos',warehouse],['/api/categorias/activas',[{id:id-6,nombre:'Categoría QA'}]]])},
    {route:'/inventario/reservas/nueva',tag:'app-reserva-inventario-form',title:'Nueva reserva',role:'spinbutton',name:'Cantidad',catalogs:new Map([['/api/existencias-variante',pageOf([stock],200)]])},
    {route:'/inventario/ajustes/nuevo',tag:'app-ajuste-form',title:'Nuevo ajuste',role:'textbox',name:'Motivo',catalogs:new Map([['/api/productos',pageOf(products,50)]])},
    {route:'/inventario/existencias/nueva',tag:'app-existencia-variante-form',title:'Nueva existencia por variante',role:'spinbutton',name:'Stock mínimo',catalogs:new Map([['/api/productos',pageOf(products,200)],['/api/almacenes/activos',warehouse]])},
    {route:'/productos/1/editar',url:'/productos/'+id+'/editar',api:'/api/productos/'+id,data:producto,tag:'app-producto-form',title:'Editar producto',role:'textbox',name:'Nombre',catalogs:new Map()}
  ];
  return configs;})(),
(()=>{
  const id=2147483646;
  const data={id,numero:'TR-SINTETICA-QA',estado:'Borrador',almacenOrigenId:id-1,almacenDestinoId:id-2,almacenOrigenNombre:'Origen sintético QA',almacenDestinoNombre:'Destino sintético QA',observaciones:'Transferencia sintética QA',detalles:[{id,productoVarianteId:id,productoSkuSnapshot:'SKU-TR-QA',cantidadSolicitada:2,cantidadAprobada:0,cantidadDespachada:0,cantidadRecibida:0,cantidadDanada:0,cantidadFaltante:0,cantidadSobrante:0}]};
  const product={id:id-3,variantes:[{id,productoId:id-3,productoNombre:'Producto sintético QA',sku:'SKU-TR-QA',activo:true,eliminado:false}]};
  const catalogs=new Map([['/api/almacenes/activos',[{id:id-1,codigo:'ORG-QA',nombre:data.almacenOrigenNombre,sucursalNombre:'Sucursal QA'},{id:id-2,codigo:'DST-QA',nombre:data.almacenDestinoNombre,sucursalNombre:'Sucursal QA'}]],['/api/ubicaciones-almacen/activas',[]],['/api/productos',{items:[product],page:1,pageSize:200,totalCount:1,totalPages:1}]]);
  const configs=[{route:'/inventario/transferencias/1/editar',url:'/inventario/transferencias/'+id+'/editar',api:'/api/transferencias-inventario/'+id,data,tag:'app-transferencia-form',title:'Editar transferencia',role:'textbox',name:'Observaciones',catalogs}];
  return configs;})()].flat();
  for(const c of configs)for(const width of [390,1280]){
    const {route,api,data,catalogs}=c,url=c.url??route;
    const item={route,width,checks:[],fixture:api?'LECTURA_SIMULADA_NO_PERSISTIDA':'ALTA_SIN_GUARDADO'};evidence.cases.push(item);
    let phase='navigation',hits=0;
    const cm=u=>u.origin===base&&(u.pathname===api||catalogs.has(u.pathname));
    const mock=async r=>{
      const req=r.request(),h=await req.allHeaders(),u=new URL(req.url());
      if(req.method()!=='GET'||u.origin!==base||h['x-empresa-id']!==tenant||!h.authorization?.startsWith('Bearer '))return r.fallback();
      const v=u.pathname===api?data:catalogs.get(u.pathname);
      if(v===undefined)return r.fallback();
      if(u.pathname===api)hits++;
      return r.fulfill({status:200,contentType:'application/json',headers:{'x-solqaryn-environment':'QA','cache-control':'no-store'},body:JSON.stringify({success:true,data:v})});
    };
    await page.route(cm,mock);
    try{
      await page.setViewportSize({width,height:900});
      const opening=()=>page.goto(base+url,{waitUntil:'domcontentloaded',timeout:60000});
      if(api){const [r,doc]=await Promise.all([page.waitForResponse(resp=>isApi(resp,api),{timeout:62000}),opening()]);qa(r);assert(doc?.ok()&&hits>0);}
      else assert((await opening())?.ok());
      await page.waitForURL(u=>u.origin===base&&u.pathname===url);
      const host=page.locator(c.tag),input=host.getByRole(c.role,{name:c.name,exact:true});
      phase='titulo-y-etiqueta';
      await expect(host.getByRole('heading',{name:c.title,level:1,exact:true})).toBeVisible({timeout:35000});
      await expect(input).toBeVisible({timeout:35000});
      item.checks.push('TITULO_Y_CONTROL');
      phase='texto-dinamico-o-validacion';
      let observed=true;
      switch(route){
        case '/inventario/transferencias/1/editar':
        case '/inventario/conteos/1/editar': await expect(input).toHaveValue(data.observaciones);break;
        case '/inventario/reservas/1':await expect(input.getByRole('cell',{name:/SKU-RESERVA-QA/})).toBeVisible();break;
        case '/inventario/reservas/1/editar':await expect(input).toHaveValue(String(data.detalles[0].cantidadReservada));break;
        case '/inventario/ajustes/1':await expect(host.getByRole('cell',{name:'SKU-AJUSTE-QA',exact:true})).toBeVisible();break;
        case '/inventario/ajustes/1/editar':await expect(input).toHaveValue(data.motivo);break;
        case '/inventario/existencias/1/editar':await expect(input).toHaveValue(String(data.stockMinimo));break;
        case '/inventario/trazabilidad/1':await expect(host.getByText('LOTE-SINTETICO-QA',{exact:true})).toBeVisible();break;
        case '/productos/1/editar':await expect(input).toHaveValue(data.nombre);break;
        case '/inventario/ajustes/nuevo':
          await input.fill('');await input.focus();await input.blur();
          await expect(host.getByText('El motivo es obligatorio.',{exact:true})).toBeVisible();break;
        default:observed=false;
      }
      if(observed)item.checks.push('TEXTO_DINAMICO_O_VALIDACION_LOCAL');
      const titleText=await host.getByRole('heading',{name:c.title,level:1,exact:true}).innerText();
      assert(!/[\uFFFD]|[ÃÂ][\u0080-\u00BF]/u.test(titleText));
      item.pass=true;
    }catch(error){item.failure=error.name;item.phase=phase;}
    finally{await page.unroute(cm,mock);}
    console.log('QAUI04_ROUTE_CASE '+JSON.stringify(item));
  }
  stage='logout';
  await page.setViewportSize({width:1280,height:900});
  await page.getByRole('button',{name:'Cerrar sesión',exact:true}).click();await page.waitForURL(loginUrl);
  await expect(login).toBeVisible();mark('LOGOUT');
  evidence.result=evidence.cases.length===28&&evidence.cases.every(c=>c.pass)&&evidence.unexpectedWrites===0?'PASS':'FINDINGS';
  await ctx.close();
}catch(error){
 console.error('QAUI04_FAILURE_STAGE='+stage+' class='+error.name);
 process.exitCode=1;
}
finally{await browser.close();writeFileSync(resolve(env.RUNNER_TEMP,'qa-ui02-evidence.json'),JSON.stringify(evidence)+'\n');}
