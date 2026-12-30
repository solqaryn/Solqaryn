import { test, expect, type Page, type Locator, type TestInfo } from '@playwright/test';
import { writeFileSync } from 'node:fs';
import { CAMPOS_TEMA } from '../src/app/core/models/tema-visual.model';
import { RESPONSIVE_VIEWPORTS } from '../src/app/testing/qa-responsive-catalog';

const front='http://127.0.0.1:4200',api='http://localhost:5005';
if(process.env.CI!=='true'||process.env.GITHUB_REPOSITORY!=='solqaryn/Solqaryn'||process.env.GITHUB_REF!=='refs/heads/qa'||process.env.PLAYWRIGHT_TEST_BASE_URL!==front)throw Error('QA aislado exclusivamente');
const ok=(data:unknown)=>({success:true,data,message:'OK',errors:[]});
const pag=(items:unknown[])=>({items,total:items.length,pagina:1,tamano:25});
const p100=(items:unknown[])=>({items,page:1,pageSize:100,totalCount:items.length,totalPages:items.length?1:0});
const colores={colorPrimario:'#0369a1',colorSecundario:'#075985',colorAcento:'#f97316',fondoPrincipal:'#f3f7fb',fondoTarjetas:'#ffffff',menuLateral:'#08131f',barraSuperior:'#ffffff',encabezados:'#0f172a',botonesPrincipales:'#0369a1',textoPrincipal:'#111827',textoSecundario:'#5b6472',colorExito:'#059669',colorAdvertencia:'#d97706',colorError:'#dc2626',colorInformacion:'#2563eb'};
const publica={id:1,revision:'qa',nombreVisibleSistema:'SOLQARYN QA',nombreComercial:'SOLQARYN QA',razonSocial:'QA',descripcionSistema:'QA',mensajeLogin:'QA',copyright:'QA',moneda:'HNL',zonaHoraria:'America/Tegucigalpa',formatoFecha:'dd/MM/yyyy',mostrarCopyright:true,usarAnioAutomaticoCopyright:true,encabezadoActivo:true,encabezadoTexto:'Operación de ejemplo QA',piePaginaActivo:true,piePaginaTexto:'Pie de ejemplo QA'};
const caps=['ConfiguracionPlataforma:Ver','ConfiguracionPlataforma:Crear','ConfiguracionPlataforma:Editar','ConfiguracionPlataforma:Activar','ConfiguracionPlataforma:Desactivar','RolesPlataforma:Ver'];
const empresa=9;
type Respuesta={status?:number,json:unknown};
const fail:Respuesta={status:503,json:{success:false,message:'Consulta sintética no disponible',errors:[]}};
const success=(data:unknown):Respuesta=>({json:ok(data)});
const espera=()=>{let release:()=>void=()=>{};const pending=new Promise<void>(r=>{release=r;});return{pending,release}};
type Fixture=(path:string,method:string)=>Promise<Respuesta|null>;

