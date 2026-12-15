import { chromium } from '@playwright/test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, writeFile, readFile, rm } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { tmpdir } from 'node:os';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
const exec = promisify(execFile);
const api = process.env.C1504_API_URL;
const password = process.env.C1504_TEST_PASSWORD;
assert.ok(process.env.CI === 'true' && process.env.GITHUB_SHA &&
  api === 'http://127.0.0.1:5005' && password && process.env.DISPLAY,
  'Requires isolated CI, real localhost API and X11');
const root = await mkdtemp(join(tmpdir(), 'sq-c0303-audit-native-'));
const extension = join(root, 'extension');
const historical = process.env.C0303_BASELINE === 'historical';
const label = historical ? 'before-reconstructed' : 'after';
const output = resolve('test-results-c0303-native');
const results = [];
const isRead = response => {
  const url = new URL(response.url());
  return ['127.0.0.1', 'localhost'].includes(url.hostname) && url.protocol === 'http:' &&
    url.port === '5005' && url.pathname === '/auditoria' &&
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
  if (!historical) assert.ok(g.rootWidth<=g.rootClient+2&&g.bodyWidth<=g.rootClient+2&&g.actualHorizontalTravel===0,'Horizontal document overflow');
  if (!historical) assert.ok(g.inViewport&&g.unobscured,'Audit control inaccessible or obscured');
  return g;
}
async function tabFocus(page,target,phase) {
  let found=false;
  for(let n=0;n<150;n++) {
    await page.keyboard.press('Tab');
    if(await target.evaluate(el=>el===document.activeElement)){found=true;break;}
  }
  assert.ok(found,'Refresh unreachable by Tab');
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
  } catch(error) {await capture(page,'c0303-audit-native-'+phase+'-focus-failure.png');throw error;}
}
async function audit() {
  const profile=join(root,'profile');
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
    // Login HTTP real y preferencia tenant ya existente; guard y RBAC revalidan.
    const login=await page.request.post(api+'/auth/login',{data:{nombreUsuario:'c1504_admin_a',password}});
    assert.equal(login.status(),200);
    const session=(await login.json()).data;
    assert.ok(typeof session.token==='string'&&session.token.split('.').length===3);
    await page.addInitScript(v=>{
      localStorage.setItem('solqaryn_token',v.token);
      localStorage.setItem('solqaryn_user',v.user);
      localStorage.setItem('solqaryn_nombre_completo',v.name);
      localStorage.setItem('solqaryn_rol',v.role);
      localStorage.setItem('solqaryn_expira_en',v.expiry);
      localStorage.setItem('solqaryn_empresa_solicitada_id','1');
    },{token:session.token,user:'c1504_admin_a',name:String(session.nombreCompleto??''),role:String(session.rol),expiry:session.expiraEn});
    const pending=page.waitForResponse(isRead);
    await page.goto('http://127.0.0.1:4200/auditoria');
    assert.equal((await pending).status(),200);
    const card=page.locator('.audit-results-card');
    const fixture='C0303_AUDIT_FIXTURE_A_20261214';
    const filtro=page.locator('input[placeholder="Texto libre..."]');
    const filtroPendiente=page.waitForResponse(r=>isRead(r)&&new URL(r.url()).searchParams.get('texto')===fixture);
    await filtro.fill(fixture);
    assert.equal((await filtroPendiente).status(),200);
    await card.getByText(fixture,{exact:true}).first().waitFor({state:'visible'});
    const matches=url=>['localhost','127.0.0.1'].includes(url.hostname)&&url.port==='5005'&&url.pathname==='/auditoria';
    const errorPendiente=page.waitForResponse(r=>matches(new URL(r.url()))&&r.request().method()==='GET'&&r.status()===500);
    await page.route(matches,async route=>{
      if(route.request().method()!=='GET'){await route.continue();return;}
      await route.fulfill({status:500,contentType:'application/json',headers:{'access-control-allow-origin':'http://127.0.0.1:4200'},body:JSON.stringify({message:'CONTROLLED_500_NO_PRIVATE_DATA'})});
    });
    await page.getByRole('button',{name:'Aplicar búsqueda'}).click();
    await errorPendiente;
    await card.locator('.loading').waitFor({state:'hidden'});
    const target=historical?page.getByRole('button',{name:'Aplicar búsqueda'}):card.getByRole('button',{name:'Volver a consultar'});
    await target.waitFor({state:'visible'});
    if(historical){
      assert.ok(await card.getByText(fixture,{exact:true}).count()>0,'Historical stale-record defect not reproduced');
    }else{
      assert.equal(await card.getByText(fixture,{exact:true}).count(),0);
      assert.equal(await card.getByRole('alert').count(),1);
    }
    const zoom100=await nativeZoom(worker,page,1);
    await page.waitForFunction(()=>Math.abs(devicePixelRatio-1)<.1);
    const baseline=await geometry(page,target);
    if(!historical)await tabFocus(page,target,label+'-100');
    await capture(page,label+'-100.png');
    const zoom200=await nativeZoom(worker,page,2);
    await page.waitForFunction(d=>Math.abs(devicePixelRatio/d-2)<.05,baseline.dpr);
    const enlarged=await geometry(page,target);
    assert.ok(enlarged.viewport<baseline.viewport&&Math.abs(enlarged.dpr/baseline.dpr-2)<.05,'Native zoom did not reflow');
    if(!historical)await tabFocus(page,target,label+'-200');
    await capture(page,label+'-200.png');
    results.push({label,zoom100,zoom200,baseline,enlarged,controlledHttpStatus:500,fixtureOnly:true,staleRecords:await card.getByText(fixture,{exact:true}).count()});
    console.log('C0303_NATIVE_EVIDENCE',JSON.stringify(results.at(-1)));
  }finally{await context.close();}
}
try{
  await mkdir(extension,{recursive:true});
  await mkdir(output,{recursive:true});
  await writeFile(join(extension,'manifest.json'),JSON.stringify({
    manifest_version:3,name:'SOLQARYN C0303 native evidence',version:'1.0.0',
    permissions:['tabs'],background:{service_worker:'background.js'}
  }));
  await writeFile(join(extension,'background.js'),'chrome.runtime.onInstalled.addListener(() => {});');
  await audit();
  assert.equal(results.length,1);
}finally{
  await mkdir(output,{recursive:true});
  await writeFile(join(output,label+'.json'),JSON.stringify({sha:process.env.GITHUB_SHA,historicalParent:historical?'cdf3e6e1273abc25d6c72cbf64b68bb5fe12d84f':null,results},null,2));
  await rm(root,{recursive:true,force:true});
}
