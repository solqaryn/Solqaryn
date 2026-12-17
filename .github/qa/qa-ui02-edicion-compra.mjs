import { auditQaUi02 } from '../../frontend/e2e/qa-ui02-audit.ts';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { readFileSync, writeFileSync } from 'node:fs';
import assert from 'node:assert/strict';
const env=process.env,base='https://solqarynqa-nu.vercel.app',endpoint='/api/facturas',missing=2147483647;
assert(env.CI==='true'&&env.GITHUB_REPOSITORY==='solqaryn/Solqaryn'&&env.GITHUB_REF==='refs/heads/qa'&&env.GITHUB_EVENT_NAME==='push'&&env.GITHUB_RUN_ATTEMPT==='1'&&env.GITHUB_WORKFLOW==='QA - Accesibilidad de edición de compra');
assert(env.QA_LIVE_USERNAME&&env.QA_LIVE_PASSWORD&&/^[1-9]\d{0,9}$/.test(env.QA_LIVE_TENANT||''));
const tenant=env.QA_LIVE_TENANT,pair=JSON.parse(readFileSync(resolve(env.RUNNER_TEMP,'qa-ui02-identity.json'),'utf8'));
assert(pair.head===env.GITHUB_SHA&&pair.front==='484a664219eade246462e54b9e03454c2bf98e61'&&/^[a-f0-9]{40}$/.test(pair.back));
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
  assert(g.data.esAdministrador||(g.data.permisos.includes('Compras:Ver')&&g.data.permisos.includes('Compras:Editar')));
  await page.waitForURL(u=>u.origin===base&&u.pathname!=='/login');mark('TENANT_AUTHORITY');
  stage='catalogos-sinteticos-solo-lectura';
  const id=2147483646;
  const headers={Authorization:'Bearer '+auth.data.token,'X-Empresa-Id':tenant,'Cache-Control':'no-cache'};
  const prod=id-1;
  const purchase={id,numeroCompra:'COMPRA-SINTETICA-QA',documentoReferencia:'QA-FACTURA-FICTICIA',fecha:'2026-12-16T00:00:00Z',fechaCreacion:'2026-12-16T00:00:00Z',proveedorId:id,proveedorNombre:'Proveedor sintético QA',estado:'Borrador',estadoPago:'Pendiente',metodoPago:'Efectivo',subtotal:25,descuento:0,impuesto:0,total:25,impuestosAplicados:[],detalles:[{id,productoId:prod,productoNombre:'Producto sintético QA',productoMarca:'',productoModelo:'',cantidad:2,costoUnitario:12.5,subtotal:25}]};
  const catalogs=new Map([['/api/productos/'+prod,{id:prod,nombre:'Producto sintético QA',activo:true,usaVariantes:false,variantes:[]}],['/api/metodos-pago/activos',[{id,codigo:'Efectivo',nombre:'Efectivo',activo:true,orden:1}]]]);
  const routes=[
    ['compras','app-compra-form','Editar compra (Borrador)',purchase,false,catalogs,'documentoReferencia']
  ];  for(const kind of new Set(routes.map(r=>r[0])))qa(await ctx.request.get(base+'/api/'+kind+'/'+id,{headers,maxRedirects:0}),404);
  for(const width of [390,1280])for(const [kind,tag,title,data,gallery,catalogs,field] of routes){
    const suffix=field===null?'':'/editar';
    const route='/'+kind+'/1'+suffix,url='/'+kind+'/'+id+suffix,api='/api/'+kind+'/'+id,resource=base+api;
    const item={route,width,fixture:'SIMULADO_GET_NO_PERSISTIDO',simulatedCalculation:0};evidence.cases.push(item);
    let phase='navigation',hits=0;const catalogHits=new Set();
    const mock=async r=>{
      const req=r.request(),h=await req.allHeaders(),u=new URL(req.url());
      if(req.method()!=='GET'||u.origin!==base||h['x-empresa-id']!==tenant||!h.authorization?.startsWith('Bearer '))return r.fallback();
      const key=u.pathname+u.search;
      const entry=key===api?data:gallery&&key===api+'/imagenes'?{version:'QA-LECTURA',imagenes:[]}:catalogs.get(key);
      if(catalogs.has(key))catalogHits.add(key);
      if(!entry)return r.fallback();
      if(key===api)hits++;
      return r.fulfill({status:200,contentType:'application/json',headers:{'x-solqaryn-environment':'QA','cache-control':'no-store'},body:JSON.stringify({success:true,data:entry})});
    };
    const calcUrl=base+'/api/compras/calcular';
    const calc=async r=>{
      const req=r.request(),h=await req.allHeaders();
      if(req.method()!=='POST'||req.url()!==calcUrl||h['x-empresa-id']!==tenant||!h.authorization?.startsWith('Bearer '))return r.fallback();
      let payload; try{payload=req.postDataJSON();}catch{return r.fallback();}
      const line=payload?.detalles?.[0];
      if(payload?.proveedorId!==id||payload?.detalles?.length!==1||line?.productoId!==prod||line?.productoVarianteId!=null||line?.cantidad!==2||line?.precioUnitario!==12.5)return r.fallback();
      item.simulatedCalculation++;
      return r.fulfill({status:200,contentType:'application/json',headers:{'x-solqaryn-environment':'QA','cache-control':'no-store'},body:JSON.stringify({success:true,data:{importeBruto:25,subtotal:25,subtotalNeto:25,totalDescuento:0,totalImpuesto:0,total:25,descuentosAplicados:[],impuestosAplicados:[]}})});
    };
    await page.route(calcUrl,calc);
    const catalogMatchers=[...catalogs.keys()].map(key=>u=>u.href===base+key);
    for(const matches of catalogMatchers)await page.route(matches,mock);
    await page.route(resource,mock);
    if(gallery)await page.route(resource+'/imagenes',mock);
    try{
      await page.setViewportSize({width,height:900});
      const [r,doc]=await Promise.all([page.waitForResponse(resp=>isApi(resp,api),{timeout:62000}),page.goto(base+url,{waitUntil:'domcontentloaded',timeout:60000})]);
      qa(r);assert(doc?.ok()&&hits>0);
      await page.waitForURL(u=>u.origin===base&&u.pathname===url);
      phase='visible-fixture';
      const host=page.locator(tag),input=field===null?host.getByRole('link',{name:'Volver a compras',exact:true}):host.locator('[formcontrolname="'+field+'"]');
      await expect(host.getByRole('heading',{name:title,level:1,exact:true})).toBeVisible();
      if(field===null){
        await expect(host.getByText(data.detalles[0].productoNombre,{exact:true})).toBeVisible();
        await expect(input).toHaveAttribute('href','/compras');
      }else await expect(input).toHaveValue(data[field]);
      await expect(input).toBeEnabled();
      await expect(host.locator('.totales .total')).toContainText('25');
      await expect(host.getByRole('button',{name:'Quitar proveedor seleccionado',exact:true})).toBeVisible();
      await expect.poll(()=>item.simulatedCalculation).toBeGreaterThan(0);
      await expect.poll(()=>catalogHits.size).toBe(catalogs.size);
      phase='first-keyboard-pass';
      for(let i=0;i<100;i++){
        await page.keyboard.press('Tab');
        if(!await input.evaluate(el=>el===document.activeElement))continue;
        const f=await input.evaluate(async el=>{
          const sample=()=>{
            const r=el.getBoundingClientRect(),x=r.left+r.width/2,y=r.top+r.height/2,hit=document.elementFromPoint(x,y);
            const describe=n=>n?{tag:n.localName,role:n.getAttribute('role'),classes:[...n.classList].slice(0,5),position:getComputedStyle(n).position}:null;
            return {focusVisible:el.matches(':focus-visible'),unobscured:el===document.activeElement&&!!hit&&(hit===el||(el.matches('a[href]')&&el.contains(hit))),stillFocused:el===document.activeElement,
              rect:[r.left,r.top,r.right,r.bottom].map(Math.round),viewport:[innerWidth,innerHeight],
              centerInViewport:x>=0&&x<innerWidth&&y>=0&&y<innerHeight,scroll:[scrollX,scrollY].map(Math.round),
              hit:describe(hit),parent:describe(hit?.parentElement),container:describe(hit?.closest('header,nav,aside,main,[role="dialog"]'))};
          };
          const initial=sample();
          await new Promise(resolve=>setTimeout(resolve,600));
          const settled=sample();
          await new Promise(resolve=>setTimeout(resolve,700));
          return {...sample(),initial,settled};
        });
        const name=await input.ariaSnapshot();
        item.contentFocus={...f,named:(field===null?/^\s*- link "Volver a compras"/:/^\s*- textbox "[^"]+"/).test(name)};
        break;
      }
      phase='audit';
      item.measurement=await auditQaUi02(page);
      if(!item.contentFocus?.named||!item.contentFocus?.unobscured||!item.contentFocus?.focusVisible)
        item.measurement.findings.push({rule:'foco-de-teclado-en-campo-nombrado-y-no-obstruido',count:1});
    }catch(error){item.failure=error.name;item.phase=phase;delete item.measurement;}
    finally{await page.unroute(calcUrl,calc);await page.unroute(resource,mock);if(gallery)await page.unroute(resource+'/imagenes',mock);for(const matches of catalogMatchers)await page.unroute(matches,mock);item.mockReads=hits;item.catalogReads=catalogHits.size;}
  }
  const measured=evidence.cases.filter(c=>c.measurement).length, findings=evidence.cases.filter(c=>c.measurement?.findings.length).length;
  console.log('QAUI02_READONLY_SWEEP expected=2 measured='+measured+' affected='+findings+' writes='+evidence.unexpectedWrites);
  for(const c of evidence.cases)console.log('QAUI02_READONLY_ROUTE '+JSON.stringify({route:c.route,width:c.width,findings:c.measurement?.findings??null,failure:c.failure??null,phase:c.phase??null,http:c.http??null,contentFocus:c.contentFocus??null,fixture:c.fixture,simulatedCalculation:c.simulatedCalculation,mockReads:c.mockReads,iconDiagnostics:c.iconDiagnostics??null}));
  assert(evidence.cases.length===2&&evidence.unexpectedWrites===0);
  stage='logout';
  await page.setViewportSize({width:1280,height:900});
  await page.getByRole('button',{name:'Cerrar sesión',exact:true}).click();await page.waitForURL(loginUrl);
  await expect(login).toBeVisible();mark('LOGOUT');evidence.result=measured===2&&findings===0?'PASS':'FINDINGS';await ctx.close();
}catch(error){
 evidence.failureStage=stage;
 const frame=String(error?.stack??'').match(/qa-ui02-rutas-lectura\.mjs:(\d+):\d+/);
 console.error('QAUI02_FAILURE_STAGE='+stage+' class='+error.name+' line='+(frame?.[1]??'unknown'));
 process.exitCode=1;
}
finally{await browser.close();writeFileSync(resolve(env.RUNNER_TEMP,'qa-ui02-evidence.json'),JSON.stringify(evidence)+'\n');}
