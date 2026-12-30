import { test, expect, type Page, type Locator, type TestInfo } from '@playwright/test';
import { writeFileSync } from 'node:fs';
import { CAMPOS_TEMA } from '../src/app/core/models/tema-visual.model';

const front='http://127.0.0.1:4200',api='http://localhost:5005';
if(process.env.CI!=='true'||process.env.GITHUB_REPOSITORY!=='solqaryn/Solqaryn'||process.env.GITHUB_REF!=='refs/heads/qa'||process.env.PLAYWRIGHT_TEST_BASE_URL!==front)throw Error('QA aislado exclusivamente');
const ok=(data:unknown)=>({success:true,data,message:'OK',errors:[]});
const pag=(items:unknown[])=>({items,total:items.length,pagina:1,tamano:25});
const p100=(items:unknown[])=>({items,page:1,pageSize:100,totalCount:items.length,totalPages:items.length?1:0});
const colores=Object.fromEntries(CAMPOS_TEMA.map(c=>[c.clave,({fondoPrincipal:'#F7F8FA',fondoTarjetas:'#FFFFFF',textoPrincipal:'#172B4D',textoSecundario:'#4B5563',encabezados:'#172B4D',colorError:'#B91C1C',colorExito:'#166534',colorAdvertencia:'#92400E'} as Record<string,string>)[c.clave]||'#123462']));
const publica={id:1,revision:'qa',nombreVisibleSistema:'SOLQARYN QA',nombreComercial:'SOLQARYN QA',razonSocial:'QA',descripcionSistema:'QA',mensajeLogin:'QA',copyright:'QA',moneda:'HNL',zonaHoraria:'America/Tegucigalpa',formatoFecha:'dd/MM/yyyy',mostrarCopyright:true,usarAnioAutomaticoCopyright:true,encabezadoActivo:true,piePaginaActivo:true};
const caps=['ConfiguracionPlataforma:Ver','ConfiguracionPlataforma:Crear','ConfiguracionPlataforma:Editar','ConfiguracionPlataforma:Activar','ConfiguracionPlataforma:Desactivar','RolesPlataforma:Ver'];
const empresa=9;
type Respuesta={status?:number,json:unknown};
const fail:Respuesta={status:503,json:{success:false,message:'Consulta sintética no disponible',errors:[]}};
const success=(data:unknown):Respuesta=>({json:ok(data)});
const espera=()=>{let release:()=>void=()=>{};const pending=new Promise<void>(r=>{release=r;});return{pending,release}};
type Fixture=(path:string,method:string)=>Promise<Respuesta|null>;

async function entorno(page:Page,global:boolean,fixture:Fixture,editor:boolean){
 let forbidden=0;
 await page.addInitScript(({global,empresa})=>{
  if(location.origin!=='http://127.0.0.1:4200')return;
  const claims=global?{id:1,sesionPlataforma:'true'}:{id:2,empresaEntrada:empresa};
  localStorage.setItem('solqaryn_token','fixture.'+btoa(JSON.stringify(claims))+'.fixture');
  localStorage.setItem('solqaryn_user',global?'qa_global':'qa_empresa');
  localStorage.setItem('solqaryn_nombre_completo','Usuario QA sintético');
  localStorage.setItem('solqaryn_rol',global?'Administrador':'Operador QA');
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
  if(path===`/tenant-context/${empresa}`)return route.fulfill({json:ok({usuarioId:2,empresaId:empresa,rolId:1,rolNombre:'Operador QA',esAdministrador:false,esRevisionPlataforma:false})});
  if(path===`/tenant-context/${empresa}/identidad`)return route.fulfill({json:ok({empresaId:empresa,nombre:'Empresa QA'})});
  if(path===`/permisos/mis-permisos/empresa/${empresa}`)return route.fulfill({json:ok({rol:'Operador QA',esAdministrador:false,permisos:editor?['Compras:Ver','Compras:Editar','Compras:Exportar']:['Compras:Ver']})});
  if(path===`/empresa-configuracion/tenant/${empresa}/tienda-publicada`)return route.fulfill({json:ok({slug:'empresa-qa',publicada:false,slugAutorizado:true,slugHabilitado:false,slugPrivadoHabilitado:true,subdominioAutorizado:false,subdominioHabilitado:false,subdominioPrivadoHabilitado:false,dominioPropioAutorizado:false,dominioPropioHabilitado:false,dominioPropioPrivadoHabilitado:false,principal:'ninguna',principalConfigurada:'slug',estadoDominio:'pendiente',version:'qa-1'})});
  if(path==='/respaldos-empresa')return route.fulfill({json:ok({empresaId:empresa,contratado:true,operativo:false,limite:{copiasSemanales:1,retencionSemanas:2,maxBytes:104857600},agenda:{activa:false,diaUtc:1,horaUtc:10,version:'v1'},trabajos:[]})});
  if(path===`/empresa-configuracion/tenant/${empresa}`)return route.fulfill({json:ok({empresaId:empresa,version:1,nombre:'Empresa QA',moneda:'HNL',zonaHoraria:'America/Tegucigalpa',impuestosJson:'{}',emisionJson:'{}',correoConfigurado:false,plantillasCorreo:[],identidadVisual:{tema:colores}})});
  if(path.startsWith('/geografia/') && !path.endsWith('/resumen'))return route.fulfill({json:ok(pag([]))});
  return route.fulfill({json:ok({})});
 });
 return ()=>expect(forbidden,'ninguna escritura real o simulada de negocio').toBe(0);
}

