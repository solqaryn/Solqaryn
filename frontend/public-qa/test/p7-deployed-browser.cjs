'use strict';
const {chromium}=require('playwright'),assert=require('node:assert/strict'),crypto=require('node:crypto');
const ROOT='https://solqarynqa.cloud',ADMIN='https://solqarynqa-nu.vercel.app',B='qa-p7-aislamiento';
const staffSecret=process.env.SOLQARYN_QA_P7_STAFF_TEMP;
assert.ok(staffSecret&&staffSecret.length>=20,'Synthetic QA staff secret missing');
const T=35000;
const listingPath=(base,op,q={})=>'/servicio-publico/'+op+'?'+new URLSearchParams({ruta:base||'/',...q});
async function get(context,url,headers={}){
 for(let n=0;n<2;n++){const r=await context.request.get(url,{headers,timeout:T,maxRedirects:0});if(r.status()===429&&n===0){const wait=Number(r.headers()['retry-after']||65);assert.ok(wait>=0&&wait<=90);await new Promise(resolve=>setTimeout(resolve,Math.max(1,wait)*1000));continue;}assert.equal(r.status(),200,'QA GET '+new URL(url).pathname);return r.json();}
}
async function publication(context,origin,base){return get(context,origin+'/servicio-publicacion-direccion?'+new URLSearchParams({ruta:base||'/'}));}
async function goto(page,url){const r=await page.goto(url,{waitUntil:'domcontentloaded',timeout:T});assert.equal(r?.status(),200,new URL(url).pathname);}
async function pageAt(page,url,name,selector){
 const pathname=new URL(url).pathname;
 for(let attempt=0;attempt<2;attempt++){
  let limited=0,transient=0;const watch=r=>{if(r.status()===429)limited=Math.max(limited,Number(r.headers()['retry-after']||65));if(r.status()===503||r.status()===504)transient++;};
  page.on('response',watch);
  try {console.log('P7_DEEP_ROUTE',pathname,selector);await goto(page,url);await page.locator(selector).waitFor({timeout:T});await page.getByRole('link',{name:name+', inicio',exact:true}).waitFor({timeout:T});assert.equal(new URL(page.url()).pathname,pathname);await page.reload({waitUntil:'domcontentloaded',timeout:T});await page.locator(selector).waitFor({timeout:T});assert.equal(new URL(page.url()).pathname,pathname);return;}
  catch(e){console.log('P7_DEEP_ROUTE_DIAGNOSTIC',pathname,selector,'rate_limit',limited,'transient',transient,'rendered',await page.locator(selector).count(),'path',new URL(page.url()).pathname);if(attempt||(!limited&&!transient))throw e;assert.ok(limited<=90);await new Promise(r=>setTimeout(r,Math.max(limited,15)*1000));}
  finally{page.off('response',watch);}
 }
}
(async()=>{const browser=await chromium.launch({headless:true,args:['--no-sandbox']});let phase='registry';
 try {
 const context=await browser.newContext({viewport:{width:390,height:844}});
 const directory=await get(context,ROOT+'/servicio-publico/directorio?pagina=1');
 assert.equal(directory.empresas.length,2);const b=directory.empresas.find(x=>x.slug===B),a=directory.empresas.find(x=>x.slug!==B);
 assert.ok(a&&b&&a.nombreComercial!==b.nombreComercial);const aCustom=new URL(a.principal).origin;assert.notEqual(aCustom,ROOT);assert.ok(aCustom.startsWith('https://'));
 const modes=[{origin:aCustom,base:'',e:a},{origin:'https://'+a.slug+'.solqarynqa.cloud',base:'',e:a},{origin:ROOT,base:'/'+a.slug,e:a},{origin:ROOT,base:'/'+b.slug,e:b}];
 const companies={};
 for(const t of [modes[2],modes[3]]){
  const reg=await publication(context,t.origin,t.base);assert.equal(reg.slug,t.e.slug);const head={'X-Storefront-Scope':reg.ambito};
  const products=await get(context,t.origin+listingPath(t.base,'catalogo/productos',{search:'QA P7 Bolso'}),head);
  const x=products.data.items.find(p=>/^QA P7 Bolso [a-f0-9]{8}$/.test(p.nombre));assert.ok(x);
  const cats=await get(context,t.origin+listingPath(t.base,'catalogo/categorias'),head);
  const cat=cats.data.find(c=>/^QA P7 Categoria /.test(c.nombre));assert.ok(cat);
  const alias=x.nombre.toLowerCase().replace(/ /g,'-');
  companies[t.e.slug]={reg,product:x,cat,alias};
 }
 const aa=companies[a.slug],bb=companies[b.slug];assert.equal(aa.alias,bb.alias);assert.notEqual(aa.reg.ambito,bb.reg.ambito);assert.notEqual(aa.product.id,bb.product.id);
 const nonce=aa.alias.split('-').at(-1);assert.match(nonce,/^[a-f0-9]{8}$/);
 const page=await context.newPage();
 // Deep-link evidence: P7 original run covered domain/subdomain; directed retry covered both slug entries.
 phase='cart isolation';
 const sa=ROOT+'/'+a.slug,sb=ROOT+'/'+b.slug;const cartKey=e=>'tenant:v4:'+e.reg.ambito+':storefront:carrito:v3:bd';
 const refs=async(key)=>page.evaluate(k=>JSON.parse(localStorage.getItem(k)||'[]').map(x=>x.productoId),key);
 async function add(base,data,label){
  for(let attempt=0;attempt<2;attempt++){
   let limit=0,transient=0;
   const obs=r=>{if(r.status()===429)limit=Math.max(limit,Number(r.headers()['retry-after']||65));if(r.status()===503||r.status()===504)transient++;};
   page.on('response',obs);
   try{console.log('P7_CART_ADD',label);await goto(page,base+'/producto/'+data.alias);await page.getByRole('heading',{name:data.product.nombre,exact:true}).waitFor({timeout:T});await page.getByRole('button',{name:'Agregar al carrito',exact:true}).first().click({timeout:T});return;}
   catch(e){let purchase=await page.locator('.purchase-panel').innerText({timeout:1000}).catch(()=>'(no purchase panel)');console.log('P7_CART_DIAGNOSTIC',label,'rate_limit',limit,'transient',transient,'panel',purchase.replace(/\s+/g,' ').slice(0,180));if(attempt||(!limit&&!transient))throw e;assert.ok(limit<=90);await new Promise(r=>setTimeout(r,Math.max(limit,15)*1000));}
   finally{page.off('response',obs);}
  }
 }
 await add(sa,aa,'A');await goto(page,sa+'/carrito');await page.getByText(aa.product.nombre,{exact:true}).first().waitFor({timeout:T});assert.deepEqual(await refs(cartKey(aa)),[aa.product.id]);
 await goto(page,sb+'/carrito');await page.locator('.empty-cart').waitFor({timeout:T});assert.deepEqual(await refs(cartKey(bb)),[]);await add(sb,bb,'B');
 await goto(page,sb+'/carrito');await page.getByText(bb.product.nombre,{exact:true}).first().waitFor({timeout:T});assert.deepEqual(await refs(cartKey(bb)),[bb.product.id]);await goto(page,sa+'/carrito');await page.getByText(aa.product.nombre,{exact:true}).first().waitFor({timeout:T});assert.deepEqual(await refs(cartKey(aa)),[aa.product.id]);
 await page.getByRole('button',{name:'Vaciar carrito'}).click();await page.locator('.empty-cart').waitFor({timeout:T});assert.deepEqual(await refs(cartKey(aa)),[]);assert.deepEqual(await refs(cartKey(bb)),[bb.product.id]);await goto(page,sb+'/carrito');await page.getByRole('button',{name:'Vaciar carrito'}).click();await page.locator('.empty-cart').waitFor({timeout:T});assert.deepEqual(await refs(cartKey(bb)),[]);
 console.log('P7_CHROMIUM_CART_CROSS_COMPANY_PASS');
 phase='customer isolation';
 const email='qa-p7-browser-'+nonce+'@example.invalid';const passA='Qa7A!'+crypto.randomBytes(18).toString('hex'),passB='Qa7B!'+crypto.randomBytes(18).toString('hex');
 async function register(base,name,pw){await goto(page,base+'/cuenta');await page.getByRole('tab',{name:'Crear cuenta'}).click();const f=page.locator('form.auth-form');await f.locator('input[formcontrolname=nombre]').fill(name);await f.locator('input[formcontrolname=correo]').fill(email);await f.locator('input[formcontrolname=clave]').fill(pw);await f.getByRole('button',{name:'Crear cuenta',exact:true}).click();await page.getByRole('heading',{name,exact:true}).waitFor({timeout:T});}
 const ca='Cliente QA P7 A',cb='Cliente QA P7 B';
 await register(sa,ca,passA);await goto(page,sb+'/cuenta');await page.getByRole('heading',{name:'Bienvenido de nuevo'}).waitFor({timeout:T});await register(sb,cb,passB);
 await goto(page,sa+'/cuenta');await page.getByRole('heading',{name:ca,exact:true}).waitFor({timeout:T});assert.equal(await page.getByRole('heading',{name:cb,exact:true}).count(),0);
 await page.getByRole('button',{name:'Cerrar sesión'}).click();await page.getByRole('heading',{name:'Bienvenido de nuevo'}).waitFor({timeout:T});await goto(page,sb+'/cuenta');await page.getByRole('heading',{name:cb,exact:true}).waitFor({timeout:T});await page.getByRole('button',{name:'Cerrar sesión'}).click();await page.getByRole('heading',{name:'Bienvenido de nuevo'}).waitFor({timeout:T});
 console.log('P7_CHROMIUM_CLIENT_SESSION_ISOLATION_PASS');
 phase='staff handoff';
 for(const t of modes){const c=await browser.newContext({viewport:{width:390,height:844}});try{const p=await c.newPage();await goto(p,t.origin+t.base+'/cuenta');await p.getByLabel('Correo o usuario').fill('qa_p7_'+nonce);await p.getByLabel('Contraseña',{exact:true}).fill(staffSecret);await p.getByRole('button',{name:'Iniciar sesión',exact:true}).click();const target=t.e.slug===a.slug?'/dashboard':'/perfil';await p.waitForURL(ADMIN+target,{timeout:55000});assert.equal(await p.locator('app-tenant-selector').count(),0);console.log('P7_CHROMIUM_STAFF_ROLE_PASS',t.e.slug===a.slug?'A':'B',target);}finally{await c.close();}}
 await context.close();console.log('P7_CHROMIUM_E2E_PASS');
 }catch(e){console.error('P7_BROWSER_FAILURE_PHASE',phase,e.name,String(e.message).split('\n')[0].slice(0,180));process.exitCode=1;}finally{await browser.close();}
})();
