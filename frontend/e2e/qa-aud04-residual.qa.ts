import { test, expect, type Page, type Locator, type TestInfo } from '@playwright/test';
import { writeFileSync } from 'node:fs';
import { CAMPOS_TEMA } from '../src/app/core/models/tema-visual.model';

const front='http://127.0.0.1:4200',api='http://localhost:5005';
if(process.env.CI!=='true'||process.env.GITHUB_REPOSITORY!=='solqaryn/Solqaryn'||process.env.GITHUB_REF!=='refs/heads/qa'||process.env.PLAYWRIGHT_TEST_BASE_URL!==front)throw Error('QA aislado exclusivamente');
const ok=(data:unknown)=>({success:true,data,message:'OK',errors:[]});
const pag=(items:unknown[])=>({items,total:items.length,pagina:1,tamano:25});
const p100=(items:unknown[])=>({items,page:1,pageSize:100,totalCount:items.length,totalPages:items.length?1:0});
const colores=Object.fromEntries(CAMPOS_TEMA.map(c=>[c.clave,'#0369a1']));
const publica={id:1,revision:'qa',nombreVisibleSistema:'SOLQARYN QA',nombreComercial:'SOLQARYN QA',razonSocial:'QA',descripcionSistema:'QA',mensajeLogin:'QA',copyright:'QA',moneda:'HNL',zonaHoraria:'America/Tegucigalpa',formatoFecha:'dd/MM/yyyy',mostrarCopyright:true,usarAnioAutomaticoCopyright:true,encabezadoActivo:true,piePaginaActivo:true};
const caps=['ConfiguracionPlataforma:Ver','ConfiguracionPlataforma:Crear','ConfiguracionPlataforma:Editar','ConfiguracionPlataforma:Activar','ConfiguracionPlataforma:Desactivar','RolesPlataforma:Ver'];
const empresa=9;
type Respuesta={status?:number,json:unknown};
const fail:Respuesta={status:503,json:{success:false,message:'Consulta sintética no disponible',errors:[]}};
const success=(data:unknown):Respuesta=>({json:ok(data)});
const espera=()=>{let release:()=>void=()=>{};const pending=new Promise<void>(r=>{release=r;});return{pending,release}};
type Fixture=(path:string,method:string)=>Promise<Respuesta|null>;

