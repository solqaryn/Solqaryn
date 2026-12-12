import {createRequire} from 'node:module';
import {resolve} from 'node:path';
const require=createRequire(resolve('frontend/package.json'));
const {chromium,request}=require('playwright');
const {expect:baseExpect}=require('@playwright/test');
const expect=baseExpect.configure({timeout:30000});
const chunks=[];for await(const chunk of process.stdin)chunks.push(chunk);
const spec=JSON.parse(Buffer.concat(chunks).toString('utf8'));
const origin='https://solqarynqa-nu.vercel.app';
let stage='scope';
function check(ok,label){if(!ok)throw Error('QA_ASSERT:'+label);}
check(process.env.CI==='true'&&process.env.GITHUB_REPOSITORY==='solqaryn/Solqaryn'&&process.env.GITHUB_REF==='refs/heads/qa'&&process.env.GITHUB_RUN_ATTEMPT==='1'&&process.env.GITHUB_EVENT_NAME==='push'&&process.env.GITHUB_WORKFLOW==='QA - Lote 20 evento contable positivo','QA scope');
for(const [actor,suffix] of [[spec.a,'A'],[spec.b,'B']]){
  check(new RegExp('^qui'+process.env.GITHUB_RUN_ID+'[a-f0-9]{12}'+suffix+'$').test(actor.user)&&Number.isSafeInteger(actor.tenant)&&actor.tenant>0&&Number.isSafeInteger(actor.id)&&Number.isSafeInteger(actor.role)&&typeof actor.password==='string','fixture identity');
}
check(spec.a.tenant!==spec.b.tenant&&spec.a.id!==spec.b.id,'distinct fixtures');
const paths={account:'/cuentas-contables',period:'/api/periodos-contables',entry:'/asientos-contables',center:'/centros-costo'};
async function envelope(r,status){
  check(r.headers()['x-solqaryn-environment']==='QA','QA response identity');
  check(r.status()===status,'HTTP expected '+status+' received '+r.status());
  if(status>=400)return null;
  const j=await r.json();check(j.success===true&&j.data!=null,'envelope');return j.data;
}
async function call(ctx,method,path,data,status=200){
  check(path.startsWith('/')&&!path.startsWith('//'),'relative path');
  const login=method==='POST'&&path==='/auth/login';
  const r=await ctx.fetch(origin+'/api'+path,{method,data,maxRedirects:0,maxRetries:method==='GET'?2:0,timeout:login?95000:45000,failOnStatusCode:false});
  return envelope(r,status);
}
async function actor(anonymous,s,label){
  stage='fixture '+label+' login';
  const a=await call(anonymous,'POST','/auth/login',{nombreUsuario:s.user,password:s.password});
  check(typeof a.token==='string'&&a.nombreUsuario.toLowerCase()===s.user.toLowerCase(),'fixture auth');
  const c=await request.newContext({extraHTTPHeaders:{Authorization:'Bearer '+a.token,'X-Empresa-Id':String(s.tenant),Accept:'application/json'},ignoreHTTPSErrors:false});
  try{
    stage='fixture '+label+' membership';
    const m=await call(c,'GET','/tenant-context/'+s.tenant);
    check(m.empresaId===s.tenant&&m.usuarioId===s.id&&m.rolId===s.role&&!m.esAdministrador,'fixture membership');
    return c;
  }catch(e){await c.dispose();throw e;}
}
function list(value){return Array.isArray(value)?value:value.items;}
function reply(page,method,path){
  return page.waitForResponse(r=>{const u=new URL(r.url());return u.origin===origin&&u.pathname==='/api'+path&&r.request().method()===method;},{timeout:method==='POST'&&path==='/auth/login'?105000:60000});
}
const source=spec.source;
check(Number.isSafeInteger(source.id)&&source.id>0&&/^QEV[a-f0-9]{16}$/.test(source.number)&&
  [source.debit,source.credit,source.foreignDebit,source.foreignCredit].every(id=>Number.isSafeInteger(id)&&id>0)&&
  new Set([source.debit,source.credit,source.foreignDebit,source.foreignCredit]).size===4,'own fixture source');
