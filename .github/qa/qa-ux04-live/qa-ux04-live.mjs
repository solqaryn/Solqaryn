import {createRequire} from 'node:module';
import {resolve} from 'node:path';
const require=createRequire(resolve('frontend/package.json')); const {chromium}=require('playwright');
const origin='https://solqarynqa-nu.vercel.app'; const sha='100555c5bc5599b658f0ea4eaf6be5e06ee02228';
const requirePass=(cond,label)=>{if(!cond)throw Error(label);};
const fixture=JSON.parse(process.env.QA_UX04_LIVE_FIXTURE||'{}');
requirePass(process.env.GITHUB_REPOSITORY==='solqaryn/Solqaryn'&&process.env.GITHUB_REF==='refs/heads/qa','QA scope');
requirePass(/^ux04j[a-f0-9]{10}$/.test(fixture.tag)&&Array.isArray(fixture.actors)&&fixture.actors.length===2,'fixture shape');
for(const [i,a] of fixture.actors.entries())requirePass(a.user===fixture.tag+['a','b'][i]&&typeof a.password==='string'&&a.password.length>=35&&Number.isSafeInteger(a.tenant)&&a.tenant>0,'fixture actor');
requirePass(fixture.actors[0].tenant!==fixture.actors[1].tenant,'fixture tenant isolation');
const wait=ms=>new Promise(r=>setTimeout(r,ms));
let ready=false;
for(let i=0;i<6;i++){try{const r=await fetch(origin+'/api/health/ready',{redirect:'error',signal:AbortSignal.timeout(30_000)});const j=await r.json();ready=r.ok&&r.headers.get('x-solqaryn-environment')==='QA'&&j.status==='ready'&&j.database==='connected';if(ready)break;}catch{}await wait(3000);}
requirePass(ready,'QA readiness');
const h=await fetch(origin+'/api/health',{redirect:'error',signal:AbortSignal.timeout(30_000)});requirePass(h.ok&&h.headers.get('x-solqaryn-environment')==='QA'&&h.headers.get('x-solqaryn-backend-commit')===sha&&h.headers.get('x-solqaryn-frontend-commit')===sha,'exact deployed SHA');console.log('QA_UX04_LIVE_SHA=PASS');
const browser=await chromium.launch({headless:true});
const routeMatch=(r,path,method)=>{const u=new URL(r.url());return u.origin===origin&&u.pathname==='/api'+path&&r.request().method()===method;};
const read=async(r,label)=>{requirePass(r.ok(),label+' HTTP '+r.status());const j=await r.json();requirePass(j.success===true&&j.data!=null,label);return j.data;};
async function open(actor,width){const ctx=await browser.newContext({baseURL:origin,viewport:{width,height:900},acceptDownloads:true});
 await ctx.route('**/*',route=>{const u=new URL(route.request().url());return u.origin===origin?route.continue():route.abort();});
 const p=await ctx.newPage();await p.goto('/login',{timeout:90_000});await p.locator('input[formcontrolname="nombreUsuario"]').fill(actor.user);await p.locator('input[formcontrolname="password"]').fill(actor.password);
 const login=p.waitForResponse(r=>routeMatch(r,'/auth/login','POST'),{timeout:90_000});await p.locator('button[type="submit"]').click();const loginData=await read(await login,'synthetic login');requirePass(typeof loginData.token==='string','token handle');
 const selector=p.locator('app-tenant-selector');await Promise.race([p.waitForURL(u=>u.pathname==='/dashboard',{timeout:90_000}),selector.waitFor({state:'visible',timeout:90_000})]);if(await selector.isVisible()){await selector.getByLabel('ID de empresa',{exact:true}).fill(String(actor.tenant));await selector.getByRole('button',{name:'Entrar a la empresa',exact:true}).click();}
 await p.waitForURL(u=>u.pathname==='/dashboard',{timeout:90_000});
 const api=await ctx.request.get(origin+'/api/tenant-context/'+actor.tenant,{headers:{Authorization:'Bearer '+loginData.token,'X-Empresa-Id':String(actor.tenant)},maxRedirects:0});const resolved=await read(api,'context');requirePass(resolved.empresaId===actor.tenant,'context exact');
 const perms=await read(await ctx.request.get(origin+'/api/permisos/mis-permisos/empresa/'+actor.tenant,{headers:{Authorization:'Bearer '+loginData.token,'X-Empresa-Id':String(actor.tenant)},maxRedirects:0}),'permission');
 requirePass(Array.isArray(perms.permisos)&&perms.permisos.includes('Clientes:Ver'),'reader scope');
 await p.goto('/clientes',{timeout:90_000});return {ctx,p,loginData,perms:perms.permisos};}
