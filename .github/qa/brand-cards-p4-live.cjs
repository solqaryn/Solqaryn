'use strict';
const {chromium}=require('playwright'),assert=require('node:assert/strict'),{mkdir}=require('node:fs/promises');
const ROOT='https://solqarynqa.cloud',B='qa-vitrina-p4',expectedMain=process.env.EXPECTED_PUBLIC_MAIN;
assert.match(expectedMain||'',/^main-[A-Z0-9]+\.js$/);
const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));
async function json(ctx,url){
 for(let n=0;n<2;n++){
  const r=await ctx.request.get(url,{timeout:35000,maxRedirects:0});
  if(n===0&&[429,502,503,504].includes(r.status())){const sec=Number(r.headers()['retry-after']||(r.status()===429?65:15));assert.ok(sec>=0&&sec<=90);await wait(Math.max(sec,1)*1000);continue;}
  assert.equal(r.status(),200,'HTTP '+r.status()+' '+new URL(url).pathname);return r.json();
 }
}
async function open(page,t,path=''){
 const url=t.origin+t.base+(path||(!t.base?'/':''));
 const r=await page.goto(url,{waitUntil:'domcontentloaded',timeout:35000});assert.equal(r?.status(),200,'HTTP '+r?.status()+' '+new URL(url).pathname);
 assert.ok((await r.text()).includes(expectedMain),'exact public QA package');await page.getByRole('link',{name:t.e.nombreComercial+', inicio',exact:true}).waitFor({timeout:35000});
 assert.equal(new URL(page.url()).pathname,new URL(url).pathname);
}
async function checkGeometry(page,grid,card,name,price,media,width){
 await page.setViewportSize({width,height:844});await card.first().waitFor({timeout:35000});
 const cols=await page.locator(grid).evaluate(el=>getComputedStyle(el).gridTemplateColumns.split(' ').filter(x=>x.endsWith('px')).length);
 assert.ok(width<500?cols===2:cols>=3,grid+' width '+width+' cols '+cols);
 assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'horizontal overflow '+grid+' '+width);
 for(const el of await card.all()){
  const g=await el.evaluate((el,{name,price,media})=>{const c=el.getBoundingClientRect(),n=el.querySelector(name)?.getBoundingClientRect(),p=price?el.querySelector(price)?.getBoundingClientRect():null,m=el.querySelector(media)?.getBoundingClientRect(),i=el.querySelector(media+' img'),ir=i?.getBoundingClientRect();return {own:c.width>=134&&el.scrollWidth-el.clientWidth<=1,name:!!n&&n.x>=c.x-1&&n.right<=c.right+1,order:!!m&&!!n&&m.bottom<=n.y+1,price:!price||!!p&&!!n&&n.bottom<=p.y+1&&p.x>=c.x-1&&p.right<=c.right+1,image:!i||getComputedStyle(i).objectFit==='contain'&&getComputedStyle(i).transform==='none'&&ir.x>=m.x-1&&ir.right<=m.right+1&&ir.y>=m.y-1&&ir.bottom<=m.bottom+1};},{name,price,media});
  assert.ok(Object.values(g).every(Boolean),grid+' geometric check '+width+' '+JSON.stringify(g));
 }
}
async function metrics(card,media){
 return card.evaluate((el,media)=>{const style=getComputedStyle(el),m=new DOMMatrix(style.transform==='none'?'matrix(1,0,0,1,0,0)':style.transform),f=el.querySelector(media),i=f?.querySelector('img');return{scale:m.a,y:m.f,shadow:style.boxShadow,frame:f?[f.offsetWidth,f.offsetHeight]:null,img:i?[i.offsetWidth,i.offsetHeight,getComputedStyle(i).transform]:null};},media);
}
async function hover(page,card,media){
 await card.scrollIntoViewIfNeeded();await page.mouse.move(1,1);await page.waitForTimeout(280);const before=await metrics(card,media);
 await card.hover({position:{x:6,y:6}});await page.waitForTimeout(320);const over=await metrics(card,media);
 assert.ok(Math.abs(over.scale-1.03)<.002&&Math.abs(over.y+4)<.2,'hover transform '+JSON.stringify(over));assert.notEqual(over.shadow,before.shadow);
 assert.deepEqual(over.frame,before.frame);assert.deepEqual(over.img,before.img);
 await page.mouse.move(1,1);await page.waitForTimeout(280);assert.equal((await metrics(card,media)).scale,1);
}
async function touchTest(browser,t,path,productName){
 const p=await browser.newPage({viewport:{width:320,height:844},hasTouch:true,isMobile:true});
 try{
  await open(p,t,path);const card=p.locator('.product-card').filter({hasText:productName}).first();await card.waitFor({timeout:35000});
  const btn=card.locator('app-storefront-gallery-controls button').last();await btn.scrollIntoViewIfNeeded();const b=await btn.boundingBox();assert.ok(b.width>=44&&b.height>=44);const x=b.x+b.width/2,y=b.y+b.height/2;
  assert.ok(await btn.evaluate((el,xy)=>el.contains(document.elementFromPoint(xy.x,xy.y)),{x,y}));
  const old=await card.locator('img.gallery-frame').first().getAttribute('src');const cdp=await p.context().newCDPSession(p);
  await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y}]});await p.waitForTimeout(300);
  assert.equal(await card.getAttribute('data-commercial-pressed'),'true');assert.ok(Math.abs((await metrics(card,'.product-media')).scale-.985)<.003);
  await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});await p.waitForTimeout(350);
  assert.equal(await card.getAttribute('data-commercial-pressed'),null);assert.equal((await metrics(card,'.product-media')).scale,1);assert.notEqual(await card.locator('img.gallery-frame').first().getAttribute('src'),old);
  await cdp.detach();
 }finally{await p.close();}
}
(async()=>{let phase='directory';const browser=await chromium.launch({headless:true,args:['--no-sandbox']});try{
 const ctx=await browser.newContext({viewport:{width:390,height:844},reducedMotion:'reduce'});const page=await ctx.newPage();let directory;
 for(let i=0;i<15;i++){directory=await json(ctx,ROOT+'/servicio-publico/directorio?pagina=1');if(directory.empresas.length===2&&directory.empresas.some(x=>x.slug===B))break;await wait(5000);}
 assert.equal(directory.empresas.length,2);const a=directory.empresas.find(e=>e.slug!==B),b=directory.empresas.find(e=>e.slug===B);assert.ok(a&&b&&a.nombreComercial!==b.nombreComercial);
 const modes=[{origin:new URL(a.principal).origin,base:'',e:a,label:'dominio-A'},{origin:'https://'+a.slug+'.solqarynqa.cloud',base:'',e:a,label:'subdominio-A'},{origin:ROOT,base:'/'+a.slug,e:a,label:'slug-A'},{origin:ROOT,base:'/'+b.slug,e:b,label:'slug-B'}];
 await mkdir('test-results/brand-cards-p4-live',{recursive:true});const errors=[],imgs=new Map();page.on('pageerror',e=>errors.push(e.message));let cells=0;
 for(const t of modes){
  phase=t.label;let pub,cats,p;
  for(let i=0;i<10;i++){pub=await json(ctx,t.origin+'/servicio-publicacion-direccion?'+new URLSearchParams({ruta:t.base||'/'}));cats=pub.portada.categorias.filter(c=>c.nombre.startsWith('QA Vitrina P4'));p=pub.portada.destacados[0];if(cats.length===2&&cats.every(c=>c.imagenes?.length===1)&&p?.imagenes?.length===2)break;await wait(4000);}
  assert.equal(pub.portada.identidad.nombreComercial,t.e.nombreComercial);assert.equal(cats.length,2);assert.ok(cats.every(c=>c.imagenes.length===1&&c.imagenes[0].includes('solqaryn_qa')));assert.ok(p&&p.imagenes.length===2);
  imgs.set(t.e.slug,cats.flatMap(c=>c.imagenes));const cat=cats.find(c=>c.nombre.split(' ')[4]==='0')||cats.find(c=>c.nombre.includes(' 0 '));assert.ok(cat,'primary category');const filter='/productos?categoria='+encodeURIComponent(cat.slug);
  const surfaces=[
   ['inicio','','.category-grid','.category-gallery','.category-copy strong',null,'.category-art',cat.nombre],
   ['categorias','/categorias','.categories-grid','.category-card','.category-copy strong',null,'.category-circle',cat.nombre],
   ['catalogo',filter,'.product-grid','.product-card','.product-body h2','.price-copy strong','.product-media',p.nombre],
   ['categoria','/categoria/'+cat.slug,'.category-products-grid','.category-product-card','.category-product-body h3','.category-product-price','.category-product-media',p.nombre],
   ['relacionados','/producto/'+p.slug,'.related-grid','.related-card','.related-body h3','.related-body strong','.related-media','QA P4 Relacionado']
  ];
  for(const [label,path,grid,selector,name,price,media,needle] of surfaces){
   await page.emulateMedia({reducedMotion:'reduce'});await page.setViewportSize({width:390,height:844});await open(page,t,path);const cards=page.locator(selector),focus=cards.filter({hasText:needle}).first();await focus.waitFor({timeout:35000});
   if(label==='catalogo'||label==='categoria'||label==='relacionados')assert.ok(await cards.count()>=2,label+' actual two+ cards');
   for(const w of [320,390,1280]){await checkGeometry(page,grid,cards,name,price,media,w);cells++;}
   const img=focus.locator(media+' img').first();await img.waitFor({timeout:35000});await img.evaluate(i=>i.decode());assert.ok(await img.evaluate(i=>i.naturalWidth>0));
   await page.emulateMedia({reducedMotion:'no-preference'});await hover(page,focus,media);if(label==='inicio'){const feature=page.locator('.hero[data-commercial-card]');await feature.waitFor();await hover(page,feature,'.hero-visual');}
   await page.emulateMedia({reducedMotion:'reduce'});await page.setViewportSize({width:320,height:844});
   if(t.label==='slug-A'||t.label==='slug-B')await page.screenshot({path:'test-results/brand-cards-p4-live/'+t.label+'-'+label+'-320.png',fullPage:true});
   if(label==='catalogo'&&(t.label==='slug-A'||t.label==='slug-B')){await page.setViewportSize({width:1280,height:900});await page.screenshot({path:'test-results/brand-cards-p4-live/'+t.label+'-'+label+'-1280.png',fullPage:true});}
   console.log('BRAND_P4_LIVE_SURFACE_PASS',phase,label);
  }
  await touchTest(browser,t,filter,p.nombre);console.log('BRAND_P4_LIVE_TOUCH_PASS',phase);
  await open(page,t,filter);const link=page.locator('.product-card').filter({hasText:p.nombre}).first().getByRole('link',{name:'Ver producto',exact:true});await link.focus();await page.keyboard.press('Tab');await page.keyboard.press('Shift+Tab');assert.ok(await link.evaluate(el=>document.activeElement===el&&getComputedStyle(el).outlineStyle!=='none'),'keyboard focus visible');await link.press('Enter');await page.waitForURL(t.origin+t.base+'/producto/'+p.slug,{timeout:35000});await page.locator('.main-image-button').waitFor();console.log('BRAND_P4_LIVE_KEYBOARD_PASS',phase);
 }
 const all=[...imgs.values()];assert.equal(all.length,2);assert.ok(!all[0].some(url=>all[1].includes(url)));assert.deepEqual(errors,[]);assert.equal(cells,60);console.log('BRAND_P4_LIVE_BROWSER_PASS',cells);
 await ctx.close();
}catch(e){console.error('BRAND_P4_LIVE_FAILURE',phase,e.name,String(e.message).split('\n')[0].slice(0,300));process.exitCode=1;}finally{await browser.close()}})();
