import { expect, test, type Page } from '@playwright/test';
import { CAMPOS_TEMA } from '../src/app/core/models/tema-visual.model';

const api='http://localhost:5005';
const ok=(data:unknown)=>({success:true,data,message:'OK',errors:[]});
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
  if(path==='/perfil')return route.fulfill({json:ok({id:global?1:2,nombreUsuario:'qa_personal',nombreCompleto:'Usuario QA',rol:'Administrador',fechaCreacion:'2026-12-01T00:00:00Z',documentoRegistrado:false})});
  if(path==='/perfil/localizacion')return route.fulfill({json:ok({locale:'es-HN',zonaHoraria:'America/Tegucigalpa',legado:false})});
  if(path==='/perfil/contactos-recuperacion')return route.fulfill({json:ok([{canal:1,proposito:1,verificado:false,disponible:false,entregaHabilitada:true,destinoEnmascarado:null},{canal:2,proposito:1,verificado:false,disponible:false,entregaHabilitada:false,destinoEnmascarado:null}])});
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






const valores={umbral:5,ventanaSegundos:600,bloqueoBaseSegundos:120,bloqueoMaximoSegundos:3600};
const widths=[320,360,375,390,412,414,430,480,768,1024,1280,1440,1920,2048,2400,2560];
for(const [global,empresa] of [[true,9],[false,9],[false,10]] as const){
 test(`AUTH02 política ${global?'plataforma':'empresa '+empresa} en 16 resoluciones`,async({page})=>{
  test.setTimeout(120000);await base(page,global,empresa);
  const ruta=global?'/seguridad/politicas-intentos/plataforma':'/seguridad/politicas-intentos/empresa/'+empresa;
  const filas=['Login','SolicitudRecuperacion','ComprobanteRecuperacion','VerificacionContacto'].map(proposito=>({proposito,valores:{...valores},limitesPlataforma:{...valores},revisionGlobal:1,revisionEmpresa:null as number|null,heredada:!global,ajustadaPorLimites:false,actualizadaUtc:'2026-12-26T00:00:00Z'}));
  let writes=0;
  await page.route('**/seguridad/politicas-intentos/**',async r=>{
   const p=new URL(r.request().url()).pathname;
   if(p===ruta&&r.request().method()==='GET')return r.fulfill({json:ok(filas)});
   expect(p).toBe(ruta+'/Login');expect(r.request().method()).toBe('PUT');writes++;
   const dto=r.request().postDataJSON();expect(dto.revisionGlobal).toBe(1);expect(dto.revisionEmpresa).toBeNull();
   expect(dto.valores.umbral).toBe(global?10:3);
   filas[0]={...filas[0],valores:dto.valores,revisionGlobal:global?2:1,revisionEmpresa:global?null:1,heredada:false};
   return r.fulfill({json:ok(filas[0])});
  });
  await page.goto(global?'/plataforma/configuracion':'/configuracion');
  const region=page.getByRole('region',{name:'Seguridad de acceso'});
  await expect(region).toBeVisible();const login=region.getByRole('region',{name:'Inicio de sesión',exact:true});
  await expect(login).toBeVisible();
  for(const width of widths){
   await page.setViewportSize({width,height:900});
   expect(await region.evaluate(el=>el.scrollWidth<=el.clientWidth+1),String(width)).toBe(true);
   expect(await login.evaluate(el=>{const r=el.getBoundingClientRect();return r.left>=-1&&r.right<=innerWidth+1;}),String(width)).toBe(true);
   await expect(login.getByLabel('Intentos permitidos')).toBeVisible();
  }
  const select=login.getByLabel('Intentos permitidos');
  await expect(select.getByRole('option',{name:'10',exact:true})).toHaveCount(global?1:0);
  await select.selectOption({label:global?'10':'3'});
  const save=login.getByRole('button',{name:'Guardar Inicio de sesión'});
  await expect(save).toBeEnabled();await save.click();
  await page.getByRole('button',{name:'Continuar editando',exact:true}).click();expect(writes).toBe(0);
  await save.click();await page.getByRole('button',{name:'Guardar cambios',exact:true}).click();
  await expect(page.getByText('Se actualizó únicamente esta política.')).toBeVisible();
  await page.getByRole('button',{name:'Aceptar',exact:true}).click();expect(writes).toBe(1);
  await expect(save).toBeDisabled();
 });
}
