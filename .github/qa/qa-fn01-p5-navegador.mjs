import {createRequire} from 'node:module';
import {readFileSync} from 'node:fs';
const {chromium,expect}=createRequire(new URL('../../frontend/package.json',import.meta.url))('@playwright/test');
const d=JSON.parse(readFileSync(0,'utf8'));
const origin='https://solqarynqa-nu.vercel.app';
if (process.env.GITHUB_REPOSITORY!=='solqaryn/Solqaryn' || process.env.GITHUB_REF!=='refs/heads/qa' ||
    d.empresa!==192 || !/^qafn1uiab[0-9]+$/.test(d.user) || !d.password || d.casos.length!==3 ||
    !d.casos.every(c=>Number.isSafeInteger(c.recepcion)&&c.recepcion>0)) throw Error('Fixture');
let stage='inicio',browser;
const reply=(p,method,path)=>p.waitForResponse(r=>new URL(r.url()).origin===origin&&new URL(r.url()).pathname===path&&r.request().method()===method,{timeout:50000});
const buscar=async (dialog,i,label,code)=>{
 await dialog.getByLabel(label,{exact:true}).nth(i).fill(code);
 await dialog.getByRole('button',{name:'Buscar',exact:true}).nth(i).click();
};
try {
 browser=await chromium.launch({headless:true});
 const ctx=await browser.newContext({viewport:{width:390,height:844},timezoneId:'UTC',serviceWorkers:'block'});
 const confirmations=new Map(d.casos.filter(c=>!c.confirmada).map(c=>['/api/recepciones-compra/'+c.recepcion+'/confirmar',0]));
 await ctx.route('**/*',async route=>{
  const req=route.request(),u=new URL(req.url()),m=req.method();
  if(u.origin!==origin) return route.abort();
  if(['GET','HEAD','OPTIONS'].includes(m)||m==='POST'&&['/api/auth/login','/api/auth/renovar'].includes(u.pathname)) return route.continue();
  if(m==='POST'&&confirmations.get(u.pathname)===0){confirmations.set(u.pathname,1); return route.continue();}
  return route.abort();
 });
 const p=await ctx.newPage();p.setDefaultTimeout(35000);
 await p.goto(origin+'/login',{waitUntil:'domcontentloaded'});
 const form=p.locator('app-login form[aria-labelledby="login-title"]');
 await form.locator('input[autocomplete="username"]').fill(d.user);
 await form.locator('input[autocomplete="current-password"]').fill(d.password);
 const [auth]=await Promise.all([reply(p,'POST','/api/auth/login'),form.locator('button[type="submit"]').click()]);
 if(auth.status()!==200||!(await auth.json()).success) throw Error('Login');
 stage='empresa';
 await p.locator('#empresa-id').fill(String(d.empresa));
 const [member]=await Promise.all([reply(p,'GET','/api/tenant-context/192'),p.getByRole('button',{name:'Entrar a la empresa',exact:true}).click()]);
 const m=await member.json();
 if(member.status()!==200||m.data?.empresaId!==192||m.data.esAdministrador) throw Error('Tenant');
 await p.waitForURL(u=>u.origin===origin&&u.pathname!=='/login');
 for(const c of d.casos){
  const width=c.tipo==='serie'?390:1280;
  await p.setViewportSize({width,height:900});
  stage=c.tipo+'_detalle';
  const path='/recepciones-compra/'+c.recepcion;
  await p.goto(origin+path,{waitUntil:'domcontentloaded'});
  if(c.confirmada){
   stage=c.tipo+'_recibida_lectura';
   await expect(p.locator('strong.status[data-status]')).toHaveText('Recibida',{timeout:20000});
   stage=c.tipo+'_identificadores_lectura';
   const list=p.getByRole('list',{name:'Lotes y series de la recepción'});
   if(c.tipo==='ordinaria') await expect(list).toHaveCount(0);
   else for(const id of (c.tipo==='serie'?c.series:c.lotes)) await expect(list).toContainText(id.codigo);
   console.log('QA_FN01_P5_BROWSER_CASO=PASS tipo='+c.tipo+' width='+width+' modo=lectura');
   continue;
  }
  await p.getByTestId('confirmar-recepcion').click();
  const dialog=p.getByRole('dialog');
  await expect(dialog).toBeVisible();
  const confirm=dialog.getByRole('button',{name:'Confirmar',exact:true});
  let expected={};
  if(c.tipo==='serie'){
   stage='serie_invalida';
   await expect(confirm).toBeDisabled();
   await buscar(dialog,0,'Número de serie',d.ajena.series[0].codigo);
   await expect(dialog.getByRole('alert')).toContainText('no está disponible');
   await expect(confirm).toBeDisabled();
   await dialog.getByRole('button',{name:'Cancelar',exact:true}).click();
   await expect(p.getByTestId('confirmar-recepcion')).toBeVisible();
   await p.getByTestId('confirmar-recepcion').click();
   stage='serie_duplicada';
   await buscar(dialog,0,'Número de serie',c.series[0].codigo);
   await expect(dialog.getByRole('status').filter({hasText:c.series[0].codigo})).toBeVisible();
   await dialog.getByRole('button',{name:'Agregar serie'}).click();
   await buscar(dialog,1,'Número de serie',c.series[0].codigo);
   await expect(dialog.getByRole('status').filter({hasText:c.series[0].codigo})).toHaveCount(2);
   await expect(confirm).toBeDisabled();
   await buscar(dialog,1,'Número de serie',c.series[1].codigo);
   await expect(dialog.getByRole('status').filter({hasText:c.series[1].codigo})).toBeVisible();
   expected={detalles:[{recepcionCompraDetalleId:c.detalle,partidas:c.series.map(s=>({loteId:c.lotes[0].id,serieId:s.id,cantidad:1}))}]};
  } else if(c.tipo==='lote'){
   stage='lote_cantidades';
   await dialog.getByRole('button',{name:'Agregar lote'}).click();
   for(let i=0;i<2;i++){
    await buscar(dialog,i,'Código de lote',c.lotes[i].codigo);
    await expect(dialog.getByRole('status').filter({hasText:c.lotes[i].codigo})).toBeVisible();
    await dialog.getByLabel('Cantidad del lote').nth(i).fill('2');
   }
   expected={detalles:[{recepcionCompraDetalleId:c.detalle,partidas:c.lotes.map(s=>({loteId:s.id,serieId:null,cantidad:2}))}]};
  } else {
   await expect(dialog.getByLabel('Número de serie')).toHaveCount(0);
   await expect(dialog.getByLabel('Código de lote')).toHaveCount(0);
  }
  stage=c.tipo+'_confirmar';
  await expect(confirm).toBeEnabled();
  const [r]=await Promise.all([reply(p,'POST','/api'+path+'/confirmar'),confirm.click()]);
  console.log('QA_FN01_P5_BROWSER_CONFIRMACION_HTTP='+ (r.status()===200?'PASS':'FAIL')+' tipo='+c.tipo+' codigo='+r.status());
  stage=c.tipo+'_respuesta';
  if(r.status()!==200||!(await r.json()).success) throw Error('Respuesta de confirmar');
  stage=c.tipo+'_payload';
  expect(r.request().postDataJSON()).toEqual(expected);
  stage=c.tipo+'_estado';
  await expect(p.locator('strong.status[data-status]')).toHaveText('Recibida',{timeout:20000});
  stage=c.tipo+'_persistencia';
  await p.reload({waitUntil:'domcontentloaded'});
  await expect(p.locator('strong.status[data-status]')).toHaveText('Recibida',{timeout:20000});
  const list=p.getByRole('list',{name:'Lotes y series de la recepción'});
  if(c.tipo==='ordinaria') await expect(list).toHaveCount(0);
  else for(const id of (c.tipo==='serie'?c.series:c.lotes)) await expect(list).toContainText(id.codigo);
  console.log('QA_FN01_P5_BROWSER_CASO=PASS tipo='+c.tipo+' width='+width+' modo=confirmacion');
 }
 if([...confirmations.values()].some(x=>x!==1)) throw Error('No se verificaron las tres confirmaciones');
 console.log('QA_FN01_P5_BROWSER_UI=PASS');
} catch {
 console.error('QA_FN01_P5_BROWSER_UI=FAIL stage='+stage); process.exitCode=1;
} finally {if(browser) await browser.close();}
