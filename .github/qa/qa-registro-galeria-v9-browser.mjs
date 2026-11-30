import {createRequire} from 'node:module';
import {resolve,join} from 'node:path';
import {mkdir} from 'node:fs/promises';
const require=createRequire(resolve('frontend/package.json'));
const {chromium}=require('playwright');
const {expect}=require('@playwright/test');
const chunks=[];
for await(const chunk of process.stdin) chunks.push(chunk);
const spec=JSON.parse(Buffer.concat(chunks).toString('utf8'));
const base='https://solqarynqa-nu.vercel.app';
const kinds=['almacenes','ubicaciones-almacen','proveedores'];
const titles={'almacenes':'Galería de almacén','ubicaciones-almacen':'Galería de ubicación','proveedores':'Galería de proveedor'};
const integer=n=>Number.isSafeInteger(n)&&n>0;
const check=ok=>{if(!ok)throw new Error('QA browser assertion failed');};
check(process.env.GITHUB_REF==='refs/heads/qa'&&process.env.GITHUB_REPOSITORY==='solqaryn/Solqaryn'&&process.env.GITHUB_RUN_ATTEMPT==='1');
check(spec.base===base&&['A','B'].includes(spec.side)&&integer(spec.tenant)&&/^qag9[0-9a-f]{10}[AB]$/.test(spec.user)&&spec.user.endsWith(spec.side)&&typeof spec.password==='string');
check(Array.isArray(spec.records)&&spec.records.length===3&&spec.records.every((r,i)=>r.kind===kinds[i]&&integer(r.id)&&r.name===spec.user.slice(0,-1)+'-'+spec.side+'-'+r.kind&&/^[a-f0-9]{32}$/.test(r.version)&&Array.isArray(r.ids)&&r.ids.length===2&&r.ids.every(x=>/^[a-f0-9]{32}$/.test(x))&&r.ids[0]!==r.ids[1]));
const browser=await chromium.launch({headless:true});
const ctx=await browser.newContext({viewport:spec.side==='A'?{width:1280,height:900}:{width:390,height:844},acceptDownloads:false});
let stage='LOGIN',current='ALMACENES';
const tag=()=>current+'_'+spec.side;
const mark=label=>console.log('QA_V9_UI_'+tag()+'_'+label+'=PASS');
try{
  const page=await ctx.newPage();
  page.setDefaultTimeout(60000);
  await page.goto(base+'/login');
  await page.locator('input[autocomplete="username"]').fill(spec.user);
  await page.locator('input[autocomplete="current-password"]').fill(spec.password);
  await page.locator('button[type="submit"]').click();
  await page.locator('#empresa-id').fill(String(spec.tenant));
  await page.getByRole('button',{name:'Entrar a la empresa'}).click();
  await page.waitForURL(u=>u.origin===base&&u.pathname!=='/login',{timeout:45000});
  console.log('QA_V9_UI_LOGIN_'+spec.side+'=PASS');
  const out=join(process.env.RUNNER_TEMP,'qa-v9-browser-evidence');
  await mkdir(out,{recursive:true});
  for(const record of spec.records){
    current=record.kind.toUpperCase().replaceAll('-','_');stage='OPEN';
    const route='/api/'+record.kind+'/'+record.id+'/galeria/empresas/'+spec.tenant;
    const crud='/api/'+record.kind+'/'+record.id;
    let leak=false,wrongScope=false,writes=0,crudWrites=0,privateReads=0;
    function request(req){
      const u=new URL(req.url());
      if(u.origin!==base&&(u.hostname.endsWith('cloudinary.com')||u.pathname.includes('/'+record.kind+'/'+record.id+'/')))leak=true;
      if(u.origin===base&&(u.pathname===route||u.pathname.startsWith(route+'/imagenes/'))){
        const h=req.headers();
        if(!h.authorization?.startsWith('Bearer ')||h['x-empresa-id']!==String(spec.tenant))wrongScope=true;
        if(req.method()!=='GET')writes++;
        if(u.pathname.startsWith(route+'/imagenes/')&&req.method()==='GET')privateReads++;
      }
      if(u.origin===base&&u.pathname===crud&&req.method()!=='GET')crudWrites++;
    }
    function scoped(response,method){
      const u=new URL(response.url());
      return u.origin===base&&u.pathname===route&&response.request().method()===method&&response.request().headers()['x-empresa-id']===String(spec.tenant);
    }
    async function loaded(g){
      await expect(g.getByText('2 de 5',{exact:true})).toBeVisible();
      await expect(g.locator('.gallery-item img')).toHaveCount(2);
      await expect.poll(()=>g.locator('.gallery-item img').evaluateAll(imgs=>imgs.length===2&&imgs.every(i=>i.src.startsWith('blob:')&&i.complete&&i.naturalWidth>0)),{timeout:90000}).toBe(true);
    }
    page.on('request',request);
    try{
      if(spec.side==='A'){
        await page.goto(base+'/'+record.kind);
        await page.getByRole('button',{name:'Editar '+record.name,exact:true}).click();
      }else await page.goto(base+'/'+record.kind+'/'+record.id+'/editar');
      const g=page.getByRole('region',{name:titles[record.kind],exact:true});
      await loaded(g);
      const thumbs=g.locator('.gallery-item img');
      const initial=await thumbs.evaluateAll(imgs=>imgs.map(i=>i.src));
      check(initial.length===2&&new Set(initial).size===2&&privateReads>=2&&!leak&&!wrongScope);
      await expect.poll(()=>page.evaluate(()=>Math.max(document.documentElement.scrollWidth,document.body.scrollWidth)-document.documentElement.clientWidth),{timeout:10000}).toBeLessThanOrEqual(2);
      await expect.poll(()=>g.evaluate(el=>el.scrollWidth-el.clientWidth)).toBeLessThanOrEqual(2);
      mark('PRIVATE_BLOBS_LAYOUT');
      stage='SAVE';
      await g.getByRole('button',{name:'Hacer portada de foto 2',exact:true}).click();
      await expect(thumbs.nth(0)).toHaveAttribute('src',initial[1]);
      await expect(thumbs.nth(1)).toHaveAttribute('src',initial[0]);
      const saved=page.waitForResponse(response=>scoped(response,'PUT'),{timeout:90000});
      await g.getByRole('button',{name:'Guardar fotos',exact:true}).click();
      await page.getByRole('button',{name:'Confirmar fotos',exact:true}).click();
      const response=await saved;
      check(response.status()===200&&response.headers()['x-solqaryn-environment']==='QA');
      const result=await response.json();
      check(result.success===true&&result.data.version!==record.version&&result.data.retirosPendientes===0&&result.data.imagenes.length===2&&result.data.imagenes[0].id===record.ids[1]&&result.data.imagenes[0].portada===true&&result.data.imagenes[1].id===record.ids[0]);
      await expect(g.getByText('Galería guardada.',{exact:true})).toBeVisible({timeout:90000});
      mark('SAVE_REAL');
      stage='RELOAD';
      const reload=page.waitForResponse(response=>scoped(response,'GET'),{timeout:90000});
      await g.getByRole('button',{name:'Recargar fotos',exact:true}).click();
      const reread=await reload;
      check(reread.status()===200&&(await reread.json()).data.version===result.data.version);
      await loaded(g);
      check(!leak&&!wrongScope&&writes===1&&crudWrites===0);
      await g.screenshot({path:join(out,record.kind+'-editor-'+spec.side+'.png')});
      mark('RELOAD_LAYOUT');
      stage='READONLY';
      await page.goto(base+'/'+record.kind);
      await page.getByRole('button',{name:'Ver '+record.name,exact:true}).click();
      const detail=page.getByRole('dialog'),readonly=detail.getByRole('region',{name:titles[record.kind],exact:true});
      await expect(readonly.getByText('2 de 5',{exact:true})).toBeVisible();
      const viewer=readonly.locator('app-galeria-lectura');
      await expect(viewer.getByText('Foto 1 de 2',{exact:true})).toBeVisible();
      const hero=viewer.locator('.hero-img');
      await expect(hero).toHaveAttribute('src',/^blob:/);
      await expect.poll(()=>hero.evaluate(i=>i.complete&&i.naturalWidth>0)).toBe(true);
      const cover=await hero.getAttribute('src');
      const next=viewer.getByRole('button',{name:'Ver fotografía 2',exact:true});
      await next.click();
      await expect(next).toHaveAttribute('aria-pressed','true');
      await expect(viewer.getByText('Foto 2 de 2',{exact:true})).toBeVisible();
      await expect(hero).not.toHaveAttribute('src',cover);
      await expect(hero).toHaveAttribute('src',/^blob:/);
      await expect.poll(()=>hero.evaluate(i=>i.complete&&i.naturalWidth>0)).toBe(true);
      await expect(readonly.locator('input[type=file]')).toHaveCount(0);
      await expect(readonly.getByRole('button',{name:'Guardar fotos'})).toHaveCount(0);
      await expect.poll(()=>detail.evaluate(el=>el.scrollWidth-el.clientWidth)).toBeLessThanOrEqual(2);
      check(!leak&&!wrongScope&&writes===1&&crudWrites===0&&privateReads>=4);
      await readonly.screenshot({path:join(out,record.kind+'-detalle-'+spec.side+'.png')});
      await detail.getByRole('button',{name:'Cerrar',exact:true}).click();
      await expect(detail).toHaveCount(0);
      mark('READONLY_DETAIL');mark('CERTIFICATE');
    }finally{page.off('request',request);}
  }
}catch{console.log('QA_V9_UI_'+tag()+'_FAIL_'+stage+'=FAIL');process.exitCode=1;}
finally{await ctx.close();await browser.close();}
