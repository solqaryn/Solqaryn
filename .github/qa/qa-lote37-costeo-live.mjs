import {createRequire} from 'node:module';
import {resolve,join} from 'node:path';
import {writeFileSync} from 'node:fs';
const require=createRequire(resolve('frontend/package.json'));
const {chromium,request}=require('playwright');
const {expect:baseExpect}=require('@playwright/test');
const expect=baseExpect.configure({timeout:30000});
const origin='https://solqarynqa-nu.vercel.app';
const chunks=[];for await(const chunk of process.stdin)chunks.push(chunk);
const spec=JSON.parse(Buffer.concat(chunks).toString('utf8'));
function check(ok,label){if(!ok)throw Error('QA_ASSERT:'+label);}
check(process.env.CI==='true'&&process.env.GITHUB_REPOSITORY==='solqaryn/Solqaryn'&&process.env.GITHUB_REF==='refs/heads/qa'&&process.env.GITHUB_RUN_ATTEMPT==='1'&&process.env.GITHUB_EVENT_NAME==='push'&&process.env.GITHUB_WORKFLOW==='QA - Lote 37 certificacion LIVE','QA scope');
for(const [actor,suffix] of [[spec.a,'A'],[spec.b,'B']]){
  check(new RegExp('^qui'+process.env.GITHUB_RUN_ID+'[a-f0-9]{12}'+suffix+'$').test(actor.user)&&Number.isSafeInteger(actor.tenant)&&actor.tenant>0&&Number.isSafeInteger(actor.id)&&actor.id>0&&Number.isSafeInteger(actor.role)&&actor.role>0&&typeof actor.password==='string','fixture identity');
}
check(spec.a.tenant!==spec.b.tenant&&spec.a.id!==spec.b.id&&spec.tag===spec.a.user.slice(0,-1)&&spec.tag===spec.b.user.slice(0,-1),'distinct fixtures');
const widthsList=[320,360,375,390,412,414,430,480,768,1024,1280,1440,1920,2048,2400,2560];
const trace='/trazabilidad-inventario',reports='/inventario/reportes',center='/centro-reportes';
const num=x=>typeof x==='number'&&Number.isFinite(x);
const id=x=>{check(Number.isSafeInteger(x?.id)&&x.id>0,'positive id');return x.id;};
const equal=(a,b)=>JSON.stringify(a,(_,v)=>v&&typeof v==='object'&&!Array.isArray(v)?Object.fromEntries(Object.keys(v).sort().map(k=>[k,v[k]])):v)===JSON.stringify(b,(_,v)=>v&&typeof v==='object'&&!Array.isArray(v)?Object.fromEntries(Object.keys(v).sort().map(k=>[k,v[k]])):v);
const pageItems=x=>{check(Array.isArray(x?.items)&&Number.isSafeInteger(x.totalCount)&&x.totalCount>=x.items.length&&Number.isSafeInteger(x.page)&&Number.isSafeInteger(x.pageSize),'page contract');return x.items;};
const isoDate=x=>typeof x==='string'?x.slice(0,10):null;
const makeQuery=(p,q)=>p+'?'+new URLSearchParams(Object.entries(q).map(([k,v])=>[k,String(v)])).toString();
async function envelope(res,status=200){
  check(res.headers()['x-solqaryn-environment']==='QA','QA response');
  check(res.status()===status,'HTTP expected '+status+' received '+res.status());
  if(status>=400)return null;
  const j=await res.json();check(j.success===true&&Object.prototype.hasOwnProperty.call(j,"data"),'envelope');return j.data;
}
async function api(c,method,path,data,status=200,headers=undefined){
  check(path.startsWith('/')&&!path.startsWith('//'),'relative API path');
  const r=await c.fetch(origin+'/api'+path,{method,data,headers,maxRedirects:0,maxRetries:method==='GET'?2:0,timeout:method==='POST'&&path==='/auth/login'?95000:45000,failOnStatusCode:false});
  return envelope(r,status);
}
async function deny(c,method,path,data,statuses){
  const r=await c.fetch(origin+'/api'+path,{method,data,maxRedirects:0,maxRetries:0,timeout:45000,failOnStatusCode:false});
  check(r.headers()['x-solqaryn-environment']==='QA'&&statuses.includes(r.status()),'denial status '+r.status());
}
const anon=await request.newContext({ignoreHTTPSErrors:false});
async function authenticate(s,synthetic=true){
  const auth=await api(anon,'POST','/auth/login',{nombreUsuario:s.user,password:s.password});
  check(typeof auth.token==='string'&&typeof auth.nombreUsuario==='string'&&auth.nombreUsuario.toLowerCase()===s.user.toLowerCase(),'authenticated identity');
  const c=await request.newContext({extraHTTPHeaders:{Authorization:'Bearer '+auth.token,'X-Empresa-Id':String(s.tenant),Accept:'application/json'},ignoreHTTPSErrors:false});
  try{
    const m=await api(c,'GET','/tenant-context/'+s.tenant);
    check(m.empresaId===s.tenant&&(!synthetic||(m.usuarioId===s.id&&m.rolId===s.role&&!m.esAdministrador)),'verified tenant');
    return c;
  }catch(e){await c.dispose();throw e;}
}
function reply(p,method,path){
  return p.waitForResponse(r=>{const u=new URL(r.url());return u.origin===origin&&u.pathname==='/api'+path&&r.request().method()===method;},{timeout:method==='POST'&&path==='/auth/login'?105000:60000});
}
const browser=await chromium.launch({headless:true,timeout:30000});
let permit=null,blocked=0,externalBlocked=0;
async function browserContext(actor,writes=false){
  const context=await browser.newContext({viewport:{width:1280,height:900},timezoneId:'UTC',serviceWorkers:'block'});
  await context.route('**/*',async route=>{
    const req=route.request(),u=new URL(req.url()),method=req.method();
    if(u.origin!==origin){externalBlocked++;return route.abort();}
    if(['GET','HEAD','OPTIONS'].includes(method)||(method==='POST'&&['/api/auth/login','/api/auth/renovar'].includes(u.pathname)))return route.continue();
    if(writes&&permit&&method===permit.method&&u.pathname==='/api'+permit.path){
      const h=await req.allHeaders();let ok=false;
      try{ok=h['x-empresa-id']===String(actor.tenant)&&h.authorization?.startsWith('Bearer ')&&equal(req.postDataJSON(),permit.body);}catch{}
      if(ok){permit=null;return route.continue();}
    }
    blocked++;return route.abort();
  });
  try{
    const p=await context.newPage();p.setDefaultTimeout(45000);p.setDefaultNavigationTimeout(60000);
    await p.goto(origin+'/login',{waitUntil:'domcontentloaded'});
    const form=p.locator('app-login form[aria-labelledby="login-title"]');await expect(form).toBeVisible();
    await form.locator('input[autocomplete="username"]').fill(actor.user);
    await form.locator('input[autocomplete="current-password"]').fill(actor.password);
    const [login]=await Promise.all([reply(p,'POST','/auth/login'),form.locator('button[type="submit"]').click()]);
    check((await envelope(login)).nombreUsuario.toLowerCase()===actor.user.toLowerCase(),'browser identity');
    await p.locator('#empresa-id').fill(String(actor.tenant));
    const [membership]=await Promise.all([reply(p,'GET','/tenant-context/'+actor.tenant),p.getByRole('button',{name:'Entrar a la empresa',exact:true}).click()]);
    const m=await envelope(membership);check(m.empresaId===actor.tenant&&(!actor.id||m.usuarioId===actor.id),'browser membership');
    await p.waitForURL(u=>u.origin===origin&&u.pathname!=='/login');
    return {context,page:p};
  }catch(e){await context.close();throw e;}
}
async function ui(p,method,path,button,body,status){
  check(permit===null,'no overlapping UI mutation');
  permit={method,path,body};
  try{
    await expect(button).toBeEnabled();
    const [response]=await Promise.all([reply(p,method,path),button.click()]);
    check(permit===null,'exact authorized UI request consumed');
    return envelope(response,status);
  }finally{permit=null;}
}
async function widthCheck(p,host){
  for(const width of widthsList){
    await p.setViewportSize({width,height:900});await expect(host).toBeVisible();
    await expect.poll(()=>p.evaluate(()=>Math.max(document.documentElement.scrollWidth,document.body.scrollWidth)-document.documentElement.clientWidth)).toBeLessThanOrEqual(2);
  }
  await p.setViewportSize({width:1280,height:900});
}
async function go(p,route,selector){
  await p.goto(origin+route,{waitUntil:'domcontentloaded'});
  await p.waitForURL(u=>u.origin===origin&&u.pathname===route);
  const host=p.locator(selector);await expect(host).toBeVisible();return host;
}
async function fromPage(p,route,selector,path){
  const [res,host]=await Promise.all([reply(p,'GET',path),go(p,route,selector)]);
  const data=await envelope(res);
  await expect(host.locator('[role="alert"]')).toHaveCount(0);
  return {data,host};
}

