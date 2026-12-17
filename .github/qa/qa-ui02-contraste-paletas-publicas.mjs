import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { readFileSync, writeFileSync } from 'node:fs';
import assert from 'node:assert/strict';
const env=process.env,base='https://solqarynqa-nu.vercel.app';
assert(env.CI==='true'&&env.GITHUB_REPOSITORY==='solqaryn/Solqaryn'&&env.GITHUB_REF==='refs/heads/qa'&&env.GITHUB_EVENT_NAME==='push'&&env.GITHUB_RUN_ATTEMPT==='1'&&env.GITHUB_WORKFLOW==='QA - Contraste de plataforma y Tienda pública');
const pair=JSON.parse(readFileSync(resolve(env.RUNNER_TEMP,'qa-ui02-identity.json'),'utf8'));
assert(pair.head===env.GITHUB_SHA&&pair.front==='8b138de959602d0c15f208f9746e599a4b1dd5ae'&&/^[a-f0-9]{40}$/.test(pair.back));
const require=createRequire(resolve('frontend/package.json'));
const {chromium}=require('playwright'),{expect:rawExpect}=require('@playwright/test'),expect=rawExpect.configure({timeout:12000});
const evidence={cases:[],head:pair.head,backend:pair.back,frontend:pair.front,unexpectedWrites:0,result:'FAIL'};
async function renderedContrast(locator, paint='text'){
  return locator.evaluate((el,kind)=>{
    const cvs=document.createElement('canvas');cvs.width=cvs.height=1;
    const c=cvs.getContext('2d',{willReadFrequently:true});
    const rgb=v=>{ if(!v||!CSS.supports('color',v))return null;c.clearRect(0,0,1,1);c.fillStyle=v;c.fillRect(0,0,1,1);const d=c.getImageData(0,0,1,1).data;return [d[0],d[1],d[2],d[3]/255];};
    const over=(f,b)=>{const a=f[3]+b[3]*(1-f[3]);return a===0?[0,0,0,0]:[0,1,2].map(i=>(f[i]*f[3]+b[i]*b[3]*(1-f[3]))/a).concat(a);};
    const lum=p=>p.slice(0,3).map(v=>{v/=255;return v<=0.04045?v/12.92:((v+0.055)/1.055)**2.4;}).reduce((n,v,i)=>n+v*[0.2126,0.7152,0.0722][i],0);
    const ratio=(a,b)=>{const x=lum(a),y=lum(b);return (Math.max(x,y)+0.05)/(Math.min(x,y)+0.05);};
    const expectedBad=ratio(rgb('#767676'),rgb('color-mix(in srgb, #fff 94%, #dc2626 6%)'));
    const expectedGood=ratio(rgb('#767676'),rgb('#fff'));
    if(!(expectedGood>=4.5&&expectedBad<4.5))return {unsupported:'negative-control'};
    const style=getComputedStyle(el),asset=kind==='icon'?(el.querySelector('svg path, svg line, svg circle, svg polyline, svg rect')??el.querySelector('mat-icon')):null;
    const ss=asset?getComputedStyle(asset):style;
    const ink=kind==='icon'&&asset?.ownerSVGElement?(ss.stroke!=='none'?ss.stroke:ss.fill):ss.color;
    if(kind==='icon'&&!asset)return {unsupported:'missing-glyph'};
    const fg=rgb(ink);if(!fg||!fg[3])return {unsupported:'unpainted-foreground'};
    const layers=[];
    for(let n=el;n;n=n.parentElement){
      const ns=getComputedStyle(n);
      if(ns.backgroundImage!=='none')return {unsupported:'background-image'};
      const b=rgb(ns.backgroundColor);if(!b)return {unsupported:'unknown-background'};
      if(b[3])layers.push(b);
      if(b[3]===1)break;
    }
    for(let n=asset??el;n;n=n.parentElement){
      const ns=getComputedStyle(n);
      if(Number(ns.opacity)!==1||ns.mixBlendMode!=='normal'||ns.filter!=='none')return {unsupported:'ancestor-compositing'};
    }
    if(!layers.length||layers.at(-1)[3]!==1)return {unsupported:'no-opaque-background'};
    const bg=layers.reduceRight((back,front)=>over(front,back),[0,0,0,0]);
    const rendered=over(fg,bg),score=ratio(rendered,bg);
    const size=parseFloat(style.fontSize),bold=Number(style.fontWeight)>=700;
    const threshold=kind==='icon'?3:(size>=24||(bold&&size>=18.6667))?3:4.5;
    const rect=el.getBoundingClientRect(),ar=(asset?.ownerSVGElement??asset)?.getBoundingClientRect();
    const within=!ar||(ar.width>0&&ar.height>0&&ar.top>=rect.top-1&&ar.bottom<=rect.bottom+1&&ar.left>=rect.left-1&&ar.right<=rect.right+1);
    return {format:kind,ratio:Math.round(score*1000)/1000,threshold,passes:score>=threshold&&within,within,foreground:rendered.slice(0,3).map(Math.round),background:bg.slice(0,3).map(Math.round),fontSize:size,fontWeight:style.fontWeight,negativeControl:Math.round(expectedBad*1000)/1000};
  },paint);
}
async function gradientTextContrast(target){
  await target.scrollIntoViewIfNeeded();
  const state=await target.evaluate(el=>{
    const style=getComputedStyle(el);
    const c=document.createElement('canvas').getContext('2d');c.canvas.width=c.canvas.height=1;
    const ink=style.webkitTextFillColor||style.color;
    c.fillStyle=ink;c.fillRect(0,0,1,1);const color=Array.from(c.getImageData(0,0,1,1).data);
    for(let x=el;x;x=x.parentElement){const y=getComputedStyle(x);
      if(Number(y.opacity)!==1||y.mixBlendMode!=='normal'||y.filter!=='none'||y.backgroundClip==='text')
        return {unsupported:'explicit-compositing-required'};
    }
    const val=el.style.getPropertyValue('-webkit-text-fill-color'),priority=el.style.getPropertyPriority('-webkit-text-fill-color');
    return {val,priority,color,size:parseFloat(style.fontSize),weight:style.fontWeight};
  });
  if(state.unsupported)return state;
  const opts={animations:'disabled',caret:'hide',scale:'css'};
  const normal=await target.screenshot(opts);
  let clean;
  try{
    await target.evaluate(el=>el.style.setProperty('-webkit-text-fill-color','transparent','important'));
    clean=await target.screenshot(opts);
  }finally{
    await target.evaluate((el,{val,priority})=>{if(val)el.style.setProperty('-webkit-text-fill-color',val,priority);else el.style.removeProperty('-webkit-text-fill-color');},state);
  }
  return target.evaluate(async (_el,{before,after,info})=>{
    const pic=async encoded=>{
      const img=new Image();img.src='data:image/png;base64,'+encoded;await img.decode();
      const cv=document.createElement('canvas');cv.width=img.width;cv.height=img.height;
      const c=cv.getContext('2d',{willReadFrequently:true});c.drawImage(img,0,0);
      return {w:img.width,h:img.height,px:c.getImageData(0,0,img.width,img.height).data};
    };
    const [a,b]=await Promise.all([pic(before),pic(after)]);
    if(a.w!==b.w||a.h!==b.h)return {unsupported:'changed-geometry'};
    const lum=v=>v.map(x=>{x/=255;return x<=0.04045?x/12.92:((x+0.055)/1.055)**2.4;}).reduce((n,x,i)=>n+x*[0.2126,0.7152,0.0722][i],0);
    let n=0,min=Infinity;const [r,g,blue,rawAlpha]=info.color,alpha=rawAlpha/255;
    for(let i=0;i<a.px.length;i+=4){
      const bg=[b.px[i],b.px[i+1],b.px[i+2]];
      const d=Math.max(...bg.map((v,k)=>Math.abs(v-a.px[i+k])));
      if(d<12)continue;
      if(a.px[i+3]!==255||b.px[i+3]!==255)return {unsupported:'transparent-screen'};
      const fg=[r,g,blue].map((x,k)=>x*alpha+bg[k]*(1-alpha));
      const x=lum(fg),y=lum(bg);min=Math.min(min,(Math.max(x,y)+0.05)/(Math.min(x,y)+0.05));n++;
    }
    if(n<10)return {unsupported:'insufficient-glyph-pixels',n};
    const threshold=info.size>=24||(Number(info.weight)>=700&&info.size>=18.6667)?3:4.5;
    return {format:'text',method:'glyph-mask-on-rendered-background',ratio:Math.round(min*1000)/1000,threshold,passes:min>=threshold,glyphPixels:n,fontSize:info.size,fontWeight:info.weight};
  },{before:normal.toString('base64'),after:clean.toString('base64'),info:state});
}
const browser=await chromium.launch({headless:true});
try{
  for(const route of ['/login','/tienda'])for(const width of [390,1280]){
    const item={route,width};evidence.cases.push(item);
    const ctx=await browser.newContext({viewport:{width,height:900},serviceWorkers:'block',acceptDownloads:false});
    const publicPaths=new Set(['/api/empresa-configuracion/publica','/api/empresa-configuracion/whatsapp-publico','/api/tienda/bootstrap','/api/tienda/productos','/api/tienda/categorias','/api/tienda/destacados','/api/tienda/ofertas','/api/tienda/productos/destacados','/api/tienda/productos/ofertas']);
    await ctx.route('**/*',async r=>{
      const req=r.request(),method=req.method(),u=new URL(req.url());
      if(!['GET','HEAD','OPTIONS'].includes(method)){evidence.unexpectedWrites++;await r.abort();return;}
      if(u.origin===base&&(!u.pathname.startsWith('/api/')||publicPaths.has(u.pathname)))await r.continue();else await r.abort();
    });
    const page=await ctx.newPage();let phase='navigation';
    try{
      const go=()=>page.goto(base+route,{waitUntil:'domcontentloaded',timeout:45000});
      const heading=route==='/login'?page.getByRole('heading',{name:'Iniciar sesión',exact:true}):page.locator('#hero-title');
      if(route==='/login'){
        assert((await go())?.ok());
        await expect(heading).toBeVisible();
        await expect.poll(()=>page.evaluate(()=>document.documentElement.style.getPropertyValue('--color-surface').trim())).toBe('');
        item.source='PLATAFORMA';
        phase='contraste';
        const fields=page.locator('form[aria-labelledby="login-title"] mat-label');
        await expect(fields).toHaveCount(2);
        item.samples=[await gradientTextContrast(heading),await gradientTextContrast(fields.nth(0)),await gradientTextContrast(fields.nth(1))];
      }else{
        const [bootstrap,doc]=await Promise.all([page.waitForResponse(x=>new URL(x.url()).origin===base&&new URL(x.url()).pathname==='/api/tienda/bootstrap'&&x.request().method()==='GET',{timeout:45000}),go()]);
        assert(doc?.ok()&&bootstrap.ok()&&bootstrap.headers()['x-solqaryn-environment']==='QA');
        const j=await bootstrap.json();assert(j.success===true&&typeof j.data?.tema?.fondoTarjetas==='string'&&j.data.tema.fondoTarjetas.trim());
        await expect.poll(()=>page.evaluate(()=>document.documentElement.style.getPropertyValue('--color-surface').trim().toLowerCase())).toBe(j.data.tema.fondoTarjetas.trim().toLowerCase());
        item.source='TIENDA_BOOTSTRAP';
        await expect(heading).toBeVisible();
        phase='contraste';
        item.samples=[await gradientTextContrast(heading.locator('span'))];
        item.causalPrior='50103767824/154482039615: categorías, destacados e icono buscar pasaron';
      }
      item.pass=item.samples.every(v=>v.passes===true);
    }catch(e){item.failure=e.name;item.phase=phase;}
    console.log('QAUI02_PUBLIC_CASE '+JSON.stringify(item));
    await ctx.close();
  }
  console.log('QAUI02_PUBLIC_SWEEP expected=4 measured='+evidence.cases.filter(c=>c.samples).length+' passed='+evidence.cases.filter(c=>c.pass).length+' writes='+evidence.unexpectedWrites);
  evidence.result=evidence.cases.length===4&&evidence.cases.every(c=>c.pass)&&evidence.unexpectedWrites===0?'PASS':'FINDINGS';
}finally{await browser.close();writeFileSync(resolve(env.RUNNER_TEMP,'qa-ui02-evidence.json'),JSON.stringify(evidence)+'\n');}
