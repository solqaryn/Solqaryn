import { execFileSync } from 'node:child_process';
import { expect, test, request as apiRequest } from '@playwright/test';
import type { APIRequestContext, Page, Locator } from '@playwright/test';
import type { RouteFixtureManifest } from './qa-route-fixtures';

const api='http://127.0.0.1:5005',front='http://127.0.0.1:4200';
if(process.env.CI!=='true'||process.env.GITHUB_REPOSITORY!=='solqaryn/Solqaryn'||
   process.env.GITHUB_REF!=='refs/heads/qa'||process.env.GITHUB_RUN_ATTEMPT!=='1'||
   process.env.E2E_TENANT_ID!=='1'||process.env.PHASE7_API_URL!==api||process.env.PLAYWRIGHT_TEST_BASE_URL!==front||
   !/^Server=127\.0\.0\.1;Port=3306;Database=solqaryn_qa_route_audit;User=root;Password=[^;]+;SslMode=Required;$/.test(process.env.ConnectionStrings__DefaultConnection||''))throw Error('QA local only');
type Doc={id:number;estado:number|string;clienteId?:number;ventaId?:number;detalles?:{productoId:number;productoVarianteId?:number;cantidad:number;precioUnitario:number}[]};
type Listing={items:Doc[];page:number;pageSize:number;totalCount:number;totalPages:number};
type Envelope<T>={success:boolean;data:T};
function fixture(path:string){
  const m=JSON.parse(process.env.QA_ROUTE_FIXTURE_MANIFEST||'{}') as RouteFixtureManifest;
  const item=m[path],id=item&&'url' in item?Number(/\/(\d+)(?:\/[^/]+)?$/.exec(item.url)?.[1]):NaN;
  expect(Number.isSafeInteger(id)&&id>0).toBe(true);return id;
}
function match(u:URL,path:string){return u.protocol==='http:'&&['127.0.0.1','localhost'].includes(u.hostname)&&u.port==='5005'&&u.pathname===path&&!u.username&&!u.password;}
async function data<T>(r:{ok():boolean;status():number;json():Promise<unknown>},stage:string){
  const j=await r.json() as Envelope<T>&{message?:string;title?:string;detail?:string};
  expect(r.ok(),stage+' HTTP '+r.status()+': '+String(j.message??j.detail??j.title??'sin detalle').slice(0,160)).toBe(true);
  expect(j.success,stage).toBe(true);expect(j.data).not.toBeNull();return j.data;
}
async function actor(tenant:number,user:string){
  const login=await apiRequest.newContext({baseURL:api});
  try{
    const a=await data<{token:string}>(await login.post('/auth/login',{data:{nombreUsuario:user,password:process.env.PHASE7_ADMIN_PASSWORD},maxRedirects:0}),'login');
    const ctx=await apiRequest.newContext({baseURL:api,extraHTTPHeaders:{Authorization:'Bearer '+a.token,'X-Empresa-Id':String(tenant)}});
    try{const actual=await data<{empresaId:number;esAdministrador:boolean}>(await ctx.get('/tenant-context/'+tenant,{maxRedirects:0}),'tenant');
      expect(actual.empresaId).toBe(tenant);expect(actual.esAdministrador).toBe(user==='e2e_admin');return ctx;
    }catch(e){await ctx.dispose();throw e;}
  }finally{await login.dispose();}
}
async function post(ctx:APIRequestContext,path:string,body:Record<string,unknown>={},key?:string){
 return data<Doc>(await ctx.post(path,{data:body,headers:key?{'Idempotency-Key':key}:undefined,maxRedirects:0}),path);
}


async function start(p:Page,user='e2e_browser'){
 await p.goto('/login');await p.locator('input[formcontrolname="nombreUsuario"]').fill(user);
 await p.locator('input[formcontrolname="password"]').fill(process.env.PHASE7_ADMIN_PASSWORD!);
 await p.locator('button[type="submit"]').click();
 const selector=p.locator('app-tenant-selector');
 await Promise.race([p.waitForURL(u=>u.pathname==='/dashboard',{timeout:45000}),selector.waitFor({state:'visible',timeout:45000})]);
 if(await selector.isVisible()){
  await selector.getByLabel('ID de empresa',{exact:true}).fill('1');
  await selector.getByRole('button',{name:'Entrar a la empresa',exact:true}).click();
 }
 await p.waitForURL(u=>u.pathname==='/dashboard',{timeout:45000});
}
function response(p:Page,path:string,method:string){return p.waitForResponse(r=>match(new URL(r.url()),path)&&r.request().method()===method,{timeout:45000});}
async function ancho(p:Page,width:number){
 await p.setViewportSize({width,height:900});await expect.poll(()=>p.evaluate(()=>document.documentElement.scrollWidth-innerWidth)).toBeLessThanOrEqual(2);
}


