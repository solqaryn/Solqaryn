'use strict';
const { chromium }=require('playwright'), assert=require('node:assert/strict'),{mkdir}=require('node:fs/promises');
const ROOT='https://solqarynqa.cloud',B='qa-vitrina-p1';
const wait=ms=>new Promise(r=>setTimeout(r,ms));
async function get(ctx,url){
 for(let n=0;n<2;n++){const r=await ctx.request.get(url,{timeout:35000,maxRedirects:0});if([429,502,503,504].includes(r.status())&&n===0){const sec=Number(r.headers()['retry-after']||(r.status()===429?65:15));assert.ok(sec>=0&&sec<=90);console.log('BRAND_P1_TRANSIENT_HTTP',r.status(),new URL(url).pathname,sec);await wait(Math.max(1,sec)*1000);continue;}assert.equal(r.status(),200,'HTTP '+r.status()+' '+new URL(url).pathname);return r.json();}
}
async function reg(ctx,t){return get(ctx,t.origin+'/servicio-publicacion-direccion?'+new URLSearchParams({ruta:t.base||'/'}));}
async function open(page,t){const url=t.origin+(t.base||'/');const r=await page.goto(url,{waitUntil:'domcontentloaded',timeout:35000});assert.equal(r?.status(),200,'HTTP '+r?.status()+' '+new URL(url).pathname);assert.ok((await r.text()).includes('main-GW6OJIWF.js'),'exact QA package');await page.getByRole('link',{name:t.e.nombreComercial+', inicio',exact:true}).waitFor({timeout:35000});assert.equal(new URL(page.url()).pathname,t.base||'/');assert.equal(await page.title(),t.e.nombreComercial);await page.locator('#categorias .category-card').first().waitFor({timeout:35000});}
const labels=['dominio A','subdominio A','slug A','slug B'];
(async()=>{let phase='directory';const browser=await chromium.launch({headless:true,args:['--no-sandbox']});try{
 const ctx=await browser.newContext({viewport:{width:390,height:844}});const page=await ctx.newPage(),directory=await get(ctx,ROOT+'/servicio-publico/directorio?pagina=1');
 assert.equal(directory.empresas.length,2);const b=directory.empresas.find(e=>e.slug===B),a=directory.empresas.find(e=>e.slug!==B);assert.ok(a&&b&&a.nombreComercial!==b.nombreComercial);
 const baseA=new URL(a.principal).origin;assert.notEqual(baseA,ROOT);
 const modes=[{origin:baseA,base:'',e:a},{origin:'https://'+a.slug+'.solqarynqa.cloud',base:'',e:a},{origin:ROOT,base:'/'+a.slug,e:a},{origin:ROOT,base:'/'+b.slug,e:b}];
 const ids={};await mkdir('test-results/brand-home-live',{recursive:true});
 for(let i=0;i<modes.length;i++){const t=modes[i];phase='featured '+labels[i];const result=await reg(ctx,t),p=result.portada.destacados[0];assert.equal(result.portada.destacados.length,1);assert.ok(p?.esDestacado&&p.nombre&&p.slug&&p.id);
  assert.equal(result.portada.identidad.nombreComercial,t.e.nombreComercial);if(ids[t.e.slug])assert.equal(ids[t.e.slug],p.id);else ids[t.e.slug]=p.id;
  const model=p.modelos.find(m=>!m.estaAgotado&&m.cantidadDisponible>0)||p.modelos[0];const price=Number(model?.precio??p.precio);assert.ok(Number.isFinite(price)&&price>0);
  await open(page,t);const hero=page.locator('.hero');await hero.getByRole('heading',{name:p.nombre,exact:true}).waitFor({timeout:35000});assert.equal(await hero.count(),1);assert.equal(await page.locator('.hero-placeholder,.hero-checkout,.benefits,.purchase-path,.featured-grid').count(),0);
  const img=hero.locator('img');await img.waitFor({timeout:35000});assert.ok(await img.evaluate(async el=>{await el.decode();return el.naturalWidth>0;}));
  const priceText=await hero.locator('.hero-price').innerText();assert.equal(priceText,new Intl.NumberFormat('es-HN',{style:'currency',currency:result.portada.identidad.moneda||'HNL'}).format(price));
  assert.doesNotMatch(await page.locator('main').innerText(),/Todo lo que buscas|\btiendas?\b/i);
  await page.getByRole('searchbox').waitFor();await page.getByRole('button',{name:/Abrir carrito/}).first().waitFor();
  for(const width of [320,390,1280]){await page.setViewportSize({width,height:844});assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));assert.ok((await hero.boundingBox()).height<420);assert.ok((await hero.getByRole('button',{name:'Ver producto'}).boundingBox()).height>=44);}
  await page.setViewportSize({width:390,height:844});if(i===2||i===3)await page.screenshot({path:'test-results/brand-home-live/featured-'+i+'.png',fullPage:true});
  await hero.getByRole('button',{name:'Ver producto'}).click();await page.waitForURL(t.origin+t.base+'/producto/'+p.slug,{timeout:35000});await page.getByRole('heading',{name:p.nombre,exact:true}).waitFor({timeout:35000});
  console.log('BRAND_P1_LIVE_FEATURED_PASS',labels[i],p.id,price);
 }
 assert.notEqual(ids[a.slug],ids[b.slug]);console.log('BRAND_P1_LIVE_FEATURED_ALL_PASS');
 phase='wait empty';const deadline=Date.now()+180000;let done=false;
 while(Date.now()<deadline){const r=await reg(ctx,modes[2]);if(r.portada.destacados.length===0){done=true;break;}await wait(10000);}
 assert.ok(done,'fixture did not switch to no featured');
 for(let i=0;i<modes.length;i++){const t=modes[i];phase='empty '+labels[i];const r=await reg(ctx,t);assert.equal(r.portada.destacados.length,0);await open(page,t);assert.equal(await page.locator('.hero,.hero-placeholder,.featured-grid').count(),0);assert.equal(await page.locator('main > section').first().getAttribute('id'),'categorias');assert.equal(await page.getByRole('button',{name:'Ver producto',exact:true}).count(),0);if(i===2||i===3)await page.screenshot({path:'test-results/brand-home-live/empty-'+i+'.png',fullPage:true});console.log('BRAND_P1_LIVE_EMPTY_PASS',labels[i]);}
 await ctx.close();console.log('BRAND_P1_LIVE_BROWSER_PASS');
}catch(e){console.error('BRAND_P1_LIVE_FAILURE',phase,e.name,String(e.message).split('\n')[0].slice(0,160));process.exitCode=1;}finally{await browser.close()}})();
