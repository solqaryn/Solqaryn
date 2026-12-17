import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { readFileSync, writeFileSync } from 'node:fs';
import assert from 'node:assert/strict';
const env=process.env,base='https://solqarynqa-nu.vercel.app',endpoint='/api/productos',missing=2147483647;
assert(env.CI==='true'&&env.GITHUB_REPOSITORY==='solqaryn/Solqaryn'&&env.GITHUB_REF==='refs/heads/qa'&&env.GITHUB_EVENT_NAME==='push'&&env.GITHUB_RUN_ATTEMPT==='1'&&env.GITHUB_WORKFLOW==='QA-UI-04 Mensajes de Éxito y Advertencia');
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










  stage='exito-y-advertencia-sin-red-de-escritura';
  const historyApi='/api/cargas-masivas', id=2147483646, detailApi=historyApi+'/'+id;
  const f={id,tipo:'Clientes',estado:'Validada',nombreArchivo:'qa-textos-ejemplo.csv',tamanoBytes:38,totalFilas:2,filasValidas:2,filasConError:0,filasConAdvertencia:0,filasProcesadas:0,registrosCreados:0,registrosActualizados:0,fechaCreacion:'2026-12-17T00:00:00Z',puedeConfirmarse:true,archivoReutilizado:false,filas:[{numeroFila:2,accion:'Crear',esValida:true,datos:{Nombre:'Registro sintético uno'},mensajes:[]},{numeroFila:3,accion:'Crear',esValida:true,datos:{Nombre:'Registro sintético dos'},mensajes:[]}],errores:[]};
  const done={...f,estado:'Confirmada',puedeConfirmarse:false,filasProcesadas:2,registrosCreados:2};
  const progression={id,estado:'Validada',etapaActual:'Validación',porcentaje:50,totalFilas:2,filasCorrectas:2,filasConError:0,filasOmitidas:0,filasProcesadas:0,registrosCreados:0,registrosActualizados:0,versionPlantilla:'qa-textos',etapas:[]};
  const target=u=>u.origin===base&&[historyApi,detailApi,detailApi+'/progreso',detailApi+'/confirmar'].includes(u.pathname);
  for(const scenario of ['AVISO_CANCELADO','EXITO_SIMULADO'])for(const width of [390,1280]){
    const item={route:'/cargas-masivas',width,scenario,checks:[],localConfirmations:0};evidence.cases.push(item);
    let phase='navegacion',detailReads=0;
    const mock=async handler=>{
      const req=handler.request(),u=new URL(req.url()),h=await req.allHeaders();
      if(!target(u)||h['x-empresa-id']!==tenant||!h.authorization?.startsWith('Bearer '))return handler.fallback();
      const respond=data=>handler.fulfill({status:200,headers:{'x-solqaryn-environment':'QA','cache-control':'no-store'},json:{success:true,data}});
      if(u.pathname===detailApi+'/confirmar'){
        if(req.method()!=='POST'||scenario!=='EXITO_SIMULADO'||item.localConfirmations!==0)return handler.fallback();
        item.localConfirmations++;
        return respond(done);
      }
      if(req.method()!=='GET')return handler.fallback();
      if(u.pathname===historyApi)return respond({items:[item.localConfirmations?done:f],page:1,pageSize:20,totalCount:1,totalPages:1});
      if(u.pathname===detailApi){detailReads++;return respond(item.localConfirmations?done:f);}
      return respond(item.localConfirmations?{...progression,estado:'Confirmada',etapaActual:'Completada',porcentaje:100,filasProcesadas:2,registrosCreados:2}:progression);
    };
    await page.route(target,mock);
    try{
      await page.setViewportSize({width,height:900});
      const [history,doc]=await Promise.all([page.waitForResponse(r=>isApi(r,historyApi),{timeout:45000}),page.goto(base+item.route,{waitUntil:'domcontentloaded',timeout:60000})]);
      qa(history);assert(doc?.ok());
      await page.waitForURL(u=>u.origin===base&&u.pathname===item.route);
      phase='detalle-simulado';
      const host=page.locator('app-cargas-masivas');
      const row=host.getByRole('row').filter({hasText:f.nombreArchivo});
      const [opened]=await Promise.all([page.waitForResponse(r=>isApi(r,detailApi),{timeout:30000}),row.getByRole('button',{name:'Ver detalle de carga',exact:true}).click()]);qa(opened);assert(detailReads===1);
      phase='advertencia';
      await host.getByRole('button',{name:'Confirmar importación',exact:true}).click();
      const dialog=page.getByRole('dialog').filter({has:page.getByRole('heading',{name:'Confirmar carga masiva',exact:true})});
      await expect(dialog).toBeVisible();
      await expect(dialog.locator('.app-alert--warning')).toBeVisible();
      await expect(dialog.getByText('Se confirmarán 2 filas válidas.',{exact:true})).toBeVisible();
      await expect(dialog.getByText('La operación conservará atomicidad transaccional y no aplicará cambios parciales.',{exact:true})).toBeVisible();
      item.checks.push('ADVERTENCIA_CON_CANTIDAD_Y_ALCANCE');
      if(scenario==='AVISO_CANCELADO'){
        phase='cancelacion';
        await dialog.getByRole('button',{name:'Cancelar',exact:true}).click();
        await expect(dialog).toHaveCount(0);
        await expect(row.getByText('Validada',{exact:true})).toBeVisible();
        assert.equal(item.localConfirmations,0);
        item.checks.push('CANCELAR_SIN_CONFIRMAR');
      }else{
        phase='exito-simulado';
        const [response]=await Promise.all([page.waitForResponse(r=>isApi(r,detailApi+'/confirmar','POST'),{timeout:30000}),dialog.getByRole('button',{name:'Confirmar carga',exact:true}).click()]);
        qa(response);assert.equal(item.localConfirmations,1);
        const success=host.locator('.app-feedback--success');
        await expect(success.getByRole('heading',{name:'Operación completada',exact:true})).toBeVisible();
        await expect(success.getByText('Carga confirmada correctamente.',{exact:true})).toBeVisible();
        await expect(success).toHaveAttribute('role','status');
        await expect(row.getByText('Confirmada',{exact:true})).toBeVisible();
        item.checks.push('EXITO_Y_ESTADO_CON_RESPUESTA_LOCAL');
      }
      item.pass=true;
    }catch(error){item.phase=phase;item.failure=error.name;}
    finally{await page.unroute(target,mock);}
    console.log('QAUI04_ROUTE_CASE '+JSON.stringify(item));
  }
  stage='logout';
  await page.setViewportSize({width:1280,height:900});
  await page.getByRole('button',{name:'Cerrar sesión',exact:true}).click();await page.waitForURL(loginUrl);
  await expect(login).toBeVisible();mark('LOGOUT');
  evidence.result=evidence.cases.length===4&&evidence.cases.every(c=>c.pass)&&evidence.unexpectedWrites===0?'PASS':'FINDINGS';
  await ctx.close();
}catch(error){
 console.error('QAUI04_FAILURE_STAGE='+stage+' class='+error.name);
 process.exitCode=1;
}
finally{await browser.close();writeFileSync(resolve(env.RUNNER_TEMP,'qa-ui02-evidence.json'),JSON.stringify(evidence)+'\n');}