const ok=(data:unknown)=>({success:true,data,message:'QA transporte simulado',errors:[]});
async function decision(p:Page,b:Locator,title:string,yes:string,accept:boolean,writes:string[]){
 const n=writes.length;await expect(b).toBeEnabled();await b.click();
 const modal=p.locator('app-alert-dialog');await expect(modal.getByRole('heading',{name:title,exact:true})).toBeVisible();
 expect(writes).toHaveLength(n);await modal.getByRole('button',{name:accept?yes:'Volver',exact:true}).click();await expect(modal).toHaveCount(0);
 if(!accept)expect(writes).toHaveLength(n);
}
function sql(q:string){return execFileSync('mysql',['--protocol=tcp','-h','127.0.0.1','-P','3306','-u','root','solqaryn_qa_route_audit','--batch','--skip-column-names','-e',q],{env:{...process.env,MYSQL_PWD:'qa-local-fixture-only'},encoding:'utf8'}).trim();}
test('UX04I contabilidad real y confirmaciones de factura sin proveedores externos',async({page})=>{
 test.setTimeout(300000);const a=await actor(1,'e2e_admin'),b=await actor(2,'e2e_admin');
 const label='UX04I-'+process.env.GITHUB_RUN_ID,writes:string[]=[];
 page.on('request',r=>{const u=new URL(r.url());if(['POST','PUT','PATCH','DELETE'].includes(r.method())&&u.port==='5005'&&u.pathname!=='/auth/login'&&!u.pathname.endsWith('/correo/probar'))writes.push(r.method()+' '+u.pathname);});
 await page.route('**/*',route=>{const u=new URL(route.request().url());return [front,api,'http://localhost:5005'].includes(u.origin)||['blob:','data:'].includes(u.protocol)?route.continue():route.abort();});
 try{
  const id=fixture('/facturas/1'),venta=fixture('/ventas/1');
  const factura=await data<{id:number;ventaId:number;total:number;moneda:string;saldoPendiente:number}>(await a.get('/facturas/'+id,{maxRedirects:0}),'factura base');
  expect(factura.ventaId).toBe(venta);expect(factura.saldoPendiente).toBeGreaterThan(0);
  const cuenta=async(suffix:string)=>data<{id:number}>(await a.post('/cuentas-contables',{data:{codigo:label+suffix,nombre:label+suffix,tipo:1,cuentaPadreId:null,aceptaMovimientos:true,activa:true},maxRedirects:0}),'cuenta descartable');
  const debe=await cuenta('D'),haber=await cuenta('H');
  expect([debe.id,haber.id].every(x=>Number.isSafeInteger(x)&&x>0)).toBe(true);
  await data(await a.post('/api/periodos-contables',{data:{fechaInicio:'2085-04-01T00:00:00Z',fechaFin:'2085-04-30T23:59:59.999999Z'},maxRedirects:0}),'periodo descartable');
  expect(sql("SELECT COUNT(*) FROM Empresas WHERE Id=1;")).toBe('1');
  const conf=sql("SELECT COUNT(*) FROM ConfiguracionesContables WHERE EmpresaId=1 AND Evento=1;");
  expect(['0','1']).toContain(conf);
  if(conf==='0')sql(`INSERT INTO ConfiguracionesContables(EmpresaId,Evento,CuentaDebeId,CuentaHaberId,Activo,Descripcion,FechaCreacion,FechaActualizacion) VALUES(1,1,${debe.id},${haber.id},1,'Fixture aislado',UTC_TIMESTAMP(6),UTC_TIMESTAMP(6));`);
  else sql(`UPDATE ConfiguracionesContables SET CuentaDebeId=${debe.id},CuentaHaberId=${haber.id},Activo=1 WHERE EmpresaId=1 AND Evento=1;`);
  expect(sql(`SELECT COUNT(*) FROM ConfiguracionesContables WHERE EmpresaId=1 AND Evento=1 AND CuentaDebeId=${debe.id} AND CuentaHaberId=${haber.id} AND Activo=1;`)).toBe('1');
  const count=()=>sql(`SELECT COUNT(*) FROM AsientosContables WHERE EmpresaId=1 AND DocumentoOrigenId=${venta} AND TipoDocumentoOrigen='Venta';`);
  expect(count()).toBe('0');
  await start(page);await page.goto('/asientos-contables');await ancho(page,320);
  const panel=page.locator('app-evento-contable-panel'),nuevo=panel.getByRole('button',{name:'Nuevo evento',exact:true});
  // Abrir y cerrar un formulario intacto no requiere una confirmación.
  const sinEscrituras=writes.length;const form=panel.locator('form');
  await nuevo.click();await expect(form).toBeVisible();await expect(page.locator('app-alert-dialog')).toHaveCount(0);
  await panel.getByRole('button',{name:'Ocultar',exact:true}).click();await expect(form).toHaveCount(0);
  expect(writes).toHaveLength(sinEscrituras);expect(count()).toBe('0');
  await nuevo.click();await expect(form).toBeVisible();await expect(page.locator('app-alert-dialog')).toHaveCount(0);
  await form.locator('input[formcontrolname="referencia"]').fill('Borrador QA');
  await panel.getByRole('button',{name:'Ocultar',exact:true}).click();
  const descartar=page.locator('app-alert-dialog');
  await expect(descartar.getByRole('heading',{name:'Descartar evento contable',exact:true})).toBeVisible();
  await descartar.getByRole('button',{name:'Continuar editando',exact:true}).click();
  await expect(form.locator('input[formcontrolname="referencia"]')).toHaveValue('Borrador QA');
  expect(writes).toHaveLength(sinEscrituras);expect(count()).toBe('0');
  await panel.getByRole('button',{name:'Ocultar',exact:true}).click();
  await descartar.getByRole('button',{name:'Descartar cambios',exact:true}).click();
  await expect(form).toHaveCount(0);expect(writes).toHaveLength(sinEscrituras);expect(count()).toBe('0');
  await nuevo.click();await expect(form).toBeVisible();
  await form.locator('mat-select[formcontrolname="tipo"]').click();await page.getByRole('option',{name:'Venta',exact:true}).click();
  await form.locator('input[formcontrolname="documentoOrigenId"]').fill(String(venta));await form.locator('input[formcontrolname="fecha"]').fill('2085-04-15T12:00');
  await form.locator('input[formcontrolname="monto"]').fill(String(factura.total));await form.locator('input[formcontrolname="referencia"]').fill(label);
  const contabilizar=form.getByRole('button',{name:'Contabilizar',exact:true});
  await decision(page,contabilizar,'Confirmar contabilización','Contabilizar',false,writes);expect(count()).toBe('0');
  const ep=response(page,'/contabilizacion/eventos','POST');await decision(page,contabilizar,'Confirmar contabilización','Contabilizar',true,writes);
  const asiento=await data<{id:number;totalDebe:number;totalHaber:number}>(await ep,'asiento generado');expect(asiento.totalDebe).toBe(factura.total);expect(asiento.totalHaber).toBe(factura.total);
  expect(count()).toBe('1');expect([403,404]).toContain((await b.get('/asientos-contables/'+asiento.id,{maxRedirects:0})).status());
  // Documento auténtico y generación/revocación real del enlace. Las integraciones
  // de mensajería, fiscal y pago externo se interceptan: jamás salen del runner.
  await page.goto('/facturas/'+id);await ancho(page,390);const invoice=page.locator('app-factura-view'),base='/facturas/'+id;
  const share=invoice.getByRole('button',{name:'Compartir por WhatsApp',exact:true});
  const antesVista=writes.length;await share.click();
  const previa=invoice.getByRole('dialog',{name:'Compartir factura por WhatsApp'});
  await expect(previa).toBeVisible();expect(writes.length).toBe(antesVista);
  const preparar=previa.getByRole('button',{name:'Preparar enlace',exact:true});
  await decision(page,preparar,'Preparar enlace para WhatsApp','Preparar enlace',false,writes);
  const prep=response(page,base+'/compartir/whatsapp','POST');await decision(page,preparar,'Preparar enlace para WhatsApp','Preparar enlace',true,writes);
  const link=await data<{urlPdfPublica:string;fechaExpiracion:string}>(await prep,'enlace temporal real');expect(new URL(link.urlPdfPublica).protocol).toBe('https:');
  const wha=invoice.locator('.panel-whatsapp');await expect(wha).toBeVisible();
  // Bloquear la apertura externa deliberadamente, sin contacto real. La auditoría
  // de intento queda en API local, si el usuario confirma.
  await page.evaluate(()=>{window.open=()=>null;});
  const tel=wha.getByLabel('Número de teléfono (con código de país)',{exact:true});
  const wa=wha.getByRole('button',{name:'Abrir WhatsApp',exact:true});
  await tel.fill('+50499999999');await expect(wa).toBeDisabled();
  // El bootstrap fresco no contiene necesariamente las reglas operativas de QA.
  // Sembrar sólo una regla SINTÉTICA identificada, usando el esquema real del runner.
  // No sobrescribir autoridades, no modificar el entorno desplegado, no enviar mensajes.
  const reglaVigente=sql("SELECT COUNT(*) FROM ReglasTelefonicasPais r JOIN Paises p ON p.Id=r.PaisId JOIN PrefijosInternacionales f ON f.Id=r.PrefijoId WHERE p.IsoAlfa2='HN' AND f.Codigo='504' AND r.Activa=1 AND r.Sellada=1;");
  expect(['0','1']).toContain(reglaVigente);
  if(reglaVigente==='0'){
    sql(`START TRANSACTION;
      INSERT INTO FuentesCatalogoGeografico (Proveedor,Version,Documento,Licencia,Sha256,FechaRegistroUtc)
      VALUES ('QA UX04I sintético','1','Fixture aislado sin validez oficial','Prueba interna',SHA2('QA UX04I HN rango 9999 longitud 8',256),UTC_TIMESTAMP(6));
      SET @fuente=LAST_INSERT_ID();
      INSERT INTO RegionesGeograficas (Codigo,Nombre,FuenteId,Activa,Revision)
      SELECT '019','Américas (fixture QA)',@fuente,1,1 WHERE NOT EXISTS(SELECT 1 FROM RegionesGeograficas WHERE Codigo='019');
      SET @region=(SELECT Id FROM RegionesGeograficas WHERE Codigo='019');
      INSERT INTO Paises (IsoAlfa2,IsoAlfa3,Nombre,RegionId,FuenteId,Activo,Revision)
      SELECT 'HN','HND','Honduras',@region,@fuente,1,1 WHERE NOT EXISTS(SELECT 1 FROM Paises WHERE IsoAlfa2='HN');
      INSERT INTO PrefijosInternacionales (Codigo,FuenteId,Activo,Revision)
      SELECT '504',@fuente,1,1 WHERE NOT EXISTS(SELECT 1 FROM PrefijosInternacionales WHERE Codigo='504');
      INSERT INTO PaisPrefijos (PaisId,PrefijoId,FuenteId)
      SELECT p.Id,f.Id,@fuente FROM Paises p CROSS JOIN PrefijosInternacionales f
      WHERE p.IsoAlfa2='HN' AND p.Activo=1 AND f.Codigo='504' AND f.Activo=1
      AND NOT EXISTS(SELECT 1 FROM PaisPrefijos pp WHERE pp.PaisId=p.Id AND pp.PrefijoId=f.Id);
      INSERT INTO ReglasTelefonicasPais (PaisId,PrefijoId,Version,FuenteId,FechaRegistroUtc,Sellada,Activa,ClaveActiva,Revision)
      SELECT p.Id,f.Id,COALESCE((SELECT MAX(r.Version) FROM ReglasTelefonicasPais r WHERE r.PaisId=p.Id AND r.PrefijoId=f.Id),0)+1,@fuente,UTC_TIMESTAMP(6),0,0,NULL,1
      FROM Paises p JOIN PaisPrefijos pp ON pp.PaisId=p.Id JOIN PrefijosInternacionales f ON f.Id=pp.PrefijoId WHERE p.IsoAlfa2='HN' AND f.Codigo='504';
      SET @regla=LAST_INSERT_ID();
      INSERT INTO RangosTelefonicosNacionales (ReglaId,PrefijoNacional,LongitudMin,LongitudMax,Troncal) VALUES (@regla,'9999',8,8,'');
      UPDATE ReglasTelefonicasPais SET Sellada=1 WHERE Id=@regla AND FuenteId=@fuente;
      UPDATE ReglasTelefonicasPais SET Activa=1,ClaveActiva=1,Revision=2 WHERE Id=@regla AND FuenteId=@fuente AND Sellada=1;
      COMMIT;`);
    expect(sql("SELECT COUNT(*) FROM Paises p JOIN PaisPrefijos pp ON pp.PaisId=p.Id JOIN PrefijosInternacionales f ON f.Id=pp.PrefijoId WHERE p.IsoAlfa2='HN' AND p.Activo=1 AND f.Codigo='504' AND f.Activo=1;")).toBe('1');
    expect(sql("SELECT COUNT(*) FROM ReglasTelefonicasPais r JOIN FuentesCatalogoGeografico f ON f.Id=r.FuenteId JOIN RangosTelefonicosNacionales n ON n.ReglaId=r.Id WHERE f.Proveedor='QA UX04I sintético' AND r.Activa=1 AND r.Sellada=1 AND n.PrefijoNacional='9999';")).toBe('1');
  }
  // Comprobar el catálogo real del runner; no simular respuesta HTTP.
  const selector=wha.locator('app-telefono-regla-selector');
  const reglas=page.waitForResponse(r=>{const u=new URL(r.url());return match(u,'/geografia/telefonia/vigentes')&&r.request().method()==='GET'&&u.searchParams.get('buscar')==='Honduras';},{timeout:45000});
  await selector.getByLabel('Buscar país o prefijo').fill('Honduras');
  await selector.getByLabel('Buscar país o prefijo').press('Enter');
  const catalogo=await data<{items:{id:number;isoAlfa2:string;prefijo:string;rangos:{prefijoNacional:string;longitudMin:number;longitudMax:number}[]}[]}>(await reglas,'catálogo telefónico real');
  const hn=catalogo.items.find(r=>r.isoAlfa2==='HN'&&r.prefijo==='504'&&r.rangos.some(g=>g.longitudMin<=8&&g.longitudMax>=8&&/^[0-9]{0,8}$/.test(g.prefijoNacional)));
  expect(hn,'regla hondureña vigente para el fixture aislado').toBeDefined();
  const rango=hn!.rangos.find(g=>g.longitudMin<=8&&g.longitudMax>=8&&/^[0-9]{0,8}$/.test(g.prefijoNacional))!;
  const numero='+504'+rango.prefijoNacional.padEnd(8,'9');
  await tel.fill(numero);await expect(wa).toBeDisabled();
  await selector.getByLabel('Regla vigente').selectOption(String(hn!.id));
  await expect(selector.getByText('Formato internacional: '+numero,{exact:true})).toBeVisible();
  await expect(wa).toBeEnabled();
  expect(sql("SELECT CHARACTER_MAXIMUM_LENGTH FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='HistorialEnviosFactura' AND COLUMN_NAME='Resultado';")).toBe('50');
  const intentos=()=>Number(sql(`SELECT COUNT(*) FROM HistorialEnviosFactura WHERE FacturaId=${id} AND Canal='WhatsApp' AND Resultado='WHATSAPP_CLIENT_OPEN_REQUESTED';`));
  const anteriores=intentos();
  await decision(page,wa,'Abrir WhatsApp','Abrir WhatsApp',false,writes);expect(intentos()).toBe(anteriores);
  const audit=response(page,base+'/compartir/registrar','POST');await decision(page,wa,'Abrir WhatsApp','Abrir WhatsApp',true,writes);
  await data<object>(await audit,'registro real de intento WhatsApp');expect(intentos()).toBe(anteriores+1);
  const registro=sql(`SELECT Destinatario FROM HistorialEnviosFactura WHERE FacturaId=${id} AND Canal='WhatsApp' AND Resultado='WHATSAPP_CLIENT_OPEN_REQUESTED' ORDER BY Id DESC LIMIT 1;`);
  expect(registro).toMatch(/^\*+\d{4}$/);expect(registro.endsWith(numero.slice(-4))).toBe(true);expect(registro).not.toContain(numero.slice(1));await expect(wha.getByRole('link',{name:'Abrir el enlace seguro de WhatsApp'})).toBeVisible();await expect(wha.getByText('Si WhatsApp no se abrió, usa este enlace:',{exact:false})).toBeVisible();
  const revoke=wha.getByRole('button',{name:'Revocar enlace',exact:true});
  await decision(page,revoke,'Revocar enlaces de factura','Revocar enlaces',false,writes);await expect(wha).toBeVisible();
  const rp=response(page,base+'/compartir/revocar','POST');await decision(page,revoke,'Revocar enlaces de factura','Revocar enlaces',true,writes);
  expect((await data<{enlacesRevocados:number}>(await rp,'revocación real')).enlacesRevocados).toBeGreaterThan(0);
  // SMTP y emisión fiscal solo transporte simulado; no se llaman proveedores.
  await page.route(u=>match(u,'/facturas/correo/estado'),r=>r.fulfill({json:ok({configurado:true,mensaje:'Fixture local',host:'127.0.0.1',puerto:1,modoSeguridad:'QA'})}));
  await page.route(u=>match(u,'/facturas/correo/probar'),r=>r.fulfill({json:ok({exito:true,mensaje:'Conexión simulada',host:'127.0.0.1',puerto:1,modoSeguridad:'QA',autenticado:false,duracionMilisegundos:1})}));
  let email=0;await page.route(u=>match(u,base+'/compartir/correo'),r=>{email++;expect(r.request().postDataJSON()).toEqual({destinatario:'qa@example.invalid'});return r.fulfill({json:ok({exito:true,mensaje:'Correo simulado; no enviado'})});});
  await invoice.getByRole('button',{name:'Enviar por correo',exact:true}).click();await invoice.getByLabel('Correo del destinatario',{exact:true}).fill('qa@example.invalid');
  const enviar=invoice.getByRole('button',{name:'Enviar',exact:true});
  await decision(page,enviar,'Confirmar envío de factura por correo','Enviar correo',false,writes);expect(email).toBe(0);
  await decision(page,enviar,'Confirmar envío de factura por correo','Enviar correo',true,writes);await expect.poll(()=>email).toBe(1);
  const fiscal=invoice.locator('app-factura-fiscal-emision');
  const antesFiscal=writes.length;await fiscal.getByRole('button',{name:'Preparar emisión fiscal',exact:true}).click();
  await expect(fiscal.getByLabel('Jurisdicción',{exact:true})).toBeVisible();
  await expect(page.locator('app-alert-dialog')).toHaveCount(0);expect(writes).toHaveLength(antesFiscal);
  await fiscal.getByLabel('Jurisdicción',{exact:true}).fill('QA');await fiscal.getByLabel('Proveedor fiscal',{exact:true}).fill('demo');await fiscal.getByLabel('Tipo de documento',{exact:true}).fill('FACTURA');
  let fiscalCalls=0;await page.route(u=>match(u,'/facturacion-fiscal/emisiones'),r=>{fiscalCalls++;return r.fulfill({json:{registroId:1,estado:'Confirmado',esTransitorio:false,idempotente:false,reintentoAceptado:false,mensaje:'Simulación fiscal QA'}})});
  const emitir=fiscal.getByRole('button',{name:'Emitir',exact:true});
  await decision(page,emitir,'Confirmar emisión fiscal','Emitir',false,writes);expect(fiscalCalls).toBe(0);
  await decision(page,emitir,'Confirmar emisión fiscal','Emitir',true,writes);await expect.poll(()=>fiscalCalls).toBe(1);
  await expect(fiscal.getByText('Simulación fiscal QA',{exact:true})).toBeVisible();
  // Proveedor de pago únicamente simulado. Ni tarjeta ni dinero real.
  await page.goto(base+'/pagos');await ancho(page,1280);
  const pagos=page.locator('app-factura-pagos'), online=pagos.locator('.online-form');
  await online.getByLabel('Proveedor de pago',{exact:true}).click();await page.getByRole('option',{name:'Demo / sandbox',exact:true}).click();
  await online.getByLabel('Monto del pago online',{exact:true}).fill('1');
  let onlineCalls=0;await page.route(u=>match(u,'/pagos-online/iniciar'),r=>{onlineCalls++;return r.fulfill({json:ok({pago:{id:1,empresaId:1,facturaId:id,proveedor:'demo',monto:1,moneda:factura.moneda,estado:1,urlPago:'https://qa.example.invalid/pago',creadoUtc:new Date().toISOString()},reutilizado:false})});});
  const iniciar=online.getByRole('button',{name:'Abrir pago en el proveedor',exact:true});
  await decision(page,iniciar,'Confirmar inicio de pago en línea','Iniciar pago',false,writes);expect(onlineCalls).toBe(0);
  await decision(page,iniciar,'Confirmar inicio de pago en línea','Iniciar pago',true,writes);await expect.poll(()=>onlineCalls).toBe(1);
 }finally{await Promise.all([a.dispose(),b.dispose()]);}
});