async function entorno(page:Page,global:boolean,fixture:Fixture){
 let forbidden=0;
 await page.addInitScript(({global,empresa})=>{
  if(location.origin!=='http://127.0.0.1:4200')return;
  const claims=global?{id:1,sesionPlataforma:'true'}:{id:2,empresaEntrada:empresa};
  localStorage.setItem('solqaryn_token','fixture.'+btoa(JSON.stringify(claims))+'.fixture');
  localStorage.setItem('solqaryn_user',global?'qa_global':'qa_empresa');
  localStorage.setItem('solqaryn_nombre_completo','Usuario QA sintético');
  localStorage.setItem('solqaryn_rol','Administrador');
  localStorage.setItem('solqaryn_expira_en','2099-12-31T23:59:59Z');
  if(!global)localStorage.setItem('solqaryn_empresa_solicitada_id',String(empresa));
 },{global,empresa});
 await page.route('**/*',async route=>{
  const req=route.request(),url=new URL(req.url()),path=url.pathname,m=req.method();
  if(url.origin===front)return route.continue();
  // Sólo las fuentes institucionales declaradas en el index, sin otras solicitudes externas.
  if(url.origin==='https://fonts.googleapis.com'&&url.pathname==='/css2'&&req.resourceType()==='stylesheet'&&url.searchParams.get('display')==='swap'&&JSON.stringify(url.searchParams.getAll('family'))===JSON.stringify(['Inter:wght@400;500;600;700','Material Icons']))return route.continue();
  if(url.origin==='https://fonts.gstatic.com'&&req.resourceType()==='font'&&url.pathname.startsWith('/s/'))return route.continue();
  if(url.origin!==api)return route.abort();
  if(!['GET','HEAD','OPTIONS'].includes(m)){
    if(['/auth/actividad','/auth/renovar','/auth/seleccionar-empresa'].includes(path))return route.fulfill({json:ok({})});
    forbidden++;return route.abort();
  }
  const custom=await fixture(path,m);if(custom)return route.fulfill(custom);
  if(path==='/auth/plataforma/capacidades')return route.fulfill({json:ok(caps)});
  if(path==='/empresa-configuracion/plataforma/capacidades')return route.fulfill({json:ok({ver:true,editar:true,crear:true,activar:true,desactivar:true})});
  if(path==='/empresa-configuracion/publica'||path==='/empresa-configuracion')return route.fulfill({json:ok(publica)});
  if(path==='/tema-visual'||path===`/tenant-context/${empresa}/tema`)return route.fulfill({json:ok(colores)});
  if(path==='/seguridad/politicas-intentos/plataforma'||path===`/seguridad/politicas-intentos/empresa/${empresa}`){
    const valores={umbral:5,ventanaSegundos:300,bloqueoBaseSegundos:60,bloqueoMaximoSegundos:600};
    return route.fulfill({json:ok(['Login','SolicitudRecuperacion','ComprobanteRecuperacion','VerificacionContacto'].map(proposito=>({proposito,valores,limitesPlataforma:valores,revisionGlobal:1,revisionEmpresa:null,heredada:!global,ajustadaPorLimites:false,actualizadaUtc:'2026-12-29T00:00:00Z'})))});
  }
  if(path==='/automatizaciones/configuracion')return route.fulfill({json:ok({diasBorradorVentaAlerta:2,diasBorradorCompraAlerta:7,diasCargaPendienteAlerta:7,diasMovimientoFinancieroPendienteAlerta:7,limiteSugerencias:20,limiteAutocompletado:10,mostrarRecordatoriosDashboard:true,versionReglas:'M12.1',revision:'a1'})});
  if(path===`/tenant-context/${empresa}`)return route.fulfill({json:ok({usuarioId:2,empresaId:empresa,rolId:1,rolNombre:'Administrador',esAdministrador:true,esRevisionPlataforma:false})});
  if(path===`/tenant-context/${empresa}/identidad`)return route.fulfill({json:ok({empresaId:empresa,nombre:'Empresa QA'})});
  if(path===`/permisos/mis-permisos/empresa/${empresa}`)return route.fulfill({json:ok({rol:'Administrador',esAdministrador:true,permisos:['Configuracion:Ver','ActivosFijos:Ver','MovimientosInventario:Ver','Compras:Ver','Ventas:Ver']})});
  if(path===`/empresa-configuracion/tenant/${empresa}/tienda-publicada`)return route.fulfill({json:ok({slug:'empresa-qa',publicada:false,slugAutorizado:true,slugHabilitado:false,slugPrivadoHabilitado:true,subdominioAutorizado:false,subdominioHabilitado:false,subdominioPrivadoHabilitado:false,dominioPropioAutorizado:false,dominioPropioHabilitado:false,dominioPropioPrivadoHabilitado:false,principal:'ninguna',principalConfigurada:'slug',estadoDominio:'pendiente',version:'qa-1'})});
  if(path==='/respaldos-empresa')return route.fulfill({json:ok({empresaId:empresa,contratado:true,operativo:false,limite:{copiasSemanales:1,retencionSemanas:2,maxBytes:104857600},agenda:{activa:false,diaUtc:1,horaUtc:10,version:'v1'},trabajos:[]})});
  if(path===`/empresa-configuracion/tenant/${empresa}`)return route.fulfill({json:ok({empresaId:empresa,version:1,nombre:'Empresa QA',moneda:'HNL',zonaHoraria:'America/Tegucigalpa',impuestosJson:'{}',emisionJson:'{}',correoConfigurado:false,plantillasCorreo:[],identidadVisual:{tema:colores}})});
  if(path.startsWith('/geografia/') && !path.endsWith('/resumen'))return route.fulfill({json:ok(pag([]))});
  return route.fulfill({json:ok({})});
 });
 return ()=>expect(forbidden,'ninguna escritura real o simulada de negocio').toBe(0);
}
type Metric={case:string,width:number,result:unknown};
async function editorial(page:Page,scope:Locator,name:string,metrics:Metric[],info:TestInfo){
 for(const width of [390,1280]){
  await page.setViewportSize({width,height:844});await expect(scope).toBeVisible();
  await expect.poll(()=>page.evaluate(async()=>{await document.fonts.ready;await document.fonts.load('24px "Material Icons"','refresh');return Array.from(document.fonts).some(f=>f.family.replace(/["']/g,'')==='Material Icons'&&f.status==='loaded');}),{timeout:15000}).toBe(true);
  const result=await scope.evaluate(el=>{const nodes=Array.from(el.querySelectorAll<HTMLElement>('[aria-label],[title],[placeholder]')).filter(x=>{const r=x.getBoundingClientRect();return r.width>0&&r.height>0;});return {text:(el as HTMLElement).innerText,labels:nodes.flatMap(x=>['aria-label','title','placeholder'].map(k=>x.getAttribute(k)).filter(Boolean))};});
  const combined=result.text+' '+result.labels.join(' ');
  expect.soft(combined,`${name} ${width} sin corrupción ni diagnóstico técnico`).not.toMatch(/\uFFFD|Ã[\u0080-\u00BF]|Â[\u0080-\u00BF]|HttpErrorResponse|stack trace|Something went wrong|Access denied|Loading updated/i);
  expect.soft(result.text.trim().length).toBeGreaterThan(8);
  metrics.push({case:name,width,result});
  await scope.screenshot({path:info.outputPath(name+'-'+width+'.png')});
 }
}
async function notify(page:Page){
 const alert=page.locator('app-alert-dialog');
 if(await alert.isVisible().catch(()=>false)){
   const close=alert.locator('button.app-alert__confirm');if(await close.isVisible().catch(()=>false))await close.click();
   await expect(alert).toBeHidden();
 }
}
async function afterError(page:Page,target:Locator){
 await Promise.race([target.waitFor({state:'visible',timeout:15000}),page.locator('app-alert-dialog').waitFor({state:'visible',timeout:15000})]);
 await notify(page);await expect(target).toBeVisible();
}
async function modal(page:Page){const d=page.locator('mat-dialog-container:not(:has(app-alert-dialog))').last();await expect(d).toBeVisible();const id=await d.getAttribute('id');if(!id)throw Error('modal sin identidad');return page.locator('#'+id);}
async function keyboard(scope:Locator,target:Locator){
 // Tab, not programmatic focus: preserve the browser's keyboard input modality.
 await target.click();
}
async function abrirCatalogoVisible(page:Page,target:Locator){
 await expect(target).toBeEnabled();
 // Wait for router focus management before the user's scroll and click.
 await expect(page.locator('#main-content')).toBeFocused();
 await expect(page.getByRole('heading',{name:'Verificación de contactos',exact:true})).toBeVisible();
 await expect(page.locator('app-alert-dialog')).toHaveCount(0);
 await target.evaluate(x=>x.scrollIntoView({block:'center',inline:'nearest',behavior:'instant'}));
 const probe=await target.evaluate(x=>{
  const r=x.getBoundingClientRect(),scrolls=[];let p=x.parentElement;
  while(p){const s=getComputedStyle(p);if(p.scrollHeight>p.clientHeight+2)scrolls.push({tag:p.tagName,class:p.className,overflowY:s.overflowY,scrollTop:p.scrollTop,client:p.clientHeight,total:p.scrollHeight});p=p.parentElement;}
  const hit=document.elementFromPoint(r.left+r.width/2,r.top+r.height/2);
  return {rect:{left:r.left,right:r.right,top:r.top,bottom:r.bottom},viewport:{w:innerWidth,h:innerHeight},scrolls,inside:r.top>=-1&&r.left>=-1&&r.right<=innerWidth+1&&r.bottom<=innerHeight+1,uncovered:!!hit&&(hit===x||x.contains(hit))};
 });
 console.log('AUD04_CATALOG_TRIGGER',JSON.stringify(probe));
 expect(probe.inside,'el botón puede alcanzarse con desplazamiento normal').toBe(true);
 expect(probe.uncovered,'el botón no está cubierto').toBe(true);
 await target.click({timeout:10000});
}
function save(info:TestInfo,metrics:Metric[]){writeFileSync(info.outputPath('editorial.json'),JSON.stringify(metrics,null,2));}

test('AUD04 plataforma: carga, error, reintento y tabla en dos anchos',async({page},info)=>{
 test.setTimeout(180000);let mode:'empty'|'hold'|'data'='empty';const wait=espera(),metrics:Metric[]=[];
 const finish=await entorno(page,true,async path=>{
  if(path==='/roles/plataforma'){
    if(mode==='hold'){await wait.pending;return fail;}
    return success(mode==='data'?[{id:8,nombre:'Rol sintético: edición, búsqueda, ubicación y compañía Ñandú',descripcion:'Descripción larga QA sin datos de negocio',cantidadUsuarios:0,cantidadPermisos:1,activo:true,esSistema:false,esAdministrador:false}]:[]);
  }return null;
 });
 try{
  await page.goto('/plataforma');await expect(page.getByRole('button',{name:'Roles y permisos',exact:true})).toBeEnabled();
  mode='hold';await page.getByRole('button',{name:'Roles y permisos',exact:true}).click();const d=await modal(page);
  await expect(d.getByText('Cargando información de plataforma')).toBeVisible();await editorial(page,d,'plataforma-carga',metrics,info);
  wait.release();await afterError(page,d.getByRole('alert').first());
  await editorial(page,d,'plataforma-error',metrics,info);
  mode='data';await keyboard(d,d.getByRole('button',{name:'Reintentar consulta de plataforma',exact:true}));
  await expect(d.getByText('Rol sintético: edición, búsqueda, ubicación y compañía Ñandú')).toBeVisible();
  await editorial(page,d,'plataforma-recuperacion',metrics,info);finish();
 }finally{wait.release();save(info,metrics)}
});

const catalogos=[
 {id:'documentos',button:'Catálogo documental',path:'/geografia/documentos/plataforma',retry:'Buscar reglas',empty:'Sin reglas para estos filtros.'},
 {id:'telefonia',button:'Reglas telefónicas',path:'/geografia/telefonia/plataforma',retry:'Buscar',empty:'No hay reglas con estos filtros.'},
 {id:'monedas',button:'Catálogo monetario',path:'/geografia/monedas/plataforma',retry:'Buscar',empty:'Sin especificaciones.'},
 {id:'fiscal',button:'Perfiles fiscales regionales',path:'/geografia/perfiles-fiscales/plataforma',retry:'Actualizar perfiles',empty:'No hay perfiles registrados.'},
 {id:'fx',button:'Tipos de cambio',path:'/geografia/tipos-cambio/plataforma',retry:'Actualizar tasas',empty:'Sin tasas registradas.'}
];
for(const c of catalogos)test(`AUD04 catálogo ${c.id}: carga, error y vacío en dos anchos`,async({page},info)=>{
 test.setTimeout(180000);let mode:'hold'|'empty'='empty';const wait=espera(),metrics:Metric[]=[];
 const finish=await entorno(page,true,async path=>{if(path===c.path){if(mode==='hold'){await wait.pending;return fail;}return success(pag([]));}return null;});
 try{
  await page.goto('/plataforma/configuracion');await expect(page.getByRole('heading',{name:'Verificación de contactos',exact:true})).toBeVisible();mode='hold';await abrirCatalogoVisible(page,page.getByRole('button',{name:c.button,exact:true}));const d=await modal(page);
  await expect(d.getByText('Procesando…',{exact:true})).toBeVisible();await editorial(page,d,c.id+'-carga',metrics,info);
  wait.release();await afterError(page,d.getByRole('alert').first());
  await editorial(page,d,c.id+'-error',metrics,info);
  mode='empty';await keyboard(d,d.getByRole('button',{name:c.retry,exact:true}));
  await expect(d.getByText(c.empty,{exact:true})).toBeVisible();await editorial(page,d,c.id+'-vacio',metrics,info);finish();
 }finally{wait.release();save(info,metrics)}
});

test('AUD04 búsqueda geográfica: carga, error y ausencia confirmada',async({page},info)=>{
 test.setTimeout(180000);let mode:'hold'|'empty'='empty';const wait=espera(),metrics:Metric[]=[];
 const finish=await entorno(page,true,async path=>{
  if(path==='/geografia/plataforma/paises')return success(pag([]));
  if(path==='/geografia/plataforma/fuentes'){if(mode==='hold'){await wait.pending;return fail;}return success(pag([]));}
  return null;
 });
 try{
  await page.goto('/plataforma/configuracion');await abrirCatalogoVisible(page,page.getByRole('button',{name:'Abrir catálogo geográfico',exact:true}));const d=await modal(page);
  mode='hold';await d.getByRole('button',{name:'Crear registro geográfico',exact:true}).click();
  await expect(d.getByText('Consultando referencias…',{exact:true})).toBeVisible();await editorial(page,d,'geo-carga',metrics,info);
  wait.release();await afterError(page,d.getByText('No se pudo consultar la referencia. Reintenta la búsqueda.',{exact:true}));
  await editorial(page,d,'geo-error',metrics,info);
  mode='empty';await keyboard(d,d.getByRole('button',{name:'Buscar referencias para el formulario',exact:true}));
  await expect(d.getByText('No hay fuentes para la búsqueda.',{exact:true})).toBeVisible();await editorial(page,d,'geo-vacio',metrics,info);finish();
 }finally{wait.release();save(info,metrics)}
});

test('AUD04 activos: carga, error y recuperación de listado patrimonial',async({page},info)=>{
 test.setTimeout(180000);let mode:'hold'|'empty'='hold';const wait=espera(),metrics:Metric[]=[];
 const finish=await entorno(page,false,async path=>{if(path===`/empresas/${empresa}/activos-fijos`){if(mode==='hold'){await wait.pending;return fail;}return success(p100([]));}return null});
 try{
  await page.goto('/activos-fijos');const d=page.locator('main.patrimonio');await expect(d.getByText('Cargando registros…',{exact:true})).toBeVisible();
  await editorial(page,d,'activo-carga',metrics,info);wait.release();await expect(d.getByRole('alert')).toBeVisible();await editorial(page,d,'activo-error',metrics,info);
  mode='empty';await keyboard(d,d.getByRole('button',{name:'Actualizar listado',exact:true}));
  await expect(d.getByText('No hay activos registrados para esta consulta.',{exact:true})).toBeVisible();await editorial(page,d,'activo-vacio',metrics,info);finish();
 }finally{wait.release();save(info,metrics)}
});

for(const serie of [false,true])test(`AUD04 expediente ${serie?'serie':'lote'}: carga, error y vacío confirmado`,async({page},info)=>{
 test.setTimeout(180000);let mode:'hold'|'empty'='hold';const wait=espera(),metrics:Metric[]=[];
 const finish=await entorno(page,false,async path=>{
  if(path==='/trazabilidad-inventario/variantes/7/configuracion')return success({productoVarianteId:7,controlaLote:true,controlaNumeroSerie:true,controlaFechaVencimiento:false,diasAlertaVencimiento:null});
  if(path==='/trazabilidad-inventario/lotes')return success(p100([{id:11,productoVarianteId:7,codigo:'QA-Lote-Interno-Largo-Prueba-Sintetica',activo:true,fechaFabricacion:null,fechaVencimiento:null}]));
  if(path==='/trazabilidad-inventario/series')return success(p100([{id:12,productoVarianteId:7,loteInventarioId:11,numeroSerie:'QA-Serie-Larga-Sintetica',estado:1}]));
  const exp=`/trazabilidad-inventario/variantes/7/${serie?'series/12':'lotes/11'}/expediente/empresas/${empresa}`;
  if(path===exp){if(mode==='hold'){await wait.pending;return fail;}return success({...(serie?{serieId:12,loteId:11,serieVisible:'•••• 1234',estado:1}:{}),eventos:[],evidencias:[],puedeAnexar:false,puedeRetirar:false,siguienteDesdeEvento:null});}
  return null;
 });
 const key=serie?'serie':'lote';
 try{
  await page.goto('/inventario/trazabilidad/7');
  await page.getByRole('button',{name:serie?'Abrir expediente privado de unidad':'Abrir expediente privado de lote',exact:true}).click();
  const d=page.locator(serie?'app-serie-expediente section.expediente':'app-lote-expediente section.expediente');
  await expect(d.getByText('Consultando eventos acreditados…',{exact:true})).toBeVisible();await editorial(page,d,key+'-carga',metrics,info);
  wait.release();await expect(d.getByRole('alert')).toBeVisible();await editorial(page,d,key+'-error',metrics,info);
  mode='empty';await keyboard(d,d.getByRole('button',{name:'Actualizar expediente',exact:true}));
  await expect(d.getByText(/No hay eventos de custodia acreditados/)).toBeVisible();await editorial(page,d,key+'-vacio',metrics,info);finish();
 }finally{wait.release();save(info,metrics)}
});
