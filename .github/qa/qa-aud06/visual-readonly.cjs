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
const result={auth:0,accounts:0,quotes:0,visual:0,layouts:0,tooltipChecks:0,transfers:0,isolated:true,nonNormativeRates:true};let step='PREPARE';const persist=()=>writeFileSync(out+'/result.json',JSON.stringify(result,null,2)+'\n');const stage=x=>{step=x;console.log('AUD06_DISPOSABLE_STEP '+x)};
async function data(r){must([200,201].includes(r.status()),'HTTP_'+r.status());const x=await r.json(),path=new URL(r.url()).pathname;if(path==='/auth/login'||path==='/finanzas/movimientos'){must(x?.success===true&&Object.hasOwn(x,'data'),'API_ENVELOPE');return x.data}must(x!==null&&typeof x==='object'&&!Object.hasOwn(x,'success'),'API_RAW_TYPED_CONTRACT');return x}
async function login(browser,k){
 const t=meta[k],state={expected:null},ctx=await browser.newContext({baseURL:WEB,viewport:{width:1280,height:900},serviceWorkers:'block'});
 await ctx.route('**/*',async rt=>{
  const rq=rt.request(),u=new URL(rq.url()),m=rq.method();
  if(u.origin===WEB&&['GET','HEAD','OPTIONS'].includes(m))return rt.continue();
  if(u.origin!==API){
   const css=u.origin==='https://fonts.googleapis.com'&&u.pathname==='/css2'&&JSON.stringify(u.searchParams.getAll('family'))===JSON.stringify(['Inter:wght@400;500;600;700','Material Icons'])&&rq.resourceType()==='stylesheet';
   const font=u.origin==='https://fonts.gstatic.com'&&/^\/s\/(?:inter|materialicons)\//.test(u.pathname)&&rq.resourceType()==='font';
   return css||font?rt.continue():rt.abort();
  }
  if(['GET','HEAD','OPTIONS'].includes(m)||m==='POST'&&auth.has(u.pathname))return rt.continue();
  let body;try{body=rq.postDataJSON()}catch{return rt.abort()}
  const e=state.expected;if(!e||m!=='POST')return rt.abort();
  if(u.pathname===O+'/transferencia/cotizar'&&body.cuentaOrigenId===e.origen&&body.cuentaDestinoId===e.destino&&body.importeOrigen===String(e.monto))return rt.continue();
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
 const u=new URL(path,API);must(u.origin===API&&((m==='GET'&&(u.pathname===C||u.pathname===C+'/monedas-operativas'||u.pathname==='/finanzas/movimientos'))||(m==='POST'&&[C,O+'/transferencia/cotizar'].includes(u.pathname))),'REQUEST_SCOPE');
 const r=await a.ctx.request.fetch(u.href,{method:m,data:body,headers:a.headers,timeout:60000,maxRedirects:0,failOnStatusCode:false});
 if(!expected.includes(r.status()))console.log('AUD06_DISPOSABLE_HTTP_UNEXPECTED',m,u.pathname,r.status());
 must(expected.includes(r.status()),'HTTP_'+m+'_'+r.status());if(expected.every(n=>n>=400))result.negatives++;return r;
}
async function account(a,code,initial){
 const name='QA-AUD06-20261230-VISUAL-'+a.k+'-'+code;const b={bancoId:a.t.banco,nombre:name,numeroCuenta:name,moneda:code,saldoInicial:initial,...(code==='USD'?{monedaEspecificacionId:a.t.usdSpec,monedaRevision:a.t.usdRevision}:{})};
 const x=await data(await req(a,'POST',C,b));must(positive(x.id)&&x.nombre===name&&x.moneda===code&&x.saldoInicial===initial,'ACCOUNT');result.accounts++;persist();return x;
}

async function fonts(p){
 await p.evaluate(async()=>{await document.fonts.load('24px "Material Icons"');await document.fonts.ready});
 must(await p.evaluate(()=>Array.from(document.fonts).some(f=>f.family.replaceAll('"','')==='Material Icons'&&f.status==='loaded')),'MATERIAL_ICON_FONT');
}
async function layout(a,w){
 const p=a.p;await p.setViewportSize({width:w,height:900});
 await p.goto(C,{waitUntil:'domcontentloaded'});const table=p.locator('table.bank-account-table');
 await table.getByText(a.base.nombre,{exact:true}).first().waitFor();await fonts(p);
 stage(a.k+"_TABLE_"+w);const res=await table.evaluate(t=>{
  const cr=t.getBoundingClientRect(),rows=[...t.querySelectorAll('tr.mat-mdc-row')],rect=e=>e.getBoundingClientRect();
  const stacked=rows.every(e=>getComputedStyle(e).display==='grid');
  const valueOK=[...t.querySelectorAll('.bank-cell-value')].every(e=>e.scrollWidth<=e.clientWidth+1&&(stacked?rect(e).width:rect(e.closest('td')).width)>=45&&rect(e).height<130&&rect(e).right<=cr.right+1);
  const buttons=[...t.querySelectorAll('.bank-account-actions button[aria-label]')];
  const actions=buttons.length>=rows.length&&buttons.every(e=>rect(e).width>=44&&rect(e).height>=44&&rect(e).right<=cr.right+1&&rect(e).left>=cr.left-1);
  const switches=[...t.querySelectorAll('mat-slide-toggle button[role="switch"]')];
  const switchFit=switches.length===rows.length&&switches.every(e=>e.disabled&&rect(e).width>=32&&rect(e).height>=24&&rect(e).left>=cr.left-1&&rect(e).right<=cr.right+1);
  const labels=[...t.querySelectorAll('.bank-mobile-label')];
  const mobileLabels=labels.every(e=>getComputedStyle(e).display!=='none'&&rect(e).width>=45&&rect(e).height<70);
  const desktopLabels=labels.every(e=>getComputedStyle(e).display==='none');
  return {rows:rows.length,rowFit:rows.every(e=>Math.abs(rect(e).width-cr.width)<=2),valueOK,actions,switchFit,mobileLabels,desktopLabels,stacked:rows.every(e=>getComputedStyle(e).display==='grid'),docFit:document.documentElement.scrollWidth<=innerWidth+1,tableFit:t.scrollWidth<=t.clientWidth+1,icons:[...t.querySelectorAll('mat-icon')].every(e=>e.scrollWidth<=e.clientWidth+1),dimensions:{table:[t.clientWidth,t.scrollWidth,cr.width,getComputedStyle(t).display],body:[...t.querySelectorAll('tbody')].map(e=>[rect(e).width,getComputedStyle(e).display,getComputedStyle(e).gridTemplateColumns]),row:rows.map(e=>[rect(e).width,rect(e).height,getComputedStyle(e).display]),values:[...t.querySelectorAll('.bank-cell-value')].map(e=>[rect(e).width,rect(e).height,e.clientWidth,e.scrollWidth,rect(e).right-cr.right]),buttons:[...t.querySelectorAll('button[aria-label]')].map(e=>{const c=getComputedStyle(e);return {w:rect(e).width,h:rect(e).height,left:rect(e).left-cr.left,right:rect(e).right-cr.right,cls:e.className,inline:c.inlineSize,minInline:c.minInlineSize,maxInline:c.maxInlineSize,width:c.width,minWidth:c.minWidth,flex:c.flex,transform:c.transform,scale:c.scale,actionRule:e.matches('.bank-account-actions button.action-view')}}),icons:[...t.querySelectorAll('mat-icon')].map(e=>[e.clientWidth,e.scrollWidth]),window:[innerWidth,document.documentElement.scrollWidth]}};
 });
 console.log('AUD06_VISUAL_GEOMETRY '+JSON.stringify(res));
 await p.mouse.move(0,0);await table.screenshot({path:out+'/'+a.k+'-table-'+w+'.png'});
 must(res.rows===2&&res.rowFit&&res.valueOK&&res.actions&&res.switchFit&&res.docFit&&res.tableFit&&res.icons,'READABLE_TABLE_'+w);
 must(w<=900?res.stacked&&res.mobileLabels:!res.stacked&&res.desktopLabels,'RESPONSIVE_LABELS_'+w);
 const view=table.getByRole('button',{name:'Ver cuenta '+a.base.nombre});must(await view.isVisible(),'READABLE_ACTION');
 await view.focus();must(await view.evaluate(e=>document.activeElement===e),'KEYBOARD_ACTION');
 await p.mouse.move(0,0);await table.screenshot({path:out+'/'+a.k+'-table-'+w+'.png'});result.visual++;result.layouts++;persist();
}
async function quote(a,from,to,amount,expected,baseAmount,label,w){
 stage(a.k+'_'+label+'_'+w);const ref='AUD06 LOCAL VISUAL '+a.k+' '+label;
 a.state.expected={origen:from.id,destino:to.id,monto:amount};
 const p=a.p,at=s=>stage(a.k+'_'+label+'_'+w+'_'+s);at('NAV');await p.setViewportSize({width:w,height:900});await p.goto(C,{waitUntil:'domcontentloaded'});await fonts(p);at('OPEN');
 await p.getByRole('button',{name:'Registrar transferencia interna',exact:true}).click();
 const form=p.locator('section[aria-labelledby="transferencia-titulo"]');
 at('ORIGIN_OPEN');await form.getByRole('combobox').nth(0).click();at('ORIGIN_SELECT');await p.getByRole('option',{name:from.nombre+' · '+from.moneda,exact:true}).click();
 at('DEST_OPEN');await form.getByRole('combobox').nth(1).click();at('DEST_SELECT');await p.getByRole('option',{name:to.nombre+' · '+to.moneda,exact:true}).click();
 at('AMOUNT');await form.locator('input[type=number]').fill(String(amount));await form.locator('input[maxlength="120"]').fill(ref);
 const submit=form.getByRole('button',{name:'Registrar transferencia',exact:true}),qButton=form.getByRole('button',{name:'Cotizar transferencia',exact:true});must(!(await submit.isEnabled()),'QUOTE_REQUIRED');
 at('QUOTE_REQUEST');const wr=p.waitForResponse(r=>new URL(r.url()).origin===API&&new URL(r.url()).pathname===O+'/transferencia/cotizar'&&r.request().method()==='POST');
 await qButton.click();const q=await data(await wr);
 must(q.codigoOrigen===from.moneda&&q.codigoDestino===to.moneda&&Number(q.importeOrigen)===amount&&Number(q.importeDestino)===expected&&Number(q.importeBase)===baseAmount&&positive(q.tasaId)&&positive(q.revision),'QUOTE_EXACT');
 at('QUOTE_DISPLAY');const status=form.getByRole('status').filter({hasText:'Destino:'});await status.waitFor();must((await status.innerText()).includes(q.importeDestino+' '+to.moneda)&&await submit.isEnabled(),'QUOTE_VISIBLE');
 at('TOOLTIP');await p.mouse.move(0,0);await qButton.blur();await qButton.hover();const tip=p.locator('.mat-mdc-tooltip').filter({hasText:'Cotizar transferencia'});await tip.waitFor({state:'visible'});
 const [tr,sr]=await Promise.all([tip.boundingBox(),status.boundingBox()]);must(tr&&sr&&(tr.x+tr.width<=sr.x||sr.x+sr.width<=tr.x||tr.y+tr.height<=sr.y||sr.y+sr.height<=tr.y),'TOOLTIP_NO_OVERLAP');
 result.tooltipChecks++;at('CAPTURE');await p.mouse.move(0,0);await qButton.blur();await tip.waitFor({state:'hidden'});await fonts(p);
 must(await form.evaluate(e=>document.documentElement.scrollWidth<=innerWidth+1&&e.scrollWidth<=e.clientWidth+1&&[...e.querySelectorAll('mat-icon')].every(i=>i.scrollWidth<=i.clientWidth+1)),'FORM_VISUAL');
 await form.screenshot({path:out+'/'+a.k+'-quote-'+label+'-'+w+'.png'});result.visual++;result.quotes++;a.state.expected=null;persist();
}
(async()=>{let browser;try{stage('HEALTH');must((await fetch(API+'/health/ready')).ok,'LOCAL_HEALTH');
 browser=await chromium.launch();const A=await login(browser,'A'),B=await login(browser,'B');
 for(const a of [A,B]){a.base=await account(a,a.t.baseCode,a.k==='A'?500:80);a.usd=await account(a,'USD',0);
 const n=a.k==='A'?100:80,z=a.k==='A'?4:10;for(const w of [320,1280]){try{await quote(a,a.base,a.usd,n,z,n,'BASE-USD',w)}catch(e){const f=a.p.locator('section[aria-labelledby="transferencia-titulo"]');if(await f.isVisible()){await f.screenshot({path:out+'/'+a.k+'-quote-failure-'+w+'.png',timeout:5000}).catch(()=>{})}throw e}}
 for(const w of [320,390,768,1280])await layout(a,w);
 const rows=await data(await req(a,'GET','/finanzas/movimientos'));must(rows.length===0,'NO_FINANCIAL_OPERATIONS');
 }
 stage('PASS');
 }finally{persist();if(browser)await browser.close()}})().catch(e=>{console.error('AUD06_VISUAL_FAIL',step,/^[A-Z0-9_]+$/.test(String(e?.message||''))?e.message:e?.name||'Error');process.exitCode=1});
