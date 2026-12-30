import { test, expect, type Page, type Locator, type TestInfo } from '@playwright/test';
import { writeFileSync } from 'node:fs';
import { CAMPOS_TEMA } from '../src/app/core/models/tema-visual.model';
import { RESPONSIVE_VIEWPORTS } from '../src/app/testing/qa-responsive-catalog';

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
async function geometry(page:Page,scope:Locator,name:string,metrics:Metric[],info:TestInfo){
 for(const {width,height} of RESPONSIVE_VIEWPORTS){
  await page.setViewportSize({width,height});
  await expect(scope).toBeVisible();
  const result=await scope.evaluate((el,w)=>{
   const vp=document.documentElement.clientWidth,r=el.getBoundingClientRect();
   const visible=(x:HTMLElement)=>{const b=x.getBoundingClientRect(),s=getComputedStyle(x);return b.width>0&&b.height>0&&s.display!=='none'&&s.visibility!=='hidden';};
   const scrollParent=(x:HTMLElement)=>{let p=x.parentElement;while(p&&p!==el.parentElement){const s=getComputedStyle(p);if(['auto','scroll'].includes(s.overflowX)&&p.scrollWidth>p.clientWidth+2)return p;p=p.parentElement;}return null;};
   const controls=Array.from(el.querySelectorAll<HTMLElement>('button,a,input,select,textarea,[role="button"],[role="switch"]')).filter(visible);
   const outside=controls.flatMap(x=>{
     const b=x.getBoundingClientRect(),sc=scrollParent(x);if(sc){const sb=sc.getBoundingClientRect();if(sb.left>=-2&&sb.right<=vp+2)return[];}
     return b.left<-2||b.right>vp+2||b.left<r.left-2||b.right>r.right+2?[{label:x.getAttribute('aria-label')||x.tagName,left:Math.round(b.left),right:Math.round(b.right)}]:[];
   });
   const targets=w<=768?controls.flatMap(x=>{
     if(!['BUTTON','A'].includes(x.tagName)||x.matches(':disabled')||x.getAttribute('aria-disabled')==='true')return[];
     const bound=(x.querySelector<HTMLElement>('.mat-mdc-button-touch-target')??x).getBoundingClientRect();
     return bound.width<36||bound.height<36?[{label:x.getAttribute('aria-label')||x.tagName,width:bound.width,height:bound.height}]:[];
   }):[];
   const critical=Array.from(el.querySelectorAll<HTMLElement>('[role="alert"],[role="status"],h1,h2,h3,.vacio,.error')).filter(visible);
   const clipped=critical.flatMap(x=>{const s=getComputedStyle(x);return x.scrollWidth>x.clientWidth+2&&(['hidden','clip'].includes(s.overflowX)||s.textOverflow==='ellipsis')?[{text:(x.textContent||'').slice(0,80),sw:x.scrollWidth,cw:x.clientWidth}]:[];});
   const body=document.body;const rootOverflow=Math.max(document.documentElement.scrollWidth,body?.scrollWidth??0)-vp;
   const content=el.querySelector<HTMLElement>('mat-dialog-content');
   const contentOverflow=content?content.scrollWidth-content.clientWidth:0;
   return {viewport:vp,bounds:r.left>=-2&&r.right<=vp+2,rootOverflow,contentOverflow,outside,targets,clipped};
  },width);
  metrics.push({case:name,width,result});
  expect.soft(result.bounds,`${name} ${width} bounds`).toBe(true);
  expect.soft(result.rootOverflow,`${name} ${width} root`).toBeLessThanOrEqual(2);
  expect.soft(result.contentOverflow,`${name} ${width} content`).toBeLessThanOrEqual(2);
  expect.soft(result.outside,`${name} ${width} fuera`).toEqual([]);
  expect.soft(result.targets,`${name} ${width} táctil`).toEqual([]);
  expect.soft(result.clipped,`${name} ${width} recorte`).toEqual([]);
  if(width===320||width===1280)await scope.screenshot({path:info.outputPath(name+'-'+width+'.png')});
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
 await tabTo(scope.page(),target);
 await scope.page().keyboard.press('Enter');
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
 console.log('AUD02_CATALOG_TRIGGER',JSON.stringify(probe));
 expect(probe.inside,'el botón puede alcanzarse con desplazamiento normal').toBe(true);
 expect(probe.uncovered,'el botón no está cubierto').toBe(true);
 await target.click({timeout:10000});
}
function save(info:TestInfo,metrics:Metric[]){writeFileSync(info.outputPath('geometry.json'),JSON.stringify(metrics,null,2));}

test('AUD02 plataforma: carga, error, reintento y tabla en 16 anchos',async({page},info)=>{
 test.setTimeout(180000);let mode:'empty'|'hold'|'data'='empty';const wait=espera(),metrics:Metric[]=[];
 const finish=await entorno(page,true,async path=>{
  if(path==='/roles/plataforma'){
    if(mode==='hold'){await wait.pending;return fail;}
    return success(mode==='data'?[{id:8,nombre:'Rol sintético con nombre extendido para verificar lectura y acciones',descripcion:'Descripción larga QA sin datos de negocio',cantidadUsuarios:0,cantidadPermisos:1,activo:true,esSistema:false,esAdministrador:false}]:[]);
  }return null;
 });
 try{
  await page.goto('/plataforma');await expect(page.getByRole('button',{name:'Roles y permisos',exact:true})).toBeEnabled();
  mode='hold';await page.getByRole('button',{name:'Roles y permisos',exact:true}).click();const d=await modal(page);
  await expect(d.getByText('Cargando información de plataforma')).toBeVisible();await geometry(page,d,'plataforma-carga',metrics,info);
  wait.release();await afterError(page,d.getByRole('alert').first());
  await geometry(page,d,'plataforma-error',metrics,info);
  mode='data';await keyboard(d,d.getByRole('button',{name:'Reintentar consulta de plataforma',exact:true}));
  await expect(d.getByText('Rol sintético con nombre extendido para verificar lectura y acciones')).toBeVisible();
  await geometry(page,d,'plataforma-recuperacion',metrics,info);finish();
 }finally{wait.release();save(info,metrics)}
});

const catalogos=[
 {id:'documentos',button:'Catálogo documental',path:'/geografia/documentos/plataforma',retry:'Buscar reglas',empty:'Sin reglas para estos filtros.'},
 {id:'telefonia',button:'Reglas telefónicas',path:'/geografia/telefonia/plataforma',retry:'Buscar',empty:'No hay reglas con estos filtros.'},
 {id:'monedas',button:'Catálogo monetario',path:'/geografia/monedas/plataforma',retry:'Buscar',empty:'Sin especificaciones.'},
 {id:'fiscal',button:'Perfiles fiscales regionales',path:'/geografia/perfiles-fiscales/plataforma',retry:'Actualizar perfiles',empty:'No hay perfiles registrados.'},
 {id:'fx',button:'Tipos de cambio',path:'/geografia/tipos-cambio/plataforma',retry:'Actualizar tasas',empty:'Sin tasas registradas.'}
];
for(const c of catalogos)test(`AUD02 catálogo ${c.id}: carga, error y vacío en 16 anchos`,async({page},info)=>{
 test.setTimeout(180000);let mode:'hold'|'empty'='empty';const wait=espera(),metrics:Metric[]=[];
 const finish=await entorno(page,true,async path=>{if(path===c.path){if(mode==='hold'){await wait.pending;return fail;}return success(pag([]));}return null;});
 try{
  await page.goto('/plataforma/configuracion');await expect(page.getByRole('heading',{name:'Verificación de contactos',exact:true})).toBeVisible();mode='hold';await abrirCatalogoVisible(page,page.getByRole('button',{name:c.button,exact:true}));const d=await modal(page);
  await expect(d.getByText('Procesando…',{exact:true})).toBeVisible();await geometry(page,d,c.id+'-carga',metrics,info);
  wait.release();await afterError(page,d.getByRole('alert').first());
  await geometry(page,d,c.id+'-error',metrics,info);
  mode='empty';await keyboard(d,d.getByRole('button',{name:c.retry,exact:true}));
  await expect(d.getByText(c.empty,{exact:true})).toBeVisible();await geometry(page,d,c.id+'-vacio',metrics,info);finish();
 }finally{wait.release();save(info,metrics)}
});

test('AUD02 búsqueda geográfica: carga, error y ausencia confirmada',async({page},info)=>{
 test.setTimeout(180000);let mode:'hold'|'empty'='empty';const wait=espera(),metrics:Metric[]=[];
 const finish=await entorno(page,true,async path=>{
  if(path==='/geografia/plataforma/paises')return success(pag([]));
  if(path==='/geografia/plataforma/fuentes'){if(mode==='hold'){await wait.pending;return fail;}return success(pag([]));}
  return null;
 });
 try{
  await page.goto('/plataforma/configuracion');await abrirCatalogoVisible(page,page.getByRole('button',{name:'Abrir catálogo geográfico',exact:true}));const d=await modal(page);
  mode='hold';await d.getByRole('button',{name:'Crear registro geográfico',exact:true}).click();
  await expect(d.getByText('Consultando referencias…',{exact:true})).toBeVisible();await geometry(page,d,'geo-carga',metrics,info);
  wait.release();await afterError(page,d.getByText('No se pudo consultar la referencia. Reintenta la búsqueda.',{exact:true}));
  await geometry(page,d,'geo-error',metrics,info);
  mode='empty';await keyboard(d,d.getByRole('button',{name:'Buscar referencias para el formulario',exact:true}));
  await expect(d.getByText('No hay fuentes para la búsqueda.',{exact:true})).toBeVisible();await geometry(page,d,'geo-vacio',metrics,info);finish();
 }finally{wait.release();save(info,metrics)}
});

test('AUD02 activos: carga, error y recuperación de listado patrimonial',async({page},info)=>{
 test.setTimeout(180000);let mode:'hold'|'empty'='hold';const wait=espera(),metrics:Metric[]=[];
 const finish=await entorno(page,false,async path=>{if(path===`/empresas/${empresa}/activos-fijos`){if(mode==='hold'){await wait.pending;return fail;}return success(p100([]));}return null});
 try{
  await page.goto('/activos-fijos');const d=page.locator('main.patrimonio');await expect(d.getByText('Cargando registros…',{exact:true})).toBeVisible();
  await geometry(page,d,'activo-carga',metrics,info);wait.release();await expect(d.getByRole('alert')).toBeVisible();await geometry(page,d,'activo-error',metrics,info);
  mode='empty';await keyboard(d,d.getByRole('button',{name:'Actualizar listado',exact:true}));
  await expect(d.getByText('No hay activos registrados para esta consulta.',{exact:true})).toBeVisible();await geometry(page,d,'activo-vacio',metrics,info);finish();
 }finally{wait.release();save(info,metrics)}
});

for(const serie of [false,true])test(`AUD02 expediente ${serie?'serie':'lote'}: carga, error y vacío confirmado`,async({page},info)=>{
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
  await expect(d.getByText('Consultando eventos acreditados…',{exact:true})).toBeVisible();await geometry(page,d,key+'-carga',metrics,info);
  wait.release();await expect(d.getByRole('alert')).toBeVisible();await geometry(page,d,key+'-error',metrics,info);
  mode='empty';await keyboard(d,d.getByRole('button',{name:'Actualizar expediente',exact:true}));
  await expect(d.getByText(/No hay eventos de custodia acreditados/)).toBeVisible();await geometry(page,d,key+'-vacio',metrics,info);finish();
 }finally{wait.release();save(info,metrics)}
});

