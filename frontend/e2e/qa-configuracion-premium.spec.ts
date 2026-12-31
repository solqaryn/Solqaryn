import { test, expect } from './tenant-aware-test';
import type { Page } from '@playwright/test';
const glob=['general','contacto','redes','textos','identidad','facturacion','seguridad','geografia','automatizacion'];
const emp=['empresa','publicacion','plantillas','whatsapp','correo','suscripcion','respaldos','numeraciones','seguridad','geografia'];
const sub=['datos','redes','tema','textos','localizacion','impuestos','correo','plantillas'];
const ok=(data:unknown)=>({success:true,data,message:'OK',errors:[]});
async function preparar(page:Page,ambito:'global'|'empresa',id=195,lector=false){
 const global=ambito==='global',marca=global?'SOLQARYN QA':id===195?'Empresa sintética A':'Empresa sintética B';
 const color=global?'#075864':id===195?'#0a665e':'#6751a0';
 const theme={colorPrimario:color,botonesPrincipales:color,colorSecundario:color,colorAcento:color,fondoPrincipal:'#f5f7fa',fondoTarjetas:'#ffffff',menuLateral:'#182536',barraSuperior:'#ffffff',encabezados:'#182536',textoPrincipal:'#182536',textoSecundario:'#4b5563'};
 const cfg={id:1,revision:'qa-01',nombreComercial:marca,razonSocial:marca,nombreVisibleSistema:marca,eslogan:'Gestión QA',descripcionSistema:'Identidad QA',mensajeLogin:'Bienvenido',copyright:marca,mostrarCopyright:true,usarAnioAutomaticoCopyright:true,encabezadoActivo:true,piePaginaActivo:true,moneda:'HNL',zonaHoraria:'America/Tegucigalpa',formatoFecha:'dd/MM/yyyy'};
 const tenant={empresaId:id,version:1,nombre:marca,razonSocial:marca,moneda:'HNL',zonaHoraria:'America/Tegucigalpa',correoConfigurado:false,impuestosJson:'{}',emisionJson:'{}',tema:theme,plantillasCorreo:[]};
 const permisos=['Configuracion:Ver',...(lector?[]:['Configuracion:Editar','Configuracion:VerRespaldos','Configuracion:GestionarRespaldos','Configuracion:DescargarRespaldo'])];
 const caps=['ConfiguracionPlataforma:Ver',...(lector?[]:['ConfiguracionPlataforma:Editar'])];
 const writes:string[]=[],globalLecturas:string[]=[],lecturasPanel:string[]=[];
 await page.addInitScript(({global,id})=>{
  localStorage.setItem('solqaryn_token',global?'fixture.'+btoa(JSON.stringify({id:1,sesionPlataforma:'true'}))+'.fixture':'qa-configuracion-premium');
  localStorage.setItem('solqaryn_user','qa-config');localStorage.setItem('solqaryn_nombre_completo','QA Configuración');
  localStorage.setItem('solqaryn_rol','QA');localStorage.setItem('solqaryn_expira_en','2099-12-31T23:59:59Z');
  if(!global)localStorage.setItem('solqaryn_empresa_solicitada_id',String(id));else localStorage.removeItem('solqaryn_empresa_solicitada_id');
 },{global,id});
 await page.route('**/*',async route=>{
  const rq=route.request(),u=new URL(rq.url()),p=u.pathname,m=rq.method();
  if(u.hostname==='127.0.0.1'&&u.port==='4200')return route.continue();
  // Only the existing public font assets; no API, account, or provider calls.
  if(m==='GET'&&u.protocol==='https:'&&((u.hostname==='fonts.googleapis.com'&&u.pathname==='/css2'&&u.searchParams.getAll('family').every(f=>f.startsWith('Inter:')||f==='Material Icons'))||(u.hostname==='fonts.gstatic.com'&&/^\/s\/(materialicons|inter)\//.test(u.pathname)))){
   const safeHeaders={...rq.headers()};delete safeHeaders.authorization;delete safeHeaders.cookie;delete safeHeaders.referer;return route.continue({headers:safeHeaders});
  }
  if(u.hostname!=='localhost'||u.port!=='5005')return route.abort();
  const headers={'access-control-allow-origin':'http://127.0.0.1:4200','access-control-allow-headers':'authorization, content-type, x-empresa-id, accept','access-control-allow-methods':'GET, OPTIONS','content-type':'application/json'};
  if(m==='OPTIONS')return route.fulfill({status:204,headers});
  if(m!=='GET'){writes.push(m+' '+p);return route.fulfill({status:403,headers,body:'{"success":false}'});}
  if(/^(\/empresa-configuracion$|\/empresa-configuracion\/plataforma\/capacidades)$/.test(p))globalLecturas.push(p);
  if(p===`/empresa-configuracion/tenant/${id}/tienda-publicada`||p===`/saas/tenants/${id}/limites`||p===`/email-empresarial/tenants/${id}`||p==='/respaldos-empresa')lecturasPanel.push(p);
  let data:unknown;
  if(p==='/auth/plataforma/capacidades')data=caps;
  else if(p==='/empresa-configuracion/plataforma/capacidades')data={ver:global,editar:global&&!lector,crear:false,activar:false,desactivar:false};
  else if(p==='/empresa-configuracion'||p==='/empresa-configuracion/publica')data=cfg;
  else if(p==='/tenant-context/'+id)data={empresaId:id,usuarioId:1,rolId:1,rolNombre:'QA',esAdministrador:false};
  else if(p==='/permisos/mis-permisos/empresa/'+id)data={esAdministrador:false,permisos};
  else if(p==='/tenant-context/'+id+'/identidad')data={empresaId:id,nombre:marca,moneda:'HNL',zonaHoraria:'America/Tegucigalpa',locale:'es-HN'};
  else if(p==='/tema-visual'||p==='/tema-visual/base'||p==='/tenant-context/'+id+'/tema')data=theme;
  else if(p==='/empresa-configuracion/tenant/'+id)data=tenant;
  else if(p===`/empresa-configuracion/tenant/${id}/tienda-publicada`)data={empresaId:id,slug:'',dominioPropio:null,estadoDominio:null,slugAutorizado:false,subdominioAutorizado:false,dominioPropioAutorizado:false,slugPrivadoHabilitado:false,subdominioPrivadoHabilitado:false,dominioPropioPrivadoHabilitado:false,slugHabilitado:false,subdominioHabilitado:false,dominioPropioHabilitado:false};
  else if(p===`/saas/tenants/${id}/suscripcion`)data={id:1,empresaId:id,planCodigo:'QA',planNombre:'Plan sintético',estado:1,inicioUtc:'2026-12-01T00:00:00Z',finUtc:null};
  else if(p===`/saas/tenants/${id}/modulos`)data=[{clave:'INVENTARIO',nombre:'Inventario',habilitado:true}];
  else if(p===`/saas/tenants/${id}/limites`)data={items:[],pagina:1,tamanoPagina:50,total:0};
  else if(p===`/email-empresarial/tenants/${id}`)data={items:[],pagina:Number(u.searchParams.get('pagina')||1),tamano:Number(u.searchParams.get('tamano')||25),total:0};
  else if(p==='/respaldos-empresa')data={empresaId:id,contratado:true,operativo:true,limite:{copiasSemanales:1,retencionSemanas:4,maxBytes:104857600},agenda:{activa:false,diaUtc:1,horaUtc:3,version:'qa'},trabajos:[]};
  else if(p==='/geografia/telefonia/vigentes')data={items:[{id:1,paisId:1,pais:'Honduras',isoAlfa2:'HN',prefijoId:1,prefijo:'504',version:1,revision:1,rangos:[{prefijoNacional:'9',longitudMin:8,longitudMax:8}]}],total:1};
  else if(p==='/geografia/documentos/vigentes')data={items:[],total:0};
  else if(['/geografia/paises','/geografia/plataforma/paises','/geografia/direcciones/paises','/geografia/plataforma/direcciones/paises'].includes(p))data={items:[{id:1,codigo:'HN',nombre:'Honduras'}],total:1};
  else if(['/geografia/monedas/vigentes','/geografia/monedas/plataforma/vigentes'].includes(p))data={items:[{id:1,monedaId:1,codigo:'HNL',nombre:'Lempira',simbolo:'L',decimales:2,version:1,revision:1}],total:1};
  else if(p.startsWith('/seguridad/politicas-intentos'))data=['Login','SolicitudRecuperacion','ComprobanteRecuperacion','VerificacionContacto'].map(proposito=>({proposito,valores:{umbral:5,ventanaSegundos:600,bloqueoBaseSegundos:30,bloqueoMaximoSegundos:900},limitesPlataforma:{umbral:5,ventanaSegundos:600,bloqueoBaseSegundos:30,bloqueoMaximoSegundos:900},revisionGlobal:1,revisionEmpresa:null,heredada:true,ajustadaPorLimites:false,actualizadaUtc:'2026-12-31T00:00:00Z'}));
  else if(p==='/automatizaciones/configuracion')data={versionReglas:'M12.1',revision:'qa-1',diasBorradorVentaAlerta:3,diasBorradorCompraAlerta:5,diasCargaPendienteAlerta:2,diasMovimientoFinancieroPendienteAlerta:7,limiteSugerencias:20,limiteAutocompletado:10,mostrarRecordatoriosDashboard:true};
  else return route.fulfill({status:404,headers,body:'{"success":false}'});
  return route.fulfill({status:200,headers,body:JSON.stringify(ok(data))});
 });
 await page.goto(global?'/plataforma/configuracion':'/configuracion');
 await expect(page.locator('.config-directory')).toBeVisible();
 await expect.poll(()=>page.evaluate(async()=>{try{const f=await document.fonts.load('24px "Material Icons"','arrow_back');return f.some(x=>x.status==='loaded');}catch{return false;}})).toBe(true);
 return {writes,globalLecturas,marca,lecturasPanel};
}
async function geometria(page:Page){
 await expect.poll(()=>page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2)).toBe(true);
 await expect.poll(()=>page.locator('main.content, .content').first().evaluate(el=>getComputedStyle(el).maxWidth)).toBe('none');
 const grupos=page.locator('.config-grid');
 for(const g of await grupos.all())expect(await g.evaluate(el=>{
  const r=el.getBoundingClientRect();const cards=[...el.querySelectorAll<HTMLElement>('.config-tile')];const rows=new Map<number,DOMRect[]>();
  for(const c of cards){const b=c.getBoundingClientRect();const key=Math.round(b.top);rows.set(key,[...(rows.get(key)||[]),b]);if(c.scrollWidth>c.clientWidth+2||b.width<90)return false;}
  return [...rows.values()].every(row=>Math.abs(row[0].left-r.left)<2&&Math.abs(row.at(-1)!.right-r.right)<2);
 })).toBe(true);
}
for(const ambito of ['global','empresa'] as const)for(const width of [320,390,768,1280,1920,2560]){
 test('configuración premium '+ambito+' '+width,async({page},info)=>{
  await page.setViewportSize({width,height:900});
  const {writes,globalLecturas,marca,lecturasPanel}=await preparar(page,ambito,width===768?202:195);
  const ids=ambito==='global'?glob:emp;
  await expect(page.locator('[data-config-card]')).toHaveCount(ids.length);
  await expect(page.locator('.config-scope')).toContainText(marca);
  await geometria(page);
  if(ambito==='empresa')expect(lecturasPanel).toEqual([]);
  await page.screenshot({path:info.outputPath('directorio.png'),fullPage:true});
  const search=page.getByRole('searchbox',{name:'Buscar configuración'});
  await search.fill('seguridad');await expect(page.locator('[data-config-card="seguridad"]')).toBeVisible();await expect(page.locator('[data-config-card="empresa"]')).toHaveCount(0);await search.fill('');
  for(const id of (width===390||width===1280?ids:[ids[0]])){
   const boton=page.locator('[data-config-card="'+id+'"]');await boton.click();
   await expect(page.locator('.config-detail-header')).toBeVisible();await expect(page.locator('.config-directory')).toHaveCount(0);
   await expect(page.locator('app-configuracion .config-panel:not([hidden])').first()).toBeVisible();
   await expect.poll(()=>page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2)).toBe(true);
   if(id==='empresa'){
    await expect(page.locator('[data-config-subsection]')).toHaveCount(8);
    const nombre=page.locator('app-empresa-configuracion-tenant-card input[formcontrolname="nombre"]');
    await expect(nombre).toHaveValue(marca);
    await nombre.fill('Borrador visual QA');
    for(const k of sub){await page.locator('[data-config-subsection="'+k+'"]').click();await expect(page.locator('.tenant-settings-section:not([hidden])')).toHaveCount(1);await expect.poll(()=>page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2)).toBe(true);if(width===1280||width===390)await page.screenshot({path:info.outputPath('empresa-'+k+'.png'),fullPage:true});}
    await page.locator('[data-config-subsection="datos"]').click();await expect(nombre).toHaveValue('Borrador visual QA');
   }
   if(id==='automatizacion'){
    await expect(page.locator('.automation-group')).toHaveCount(3);
    await expect(page.locator('input[formcontrolname="limiteSugerencias"]')).toHaveValue('20');
    await expect(page.locator('input[formcontrolname="limiteAutocompletado"]')).toHaveValue('10');
   }
   if(id==='general'){
    const eslogan=page.locator('input[formcontrolname="eslogan"]');await expect(eslogan).toHaveValue('Gestión QA');await eslogan.fill('Borrador global QA');
   }
   await expect(page.locator('.cdk-overlay-container [role="alertdialog"], .cdk-overlay-container [role="dialog"]')).toHaveCount(0);
   await page.screenshot({path:info.outputPath('detalle-'+id+'.png'),fullPage:true});
   await page.getByRole('button',{name:'Volver a configuración',exact:true}).click();
   await expect(page.locator('.config-directory')).toBeVisible();await expect(boton).toBeFocused();
   if(id==='general'){await boton.click();await expect(page.locator('input[formcontrolname="eslogan"]')).toHaveValue('Borrador global QA');await page.getByRole('button',{name:'Volver a configuración',exact:true}).click();}
  }
  expect(writes).toEqual([]);if(ambito==='empresa')expect(globalLecturas).toEqual([]);
 });
}
test('empresa sin permiso específico no revela respaldos; edición denegada',async({page})=>{
 await page.setViewportSize({width:390,height:844});
 const {writes}=await preparar(page,'empresa',202,true);
 await expect(page.locator('[data-config-card="respaldos"]')).toHaveCount(0);
 await expect(page.locator('[data-config-card]')).toHaveCount(9);
 await page.locator('[data-config-card="empresa"]').click();
 await expect(page.locator('input[formcontrolname="nombre"]')).toBeDisabled();
 await expect(page.getByRole('button',{name:'Guardar datos',exact:true})).toHaveCount(0);
 expect(writes).toEqual([]);
});