const path='/costeo-inventario/politica-vigente';
const history='/costeo-inventario/politicas';
const route='/inventario/costeo', selector='app-costeo-inventario';
let ac,bc,a,b;
let stage='AUTHENTICATE';
function at(value){stage=value;console.log('QA_COSTEO_STAGE='+stage);}
function own(p,s,method){check(p?.empresaId===s.tenant&&p.metodo===method&&p.estaVigente===true&&id(p)>0,'owned current policy');}
async function read(p,actor){return api(p,'GET',path);}
async function change(p,host,actor,method,label,motive){
  const form=host.locator('.change-form');
  await expect(form).toBeVisible();
  await form.locator('mat-select[name="metodo"]').click();
  await p.getByRole('option',{name:label,exact:true}).click();
  await form.locator('textarea[name="motivo"]').fill(motive);
  const value=await ui(p,'PUT',path,form.getByRole('button',{name:'Aplicar política'}),{metodo:method,motivo:motive},200);
  own(value,actor,method);
  await expect(host.getByRole('status').filter({hasText:'Política actualizada y vigencia verificada.'})).toBeVisible();
  return value;
}
try{
  at('AUTHENTICATE');a=await authenticate(spec.a);b=await authenticate(spec.b);
  check(['mutate','rbac'].includes(spec.phase),'phase');
  if(spec.phase==='mutate'){
    at('INITIAL_EMPTY');check(await read(a,spec.a)===null&&await read(b,spec.b)===null,'fresh empty');
    check(pageItems(await api(a,'GET',history)).length===0&&pageItems(await api(b,'GET',history)).length===0,'empty history');
    at('BROWSER_LOGIN');ac=await browserContext(spec.a,true);bc=await browserContext(spec.b,true);
    at('A_FIRST_POLICY');const hostA=await go(ac.page,route,selector);
    await expect(hostA.getByText('Sin política propia',{exact:true})).toBeVisible();
    const p1=await change(ac.page,hostA,spec.a,1,'Promedio ponderado',spec.tag+'-A1');
    check(await read(b,spec.b)===null,'B remains empty after A');
    at('B_FIRST_POLICY');const hostB=await go(bc.page,route,selector);
    await expect(hostB.getByText('Sin política propia',{exact:true})).toBeVisible();
    const pB=await change(bc.page,hostB,spec.b,2,'FIFO',spec.tag+'-B1');
    at('A_CHANGE_POLICY');const p2=await change(ac.page,hostA,spec.a,3,'Estándar',spec.tag+'-A2');
    check(p1.id!==p2.id&&pB.id!==p1.id&&pB.id!==p2.id,'independent identifiers');
    at('HISTORY_READBACK');const ha=pageItems(await api(a,'GET',history+'?page=1&pageSize=10'));
    const hb=pageItems(await api(b,'GET',history+'?page=1&pageSize=10'));
    check(ha.length===2&&ha.every(x=>x.empresaId===spec.a.tenant)&&ha[0].id===p2.id&&ha[1].id===p1.id&&ha[1].estaVigente===false&&Date.parse(ha[1].vigenteHastaUtc)===Date.parse(p2.vigenteDesdeUtc),'A exact history');
    check(hb.length===1&&hb[0].id===pB.id&&hb[0].empresaId===spec.b.tenant,'B independent history');
    check(pageItems(await api(a,'GET',history+'?page=1&pageSize=10&vigente=false')).map(x=>x.id).join(',')===String(p1.id),'history filter');
    const current=await read(a,spec.a);check(current.id===p2.id,'readback');
    at('IDEMPOTENCY');const idem=await api(a,'PUT',path,{metodo:3,motivo:spec.tag+'-idempotent'});check(idem.id===p2.id,'idempotency');
    check(pageItems(await api(a,'GET',history)).length===2,'no extra history');
    at('RESPONSIVE');await widthCheck(ac.page,hostA);await widthCheck(bc.page,hostB);
    at('CROSS_TENANT_DENIAL');const r=await a.get(origin+'/api'+path,{headers:{'X-Empresa-Id':String(spec.b.tenant)},maxRedirects:0});check([401,403].includes(r.status()),'cross tenant header denied');
    const rw=await a.put(origin+'/api'+path,{headers:{'X-Empresa-Id':String(spec.b.tenant)},data:{metodo:1,motivo:'QA denied cross tenant'},maxRedirects:0});check([401,403].includes(rw.status()),'cross tenant mutation denied');
    own(await read(b,spec.b),spec.b,2);
    check(blocked===0,'no unexpected browser mutation');
    console.log('QA_COSTEO_A_B_LIVE=PASS');
    console.log('QA_COSTEO_RESPONSIVE=PASS');
  }else{
    at('READ_ONLY_RBAC');await deny(b,'PUT',path,{metodo:1,motivo:'QA denied reader'},[401,403]);
    bc=await browserContext(spec.b,false);
    const host=await go(bc.page,route,selector);
    await expect(host.getByText('FIFO',{exact:true}).first()).toBeVisible();
    await expect(host.locator('.change-form')).toHaveCount(0);
    own(await read(b,spec.b),spec.b,2);
    console.log('QA_COSTEO_RBAC=PASS');
  }
}catch(e){console.log('QA_COSTEO_STAGE='+stage);console.log('QA_COSTEO_LIVE=FAIL');process.exitCode=1;}
finally{await ac?.context.close();await bc?.context.close();await a?.dispose();await b?.dispose();await anon.dispose();await browser.close();}