async function entorno(page:Page,global:boolean,fixture:Fixture){
 let forbidden=0;
 await page.addInitScript(({global,empresa})=>{
  if(location.origin!=='http://127.0.0.1:4200')return;
  const claims=global?{id:1,sesionPlataforma:'true'}:{id:2,empresaEntrada:empresa};
  localStorage.setItem('solqaryn_token','fixture.'+btoa(JSON.stringify(claims))+'.fixture');
  localStorage.setItem('solqaryn_user',global?'qa_global':'qa_empresa');
  localStorage.setItem('solqaryn_nombre_completo','Usuario QA sintético');
  localStorage.setItem('solqaryn_rol','Administrador');
  localStorage.setItem('solqaryn_expira_en','2099-12-31T23:59:59Z');
  if(!global)localStorage.setItem('solqaryn_empresa_solicitada_id',String(empresa));
 },{global,empresa});
 await page.route('**/*',async route=>{
  const req=route.request(),url=new URL(req.url()),path=url.pathname,m=req.method();
  if(url.origin===front)return route.continue();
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
  if(path===`/tenant-context/${empresa}`)return route.fulfill({json:ok({usuarioId:2,empresaId:empresa,rolId:1,rolNombre:'Administrador',esAdministrador:true,esRevisionPlataforma:false})});
  if(path===`/tenant-context/${empresa}/identidad`)return route.fulfill({json:ok({empresaId:empresa,nombre:'Empresa QA'})});
  if(path===`/permisos/mis-permisos/empresa/${empresa}`)return route.fulfill({json:ok({rol:'Administrador',esAdministrador:true,permisos:['Configuracion:Ver','ActivosFijos:Ver','MovimientosInventario:Ver','Compras:Ver','Ventas:Ver']})});
  if(path===`/empresa-configuracion/tenant/${empresa}/tienda-publicada`)return route.fulfill({json:ok({slug:'empresa-qa',publicada:false,slugAutorizado:true,slugHabilitado:false,slugPrivadoHabilitado:true,subdominioAutorizado:false,subdominioHabilitado:false,subdominioPrivadoHabilitado:false,dominioPropioAutorizado:false,dominioPropioHabilitado:false,dominioPropioPrivadoHabilitado:false,principal:'ninguna',principalConfigurada:'slug',estadoDominio:'pendiente',version:'qa-1'})});
  if(path==='/respaldos-empresa')return route.fulfill({json:ok({empresaId:empresa,contratado:true,operativo:false,limite:{copiasSemanales:1,retencionSemanas:2,maxBytes:104857600},agenda:{activa:false,diaUtc:1,horaUtc:10,version:'v1'},trabajos:[]})});
  if(path===`/empresa-configuracion/tenant/${empresa}`)return route.fulfill({json:ok({empresaId:empresa,version:1,nombre:'Empresa QA',moneda:'HNL',zonaHoraria:'America/Tegucigalpa',impuestosJson:'{}',emisionJson:'{}',correoConfigurado:false,plantillasCorreo:[],identidadVisual:{tema:colores}})});
  if(path.startsWith('/geografia/') && !path.endsWith('/resumen'))return route.fulfill({json:ok(pag([]))});
  return route.fulfill({json:ok({})});
 });
 return ()=>expect(forbidden,'ninguna escritura real o simulada de negocio').toBe(0);
}

