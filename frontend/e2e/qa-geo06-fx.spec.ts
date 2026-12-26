import { expect, test, type Page, type Locator } from '@playwright/test';
import { CAMPOS_TEMA } from '../src/app/core/models/tema-visual.model';
import type { GeoFuente } from '../src/app/services/catalogo-geografico.service';

const api='http://localhost:5005';
const ok=(data:unknown)=>({success:true,data,message:'OK',errors:[]});
const pagina=(items:unknown[])=>({items,total:items.length,pagina:1,tamano:25});
const colores=Object.fromEntries(CAMPOS_TEMA.map(c=>[c.clave,'#0369a1']));
const publica={id:1,revision:'g1',nombreVisibleSistema:'SOLQARYN QA',nombreComercial:'SOLQARYN QA',
 razonSocial:'QA',descripcionSistema:'QA',mensajeLogin:'QA',copyright:'QA',moneda:'HNL',zonaHoraria:'America/Tegucigalpa',
 formatoFecha:'dd/MM/yyyy',mostrarCopyright:true,usarAnioAutomaticoCopyright:true,encabezadoActivo:true,piePaginaActivo:true};
const fuente:GeoFuente={id:10,proveedor:'Fixture QA',version:'1',documento:'Documento sintético',licencia:'Prueba interna',sha256:'a'.repeat(64),fechaRegistroUtc:'2026-12-25T00:00:00Z'};
async function sesion(page:Page,global:boolean,empresa=9){
 await page.addInitScript(({global,empresa})=>{
  const claims=global?{id:1,sesionPlataforma:'true'}:{id:2,empresaEntrada:empresa};
  localStorage.setItem('solqaryn_token','fixture.'+btoa(JSON.stringify(claims))+'.fixture');
  localStorage.setItem('solqaryn_user',global?'qa_global':'qa_empresa');
  localStorage.setItem('solqaryn_nombre_completo','Usuario QA');
  localStorage.setItem('solqaryn_rol','Administrador');
  localStorage.setItem('solqaryn_expira_en','2099-12-31T23:59:59Z');
  if(!global)localStorage.setItem('solqaryn_empresa_solicitada_id',String(empresa));
 },{global,empresa});
}
async function responder(page:Page,aceptar:boolean){
 const modal=page.locator('mat-dialog-container').filter({has:page.locator('app-alert-dialog')});
 await expect(modal).toHaveCount(1,{timeout:10000});await expect(modal).toBeVisible();
 const id=await modal.getAttribute('id');expect(id).toMatch(/^solqaryn-alerta-\d+$/);
 await modal.locator(aceptar?'button.app-alert__confirm':'button.app-alert__cancel').click();
 await expect(page.locator('#'+id)).toHaveCount(0,{timeout:10000});
}
async function geometria(page:Page,modal:Locator){
 for(const width of [320,360,375,390,412,414,430,480,768,1024,1280,1440,1920,2048,2400,2560]){
  await page.setViewportSize({width,height:900});
  await expect(modal).toBeVisible();
  const resultado=await modal.evaluate(el=>{
   const r=el.getBoundingClientRect();
   const content=el.querySelector('mat-dialog-content')!;
   const controles=[...el.querySelectorAll<HTMLElement>('button,input,select')].filter(x=>x.getClientRects().length);
   return {modal:r.left>=-1&&r.right<=window.innerWidth+1,contenido:content.scrollWidth<=content.clientWidth+2,
    controles:controles.every(x=>{const z=x.getBoundingClientRect();return z.left>=r.left-1&&z.right<=r.right+1;}),client:content.clientWidth,scroll:content.scrollWidth,fuera:controles.filter(x=>{const z=x.getBoundingClientRect();return z.left<r.left-1||z.right>r.right+1;}).map(x=>({tag:x.tagName,label:x.getAttribute("aria-label"),left:x.getBoundingClientRect().left,right:x.getBoundingClientRect().right}))};
  });
  expect(resultado.modal,`modal ${width}: ${JSON.stringify(resultado)}`).toBe(true);
  expect(resultado.contenido,`contenido ${width}: ${JSON.stringify(resultado)}`).toBe(true);
  expect(resultado.controles,`acciones ${width}: ${JSON.stringify(resultado)}`).toBe(true);
 }
}
async function base(page:Page,global:boolean,empresa=9){
 await sesion(page,global,empresa);
 await page.route(u=>u.origin===api, async route=>{
  const path=new URL(route.request().url()).pathname;
  if(path==='/auth/plataforma/capacidades')return route.fulfill({json:ok(['ConfiguracionPlataforma:Ver','ConfiguracionPlataforma:Crear','ConfiguracionPlataforma:Editar','ConfiguracionPlataforma:Activar','ConfiguracionPlataforma:Desactivar'])});
  if(path==='/empresa-configuracion/plataforma/capacidades')return route.fulfill({json:ok({ver:true,editar:true,crear:true,activar:true,desactivar:true})});
  if(path==='/empresa-configuracion/publica'||path==='/empresa-configuracion')return route.fulfill({json:ok(publica)});
  if(path==='/tema-visual'||path===`/tenant-context/${empresa}/tema`)return route.fulfill({json:ok(colores)});
  if(path==='/automatizaciones/configuracion')return route.fulfill({json:ok({diasBorradorVentaAlerta:2,diasBorradorCompraAlerta:7,diasCargaPendienteAlerta:7,diasMovimientoFinancieroPendienteAlerta:7,limiteSugerencias:20,limiteAutocompletado:10,mostrarRecordatoriosDashboard:true,versionReglas:'M12.1',revision:'a1'})});
  if(path===`/tenant-context/${empresa}`)return route.fulfill({json:ok({usuarioId:2,empresaId:empresa,rolId:1,rolNombre:'Administrador',esAdministrador:true,esRevisionPlataforma:false})});
  if(path===`/tenant-context/${empresa}/identidad`)return route.fulfill({json:ok({empresaId:empresa,nombre:'Empresa QA'})});
  if(path===`/permisos/mis-permisos/empresa/${empresa}`)return route.fulfill({json:ok({rol:'Administrador',esAdministrador:true,permisos:['Configuracion:Ver','Configuracion:Editar']})});
  if(path===`/empresa-configuracion/tenant/${empresa}/tienda-publicada`)return route.fulfill({json:ok({slug:'empresa-qa',publicada:false,slugAutorizado:true,slugHabilitado:false,slugPrivadoHabilitado:true,subdominioAutorizado:false,subdominioHabilitado:false,subdominioPrivadoHabilitado:false,dominioPropioAutorizado:false,dominioPropioHabilitado:false,dominioPropioPrivadoHabilitado:false,principal:'ninguna',principalConfigurada:'slug',estadoDominio:'pendiente',version:'qa-1'})});
  if(path==='/respaldos-empresa')return route.fulfill({json:ok({empresaId:empresa,contratado:true,operativo:false,limite:{copiasSemanales:1,retencionSemanas:2,maxBytes:104857600},agenda:{activa:false,diaUtc:1,horaUtc:10,version:'v1'},trabajos:[]})});
  if(path===`/empresa-configuracion/tenant/${empresa}`)return route.fulfill({json:ok({empresaId:empresa,version:1,nombre:'Empresa QA',moneda:empresa===9?'JPY':'HNL',monedaBase:{paisId:100,especificacionId:empresa, codigo:empresa===9?'JPY':'HNL',simbolo:empresa===9?'¥':'L',decimales:empresa===9?0:2,legado:false},zonaHoraria:'America/Tegucigalpa',impuestosJson:'{}',emisionJson:'{}',correoConfigurado:false,plantillasCorreo:[],identidadVisual:{tema:colores}})});
  return route.fulfill({json:ok({})});
 });
}


