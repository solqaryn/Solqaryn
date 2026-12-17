import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { readFileSync, writeFileSync } from 'node:fs';
import assert from 'node:assert/strict';
const env=process.env,base='https://solqarynqa-nu.vercel.app',endpoint='/api/productos',missing=2147483647;
assert(env.CI==='true'&&env.GITHUB_REPOSITORY==='solqaryn/Solqaryn'&&env.GITHUB_REF==='refs/heads/qa'&&env.GITHUB_EVENT_NAME==='push'&&env.GITHUB_RUN_ATTEMPT==='1'&&env.GITHUB_WORKFLOW==='QA-UI-04 Textos de Edición y Administración');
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







  stage='textos-edicion-administracion';
  const configs=[(()=>{
  const id=2147483646;
  const routes=[
    ['categorias','app-categoria-form','Editar categoría',{nombre:'Categoría QA Accesibilidad',activa:true,descripcion:'Categoría simulada'},true],
    ['tipo-clientes','app-tipo-cliente-form','Editar Clasificación',{nombre:'Clasificación QA Accesibilidad',codigo:'QA-A11Y',activo:true,esSistema:false,esPredeterminado:false,colorHex:'#345678',orden:10,descripcion:'Clasificación simulada'},false],
    ['proveedores','app-proveedor-form','Editar Proveedor',{nombre:'Proveedor QA Accesibilidad',activo:true,telefono:null,correo:null,documento:null,direccion:null},false]
  ];
  return routes.map(([kind,tag,title,data,gallery,catalogs=new Map(),field='nombre'])=>{const suffix=field===null?'':'/editar';return {route:'/'+kind+'/1'+suffix,url:'/'+kind+'/'+id+suffix,api:'/api/'+kind+'/'+id,tag,title,data:{id,...data},gallery,catalogs,field};});})(),
(()=>{
  const id=2147483646;
  const tenantId=Number(tenant), fixtureDate='2026-12-16T00:00:00Z';
  const stamps={fechaCreacion:fixtureDate,fechaActualizacion:fixtureDate};
  const sucursal={id,empresaId:tenantId,codigo:'QA-A11Y-S',nombre:'Sucursal QA Accesibilidad',zonaHoraria:'America/Tegucigalpa',activa:true,...stamps};
  const almacen={id,sucursalId:id,sucursalCodigo:sucursal.codigo,sucursalNombre:sucursal.nombre,codigo:'QA-A11Y-A',nombre:'Almacén QA Accesibilidad',tipo:'Bodega',activo:true,...stamps};
  const ubicacion={id,almacenId:id,almacenCodigo:almacen.codigo,almacenNombre:almacen.nombre,ubicacionPadreId:null,codigo:'QA-A11Y-U',nombre:'Ubicación QA Accesibilidad',tipo:'Pasillo',activa:true,...stamps};
  const routes=[
    ['sucursales','app-sucursal-form','Editar sucursal',sucursal,true,new Map([['/api/empresas',[{id:tenantId,nombre:'Empresa sintética QA',activa:true}]]])],
    ['almacenes','app-almacen-form','Editar almacén',almacen,true,new Map([['/api/sucursales/activas',[sucursal]],['/api/almacenes/tipos',[{codigo:'Bodega',nombre:'Bodega'}]]])],
    ['ubicaciones-almacen','app-ubicacion-almacen-form','Editar ubicación',ubicacion,true,new Map([['/api/almacenes/activos',[almacen]],['/api/ubicaciones-almacen/tipos',[{codigo:'Pasillo',nombre:'Pasillo'}]],['/api/ubicaciones-almacen/activas?almacenId='+id,[]]])]
  ];
  return routes.map(([kind,tag,title,data,gallery,catalogs=new Map(),field='nombre'])=>{const suffix=field===null?'':'/editar';return {route:'/'+kind+'/1'+suffix,url:'/'+kind+'/'+id+suffix,api:'/api/'+kind+'/'+id,tag,title,data:{id,...data},gallery,catalogs,field};});})(),
(()=>{
  const id=2147483646;
  const cliente={id,nombre:'Cliente sintético QA',activo:true,totalVentas:0,totalVendido:0,tipoClienteId:id,tipoClienteNombre:'Tipo sintético QA'};
  const usuario={id,nombreUsuario:'usuario.sintetico.qa',nombreCompleto:'Usuario sintético QA',rol:'Operador',rolId:id,rolNombre:'Rol sintético QA',activo:true,bloqueado:false,fechaCreacion:'2026-12-16T00:00:00Z'};
  const routes=[
    ['clientes','app-cliente-form','Editar Cliente',cliente,false,new Map([['/api/tipo-clientes/activos',[{id,nombre:cliente.tipoClienteNombre,activo:true,colorHex:'#334155'}]],['/api/creditos-clientes/cliente/'+id,[]]]),'nombre'],
    ['usuarios','app-usuario-detail','Detalle de usuario',usuario,false,new Map(),null],
    ['usuarios','app-usuario-form','Editar usuario',usuario,false,new Map(g.data.esAdministrador||g.data.permisos.includes('Usuarios:AsignarRol')?[['/api/roles?incluirEliminados=false',[{id,nombre:usuario.rolNombre,activo:true,esAdministrador:false}]]]:[]),'nombreCompleto']
  ];
  return routes.map(([kind,tag,title,data,gallery,catalogs=new Map(),field='nombre'])=>{const suffix=field===null?'':'/editar';return {route:'/'+kind+'/1'+suffix,url:'/'+kind+'/'+id+suffix,api:'/api/'+kind+'/'+id,tag,title,data:{id,...data},gallery,catalogs,field};});})(),
(()=>{
  const id=2147483646;
  const role={id,nombre:'Rol sintético QA',descripcion:'Registro ficticio de solo lectura',esSistema:false,esAdministrador:false,activo:true,cantidadUsuarios:0,cantidadPermisos:0,fechaCreacion:'2026-12-16T00:00:00Z'};
  const routes=[
    ['roles','app-rol-form','Editar rol',role,false,new Map(),'nombre']
  ];
  return routes.map(([kind,tag,title,data,gallery,catalogs=new Map(),field='nombre'])=>{const suffix=field===null?'':'/editar';return {route:'/'+kind+'/1'+suffix,url:'/'+kind+'/'+id+suffix,api:'/api/'+kind+'/'+id,tag,title,data:{id,...data},gallery,catalogs,field};});})(),
(()=>{
  const id=2147483646;
  const routes=[
    ['descuentos','app-descuento-form','Editar descuento',{nombre:'Descuento QA Accesibilidad',tipo:'Porcentaje',valor:5,prioridad:1,activo:true,requiereAprobacion:false,acumulable:false,productoIds:[],categoriaIds:[],clienteIds:[],rolIds:[]},false],
    ['impuestos','app-impuesto-form','Editar impuesto',{nombre:'Impuesto QA Accesibilidad',codigo:'QA-A11Y',tipo:'Porcentaje',tasa:15,prioridad:1,activo:true,incluidoEnPrecio:false,seCalculaAntesDescuento:false,acumulativo:false,requiereRetencion:false,productoIds:[],categoriaIds:[],clienteExentoIds:[],proveedorExentoIds:[],operaciones:['Venta']},false]
  ];
  return routes.map(([kind,tag,title,data,gallery,catalogs=new Map(),field='nombre'])=>{const suffix=field===null?'':'/editar';return {route:'/'+kind+'/1'+suffix,url:'/'+kind+'/'+id+suffix,api:'/api/'+kind+'/'+id,tag,title,data:{id,...data},gallery,catalogs,field};});})(),(()=>{
  const id=2147483646,api='/api/productos/'+id,resource=base+api;
  const nombre='Producto QA Accesibilidad',sku='QA-A11Y-PROD';
  const variante={id:2147483645,productoId:id,productoNombre:nombre,sku,etiqueta:sku,activo:true,eliminado:false,esTecnica:false,cantidad:7,costo:30,precio:45,umbralStockBajo:1,estadoInventario:'Disponible',imagenes:[]};
  const producto={id,nombre,descripcion:'Producto sintético de lectura QA',activo:true,cantidad:7,costo:30,precio:45,variantes:[variante],imagenes:[]};
  const routes=[
    ['/productos/1','/productos/'+id,'app-producto-detail','Detalle de producto','detail'],
    ['/productos/1/editar','/productos/'+id+'/editar','app-producto-form','Editar producto','form'],
    ['/productos/1/variantes','/productos/'+id+'/variantes','app-producto-variantes','Variantes y existencias','variants']
  ];
    return routes.filter(r=>r[4]!=='form').map(([route,url,tag,title,kind])=>({route,url,tag,title,kind,sku,api,data:producto,catalogs:new Map()}));})(),[
   {route:'/categorias/nueva',tag:'app-categoria-form',title:'Nueva categoría',field:'nombre',catalogs:new Map()},
   {route:'/tipo-clientes/nuevo',tag:'app-tipo-cliente-form',title:'Nueva Clasificación',field:'nombre',catalogs:new Map()}
  ]].flat();
  assert(configs.length===16&&new Set(configs.map(c=>c.route)).size===16);
  for(const c of configs)for(const width of [390,1280]){
    const {route,api,data,catalogs}=c,url=c.url??route;
    const item={route,width,checks:[],fixture:api?'LECTURA_SIMULADA_NO_PERSISTIDA':'ALTA_SIN_GUARDADO'};evidence.cases.push(item);
    let phase='navigation',hits=0;
    const cm=u=>u.origin===base&&(u.pathname+u.search===api||catalogs.has(u.pathname+u.search)||(c.gallery&&u.pathname===api+'/imagenes'));
    const mock=async r=>{
      const req=r.request(),h=await req.allHeaders(),u=new URL(req.url());
      if(req.method()!=='GET'||u.origin!==base||h['x-empresa-id']!==tenant||!h.authorization?.startsWith('Bearer '))return r.fallback();
      const k=u.pathname+u.search,v=k===api?data:c.gallery&&u.pathname===api+'/imagenes'?{version:'QA-LECTURA',imagenes:[]}:catalogs.get(k);
      if(v===undefined)return r.fallback();
      if(k===api)hits++;
      return r.fulfill({status:200,contentType:'application/json',headers:{'x-solqaryn-environment':'QA','cache-control':'no-store'},body:JSON.stringify({success:true,data:v})});
    };
    await page.route(cm,mock);
    try{
      await page.setViewportSize({width,height:900});
      const open=()=>page.goto(base+url,{waitUntil:'domcontentloaded',timeout:60000});
      if(api){const [r,doc]=await Promise.all([page.waitForResponse(resp=>isApi(resp,api),{timeout:62000}),open()]);qa(r);assert(doc?.ok()&&hits>0);}
      else assert((await open())?.ok());
      await page.waitForURL(u=>u.origin===base&&u.pathname===url);
      const host=page.locator(c.tag);phase='titulo';
      await expect(host.getByRole('heading',{name:c.title,level:1,exact:true})).toBeVisible({timeout:35000});
      phase='texto-condicionado-o-etiqueta';
      if(c.kind==='detail')await expect(host.getByText(data.nombre,{exact:true}).first()).toBeVisible();
      else if(c.kind==='variants')await expect(host.getByRole('button',{name:'Ver '+c.sku,exact:true})).toBeVisible();
      else if(c.field===null){
        await expect(host.getByRole('heading',{name:data.nombreCompleto,level:2,exact:true})).toBeVisible();
        await expect(host.getByText(data.rolNombre,{exact:true})).toBeVisible();
        await expect(host.getByRole('link',{name:'Volver a usuarios',exact:true})).toHaveAttribute('href','/usuarios');
      }else{
        const input=host.locator('[formcontrolname="'+c.field+'"]');
        await expect(input).toBeVisible();
        if(api)await expect(input).toHaveValue(data[c.field]);
        else {
          await expect(input).toHaveAccessibleName(/Nombre/);
          if(route==='/tipo-clientes/nuevo'){
            await input.fill('');await input.focus();await input.blur();
            await expect(host.getByText('El nombre es obligatorio y no debe exceder 100 caracteres',{exact:true})).toBeVisible();
            item.checks.push('AVISO_LOCAL_SIN_ENVIO');
          }
        }
      }
      item.checks.push('TITULO_Y_ETIQUETA_O_VALOR_VISIBLE');item.pass=true;
    }catch(error){item.failure=error.name;item.phase=phase;}
    finally{await page.unroute(cm,mock);}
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