const endpoint='/contabilizacion/eventos',number='EVT-2-'+source.id;
const purchase='/compras/'+source.id;
async function main(){
  const anonymous=await request.newContext({ignoreHTTPSErrors:false});
  const browser=await chromium.launch({headless:true});let a,b,ctx,permit=null,writes=0;
  const raw=String(spec.a.tenant);
  try{
    a=await actor(anonymous,spec.a,'A');b=await actor(anonymous,spec.b,'B');
    console.log('QA_LOTE20_EVENT_AUTH=PASS');
    stage='fixture A empty ledger';
    check(list(await call(a,'GET',paths.entry)).length===0,'initial empty A ledger');
    stage='fixture B empty ledger';
    check(list(await call(b,'GET',paths.entry)).length===0,'initial empty B ledger');
    stage='fixture A accounts';
    const ownAccounts=await call(a,'GET',paths.account);
    check(Array.isArray(ownAccounts)&&ownAccounts.length===2&&ownAccounts.some(x=>x.id===source.debit&&x.codigo==='QA-EVENT-DEBE'&&x.activa===true&&x.aceptaMovimientos===true)&&ownAccounts.some(x=>x.id===source.credit&&x.codigo==='QA-EVENT-HABER'&&x.activa===true&&x.aceptaMovimientos===true),'owned configuration accounts');
    stage='fixture B accounts';
    const foreignAccounts=await call(b,'GET',paths.account);
    check(Array.isArray(foreignAccounts)&&foreignAccounts.length===2&&foreignAccounts.some(x=>x.id===source.foreignDebit&&x.codigo==='QA-EVENT-DEBE'&&x.activa===true&&x.aceptaMovimientos===true)&&foreignAccounts.some(x=>x.id===source.foreignCredit&&x.codigo==='QA-EVENT-HABER'&&x.activa===true&&x.aceptaMovimientos===true),'other configuration accounts');
    console.log('QA_LOTE20_EVENT_ACCOUNTS=PASS');
    stage='source draft';
    const draft=await call(a,'GET',purchase);
    check(draft.id===source.id&&draft.numeroCompra===source.number&&draft.estado==='Borrador'&&draft.total===15.25&&draft.detalles.length===1,'exact own draft');
    await call(b,'GET',purchase,undefined,404);
    stage='source confirm';
    const confirmed=await call(a,'POST',purchase+'/confirmar');
    check(confirmed.id===source.id&&confirmed.numeroCompra===source.number&&confirmed.estado==='Confirmada'&&confirmed.total===15.25,'confirmed purchase');
    const persisted=await call(a,'GET',purchase);
    check(persisted.id===source.id&&persisted.estado==='Confirmada'&&persisted.total===15.25&&persisted.fechaConfirmacion,'persisted source confirmation');
    check(list(await call(a,'GET',paths.entry)).length===0,'event not seeded or automatically created');
    console.log('QA_LOTE20_EVENT_SOURCE=PASS');
    const date=new Date(persisted.fecha).toISOString().slice(0,16);
    const body={tipo:2,documentoOrigenId:source.id,fecha:new Date(date+'Z').toISOString(),monto:15.25,referencia:source.number};
    stage='foreign origin';
    await call(b,'POST',endpoint,body,404);
    check(list(await call(b,'GET',paths.entry)).length===0,'foreign origin denied with active B configuration');
    console.log('QA_LOTE20_EVENT_FOREIGN_ORIGIN=PASS');
    function checkEntry(entry,readback=false){
      check(Number.isSafeInteger(entry.id)&&entry.id>0&&entry.numero===number&&entry.documentoOrigenId===source.id&&entry.tipoDocumentoOrigen==='Compra'&&entry.concepto==='Compra: '+source.number&&entry.totalDebe===15.25&&entry.totalHaber===15.25&&Array.isArray(entry.detalles)&&entry.detalles.length===2,'balanced entry with exact source');
      const debit=entry.detalles.find(x=>x.cuentaContableId===source.debit),credit=entry.detalles.find(x=>x.cuentaContableId===source.credit);
      check(debit?.debe===15.25&&debit.haber===0&&debit.referencia===source.number&&credit?.debe===0&&credit.haber===15.25&&credit.referencia===source.number,'exact configured debit and credit');
      if(readback)check(debit.cuentaCodigo==='QA-EVENT-DEBE'&&credit.cuentaCodigo==='QA-EVENT-HABER','persisted accounts');
      return entry.id;
    }
    ctx=await browser.newContext({viewport:{width:1280,height:900},timezoneId:'UTC',serviceWorkers:'block'});
    await ctx.route('**/*',async route=>{
      const q=route.request(),u=new URL(q.url()),method=q.method();
      if(['GET','HEAD','OPTIONS'].includes(method)||(u.origin===origin&&method==='POST'&&['/api/auth/login','/api/auth/renovar'].includes(u.pathname)))return route.continue();
      if(permit&&u.origin===origin&&u.pathname==='/api'+endpoint&&method==='POST'){
        const h=await q.allHeaders(),p=q.postDataJSON();
        if(h['x-empresa-id']===raw&&h.authorization?.startsWith('Bearer ')&&Object.keys(body).every(k=>p[k]===body[k])&&p.costo==null){permit=null;writes++;return route.continue();}
      }
      writes+=1000;return route.abort();
    });
    const page=await ctx.newPage();page.setDefaultTimeout(30000);page.setDefaultNavigationTimeout(45000);
    stage='browser login';
    await page.goto(origin+'/login',{waitUntil:'domcontentloaded'});
    const login=page.locator('app-login form[aria-labelledby="login-title"]');
    await login.locator('input[autocomplete="username"]').fill(spec.a.user);
    await login.locator('input[autocomplete="current-password"]').fill(spec.a.password);
    const [auth]=await Promise.all([reply(page,'POST','/auth/login'),login.locator('button[type="submit"]').click()]);
    check((await envelope(auth,200)).nombreUsuario.toLowerCase()===spec.a.user.toLowerCase(),'browser auth');
    stage='browser membership';
    await page.locator('#empresa-id').fill(raw);
    const [m]=await Promise.all([reply(page,'GET','/tenant-context/'+raw),page.getByRole('button',{name:'Entrar a la empresa',exact:true}).click()]);
    const membership=await envelope(m,200);
    check(membership.empresaId===spec.a.tenant&&membership.usuarioId===spec.a.id&&membership.rolId===spec.a.role&&!membership.esAdministrador,'browser membership');
    await page.waitForURL(u=>u.origin===origin&&u.pathname!=='/login');
    await expect(page.locator('nav[aria-label="Navegación principal"]')).toBeAttached();
    stage='open accounting panel';
    const [initial]=await Promise.all([reply(page,'GET',paths.entry),page.goto(origin+'/asientos-contables',{waitUntil:'domcontentloaded'})]);
    check(list(await envelope(initial,200)).length===0,'browser empty ledger');
    const panel=page.locator('app-evento-contable-panel'),table=page.getByRole('region',{name:'Tabla de asientos contables',exact:true});
    async function geometry(){
      await expect.poll(()=>page.evaluate(()=>Math.max(document.documentElement.scrollWidth,document.body.scrollWidth)-document.documentElement.clientWidth)).toBeLessThanOrEqual(2);
    }
    async function fill(){
      await panel.getByRole('button',{name:'Nuevo evento',exact:true}).click();
      const form=panel.locator('form.evento-form');
      await expect(form).toBeVisible();
      await expect(form.getByRole('button',{name:'Contabilizar',exact:true})).toBeDisabled();
      await form.locator('mat-select[formcontrolname="tipo"]').click();
      await page.getByRole('option',{name:'Compra',exact:true}).click();
      await form.locator('input[formcontrolname="documentoOrigenId"]').fill(String(source.id));
      await form.locator('input[formcontrolname="fecha"]').fill(date);
      await form.locator('input[formcontrolname="monto"]').fill('15.25');
      await form.locator('input[formcontrolname="referencia"]').fill(source.number);
      await expect(form.getByRole('button',{name:'Contabilizar',exact:true})).toBeEnabled();
      return form;
    }
    async function submit(form,status){
      check(permit===null,'no pending mutation');
      permit=true;
      const [response]=await Promise.all([reply(page,'POST',endpoint),form.getByRole('button',{name:'Contabilizar',exact:true}).click()]);
      check(permit===null,'one exact authenticated event');
      const entry=await envelope(response,status);
      await expect(form).toHaveCount(0);
      await expect(table.getByText(number,{exact:true})).toBeVisible();
      return entry;
    }
    stage='positive event form';
    const form=await fill();
    for(const width of [320,768,1280]){
      await page.setViewportSize({width,height:900});
      stage='event form geometry '+width;
      await expect(form.getByRole('button',{name:'Contabilizar',exact:true})).toBeEnabled();
      await geometry();
    }
    stage='positive event submit';
    const entry=await submit(form,201),id=checkEntry(entry);
    const readback=await call(a,'GET',paths.entry+'/'+id);
    check(checkEntry(readback,true)===id,'persistent positive event');
    console.log('QA_LOTE20_EVENT_POSITIVE=PASS');
    stage='UI exact replay';
    check(checkEntry(await submit(await fill(),200))===id,'UI idempotency');
    stage='API concurrent replay';
    const replays=await Promise.all([call(a,'POST',endpoint,body,200),call(a,'POST',endpoint,body,200)]);
    check(replays.every(x=>checkEntry(x)===id),'concurrent replay same entry');
    await call(a,'POST',endpoint,{...body,monto:15.26},409);
    check(list(await call(a,'GET',paths.entry)).length===1&&checkEntry(await call(a,'GET',paths.entry+'/'+id),true)===id,'no duplicate or divergent write');
    console.log('QA_LOTE20_EVENT_IDEMPOTENCY=PASS');
    stage='reload persisted ledger';
    const [reload]=await Promise.all([reply(page,'GET',paths.entry),page.reload({waitUntil:'domcontentloaded'})]);
    const items=list(await envelope(reload,200));
    check(items.length===1&&items[0].id===id,'real browser reloaded entry');
    for(const width of [320,768,1280]){
      stage='persisted detail '+width;
      await page.setViewportSize({width,height:900});
      await expect(table.getByText(number,{exact:true})).toBeVisible();
      await table.getByRole('button',{name:'Ver detalles del asiento '+number,exact:true}).click();
      const detail=page.getByRole('region',{name:'Detalle de asiento contable',exact:true});
      await expect(detail).toContainText('QA-EVENT-DEBE');
      await expect(detail).toContainText('QA-EVENT-HABER');
      await expect(detail).toContainText(source.number);
      const footer=detail.locator('tfoot tr td');
      await expect(footer).toHaveCount(4);
      await expect(footer.nth(2)).toHaveText(/15[.,]25/);
      await expect(footer.nth(3)).toHaveText(/15[.,]25/);
      await geometry();
      await page.getByRole('button',{name:'Volver',exact:true}).click();
      await expect(detail).toHaveCount(0);
    }
    stage='final tenant and write guard';
    await call(b,'GET',paths.entry+'/'+id,undefined,404);
    check(list(await call(b,'GET',paths.entry)).length===0&&writes===2&&permit===null,'foreign ledger unchanged and exact browser writes');
    console.log('QA_LOTE20_EVENT_LIVE=PASS');
  }finally{if(ctx)await ctx.close();if(a)await a.dispose();if(b)await b.dispose();await anonymous.dispose();await browser.close();}
}
main().catch(e=>{
  const message=typeof e?.message==='string'?e.message:'';
  const detail=/^QA_ASSERT:[A-Za-z0-9_ /.-]+$/.test(message)?message.slice(10):(['TimeoutError','TypeError','Error'].includes(e?.name)?e.name:'unexpected');
  console.error('QA_LOTE20_EVENT_LIVE=FAIL stage='+stage+' / '+detail);
  process.exitCode=1;
});
