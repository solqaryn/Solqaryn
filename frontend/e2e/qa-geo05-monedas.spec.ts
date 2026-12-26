import { expect, test, type Page, type Locator } from '@playwright/test';
import { CAMPOS_TEMA } from '../src/app/core/models/tema-visual.model';
import type { GeoPais, GeoPaisPlataforma, GeoReferenciaPlataforma, GeoFuente } from '../src/app/services/catalogo-geografico.service';

const api='http://localhost:5005';
const ok=(data:unknown)=>({success:true,data,message:'OK',errors:[]});
const pagina=(items:unknown[])=>({items,total:items.length,pagina:1,tamano:25});
const colores=Object.fromEntries(CAMPOS_TEMA.map(c=>[c.clave,'#0369a1']));
const publica={id:1,revision:'g1',nombreVisibleSistema:'SOLQARYN QA',nombreComercial:'SOLQARYN QA',
 razonSocial:'QA',descripcionSistema:'QA',mensajeLogin:'QA',copyright:'QA',moneda:'HNL',zonaHoraria:'America/Tegucigalpa',
 formatoFecha:'dd/MM/yyyy',mostrarCopyright:true,usarAnioAutomaticoCopyright:true,encabezadoActivo:true,piePaginaActivo:true};
const fuente:GeoFuente={id:10,proveedor:'Fixture QA',version:'1',documento:'Documento sintético',licencia:'Prueba interna',sha256:'a'.repeat(64),fechaRegistroUtc:'2026-12-25T00:00:00Z'};
const refs:Record<string,GeoReferenciaPlataforma>={
 Region:{id:21,codigo:'029',nombre:'Región de prueba',activo:true,revision:1,fuenteId:10},
 Prefijo:{id:22,codigo:'1',nombre:'1',activo:true,revision:1,fuenteId:10},
 Idioma:{id:23,codigo:'en',nombre:'Inglés',activo:true,revision:1,fuenteId:10},
 Moneda:{id:24,codigo:'USD',nombre:'Dólar de prueba',activo:true,revision:1,fuenteId:10},
 ZonaHoraria:{id:25,codigo:'America/New_York',nombre:'America/New_York',activo:true,revision:1,fuenteId:10}
};
const ref=(tipo:string)=>({id:refs[tipo].id,codigo:refs[tipo].codigo,nombre:refs[tipo].nombre});
const inicial:GeoPais={id:100,isoAlfa2:'US',isoAlfa3:'USA',nombre:'País inicial QA',region:ref('Region'),prefijos:[ref('Prefijo')],idiomas:[ref('Idioma')],monedas:[ref('Moneda')],zonasHorarias:[ref('ZonaHoraria')]};
function admin(pais:GeoPais,revision=1,activo=true):GeoPaisPlataforma{
 return {pais,activo,revision,fuenteId:10,prefijos:[{referenciaId:22,fuenteId:10}],idiomas:[{referenciaId:23,fuenteId:10}],monedas:[{referenciaId:24,fuenteId:10}],zonasHorarias:[{referenciaId:25,fuenteId:10}]};
}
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


