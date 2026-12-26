import { expect, test, type Page } from '@playwright/test';
import { CAMPOS_TEMA } from '../src/app/core/models/tema-visual.model';

const api='http://localhost:5005';
const ok=(data:unknown)=>({success:true,data,message:'OK',errors:[]});
const pagina=(items:unknown[])=>({items,total:items.length,pagina:1,tamano:25});
const colores=Object.fromEntries(CAMPOS_TEMA.map(c=>[c.clave,'#0369a1']));
const publica={id:1,revision:'g1',nombreVisibleSistema:'SOLQARYN QA',nombreComercial:'SOLQARYN QA',
 razonSocial:'QA',descripcionSistema:'QA',mensajeLogin:'QA',copyright:'QA',moneda:'HNL',zonaHoraria:'America/Tegucigalpa',localizacion:{locale:'es-HN',zonaHoraria:'America/Tegucigalpa',legado:false},
 formatoFecha:'dd/MM/yyyy',mostrarCopyright:true,usarAnioAutomaticoCopyright:true,encabezadoActivo:true,piePaginaActivo:true};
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
  if(path===`/tenant-context/${empresa}/identidad`)return route.fulfill({json:ok({empresaId:empresa,nombre:'Empresa QA',moneda:'HNL',zonaHoraria:empresa===9?'America/Tegucigalpa':'America/New_York',localizacion:{locale:empresa===9?'es-HN':'en-US',zonaHoraria:empresa===9?'America/Tegucigalpa':'America/New_York',legado:false}})});
  if(path===`/permisos/mis-permisos/empresa/${empresa}`)return route.fulfill({json:ok({rol:'Administrador',esAdministrador:true,permisos:['Configuracion:Ver','Configuracion:Editar']})});
  if(path===`/empresa-configuracion/tenant/${empresa}/tienda-publicada`)return route.fulfill({json:ok({slug:'empresa-qa',publicada:false,slugAutorizado:true,slugHabilitado:false,slugPrivadoHabilitado:true,subdominioAutorizado:false,subdominioHabilitado:false,subdominioPrivadoHabilitado:false,dominioPropioAutorizado:false,dominioPropioHabilitado:false,dominioPropioPrivadoHabilitado:false,principal:'ninguna',principalConfigurada:'slug',estadoDominio:'pendiente',version:'qa-1'})});
  if(path==='/respaldos-empresa')return route.fulfill({json:ok({empresaId:empresa,contratado:true,operativo:false,limite:{copiasSemanales:1,retencionSemanas:2,maxBytes:104857600},agenda:{activa:false,diaUtc:1,horaUtc:10,version:'v1'},trabajos:[]})});
  if(path===`/empresa-configuracion/tenant/${empresa}`)return route.fulfill({json:ok({empresaId:empresa,version:1,nombre:'Empresa QA',moneda:empresa===9?'JPY':'HNL',monedaBase:{paisId:100,especificacionId:empresa, codigo:empresa===9?'JPY':'HNL',simbolo:empresa===9?'¥':'L',decimales:empresa===9?0:2,legado:false},zonaHoraria:empresa===9?'America/Tegucigalpa':'America/New_York',localizacion:{locale:empresa===9?'es-HN':'en-US',zonaHoraria:empresa===9?'America/Tegucigalpa':'America/New_York',legado:false},impuestosJson:'{}',emisionJson:'{}',correoConfigurado:false,plantillasCorreo:[],identidadVisual:{tema:colores}})});
  return route.fulfill({json:ok({})});
 });
}




for(const [global,empresa] of [[true,9],[false,9],[false,10]] as const){
 test(`GEO-08 ${global?'plataforma':'empresa '+empresa} selección regional aislada y cancelación`,async({page})=>{
  test.setTimeout(120000);await base(page,global,empresa);
  const prefijo=global?'/geografia/plataforma/direcciones/':'/geografia/direcciones/';
  const opciones=global?'/geografia/localizacion/plataforma/':'/geografia/localizacion/empresa/';
  const peticiones:string[]=[];
  await page.route('**/geografia/**',async route=>{
   const req=route.request(),p=new URL(req.url()).pathname;
   if(p==='/geografia/telefonia/vigentes')return route.fulfill({json:ok(pagina([]))});
   if(p===prefijo+'paises'){peticiones.push(p);return route.fulfill({json:ok(pagina([{id:1,codigo:'HN',nombre:'Honduras'},{id:2,codigo:'US',nombre:'Estados Unidos'}]))});}
   if(p.startsWith(opciones)){
    expect(req.method()).toBe('GET');peticiones.push(p);const id=Number(p.split('/').pop());
    return route.fulfill({json:ok({idiomas:[{id:id*10,nombre:id===1?'Español':'English',locale:id===1?'es-HN':'en-US'}],zonas:[{id:id*100,codigo:id===1?'America/Tegucigalpa':'America/New_York'}]})});}
   return route.fulfill({status:404,json:{success:false}});
  });
  await page.goto(global?'/plataforma/configuracion':'/configuracion');
  const selector=page.locator('app-localizacion-selector').first();
  await expect(selector).toBeVisible();
  await expect(selector).toContainText(empresa===10?'en-US':'es-HN');
  await selector.getByRole('button',{name:'Seleccionar localización regional'}).click();
  const pais=empresa===10?1:2;
  await selector.getByRole('combobox',{name:'País de localización'}).selectOption(String(pais));
  await selector.getByRole('combobox',{name:'Idioma y formato regional'}).selectOption(String(pais*10));
  await selector.getByRole('combobox',{name:'Zona horaria IANA'}).selectOption(String(pais*100));
  for(const width of [320,360,375,390,412,414,430,480,768,1024,1280,1440,1920,2048,2400,2560]){
   await page.setViewportSize({width,height:900});await expect(selector).toBeVisible();
   expect(await selector.evaluate(el=>el.scrollWidth<=el.clientWidth+3),`ancho ${width}`).toBe(true);
  }
  await selector.getByRole('button',{name:'Aplicar localización regional'}).click();
  await expect(selector.getByRole('status')).toContainText(pais===1?'es-HN':'en-US');
  expect(peticiones.every(p=>p.startsWith(prefijo)||p.startsWith(opciones))).toBe(true);
  await expect(selector).toContainText('Selección pendiente de guardar');
 });
}
