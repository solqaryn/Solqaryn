// C01-03.M04.03: physical native zoom; no runtime changes, no mocked HTTP.
// Adapted from the proven M04.02 native zoom helpers.
import { chromium } from '@playwright/test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, writeFile, readFile, rm } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { tmpdir } from 'node:os';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { createHash } from 'node:crypto';
const exec = promisify(execFile);
const mode = process.env.BRAND_CAPTURE;
const source = process.env.BRAND_SOURCE_SHA;
const historical = mode === 'before';
assert.ok(process.env.CI === 'true' && process.env.GITHUB_SHA && process.env.DISPLAY &&
  process.env.C1504_API_URL === 'http://127.0.0.1:5005' && process.env.C1504_TEST_PASSWORD);
assert.ok(mode === 'current' || mode === 'before');
assert.equal(source, historical ? '39322f00922ce9fbee726d6ac9cc454ed96344a4' : process.env.GITHUB_SHA);
const root = await mkdtemp(join(tmpdir(), 'sq-m0403-native-'));
const extension = join(root, 'extension');
const output = resolve('test-results/brand-native');
const base = 'http://127.0.0.1:4200';
const api = 'http://127.0.0.1:5005';
const records = [];
async function setNativeZoom(worker, page, factor) {
  const actual = await worker.evaluate(async ({ url, factor }) => {
    const tabs = await chrome.tabs.query({});
    const tab = tabs.find(t => t.url === url);
    if (!tab || tab.id == null) throw Error('Native zoom tab not found');
    await chrome.tabs.setZoomSettings(tab.id, { mode: 'automatic', scope: 'per-tab' });
    await chrome.tabs.setZoom(tab.id, factor);
    return chrome.tabs.getZoom(tab.id);
  }, { url: page.url(), factor });
  assert.ok(Math.abs(actual - factor) < .001, 'chrome.tabs.getZoom mismatch');
  return actual;
}
async function physicalScreenshot(page, filename, loadingStatus = null) {
  await page.bringToFront();
  await page.waitForTimeout(3000);
  // A visible DOM node can be below the fold. Check the actual loading evidence
  // at capture time, independently of the keyboard-focus screenshot.
  if (loadingStatus) {
    for (const locator of [loadingStatus, loadingStatus.getByText(/Cargando configuración tenant/),
      loadingStatus.locator('mat-spinner')]) {
      const visible = await locator.evaluate(el => {
        const r = el.getBoundingClientRect(), css = getComputedStyle(el);
        const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
        return css.visibility !== 'hidden' && css.display !== 'none' &&
          r.width > 0 && r.height > 0 &&
          r.left >= 0 && r.right <= document.documentElement.clientWidth &&
          r.top >= 0 && r.bottom <= innerHeight && (hit === el || el.contains(hit));
      });
      assert.ok(visible, filename + ': loading indicator/message not in captured viewport');
    }
  }
  const path = join(output, filename);
  await exec('ffmpeg', ['-nostdin', '-hide_banner', '-loglevel', 'error',
    '-f', 'x11grab', '-draw_mouse', '0', '-video_size', '1600x1200',
    '-i', process.env.DISPLAY, '-frames:v', '1', '-threads', '1', '-y', path],
  { timeout: 20000 });
  const png = await readFile(path);
  assert.ok(png.length > 24 && png.subarray(0, 8)
    .equals(Buffer.from([137,80,78,71,13,10,26,10])), filename + ': missing PNG');
  assert.equal(png.readUInt32BE(16), 1600);
  assert.equal(png.readUInt32BE(20), 1200);
  return filename;
}
async function geometry(page, locator, state) {
  const g = await page.evaluate(() => {
    const root = document.scrollingElement;
    if (!root) throw Error('No scrolling element');
    const x = window.scrollX, y = window.scrollY;
    let left, right;
    try {
      window.scrollTo({ left: 100000, top: y, behavior: 'instant' });
      right = window.scrollX;
      window.scrollTo({ left: -100000, top: y, behavior: 'instant' });
      left = window.scrollX;
    } finally {
      window.scrollTo({ left: x, top: y, behavior: 'instant' });
    }
    return {
      viewport: innerWidth, height: innerHeight, dpr: devicePixelRatio,
      pinch: visualViewport?.scale ?? 1,
      document: document.documentElement.scrollWidth, body: document.body.scrollWidth,
      client: document.documentElement.clientWidth,
      scrollingClient: root.clientWidth, scrollingWidth: root.scrollWidth,
      actualHorizontalTravel: Math.abs(right - left),
      bodyRectWidth: document.body.getBoundingClientRect().width,
    };
  });
  assert.ok(Math.abs(g.pinch - 1) < .02, state + ': pinch zoom is not native zoom');
  assert.ok(Math.max(g.document, g.body) <= g.client + 2,
    state + ': horizontal body overflow');
  // Preserve the original CSSOM check, and additionally require zero real
  // horizontal travel; a rounded one-pixel body measurement alone is inconclusive.
  assert.equal(g.actualHorizontalTravel, 0, state + ': document can scroll horizontally');
  assert.equal(g.scrollingWidth, g.scrollingClient, state + ': scrolling root overflow');
  assert.ok(await locator.isVisible(), state + ': target invisible');
  await locator.scrollIntoViewIfNeeded();
  const rect = await locator.boundingBox();
  assert.ok(rect && rect.width > 0 && rect.height > 0 &&
    rect.x >= -2 && rect.x + rect.width <= g.client + 2 &&
    rect.y >= -2 && rect.y + rect.height <= g.height + 2,
    state + ': control clipped or unreachable');
  const hit = await locator.evaluate(el => {
    const r = el.getBoundingClientRect();
    const target = document.elementFromPoint(r.left + r.width/2, r.top + r.height/2);
    return target === el || el.contains(target);
  });
  assert.ok(hit, state + ': target obscured');
  return g;
}
async function checkTabFocus(page, locator, state) {
  // Browser keyboard only; no focus(), click() or forced DOM focus.
  let found = false;
  for (let n = 0; n < 150; n++) {
    await page.keyboard.press('Tab');
    if (await locator.evaluate(el => el === document.activeElement)) {
      found = true;
      break;
    }
  }
  assert.ok(found, state + ': control unreachable by Tab');
  // The loading-state screenshot scrolls to a different part of the page.
  // Native Tab can finish focusing before Chromium finishes its own scrolling.
  // Observe that native scroll, without moving the target or forcing focus.
  const focus = await locator.evaluate(async el => {
    const measure = () => {
      const style = getComputedStyle(el), r = el.getBoundingClientRect();
      const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
      const active = el === document.activeElement, focusVisible = el.matches(':focus-visible');
      const inViewport = r.width > 0 && r.height > 0 &&
        r.left >= -2 && r.right <= document.documentElement.clientWidth + 2 &&
        r.top >= -2 && r.bottom <= innerHeight + 2;
      const unobscured = hit === el || el.contains(hit);
      return {
        active, focusVisible, inViewport, unobscured,
        visible: active && focusVisible && inViewport && unobscured &&
          style.visibility !== 'hidden' && style.display !== 'none',
        rect: { x:r.x, y:r.y, width:r.width, height:r.height },
        viewport: { width:document.documentElement.clientWidth, height:innerHeight },
        scroll: { x:window.scrollX, y:window.scrollY },
        outlineStyle:style.outlineStyle, outlineWidth:style.outlineWidth,
      };
    };
    const initial = measure();
    const deadline = performance.now() + 2000;
    let settled = initial;
    while (!settled.visible && performance.now() < deadline) {
      await new Promise(resolve => setTimeout(resolve, 50));
      settled = measure();
    }
    return { initial, settled };
  });
  console.log('M0402_NATIVE_TAB_GEOMETRY ' + state + ' ' + JSON.stringify(focus));
  if (!focus.settled.visible) {
    // Preserve the failing physical view without scrolling to the target.
    await physicalScreenshot(page, state + '-200-focus-failure.png');
  }
  assert.ok(focus.settled.visible, state + ': keyboard focus not visible at 200%');
  return focus;
}