const date='2026-12-29T22:34:00Z';
const compra={id:45,numeroCompra:'QA-000045',estado:'Borrador',estadoPago:'Pendiente',metodoPago:'QA',fecha:date,fechaCreacion:date,proveedorNombre:'Proveedor sintético',subtotal:20.26,descuento:0,impuesto:0,total:20.26,impuestosAplicados:[],detalles:[],creadoPorNombreUsuario:'QA visual'};
const longName='AUD05-'+('ComprobanteSintéticoSinEspacios'.repeat(4))+'.pdf';
const doc={id:2,compraId:45,nombreOriginal:longName,contentType:'application/pdf',sizeBytes:602,esImagen:false,fechaCreacion:date,creadoPorNombreUsuario:'OperadorSintéticoSinEspacios'.repeat(4),cargaPendiente:false,retiroPendiente:false};
for(const editor of [true,false])test('AUD05 comprobantes visual '+(editor?'editor':'lector'),async({page},info)=>{
 test.setTimeout(180000);
 const finish=await entorno(page,false,async(path)=>{
  if(path==='/compras/45')return success(compra);
  if(path==='/compras/45/documentos')return success(editor?[doc,{...doc,id:3,nombreOriginal:'AUD05-Pendiente.pdf',cargaPendiente:true,operacionCarga:'a'.repeat(32)},{...doc,id:4,nombreOriginal:'AUD05-Retiro.pdf',retiroPendiente:true}]:[]);
  return null;
 },editor);
 await page.goto('/compras/45');
 const scope=page.locator('section.documentos-compra');
 await expect(scope.getByRole('heading',{name:'Comprobantes del proveedor'})).toBeVisible();
 if(editor){
   await expect(scope.getByText(longName,{exact:true})).toBeVisible();
   await expect(scope.getByRole('button',{name:'Descargar '+longName,exact:true})).toBeVisible();
   await expect(scope.getByRole('button',{name:'Retirar '+longName,exact:true})).toBeVisible();
   await expect(scope.getByRole('button',{name:'Descargar AUD05-Pendiente.pdf',exact:true})).toHaveCount(0);
   await expect(scope.getByRole('button',{name:'Descargar AUD05-Retiro.pdf',exact:true})).toHaveCount(0);
   await expect(scope.getByText('Carga pendiente: selecciona el mismo archivo para continuar o retíralo.')).toBeVisible();
   await expect(scope.getByText('Retiro pendiente: confirma el retiro del mismo comprobante.')).toBeVisible();
 } else {
   await expect(scope.getByText('Esta compra todavía no tiene comprobantes adjuntos.')).toBeVisible();
   await expect(scope.getByRole('button',{name:'Adjuntar comprobante'})).toHaveCount(0);
 }
 const metrics=[];
 for(const width of [320,390,768,1280]){
   await page.setViewportSize({width,height:900});await expect(scope).toBeVisible();
   await expect.poll(()=>page.evaluate(async()=>{await document.fonts.ready;await document.fonts.load('24px "Material Icons"','refresh');return Array.from(document.fonts).some(f=>f.family.replace(/["']/g,'')==='Material Icons'&&f.status==='loaded');}),{timeout:15000}).toBe(true);
   const data=await scope.evaluate(el=>{
     const s=el.getBoundingClientRect();
     const inside=(n:Element)=>{const r=n.getBoundingClientRect();return r.left>=s.left-1&&r.right<=s.right+1;};
     return {width:innerWidth,scopeNoOverflow:el.scrollWidth<=el.clientWidth+1,inside:Array.from(el.querySelectorAll('.documento-card,.documento-info,.documento-info > *,button')).every(inside),cards:Array.from(el.querySelectorAll('.documento-info')).map(info=>{const rows=Array.from(info.children).map(n=>n.getBoundingClientRect());return {display:getComputedStyle(info).display,lineSeparated:rows.every((r,i)=>i===0||r.top>=rows[i-1].bottom+2),noOverflow:info.scrollWidth<=info.clientWidth+1};})};
   });
   expect(data.scopeNoOverflow).toBe(true);expect(data.inside).toBe(true);
   expect(data.cards.length).toBe(editor?3:0);
   for(const c of data.cards){expect(c.display).toBe('grid');expect(c.lineSeparated).toBe(true);expect(c.noOverflow).toBe(true);}
   metrics.push(data);await scope.screenshot({path:info.outputPath((editor?'editor':'lector')+'-'+width+'.png')});
 }
 finish();writeFileSync(info.outputPath('geometry.json'),JSON.stringify(metrics,null,2));
});