try{
 const a=await open(fixture.actors[0],390);requirePass(a.perms.includes('Clientes:Exportar'),'explicit existing admin grant');const own='=1+1 '+fixture.tag,foreign='@OTRA '+fixture.tag;
 const host=a.p.locator('app-clientes-list');await host.getByText(own,{exact:true}).waitFor({timeout:90_000});requirePass(await host.getByText(foreign,{exact:true}).count()===0,'foreign absent');
 requirePass(await a.p.evaluate(()=>document.documentElement.scrollWidth-innerWidth)<=2,'responsive 390');
 const filter=host.getByRole('textbox').first();await filter.fill(fixture.tag);await host.getByText(own,{exact:true}).waitFor();
 const exportar=host.getByRole('button',{name:'Exportar CSV',exact:true});requirePass(await exportar.isEnabled(),'admin export enabled');let count=0;a.p.on('download',()=>count++);
 await exportar.click();const dialog=a.p.locator('app-alert-dialog');await dialog.getByRole('heading',{name:'Confirmar exportación de clientes',exact:true}).waitFor();requirePass(count===0,'no pre-confirm download');await dialog.getByRole('button',{name:'Volver',exact:true}).click();await dialog.waitFor({state:'detached'});requirePass(count===0,'cancel download');
 await exportar.click();await dialog.getByRole('heading',{name:'Confirmar exportación de clientes',exact:true}).waitFor();const dl=a.p.waitForEvent('download',{timeout:60_000});const fresh=a.p.waitForResponse(r=>routeMatch(r,'/permisos/mis-permisos/empresa/'+fixture.actors[0].tenant,'GET'),{timeout:60_000});await dialog.getByRole('button',{name:'Exportar CSV',exact:true}).click();requirePass((await read(await fresh,'fresh permission')).permisos.includes('Clientes:Exportar'),'fresh permission');const d=await dl;const stream=await d.createReadStream();const parts=[];for await(const c of stream)parts.push(Buffer.from(c));const csv=Buffer.concat(parts).toString('utf8');requirePass(csv.includes('"\''+own+'"')&&!csv.includes(foreign)&&!csv.includes('other@example.invalid')&&csv.trim().split(/\r?\n/).length===2&&count===1,'exact synthetic CSV');await d.delete();console.log('QA_UX04_LIVE_EXPORT_CANCEL_AND_CONFIRM=PASS');
 const b=await open(fixture.actors[1],1280);requirePass(!b.perms.includes('Clientes:Exportar'),'viewer restricted');const bhost=b.p.locator('app-clientes-list');await bhost.getByText(foreign,{exact:true}).waitFor({timeout:90_000});requirePass(await bhost.getByText(own,{exact:true}).count()===0,'company B isolation');requirePass(await bhost.getByRole('button',{name:'Exportar CSV',exact:true}).isDisabled(),'viewer export denied');requirePass(await b.p.evaluate(()=>document.documentElement.scrollWidth-innerWidth)<=2,'responsive 1280');
 const cross=await a.ctx.request.get(origin+'/api/tenant-context/'+fixture.actors[1].tenant,{headers:{Authorization:'Bearer '+a.loginData.token,'X-Empresa-Id':String(fixture.actors[1].tenant)},maxRedirects:0});requirePass([403,404].includes(cross.status()),'foreign context rejected');console.log('QA_UX04_LIVE_PERMISSIONS_ISOLATION=PASS');await b.ctx.close();await a.ctx.close();console.log('QA_UX04_LIVE_BROWSER=PASS');
} catch(e){let msg=String(e?.message??'unknown');for(const x of fixture.actors)msg=msg.split(x.password).join('[redacted]');console.error('QA_UX04_LIVE_BROWSER=FAIL',msg.replace(/Bearer\s+\S+/g,'[redacted]').slice(0,180));process.exitCode=1;} finally {await browser.close();}