const paletas=['Institucional','Elegante','Natural','Festiva','Moderna','Borgoña','Esmeralda','Zafiro','Ciruela','Tierra','Champagne','Salvia','Turquesa','Rojo','Verde','Dorado','Blanco','Plata','Azul'];
const grupos=[paletas.slice(0,5),paletas.slice(5,10),paletas.slice(10,15),paletas.slice(15)];
async function click(page:Page,target:Locator){
 await expect(target).toBeEnabled();
 await target.evaluate(x=>x.scrollIntoView({block:'center',inline:'nearest',behavior:'instant'}));
 await target.click({timeout:12000});
}
async function editorListo(page:Page){
 await page.goto('/plataforma/configuracion');
 const editor=page.getByRole('region',{name:'Editor de identidad visual',exact:true});
 await expect(editor).toBeVisible();
 await expect(page.getByRole('heading',{name:'Verificación de contactos',exact:true})).toBeVisible();
 await expect(page.locator('app-alert-dialog')).toHaveCount(0);
 await click(page,editor.getByRole('button',{name:'Filtrar Todas',exact:true}));
 await expect(editor.locator('.palette-grid .palette-card:not(.custom)')).toHaveCount(19);
 return editor;
}
type Medida={selector:string,text:string,foreground:string,background:string,ratio:number,min:number,type:string};
async function contraste(frame:Locator):Promise<Medida[]>{
 // Wait for the rendered navigation/state, including finite CSS transitions;
 // infinite skeleton/loader animation is not a reason to defer measurement.
 await frame.evaluate(async root=>{
  await new Promise<void>(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r())));
  const a=document.getAnimations().filter(x=>{const e=x.effect;if(!(e instanceof KeyframeEffect)||!(e.target instanceof Element))return false;
   return (root.contains(e.target)||e.target.contains(root))&&e.getTiming().iterations!==Infinity&&x.playState==='running';});
  if(a.length)await Promise.race([Promise.allSettled(a.map(x=>x.finished)),new Promise<void>(r=>setTimeout(r,1200))]);
  await new Promise<void>(r=>requestAnimationFrame(()=>r()));
 });
 return frame.evaluate(root=>{
  type RGBA=[number,number,number,number];
  const canvas=document.createElement('canvas');canvas.width=canvas.height=1;
  const ctx=canvas.getContext('2d',{willReadFrequently:true});if(!ctx)throw Error('canvas');
  const rgba=(color:string):RGBA=>{ctx.clearRect(0,0,1,1);ctx.fillStyle='#000';ctx.fillStyle=color;ctx.fillRect(0,0,1,1);const v=ctx.getImageData(0,0,1,1).data;return[v[0],v[1],v[2],v[3]/255]};
  const blend=(f:RGBA,b:RGBA):RGBA=>{const a=f[3]+b[3]*(1-f[3]);if(!a)return[0,0,0,0];return [(f[0]*f[3]+b[0]*b[3]*(1-f[3]))/a,(f[1]*f[3]+b[1]*b[3]*(1-f[3]))/a,(f[2]*f[3]+b[2]*b[3]*(1-f[3]))/a,a]};
  const rgb=(x:RGBA)=>x[3]===1?'rgb('+x.slice(0,3).map(Math.round).join(',')+')':'rgba('+x.slice(0,3).map(Math.round).join(',')+','+x[3].toFixed(3)+')';
  const bg=(x:Element):RGBA=>{
   let p:Element|null=x, stack:RGBA[]=[];
   while(p){const s=getComputedStyle(p),c=rgba(s.backgroundColor);if(s.backgroundImage!=='none'&&c[3]<1)throw Error('superficie no sólida en preview');stack.push(c);if(c[3]===1)break;p=p.parentElement;}
   return stack.reverse().reduce((acc,v)=>blend(v,acc),[255,255,255,1] as RGBA);
  };
  const lum=(x:RGBA)=>{const c=x.slice(0,3).map(n=>{const f=n/255;return f<=.04045?f/12.92:((f+.055)/1.055)**2.4});return .2126*c[0]+.7152*c[1]+.0722*c[2]};
  const ratio=(fg:RGBA,b:RGBA)=>{const f=lum(blend(fg,b)),g=lum(b);return (Math.max(f,g)+.05)/(Math.min(f,g)+.05)};
  const rows:Medida[]=[];
  const visible=(x:Element)=>{const r=x.getBoundingClientRect(),s=getComputedStyle(x);return r.width>0&&r.height>0&&s.visibility!=='hidden'&&s.display!=='none'};
  for(const x of root.querySelectorAll('*')){
   if(!visible(x)||x.closest(':disabled,[aria-disabled="true"]')||x.getBoundingClientRect().width<=1||x.getBoundingClientRect().height<=1)continue;
   const isIcon=x.tagName==='MAT-ICON',isInput=x.tagName==='INPUT';
   const txt=isInput?(x as HTMLInputElement).value:Array.from(x.childNodes).filter(n=>n.nodeType===Node.TEXT_NODE).map(n=>n.textContent?.trim()??'').join(' ').trim();
   if(!isIcon&&!txt)continue;
   // All preview data is synthetic. Do not credit decorative swatches or skeleton.
   const s=getComputedStyle(x),back=bg(x),front=rgba(s.color),size=parseFloat(s.fontSize),weight=parseInt(s.fontWeight,10);
   const min=isIcon||size>=24||size>=18.66&&weight>=700?3:4.5;
   rows.push({selector:x.tagName.toLowerCase()+'.'+String(x.className).split(' ')[0],text:txt.slice(0,64),foreground:rgb(front),background:rgb(back),ratio:ratio(front,back),min,type:isIcon?'icono':'texto'});
  }
  const focus=root.querySelector('.sample-focus');
  if(focus&&visible(focus)){const st=getComputedStyle(focus),b=bg(focus.parentElement!),f=rgba(st.outlineColor);rows.push({selector:'.sample-focus',text:'Contorno ilustrativo',foreground:rgb(f),background:rgb(b),ratio:ratio(f,b),min:3,type:'foco'});}
  const active=document.activeElement;
  if(active&&root.contains(active)&&active.matches(':focus-visible')&&!active.matches('main')){
   const st=getComputedStyle(active),b=bg(active.parentElement!),f=rgba(st.outlineColor);
   if(st.outlineStyle!=='none'&&parseFloat(st.outlineWidth)>0)rows.push({selector:'foco real',text:active.getAttribute('aria-label')||'Control',foreground:rgb(f),background:rgb(b),ratio:ratio(f,b),min:3,type:'foco'});
  }
  return rows;
 });
}
function guardar(info:TestInfo,data:unknown){writeFileSync(info.outputPath('contrast.json'),JSON.stringify(data,null,2));}
for(const [index,nombres] of grupos.entries())test('AUD03 paletas renderizadas grupo '+(index+1),async({page},info)=>{
 test.setTimeout(240000);
 const finish=await entorno(page,true,async()=>null),metrics:unknown[]=[];
 try{
  const editor=await editorListo(page),frame=editor.locator('.preview-frame');
  const initial=await page.evaluate(()=>getComputedStyle(document.documentElement).getPropertyValue('--color-primary').trim());
  for(const name of nombres){
   await click(page,editor.getByRole('button',{name,exact:true}));
   await expect(editor.locator('.palette-status strong')).toHaveText(name);
   await expect(editor.locator('[data-contraste-guardar]')).toHaveAttribute('data-contraste-guardar','ok');
   for(const [width,height,device] of [[1280,900,'Escritorio'],[390,844,'Móvil']] as const){
    await page.setViewportSize({width,height});
    const d=editor.getByRole('button',{name:device,exact:true});await click(page,d);await expect(d).toHaveAttribute('aria-pressed','true');
    for(const surface of ['ERP','Web pública']){
     const selected=editor.getByRole('button',{name:surface,exact:true});await click(page,selected);
     await expect(selected).toHaveAttribute('aria-pressed','true');
     await expect(frame.locator(surface==='ERP'?'.sample-erp':'.sample-public')).toBeVisible();
     await expect(frame.locator(surface==='ERP'?'.sample-public':'.sample-erp')).toHaveCount(0);
     const rows=await contraste(frame);
     expect(rows.length, name+' '+surface+' '+width).toBeGreaterThanOrEqual(surface==='ERP'?15:7);
     const bad=rows.filter(x=>x.ratio+1e-6<x.min);
     metrics.push({name,width,device,surface,rows,bad});
     expect.soft(bad,name+' '+surface+' '+width+' contraste insuficiente').toEqual([]);
     if(['Institucional','Elegante','Natural','Festiva','Moderna'].includes(name)&&width===1280)await frame.screenshot({path:info.outputPath(name+'-'+(surface==='ERP'?'erp':'web')+'.png')});
    }
   }
   expect(await page.evaluate(()=>getComputedStyle(document.documentElement).getPropertyValue('--color-primary').trim()),'borrador no modifica tema global').toBe(initial);
  }
  finish();
 }finally{guardar(info,metrics);}
});
test('AUD03 negativo contraste, reenvío cero y movimiento reducido',async({page},info)=>{
 test.setTimeout(120000);
 const finish=await entorno(page,true,async()=>null);
 const editor=await editorListo(page),frame=editor.locator('.preview-frame');
 await click(page,editor.getByRole('button',{name:'Institucional',exact:true}));
 await click(page,editor.getByRole('button',{name:'ERP',exact:true}));
 const input=editor.getByLabel('Texto principal en formato hexadecimal',{exact:true});
 const group=editor.locator('details.visual-group:has(input[aria-label="Texto principal en formato hexadecimal"])');
 await expect(group).toHaveCount(1);
 if(await group.getAttribute('open')===null)await click(page,group.locator('summary'));
 await expect(input).toBeVisible();await expect(input).toBeEnabled();await input.fill('#ffffff',{timeout:10000});
 await expect(editor.locator('[data-contraste-guardar]')).toHaveAttribute('data-contraste-guardar','bloqueado');
 await expect(editor.getByRole('button',{name:'Guardar colores',exact:true})).toBeDisabled();
 const insuf=await editor.locator('li[data-contraste="bajo"]').count();expect(insuf).toBeGreaterThan(0);
 await editor.screenshot({path:info.outputPath('negativo.png')});
 const saved=editor.getByRole('button',{name:'Guardado',exact:true});await click(page,saved);await expect(saved).toHaveAttribute('aria-pressed','true');
 const guardado=await contraste(frame);expect(guardado.filter(x=>x.ratio+1e-6<x.min)).toEqual([]);
 await page.emulateMedia({reducedMotion:'reduce'});
 const skeleton=frame.locator('.sample-skeleton');
 await expect(skeleton).toBeVisible();const motion=await skeleton.evaluate(x=>({name:getComputedStyle(x).animationName,duration:getComputedStyle(x).animationDuration}));
 expect(motion.name).toBe('none');
 await click(page,editor.getByRole('button',{name:'Borrador',exact:true}));
 await expect(editor.getByRole('status').filter({hasText:'Cambios sin guardar'})).toBeVisible();
 finish();guardar(info,{insuf,guardado,motion,writes:0});
});

