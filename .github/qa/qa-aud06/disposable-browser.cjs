'use strict';
const {chromium}=require('playwright');const {readFileSync,writeFileSync,mkdirSync}=require('node:fs');const {randomUUID}=require('node:crypto');
const WEB='http://localhost:4200',API='http://localhost:5005',C='/cuentas-bancarias',O='/operaciones-bancarias',auth=new Set(['/auth/login','/auth/renovar','/auth/seleccionar-empresa','/auth/actividad','/auth/logout']);
const must=(v,k)=>{if(!v)throw Error(k)};const positive=x=>Number.isInteger(x)&&x>0;
must(process.env.CI==='true'&&process.env.GITHUB_REPOSITORY==='solqaryn/Solqaryn'&&process.env.GITHUB_REF==='refs/heads/qa','QA_ONLY');
must(/^test_qa_aud06_fx_[a-f0-9]{32}$/.test(process.env.AUD06_LOCAL_DB_NAME||''),'DISPOSABLE_ONLY');
const meta=JSON.parse(readFileSync(process.env.AUD06_LOCAL_META,'utf8')),pw=process.env.AUD06_LOCAL_PW,out=process.env.AUD06_LOCAL_EVIDENCE;
must(typeof pw==='string'&&pw.length>=28&&out&&meta.A.empresa!==meta.B.empresa,'FIXTURE');
for(const [k,t] of Object.entries({A:meta.A,B:meta.B})){must(t.baseCode===(k==='A'?'HNL':'GTQ')&&[t.empresa,t.usuario,t.banco,t.baseSpec,t.usdSpec,t.usdRevision].every(positive),'FIXTURE_'+k)}
delete meta.connection;delete meta.runtimeUser;mkdirSync(out,{recursive:true});
const result={auth:0,accounts:0,quotes:0,docQuotes:0,onScreen:0,transfers:0,replays:0,negatives:0,visual:0,tenants:[],isolated:true,nonNormativeRates:true};let step='PREPARE';const persist=()=>writeFileSync(out+'/result.json',JSON.stringify(result,null,2)+'\n');const stage=x=>{step=x;console.log('AUD06_DISPOSABLE_STEP '+x)};
async function data(r){must([200,201].includes(r.status()),'HTTP_'+r.status());const x=await r.json(),path=new URL(r.url()).pathname;if(path==='/auth/login'||path==='/finanzas/movimientos'){must(x?.success===true&&Object.hasOwn(x,'data'),'API_ENVELOPE');return x.data}must(x!==null&&typeof x==='object'&&!Object.hasOwn(x,'success'),'API_RAW_TYPED_CONTRACT');return x}
async function login(browser,k){
 const t=meta[k],state={expected:null},ctx=await browser.newContext({baseURL:WEB,viewport:{width:1280,height:900},serviceWorkers:'block'});
 await ctx.route('**/*',async rt=>{
  const rq=rt.request(),u=new URL(rq.url()),m=rq.method();
  if(u.origin===WEB&&['GET','HEAD','OPTIONS'].includes(m))return rt.continue();
  if(u.origin!==API)return rt.abort();
  if(['GET','HEAD','OPTIONS'].includes(m)||m==='POST'&&auth.has(u.pathname))return rt.continue();
  let body;try{body=rq.postDataJSON()}catch{return rt.abort()}
  const e=state.expected;if(!e||m!=='POST')return rt.abort();
  if(u.pathname===O+'/transferencia/cotizar'&&body.cuentaOrigenId===e.origen&&body.cuentaDestinoId===e.destino&&body.importeOrigen===String(e.monto))return rt.continue();
  if(u.pathname===O+'/transferencia'&&body.cuentaId===e.origen&&body.cuentaDestinoId===e.destino&&body.monto===e.monto&&body.referencia===e.ref&&body.conversion?.importeDestinoEsperado===e.esperado&&body.conversion?.tasaId===e.tasaId&&body.conversion?.revision===e.revision)return rt.continue();
  return rt.abort();
 });
 const p=await ctx.newPage();p.setDefaultTimeout(60000);
 await p.goto('/login',{waitUntil:'domcontentloaded'});await p.locator('input[formcontrolname="nombreUsuario"]').fill('qa.aud06.local.company'+k);await p.locator('input[formcontrolname="password"]').fill(pw);
 const lr=p.waitForResponse(r=>new URL(r.url()).origin===API&&new URL(r.url()).pathname==='/auth/login'&&r.request().method()==='POST');await p.locator('form button[type="submit"]').click();const l=await data(await lr);
 must(l.nombreUsuario==='qa.aud06.local.company'+k&&!l.sesionPlataforma&&l.empresaEntradaId===t.empresa,'SESSION_SCOPE');
 await p.waitForURL(u=>u.origin===WEB&&u.pathname!=='/login');
 const list=p.waitForResponse(r=>new URL(r.url()).origin===API&&new URL(r.url()).pathname===C&&r.request().method()==='GET');
 await p.goto(C,{waitUntil:'domcontentloaded'});const rr=await list;const rows=await data(rr);must(Array.isArray(rows.items)&&rows.items.length===0,'INITIAL_EMPTY');
 const headers={...Object.fromEntries(Object.entries(await rr.request().allHeaders()).filter(([n])=>['authorization','cookie','content-type','x-empresa-id','x-tenant-id'].includes(n))),origin:WEB,referer:WEB+C};must(Boolean(headers.authorization)||Boolean(headers.cookie),'SESSION_HEADERS');result.auth++;persist();return{k,t,p,ctx,state,headers};
}
async function req(a,m,path,body,expected=[200,201,204]){
 const u=new URL(path,API);must(u.origin===API&&((m==='GET'&&(u.pathname===C||u.pathname===C+'/monedas-operativas'||u.pathname==='/finanzas/movimientos'))||(m==='POST'&&[C,O+'/transferencia/cotizar',O+'/documento/cotizar',O+'/transferencia'].includes(u.pathname))),'REQUEST_SCOPE');
 const r=await a.ctx.request.fetch(u.href,{method:m,data:body,headers:a.headers,timeout:60000,maxRedirects:0,failOnStatusCode:false});
 if(!expected.includes(r.status()))console.log('AUD06_DISPOSABLE_HTTP_UNEXPECTED',m,u.pathname,r.status());
 must(expected.includes(r.status()),'HTTP_'+m+'_'+r.status());if(expected.every(n=>n>=400))result.negatives++;return r;
}
async function account(a,code,initial){
 const name='AUD06-LOCAL-'+a.k+'-'+code;const b={bancoId:a.t.banco,nombre:name,numeroCuenta:name,moneda:code,saldoInicial:initial,...(code==='USD'?{monedaEspecificacionId:a.t.usdSpec,monedaRevision:a.t.usdRevision}:{})};
 const x=await data(await req(a,'POST',C,b));must(positive(x.id)&&x.nombre===name&&x.moneda===code&&x.saldoInicial===initial,'ACCOUNT');result.accounts++;persist();return x;
}
async function transferUi(a,from,to,amount,expected,baseAmount,label){
 stage(a.k+'_'+label);const ref='AUD06 LOCAL '+a.k+' '+label;
 a.state.expected={origen:from.id,destino:to.id,monto:amount,esperado:String(expected),ref};
 const p=a.p;await p.goto(C,{waitUntil:'domcontentloaded'});await p.getByRole('button',{name:'Registrar transferencia interna',exact:true}).click();
 const form=p.locator('section[aria-labelledby="transferencia-titulo"]');
 await form.getByRole('combobox').nth(0).click();await p.getByRole('option',{name:from.nombre+' · '+from.moneda,exact:true}).click();
 await form.getByRole('combobox').nth(1).click();await p.getByRole('option',{name:to.nombre+' · '+to.moneda,exact:true}).click();
 await form.locator('input[type=number]').fill(String(amount));await form.locator('input[maxlength="120"]').fill(ref);
 const submit=form.getByRole('button',{name:'Registrar transferencia',exact:true});must(!(await submit.isEnabled()),'QUOTE_REQUIRED');
 const wr=p.waitForResponse(r=>new URL(r.url()).origin===API&&new URL(r.url()).pathname===O+'/transferencia/cotizar'&&r.request().method()==='POST');
 await form.getByRole('button',{name:'Cotizar transferencia',exact:true}).click();const q=await data(await wr);
 must(q.codigoOrigen===from.moneda&&q.codigoDestino===to.moneda&&Number(q.importeOrigen)===amount&&Number(q.importeDestino)===expected&&Number(q.importeBase)===baseAmount&&positive(q.tasaId)&&positive(q.revision)&&positive(q.fuenteId),'QUOTE_EXACT');
 a.state.expected.tasaId=q.tasaId;a.state.expected.revision=q.revision;a.state.expected.esperado=q.importeDestino;
 await form.getByRole('status').filter({hasText:'Destino:'}).waitFor();const status=await form.getByRole('status').filter({hasText:'Destino:'}).innerText();
 must(status.includes(q.importeDestino+' '+to.moneda)&&status.includes(q.importeBase+' '+a.t.baseCode)&&status.includes('revisión '+q.revision)&&await submit.isEnabled(),'QUOTE_VISIBLE');result.quotes++;result.onScreen++;await form.screenshot({path:out+'/'+a.k+'-'+label+'.png'});result.visual++;
 // Exact negative revision/amount checks before any positive mutation.
 const bad={cuentaId:from.id,cuentaDestinoId:to.id,monto:amount,referencia:ref,idempotencyKey:randomUUID(),conversion:{tasaId:q.tasaId,revision:q.revision+1,importeDestinoEsperado:q.importeDestino}};
 await req(a,'POST',O+'/transferencia',bad,[409]);
 await submit.click();const dialog=p.getByRole('dialog');await dialog.getByText('Confirmar transferencia interna',{exact:true}).waitFor();
 const pr=p.waitForResponse(r=>new URL(r.url()).origin===API&&new URL(r.url()).pathname===O+'/transferencia'&&r.request().method()==='POST');
 await dialog.getByRole('button',{name:'Registrar transferencia',exact:true}).click();const rr=await pr;must([200,204].includes(rr.status()),'COMMIT_UI');
 const body=rr.request().postDataJSON();await form.getByRole('status').filter({hasText:'Transferencia interna confirmada.'}).waitFor();
 must(body.conversion.tasaId===q.tasaId&&body.conversion.revision===q.revision&&body.conversion.importeDestinoEsperado===q.importeDestino&&typeof body.idempotencyKey==='string','COMMIT_EXACT');result.transfers++;
 await req(a,'POST',O+'/transferencia',body);result.replays++;
 await req(a,'POST',O+'/transferencia',{...body,referencia:ref+' CHANGED'},[409]);a.state.expected=null;persist();
}
(async()=>{let browser;try{stage('HEALTH');const health=await fetch(API+'/health/ready');must(health.ok,'LOCAL_HEALTH');
 browser=await chromium.launch();const A=await login(browser,'A'),B=await login(browser,'B');stage('ACCOUNTS');
 for(const a of [A,B]){a.base=await account(a,a.t.baseCode,a.k==='A'?500:80);a.usd=await account(a,'USD',0);const v=await data(await req(a,'GET',C+'/monedas-operativas'));must(v.some(x=>x.codigo==='USD'&&x.especificacionId===a.t.usdSpec),'NORMALIZED')}
 await req(A,'POST',O+'/transferencia/cotizar',{cuentaOrigenId:A.base.id,cuentaDestinoId:B.usd.id,importeOrigen:'100'},[400,403,404,409,422]);
 for(const a of [A,B]){const amount=a.k==='A'?100:80,target=a.k==='A'?4:10;const dq=await data(await req(a,'POST',O+'/documento/cotizar',{cuentaId:a.usd.id,importeBase:String(amount)}));must(dq.codigoOrigen===a.t.baseCode&&dq.codigoDestino==='USD'&&Number(dq.importeDestino)===target,'DOC_QUOTE');result.docQuotes++;
 await transferUi(a,a.base,a.usd,amount,target,amount,'BASE-USD');
 await transferUi(a,a.usd,a.base,target,amount,amount,'USD-BASE');
 const rows=await data(await req(a,'GET','/finanzas/movimientos'));must(rows.length===4&&rows.every(x=>x.estado==='Pagado'&&x.monto===amount&&x.moduloOrigen==='Bancos'),'LEGS');
 result.tenants.push({empresa:a.t.empresa,base:a.t.baseCode,legs:rows.length,baseAmount:amount,usdAmount:target});persist();}
 stage('PASS');}finally{persist();if(browser)await browser.close()}})().catch(e=>{console.error('AUD06_DISPOSABLE_FAIL',step,/^[A-Z0-9_]+$/.test(String(e?.message||''))?e.message:e?.name||'Error');process.exitCode=1});
