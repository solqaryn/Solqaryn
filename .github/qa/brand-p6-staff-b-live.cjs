'use strict';
const {chromium}=require('playwright'),assert=require('node:assert/strict'),{mkdir,writeFile}=require('node:fs/promises');
const ROOT='https://solqarynqa.cloud',ADMIN='https://solqarynqa-nu.vercel.app',SLUG='qa-vitrina-p6',secret=process.env.SOLQARYN_QA_VITRINA_P6_STAFF_TEMP,main=process.env.EXPECTED_PUBLIC_MAIN;assert.ok(secret&&secret.length>=32);assert.match(main||'',/^main-[A-Z0-9]+\.js$/);
(async()=>{
 const browser=await chromium.launch({headless:true,args:['--no-sandbox']});let p,phase='publication';const seen=[];
 try{
  const c=await browser.newContext({viewport:{width:390,height:844}});p=await c.newPage();
  const reg=await c.request.get(ROOT+'/servicio-publicacion-direccion?'+new URLSearchParams({ruta:'/'+SLUG}),{timeout:35000});assert.equal(reg.status(),200);const r=await reg.json();assert.equal(r.slug,SLUG);assert.equal(r.basePath,'/'+SLUG);
  const page=await p.goto(ROOT+'/'+SLUG+'/cuenta',{waitUntil:'domcontentloaded',timeout:35000});assert.equal(page.status(),200);assert.ok((await page.text()).includes(main));await p.getByRole('link',{name:r.portada.identidad.nombreComercial+', inicio',exact:true}).waitFor({timeout:35000});
  await p.getByLabel('Correo o usuario').fill('qa_vitrina_p6_final');await p.getByLabel('Contraseña',{exact:true}).fill(secret);
  p.on('response',res=>{const u=new URL(res.url());if(/(?:entrada-publica\/(?:preparar|canjear)|tenant-context\/196|permisos\/mis-permisos\/empresa\/196|cuenta\/acceso|\/categorias$)/.test(u.pathname)){seen.push({path:u.pathname,status:res.status()});}});
  phase='role route';const ct=p.waitForResponse(res=>new URL(res.url()).pathname.endsWith('/tenant-context/196')&&res.status()===200,{timeout:55000}),pt=p.waitForResponse(res=>new URL(res.url()).pathname.endsWith('/permisos/mis-permisos/empresa/196')&&res.status()===200,{timeout:55000});
  const start=Date.now();await p.getByRole('button',{name:'Iniciar sesión',exact:true}).click();
  // The lowest allowed ERP route is Categorías, not /perfil (which is reserved for no permitted routes).
  await p.waitForURL(ADMIN+'/categorias',{timeout:55000});const cx=(await(await ct).json()).data,perm=(await(await pt).json()).data;
  assert.equal(cx.empresaId,196);assert.equal(cx.esAdministrador,false);assert.ok(perm.permisos.includes('Categorias:Ver'));assert.ok(perm.permisos.includes('Categorias:Editar'));assert.ok(!perm.permisos.includes('Dashboard:Ver'));assert.equal(await p.locator('app-tenant-selector').count(),0);
  await p.getByRole('heading',{name:/Categorías/i}).first().waitFor({timeout:35000});console.log('P6_STAFF_B_ROLE_ROUTE_PASS empresa=196 ruta=/categorias ms='+String(Date.now()-start));
  phase='deny dashboard';await p.goto(ADMIN+'/dashboard',{waitUntil:'domcontentloaded',timeout:35000});await p.waitForURL(ADMIN+'/categorias',{timeout:55000});await p.getByRole('heading',{name:/Categorías/i}).first().waitFor({timeout:35000});assert.equal(await p.locator('app-tenant-selector').count(),0);console.log('P6_STAFF_B_DASHBOARD_DENIED_PASS');
  await mkdir('test-results/brand-p6-staff-b',{recursive:true});await writeFile('test-results/brand-p6-staff-b/result.json',JSON.stringify({company:196,allowedRoute:'/categorias',dashboardDenied:true,permissions:['Categorias:Ver','Categorias:Editar'],observedResponses:seen},null,2));console.log('P6_STAFF_B_FINAL_PASS');await c.close();
 }catch(e){console.error('P6_STAFF_B_FAILURE',phase,e.name,String(e.message).replaceAll(secret,'[oculta]').split('\n').slice(0,12).join(' ').slice(0,800),p?new URL(p.url()).pathname:'no page',JSON.stringify(seen));process.exitCode=1;}finally{await browser.close();}
})();
