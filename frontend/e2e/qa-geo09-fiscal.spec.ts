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





const perfil=(id:number)=>({id,paisId:id,pais:id===1?'Honduras':'Guatemala',codigoRegimen:'QA',version:'1',nombre:'Perfil QA '+id,vigenteDesdeUtc:'2026-01-01T00:00:00Z',vigenteHastaUtc:null,publicado:true,retirado:false,revision:1,fuente:{autoridad:'QA',documento:'Fixture',version:'1',urlOficial:'https://example.invalid',huellaSha256:'a'.repeat(64)},impuestos:[{id:id*10,regla:{codigo:'QA',nombre:'Tributo QA',tasa:id===1?15:12,incluidoEnPrecio:id===1,permiteExencion:true,decimales:2,metodoRedondeo:'AWAY_FROM_ZERO',categoriaFiscal:'GENERAL'}}],documentos:[{id:id*20,regla:{tipoDocumento:'FACTURA',requiereIdentificacionFiscal:false,requiereSucursal:true,requiereSerie:true,requiereAutorizacionExterna:true,modalidadReferenciaExterna:'QA',documentoTipoPaisId:null,prefijoInterno:'QA',longitudCorrelativo:6}}]});
for(const [global,empresa] of [[true,9],[false,9],[false,10]] as const){
 test(`GEO09 ${global?'plataforma':'empresa '+empresa} perfiles, sucursal, separación y cancelación`,async({page})=>{
  test.setTimeout(120000);await base(page,global,empresa);const peticiones:string[]=[];const p=perfil(empresa===9?1:2);
  await page.route('**/geografia/perfiles-fiscales/**',async route=>{
   const req=route.request(),path=new URL(req.url()).pathname;peticiones.push(path);expect(req.method()).toBe('GET');
   if(path==='/geografia/perfiles-fiscales/plataforma'){expect(global).toBe(true);return route.fulfill({json:ok(pagina([perfil(1),perfil(2)]))});}
   expect(global).toBe(false);
   if(path.endsWith('/catalogo'))return route.fulfill({json:ok(pagina([p]))});
   if(path.endsWith('/empresa'))return route.fulfill({json:ok({perfilId:p.id,versionConfiguracion:1,perfil:p,mapeos:[{impuestoId:empresa,reglaId:p.impuestos[0].id}],emisionExternaHabilitada:false,impuestosDisponibles:[{id:empresa,codigo:'QA'+empresa,nombre:'Tributo '+empresa,tasa:p.impuestos[0].regla.tasa,incluidoEnPrecio:p.impuestos[0].regla.incluidoEnPrecio,activo:true,reglaId:p.impuestos[0].id}],sucursalFiscalId:empresa*10,sucursales:[{id:empresa*10,codigo:'A',nombre:'Sucursal propia '+empresa},{id:empresa*10+1,codigo:'B',nombre:'Sucursal propia alternativa'}]})});
   return route.fulfill({status:404,json:{success:false}});
  });
  await page.goto(global?'/plataforma/configuracion':'/configuracion');
  await page.getByRole('button',{name:'Perfiles fiscales regionales',exact:true}).click();
  const dialog=page.getByRole('dialog');
  await expect(dialog).toContainText(global?'Perfiles fiscales regionales':'Perfil fiscal de la empresa');
  await expect(dialog).toContainText(p.nombre);
  if(!global){await expect(dialog).toContainText('Emisión externa no habilitada');await expect(dialog).not.toContainText('Perfil QA '+(p.id===1?2:1));await dialog.getByRole('combobox',{name:'Sucursal fiscal'}).selectOption({label:'B · Sucursal propia alternativa'});await expect(dialog.getByRole('button',{name:'Guardar perfil empresarial'})).toBeEnabled();await dialog.getByRole('button',{name:'Restaurar selección'}).click();await expect(dialog.getByRole('button',{name:'Guardar perfil empresarial'})).toBeDisabled();}
  for(const width of [320,360,375,390,412,414,430,480,768,1024,1280,1440,1920,2048,2400,2560]){await page.setViewportSize({width,height:900});await expect(dialog).toBeVisible();expect(await dialog.evaluate(el=>el.scrollWidth<=el.clientWidth+3),`ancho ${width}`).toBe(true);}
  await dialog.getByRole('button',{name:'Cerrar',exact:true}).click();await expect(dialog).not.toBeVisible();
  expect(peticiones.length).toBeGreaterThan(0);expect(peticiones.every(path=>global?path.endsWith('/plataforma'):path.includes('/empresa'))).toBe(true);
 });
}
