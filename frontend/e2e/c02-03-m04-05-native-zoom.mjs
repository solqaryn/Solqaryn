// C02-03.M04.05: native toolbar-equivalent zoom with actual platform JWT and two real MySQL companies.
// Derived from the canonical repository C01-03 native X11 technique; no CSS/pinch.
import { chromium } from '@playwright/test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, writeFile, readFile, rm } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { tmpdir } from 'node:os';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
const exec = promisify(execFile);
const api = process.env.C0203_API_URL;
const password = process.env.C0203_TEST_PASSWORD;
assert.ok(process.env.CI === 'true' && process.env.GITHUB_SHA &&
  api === 'http://127.0.0.1:5005' && password && process.env.DISPLAY,
  'Requires isolated CI, real localhost API and X11');
const root = await mkdtemp(join(tmpdir(), 'sq-c0203-native-'));
const extension = join(root, 'extension');
const output = resolve('test-results');
const results = [];
const isRead = (response, tenant) => {
  const url = new URL(response.url());
  return ['127.0.0.1', 'localhost'].includes(url.hostname) && url.protocol === 'http:' &&
    url.port === '5005' && url.pathname === '/plataforma/empresas' &&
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
  assert.ok(g.rootWidth<=g.rootClient+2&&g.bodyWidth<=g.rootClient+2&&g.actualHorizontalTravel===0,'Horizontal document overflow');
  assert.ok(g.inViewport&&g.unobscured,'Refresh control inaccessible or obscured');
  return g;
}
async function tabFocus(page,target,tenant) {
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
  } catch(error) {await capture(page,'c0203-native-'+tenant+'-focus-failure.png');throw error;}
}
async function audit(tenant,username) {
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
      localStorage.removeItem('solqaryn_empresa_solicitada_id');
    },{token:session.token,user:username,role:String(session.rol),expiry:session.expiraEn,tenant:String(tenant)});
    const authority=await page.request.get(api+'/plataforma/sesion',{headers:{Authorization:'Bearer '+session.token}});
    assert.equal(authority.status(),200,'Global platform authority must be SQL verified');
    const pending=page.waitForResponse(r=>isRead(r,tenant));
    await page.goto('http://127.0.0.1:4200/plataforma');
    assert.equal((await pending).status(),200);
    const card=page.locator('app-plataforma-gestion-mvp');
    const select=card.getByLabel('Empresa',{exact:true});
    await select.waitFor({state:'visible'});
    await select.selectOption(String(tenant));
    const company=await card.getByLabel('Nombre comercial',{exact:true}).inputValue();
    assert.ok(company.trim().length>0);
    const target=card.getByRole('button',{name:'Suspender empresa',exact:true});
    await target.waitFor({state:'visible'});
    let mutations=0;
    page.on('request',r=>{if(/\/plataforma\/gestion\//.test(r.url())&&!['GET','OPTIONS'].includes(r.method()))mutations++;});
    const zoom100=await nativeZoom(worker,page,1);
    await page.waitForFunction(()=>Math.abs(devicePixelRatio-1)<.1);
    const baseline=await geometry(page,target);
    await tabFocus(page,target,tenant);
    await capture(page,'c0203-native-'+tenant+'-100.png');
    const zoom200=await nativeZoom(worker,page,2);
    await page.waitForFunction(d=>Math.abs(devicePixelRatio/d-2)<.05,baseline.dpr);
    const native=await geometry(page,target);
    assert.ok(native.viewport<baseline.viewport&&Math.abs(native.dpr/baseline.dpr-2)<.05,'Native zoom did not reflow');
    await tabFocus(page,target,tenant);
    await capture(page,'c0203-native-'+tenant+'-200-focus.png');
    await page.keyboard.press('Enter');
    const group=card.getByRole('group',{name:'Confirmación de estado empresarial'});
    await group.waitFor({state:'visible'});
    assert.ok((await group.textContent()).includes(company),'Confirmation must identify actual selected company');
    const cancel=group.getByRole('button',{name:'Cancelar'});
    await tabFocus(page,cancel,tenant);
    await geometry(page,cancel);
    await capture(page,'c0203-native-'+tenant+'-200-confirm.png');
    await page.keyboard.press('Enter');
    await group.waitFor({state:'hidden'});
    assert.equal(mutations,0,'Cancel must not mutate any company');
    assert.equal(await select.inputValue(),String(tenant));
    results.push({tenant,zoom100,zoom200,baseline,native,keyboardCancel:true,mutations});
    console.log('C0203_NATIVE_PASS',JSON.stringify(results.at(-1)));
  } finally {await context.close();}
}
try {
  await mkdir(extension,{recursive:true});
  await mkdir(output,{recursive:true});
  await writeFile(join(extension,'manifest.json'),JSON.stringify({
    manifest_version:3,name:'SOLQARYN C0203 native zoom evidence',version:'1.0.0',
    permissions:['tabs'],background:{service_worker:'background.js'}
  }));
  await writeFile(join(extension,'background.js'),'chrome.runtime.onInstalled.addListener(() => {});');
  await audit(1,'c0203_platform_only');
  await audit(2,'c0203_platform_only');
  assert.equal(results.length,2);
} finally {
  await mkdir(output,{recursive:true});
  await writeFile(join(output,'c0203-native-zoom.json'),JSON.stringify({sha:process.env.GITHUB_SHA,results},null,2));
  await rm(root,{recursive:true,force:true});
}