const runtimeThemes=[
 {name:'Institucional',tema:colores},
 {name:'Elegante',tema:{...colores,colorPrimario:'#0b2d62',colorSecundario:'#0f766e',colorAcento:'#e9dec7',fondoPrincipal:'#f5f6f7',menuLateral:'#0b203c',botonesPrincipales:'#0b2d62'}},
 {name:'Natural',tema:{...colores,colorPrimario:'#14532d',colorSecundario:'#3f7850',colorAcento:'#d8c7a6',fondoPrincipal:'#f8f5ed',menuLateral:'#143c29',botonesPrincipales:'#14532d'}},
 {name:'Festiva',tema:{...colores,colorPrimario:'#991b1b',colorSecundario:'#166534',colorAcento:'#eab308',fondoPrincipal:'#fffaf0',menuLateral:'#451a1a',botonesPrincipales:'#991b1b'}},
 {name:'Moderna',tema:{...colores,colorPrimario:'#1d4ed8',colorSecundario:'#087b92',colorAcento:'#a78bfa',fondoPrincipal:'#f5f7fb',menuLateral:'#172554',botonesPrincipales:'#1d4ed8'}},
 {name:'Oscura sintética',tema:{...colores,colorPrimario:'#38bdf8',colorSecundario:'#0e7490',colorAcento:'#fde68a',fondoPrincipal:'#111827',fondoTarjetas:'#0f172a',menuLateral:'#020617',barraSuperior:'#1e293b',encabezados:'#f8fafc',botonesPrincipales:'#38bdf8',textoPrincipal:'#f8fafc',textoSecundario:'#cbd5e1',colorExito:'#4ade80',colorAdvertencia:'#facc15',colorError:'#f87171',colorInformacion:'#7dd3fc'}}
];
async function medirEstado(page:Page,scope:Locator,state:string,metrics:unknown[],info:TestInfo){
 for(const [width,height] of [[390,844],[1280,900]] as const){
  await page.setViewportSize({width,height});
  const rows=await contraste(scope);expect(rows.length,state+' '+width).toBeGreaterThan(0);if(state.includes('foco'))expect.soft(rows.some(r=>r.type==='foco'),'contorno real medido '+state).toBe(true);
  const bad=rows.filter(x=>x.ratio+1e-6<x.min);metrics.push({state,width,rows,bad});
  expect.soft(bad,state+' '+width+' contraste insuficiente').toEqual([]);
  if(width===1280&&state.includes('error'))await scope.screenshot({path:info.outputPath(state+'.png')});
 }
}
async function tabReal(page:Page,el:Locator){
 await expect(el).toBeEnabled();
 for(let i=0;i<100;i++){await page.keyboard.press('Tab');if(await el.count()!==1)throw Error('control ausente');if(await el.evaluate(x=>document.activeElement===x)){await expect(el).toBeFocused();expect(await el.evaluate(x=>x.matches(':focus-visible')||x.classList.contains('cdk-keyboard-focused'))).toBe(true);return;}}
 throw Error('No accedido por Tab');
}
async function avisoYError(page:Page,target:Locator){
 await Promise.race([target.waitFor({state:'visible',timeout:12000}),page.locator('app-alert-dialog').waitFor({state:'visible',timeout:12000})]);
 const a=page.locator('app-alert-dialog');if(await a.isVisible()){await a.locator('button.app-alert__confirm').click({timeout:10000});await expect(a).toBeHidden();}
 await expect(target).toBeVisible();
}
async function shell(page:Page,metrics:unknown[],info:TestInfo){
 for(const [selector,label] of [['header.topbar','cabecera'],['#main-sidebar','menú'],['footer.app-footer','pie']]){
  const x=page.locator(selector);await page.setViewportSize({width:1280,height:900});
  await expect(x).toBeVisible();const rows=await contraste(x);expect(rows.length,label).toBeGreaterThan(0);const bad=rows.filter(r=>r.ratio+1e-6<r.min);metrics.push({state:label,width:1280,rows,bad});expect.soft(bad,label+' contraste insuficiente').toEqual([]);
 }
}
for(const theme of runtimeThemes)for(const global of [true,false])test('AUD03 runtime '+theme.name+' '+(global?'plataforma':'empresa'),async({page},info)=>{
 test.setTimeout(120000);let mode:'normal'|'hold'|'data'='normal';const wait=espera(),metrics:unknown[]=[];
 const finish=await entorno(page,global,async path=>{
  if(path==='/tema-visual'||path===`/tenant-context/${empresa}/tema`)return success(theme.tema);
  if(global&&path==='/roles/plataforma'){
   if(mode==='hold'){await wait.pending;return fail;}
   return success(mode==='data'?[{id:8,nombre:'Rol sintético',descripcion:'Lectura QA',cantidadUsuarios:0,cantidadPermisos:1,activo:true,esSistema:false,esAdministrador:false}]:[]);
  }
  if(!global&&path===`/empresas/${empresa}/activos-fijos`){if(mode==='hold'){await wait.pending;return fail;}return success(p100([]));}
  return null;
 });
 try{
  if(!global)mode='hold';
  await page.goto(global?'/plataforma':'/activos-fijos');
  await expect.poll(()=>page.evaluate(()=>getComputedStyle(document.documentElement).getPropertyValue('--color-primary').trim())).toBe(theme.tema.colorPrimario);
  await shell(page,metrics,info);
  if(global){
   const trigger=page.getByRole('button',{name:'Roles y permisos',exact:true});await expect(trigger).toBeEnabled();
   await medirEstado(page,page.locator('.platform-hub'),'hub',metrics,info);
   mode='hold';await click(page,trigger);
   const d=page.locator('mat-dialog-container:not(:has(app-alert-dialog))').last();await expect(d).toBeVisible();const id=await d.getAttribute('id');expect(id).toBeTruthy();const modal=page.locator('#'+id);
   await expect(modal.getByText('Cargando información de plataforma…',{exact:true})).toBeVisible();await medirEstado(page,modal,'roles-carga',metrics,info);
   wait.release();await avisoYError(page,modal.getByRole('alert').first());
   await medirEstado(page,modal,'roles-error',metrics,info);
   const retry=modal.getByRole('button',{name:'Reintentar consulta de plataforma',exact:true});await tabReal(page,retry);await medirEstado(page,modal,'roles-foco',metrics,info);
   mode='data';await page.keyboard.press('Enter');await expect(modal.getByText('Rol sintético',{exact:true})).toBeVisible();await medirEstado(page,modal,'roles-recuperado',metrics,info);
  }else{
   const panel=page.locator('main.patrimonio');await expect(panel.getByText('Cargando registros…',{exact:true})).toBeVisible();await medirEstado(page,panel,'activos-carga',metrics,info);wait.release();
   await expect(panel.getByRole('alert')).toBeVisible();await expect(panel.getByRole('button',{name:'Actualizar listado',exact:true})).toBeEnabled();await medirEstado(page,panel,'activos-error',metrics,info);
   const retry=panel.getByRole('button',{name:'Actualizar listado',exact:true});await tabReal(page,retry);await medirEstado(page,panel,'activos-foco',metrics,info);
   mode='data';await page.keyboard.press('Enter');await expect(panel.getByText('No hay activos registrados para esta consulta.',{exact:true})).toBeVisible();await medirEstado(page,panel,'activos-vacio',metrics,info);
  }
  finish();
 }finally{wait.release();guardar(info,metrics)}
});

