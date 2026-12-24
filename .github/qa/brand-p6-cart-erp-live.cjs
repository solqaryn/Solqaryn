'use strict';
const {chromium}=require('playwright'),assert=require('node:assert/strict'),{mkdir,writeFile}=require('node:fs/promises');
const ROOT='https://solqarynqa.cloud',ADMIN='https://solqarynqa-nu.vercel.app',B='qa-vitrina-p6',sha=process.env.EXPECTED_PUBLIC_MAIN,secret=process.env.SOLQARYN_QA_VITRINA_P6_STAFF_TEMP;assert.match(sha||'',/^main-[A-Z0-9]+\.js$/);assert.ok(secret&&secret.length>=32);
const T=35000,OUT='test-results/brand-p6-cart-erp',widths=[320,360,375,390,412,414,430,480,768,1024,1280,1440,1920,2048,2400,2560],sleep=ms=>new Promise(r=>setTimeout(r,ms));
const path=(t,op,p={})=>t.origin+'/servicio-publico/'+op+'?'+new URLSearchParams({ruta:t.base||'/',...p}),origin=(t,p)=>t.origin+t.base+p;
async function get(ctx,url,headers={}){const r=await ctx.request.get(url,{headers,timeout:T,maxRedirects:0});assert.equal(r.status(),200,new URL(url).pathname);return r.json();}
async function open(page,t,p){
 const url=origin(t,p),r=await page.goto(url,{waitUntil:'domcontentloaded',timeout:T});assert.equal(r?.status(),200,url);assert.ok((await r.text()).includes(sha));await page.getByRole('link',{name:t.e.nombreComercial+', inicio',exact:true}).waitFor({timeout:T});assert.equal(new URL(page.url()).pathname,new URL(url).pathname);
}
const cartKey=t=>'tenant:v4:'+t.scope+':storefront:carrito:v3:bd';
const refs=async(page,t)=>page.evaluate(k=>JSON.parse(localStorage.getItem(k)||'[]').map(x=>({id:x.productoId,qty:x.unidades})),cartKey(t));
const expected=t=>[{id:t.p.id,qty:1}];
let cells=0;
async function matrix(page,t){for(const w of widths){await page.setViewportSize({width:w,height:844});assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'cart overflow '+t.label+' '+w);cells++;}await page.setViewportSize({width:390,height:844});}
async function diagnostic(page,t,stage){
 const states=await page.locator('main').first().innerText({timeout:1000}).catch(()=>'(no main)');const safe=states.replace(/\s+/g,' ').slice(0,300);
 console.log('P6_CART_STAGE_DIAGNOSTIC',t.label,stage,new URL(page.url()).pathname,'refs',JSON.stringify(await refs(page,t).catch(()=>[])),safe);
}
async function add(page,t){
 let stage='open product';try{
 console.log('P6_CART_STAGE',t.label,stage);await open(page,t,'/producto/'+t.p.slug);
 stage='exact heading';await page.getByRole('heading',{name:t.p.nombre,exact:true}).waitFor({timeout:T});
 stage='empty prior references';assert.deepEqual(await refs(page,t),[]);
 stage='add button eligible';const btn=page.getByRole('button',{name:'Agregar al carrito',exact:true}).first();await btn.waitFor({timeout:T});assert.equal(await btn.isEnabled(),true);
 stage='click and storage';await btn.click({timeout:T});await page.waitForFunction(({k,id})=>{const xs=JSON.parse(localStorage.getItem(k)||'[]');return xs.length===1&&xs[0].productoId===id&&xs[0].unidades===1;},{k:cartKey(t),id:t.p.id},{timeout:T});
 assert.deepEqual(await refs(page,t),expected(t));console.log('P6_CART_PERSISTED_BEFORE_NAV',t.label,t.p.id);
 }catch(e){await diagnostic(page,t,stage);throw e;}
}
async function filled(page,t){
 let stage='open cart';let observed=[];
 const watch=r=>{let u=new URL(r.url());if(u.pathname==='/servicio-publico/catalogo/productos/contexto'&&r.request().method()==='POST')observed.push({url:u.pathname,status:r.status(),retry:r.headers()['retry-after'],response:r});};page.on('response',watch);
 try{
 for(let attempt=0;attempt<2;attempt++){
   await open(page,t,'/carrito');stage='authoritative hydration';
   const deadline=Date.now()+T;while(!observed.length&&Date.now()<deadline)await sleep(100);
   assert.ok(observed.length,'missing hydration HTTP');const response=observed.at(-1);console.log('P6_CART_HYDRATION_HTTP',t.label,response.status);
   if([429,503,504].includes(response.status)&&attempt===0){const retry=Number(response.retry||(response.status===429?65:15));assert.ok(retry>0&&retry<=90);assert.deepEqual(await refs(page,t),expected(t),'error must preserve refs');console.log('P6_CART_RECOVERY_WAIT',t.label,retry);await sleep(retry*1000);observed=[];continue;}
   assert.equal(response.status,200);const json=await response.response.json();assert.equal(json.success,true);assert.deepEqual(json.data.map(x=>x.id),[t.p.id]);
   stage='render exact cart product';await page.getByRole('heading',{name:t.p.nombre,exact:true}).waitFor({timeout:T});assert.deepEqual(await refs(page,t),expected(t));
   assert.equal(await page.locator('input[type=number]').first().inputValue(),'1');await matrix(page,t);await page.screenshot({path:OUT+'/'+t.label+'-carrito.png',fullPage:true});console.log('P6_CART_VISIBLE_PASS',t.label,t.p.id);return;
 }
 throw Error('cart recovery exhausted');
 }catch(e){await diagnostic(page,t,stage);throw e;}finally{page.off('response',watch);}
}
async function empty(page,t){await open(page,t,'/carrito');await page.locator('.empty-cart').waitFor({timeout:T});assert.deepEqual(await refs(page,t),[]);}
async function clear(page,t){await page.getByRole('button',{name:'Vaciar carrito'}).click();await page.locator('.empty-cart').waitFor({timeout:T});assert.deepEqual(await refs(page,t),[]);console.log('P6_CART_CLEAR_PASS',t.label);}
(async()=>{let phase='directory';const browser=await chromium.launch({headless:true,args:['--no-sandbox']});try{
 await mkdir(OUT,{recursive:true});const ctx=await browser.newContext({viewport:{width:390,height:844},reducedMotion:'reduce'}),page=await ctx.newPage();
 let d;for(let i=0;i<15;i++){d=await get(ctx,ROOT+'/servicio-publico/directorio?pagina=1');if(d.empresas?.length===2&&d.empresas.some(e=>e.slug===B))break;await sleep(4000);}
 assert.equal(d.empresas.length,2);const b=d.empresas.find(e=>e.slug===B),a=d.empresas.find(e=>e.slug!==B);assert.ok(a&&b&&a.nombreComercial!==b.nombreComercial);
 const modes=[{origin:new URL(a.principal).origin,base:'',e:a,label:'dominio-A',id:1},{origin:'https://'+a.slug+'.solqarynqa.cloud',base:'',e:a,label:'subdominio-A',id:1},{origin:ROOT,base:'/'+a.slug,e:a,label:'slug-A',id:1},{origin:ROOT,base:'/'+b.slug,e:b,label:'slug-B',id:196}];
 for(const t of modes){const r=await get(ctx,t.origin+'/servicio-publicacion-direccion?'+new URLSearchParams({ruta:t.base||'/'}));assert.equal(r.slug,t.e.slug);assert.equal(r.portada.identidad.nombreComercial,t.e.nombreComercial);assert.equal(r.portada.errorCategorias,false);assert.equal(r.portada.errorDestacados,false);const cat=r.portada.categorias.find(x=>x.nombre.startsWith('QA Vitrina P6'));assert.equal(cat.imagenes.length,2);t.cat=cat;t.scope=r.ambito;t.p=r.portada.destacados[0];t.color=r.portada.tema.colorSecundario;assert.equal(t.p.id,t.id===1?73:93);assert.equal(t.p.imagenes.length,2);const detail=(await get(ctx,path(t,'catalogo/productos/'+t.p.slug),{'X-Storefront-Scope':t.scope})).data;assert.equal(detail.id,t.p.id);assert.equal(detail.precio,t.p.precio);assert.equal(detail.cantidadDisponible,1);}
 const ta=modes[2],tb=modes[3];assert.notEqual(ta.scope,tb.scope);assert.notEqual(ta.color,tb.color);assert.ok(!ta.cat.imagenes.some(u=>tb.cat.imagenes.includes(u)));
 // Reproduce same-origin switching, ensuring the data persists before navigation.
 phase='A cart before B';await add(page,ta);await filled(page,ta);
 phase='B empty and independent';await empty(page,tb);assert.deepEqual(await refs(page,ta),expected(ta));
 phase='B product cart';await add(page,tb);await filled(page,tb);assert.deepEqual(await refs(page,ta),expected(ta));assert.deepEqual(await refs(page,tb),expected(tb));
 phase='isolation after A clear';await filled(page,ta);await clear(page,ta);assert.deepEqual(await refs(page,tb),expected(tb));
 phase='B persists and clear';await filled(page,tb);await clear(page,tb);assert.deepEqual(await refs(page,ta),[]);console.log('P6_CART_CROSS_COMPANY_PASS');
 phase='staff ERP';const nonce=ta.cat.nombre.split(' ').at(-1);assert.match(nonce,/^[a-f0-9]{8}$/);
 const erp=[];
 for(const t of modes){phase='staff '+t.label;const c=await browser.newContext({viewport:{width:390,height:844}});try{
  const p=await c.newPage();await open(p,t,'/cuenta');await p.getByLabel('Correo o usuario').fill('qa_vitrina_p6_'+nonce);await p.getByLabel('Contraseña',{exact:true}).fill(secret);assert.equal(await p.locator('app-tenant-selector').count(),0);
  const target=t.id===1?'/dashboard':'/perfil';const started=Date.now();
  const ctxP=p.waitForResponse(r=>new URL(r.url()).pathname.endsWith('/tenant-context/'+t.id)&&r.status()===200,{timeout:55000});
  await p.getByRole('button',{name:'Iniciar sesión',exact:true}).click();await p.waitForURL(ADMIN+target,{timeout:55000});const data=(await (await ctxP).json()).data;assert.equal(data.empresaId,t.id);assert.equal(data.esAdministrador,false);assert.equal(await p.locator('app-tenant-selector').count(),0);
  erp.push({mode:t.label,empresa:t.id,target,ms:Date.now()-started});console.log('P6_STAFF_ERP_PASS',t.label,target,'empresa',t.id,Date.now()-started);
 }finally{await c.close();}}
 assert.equal(erp.length,4);await writeFile(OUT+'/cart-erp-result.json',JSON.stringify({cells,erp,cartIsolation:true,cartB:true},null,2));console.log('P6_DIRECTED_CART_ERP_PASS',cells,erp.length);await ctx.close();
}catch(e){console.error('P6_DIRECTED_FAILURE',phase,e.name,String(e.message).replaceAll(secret,'[oculta]').split('\n').slice(0,6).join(' ').slice(0,500));process.exitCode=1;}finally{await browser.close();}})();
