import {createRequire} from 'node:module';
import {resolve} from 'node:path';
import {readFileSync,writeFileSync,renameSync} from 'node:fs';
const require=createRequire(resolve('frontend/package.json'));
const {chromium}=require('playwright');
const {expect:baseExpect}=require('@playwright/test');
const expect=baseExpect.configure({timeout:30000});
const base='https://solqarynqa-nu.vercel.app',env=process.env;
const need=ok=>{if(!ok)throw Error('QA47 assertion');};
need(env.CI==='true'&&env.GITHUB_REPOSITORY==='solqaryn/Solqaryn'&&env.GITHUB_REF==='refs/heads/qa'&&env.GITHUB_EVENT_NAME==='push'&&env.GITHUB_RUN_ATTEMPT==='1'&&env.GITHUB_WORKFLOW==='QA - Lote 47 estados financieros LIVE');
need(env.QA_LIVE_USERNAME&&env.QA_LIVE_PASSWORD&&/^[1-9]\d{0,9}$/.test(env.QA_LIVE_TENANT||'')&&Number(env.QA_LIVE_TENANT)<=2147483647);
const tenant=env.QA_LIVE_TENANT;
const pair=JSON.parse(readFileSync(resolve(env.RUNNER_TEMP,'qa47-pair.json'),'utf8'));
need(pair.head===env.GITHUB_SHA&&pair.front===pair.head&&/^[a-f0-9]{40}$/.test(pair.back));
const fixturePath=resolve(env.RUNNER_TEMP,'qa47-period.json');
const fixture=JSON.parse(readFileSync(fixturePath,'utf8'));
const saveFixture=()=>{writeFileSync(fixturePath+'.tmp',JSON.stringify(fixture));renameSync(fixturePath+'.tmp',fixturePath);};
need(fixture.head===pair.head&&fixture.run===env.GITHUB_RUN_ID&&fixture.tenant===Number(tenant)&&['existing','fixture'].includes(fixture.mode));
const evidence={head:pair.head,backend:pair.back,frontend:pair.front,checks:[],routes:0,reports:0,periodReports:0,widths:0,writes:0,fixtureWrites:0,result:'FAIL'};
const mark=key=>{evidence.checks.push(key);console.log('QA_LOTE47_'+key+'=PASS');};
const routes=['/estados-financieros','/centro-reportes/financieros'];
const names=['Balance General','Estado de Resultados','Balance de Comprobaci\u00f3n','Libro Diario','Libro Mayor','Flujo de Efectivo'];
const widths=[320,360,375,390,412,414,430,480,768,1024,1280,1440,1920,2048,2400,2560];
const reportPath=/^\/api\/estados-financieros\/[1-6]$/;
const api=(r,path,method='GET')=>{const u=new URL(r.url());return u.origin===base&&u.pathname===path&&r.request().method()===method;};
const qa=(r,status=200)=>need(r.status()===status&&r.headers()['x-solqaryn-environment']==='QA');
const loginPath=u=>u.origin===base&&u.pathname==='/login';
const memberPath='/api/tenant-context/'+tenant,grantsPath='/api/permisos/mis-permisos/empresa/'+tenant;
const validDate=x=>typeof x==='string'&&/^\d{4}-\d{2}-\d{2}/.test(x)&&Number.isFinite(Date.parse(x));
const validId=x=>Number.isSafeInteger(x)&&x>0&&x<=2147483647;
const utcLimit=s=>s.replace(/(?:Z|\+00:00)$/i,'').replace(/(\.\d*?[1-9])0+$/,'$1').replace(/\.0+$/,'');
const validPeriod=x=>!!x&&validId(x.id)&&validDate(x.fechaInicio)&&validDate(x.fechaFin)&&Date.parse(x.fechaInicio)<=Date.parse(x.fechaFin)&&
  (x.estado===1?x.cerradoEnUtc===null:x.estado===2&&validDate(x.cerradoEnUtc));
