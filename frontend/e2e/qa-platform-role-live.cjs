const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const url='https://solqarynqa-nu.vercel.app';
const fixture=JSON.parse(process.env.QA_PLATFORM_ROLE_CERT_FIXTURE||'{}');
if(process.env.GITHUB_REF!=='refs/heads/qa'||process.env.GITHUB_REPOSITORY!=='solqaryn/Solqaryn')throw Error('QA scope');
if(!fixture.actor?.usuario?.startsWith('qa.platform.review.')||!['global','empresaB','empleadoB'].every(k=>fixture[k]?.usuario?.startsWith('qa.cert.a7f349b6b00b.')))throw Error('Fixture scope');
const primaryCompanyId=Number(process.env.QA_PRIMARY_TEST_COMPANY_ID);assert(Number.isSafeInteger(primaryCompanyId)&&primaryCompanyId>0,'QA company fixture missing');
const phase=process.env.QA_PLATFORM_ROLE_CERT_PHASE||'perfiles';assert(['perfiles','all'].includes(phase),'QA stage');
const out='test-results/qa-platform-live';fs.mkdirSync(out,{recursive:true});
async function login(browser,k){
 const context=await browser.newContext({viewport:{width:1280,height:900}});
 const page=await context.newPage();
 await page.goto(url+'/login',{waitUntil:'domcontentloaded',timeout:60000});
 await page.locator('input[formcontrolname="nombreUsuario"]').fill(fixture[k].usuario);
 await page.locator('input[formcontrolname="password"]').fill(fixture[k].password);
 const loginResponses=[];page.on('response',r=>{const u=new URL(r.url());if(r.request().method()==='POST'&&/\/auth\/login\/?$/i.test(u.pathname))loginResponses.push(r.status());});
 await page.locator('button[type="submit"]').click();
 try{await page.waitForURL(u=>u.pathname!=='/login',{timeout:60000});}catch(e){throw Error('Login '+k+' did not complete; HTTP status='+ (loginResponses.join(',')||'no login response')+'; no retry attempted');}
 if(new URL(page.url()).origin!==url)throw Error('Origin changed');
 return {context,page};
}
async function visible(p,role,name){const l=p.getByRole(role,{name,exact:true});await l.waitFor({state:'visible',timeout:25000});return l;}
const widths=[320,360,375,390,412,414,430,480,768,1024,1280,1440,1920,2048,2400,2560];
async function geometry(page,label,dialog,mask=[]){
 for(const width of widths){
  await page.setViewportSize({width,height:900});
  await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
  const sizes=await page.evaluate(()=>({w:innerWidth,scroll:Math.max(document.documentElement.scrollWidth,document.body.scrollWidth)}));
  assert(sizes.scroll<=sizes.w+2,label+' viewport '+width+' overflow '+(sizes.scroll-sizes.w));
  if(dialog){
   const inside=await dialog.evaluate(el=>({client:el.clientWidth,scroll:el.scrollWidth,body:Array.from(el.querySelectorAll('mat-dialog-content')).map(x=>({client:x.clientWidth,scroll:x.scrollWidth}))}));
   assert(inside.scroll<=inside.client+2,label+' modal '+width+' overflow '+(inside.scroll-inside.client));
   assert(inside.body.every(x=>x.scroll<=x.client+2),label+' contenido modal '+width+' overflow');
   if(width<=900){
    const stacks=await dialog.locator('.app-data-table--stacked').evaluateAll(tables=>tables.map(table=>{
     const row=table.querySelector('tbody > tr');
     if(!row||row.querySelector('td.empty'))return true;
     const r=row.getBoundingClientRect(),cells=[...row.querySelectorAll('td[data-label]')].filter(x=>getComputedStyle(x).display!=='none');
     return getComputedStyle(row).display==='grid'&&cells.length>0&&cells.every(cell=>cell.getBoundingClientRect().width>=r.width-30&&getComputedStyle(cell,'::before').content!=='none')&&[...row.querySelectorAll('button,a')].filter(x=>x.getClientRects().length).every(x=>{const b=x.getBoundingClientRect();return b.left>=r.left-1&&b.right<=r.right+1});
    }));
    assert(stacks.every(Boolean),label+' mobile table labels/cell width/actions '+width);
   }
   if([320,390,1280,1920].includes(width)){
    // Redact private values rather than overlaying the full (possibly scrolled) table.
    const redaction={
      'usuarios-globales': '[data-label="Usuario"],[data-label="Nombre completo"]',
      'empresas-planes':'[data-label="Empresa"],[data-label="Código"]',
      'gestion-empresas':'[data-label="Nombre"]',
      'auditoria-global':'.table-desktop tbody tr td:nth-child(2),.cards-mobile .audit-card-meta span:first-child',
      'revision-modulos':'.platform-modal-body select'
    }[label];
    const style=redaction?redaction+' { color:transparent !important; text-shadow:none !important; } '+redaction.split(',').map(x=>x+' > strong').join(',')+' { color:transparent !important; text-shadow:none !important; }':'';
    await page.screenshot({path:out+'/'+label+'-'+width+'.png',animations:'disabled',style});
   }
  }
 }
 await page.setViewportSize({width:1280,height:900});
 console.log('QA_LIVE_GEOMETRY_PASS '+label+' widths='+widths.join(','));
}
async function soloIcono(control,name){
 await control.waitFor({state:'visible',timeout:25000});
 assert.equal(await control.getAttribute('aria-label'),name);
 assert.equal(await control.getAttribute('title'),name);
 assert(await control.locator('mat-icon,svg').count()>=1);
 assert.equal(await control.evaluate(e=>Array.from(e.childNodes).filter(n=>n.nodeType===3).map(n=>n.textContent.trim()).filter(Boolean).join('')),'');
 await control.hover();const tooltip=control.page().locator('.mat-mdc-tooltip-surface').filter({hasText:name});await tooltip.waitFor({state:'visible',timeout:4000});
 await control.page().mouse.move(0,0);await tooltip.waitFor({state:'hidden',timeout:4000});
}
async function nav(page){await page.locator('aside nav a').first().waitFor({state:'attached',timeout:25000});return page.locator('aside nav a').evaluateAll(a=>a.map(x=>new URL(x.href).pathname));}
async function notSeen(p,path){await p.goto(url+path,{waitUntil:'domcontentloaded'});await p.waitForURL(u=>u.pathname!==path,{timeout:25000});assert.notEqual(new URL(p.url()).pathname,path);}
async function dashboardReady(p,label){const t=Date.now();await p.locator('#dashboard-title').waitFor({timeout:90000});console.log('QA_LIVE_DASHBOARD_VISIBLE '+label+' millis='+ (Date.now()-t)+' (not performance certification)');}
async function run(){
 // Render QA is free-tier; readiness is an explicit prerequisite, not a login retry.
 const ready=await fetch('https://solqaryn.onrender.com/health/ready',{signal:AbortSignal.timeout(20000)});assert.equal(ready.status,200,'QA API not ready; do not attempt login');const readiness=await ready.json();assert.equal(readiness.status,'ready','QA API readiness invalid');assert.equal(readiness.database,'connected','QA database not ready');console.log('QA_LIVE_API_READINESS_PASS');
 const b=await chromium.launch({headless:true});
 try{
  const A=await login(b,'actor');let p=A.page;
  await p.waitForURL('**/plataforma',{timeout:25000});
  for(const label of ['Revisión de módulos','Roles y permisos','Usuarios','Empresas y módulos','Auditoría global'])await visible(p,'button',label);
  if(phase==='all'){
  await geometry(p,'platform home');
  await (await visible(p,'button','Roles y permisos')).click();
  const roles=p.getByRole('dialog',{name:'Roles y permisos',exact:true});await roles.waitFor();await roles.getByRole('region',{name:'Tabla de roles globales'}).waitFor();await soloIcono(roles.getByRole('button',{name:'Nuevo rol',exact:true}),'Nuevo rol');await geometry(p,'roles-globales',roles);
  await roles.getByRole('button',{name:'Cerrar',exact:true}).click();
  await (await visible(p,'button','Usuarios')).click();
  const usuarios=p.getByRole('dialog',{name:'Usuarios de plataforma',exact:true});await usuarios.getByRole('region',{name:'Tabla de usuarios de plataforma'}).waitFor();await soloIcono(usuarios.getByRole('button',{name:'Nuevo usuario',exact:true}),'Nuevo usuario');await geometry(p,'usuarios-globales',usuarios,[usuarios.locator('tbody tr td:nth-child(1),tbody tr td:nth-child(2)')]);
  await usuarios.getByRole('button',{name:'Cerrar',exact:true}).click();
  await (await visible(p,'button','Empresas y módulos')).click();
  const planes=p.getByRole('dialog',{name:'Empresas y módulos',exact:true});await planes.getByRole('region',{name:'Tabla de planes de módulos'}).waitFor();
  await soloIcono(planes.getByRole('button',{name:'Nuevo plan',exact:true}),'Nuevo plan');
  await geometry(p,'empresas-planes',planes,[planes.locator('tbody tr td:nth-child(1)')]);
  await planes.getByRole('button',{name:'Gestionar empresas',exact:true}).click();
  const empresas=p.getByRole('dialog',{name:'Gestionar empresas',exact:true});await empresas.locator('app-empresa-administracion-card tbody tr').first().waitFor();
  await soloIcono(empresas.getByRole('button',{name:'Nueva empresa',exact:true}),'Nueva empresa');
  await geometry(p,'gestion-empresas',empresas,[empresas.locator('tbody tr td:nth-child(1),tbody tr td:nth-child(2)')]);
  await empresas.getByRole('button',{name:'Cerrar',exact:true}).click();
  await planes.getByRole('button',{name:'Cerrar',exact:true}).click();
  await (await visible(p,'button','Auditoría global')).click();
  const auditoria=p.getByRole('dialog',{name:'Auditoría global',exact:true});
  await auditoria.locator('app-auditoria-list mat-paginator').waitFor();
  assert.equal(await auditoria.locator('app-reportes-administrativos').count(),0,'global audit must not instantiate company reports');
  await geometry(p,'auditoria-global',auditoria,[auditoria.locator('.table-desktop tbody tr td:nth-child(2),.cards-mobile .audit-card-meta span:first-child')]);
  await auditoria.getByRole('button',{name:'Cerrar',exact:true}).click();
  }else console.log('QA_LIVE_CONTINUATION: 8 superficies de plataforma acreditadas en run 51797275910; comprobar retorno y perfiles limitados');
  await (await visible(p,'button','Revisión de módulos')).click();
  const rev=p.getByRole('dialog',{name:'Revisión de módulos del ERP',exact:true});await rev.waitFor();await rev.locator('select').waitFor({state:'visible'});
  if(phase==='all')await geometry(p,'revision-modulos',rev,[rev.locator('select')]);
  const select=rev.locator('select');assert.equal(await select.count(),1,'review company control must be unique');
  await select.waitFor({state:'visible',timeout:25000});
  const handle=await select.elementHandle();
  await p.waitForFunction(({element,id})=>Array.from(element.options).some(o=>Number(o.value.split(':').at(-1)?.trim())===id),{element:handle,id:primaryCompanyId},{timeout:25000});
  const opciones=await select.locator('option').evaluateAll(nodes=>nodes.map(n=>({value:n.value,label:n.textContent?.trim()})));
  const target=opciones.filter(o=>Number(o.value.split(':').at(-1)?.trim())===primaryCompanyId);assert.equal(target.length,1,'QA company not authorized in review catalog');
  await select.selectOption({value:target[0].value});await rev.locator('input[maxlength="250"]').fill('Certificación visual sintética QA');
  const links=rev.locator('.module-grid button');assert(await links.count()>=31,'review catalog incomplete');
  await rev.getByRole('button',{name:'Dashboard',exact:true}).click();
  await p.locator('app-alert-dialog').getByRole('button',{name:'Abrir formulario',exact:true}).click();
  await p.waitForURL('**/dashboard',{timeout:45000});
  const volver=await visible(p,'button','Volver a plataforma');assert.equal(await volver.getAttribute('title'),'Volver a plataforma');assert.equal(await volver.locator('svg').count(),1);
  if(phase==='all')await geometry(p,'revision-shell');await dashboardReady(p,'revision');await p.screenshot({path:out+'/03-revision.png',animations:'disabled',style:'.dashboard-shell article,.dashboard-shell .metric-grid { visibility:hidden !important; }'});
  await volver.click();await p.locator('app-alert-dialog').getByRole('button',{name:'Descartar cambios',exact:true}).click();await p.waitForURL('**/plataforma',{timeout:30000});
  console.log('QA_LIVE_BROWSER_GLOBAL_REVIEW_PASS');await A.context.close();
  const G=await login(b,'global');p=G.page;await p.waitForURL('**/plataforma',{timeout:25000});await visible(p,'button','Roles y permisos');
  for(const name of ['Usuarios','Revisión de módulos','Empresas y módulos','Auditoría global'])assert.equal(await p.getByRole('button',{name,exact:true}).count(),0,'global limited menu');
  await geometry(p,'global-limitado');await p.getByText('Cargando permisos y configuración...', {exact:true}).waitFor({state:'hidden',timeout:30000});await p.screenshot({path:out+'/04-global-limitado.png',animations:'disabled'});await G.context.close();console.log('QA_LIVE_BROWSER_GLOBAL_LIMITED_PASS');
  const B=await login(b,'empresaB');p=B.page;let linksB=await nav(p);
  for(const link of ['/dashboard','/ventas','/roles','/usuarios','/permisos'])assert(linksB.includes(link),'B expected menu '+link);
  for(const link of ['/productos','/compras','/finanzas','/plataforma'])assert(!linksB.includes(link),'B foreign menu '+link);
  await notSeen(p,'/productos');await geometry(p,'administrador-empresa');await dashboardReady(p,'empresaB');await p.screenshot({path:out+'/05-administrador-empresa.png',animations:'disabled',style:'.dashboard-shell article,.dashboard-shell .metric-grid { visibility:hidden !important; }'});await B.context.close();console.log('QA_LIVE_BROWSER_COMPANY_ADMIN_PASS');
  const E=await login(b,'empleadoB');p=E.page;let le=await nav(p);
  for(const link of ['/dashboard','/ventas'])assert(le.includes(link),'employee expected menu '+link);
  for(const link of ['/usuarios','/roles','/permisos','/productos','/plataforma'])assert(!le.includes(link),'employee foreign menu '+link);
  await notSeen(p,'/roles');await geometry(p,'empleado-empresa');await dashboardReady(p,'empleadoB');await p.screenshot({path:out+'/06-empleado.png',animations:'disabled',style:'.dashboard-shell article,.dashboard-shell .metric-grid { visibility:hidden !important; }'});await E.context.close();console.log('QA_LIVE_BROWSER_COMPANY_EMPLOYEE_PASS');
 }finally{await b.close();}
}
run().catch(e=>{console.error('QA_LIVE_BROWSER_FAIL',e.message);process.exitCode=1;});
