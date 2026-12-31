import {test,expect} from '@playwright/test';
import {createHash,randomBytes} from 'node:crypto';
import {mkdir,writeFile} from 'node:fs/promises';
import {resolve} from 'node:path';
const api='https://solqaryn.onrender.com',admin='https://admin.solqarynqa.cloud',publicOrigin='https://solqarynqa.cloud';
if(process.env.CI!=='true'||process.env.GITHUB_REPOSITORY!=='solqaryn/Solqaryn'||process.env.GITHUB_REF!=='refs/heads/qa'||process.env.GITHUB_RUN_ATTEMPT!=='1')throw Error('QA_ONLY');
const env=JSON.parse(process.env.QA_AUD11_EPHEMERAL||'{}'),f=env.fixture??{},pw=env.passwords??{};
const prefix='qa.aud11.20261230a.',marker='QA AUD11 TEMP 20261230A',expectedBackend=process.env.QA_EXPECT_BACKEND_SHA,expectedAdmin=process.env.QA_EXPECT_ADMIN_SHA;
if(env.prefix!==prefix||env.marker!==marker||!/^[a-f0-9]{40}$/.test(expectedBackend??'')||!/^[a-f0-9]{40}$/.test(expectedAdmin??''))throw Error('EXACT_SCOPE');
for(const k of ['A','B']){const t=f[k];if(!t||!['empresa','usuario','product'].every(x=>Number.isSafeInteger(t[x])&&t[x]>0)||t.slug!=='qa-aud11-'+k.toLowerCase()||t.productName!==marker+' PRODUCTO '+k)throw Error('SYNTHETIC_SCOPE');}
if(f.A.empresa===f.B.empresa||['companyA','companyB','platform'].some(a=>typeof pw[a]!=='string'||pw[a].length<32))throw Error('SYNTHETIC_AUTH');
const out=resolve(process.env.RUNNER_TEMP!,'qa-aud11-auth');
const report:any={scope:'QA canonical identity only; no commercial mutation',result:'FAIL',sha:process.env.GITHUB_SHA,staff:[],clients:[],negatives:[],routes:[],backend:expectedBackend,admin:expectedAdmin};
const request=async(path:string,token?:string,tenant?:number,method='GET',body?:any)=>{
 const u=new URL(path,api);if(u.origin!==api)throw Error('API_SCOPE');
 const permitted=new Set(['/productos/'+f.A.product,'/productos/'+f.B.product,...['A','B'].map(k=>'/saas/plataforma/empresas/'+f[k].empresa+'/publicacion')]);
 if(!permitted.has(u.pathname)||!['GET','PUT'].includes(method)||method==='PUT'&&!u.pathname.endsWith('/publicacion'))throw Error('API_SCOPE');
 return fetch(u,{method,redirect:'manual',cache:'no-store',signal:AbortSignal.timeout(85000),headers:{accept:'application/json',origin:admin,...(token?{authorization:'Bearer '+token}:{}),...(tenant?{'x-empresa-id':String(tenant)}:{}),...(body?{'content-type':'application/json'}:{})},...(body?{body:JSON.stringify(body)}:{})});
};
const unwrap=async(r:any)=>{expect(r.status).toBe(200);let j=await r.json();expect(j.success).toBe(true);return j.data;};
const allowedFont=(url:string)=>url==='https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=Material+Icons&display=swap'||(new URL(url).origin==='https://fonts.gstatic.com'&&/\/s\/.*\.(woff2|woff)$/.test(new URL(url).pathname));
const scope=(id:number)=>createHash('sha256').update('solqaryn-public-scope-v1:'+id).digest('hex');
async function attachAdmin(ctx:any){
 ctx.setDefaultTimeout(30000);ctx.setDefaultNavigationTimeout(60000);
 await ctx.route('**/*',async(rt:any)=>{const r=rt.request(),u=new URL(r.url()),h=await r.allHeaders();if(allowedFont(r.url()))return r.method()==='GET'&&!h.authorization&&!h.cookie?rt.continue():rt.abort();
 if(u.origin!==admin)return rt.abort();if(['GET','HEAD','OPTIONS'].includes(r.method()))return rt.continue();
 return r.method()==='POST'&&['/api/auth/login','/api/auth/renovar','/api/auth/actividad','/api/auth/logout'].includes(u.pathname)?rt.continue():rt.abort();});
}
async function staffLogin(p:any,actor:string,tenant:number|null){
 const pResponse=p.waitForResponse((r:any)=>new URL(r.url()).pathname==='/api/auth/login'&&r.request().method()==='POST');
 await p.goto(admin+'/login');await p.locator('input[formcontrolname="nombreUsuario"]').fill(prefix+actor);await p.locator('input[formcontrolname="password"]').fill(pw[actor]);await p.locator('button[type="submit"]').click();
 const r=await pResponse;expect(r.status()).toBe(200);let j=await r.json();expect(j.success).toBe(true);let auth=j.data;
 expect(auth.nombreUsuario).toBe(prefix+actor);expect(auth.empresaEntradaId??null).toBe(tenant);expect(auth.sesionPlataforma).toBe(tenant===null);
 await p.waitForURL((u:URL)=>u.origin===admin&&u.pathname!=='/login');
 if(tenant===null)expect(new URL(p.url()).pathname).toMatch(/^\/plataforma(?:\/|$)/);
 await expect(p.locator('app-tenant-selector')).toHaveCount(0);
 return auth.token;
}
async function publish(token:string,k:string){
 let u='/saas/plataforma/empresas/'+f[k].empresa+'/publicacion';const old=await unwrap(await request(u,token));expect(old.publicada).toBe(false);expect(old.slug).toBe(f[k].slug);
 const edited=await unwrap(await request(u,token,undefined,'PUT',{slug:f[k].slug,publicada:true,subdominioHabilitado:false,dominioPropio:null,principal:'slug',version:old.version,slugHabilitado:true,dominioPropioHabilitado:false,slugAutorizado:true,subdominioAutorizado:false,dominioPropioAutorizado:false,slugPrivadoHabilitado:false,subdominioPrivadoHabilitado:false,dominioPropioPrivadoHabilitado:false}));
 expect(edited.publicada).toBe(true);expect(edited.slug).toBe(f[k].slug);expect(edited.subdominioHabilitado).toBe(false);expect(edited.dominioPropioHabilitado).toBe(false);
}
async function clientGuard(ctx:any,k:string){
 let base='/'+f[k].slug,s=scope(f[k].empresa);
 await ctx.route('**/*',async(rt:any)=>{const r=rt.request(),u=new URL(r.url()),h=await r.allHeaders(),m=r.method();if(allowedFont(r.url()))return m==='GET'&&!h.authorization&&!h.cookie?rt.continue():rt.abort();
 if(u.origin!==publicOrigin)return rt.abort();
 const path=(x:string|null)=>x===base||x?.startsWith(base+'/');
 if(u.pathname==='/servicio-publicacion-direccion')return m==='GET'&&path(u.searchParams.get('ruta'))?rt.continue():rt.abort();
 if(u.pathname.startsWith('/servicio-publico/')){
  if(!path(u.searchParams.get('ruta'))||h['x-storefront-scope']!==s||h.authorization||h['x-empresa-id'])return rt.abort();
  if(m==='GET')return rt.continue();
  return m==='POST'&&h.origin===publicOrigin&&['/servicio-publico/cuenta/registrar','/servicio-publico/cuenta/acceso','/servicio-publico/cuenta/logout'].includes(u.pathname)?rt.continue():rt.abort();
 }
 return m==='GET'&&(path(u.pathname)||/^\/(?:[A-Za-z0-9_-]+\.(?:js|css|ico|woff2|svg)|assets\/[A-Za-z0-9_./-]+)$/.test(u.pathname))?rt.continue():rt.abort();
 });
}
async function clientRegister(p:any,k:string,email:string,password:string){
 await p.goto(publicOrigin+'/'+f[k].slug+'/cuenta');await p.getByRole('tab',{name:'Crear cuenta'}).click();
 const form=p.locator('form').filter({has:p.locator('[formcontrolname="nombre"]')});
 await form.locator('[formcontrolname="nombre"]').fill(marker+' CLIENTE '+k);await form.locator('[formcontrolname="correo"]').fill(email);await form.locator('[formcontrolname="clave"]').fill(password);
 const res=p.waitForResponse((r:any)=>new URL(r.url()).pathname==='/servicio-publico/cuenta/registrar'&&r.request().method()==='POST');await form.getByRole('button',{name:'Crear cuenta',exact:true}).click();
 const rr=await res;expect(rr.status()).toBe(200);expect((await rr.json()).success).toBe(true);await expect(p.getByRole('button',{name:'Cerrar sesión'})).toBeVisible();
}
async function clientLogin(p:any,k:string,email:string,password:string,status:number){
 await p.goto(publicOrigin+'/'+f[k].slug+'/cuenta');
 const form=p.locator('form').filter({has:p.locator('[formcontrolname="clave"]')});await form.locator('[formcontrolname="correo"]').fill(email);await form.locator('[formcontrolname="clave"]').fill(password);
 const res=p.waitForResponse((r:any)=>new URL(r.url()).pathname==='/servicio-publico/cuenta/acceso'&&r.request().method()==='POST');await form.getByRole('button',{name:'Iniciar sesión',exact:true}).click();const r=await res;expect(r.status()).toBe(status);
 if(status===200){const j=await r.json();expect(j.success).toBe(true);expect(j.data.tipo).toBe('cliente');await expect(p.getByRole('button',{name:'Cerrar sesión'})).toBeVisible();}
 else await expect(p.getByRole('button',{name:'Cerrar sesión'})).toHaveCount(0);
}
test('AUD11 authenticated canonical QA, two tenants, no commerce',async({browser})=>{
 test.setTimeout(600000);await mkdir(out,{recursive:true});let stage='READINESS';
 try{
  const a=await fetch(api+'/health/ready',{redirect:'manual',cache:'no-store',signal:AbortSignal.timeout(85000)});expect(a.status).toBe(200);const aj=await a.json();expect(aj.status).toBe('ready');expect(aj.database).toBe('connected');
  const ar=await fetch(admin+'/api/health',{redirect:'manual',cache:'no-store',signal:AbortSignal.timeout(85000)});expect(ar.status).toBe(200);expect(ar.headers.get('x-solqaryn-backend-commit')).toBe(expectedBackend);expect(ar.headers.get('x-solqaryn-frontend-commit')).toBe(expectedAdmin);
  const root=await fetch(publicOrigin+'/',{redirect:'manual',cache:'no-store',signal:AbortSignal.timeout(45000)});expect(root.status).toBe(200);expect(root.headers.get('x-robots-tag')).toMatch(/noindex/i);
  const asset=await fetch(publicOrigin+'/main-4CL4RKRM.js',{redirect:'manual',cache:'no-store',signal:AbortSignal.timeout(45000)});expect(asset.status).toBe(200);expect(createHash('sha256').update(Buffer.from(await asset.arrayBuffer())).digest('hex')).toBe('4b4bf255d30343bf9f94b8844edfff2d23b47d24b623ff1f08d904a5d0ac0ea5');
  stage='PLATFORM_AUTH_PUBLICATION';
  // The platform actor is used via exact API only: do not load global menus or capture any real-company records.
  { const lr=await fetch(api+'/auth/login',{method:'POST',redirect:'manual',cache:'no-store',signal:AbortSignal.timeout(85000),headers:{'content-type':'application/json',origin:admin,referer:admin+'/login'},body:JSON.stringify({nombreUsuario:prefix+'platform',password:pw.platform,accesoDirecto:true})});
   let auth=await unwrap(lr);expect(auth.nombreUsuario).toBe(prefix+'platform');expect(auth.sesionPlataforma).toBe(true);expect(auth.empresaEntradaId??null).toBeNull();let token=auth.token;report.staff.push({actor:'platform',tenant:null,apiOnly:true});
   const deny=await request('/productos/'+f.A.product,token,f.A.empresa);expect([403,404]).toContain(deny.status);report.negatives.push('platform_cannot_read_company_product');
   for(const k of ['A','B'])await publish(token,k);
   token='';auth=null;
  }
  for(const k of ['A','B']){
   stage='STAFF_'+k;let ctx=await browser.newContext({viewport:{width:k==='A'?1280:390,height:900},serviceWorkers:'block'});
   try{await attachAdmin(ctx);let p=await ctx.newPage();let token=await staffLogin(p,'company'+k,f[k].empresa);report.staff.push({actor:'company'+k,tenant:f[k].empresa});
    const own=await unwrap(await request('/productos/'+f[k].product,token,f[k].empresa));expect(own.id).toBe(f[k].product);expect(own.nombre).toBe(f[k].productName);
    const other=k==='A'?'B':'A';const deny=await request('/productos/'+f[other].product,token,f[k].empresa);expect([403,404]).toContain(deny.status);report.negatives.push('foreign_product_'+k);
    const tamper=await request('/productos/'+f[other].product,token,f[other].empresa);expect([403,404]).toContain(tamper.status);report.negatives.push('foreign_header_'+k);
    const global=await request('/saas/plataforma/empresas/'+f[k].empresa+'/publicacion',token,f[k].empresa);expect([403,404]).toContain(global.status);report.negatives.push('company_cannot_use_platform_'+k);
    await p.screenshot({path:resolve(out,'staff-'+k+'.png'),fullPage:true});
   }finally{await ctx.close();}
   const route=await fetch(publicOrigin+'/servicio-publicacion-direccion?ruta=%2F'+f[k].slug+'%2Fcuenta',{redirect:'manual',cache:'no-store',signal:AbortSignal.timeout(45000)});expect(route.status).toBe(200);let data=await route.json();expect(data.slug).toBe(f[k].slug);expect(data.ambito).toBe(scope(f[k].empresa));expect(route.headers.get('x-robots-tag')).toMatch(/noindex/i);report.routes.push({tenant:f[k].empresa,slug:f[k].slug});
  }
  const mails={A:'aud11-a-'+process.env.GITHUB_RUN_ID+'@example.invalid',B:'aud11-b-'+process.env.GITHUB_RUN_ID+'@example.invalid'},passwords={A:'Qa!'+randomBytes(22).toString('hex'),B:'Qa!'+randomBytes(22).toString('hex')};
  for(const k of ['A','B'] as const){
   stage='CUSTOMER_REGISTER_'+k;let ctx=await browser.newContext({viewport:{width:390,height:844},serviceWorkers:'block'});try{await clientGuard(ctx,k);await clientRegister(await ctx.newPage(),k,mails[k],passwords[k]);}finally{await ctx.close();}
   stage='CUSTOMER_LOGIN_'+k;ctx=await browser.newContext({viewport:{width:390,height:844},serviceWorkers:'block'});try{await clientGuard(ctx,k);let p=await ctx.newPage();await clientLogin(p,k,mails[k],passwords[k],200);report.clients.push({tenant:f[k].empresa,authenticated:true});await p.screenshot({path:resolve(out,'customer-'+k+'.png'),fullPage:true});}finally{await ctx.close();}
  }
  for(const k of ['A','B'] as const){stage='CUSTOMER_CROSS_'+k;const other=k==='A'?'B':'A';let ctx=await browser.newContext({serviceWorkers:'block'});try{await clientGuard(ctx,k);await clientLogin(await ctx.newPage(),k,mails[other],passwords[other],401);report.negatives.push('foreign_customer_'+k);}finally{await ctx.close();}}
  stage='ANONYMOUS_DENIAL';const anon=await request('/productos/'+f.A.product);expect(anon.status).toBe(401);report.negatives.push('anonymous_admin');
  expect(report.staff).toHaveLength(3);expect(report.clients).toHaveLength(2);expect(report.routes).toHaveLength(2);expect(report.negatives).toHaveLength(10);
  report.result='PASS';
 }catch{report.stage=stage;throw Error('AUD11_QA_FAILED_'+stage);}finally{await writeFile(resolve(out,'result.json'),JSON.stringify(report,null,2)+'\n');}
});