async function contrast(locator) {
  return locator.evaluate(el => {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 1;
    const ctx = canvas.getContext('2d', {willReadFrequently:true});
    const rgba = color => {
      ctx.clearRect(0,0,1,1); ctx.fillStyle = color; ctx.fillRect(0,0,1,1);
      return Array.from(ctx.getImageData(0,0,1,1).data).map(v=>v/255);
    };
    const blend = (fg,bg)=>fg.slice(0,3).map((v,i)=>v*fg[3]+bg[i]*(1-fg[3]));
    let background = [1,1,1];
    const chain = [];
    for(let node=el;node;node=node.parentElement) chain.unshift(node);
    for(const node of chain) {
      const style = getComputedStyle(node);
      if(style.backgroundImage !== 'none' || Number(style.opacity)!==1)
        throw Error('contrast needs manual review of non-solid background or opacity');
      background = blend(rgba(style.backgroundColor), background);
    }
    const foreground = blend(rgba(getComputedStyle(el).color),background);
    const lum = rgb=>rgb.map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4)
      .reduce((sum,v,i)=>sum+v*[.2126,.7152,.0722][i],0);
    const a=lum(foreground), b=lum(background);
    return (Math.max(a,b)+.05)/(Math.min(a,b)+.05);
  });
}
await mkdir(extension,{recursive:true}); await mkdir(output,{recursive:true});
await writeFile(join(extension,'manifest.json'), JSON.stringify({
  manifest_version:3, name:'SOLQARYN native test zoom', version:'1.0',
  permissions:['tabs'], background:{service_worker:'worker.js'}
}));
await writeFile(join(extension,'worker.js'),'chrome.runtime.onInstalled.addListener(()=>{});');
try {
  for (const [tenant,user] of [[1,'c1504_admin_a'],[2,'c1504_admin_b']]) {
    const profile=join(root,'profile-'+tenant);
    await mkdir(join(profile,'Default'),{recursive:true});
    await writeFile(join(profile,'Default','Preferences'),JSON.stringify({
      credentials_enable_service:false,profile:{password_manager_enabled:false}
    }));
    const context=await chromium.launchPersistentContext(profile,{
      headless:false,viewport:null,args:['--window-size=1440,1000',
      '--disable-extensions-except='+extension,'--load-extension='+extension]
    });
    try {
      const worker=context.serviceWorkers()[0]??await context.waitForEvent('serviceworker',{timeout:15000});
      const page=context.pages()[0]??await context.newPage();
      await page.goto(base+'/login');
      await page.getByRole('textbox',{name:'Nombre de usuario'}).fill(user);
      await page.locator('input[formcontrolname="password"]').fill(process.env.C1504_TEST_PASSWORD);
      const login=page.waitForResponse(r=>r.url().endsWith('/auth/login')&&r.request().method()==='POST');
      await page.getByRole('button',{name:/Ingresar al sistema/}).click();
      const auth=await login; assert.equal(auth.status(),200);
      const token=(await auth.json())?.data?.token;
      assert.ok(typeof token==='string'&&token.split('.').length===3);
      const headers={Authorization:'Bearer '+token};
      assert.equal((await page.request.get(api+'/tenant-context/'+tenant,{headers})).status(),200);
      const denied=await page.request.get(api+'/tenant-context/'+(tenant===1?2:1),{headers});
      assert.ok([403,404].includes(denied.status()),'cross-tenant membership denied');
      await page.waitForFunction(()=>Boolean(localStorage.getItem('solqaryn_token')));
      await page.evaluate(id=>localStorage.setItem('solqaryn_empresa_solicitada_id',String(id)),tenant);
      const browserRead=historical?null:page.waitForResponse(r=> {
        const u=new URL(r.url());
        return u.hostname==='127.0.0.1'&&u.port==='5005'&&u.pathname==='/empresa-configuracion/tenant/'+tenant&&r.request().method()==='GET'&&r.status()===200;
      });
      await page.goto(base+'/configuracion/dinamica-v5');
      const brand=page.getByTestId('c0103-verified-brand');
      const title=page.getByRole('heading',{name:'Configuración dinámica',exact:true});
      const link=page.getByRole('link',{name:'Ver todos los ajustes'});
      const prefix=mode+'-tenant-'+tenant;
      if(historical) {
        // Observe the genuine parent, not a modified component or synthetic "before".
        await page.waitForTimeout(2000);
        assert.equal(await brand.count(),0);
        const route=new URL(page.url()).pathname;
        const files=[];
        for(const factor of [1,2]) {
          await setNativeZoom(worker,page,factor);
          await page.waitForFunction(z=>Math.abs(devicePixelRatio-z)<.1,factor);
          files.push(await physicalScreenshot(page,prefix+'-'+factor*100+'.png'));
        }
        records.push({tenant,source,mode,route,brandCount:0,headingVisible:await title.isVisible(),files});
      } else {
        const data=(await (await browserRead).json())?.data;
        assert.equal(data?.empresaId,tenant);
        assert.ok(typeof data.nombre==='string'&&data.nombre.length>0);
        await brand.waitFor({state:'visible'});
        await page.waitForFunction(name=>document.querySelector('[data-testid="c0103-verified-brand"]')?.textContent?.trim()===name,data.nombre);
        assert.equal(await brand.count(),1);
        const other=tenant===1?'Empresa B efimera C15':'Empresa A efimera C15';
        assert.notEqual((await brand.textContent())?.trim(),other);
        const files=[], metrics=[];
        for(const factor of [1,2]) {
          await setNativeZoom(worker,page,factor);
          await page.waitForFunction(z=>Math.abs(devicePixelRatio-z)<.1,factor);
          const g=await geometry(page,brand,prefix+'-'+factor*100);
          const ratio=await contrast(brand);
          assert.ok(ratio>=4.5,'brand WCAG AA contrast below 4.5');
          metrics.push({factor,ratio,g});
          files.push(await physicalScreenshot(page,prefix+'-'+factor*100+'.png'));
        }
        assert.ok(metrics[1].g.viewport<metrics[0].g.viewport);
        assert.ok(Math.abs(metrics[1].g.dpr/metrics[0].g.dpr-2)<.05);
        const focus=await checkTabFocus(page,link,prefix);
        files.push(await physicalScreenshot(page,prefix+'-200-focus.png'));
        assert.ok(await link.evaluate(el=>el===document.activeElement&&el.matches(':focus-visible')));
        assert.equal((await brand.textContent())?.trim(),data.nombre);
        records.push({tenant,source,mode,metrics,focus,files});
      }
      for(const file of records.at(-1).files) {
        const bytes=await readFile(join(output,file));
        await writeFile(join(output,file+'.sha256'),createHash('sha256').update(bytes).digest('hex')+'  '+file+'\n');
      }
      await writeFile(join(output,'metrics.json'),JSON.stringify({source,mode,records},null,2));
    } finally {await context.close();}
  }
  assert.equal(records.length,2);
  console.log('C0103_M0403_NATIVE_EVIDENCE',mode,source,records.length);
} finally {await rm(root,{recursive:true,force:true});}