const monedas=[
 {regla:{id:41,monedaId:24,codigo:'JPY',nombre:'Unidad entera QA',simbolo:'¥',decimales:0,version:1,revision:1},activa:true},
 {regla:{id:42,monedaId:25,codigo:'HNL',nombre:'Unidad decimal QA',simbolo:'L',decimales:2,version:1,revision:1},activa:true}
];
const tasa={id:51,parTipoCambioId:4,origenEspecificacionId:41,codigoOrigen:'JPY',destinoEspecificacionId:42,codigoDestino:'HNL',fuenteId:10,version:1,destinoPorOrigen:'2.535',desdeUtc:'2026-12-26T00:00:00Z',hastaUtc:'2026-12-27T00:00:00Z',fechaRegistroUtc:'2026-12-26T00:00:00Z',publicadaUtc:null as string|null,retiradaUtc:null as string|null,revision:1};
test('GEO-06 plataforma: tasa exacta, vigencia, cancelación y geometría 16 anchos',async({page})=>{
 test.setTimeout(120000);await base(page,true);let writes=0,filas:typeof tasa[]=[];
 await page.route('**/geografia/**',async route=>{
  const req=route.request(),p=new URL(req.url()).pathname,m=req.method();
  if(p==='/geografia/monedas/plataforma'&&m==='GET')return route.fulfill({json:ok(pagina(monedas))});
  if(p==='/geografia/plataforma/fuentes')return route.fulfill({json:ok(pagina([fuente]))});
  if(p==='/geografia/tipos-cambio/plataforma'&&m==='GET')return route.fulfill({json:ok(pagina(filas))});
  if(p==='/geografia/tipos-cambio/plataforma'&&m==='POST'){
   expect(req.postDataJSON()).toEqual({origenEspecificacionId:41,destinoEspecificacionId:42,fuenteId:10,destinoPorOrigen:'2.535',desdeUtc:'2026-12-26T00:00:00.000Z',hastaUtc:'2026-12-27T00:00:00.000Z'});
   writes++;filas=[tasa];return route.fulfill({json:ok(tasa)});
  }
  if(p==='/geografia/tipos-cambio/plataforma/51/publicar'&&m==='PATCH'){
   expect(req.postDataJSON()).toEqual({revision:1});writes++;filas=[{...tasa,publicadaUtc:'2026-12-26T01:00:00Z',revision:2}];return route.fulfill({json:ok(filas[0])});
  }
  if(p==='/geografia/tipos-cambio/plataforma/51/retirar'&&m==='PATCH'){
   expect(req.postDataJSON()).toEqual({revision:2});writes++;filas=[{...filas[0],retiradaUtc:'2026-12-26T02:00:00Z',revision:3}];return route.fulfill({json:ok(filas[0])});
  }
  return route.fulfill({json:ok(pagina([]))});
 });
 await page.goto('/plataforma/configuracion');
 await page.getByRole('button',{name:'Tipos de cambio',exact:true}).click();
 const modal=page.getByRole('dialog',{name:'Tipos de cambio'});
 await expect(modal).toContainText('Sin tasas registradas');await geometria(page,modal);
 await modal.getByRole('button',{name:'Registrar tipo de cambio'}).click();
 await modal.getByRole('combobox',{name:'Moneda origen',exact:true}).selectOption({label:'JPY · Unidad entera QA'});
 const destino=modal.getByRole('combobox',{name:'Moneda destino',exact:true});
 await expect(destino.getByRole('option',{name:/JPY/})).toHaveJSProperty('disabled',true);
 await destino.selectOption({label:'HNL · Unidad decimal QA'});
 await modal.getByRole('combobox',{name:'Fuente verificable'}).selectOption({label:'Fixture QA · 1'});
 await modal.getByLabel('Tasa exacta').fill('2e3');
 const guardar=modal.getByRole('button',{name:'Guardar tipo de cambio'});await expect(guardar).toBeDisabled();
 await modal.getByLabel('Tasa exacta').fill('2.535');
 await modal.getByLabel('Desde UTC').fill('2026-12-26T00:00');
 await modal.getByLabel('Hasta UTC').fill('2026-12-27T00:00');
 await geometria(page,modal);await expect(guardar).toBeEnabled();
 await guardar.click();await responder(page,false);expect(writes).toBe(0);
 await expect(guardar).toBeEnabled();await guardar.click();await responder(page,true);
 await expect(page.getByRole('dialog').last()).toContainText('Catálogo actualizado');await responder(page,true);
 await expect(modal).toContainText('JPY → HNL · 2.535');expect(writes).toBe(1);
 await modal.getByRole('button',{name:'Publicar tasa'}).click();await responder(page,true);
 await expect(page.getByRole('dialog').last()).toContainText('Catálogo actualizado');await responder(page,true);
 await expect(modal).toContainText('Publicada');expect(writes).toBe(2);
 await modal.getByRole('button',{name:'Retirar tasa'}).click();await responder(page,true);
 await expect(page.getByRole('dialog').last()).toContainText('Catálogo actualizado');await responder(page,true);
 await expect(modal).toContainText('Retirada');expect(writes).toBe(3);
});
for(const empresa of [9,10])test(`GEO-06 empresa ${empresa}: cotización propia sin escrituras financieras`,async({page})=>{
 await base(page,false,empresa);let cotizaciones=0;const llamadasNoPermitidas:string[]=[];
 const propia=empresa===9?'JPY':'HNL',otra=empresa===9?'HNL':'JPY';
 await page.route('**/geografia/**',async route=>{
  const req=route.request(),p=new URL(req.url()).pathname,m=req.method();
  // Las dos tarjetas telefónicas empresariales cargan su catálogo permitido
  // al abrir Configuración, antes de abrir el modal de cotización.
  if(p==='/geografia/telefonia/vigentes'&&m==='GET')return route.fulfill({json:ok(pagina([]))});
  if(p==='/geografia/tipos-cambio/destinos'&&m==='GET')return route.fulfill({json:ok(pagina([{especificacionId:empresa===9?42:41,codigo:otra,nombre:'Destino QA',decimales:empresa===9?2:0}]))});
  if(p==='/geografia/tipos-cambio/cotizacion'&&m==='POST'){
   expect(req.postDataJSON()).toEqual({destinoEspecificacionId:empresa===9?42:41,importeOrigen:'3'});
   expect(new URL(req.url()).search).toBe('');cotizaciones++;
   return route.fulfill({json:ok({tasaId:51,origenEspecificacionId:empresa===9?41:42,codigoOrigen:propia,destinoEspecificacionId:empresa===9?42:41,codigoDestino:otra,fuenteId:10,fuenteProveedor:'Fixture QA',fuenteVersion:'1',tasa:empresa===9?'2.535':'2',fechaOperacionUtc:'2026-12-26T00:00:00Z',venceUtc:'2026-12-27T00:00:00Z',importeOrigen:'3',decimalesOrigen:empresa===9?0:2,importeDestino:empresa===9?'7.61':'6',decimalesDestino:empresa===9?2:0})});
  }
  llamadasNoPermitidas.push(m+' '+p);return route.fulfill({status:403,json:{success:false,message:'Fuera de ámbito'}});
 });
 await page.goto('/configuracion');await page.getByRole('button',{name:'Tipos de cambio',exact:true}).click();
 const modal=page.getByRole('dialog',{name:'Tipos de cambio'});
 await expect(modal).toContainText('No realiza cobros');await expect(modal.getByRole('button',{name:'Registrar tipo de cambio'})).toHaveCount(0);
 await modal.getByRole('combobox',{name:'Destino de cotización'}).selectOption({label:otra+' · Destino QA'});
 await modal.getByRole('textbox',{name:'Importe en moneda base'}).fill('3');
 await modal.getByRole('button',{name:'Consultar cotización'}).click();
 await expect(modal).toContainText(`3 ${propia} → ${empresa===9?'7.61':'6'} ${otra}`);
 await expect(modal).toContainText('Fixture QA');expect(cotizaciones).toBe(1);expect(llamadasNoPermitidas).toEqual([]);
 await modal.getByRole('textbox',{name:'Importe en moneda base'}).fill('4');
 await expect(modal).not.toContainText('Fixture QA');expect(cotizaciones).toBe(1);
});
