import { expect,test,type Page,type Locator } from '@playwright/test';
import { CAMPOS_TEMA } from '../src/app/core/models/tema-visual.model';

const api='http://localhost:5005';
const ok=(data:unknown)=>({success:true,data,message:'OK',errors:[]});
const colores=Object.fromEntries(CAMPOS_TEMA.map(c=>[c.clave,'#0369a1']));
const automatizacion={diasBorradorVentaAlerta:2,diasBorradorCompraAlerta:7,diasCargaPendienteAlerta:1,
 diasMovimientoFinancieroPendienteAlerta:7,limiteSugerencias:20,limiteAutocompletado:10,mostrarRecordatoriosDashboard:true,versionReglas:'M12.1',revision:'a1'};
async function expectFaviconCircular(page: import('@playwright/test').Page, expected:string) {
 await expect.poll(async()=>page.evaluate(async source=>{const href=document.querySelector<HTMLLinkElement>('link[rel=icon]')?.href;if(!href?.startsWith('data:image/png;base64,'))return false;const load=(src:string)=>new Promise<HTMLImageElement>((ok,bad)=>{const i=new Image();i.onload=()=>ok(i);i.onerror=bad;i.src=src;});const [original,circular]=await Promise.all([load(source),load(href)]);const sample=(im:HTMLImageElement,x:number,y:number)=>{const c=document.createElement('canvas');c.width=im.naturalWidth;c.height=im.naturalHeight;const ctx=c.getContext('2d')!;ctx.drawImage(im,0,0);return Array.from(ctx.getImageData(x,y,1,1).data)};const center=sample(circular,circular.width/2,circular.height/2),origin=sample(original,original.width/2,original.height/2);return circular.width===circular.height&&sample(circular,0,0)[3]===0&&center[3]===255&&center.slice(0,3).every((p,i)=>Math.abs(p-origin[i])<=2);},expected)).toBe(true);
}
const logoGlobal='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAABAAAAAQCAIAAACQkWg2AAAAGUlEQVR4nGNktuthIAUwkaR6VMOohiGlAQCl2wDtQlvIkAAAAABJRU5ErkJggg==',logoTenant='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAABAAAAAQCAIAAACQkWg2AAAAGUlEQVR4nGNcnaDIQApgIkn1qIZRDUNKAwDJLwFMjNO2qgAAAABJRU5ErkJggg==',logoNuevo='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAABAAAAAQCAIAAACQkWg2AAAAGUlEQVR4nGPUnZ3EQApgIkn1qIZRDUNKAwDCVAFKsBmZBAAAAABJRU5ErkJggg==';
const publica={nombreVisibleSistema:'SOLQARYN QA',nombreComercial:'SOLQARYN QA',logoUrl:logoGlobal,copyright:'SOLQARYN QA'};
async function iniciar(page:Page,esPlataforma:boolean){
 await page.addInitScript(global=>{
  const claims=global?{id:1,sesionPlataforma:'true'}:{id:1,empresaEntrada:9};
  localStorage.setItem('solqaryn_token','fixture.'+btoa(JSON.stringify(claims))+'.fixture');
  localStorage.setItem('solqaryn_user',global?'qa_global':'qa_empresa');
  localStorage.setItem('solqaryn_nombre_completo',global?'QA Plataforma':'QA Empresa');
  localStorage.setItem('solqaryn_rol','Administrador');
  localStorage.setItem('solqaryn_expira_en','2099-12-31T23:59:59Z');
  if(!global)localStorage.setItem('solqaryn_empresa_solicitada_id','9');
 },esPlataforma);
}
async function aceptar(page:Page){
 const dia=page.getByRole('dialog').last();await expect(dia).toBeVisible();
 await dia.locator('button.app-alert__confirm').click();
}
async function geometria(page:Page,card:Locator){
 for(const width of [320,390,768,1280,1920]){
  await page.setViewportSize({width,height:900});
  await expect(card).toBeVisible();
  const bounds=await card.evaluate(el=>{
   const r=el.getBoundingClientRect();
   const controls=[...el.querySelectorAll('button')].filter(b=>b.getClientRects().length);
   return {fit:el.scrollWidth<=el.clientWidth+2,inside:controls.every(b=>{const q=b.getBoundingClientRect();return q.left>=r.left-2&&q.right<=r.right+2;}),width:el.clientWidth,scroll:el.scrollWidth,overflow:[...el.querySelectorAll<HTMLElement>('*')].filter(x=>x.getClientRects().length&&x.getBoundingClientRect().right>r.right+2).map(x=>({tag:x.tagName,clase:x.className,w:Math.round(x.getBoundingClientRect().width)})).slice(0,10)};
  });
  expect(bounds.fit,`Ancho ${width}: ${JSON.stringify(bounds)}`).toBe(true);expect(bounds.inside,`Ancho ${width}: ${JSON.stringify(bounds)}`).toBe(true);
 }
}
test('QA configuración plataforma: tarjetas independientes, cinco redes y una sola gestión de empresas',async({page})=>{
 await iniciar(page,true);
 let global={id:1,revision:'g1',logoUrl:logoGlobal,nombreComercial:'SOLQARYN QA',razonSocial:'Plataforma QA',eslogan:'',
 nombreVisibleSistema:'SOLQARYN QA',descripcionSistema:'QA',mensajeLogin:'QA',copyright:'QA',mostrarCopyright:true,
 usarAnioAutomaticoCopyright:true,encabezadoActivo:true,piePaginaActivo:true,moneda:'HNL',zonaHoraria:'America/Tegucigalpa',
 formatoFecha:'dd/MM/yyyy',facebook:'https://www.facebook.com/qa-global',instagram:'https://www.instagram.com/qa-global',
 whatsApp:'+50499999999',tikTok:'https://www.tiktok.com/@qa-global',sitioWeb:'https://qa-global.example/'};
 const writes:Record<string,unknown>[]=[];
 let tenantReads=0;
 await page.route(u=>u.origin===api,async route=>{
  const req=route.request(),path=new URL(req.url()).pathname,method=req.method();
  if(path==='/auth/plataforma/capacidades')return route.fulfill({json:ok(['ConfiguracionPlataforma:Ver','ConfiguracionPlataforma:Editar','EmpresasPlataforma:Ver'])});
  if(path==='/empresa-configuracion/plataforma/capacidades')return route.fulfill({json:ok({ver:true,editar:true,crear:false,activar:false,desactivar:false})});
  if(path==='/empresa-configuracion/publica')return route.fulfill({json:ok(publica)});
  if(path==='/empresa-configuracion/logo'&&method==='POST'){global={...global,logoUrl:logoNuevo,revision:'g3'};return route.fulfill({json:ok(global)});}
  if(path==='/empresa-configuracion'&&method==='GET')return route.fulfill({json:ok(global)});
  if(path==='/empresa-configuracion'&&method==='PUT'){
   const b=req.postDataJSON();writes.push(b);
   expect(b.seccion).toBe('general');expect(b.revision).toBe('g1');expect(b.tikTok).toBe(global.tikTok);
   global={...global,nombreComercial:b.nombreComercial,revision:'g2'};return route.fulfill({json:ok(global)});
  }
  if(path==='/tema-visual')return route.fulfill({json:ok(colores)});
  if(path==='/automatizaciones/configuracion')return route.fulfill({json:ok(automatizacion)});
  if(path.startsWith('/empresa-configuracion/tenant/')||path==='/respaldos-empresa')tenantReads++;
  return route.fulfill({json:ok({})});
 });
 await page.goto('/plataforma/configuracion');
 const root=page.locator('app-configuracion');
 await expect(root.getByLabel('Nombre comercial',{exact:true})).toHaveValue(global.nombreComercial);
 await expectFaviconCircular(page,logoGlobal);
 for(const campo of ['Facebook','Instagram','WhatsApp','TikTok','Sitio web'])await expect(root.getByLabel(campo,{exact:true})).toBeVisible();
 await expect(root.getByText('Empresas registradas',{exact:true})).toHaveCount(0);
 await expect(root.locator('app-empresa-configuracion-tenant-card')).toHaveCount(0);
 await geometria(page,root.locator('.settings-section').first());
 await root.getByLabel('Nombre comercial',{exact:true}).fill('SOLQARYN QA edición');
 await root.getByLabel('TikTok',{exact:true}).fill('https://www.tiktok.com/@borrador-global');
 await root.getByRole('button',{name:'Guardar general',exact:true}).click();await aceptar(page);
 await expect(page.getByRole('dialog').last()).toContainText('Se guardó únicamente esta tarjeta.');
 await aceptar(page);
 await expect(root.getByLabel('Nombre comercial',{exact:true})).toHaveValue('SOLQARYN QA edición');
 await expect(root.getByLabel('TikTok',{exact:true})).toHaveValue('https://www.tiktok.com/@borrador-global');
 await root.getByRole('button',{name:'Cancelar cambios de redes',exact:true}).click();await aceptar(page);
 await expect(root.getByLabel('TikTok',{exact:true})).toHaveValue('https://www.tiktok.com/@qa-global');
 await root.locator('input#logo-file').setInputFiles({name:'qa.png',mimeType:'image/png',buffer:Buffer.from(logoNuevo.split(',')[1],'base64')});
 await root.getByRole('button',{name:'Guardar logo',exact:true}).click();await aceptar(page);
 await expectFaviconCircular(page,logoNuevo);
 await expect(page.getByRole('dialog').last()).toBeVisible();await aceptar(page);
 expect(writes).toHaveLength(1);expect(tenantReads).toBe(0);
});
test('QA configuración empresarial: datos propios, publicación sólo lectura y respaldo semanal',async({page})=>{
 await iniciar(page,false);
 let identidad={facebook:'https://www.facebook.com/qa-empresa',instagram:'https://www.instagram.com/qa-empresa',
 whatsApp:'+50498888888',tikTok:'https://www.tiktok.com/@qa-empresa',sitioWeb:'https://qa-empresa.example/',tema:colores};
 let empresa={empresaId:9,version:3,logoUrl:logoTenant,nombre:'Empresa QA',razonSocial:'Empresa QA',correoContacto:'qa@empresa.example',rtn:'',direccion:'',
 moneda:'HNL',zonaHoraria:'America/Tegucigalpa',impuestosJson:'{}',emisionJson:'{}',correoConfigurado:false,plantillasCorreo:[],identidadVisual:identidad};
 const publicacion={slug:'empresa-qa',publicada:false,slugAutorizado:true,slugHabilitado:false,slugPrivadoHabilitado:true,
 subdominioAutorizado:true,subdominioHabilitado:false,subdominioPrivadoHabilitado:false,dominioPropioAutorizado:true,
 dominioPropioHabilitado:false,dominioPropioPrivadoHabilitado:false,dominioPropio:'qa-empresa.example',estadoDominio:'pendiente',
 principal:'ninguna',principalConfigurada:'slug',version:'privada',desafioNombre:'qa-secreto-nombre',desafioValor:'qa-secreto-valor'};
 const writes:Record<string,unknown>[]=[];let globalReads=0;let publicacionWrites=0;
 await page.route(u=>u.origin===api,async route=>{
  const req=route.request(),path=new URL(req.url()).pathname,method=req.method();
  if(path==='/tenant-context/9')return route.fulfill({json:ok({usuarioId:1,empresaId:9,rolId:1,rolNombre:'Administrador',esAdministrador:true,esRevisionPlataforma:false})});
  if(path==='/tenant-context/9/identidad')return route.fulfill({json:ok({empresaId:9,nombre:'Empresa QA',logoUrl:empresa.logoUrl})});
  if(path==='/tenant-context/9/tema')return route.fulfill({json:ok(colores)});
  if(path==='/permisos/mis-permisos/empresa/9')return route.fulfill({json:ok({rol:'Administrador',esAdministrador:true,permisos:['Configuracion:Ver','Configuracion:Editar','Configuracion:VerRespaldos','Configuracion:GestionarRespaldos','Configuracion:DescargarRespaldo']})});
  if(path==='/empresa-configuracion/publica')return route.fulfill({json:ok(publica)});
  if(['/empresa-configuracion','/empresa-configuracion/plataforma/capacidades','/tema-visual','/automatizaciones/configuracion'].includes(path)){globalReads++;return route.fulfill({status:403,json:{success:false,message:'Ámbito no permitido'}});}
  if(path==='/empresa-configuracion/tenant/9/logo'&&method==='POST'){empresa={...empresa,logoUrl:logoNuevo,version:5};return route.fulfill({json:ok(empresa)});}
  if(path==='/empresa-configuracion/tenant/9'&&method==='GET')return route.fulfill({json:ok(empresa)});
  if(path==='/empresa-configuracion/tenant/9'&&method==='PUT'){
   const b=req.postDataJSON();writes.push(b);expect(b.seccion).toBe('redes');expect(b.version).toBe(3);expect(b.nombre).toBe('Empresa QA');
   identidad={...identidad,sitioWeb:b.identidadVisual.sitioWeb};empresa={...empresa,version:4,identidadVisual:identidad};return route.fulfill({json:ok(empresa)});
  }
  if(path==='/empresa-configuracion/tenant/9/tienda-publicada'){if(method!=='GET')publicacionWrites++;return route.fulfill({json:ok(publicacion)});}
  if(path==='/respaldos-empresa')return route.fulfill({json:ok({empresaId:9,contratado:true,operativo:false,limite:{copiasSemanales:1,retencionSemanas:2,maxBytes:104857600},agenda:{activa:false,diaUtc:1,horaUtc:10,version:'v1'},trabajos:[]})});
  return route.fulfill({json:ok({})});
 });
 await page.goto('/configuracion');
 const root=page.locator('app-empresa-configuracion-tenant-card');
 await expect(root.getByLabel('Nombre',{exact:true})).toHaveValue('Empresa QA');
 await expectFaviconCircular(page,logoTenant);
 await expect(page.getByText('Identidad global de la plataforma',{exact:true})).toHaveCount(0);
 for(const campo of ['Facebook','Instagram','WhatsApp de la empresa','TikTok','Sitio web'])await expect(root.getByLabel(campo,{exact:true})).toBeVisible();
 await geometria(page,root.locator('.tenant-settings-section').first());
 const pub=page.locator('app-tienda-publicacion-card');
 await expect(pub).toContainText('Modalidades de publicación contratadas');await expect(pub).toContainText('qa-empresa.example');
 await expect(pub.locator('input,mat-select')).toHaveCount(0);await expect(pub.getByRole('button')).toHaveCount(1);
 await expect(pub).not.toContainText('qa-secreto-valor');
 const b=page.locator('app-respaldo-empresa-card');await expect(b).toContainText('1 copia por semana');
 await expect(b.getByRole('button',{name:'Solicitar respaldo semanal'})).toBeDisabled();
 await root.getByLabel('Nombre',{exact:true}).fill('Borrador empresarial');
 await root.getByLabel('Sitio web',{exact:true}).fill('https://qa-empresa-nueva.example/');
 await root.getByRole('button',{name:'Guardar redes',exact:true}).click();await aceptar(page);
 await expect(page.getByRole('dialog').last()).toContainText('Se guardó únicamente esta tarjeta.');await aceptar(page);
 await expect(root.getByLabel('Nombre',{exact:true})).toHaveValue('Borrador empresarial');
 await expect(root.getByLabel('Sitio web',{exact:true})).toHaveValue('https://qa-empresa-nueva.example/');
 await root.getByRole('button',{name:'Cancelar cambios de datos',exact:true}).click();await aceptar(page);
 await expect(root.getByLabel('Nombre',{exact:true})).toHaveValue('Empresa QA');
 await root.locator('input[type=file]').setInputFiles({name:'qa.png',mimeType:'image/png',buffer:Buffer.from(logoNuevo.split(',')[1],'base64')});await aceptar(page);
 await expectFaviconCircular(page,logoNuevo);
 await expect(page.getByRole('dialog').last()).toBeVisible();await aceptar(page);
 expect(writes).toHaveLength(1);expect(publicacionWrites).toBe(0);expect(globalReads).toBe(0);
});
