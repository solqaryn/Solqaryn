import {createRequire} from 'node:module';
const {chromium,expect}=createRequire(new URL('../../frontend/package.json',import.meta.url))('@playwright/test');
import {readFileSync} from 'node:fs';
const spec=JSON.parse(readFileSync(0,'utf8'));
const origin='https://solqarynqa-nu.vercel.app';
if (spec.user!=='qap1live50312063521' || !Array.isArray(spec.rows) || spec.rows.length!==3) throw Error('Fixture');
let stage='login', browser, blocked=0;
const readReply=(page,method,path)=>page.waitForResponse(r=>new URL(r.url()).origin===origin&&new URL(r.url()).pathname===path&&r.request().method()===method,{timeout:50000});
try {
 browser=await chromium.launch({headless:true});
 const ctx=await browser.newContext({viewport:{width:1280,height:900},timezoneId:'UTC',serviceWorkers:'block'});
 await ctx.route('**/*', async route=>{
  const req=route.request(), url=new URL(req.url()), method=req.method();
  if(url.origin!==origin) return route.abort();
  if(['GET','HEAD','OPTIONS'].includes(method) || (method==='POST'&&['/api/auth/login','/api/auth/renovar'].includes(url.pathname))) return route.continue();
  blocked++; return route.abort();
 });
 const p=await ctx.newPage();p.setDefaultTimeout(45000);
 await p.goto(origin+'/login',{waitUntil:'domcontentloaded'});
 const form=p.locator('app-login form[aria-labelledby="login-title"]');
 await form.locator('input[autocomplete="username"]').fill(spec.user);
 await form.locator('input[autocomplete="current-password"]').fill(spec.password);
 const [a]=await Promise.all([readReply(p,'POST','/api/auth/login'),form.locator('button[type="submit"]').click()]);
 if(a.status()!==200||!(await a.json()).success) throw Error('Login');
 await p.locator('#empresa-id').fill('186');
 const [member]=await Promise.all([readReply(p,'GET','/api/tenant-context/186'),p.getByRole('button',{name:'Entrar a la empresa',exact:true}).click()]);
 const m=await member.json();
 if(member.status()!==200||m.data?.empresaId!==186||m.data.esAdministrador) throw Error('Tenant');
 await p.waitForURL(u=>u.origin===origin&&u.pathname!=='/login');
 for(const width of [1280]){
  await p.setViewportSize({width,height:900});
  for(const d of spec.rows){
   if(d.method!=='promedio') for(const [route,host,id] of [['compras','app-compra-detail',d.compra],['ventas','app-venta-detail',d.venta]]){
    stage=route+'_'+d.method+'_'+width;
    const scope=stage;
    stage=scope+'_api';
    const [detail]=await Promise.all([readReply(p,'GET','/api/'+route+'/'+id),p.goto(origin+'/'+route+'/'+id,{waitUntil:'domcontentloaded'})]);
    console.log('QA_FN03_P1_NAVEGADOR_HTTP=PASS route='+route+' method='+d.method+' width='+width+' status='+detail.status());
    if(detail.status()!==200) throw Error('Detail denied');
    const reply=await detail.json();
    if(!reply.success||reply.data?.id!==id) throw Error('Wrong document');
    const evidence=reply.data.detalles?.find(x=>[x.productoSku,x.productoNombre].includes(d.sku));
    if(!evidence) throw Error('No fixture in document');
    const view=p.locator(host);
    stage=scope+'_estado';
    await expect(view.locator('.badge').first()).toHaveText(/^anulada$/i,{timeout:45000});
    stage=scope+'_producto';
    if(!evidence.productoNombre) throw Error('Missing product name');
    await expect(view.getByRole('region',{name:'Detalle de productos'}).getByText(evidence.productoNombre,{exact:true}).first()).toBeVisible();
    console.log('QA_FN03_P1_NAVEGADOR_RUTA=PASS route='+route+' method='+d.method+' width='+width);
   }
   stage='kardex_'+d.method+'_'+width;
   await p.goto(origin+'/inventario/movimientos',{waitUntil:'domcontentloaded'});
   const prefix=stage;
   const k=p.locator('app-movimientos-list'), sel=k.getByRole('combobox',{name:'Producto',exact:true});
   stage=prefix+'_catalogo';
   await expect(k.getByRole('button',{name:'Aplicar filtros',exact:true})).toBeEnabled({timeout:55000});
   const clear=k.getByRole('button',{name:'Limpiar',exact:true});
   await expect(clear).toBeVisible();
   await clear.click();
   await expect(k.getByRole('button',{name:'Aplicar filtros',exact:true})).toBeEnabled({timeout:55000});
   stage=prefix+'_opcion';
   const options=p.getByRole('listbox');
   await expect(async()=>{
     if(await sel.getAttribute('aria-expanded')==='true') await sel.press('Escape');
     await expect(options).toHaveCount(0,{timeout:3000});
     await sel.click({timeout:5000});
     await expect(options.getByRole('option',{name:d.sku,exact:true})).toBeVisible({timeout:4000});
   }).toPass({timeout:45000,intervals:[1000,2000,3500]});
   await options.getByRole('option',{name:d.sku,exact:true}).click();
   const button=k.getByRole('button',{name:'Aplicar filtros',exact:true});
   await expect(button).toBeEnabled();
   stage=prefix+'_http';
   const [res]=await Promise.all([p.waitForResponse(r=>{
     const u=new URL(r.url());return u.origin===origin&&u.pathname==='/api/inventario/movimientos/paged'&&r.request().method()==='GET'&&u.searchParams.get('productoId')===String(d.product);
   },{timeout:50000}),button.click()]);
   console.log('QA_FN03_P1_NAVEGADOR_HTTP=PASS route=kardex method='+d.method+' width='+width+' status='+res.status());
   if(res.status()!==200) throw Error('Proxy');
   const data=await res.json();
   stage=prefix+'_datos';
   if(!data.success||!data.data?.items?.some(m=>m.id===d.move&&m.productoId===d.product)) throw Error('Movimiento ausente');
   stage=prefix+'_fila';
   const reversal=k.getByRole('row').filter({has:p.getByRole('button',{name:'Ver movimiento '+d.move,exact:true})});
   await expect(reversal).toContainText(d.sku);
   console.log('QA_FN03_P1_NAVEGADOR_RUTA=PASS route=kardex method='+d.method+' width='+width);
  }
 }
 if(blocked) throw Error('Unexpected write');
 console.log('QA_FN03_P1_NAVEGADOR_FINAL=PASS');
} catch(_error){
 console.error('QA_FN03_P1_NAVEGADOR_ETAPA=FAIL stage='+stage);
 process.exitCode=1;
} finally { await browser?.close(); }
