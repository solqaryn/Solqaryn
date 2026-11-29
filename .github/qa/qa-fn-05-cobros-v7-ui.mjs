import {createRequire} from 'node:module';
import {createHash} from 'node:crypto';
import {resolve} from 'node:path';
const require=createRequire(resolve('frontend/package.json'));
const {chromium}=require('playwright');
const {expect}=require('@playwright/test');
const chunks=[];
for await(const chunk of process.stdin) chunks.push(chunk);
const spec=JSON.parse(Buffer.concat(chunks).toString('utf8'));
if(spec.base!=='https://solqarynqa-nu.vercel.app'||process.env.GITHUB_REF!=='refs/heads/qa'||!/^qa12[0-9a-f]{10}A$/.test(spec.user)||!Number.isInteger(spec.tenant)||!Number.isInteger(spec.invoice)||spec.amount!==50||spec.before!==100||spec.balance!==200)throw Error('QA12 browser scope');
const browser=await chromium.launch({headless:true});
let stage='login';
try{
  const context=await browser.newContext({viewport:{width:1440,height:900}});
  const page=await context.newPage();
  page.setDefaultTimeout(30000);
  await page.goto(spec.base+'/login');
  await page.locator('input[autocomplete="username"]').fill(spec.user);
  await page.locator('input[autocomplete="current-password"]').fill(spec.password);
  await page.locator('button[type="submit"]').click();
  await page.locator('#empresa-id').fill(String(spec.tenant));
  await page.getByRole('button',{name:'Entrar a la empresa'}).click();
  await page.waitForURL(url=>url.pathname!=='/login',{timeout:30000});
  stage='payment_form';
  const path='/facturas/'+spec.invoice+'/pagos';
  const api=spec.base+'/api'+path;
  const storageKey='solqaryn.cobro-pendiente.v1:'+spec.tenant+':'+spec.invoice;
  await page.goto(spec.base+path);
  await expect(page.getByRole('heading',{name:/^Pagos de /})).toBeVisible();
  const form=page.locator('mat-card.formulario').filter({has:page.getByRole('heading',{name:'Registrar pago',exact:true})});
  await expect(form).toHaveCount(1);
  await form.locator('mat-select').first().click();
  await page.getByRole('option',{name:spec.methodName,exact:true}).click();
  await form.locator('input[type="number"]').fill(String(spec.amount));
  await form.locator('input[maxlength="120"]').fill(spec.reference);
  const button=form.getByRole('button',{name:'Registrar pago',exact:true});
  await expect(button).toBeEnabled();
  stage='real_payment_response_lost';
  let key, payment, submissions=0, intercepted=false, routeFailure=false;
  await page.route(api,async route=>{
    if(route.request().method()!=='POST'){await route.continue();return}
    submissions++;
    try{
      const request=route.request().postDataJSON();
      if(submissions!==1||request.monto!==spec.amount||request.saldoEsperado!==spec.balance||request.metodoPago!==spec.methodCode||request.referencia!==spec.reference||!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(request.claveIdempotencia))throw Error('Request identity');
      key=request.claveIdempotencia;
      // Forward once to the actual QA API, then lose only the response.
      const res=await route.fetch({maxRetries:0,maxRedirects:0,timeout:45000});
      const result=await res.json();
      if(res.status()!==200||res.headers()['x-solqaryn-environment']!=='QA'||result.success!==true||result.data?.id!==spec.invoice||result.data.totalPagado!==spec.before+spec.amount||result.data.saldoPendiente!==spec.balance-spec.amount||result.data.pagos?.length!==2)throw Error('Actual payment response');
      const matches=result.data.pagos.filter(p=>p.referencia===spec.reference&&p.monto===spec.amount&&!p.anulado);
      if(matches.length!==1||!Number.isInteger(matches[0].id))throw Error('Payment identity');
      payment=matches[0].id;
      intercepted=true;
    }catch{routeFailure=true}
    await route.abort('failed');
  });
  await button.click();
  await expect.poll(()=>intercepted||routeFailure,{timeout:60000}).toBe(true);
  if(routeFailure||submissions!==1||!intercepted)throw Error('Live response not confirmed');
  await expect(page.getByRole('button',{name:'Recuperar cobro pendiente',exact:true})).toBeEnabled();
  const stored=await page.evaluate(k=>sessionStorage.getItem(k),storageKey);
  if(stored!==key)throw Error('Pending key not persisted');
  stage='reload_recovery';
  const response=page.waitForResponse(r=>r.url()===api+'/recuperar'&&r.request().method()==='POST',{timeout:60000});
  await page.reload();
  const recovered=await response;
  const result=await recovered.json();
  if(recovered.status()!==200||recovered.headers()['x-solqaryn-environment']!=='QA'||recovered.request().postDataJSON().claveIdempotencia!==key||result.success!==true||result.data?.id!==spec.invoice||result.data.totalPagado!==spec.before+spec.amount||result.data.saldoPendiente!==spec.balance-spec.amount||result.data.pagos?.length!==2||!result.data.pagos.some(p=>p.id===payment))throw Error('Recovery identity or balance');
  await expect.poll(()=>page.evaluate(k=>sessionStorage.getItem(k),storageKey)).toBeNull();
  await expect(page.getByRole('button',{name:'Recuperar cobro pendiente',exact:true})).toHaveCount(0);
  await expect(page.getByRole('button',{name:'Registrar pago',exact:true})).toBeVisible();
  if(submissions!==1)throw Error('Unexpected second write');
  console.log('QA12_BROWSER_RECOVERY=PASS hash='+createHash('sha256').update(key.toLowerCase()).digest('hex')+' payment='+payment);
}catch{
  console.error('QA12_BROWSER_FAILED_STAGE='+stage);
  process.exitCode=1;
}finally{await browser.close()}
