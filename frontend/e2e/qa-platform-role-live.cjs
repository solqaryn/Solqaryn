const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const url='https://solqarynqa-nu.vercel.app';
const fixture=JSON.parse(process.env.QA_PLATFORM_ROLE_CERT_FIXTURE||'{}');
if(process.env.GITHUB_REF!=='refs/heads/qa'||process.env.GITHUB_REPOSITORY!=='solqaryn/Solqaryn')throw Error('QA scope');
if(!fixture.actor?.usuario?.startsWith('qa.platform.review.')||!['global','empresaB','empleadoB'].every(k=>fixture[k]?.usuario?.startsWith('qa.cert.a7f349b6b00b.')))throw Error('Fixture scope');
const primaryCompanyId=Number(process.env.QA_PRIMARY_TEST_COMPANY_ID);assert(Number.isSafeInteger(primaryCompanyId)&&primaryCompanyId>0,'QA company fixture missing');
const out='test-results/qa-platform-live';fs.mkdirSync(out,{recursive:true});
async function login(browser,k){
 const context=await browser.newContext({viewport:{width:1280,height:900}});
 const page=await context.newPage();
 await page.goto(url+'/login',{waitUntil:'domcontentloaded',timeout:60000});
 await page.locator('input[formcontrolname="nombreUsuario"]').fill(fixture[k].usuario);
 await page.locator('input[formcontrolname="password"]').fill(fixture[k].password);
 await page.locator('button[type="submit"]').click();
 await page.waitForURL(u=>u.pathname!=='/login',{timeout:60000});
 if(new URL(page.url()).origin!==url)throw Error('Origin changed');
 return {context,page};
}
async function visible(p,role,name){const l=p.getByRole(role,{name,exact:true});await l.waitFor({state:'visible',timeout:25000});return l;}
async function geometry(page,label){for(const width of [320,390,1280]){await page.setViewportSize({width,height:900});const sizes=await page.evaluate(()=>({w:innerWidth,scroll:Math.max(document.documentElement.scrollWidth,document.body.scrollWidth)}));assert(sizes.scroll<=sizes.w+2,label+' viewport '+width+' overflow '+(sizes.scroll-sizes.w));}}
async function nav(page){await page.locator('aside nav a').first().waitFor({state:'attached',timeout:25000});return page.locator('aside nav a').evaluateAll(a=>a.map(x=>new URL(x.href).pathname));}
async function notSeen(p,path){await p.goto(url+path,{waitUntil:'domcontentloaded'});await p.waitForURL(u=>u.pathname!==path,{timeout:25000});assert.notEqual(new URL(p.url()).pathname,path);}
async function run(){
 const b=await chromium.launch({headless:true});
 try{
  const A=await login(b,'actor');let p=A.page;
  await p.waitForURL('**/plataforma',{timeout:25000});
  for(const label of ['Revisión de módulos','Roles y permisos','Usuarios','Empresas y módulos','Auditoría global'])await visible(p,'button',label);
  await geometry(p,'platform home');
  await (await visible(p,'button','Roles y permisos')).click();
  const roles=p.getByRole('dialog',{name:'Roles y permisos',exact:true});await roles.waitFor();await roles.getByRole('region',{name:'Tabla de roles globales'}).waitFor();await p.screenshot({path:out+'/01-roles.png'});
  await roles.getByRole('button',{name:'Cerrar',exact:true}).click();
  await (await visible(p,'button','Usuarios')).click();
  const usuarios=p.getByRole('dialog',{name:'Usuarios de plataforma',exact:true});await usuarios.getByRole('region',{name:'Tabla de usuarios de plataforma'}).waitFor();await p.screenshot({path:out+'/02-usuarios.png'});
  await usuarios.getByRole('button',{name:'Cerrar',exact:true}).click();
  await (await visible(p,'button','Revisión de módulos')).click();
  const rev=p.getByRole('dialog',{name:'Revisión de módulos del ERP',exact:true});await rev.waitFor();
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
  await geometry(p,'review shell');await p.screenshot({path:out+'/03-revision.png'});
  await volver.click();await p.locator('app-alert-dialog').getByRole('button',{name:'Descartar cambios',exact:true}).click();await p.waitForURL('**/plataforma',{timeout:30000});
  console.log('QA_LIVE_BROWSER_GLOBAL_REVIEW_PASS');await A.context.close();
  const G=await login(b,'global');p=G.page;await p.waitForURL('**/plataforma',{timeout:25000});await visible(p,'button','Roles y permisos');
  for(const name of ['Usuarios','Revisión de módulos','Empresas y módulos','Auditoría global'])assert.equal(await p.getByRole('button',{name,exact:true}).count(),0,'global limited menu');
  await p.screenshot({path:out+'/04-global-limitado.png'});await G.context.close();console.log('QA_LIVE_BROWSER_GLOBAL_LIMITED_PASS');
  const B=await login(b,'empresaB');p=B.page;let linksB=await nav(p);
  for(const link of ['/dashboard','/ventas','/roles','/usuarios','/permisos'])assert(linksB.includes(link),'B expected menu '+link);
  for(const link of ['/productos','/compras','/finanzas','/plataforma'])assert(!linksB.includes(link),'B foreign menu '+link);
  await notSeen(p,'/productos');await p.screenshot({path:out+'/05-administrador-empresa.png'});await B.context.close();console.log('QA_LIVE_BROWSER_COMPANY_ADMIN_PASS');
  const E=await login(b,'empleadoB');p=E.page;let le=await nav(p);
  for(const link of ['/dashboard','/ventas'])assert(le.includes(link),'employee expected menu '+link);
  for(const link of ['/usuarios','/roles','/permisos','/productos','/plataforma'])assert(!le.includes(link),'employee foreign menu '+link);
  await notSeen(p,'/roles');await p.screenshot({path:out+'/06-empleado.png'});await E.context.close();console.log('QA_LIVE_BROWSER_COMPANY_EMPLOYEE_PASS');
 }finally{await b.close();}
}
run().catch(e=>{console.error('QA_LIVE_BROWSER_FAIL',e.message);process.exitCode=1;});