const sameLimit=(actual,expected)=>validDate(actual)&&utcLimit(actual)===utcLimit(expected);
let fixtureDetailOk=fixture.mode==='existing';
let stage='browser',reads=0,loginPosts=0,abortReport=false,aborted=0,holdNext=false,held=false,holdDone=false,release;
const browser=await chromium.launch({headless:true});
try{
 const ctx=await browser.newContext({viewport:{width:390,height:900},serviceWorkers:'block',acceptDownloads:false});
 await ctx.route('**/*',async route=>{
   const r=route.request(),u=new URL(r.url()),m=r.method();
   if(u.origin===base&&m==='GET'&&reportPath.test(u.pathname)){
     reads++;
     if(abortReport){abortReport=false;aborted++;await route.abort('failed');return;}
     if(holdNext){
       holdNext=false;
       try{
         const response=await route.fetch({maxRedirects:0,timeout:45000});
         qa(response);
         held=true;
         await new Promise(resolve=>{release=resolve;});
         try{await route.fulfill({response});}catch{/* Browser may cancel the discarded request. */}
       }catch{/* Failure is detected by the held flag and the bounded test. */}
       finally{holdDone=true;}
       return;
     }
   }
   if(['GET','HEAD','OPTIONS'].includes(m)){await route.continue();return;}
   if(m==='POST'&&u.origin===base&&['/api/auth/login','/api/auth/renovar'].includes(u.pathname)){
     if(u.pathname==='/api/auth/login')loginPosts++;
     await route.continue();return;
   }
   evidence.writes++;await route.abort();
 });
 const page=await ctx.newPage();page.setDefaultTimeout(45000);
 const form=page.locator('app-login form[aria-labelledby="login-title"]');
 stage='anonymous';
 const denied=await ctx.request.get(base+'/api/estados-financieros/1?fechaDesde=2026-01-01&fechaHasta=2026-01-31',{maxRedirects:0});
 qa(denied,401);
 for(const path of routes){await page.goto(base+path,{waitUntil:'domcontentloaded'});await page.waitForURL(loginPath);await expect(form).toBeVisible();}
 need(reads===0);mark('ANONYMOUS');
 stage='login';
 await form.locator('input[autocomplete="username"]').fill(env.QA_LIVE_USERNAME);
 await form.locator('input[autocomplete="current-password"]').fill(env.QA_LIVE_PASSWORD);
 const [login]=await Promise.all([page.waitForResponse(r=>api(r,'/api/auth/login','POST')),form.locator('button[type="submit"]').click()]);
 qa(login);const auth=await login.json();need(auth.success===true&&typeof auth.data?.token==='string'&&auth.data.token.trim()&&Date.parse(auth.data.expiraEn)>Date.now());
 const input=page.locator('#empresa-id'),enter=page.getByRole('button',{name:'Entrar a la empresa',exact:true});
 await expect(input).toBeVisible();await input.fill(tenant);
 const [member,grants]=await Promise.all([page.waitForResponse(r=>api(r,memberPath),{timeout:90000}),page.waitForResponse(r=>api(r,grantsPath),{timeout:90000}),enter.click()]);
 qa(member);qa(grants);
 const m=await member.json(),g=await grants.json(),mh=await member.request().allHeaders(),gh=await grants.request().allHeaders();
 need(m.success===true&&String(m.data?.empresaId)===tenant&&mh.authorization?.startsWith('Bearer '));
 need(g.success===true&&typeof g.data?.esAdministrador==='boolean'&&Array.isArray(g.data?.permisos)&&gh.authorization?.startsWith('Bearer ')&&gh['x-empresa-id']===tenant);
 need(g.data.esAdministrador||g.data.permisos.includes('Finanzas:Ver'));
 need(g.data.esAdministrador||g.data.permisos.includes('Configuracion:Ver'));
 await page.waitForURL(u=>u.origin===base&&u.pathname!=='/login');
 need(loginPosts===1);mark('TENANT_PERMISSION');
 const headers={Authorization:'Bearer '+auth.data.token,'X-Empresa-Id':tenant,'Cache-Control':'no-cache'};
 const periodEndpoint=base+'/api/api/periodos-contables';
 async function discover(){
   stage='period-discovery-http';
   const p=await ctx.request.get(periodEndpoint+'?page=1&pageSize=25',{headers,maxRedirects:0,timeout:45000});
   console.log('QA_LOTE47_PERIOD_HTTP='+p.status()+' QA_BINDING='+(p.headers()['x-solqaryn-environment']==='QA'));
   qa(p);
   stage='period-discovery-envelope';
   const periods=await p.json(),paged=periods?.data;
   need(periods?.success===true&&Array.isArray(paged?.items));
   stage='period-discovery-pagination';
   need(paged.page===1&&paged.pageSize===25&&Number.isSafeInteger(paged.totalCount)&&paged.totalCount>=paged.items.length&&paged.items.length<=25);
   need((paged.totalCount===0)===(paged.items.length===0));
   stage='period-discovery-contract';need(paged.items.every(validPeriod));
   return paged;
 }
 let paged=await discover();
 const fixtureStart='1901-01-01T00:00:00Z',fixtureEnd='1901-01-01T23:59:59.999999Z';
 const exactFixture=x=>validPeriod(x)&&sameLimit(x.fechaInicio,fixtureStart)&&sameLimit(x.fechaFin,fixtureEnd);
 if(fixture.mode==='fixture'){
   stage='fixture-api-authority';
   need(paged.totalCount===0&&validId(m.data?.usuarioId)&&
     (g.data.esAdministrador||g.data.permisos.includes('Configuracion:Crear'))&&
     (g.data.esAdministrador||g.data.permisos.includes('Configuracion:Cerrar')));
   need(new RegExp('^QA47TEST'+env.GITHUB_RUN_ID+'[a-f0-9]{24}$').test(fixture.marker)&&
     fixture.createCorrelation===fixture.marker+'-create'&&fixture.closeCorrelation===fixture.marker+'-close');
   fixture.actor=m.data.usuarioId;fixture.createAttempted=true;saveFixture();
   stage='fixture-api-create';
   evidence.fixtureWrites++;
   const created=await ctx.request.post(periodEndpoint,{headers:{...headers,'X-Correlation-ID':fixture.createCorrelation},
     data:{fechaInicio:fixtureStart,fechaFin:fixtureEnd},maxRedirects:0,maxRetries:0,timeout:45000});
   console.log('QA_LOTE47_FIXTURE_CREATE_HTTP='+created.status());
   qa(created,201);need(created.headers()['x-correlation-id']===fixture.createCorrelation);
   const createdBody=await created.json(),p=createdBody?.data;
   need(createdBody?.success===true&&exactFixture(p)&&p.estado===1);
   fixture.id=p.id;fixture.closeAttempted=true;saveFixture();
   stage='fixture-api-close';
   evidence.fixtureWrites++;
   const closed=await ctx.request.post(periodEndpoint+'/'+p.id+'/cerrar',{headers:{...headers,'X-Correlation-ID':fixture.closeCorrelation},
     maxRedirects:0,maxRetries:0,timeout:45000});
   console.log('QA_LOTE47_FIXTURE_CLOSE_HTTP='+closed.status());
   qa(closed);need(closed.headers()['x-correlation-id']===fixture.closeCorrelation&&(await closed.json())?.success===true);
   stage='fixture-api-readback';
   const detail=await ctx.request.get(periodEndpoint+'/'+p.id,{headers,maxRedirects:0,timeout:45000});qa(detail);
   const detailBody=await detail.json(),confirmed=detailBody?.data;
   need(detailBody?.success===true&&exactFixture(confirmed)&&confirmed.id===p.id&&confirmed.estado===2);
   fixtureDetailOk=true;fixture.closedConfirmed=true;saveFixture();
   console.log('QA_LOTE47_FIXTURE_API_AUDITED=PASS');
   paged=await discover();
 }
 stage='period-selection';
 const period=fixture.mode==='fixture'?paged.items.find(x=>x.id===fixture.id)??null:paged.items[0]??null;
 if(fixture.mode==='fixture')need(exactFixture(period)&&period.estado===2&&fixture.closedConfirmed===true);
 console.log('QA_LOTE47_PERIOD_DISCOVERY='+(period?'AVAILABLE':'NO_RECORDS'));
 // El rango explicito no depende de la existencia de periodos.
 const desde='2026-01-01',hasta='2026-01-31';
 const view=page.locator('app-estados-financieros');
 const tipo=view.locator('select[formControlName="tipo"]'),submit=view.locator('button[type="submit"]');
 const alert=view.locator('.status.error'),result=view.locator('article.result');
 const idInput=view.locator('input[formControlName="periodoContableId"]');
 async function open(path){
   await page.goto(base+path,{waitUntil:'domcontentloaded'});await page.waitForURL(u=>u.origin===base&&u.pathname===path);
   await expect(view.locator('#financial-title')).toBeVisible();await expect(submit).toBeEnabled();
   if(path===routes[1])await expect(page.locator('nav[aria-label="Tipos de reportes disponibles"] a[href="/centro-reportes/financieros"]')).toHaveAttribute('aria-current','page');
 }
 async function range(a=desde,b=hasta){
   await view.locator('input[type="radio"][value="rango"]').check();
   await view.locator('input[formControlName="fechaDesde"]').fill(a);
   await view.locator('input[formControlName="fechaHasta"]').fill(b);
 }
 const normalized=x=>String(x).trim().replace(/\s+/g,' ');
 const rangeFilter=(a,b)=>({fechaDesde:a+'T00:00:00Z',fechaHasta:b+'T23:59:59.999999Z'});
 async function generate(k,filter,start,end){
   await tipo.selectOption({index:k-1});
   const [response]=await Promise.all([page.waitForResponse(r=>api(r,'/api/estados-financieros/'+k),{timeout:90000}),submit.click()]);
   qa(response);const u=new URL(response.url()),h=await response.request().allHeaders();
   need(h.authorization?.startsWith('Bearer ')&&h['x-empresa-id']===tenant);
   need([...u.searchParams.keys()].sort().join(',')===Object.keys(filter).sort().join(',')&&Object.entries(filter).every(([a,b])=>u.searchParams.get(a)===String(b)));
   const body=await response.json(),d=body.data;
   need(body.success===true&&d?.nombre===names[k-1]&&validDate(d.fechaInicio)&&validDate(d.fechaFin)&&d.fechaInicio.slice(0,10)===start&&d.fechaFin.slice(0,10)===end);
   if(filter.fechaDesde!=null)need(utcLimit(d.fechaInicio)===utcLimit(filter.fechaDesde)&&utcLimit(d.fechaFin)===utcLimit(filter.fechaHasta));
   if(filter.periodoContableId!=null){
     const checks={id:!!period&&filter.periodoContableId===period.id,
       start:!!period&&sameLimit(d.fechaInicio,period.fechaInicio),end:!!period&&sameLimit(d.fechaFin,period.fechaFin)};
     console.log('QA_LOTE47_POSITIVE_PERIOD_LIMITS='+JSON.stringify(checks));
     need(Object.values(checks).every(Boolean));
   }
   need(Array.isArray(d.lineas)&&d.lineas.every(l=>!!l&&Number.isSafeInteger(l.cuentaContableId)&&l.cuentaContableId>=0&&Number.isFinite(l.saldo)&&typeof l.esRaiz==='boolean')&&Array.isArray(d.totales)&&d.totales.every(t=>typeof t?.etiqueta==='string'&&Number.isFinite(t.valor)));
   await expect(result.locator('h2')).toHaveText(d.nombre);
   await expect(result.locator('tbody tr')).toHaveCount(d.lineas.length);
   await expect(result.locator('dl.totals dt')).toHaveCount(d.totales.length);
   if(!d.lineas.length)await expect(result.locator('.empty')).toBeVisible();
   else{
     const rows=await result.locator('tbody tr').evaluateAll(nodes=>nodes.map(n=>Array.from(n.querySelectorAll('td')).map(t=>t.textContent)));
     need(rows.every((r,i)=>r.length===3&&normalized(r[0])===normalized(d.lineas[i].cuentaCodigo||'\u2014')&&normalized(r[1])===normalized(d.lineas[i].cuentaNombre||'Sin nombre')&&!!normalized(r[2])));
   }
   const totals=await result.locator('dl.totals dt').allTextContents();
   need(totals.every((x,i)=>normalized(x)===normalized(d.totales[i].etiqueta)));
   if(k===6)need(d.lineas.length===3&&d.lineas.every(l=>l.cuentaContableId===0));
   await expect(alert).toHaveCount(0);await expect(submit).toBeEnabled();
 }
 stage='routes-and-reports';
 for(const path of routes){
   stage='route-open-'+String(routes.indexOf(path)+1);
   await open(path);
   stage='invalid-filters-'+String(routes.indexOf(path)+1);
   const before=reads;await submit.click();await expect(alert).toBeVisible();need(reads===before);
   await idInput.fill('1.5');await submit.click();await expect(alert).toBeVisible();need(reads===before);
   await range('2026-02-01','2026-01-01');await submit.click();await expect(alert).toBeVisible();need(reads===before);
   await range();
   for(let k=1;k<=6;k++){
     stage='range-report-'+String(routes.indexOf(path)+1)+'-'+String(k);
     await generate(k,rangeFilter(desde,hasta),desde,hasta);evidence.reports++;
   }
   stage='responsive-'+String(routes.indexOf(path)+1);
   for(const width of widths){
     await page.setViewportSize({width,height:900});
     await expect(tipo).toBeVisible();await expect(submit).toBeVisible();await expect(result).toBeVisible();
     await expect.poll(()=>page.evaluate(()=>Math.max(document.documentElement.scrollWidth,document.body.scrollWidth)-document.documentElement.clientWidth)).toBeLessThanOrEqual(2);
     evidence.widths++;
   }
   await page.setViewportSize({width:390,height:900});
   if(period){
     await view.locator('input[type="radio"][value="periodo"]').check();await idInput.fill(String(period.id));
     stage='existing-period-report';
     await generate(1,{periodoContableId:period.id},period.fechaInicio.slice(0,10),period.fechaFin.slice(0,10));evidence.periodReports++;
   }else{
     stage='absent-period-report';
     // Solo cuando la consulta autenticada acredita cero periodos.
     await view.locator('input[type="radio"][value="periodo"]').check();
     const absentId='2147483647';
     await idInput.fill(absentId);await tipo.selectOption({index:0});
     const [missing]=await Promise.all([page.waitForResponse(r=>api(r,'/api/estados-financieros/1'),{timeout:90000}),submit.click()]);
     qa(missing,404);
     const missingUrl=new URL(missing.url()),missingHeaders=await missing.request().allHeaders();
     need([...missingUrl.searchParams.keys()].join(',')==='periodoContableId'&&missingUrl.searchParams.get('periodoContableId')===absentId);
     need(missingHeaders.authorization?.startsWith('Bearer ')&&missingHeaders['x-empresa-id']===tenant);
     await expect(alert).toHaveText('No fue posible generar el estado financiero. Intente nuevamente.');
     await expect(result).toHaveCount(0);await expect(submit).toBeEnabled();
     console.log('QA_LOTE47_ABSENT_PERIOD=PASS');
   }
   evidence.routes++;
 }
 mark('RANGE_REPORTS');mark('RESPONSIVE');
 if(period&&evidence.periodReports===2)mark('PERIOD_REPORTS');
 else if(!period&&evidence.routes===2){
   mark('ABSENT_PERIOD_REPORTS');
   console.log('QA_LOTE47_PERIOD_REPORTS=NOT_RUN_NO_RECORDS');
 }
 stage='transport';
 await range();await tipo.selectOption({index:0});abortReport=true;
 await submit.click();await expect(alert).toHaveText('No fue posible generar el estado financiero. Intente nuevamente.');await expect(result).toHaveCount(0);await expect(submit).toBeEnabled();need(aborted===1);
 await generate(1,rangeFilter(desde,hasta),desde,hasta);mark('TRANSPORT_RECOVERY');
 stage='stale';
 await tipo.selectOption({index:1});holdNext=true;await submit.click();
 await expect.poll(()=>held,{timeout:90000}).toBe(true);
 await tipo.selectOption({index:2});await expect(submit).toBeEnabled();await expect(result).toHaveCount(0);
 release();release=undefined;await expect.poll(()=>holdDone).toBe(true);
 await expect(result).toHaveCount(0);
 await generate(3,rangeFilter(desde,hasta),desde,hasta);mark('STALE_CANCEL');
 stage='logout';
 await page.getByRole('button',{name:'Cerrar sesi\u00f3n',exact:true}).click();await page.waitForURL(loginPath);await expect(form).toBeVisible();
 for(const path of routes){await page.goto(base+path,{waitUntil:'domcontentloaded'});await page.waitForURL(loginPath);await expect(form).toBeVisible();}
 mark('LOGOUT');await ctx.close();
 stage='coverage';need(evidence.writes===0&&evidence.fixtureWrites===(fixture.mode==='fixture'?2:0)&&evidence.routes===2&&evidence.reports===12&&evidence.widths===32&&loginPosts===1);
 stage='period-positive-coverage';need(evidence.periodReports===2);
 stage='period-detail-coverage';need(fixtureDetailOk);
 evidence.result='PASS';
}catch{console.error('QA_LOTE47_STAGE_FAIL='+stage);process.exitCode=1;}
finally{release?.();await browser.close();writeFileSync(resolve(env.RUNNER_TEMP,'qa47-evidence.json'),JSON.stringify(evidence)+'\n');}
