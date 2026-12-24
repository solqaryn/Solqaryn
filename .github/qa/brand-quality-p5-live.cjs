'use strict';
const {chromium}=require('playwright'),assert=require('node:assert/strict'),{mkdir}=require('node:fs/promises');
const ROOT='https://solqarynqa.cloud',expectedMain=process.env.EXPECTED_PUBLIC_MAIN;
assert.match(expectedMain||'',/^main-[A-Z0-9]+\.js$/);
const widths=[320,360,375,390,412,414,430,480,768,1024,1280,1440,1920,2048,2400,2560];
const wait=ms=>new Promise(r=>setTimeout(r,ms));
async function json(ctx,url,headers={}){
 for(let n=0;n<2;n++){
  const r=await ctx.request.get(url,{headers,timeout:35000,maxRedirects:0});
  if(n===0&&[429,502,503,504].includes(r.status())){const sec=Number(r.headers()['retry-after']||(r.status()===429?65:15));assert.ok(sec>=0&&sec<=90);await wait(Math.max(sec,1)*1000);continue;}
  assert.equal(r.status(),200,'HTTP '+r.status()+' '+new URL(url).pathname);
  assert.match(r.headers()['cache-control']||'',/no-store/);
  return r.json();
 }
}
async function assertHome(page,url,a){
 assert.equal(page.url(),url);
 await page.getByRole('link',{name:a.nombreComercial+', inicio',exact:true}).waitFor({timeout:35000});
 await page.getByRole('heading',{name:'Aún no hay categorías públicas',exact:true}).waitFor({timeout:35000});
 assert.equal(await page.locator('.hero,.category-card').count(),0);
 assert.equal(await page.locator('#categorias [role="alert"],.featured-status [role="alert"]').count(),0);
}
async function matrix(page){
 for(const width of widths){await page.setViewportSize({width,height:844});assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'overflow '+width);}
}
(async()=>{const browser=await chromium.launch({headless:true,args:['--no-sandbox']});try{
 await mkdir('test-results/brand-quality-p5-live',{recursive:true});
 const ctx=await browser.newContext({viewport:{width:320,height:844},reducedMotion:'reduce'});
 const directory=await json(ctx,ROOT+'/servicio-publico/directorio?pagina=1');
 assert.equal(directory.empresas.length,1);const a=directory.empresas[0];assert.equal(a.principal,ROOT+'/'+a.slug);
 const modes=[{origin:ROOT,base:'/'+a.slug,label:'slug'},{origin:'https://'+a.slug+'.solqarynqa.cloud',base:'',label:'subdomain'},{origin:'https://'+a.slug+'.com',base:'',label:'domain'}];
 let cells=0,retries=0;
 for(const t of modes){
  const ruta=t.base||'/',url=t.origin+ruta,page=await ctx.newPage();
  const data=await json(ctx,t.origin+'/servicio-publicacion-direccion?ruta='+encodeURIComponent(ruta));
  assert.equal(data.slug,a.slug);assert.equal(data.portada.errorCategorias,false);assert.equal(data.portada.errorDestacados,false);
  assert.deepEqual(data.portada.categorias,[]);assert.deepEqual(data.portada.destacados,[]);
  const headers={'X-Storefront-Scope':data.ambito};
  const cats=await json(ctx,t.origin+'/servicio-publico/catalogo/categorias?ruta='+encodeURIComponent(ruta),headers);
  const featured=await json(ctx,t.origin+'/servicio-publico/catalogo/productos/destacados?ruta='+encodeURIComponent(ruta)+'&limite=1',headers);
  assert.deepEqual(cats.data,[]);assert.deepEqual(featured.data,[]);
  const res=await page.goto(url,{waitUntil:'domcontentloaded',timeout:35000});assert.equal(res.status(),200);assert.ok((await res.text()).includes(expectedMain));
  await assertHome(page,url,a);await matrix(page);cells+=widths.length;console.log('BRAND_P5_REAL_SOURCE_EMPTY_PASS',t.label);await page.setViewportSize({width:320,height:844});
  await page.keyboard.press('Tab');assert.ok(await page.locator('.skip-link').evaluate(el=>document.activeElement===el));
  await page.keyboard.press('Enter');assert.ok(await page.locator('#contenido-principal').evaluate(el=>document.activeElement===el));assert.equal(page.url(),url);
  await page.screenshot({path:'test-results/brand-quality-p5-live/'+t.label+'-source-empty-320.png',fullPage:true});
  // Controlled failure in browser only: preserve actual response/identity and no invented content.
  // Match the pathname, not a glob over a query whose ruta contains slashes.
  let intercepted=0;
  await page.route(u=>u.origin===t.origin&&u.pathname==='/servicio-publicacion-direccion',async route=>{
    intercepted++; const body=structuredClone(data); // exact already verified source, no products/categorias synthesized
    assert.deepEqual(body.portada.categorias,[]);assert.deepEqual(body.portada.destacados,[]);
    body.portada.errorCategorias=true;body.portada.errorDestacados=true;
    await route.fulfill({status:200,headers:{'Cache-Control':'no-store'},contentType:'application/json',body:JSON.stringify(body)});
  },{times:1});
  await page.reload({waitUntil:'domcontentloaded',timeout:35000});
  const c=page.locator('#categorias').getByRole('button',{name:'Intentar de nuevo',exact:true}),d=page.locator('.featured-status').getByRole('button',{name:'Reintentar',exact:true});
  await c.waitFor({timeout:35000});await d.waitFor({timeout:35000});assert.equal(intercepted,1,'controlled resolver fault captured exactly once');assert.equal(await page.locator('.hero,.category-card').count(),0);
  const responseFor=operation=>page.waitForResponse(r=>new URL(r.url()).origin===t.origin&&new URL(r.url()).pathname==='/servicio-publico/catalogo/'+operation&&r.request().method()==='GET',{timeout:35000});
  // Arm observations before keyboard actions; verified empty HTTP response is necessary, not just a transient DOM state.
  const catResponse=responseFor('categorias');await c.press('Enter');const cr=await catResponse;
  console.log('BRAND_P5_LIVE_RETRY_HTTP',t.label,'categorias',cr.status());
  assert.equal(cr.status(),200);const cb=await cr.json();assert.equal(cb.success,true);assert.deepEqual(cb.data,[]);
  await page.getByRole('heading',{name:'Aún no hay categorías públicas',exact:true}).waitFor({timeout:35000});assert.equal(await d.count(),1);
  const featuredResponse=responseFor('productos/destacados');await d.press('Enter');const fr=await featuredResponse;
  console.log('BRAND_P5_LIVE_RETRY_HTTP',t.label,'destacados',fr.status());
  assert.equal(fr.status(),200);const fb=await fr.json();assert.equal(fb.success,true);assert.deepEqual(fb.data,[]);
  await page.locator('.featured-status[aria-busy="false"]').waitFor({state:'attached',timeout:35000});
  await page.locator('.featured-status [role="alert"]').waitFor({state:'detached',timeout:35000});
  await assertHome(page,url,a);retries+=2;
  // No user data written. Deep link and keyboard focus in actual empty catalogue.
  const list=t.origin+t.base+'/categorias';await page.goto(list,{waitUntil:'domcontentloaded',timeout:35000});
  await page.getByRole('heading',{name:'Aún no hay categorías públicas disponibles',exact:true}).waitFor({timeout:35000});await matrix(page);cells+=widths.length;
  await page.setViewportSize({width:320,height:844});await page.keyboard.press('Tab');await page.keyboard.press('Enter');assert.equal(page.url(),list);assert.ok(await page.locator('#contenido-categorias').evaluate(el=>document.activeElement===el));
  await page.close();console.log('BRAND_P5_LIVE_EXISTING_SOURCE_PASS',t.label);
 }
 console.log('BRAND_P5_LIVE_EXISTING_PASS',cells,'RETRIES_CONTROLLED',retries);
 await ctx.close();
}finally{await browser.close()}})().catch(e=>{console.error(e);process.exitCode=1});