/** Native browser zoom: X11 keyboard events reach browser chrome, not page emulation. */
async function nativeZoom(page:Page,steps:number,info:TestInfo,name:string){
 await page.bringToFront();
 const before=await page.evaluate(()=>({dpr:devicePixelRatio,w:innerWidth,h:innerHeight,outerW:outerWidth,outerH:outerHeight}));
 const {execFileSync}=await import('node:child_process');
 execFileSync('python3',['../.github/qa/aud02-native-zoom.py',String(steps)],{stdio:'inherit'});
 await expect.poll(()=>page.evaluate(dpr=>devicePixelRatio/dpr,before.dpr),{timeout:12000}).toBeCloseTo(2,2);
 const after=await page.evaluate(()=>({dpr:devicePixelRatio,w:innerWidth,h:innerHeight,outerW:outerWidth,outerH:outerHeight}));
 console.log('AUD02_NATIVE_ZOOM',JSON.stringify({before,after}));
 expect(after.w).toBeLessThanOrEqual(Math.ceil(before.w/2)+2);
 expect(after.w).toBeGreaterThanOrEqual(Math.floor(before.w/2)-2);
 expect(after.outerW).toBe(before.outerW);
 expect(after.outerH).toBe(before.outerH);
 writeFileSync(info.outputPath(name+'-zoom.json'),JSON.stringify({method:'X11 native browser keyboard Ctrl+plus',before,after},null,2));
 await page.screenshot({path:info.outputPath(name+'-zoom-200.png')});
}
async function tabTo(page:Page,target:Locator,max=150,reverse=false){
 await expect(target).toBeEnabled();
 for(let i=0;i<max;i++){
  await page.keyboard.press(reverse?'Shift+Tab':'Tab');
  if(await target.count()!==1)throw Error('Control de teclado dejó de estar disponible');
  if(await target.evaluate(x=>document.activeElement===x,undefined,{timeout:2000})){
   await expect(target).toBeFocused();
   // Native Tab can initiate the browser's smooth focus-scroll. Observe the
   // settled result without changing scroll position or forcing focus.
   let diagnostic:unknown;
   const medir=async()=>target.evaluate(x=>{
    const b=x.getBoundingClientRect(),hit=document.elementFromPoint(b.left+b.width/2,b.top+b.height/2);
    return {checks:{focused:document.activeElement===x,visible:x.matches(':focus-visible')||x.classList.contains('cdk-keyboard-focused'),uncovered:!!hit&&(hit===x||x.contains(hit)),inViewport:b.left>=-1&&b.top>=-1&&b.right<=innerWidth+1&&b.bottom<=innerHeight+1},rect:{left:b.left,right:b.right,top:b.top,bottom:b.bottom},viewport:{w:innerWidth,h:innerHeight},scrollY,hit:hit?{tag:hit.tagName,classes:String(hit.className),label:hit.getAttribute('aria-label')}:null};
   });
   try{
    await expect.poll(async()=>{const p=await medir();diagnostic=p;return p.checks;},{timeout:2500,intervals:[50,100,200,300]}).toEqual({focused:true,visible:true,uncovered:true,inViewport:true});
   }finally{console.log('AUD02_FOCUS_SETTLED',JSON.stringify(diagnostic));}
   return;
  }
 }
 throw Error('No se alcanzó el control mediante Tab/Shift+Tab');
}
async function reverseCycle(page:Page,target:Locator){
 await page.keyboard.press('Tab');expect(await target.evaluate(x=>document.activeElement!==x)).toBe(true);
 await tabTo(page,target,1,true);
}