const regla={id:41,monedaId:24,codigo:'JPY',nombre:'Moneda QA',simbolo:'¥',decimales:0,version:1,revision:1};
const activa={regla,activa:true,fuenteId:10,fechaRegistroUtc:'2026-12-26T00:00:00Z'};
test('GEO-05 plataforma: moneda versionada, cancelación y geometría 16 anchos',async({page})=>{
 test.setTimeout(120000);await base(page,true);let writes=0,filas=[activa];
 await page.route('**/geografia/**',async route=>{
  const req=route.request(),p=new URL(req.url()).pathname,m=req.method();
  if(p==='/geografia/monedas/plataforma'&&m==='GET')return route.fulfill({json:ok(pagina(filas))});
  if(p.includes('/referencias/Moneda'))return route.fulfill({json:ok(pagina([refs.Moneda]))});
  if(p==='/geografia/plataforma/fuentes')return route.fulfill({json:ok(pagina([fuente]))});
  if(p==='/geografia/monedas/plataforma'&&m==='POST'){
   expect(req.postDataJSON()).toEqual({monedaId:24,fuenteId:10,simbolo:'$',decimales:2});writes++;
   const nueva={...activa,activa:false,regla:{...regla,id:42,simbolo:'$',decimales:2,version:2}};filas=[...filas,nueva];return route.fulfill({json:ok(nueva)});
  }
  return route.fulfill({json:ok(pagina([]))});
 });
 await page.goto('/plataforma/configuracion');await page.getByRole('button',{name:'Catálogo monetario',exact:true}).click();
 const modal=page.getByRole('dialog',{name:'Catálogo monetario'});await expect(modal).toContainText('JPY · ¥ · 0 decimales');
 await geometria(page,modal);
 await modal.getByRole('button',{name:'Registrar versión monetaria'}).click();
 await modal.getByRole('combobox',{name:'Moneda ISO',exact:true}).selectOption({label:'USD · Dólar de prueba'});
 await modal.getByRole('combobox',{name:'Fuente verificada',exact:true}).selectOption({label:'Fixture QA · 1'});
 await modal.getByLabel('Símbolo',{exact:true}).fill('$');await modal.getByLabel('Decimales',{exact:true}).fill('2');
 await geometria(page,modal);
 const guardar=modal.getByRole('button',{name:'Guardar especificación monetaria'});
 await guardar.click();await responder(page,false);expect(writes).toBe(0);
 await expect(guardar).toBeEnabled();await guardar.click();await responder(page,true);
 await expect(page.getByRole('dialog').last()).toContainText('Catálogo actualizado');await responder(page,true);
 await expect(modal).toContainText('v2');expect(writes).toBe(1);
});
for(const empresa of [9,10])test(`GEO-05 empresa ${empresa}: catálogo mínimo, lectura actual y elección explícita`,async({page})=>{
 await base(page,false,empresa);let globales=0,lecturas=0;
 const propia={...regla,id:empresa,codigo:empresa===9?'JPY':'HNL',simbolo:empresa===9?'¥':'L',decimales:empresa===9?0:2};
 await page.route('**/geografia/**',async route=>{
  const p=new URL(route.request().url()).pathname;
  if(p==='/geografia/paises')return route.fulfill({json:ok(pagina([inicial]))});
  if(p==='/geografia/monedas/vigentes'){lecturas++;expect(new URL(route.request().url()).searchParams.get('paisId')).toBe('100');return route.fulfill({json:ok(pagina([propia,{...regla,id:99,codigo:'BHD',decimales:3}]))});}
  if(p.includes('/vigentes'))return route.fulfill({json:ok(pagina([]))});
  globales++;return route.fulfill({status:403,json:{success:false,message:'Fuera de ámbito'}});
 });
 await page.goto('/configuracion');
 await expect(page.getByRole('button',{name:'Catálogo monetario',exact:true})).toHaveCount(0);
 const selector=page.locator('app-moneda-selector').first();await expect(selector).toContainText('Actual: '+propia.codigo);
 await selector.getByRole('button',{name:'Seleccionar moneda del catálogo'}).click();
 await selector.getByRole('combobox',{name:'País de la moneda'}).selectOption('100');
 const monedas=selector.getByRole('combobox',{name:'Moneda vigente'});
 const noOperativa=monedas.getByRole('option',{name:/BHD/});
 await expect(noOperativa).toHaveJSProperty('disabled',true);
 await expect(noOperativa).toHaveAttribute('disabled','');await expect(monedas).toHaveValue('');
 await monedas.selectOption(String(empresa));expect(lecturas).toBeGreaterThan(0);expect(globales).toBe(0);
 await selector.getByRole('button',{name:'Cancelar selección monetaria'}).click();
 await expect(monedas).toHaveCount(0);await expect(selector).toContainText('Actual: '+propia.codigo);
});
