'use strict';
const {chromium}=require('playwright'),assert=require('node:assert/strict'),{mkdir}=require('node:fs/promises');
const ROOT='https://solqarynqa.cloud',B='qa-vitrina-p3',expectedMain=process.env.EXPECTED_PUBLIC_MAIN;
assert.match(expectedMain||'',/^main-[A-Z0-9]+\.js$/);
const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));
async function get(ctx,url){for(let i=0;i<2;i++){const r=await ctx.request.get(url,{timeout:35000,maxRedirects:0});if(i===0&&[429,502,503,504].includes(r.status())){const seconds=Number(r.headers()['retry-after']||(r.status()===429?65:15));assert.ok(seconds>=0&&seconds<=90);await wait(Math.max(seconds,1)*1000);continue;}assert.equal(r.status(),200,'HTTP '+r.status()+' '+new URL(url).pathname);return r.json();}}
async function open(page,t,path=''){const url=t.origin+t.base+(path||(!t.base?'/':''));const r=await page.goto(url,{waitUntil:'domcontentloaded',timeout:35000});assert.equal(r?.status(),200,'HTTP '+r?.status()+' '+new URL(url).pathname);assert.ok((await r.text()).includes(expectedMain),'exact QA package');await page.getByRole('link',{name:t.e.nombreComercial+', inicio',exact:true}).waitFor({timeout:35000});assert.equal(new URL(page.url()).pathname,new URL(url).pathname);}
async function img(el){const i=el.locator('img.gallery-frame').first();await i.waitFor({timeout:35000});await i.evaluate(async i=>{await i.decode();if(!i.naturalWidth||!i.naturalHeight)throw Error('invalid image')});return i.getAttribute('src');}
async function change(page,el,old){const start=Date.now();await el.locator('img.gallery-frame').first().evaluate((i,prev)=>new Promise((resolve,reject)=>{const root=i.closest('[data-gallery-multiple]');const time=setTimeout(()=>{obs.disconnect();reject(Error('rotation timeout'))},8500);const obs=new MutationObserver(()=>{const next=root.querySelector('img.gallery-frame')?.getAttribute('src');if(next&&next!==prev){clearTimeout(time);obs.disconnect();resolve(next)}});obs.observe(root,{childList:true,subtree:true,attributes:true,attributeFilter:['src']});}),old);const elapsed=Date.now()-start;return {src:await img(el),elapsed};}
async function rotate(page,el,kind){await el.scrollIntoViewIfNeeded();await page.mouse.move(1,1);await page.evaluate(()=>document.activeElement?.blur());let first=await img(el);const x=await change(page,el,first),y=await change(page,el,x.src);assert.notEqual(x.src,first,kind);assert.equal(y.src,first,kind+' wrap');assert.ok(y.elapsed>=4200&&y.elapsed<=7000,kind+' interval '+y.elapsed);assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),kind+' overflow');console.log('BRAND_P3_LIVE_SURFACE_PASS',kind,y.elapsed);}
(async()=>{let phase='directory';const browser=await chromium.launch({headless:true,args:['--no-sandbox']});try{
 const ctx=await browser.newContext({viewport:{width:390,height:844}});const page=await ctx.newPage();
 let directory;for(let i=0;i<15;i++){directory=await get(ctx,ROOT+'/servicio-publico/directorio?pagina=1');if(directory.empresas.length===2&&directory.empresas.some(e=>e.slug===B))break;await wait(8000);}assert.equal(directory.empresas.length,2);
 const b=directory.empresas.find(e=>e.slug===B),a=directory.empresas.find(e=>e.slug!==B);assert.ok(a&&b&&a.nombreComercial!==b.nombreComercial);
 const modes=[{origin:new URL(a.principal).origin,base:'',e:a,label:'dominio A'},{origin:'https://'+a.slug+'.solqarynqa.cloud',base:'',e:a,label:'subdominio A'},{origin:ROOT,base:'/'+a.slug,e:a,label:'slug A'},{origin:ROOT,base:'/'+b.slug,e:b,label:'slug B'}];await mkdir('test-results/brand-carousel-p3-live',{recursive:true});
 const errors=[];page.on('pageerror',e=>errors.push(e.message));const own=new Map();
 for(let n=0;n<modes.length;n++){
  const t=modes[n];phase=t.label;
  const result=await get(ctx,t.origin+'/servicio-publicacion-direccion?'+new URLSearchParams({ruta:t.base||'/'}));assert.equal(result.portada.identidad.nombreComercial,t.e.nombreComercial);
  let p=result.portada.destacados[0],c=result.portada.categorias.find(c=>c.nombre.startsWith('QA Vitrina P3'));for(let i=0;i<10&&(!c||c.imagenes?.length!==2);i++){await wait(6000);const check=await get(ctx,t.origin+'/servicio-publicacion-direccion?'+new URLSearchParams({ruta:t.base||'/'}));p=check.portada.destacados[0];c=check.portada.categorias.find(c=>c.nombre.startsWith('QA Vitrina P3'));}assert.ok(p&&c);assert.equal(new Set(p.imagenes).size,2);assert.equal(new Set(c.imagenes).size,2);
  assert.ok(c.imagenes.every(u=>u.startsWith('https://')&&u.includes('solqaryn_qa')));own.set(t.e.slug,c.imagenes);
  await open(page,t);await rotate(page,page.locator('.hero-gallery'),'destacado');await rotate(page,page.locator('.category-gallery').filter({hasText:c.nombre}),'categoría portada');
  await open(page,t,'/categorias');await rotate(page,page.locator('.category-card').filter({hasText:c.nombre}),'listado categorías');
  await open(page,t,'/categoria/'+c.slug);await rotate(page,page.locator('.category-art').first(),'detalle categoría');await rotate(page,page.locator('.category-product-card').filter({hasText:p.nombre}),'producto en categoría');
  await open(page,t,'/productos?categoria='+encodeURIComponent(c.slug));await rotate(page,page.locator('.product-card').filter({hasText:p.nombre}),'catálogo');
  await open(page,t,'/producto/'+p.slug);const gallery=page.locator('.gallery');await rotate(page,gallery,'ficha');await gallery.locator('.main-image-button').click();await page.locator('dialog[open]').waitFor();const expanded=await page.locator('dialog[open] img').getAttribute('src');await page.waitForTimeout(5400);assert.equal(await page.locator('dialog[open] img').getAttribute('src'),expanded);await page.getByRole('button',{name:'Cerrar imagen ampliada'}).click();
  await rotate(page,page.locator('.related-card').filter({hasText:'QA P3 Relacionado'}),'relacionado');await page.screenshot({path:'test-results/brand-carousel-p3-live/ficha-'+n+'.png',fullPage:true});
  console.log('BRAND_P3_LIVE_PASS',t.label);
 }
 assert.equal(own.size,2);const owners=[...own.values()];assert.equal(owners[0].some(u=>owners[1].includes(u)),false,'tenant gallery separation');
 assert.deepEqual(errors,[]);console.log('BRAND_P3_LIVE_BROWSER_PASS');await ctx.close();
}catch(e){console.error('BRAND_P3_LIVE_FAILURE',phase,e.name,String(e.message).split('\n')[0].slice(0,220));process.exitCode=1;}finally{await browser.close()}})();
