import { expect, test, type Page, type Locator } from '@playwright/test';
import { CAMPOS_TEMA } from '../src/app/core/models/tema-visual.model';
import type { GeoPais, GeoPaisGuardar, GeoPaisPlataforma, GeoReferenciaPlataforma, GeoFuente } from '../src/app/services/catalogo-geografico.service';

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
 const modal=page.getByRole('dialog').last();await expect(modal).toBeVisible();
 await modal.locator(aceptar?'button.app-alert__confirm':'button.app-alert__cancel').click();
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
  if(path===`/permisos/mis-permisos/empresa/${empresa}`)return route.fulfill({json:ok({rol:'Administrador',esAdministrador:true,permisos:['Configuracion:Ver']})});
  if(path===`/empresa-configuracion/tenant/${empresa}/tienda-publicada`)return route.fulfill({json:ok({slug:'empresa-qa',publicada:false,slugAutorizado:true,slugHabilitado:false,slugPrivadoHabilitado:true,subdominioAutorizado:false,subdominioHabilitado:false,subdominioPrivadoHabilitado:false,dominioPropioAutorizado:false,dominioPropioHabilitado:false,dominioPropioPrivadoHabilitado:false,principal:'ninguna',principalConfigurada:'slug',estadoDominio:'pendiente',version:'qa-1'})});
  if(path==='/respaldos-empresa')return route.fulfill({json:ok({empresaId:empresa,contratado:true,operativo:false,limite:{copiasSemanales:1,retencionSemanas:2,maxBytes:104857600},agenda:{activa:false,diaUtc:1,horaUtc:10,version:'v1'},trabajos:[]})});
  if(path===`/empresa-configuracion/tenant/${empresa}`)return route.fulfill({json:ok({empresaId:empresa,version:1,nombre:'Empresa QA',moneda:'HNL',zonaHoraria:'America/Tegucigalpa',impuestosJson:'{}',emisionJson:'{}',correoConfigurado:false,plantillasCorreo:[],identidadVisual:{tema:colores}})});
  return route.fulfill({json:ok({})});
 });
}
test('GEO-01 plataforma: alta, edición, baja cancelada, confirmación única y 16 anchos',async({page})=>{
 test.setTimeout(120_000);
 await base(page,true);let registros=[admin(inicial)],escrituras=0,consultasTenant=0;
 await page.route('**/geografia/**',async route=>{
  const req=route.request(),url=new URL(req.url()),p=url.pathname,m=req.method();
  if(p==='/geografia/paises'){consultasTenant++;return route.fulfill({status:403,json:{success:false,message:'Ámbito no permitido'}});}
  if(p==='/geografia/plataforma/fuentes')return route.fulfill({json:ok(pagina([fuente]))});
  if(p.startsWith('/geografia/plataforma/referencias/'))return route.fulfill({json:ok(pagina([refs[p.split('/').at(-1)!]]))});
  if(p==='/geografia/plataforma/paises'&&m==='GET')return route.fulfill({json:ok(pagina(registros))});
  if(p==='/geografia/plataforma/paises'&&m==='POST'){
   const dto=req.postDataJSON() as GeoPaisGuardar;escrituras++;
   expect(dto).toMatchObject({isoAlfa2:'CA',isoAlfa3:'CAN',nombre:'País nuevo QA',regionId:21,fuenteId:10,prefijos:[{referenciaId:22,fuenteId:10}],idiomas:[{referenciaId:23,fuenteId:10}],monedas:[{referenciaId:24,fuenteId:10}],zonasHorarias:[{referenciaId:25,fuenteId:10}],revision:null});
   const r=admin({...inicial,id:101,isoAlfa2:dto.isoAlfa2,isoAlfa3:dto.isoAlfa3,nombre:dto.nombre});registros.push(r);
   return route.fulfill({json:ok(r)});
  }
  if(p==='/geografia/plataforma/paises/101'&&m==='PUT'){
   const dto=req.postDataJSON() as GeoPaisGuardar;escrituras++;expect(dto.revision).toBe(1);expect(dto.nombre).toBe('País editado QA');
   const r=admin({...registros[1].pais,nombre:dto.nombre},2);registros[1]=r;return route.fulfill({json:ok(r)});
  }
  if(p==='/geografia/plataforma/paises/101/desactivar'&&m==='PATCH'){
   escrituras++;expect(req.postDataJSON()).toEqual({revision:2});registros[1]=admin(registros[1].pais,3,false);return route.fulfill({json:ok(registros[1])});
  }
  return route.fulfill({status:400,json:{success:false,message:'Petición inesperada'}});
 });
 await page.goto('/plataforma/configuracion');
 await page.getByRole('button',{name:'Abrir catálogo geográfico'}).click();
 const modal=page.getByRole('dialog',{name:'Catálogo geográfico'});
 await expect(modal).toContainText('País inicial QA');await geometria(page,modal);
 await modal.getByRole('button',{name:'Crear registro geográfico'}).click();
 await modal.getByLabel('ISO alfa-2',{exact:true}).fill('CA');await modal.getByLabel('ISO alfa-3',{exact:true}).fill('CAN');
 await modal.getByLabel('Nombre del país',{exact:true}).fill('País nuevo QA');
 await modal.getByRole('button',{name:'Elegir fuente Fixture QA 1'}).click();
 for(const [tipo,r] of Object.entries(refs)){await modal.getByRole('combobox',{name:'Catálogo',exact:true}).selectOption(tipo);await modal.getByRole('button',{name:`Seleccionar ${r.codigo}`,exact:true}).click();}
 await expect(modal.getByRole('button',{name:'Guardar registro geográfico'})).toBeEnabled();
 await geometria(page,modal);
 await modal.getByRole('button',{name:'Guardar registro geográfico'}).click();await responder(page,false);expect(escrituras).toBe(0);
 await modal.getByRole('button',{name:'Guardar registro geográfico'}).click();await responder(page,true);
 await expect(page.getByRole('dialog').last()).toContainText('Operación realizada');await responder(page,true);
 await expect(modal).toContainText('País nuevo QA');expect(escrituras).toBe(1);
 await modal.getByRole('button',{name:'Editar país País nuevo QA'}).click();
 await expect(modal.getByLabel('ISO alfa-2',{exact:true})).toBeDisabled();
 await modal.getByLabel('Nombre del país',{exact:true}).fill('País editado QA');
 await modal.getByRole('button',{name:'Guardar registro geográfico'}).click();await responder(page,true);
 await expect(page.getByRole('dialog').last()).toContainText('Operación realizada');await responder(page,true);
 await expect(modal).toContainText('País editado QA');expect(escrituras).toBe(2);
 await modal.getByRole('button',{name:'Desactivar país País editado QA'}).click();await responder(page,false);expect(escrituras).toBe(2);
 await modal.getByRole('button',{name:'Desactivar país País editado QA'}).click();await responder(page,true);
 await expect(page.getByRole('dialog').last()).toContainText('Operación realizada');await responder(page,true);
 await expect(modal.getByText('Región de prueba · Inactivo',{exact:true})).toBeVisible();
 expect(escrituras).toBe(3);expect(consultasTenant).toBe(0);
});
for(const empresa of [9,10])test(`GEO-01 empresa ${empresa}: consulta sin autoridad global ni procedencia privada`,async({page})=>{
 await base(page,false,empresa);let globales=0,lecturas=0;
 await page.route('**/geografia/**',async route=>{
  const p=new URL(route.request().url()).pathname;
  if(p==='/geografia/paises'&&route.request().method()==='GET'){lecturas++;return route.fulfill({json:ok(pagina([inicial]))});}
  globales++;return route.fulfill({status:403,json:{success:false,message:'Ámbito no permitido'}});
 });
 await page.goto('/configuracion');await page.getByRole('button',{name:'Abrir catálogo geográfico'}).click();
 const modal=page.getByRole('dialog',{name:'Catálogo geográfico'});
 await expect(modal).toContainText('País inicial QA');await expect(modal).not.toContainText('Fixture QA');
 await expect(modal.getByRole('button',{name:'Crear registro geográfico'})).toHaveCount(0);
 await expect(modal.getByRole('button',{name:/Editar país|Desactivar país/})).toHaveCount(0);
 await geometria(page,modal);expect(lecturas).toBe(1);expect(globales).toBe(0);
});
