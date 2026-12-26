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





for(const [global,empresa] of [[true,9],[false,9],[false,10]] as const){
 test(`AUTH01 perfil ${global?'plataforma':'empresa '+empresa}: reautenticación y controles privados en 16 resoluciones`,async({page})=>{
  test.setTimeout(120000);await base(page,global,empresa);
  let writes=0;
  await page.route('**/perfil/contactos-recuperacion/solicitar',async route=>{
   writes++;const dto=route.request().postDataJSON();expect(dto).toEqual({canal:1,correo:'qa@example.invalid',telefono:null,consentimiento:true,consentimientoVersion:'recuperacion-contacto-v1',passwordActual:'qa-invalida'});
   return route.fulfill({status:400,json:{success:false,message:'Credencial inválida',data:null,errors:[]}})
  });
  await page.goto('/perfil');
  await page.getByRole('button',{name:'Gestionar contactos de recuperación'}).click();
  const region=page.getByRole('region',{name:'Contactos de recuperación'});
  await expect(region.getByRole('button',{name:'Verificar Correo'})).toBeEnabled();
  await expect(region.getByRole('button',{name:'Verificar SMS'})).toBeDisabled();
  await region.getByRole('button',{name:'Verificar Correo'}).click();
  const form=page.getByRole('dialog',{name:'Gestionar contacto de recuperación'});
  await expect(form).toBeVisible();
  for(const width of [320,360,375,390,412,414,430,480,768,1024,1280,1440,1920,2048,2400,2560]){
    await page.setViewportSize({width,height:900});
    expect(await form.evaluate(el=>el.scrollWidth<=el.clientWidth+1),String(width)).toBe(true);
    expect(await form.evaluate(el=>{const r=el.getBoundingClientRect();return r.left>=-1&&r.right<=innerWidth+1;}),String(width)).toBe(true);
    await expect(form.getByRole('button',{name:'Cancelar'})).toBeVisible();
  }
  await form.getByLabel('Correo',{exact:true}).fill('qa@example.invalid');
  await form.getByLabel('Autorizo el uso',{exact:false}).check();
  await form.getByLabel('Contraseña actual').fill('qa-invalida');
  await form.getByRole('button',{name:'Confirmar acción'}).click();
  await expect(page.getByRole('dialog',{name:'Resultado de contacto'})).toContainText('No se confirmó la acción');
  await page.getByRole('dialog',{name:'Resultado de contacto'}).getByRole('button',{name:'Aceptar'}).click();
  await expect(form.getByLabel('Contraseña actual')).toHaveValue('');
  await form.getByRole('button',{name:'Cancelar'}).click();
  await expect(form).not.toBeVisible();expect(writes).toBe(1);
  await expect(region).toContainText('Sin verificar');
 });
}