async function retornoVisible(target:Locator,info:TestInfo,name:string){
 await expect(target).toBeFocused();
 const medir=()=>target.evaluate(x=>{const b=x.getBoundingClientRect(),hit=document.elementFromPoint(b.left+b.width/2,b.top+b.height/2);return {focused:document.activeElement===x,visible:x.matches(':focus-visible')||x.classList.contains('cdk-keyboard-focused'),uncovered:!!hit&&(hit===x||x.contains(hit)),inViewport:b.left>=-1&&b.top>=-1&&b.right<=innerWidth+1&&b.bottom<=innerHeight+1};});
 await expect.poll(medir,{timeout:2500,intervals:[50,100,200,300]}).toEqual({focused:true,visible:true,uncovered:true,inViewport:true});
 await target.screenshot({path:info.outputPath(name+'-focus-retorno.png')});
 console.log('AUD02_CATALOG_FOCUS_RESTORED',name);
}

if(process.env.QA_AUD02_NATIVE==='1'){
test('AUD02 native zoom 200: roles, reintento y retorno de foco',async({page},info)=>{
 test.setTimeout(180000);let mode:'empty'|'error'|'data'='empty';
 const finish=await entorno(page,true,async path=>{
  if(path!=='/roles/plataforma')return null;
  if(mode==='error')return fail;
  return success(mode==='data'?[{id:8,nombre:'Rol sintético con nombre extendido para verificar lectura y acciones',descripcion:'Descripción extensa sin datos de negocio',cantidadUsuarios:0,cantidadPermisos:1,activo:true,esSistema:false,esAdministrador:false}]:[]);
 });
 await page.goto('/plataforma');
 const trigger=page.getByRole('button',{name:'Roles y permisos',exact:true});
 await expect(trigger).toBeEnabled();await nativeZoom(page,5,info,'roles');
 await tabTo(page,trigger);mode='error';await page.keyboard.press('Enter');
 const d=await modal(page);await afterError(page,d.getByRole('alert').first());
 const retry=d.getByRole('button',{name:'Reintentar consulta de plataforma',exact:true});
 await tabTo(page,retry);await reverseCycle(page,retry);
 await d.screenshot({path:info.outputPath('roles-focus-retry.png')});
 mode='data';await page.keyboard.press('Enter');
 await expect(d.getByText('Rol sintético con nombre extendido para verificar lectura y acciones')).toBeVisible();
 // Institutional modal intentionally does not discard/close when pressing Escape.
 await page.keyboard.press('Escape');await expect(d).toBeVisible();
 const cerrar=d.getByRole('button',{name:'Cerrar',exact:true});await tabTo(page,cerrar);await reverseCycle(page,cerrar);
 await d.screenshot({path:info.outputPath('roles-focus-cerrar.png')});
 await page.keyboard.press('Enter');await expect(d).toBeHidden();await expect(trigger).toBeFocused();finish();
});
test('AUD02 native zoom 200: editor geográfico largo, búsqueda y cancelación',async({page},info)=>{
 test.setTimeout(180000);let error=false;
 const finish=await entorno(page,true,async path=>{
  if(path==='/geografia/plataforma/paises')return success(pag([]));
  if(path==='/geografia/plataforma/fuentes')return error?fail:success(pag([]));
  return null;
 });
 await page.goto('/plataforma/configuracion');
 const trigger=page.getByRole('button',{name:'Abrir catálogo geográfico',exact:true});
 await expect(trigger).toBeEnabled();await expect(page.getByRole('heading',{name:'Verificación de contactos',exact:true})).toBeVisible();await expect(page.locator('app-alert-dialog')).toHaveCount(0);await nativeZoom(page,5,info,'editor-geo');
 await tabTo(page,trigger);await page.keyboard.press('Enter');const d=await modal(page);
 const crear=d.getByRole('button',{name:'Crear registro geográfico',exact:true});
 await tabTo(page,crear);error=true;await page.keyboard.press('Enter');
 const editor=d.getByRole('region',{name:'Editor de catálogo geográfico'});
 await expect(editor).toBeVisible();
 await afterError(page,d.getByText('No se pudo consultar la referencia. Reintenta la búsqueda.',{exact:true}));
 const retry=d.getByRole('button',{name:'Buscar referencias para el formulario',exact:true});
 await tabTo(page,retry);await reverseCycle(page,retry);
 await d.screenshot({path:info.outputPath('geografico-focus-retry.png')});
 error=false;await page.keyboard.press('Enter');
 await expect(d.getByText('No hay fuentes para la búsqueda.',{exact:true})).toBeVisible();
 // This component's explicit keydown handler routes Escape to cerrar(),
 // so test explicit editor cancellation first, then Escape on the clean catalog.
 const cancelar=d.getByRole('button',{name:'Cancelar cambios del catálogo',exact:true});
 await tabTo(page,cancelar);await reverseCycle(page,cancelar);
 await d.screenshot({path:info.outputPath('geografico-focus-cancelar.png')});
 await page.keyboard.press('Enter');await expect(editor).toBeHidden();
 const cerrar=d.getByRole('button',{name:'Cerrar catálogo geográfico',exact:true});await tabTo(page,cerrar);
 await d.screenshot({path:info.outputPath('geografico-focus-cerrar.png')});
 // A keyboard-focused Material tooltip owns its own Escape dismissal.
 // Allow only that observed overlay to consume the first Escape, otherwise
 // the component's clean catalog must close directly.
 const tips=page.locator('mat-tooltip-component');
 const tooltipCount=async()=>tips.evaluateAll(xs=>xs.filter(x=>{const r=x.getBoundingClientRect();return r.width>0&&r.height>0&&getComputedStyle(x).visibility!=='hidden'}).length);
 const hadTooltip=await tooltipCount();
 console.log('AUD02_ESCAPE_BEFORE',JSON.stringify({tooltip:hadTooltip,focus:await cerrar.evaluate(x=>document.activeElement===x),overlays:await page.locator('.cdk-overlay-pane').count()}));
 await page.keyboard.press('Escape');
 await expect.poll(async()=>!await d.isVisible()||hadTooltip>0&&await tooltipCount()===0,{timeout:2500}).toBe(true);
 if(await d.isVisible()){
   expect(hadTooltip,'Escape sólo puede ser consumido por tooltip visible').toBeGreaterThan(0);
   await expect.poll(tooltipCount,{timeout:2500}).toBe(0);
   await expect(cerrar).toBeFocused();
   await page.keyboard.press('Escape');
 }
 await expect(d).toBeHidden();await retornoVisible(trigger,info,'geografico');finish();
});

test('AUD02 native zoom 200: retorno de catálogo empresarial sin autoridad global',async({page},info)=>{
 test.setTimeout(120000);let lecturas=0,globales=0;
 const finish=await entorno(page,false,async path=>{
  if(path.startsWith('/geografia/plataforma/')){globales++;return {status:403,json:{success:false,message:'Ámbito denegado',errors:[]}};}
  if(path==='/geografia/paises'){lecturas++;return success(pag([]));}
  return null;
 });
 await page.goto('/configuracion');const trigger=page.getByRole('button',{name:'Abrir catálogo geográfico',exact:true});
 await expect(trigger).toBeEnabled();await expect(page.locator('app-alert-dialog')).toHaveCount(0);
 await nativeZoom(page,5,info,'geografico-empresa');
 await tabTo(page,trigger);await page.keyboard.press('Enter');const d=await modal(page);
 await expect(d.getByRole('button',{name:'Crear registro geográfico',exact:true})).toHaveCount(0);
 const close=d.getByRole('button',{name:'Cerrar catálogo geográfico',exact:true});await tabTo(page,close);
 await page.keyboard.press('Enter');await expect(d).toBeHidden();await retornoVisible(trigger,info,'geografico-empresa');
 expect(lecturas).toBeGreaterThan(0);expect(globales).toBe(0);finish();
});
}