test('AUD03 runtime Oscura sintética catálogo geográfico',async({page},info)=>{
 test.setTimeout(120000);let mode:'empty'|'hold'='empty';const wait=espera(),metrics:unknown[]=[];
 const theme=runtimeThemes.find(x=>x.name==='Oscura sintética')!.tema;
 const finish=await entorno(page,true,async path=>{
  if(path==='/tema-visual')return success(theme);
  if(path==='/geografia/plataforma/paises')return success(pag([]));
  if(path==='/geografia/plataforma/fuentes'){if(mode==='hold'){await wait.pending;return fail;}return success(pag([]));}
  return null;
 });
 try{
  await page.goto('/plataforma/configuracion');await expect(page.getByRole('heading',{name:'Verificación de contactos',exact:true})).toBeVisible();await expect(page.locator('app-alert-dialog')).toHaveCount(0);
  await expect.poll(()=>page.evaluate(()=>getComputedStyle(document.documentElement).getPropertyValue('--color-primary').trim())).toBe(theme.colorPrimario);
  await click(page,page.getByRole('button',{name:'Abrir catálogo geográfico',exact:true}));
  const d=page.locator('mat-dialog-container:not(:has(app-alert-dialog))').last();await expect(d).toBeVisible();
  const id=await d.getAttribute('id');expect(id).toBeTruthy();const modal=page.locator('#'+id);
  mode='hold';await click(page,modal.getByRole('button',{name:'Crear registro geográfico',exact:true}));
  await expect(modal.getByText('Consultando referencias…',{exact:true})).toBeVisible();await medirEstado(page,modal,'geo-carga',metrics,info);
  wait.release();await avisoYError(page,modal.getByText('No se pudo consultar la referencia. Reintenta la búsqueda.',{exact:true}));await medirEstado(page,modal,'geo-error',metrics,info);
  const retry=modal.getByRole('button',{name:'Buscar referencias para el formulario',exact:true});
  await expect(page.locator('app-alert-dialog')).toHaveCount(0);
  // Begin at the adjacent, rendered search field with a real click, then
  // navigate to its action with Tab (AUD02 separately verified the whole modal path).
  const buscar=modal.getByRole('region',{name:'Selección de fuente y referencias',exact:true}).getByRole('textbox',{name:'Buscar',exact:true});
  await click(page,buscar);await expect(buscar).toBeFocused();
  await page.keyboard.press('Tab');await expect(retry).toBeFocused();
  expect(await retry.evaluate(x=>x.matches(':focus-visible')||x.classList.contains('cdk-keyboard-focused'))).toBe(true);
  await medirEstado(page,modal,'geo-foco',metrics,info);
  mode='empty';await page.keyboard.press('Enter');await expect(modal.getByText('No hay fuentes para la búsqueda.',{exact:true})).toBeVisible();await medirEstado(page,modal,'geo-vacio',metrics,info);
  finish();
 }finally{wait.release();guardar(info,metrics)}
});

