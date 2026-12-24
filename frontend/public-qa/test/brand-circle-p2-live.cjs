'use strict';
const {chromium}=require('playwright'),assert=require('node:assert/strict'),{mkdir}=require('node:fs/promises');
const ROOT='https://solqarynqa.cloud',B='qa-vitrina-p2',expectedMain=process.env.EXPECTED_PUBLIC_MAIN;
assert.match(expectedMain||'',/^main-[A-Z0-9]+\.js$/);
const wait=ms=>new Promise(r=>setTimeout(r,ms));
async function get(ctx,url){
 for(let n=0;n<2;n++){const r=await ctx.request.get(url,{timeout:35000,maxRedirects:0});if([429,502,503,504].includes(r.status())&&n===0){const sec=Number(r.headers()['retry-after']||(r.status()===429?65:15));assert.ok(sec>=0&&sec<=90);console.log('P2_TRANSIENT_HTTP',r.status(),new URL(url).pathname,sec);await wait(Math.max(1,sec)*1000);continue;}assert.equal(r.status(),200,'HTTP '+r.status()+' '+new URL(url).pathname);return r.json();}
}
async function reg(ctx,t){return get(ctx,t.origin+'/servicio-publicacion-direccion?'+new URLSearchParams({ruta:t.base||'/'}));}
async function open(page,t,path=''){const url=t.origin+t.base+(path||(!t.base?'/':''));const r=await page.goto(url,{waitUntil:'domcontentloaded',timeout:35000});assert.equal(r?.status(),200,'HTTP '+r?.status()+' '+new URL(url).pathname);assert.ok((await r.text()).includes(expectedMain),'exact QA package');await page.getByRole('link',{name:t.e.nombreComercial+', inicio',exact:true}).waitFor({timeout:35000});assert.equal(new URL(page.url()).pathname,new URL(url).pathname);}
function rgb(color){let s=color.slice(1);if(s.length===3)s=s.split('').map(x=>x+x).join('');return 'rgb('+s.match(/../g).map(x=>parseInt(x,16)).join(', ')+')';}
async function geom(frame,expected,requireImage=false){
 await frame.waitFor({timeout:35000});if(requireImage)await frame.locator('img').evaluate(async i=>{await i.decode()});
 const r=await frame.evaluate(el=>{const s=getComputedStyle(el),b=el.getBoundingClientRect(),img=el.querySelector('img'),im=img?.getBoundingClientRect(),i=img?getComputedStyle(img):null;return {w:b.width,h:b.height,r:[s.borderTopLeftRadius,s.borderTopRightRadius,s.borderBottomLeftRadius,s.borderBottomRightRadius],bg:s.backgroundColor,overflow:s.overflow,d:im?{w:im.width,h:im.height,x:im.x-b.x,y:im.y-b.y,nw:img.naturalWidth,nh:img.naturalHeight,fit:i.objectFit,position:i.objectPosition}:null};});
 assert.equal(r.bg,rgb(expected));assert.ok(Math.abs(r.w-r.h)<=1&&r.r.every(x=>x==='50%'));assert.equal(r.overflow,'hidden');
 if(requireImage){const d=r.d;assert.ok(d?.nw&&d?.nh);assert.equal(d.fit,'contain');assert.equal(d.position,'50% 50%');assert.ok(Math.abs(d.w-d.h)<=1);assert.ok(Math.abs(d.x-(r.w-d.w)/2)<1.1);assert.ok(Math.abs(d.y-(r.h-d.h)/2)<1.1);assert.ok(Math.hypot(d.w/2,d.h/2)<r.w/2);}
 return r;
}
async function corners(page,frame,expected){
 const g=await geom(frame,expected,true),d=g.d;const scale=Math.min(d.w/d.nw,d.h/d.nh),w=d.nw*scale,h=d.nh*scale;const screen=await frame.screenshot();const samples=await page.evaluate(async ({base,w,h})=>{const i=new Image();i.src='data:image/png;base64,'+base;await i.decode();const c=document.createElement('canvas');c.width=i.naturalWidth;c.height=i.naturalHeight;const ctx=c.getContext('2d');ctx.drawImage(i,0,0);return [[.15,.15],[.85,.15],[.15,.85],[.85,.85]].map(([x,y])=>Array.from(ctx.getImageData(Math.round((c.width-w)/2+w*x),Math.round((c.height-h)/2+h*y),1,1).data).slice(0,3))},{base:screen.toString('base64'),w,h});
 const colors=[[255,0,0],[0,255,0],[0,0,255],[255,0,255]];samples.forEach((v,i)=>assert.ok(v.every((n,j)=>Math.abs(n-colors[i][j])<=18),'corner '+i+' '+v));return g;
}
(async()=>{let phase='directory';const browser=await chromium.launch({headless:true,args:['--no-sandbox']});try{
 const ctx=await browser.newContext({viewport:{width:390,height:844}});const page=await ctx.newPage(),directory=await get(ctx,ROOT+'/servicio-publico/directorio?pagina=1');assert.equal(directory.empresas.length,2);
 const b=directory.empresas.find(e=>e.slug===B),a=directory.empresas.find(e=>e.slug!==B);assert.ok(a&&b&&a.nombreComercial!==b.nombreComercial);
 const modes=[{origin:new URL(a.principal).origin,base:'',e:a,label:'dominio A'},{origin:'https://'+a.slug+'.solqarynqa.cloud',base:'',e:a,label:'subdominio A'},{origin:ROOT,base:'/'+a.slug,e:a,label:'slug A'},{origin:ROOT,base:'/'+b.slug,e:b,label:'slug B'}];const colors={};await mkdir('test-results/brand-circle-p2-live',{recursive:true});
 for(let i=0;i<modes.length;i++){const t=modes[i];phase=t.label;const result=await reg(ctx,t),p=result.portada.destacados[0];assert.equal(result.portada.destacados.length,1);assert.equal(result.portada.identidad.nombreComercial,t.e.nombreComercial);const expected=result.portada.tema.colorSecundario||'#075985';assert.match(expected,/^#[\da-f]{3}([\da-f]{3})?$/i);if(colors[t.e.slug])assert.equal(colors[t.e.slug],expected);colors[t.e.slug]=expected;
  await page.setViewportSize({width:390,height:844});await open(page,t);const frame=page.locator('.hero-visual'),cards=page.locator('#categorias .category-art');await page.getByRole('heading',{name:p.nombre,exact:true}).waitFor();await cards.first().waitFor();
  for(const width of [320,390,1280,2560]){await page.setViewportSize({width,height:900});await corners(page,frame,expected);for(const c of await cards.all())await geom(c,expected);assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));}
  await page.setViewportSize({width:390,height:844});if(i===2||i===3)await page.screenshot({path:'test-results/brand-circle-p2-live/portada-'+i+'.png',fullPage:true});
  await open(page,t,'/categorias');const list=page.locator('.category-circle');await list.first().waitFor({timeout:35000});for(const c of await list.all())await geom(c,expected);
  const testCategory=result.portada.categorias.find(c=>c.nombre.startsWith('QA Vitrina P2'));assert.ok(testCategory);await open(page,t,'/categoria/'+testCategory.slug);await geom(page.locator('.category-circle'),expected);if(i===2||i===3)await page.screenshot({path:'test-results/brand-circle-p2-live/categoria-'+i+'.png',fullPage:true});
  console.log('BRAND_P2_LIVE_PASS',t.label,expected,p.id,'4 widths','gallery photos available',result.portada.categorias.filter(c=>c.imagenes?.length).length);
 }
 assert.notEqual(colors[a.slug],colors[b.slug],'distinct tenant secondary colors');
 console.log('BRAND_P2_LIVE_BROWSER_PASS');await ctx.close();
}catch(e){console.error('BRAND_P2_LIVE_FAILURE',phase,e.name,String(e.message).split('\n')[0].slice(0,220));process.exitCode=1;}finally{await browser.close()}})();
