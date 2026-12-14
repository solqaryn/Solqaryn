// C04-02.M04.02: native toolbar-equivalent zoom with actual JWT and MySQL A/B.
// Derived from the canonical repository C01-03 native X11 technique; no CSS/pinch.
import { chromium } from '@playwright/test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, writeFile, readFile, rm } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { tmpdir } from 'node:os';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
const exec = promisify(execFile);
const api = process.env.C0402_API_URL;
const password = process.env.C0402_TEST_PASSWORD;
assert.ok(process.env.CI === 'true' && process.env.GITHUB_SHA &&
  api === 'http://127.0.0.1:5005' && password && process.env.DISPLAY,
  'Requires isolated CI, real localhost API and X11');
const root = await mkdtemp(join(tmpdir(), 'sq-c0402-native-'));
const extension = join(root, 'extension');
const output = resolve('test-results');
const results = [];
const isRead = (response, tenant) => {
  const url = new URL(response.url());
  return ['127.0.0.1', 'localhost'].includes(url.hostname) && url.protocol === 'http:' &&
    url.port === '5005' && url.pathname === '/saas/tenants/' + tenant + '/suscripcion' &&
    response.request().method() === 'GET' && response.status() === 200;
};
async function nativeZoom(worker, page, factor) {
  const actual = await worker.evaluate(async ({ url, factor }) => {
    const tabs = await chrome.tabs.query({});
    const tab = tabs.find(t => t.url === url);
    if (!tab || tab.id == null) throw Error('Native zoom tab unavailable');
    await chrome.tabs.setZoomSettings(tab.id, { mode: 'automatic', scope: 'per-tab' });
    await chrome.tabs.setZoom(tab.id, factor);
    return chrome.tabs.getZoom(tab.id);
  }, { url: page.url(), factor });
  assert.ok(Math.abs(actual - factor) < .001, 'Native tab zoom mismatch');
  return actual;
}
async function capture(page, file) {
  await page.bringToFront();
  await page.waitForTimeout(1000);
  const target = join(output, file);
  await exec('ffmpeg', ['-nostdin','-hide_banner','-loglevel','error','-f','x11grab','-draw_mouse','0',
    '-video_size','1600x1200','-i',process.env.DISPLAY,'-frames:v','1','-threads','1','-y',target], {timeout:20000});
  const png = await readFile(target);
  assert.ok(png.length > 24 && png.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10])));
  assert.equal(png.readUInt32BE(16),1600);
  assert.equal(png.readUInt32BE(20),1200);
}
async function geometry(page, target) {
  await target.scrollIntoViewIfNeeded();
  const g = await target.evaluate(el => {
    const r = el.getBoundingClientRect();
    const hit = document.elementFromPoint(r.left + r.width/2, r.top + r.height/2);
    const root = document.scrollingElement;
    const x = window.scrollX, y = window.scrollY;
    let right, left;
    try {
      window.scrollTo({left:100000,top:y,behavior:'instant'}); right = window.scrollX;
      window.scrollTo({left:-100000,top:y,behavior:'instant'}); left = window.scrollX;
    } finally { window.scrollTo({left:x,top:y,behavior:'instant'}); }
    return { viewport:innerWidth, height:innerHeight, dpr:devicePixelRatio,
      pinch:visualViewport?.scale ?? 1, rootWidth:root.scrollWidth, rootClient:root.clientWidth,
      actualHorizontalTravel:Math.abs(right-left), bodyWidth:document.body.scrollWidth,
      inViewport:r.width>0&&r.height>0&&r.left>=-2&&r.right<=root.clientWidth+2&&r.top>=-2&&r.bottom<=innerHeight+2,
      unobscured:hit===el||el.contains(hit) };
  });
  assert.ok(Math.abs(g.pinch-1)<.02,'Pinch is not browser zoom');
  if (!(g.rootWidth<=g.rootClient+2&&g.bodyWidth<=g.rootClient+2&&g.actualHorizontalTravel===0)) {
    const offenders=await page.evaluate(()=>{
      const available=document.documentElement.clientWidth;
      return [...document.querySelectorAll('body *')].map(el=>{
        const rect=el.getBoundingClientRect();
        return {tag:el.localName,left:Math.round(rect.left),right:Math.round(rect.right),width:Math.round(rect.width),scroll:el.scrollWidth,client:el.clientWidth};
      }).filter(el=>el.width>0&&(el.right>available+2||el.left< -2)).slice(0,20);
    });
    console.error('C0402_OVERFLOW_GEOMETRY',JSON.stringify({geometry:g,offenders}));
  }
  assert.ok(g.rootWidth<=g.rootClient+2&&g.bodyWidth<=g.rootClient+2&&g.actualHorizontalTravel===0,'Horizontal document overflow: '+JSON.stringify(g));
  assert.ok(g.inViewport&&g.unobscured,'Refresh control inaccessible or obscured');
  return g;
}
async function tabFocus(page,target,tenant) {
  let found=false;
  for(let n=0;n<150;n++) {
    await page.keyboard.press('Tab');
    if(await target.evaluate(el=>el===document.activeElement)){found=true;break;}
  }
  assert.ok(found,'Target unreachable by Tab');
  try {
    await target.evaluate(async el => {
      const deadline=performance.now()+2000;
      while(performance.now()<deadline) {
        const r=el.getBoundingClientRect(),hit=document.elementFromPoint(r.left+r.width/2,r.top+r.height/2);
        if(el===document.activeElement&&el.matches(':focus-visible')&&r.width>0&&r.height>0&&
          r.left>=-2&&r.right<=document.documentElement.clientWidth+2&&r.top>=-2&&r.bottom<=innerHeight+2&&
          (hit===el||el.contains(hit)))return;
        await new Promise(resolve=>setTimeout(resolve,50));
      }
      throw Error('Native focused control not visible');
    });
  } catch(error) {await capture(page,'c0402-native-'+tenant+'-focus-failure.png');throw error;}
}
// C04-02.M04.05: measure actual rendered colors, not token-name assumptions.
// Stop on an unsupported paint layer rather than reporting a fabricated ratio.
async function textContrast(locator) {
  await locator.waitFor({state:'visible'});
  return locator.evaluate(el => {
    const ctx=document.createElement('canvas').getContext('2d',{willReadFrequently:true});
    if(!ctx) throw Error('Contrast measurement requires canvas');
    const pixel=value=>{
      if(!CSS.supports('color',value)) throw Error('Unsupported computed color');
      ctx.clearRect(0,0,1,1);
      ctx.fillStyle=value;
      ctx.fillRect(0,0,1,1);
      const p=ctx.getImageData(0,0,1,1).data;
      return [p[0]/255,p[1]/255,p[2]/255,p[3]/255];
    };
    const over=(top,bottom)=>{
      const a=top[3]+bottom[3]*(1-top[3]);
      return a===0?[0,0,0,0]:[
        ...[0,1,2].map(i=>(top[i]*top[3]+bottom[i]*bottom[3]*(1-top[3]))/a),a
      ];
    };
    const style=getComputedStyle(el);
    let bg=[0,0,0,0];
    for(let node=el;node;node=node.parentElement){
      const css=getComputedStyle(node);
      if(Number(css.opacity)!==1||css.filter!=='none'||css.mixBlendMode!=='normal')
        throw Error('Unsupported opacity, filter or blend in contrast sample');
      if(bg[3]<.999){
        if(css.backgroundImage!=='none') throw Error('Unsupported image background in contrast sample');
        bg=over(bg,pixel(css.backgroundColor));
      }
    }
    bg=over(bg,[1,1,1,1]);
    const fg=over(pixel(style.color),bg);
    const luminance=rgb=>[.2126,.7152,.0722].reduce((sum,w,i)=>{
      const x=rgb[i];return sum+w*(x<=.04045?x/12.92:((x+.055)/1.055)**2.4);
    },0);
    const a=luminance(fg),b=luminance(bg);
    const ratio=(Math.max(a,b)+.05)/(Math.min(a,b)+.05);
    const size=parseFloat(style.fontSize),weight=parseFloat(style.fontWeight);
    const minimum=size>=24||(size>=18.6667&&weight>=700)?3:4.5;
    return {ratio,minimum,size,weight};
  });
}
async function responsiveAudit(page,card,tenant,plan) {
  const limit=tenant===1?7:19;
  const other=tenant===1?'C0402B':'C0402A';
  const refresh=card.getByRole('button',{name:'Actualizar',exact:true});
  const input=card.getByRole('textbox',{name:'Clave',exact:true});
  const filter=card.getByRole('button',{name:'Filtrar',exact:true});
  const ownRow=card.getByRole('row',{name:'USUARIOS '+limit,exact:true});
  await ownRow.waitFor({state:'visible'});
  const writes=[];
  const onRequest=req=>{
    if(new URL(req.url()).pathname.startsWith('/saas/tenants/') &&
       !['GET','HEAD','OPTIONS'].includes(req.method())) writes.push(req.method());
  };
  page.on('request',onRequest);
  const widths=[];
  try {
    for(const width of [320,390,768,1280,1440]){
      await page.setViewportSize({width,height:900});
      await page.waitForFunction(w=>innerWidth===w,width);
      await card.getByText(plan,{exact:true}).waitFor({state:'visible'});
      assert.equal(await card.getByText(other,{exact:true}).count(),0,'Other tenant leaked');
      for(const target of [refresh,input,filter]){
        await target.waitFor({state:'visible'});
        assert.equal(await target.count(),1,'Missing or ambiguous accessible name');
      }
      const controls=[];
      for(const target of [refresh,input,filter]) controls.push(await geometry(page,target));
      await tabFocus(page,input,tenant);
      const focusInput=await geometry(page,input);
      const label=card.locator('mat-label').filter({hasText:/^Clave$/});
      const samples=[];
      for(const [name,locator] of [
        ['section',card.getByRole('heading',{name:'Plan y suscripción',exact:true})],
        ['hint',card.locator('.header-row .hint')],
        ['label',label],
        ['action',filter.locator('.mdc-button__label')]
      ]){
        const sample=await textContrast(locator);
        assert.ok(sample.ratio>=sample.minimum,'Contrast below WCAG AA: '+name+' '+JSON.stringify(sample));
        samples.push({name,...sample});
      }
      if(width===320) await page.keyboard.type('USUARIOS');
      await tabFocus(page,filter,tenant);
      const focusFilter=await geometry(page,filter);
      if(width===320){
        const pending=page.waitForResponse(r=>{
          const u=new URL(r.url());
          return ['127.0.0.1','localhost'].includes(u.hostname)&&u.protocol==='http:'&&u.port==='5005'&&
            u.pathname==='/saas/tenants/'+tenant+'/limites'&&u.searchParams.get('clave')==='USUARIOS'&&r.request().method()==='GET';
        });
        await page.keyboard.press('Enter');
        const response=await pending;
        assert.equal(response.status(),200);
        const json=await response.json();
        assert.equal(json.success,true);
        assert.deepEqual(json.data.items,[{clave:'USUARIOS',valorMaximo:limit}]);
        await ownRow.waitFor({state:'visible'});
      }
      await page.screenshot({path:join(output,'c0402-m0405-'+tenant+'-'+width+'.png')});
      widths.push({width,controls,focusInput,focusFilter,contrast:samples});
    }
    assert.equal(writes.length,0,'Responsive verification must not mutate subscriptions');
    assert.equal(widths.length,5);
    return widths;
  } finally {page.off('request',onRequest);}
}
async function audit(tenant,username,plan) {
  const profile=join(root,'profile-'+tenant);
  await mkdir(join(profile,'Default'),{recursive:true});
  await writeFile(join(profile,'Default','Preferences'),JSON.stringify({
    credentials_enable_service:false,profile:{password_manager_enabled:false}
  }));
  const context=await chromium.launchPersistentContext(profile,{
    headless:false,viewport:null,args:['--window-size=1440,1000',
      '--disable-extensions-except='+extension,'--load-extension='+extension]});
  try {
    const worker=context.serviceWorkers()[0]??await context.waitForEvent('serviceworker',{timeout:15000});
    const page=context.pages()[0]??await context.newPage();
    const login=await page.request.post(api+'/auth/login',{data:{nombreUsuario:username,password}});
    assert.equal(login.status(),200);
    const session=(await login.json()).data;
    assert.ok(typeof session.token==='string'&&session.token.split('.').length===3);
    await page.addInitScript(v=>{
      localStorage.setItem('solqaryn_token',v.token);
      localStorage.setItem('solqaryn_user',v.user);
      localStorage.setItem('solqaryn_rol',v.role);
      localStorage.setItem('solqaryn_expira_en',v.expiry);
      localStorage.setItem('solqaryn_empresa_solicitada_id',v.tenant);
    },{token:session.token,user:username,role:String(session.rol),expiry:session.expiraEn,tenant:String(tenant)});
    const pending=page.waitForResponse(r=>isRead(r,tenant));
    await page.goto('http://127.0.0.1:4200/configuracion');
    assert.equal((await (await pending).json()).data.planCodigo,plan);
    const card=page.locator('.saas-card');
    const target=card.getByRole('button',{name:'Actualizar'});
    await card.getByText(plan,{exact:true}).waitFor({state:'visible'});
    const zoom100=await nativeZoom(worker,page,1);
    await page.waitForFunction(()=>Math.abs(devicePixelRatio-1)<.1);
    const baseline=await geometry(page,target);
    await capture(page,'c0402-native-'+tenant+'-100.png');
    const zoom200=await nativeZoom(worker,page,2);
    await page.waitForFunction(d=>Math.abs(devicePixelRatio/d-2)<.05,baseline.dpr);
    const native=await geometry(page,target);
    assert.ok(native.viewport<baseline.viewport&&Math.abs(native.dpr/baseline.dpr-2)<.05,'Native zoom did not reflow');
    await capture(page,'c0402-native-'+tenant+'-200.png');
    await tabFocus(page,target,tenant);
    await capture(page,'c0402-native-'+tenant+'-200-focus.png');
    const reload=page.waitForResponse(r=>isRead(r,tenant));
    await page.keyboard.press('Enter');
    assert.equal((await (await reload).json()).data.planCodigo,plan,'Keyboard refresh must stay in tenant');
    await card.getByText(plan,{exact:true}).waitFor({state:'visible'});
    await nativeZoom(worker,page,1);
    await page.waitForFunction(d=>Math.abs(devicePixelRatio/d-1)<.05,baseline.dpr);
    const responsive=await responsiveAudit(page,card,tenant,plan);
    results.push({tenant,plan,zoom100,zoom200,baseline,native,keyboardRefresh:true,responsive});
    console.log('C0402_NATIVE_PASS',JSON.stringify(results.at(-1)));
  } finally {await context.close();}
}
try {
  await mkdir(extension,{recursive:true});
  await mkdir(output,{recursive:true});
  await writeFile(join(extension,'manifest.json'),JSON.stringify({
    manifest_version:3,name:'SOLQARYN C0402 native zoom evidence',version:'1.0.0',
    permissions:['tabs'],background:{service_worker:'background.js'}
  }));
  await writeFile(join(extension,'background.js'),'chrome.runtime.onInstalled.addListener(() => {});');
  await audit(1,'c0402_admin_a','C0402A');
  await audit(2,'c0402_admin_b','C0402B');
  assert.equal(results.length,2);
} finally {
  await mkdir(output,{recursive:true});
  await writeFile(join(output,'c0402-native-zoom.json'),JSON.stringify({sha:process.env.GITHUB_SHA,results},null,2));
  await rm(root,{recursive:true,force:true});
}