test('AUD03 runtime primario y botón diferentes en pestañas patrimoniales',async({page},info)=>{
 test.setTimeout(120000);
 const tema={...colores,colorPrimario:'#0f172a',colorSecundario:'#1e3a8a',botonesPrincipales:'#facc15'};
 let activos=0,tipos=0;
 const finish=await entorno(page,false,async path=>{
  if(path==='/tema-visual'||path===`/tenant-context/${empresa}/tema`)return success(tema);
  if(path===`/empresas/${empresa}/activos-fijos`){activos++;return success(p100([]));}
  if(path===`/empresas/${empresa}/activos-fijos/tipos`){tipos++;return success(p100([]));}
  return null;
 });
 const results:unknown[]=[];
 try{
  await page.goto('/activos-fijos');
  await expect.poll(()=>page.evaluate(()=>getComputedStyle(document.documentElement).getPropertyValue('--color-button').trim())).toBe(tema.botonesPrincipales);
  const nav=page.getByRole('navigation',{name:'Registro patrimonial',exact:true});
  const a=nav.getByRole('button',{name:'Activos registrados',exact:true}),b=nav.getByRole('button',{name:'Categorías',exact:true});
  const panel=page.locator('main.patrimonio');
  for(const width of [390,1280]){
   await page.setViewportSize({width,height:900});
   for(const [btn,other,text] of [[a,b,'No hay activos registrados para esta consulta.'],[b,a,'No hay categorías patrimoniales registradas.']] as const){
    if(await btn.getAttribute('aria-pressed')!=='true'){await tabReal(page,btn);await page.keyboard.press('Enter');}
    await expect(panel.getByText(text,{exact:true})).toBeVisible();
    await expect(btn).toHaveAttribute('aria-pressed','true');await expect(other).toHaveAttribute('aria-pressed','false');
    const rows=await contraste(nav);const selected=await btn.evaluate(x=>({background:getComputedStyle(x).backgroundColor,color:getComputedStyle(x).color}));
    expect(selected.background,'fondo del botón no del primario').toBe('rgb(250, 204, 21)');
    expect(rows.filter(x=>x.ratio+1e-6<x.min)).toEqual([]);
    results.push({width,selected:text,style:selected,rows});
    if(await btn.evaluate(x=>document.activeElement===x))expect(rows.some(r=>r.type==='foco')).toBe(true);
    await nav.screenshot({path:info.outputPath('tabs-'+width+'-'+(btn===a?'activos':'categorias')+'.png')});
   }
  }
  expect(activos).toBeGreaterThan(1);expect(tipos).toBeGreaterThan(1);finish();
 }finally{guardar(info,results)}
});
