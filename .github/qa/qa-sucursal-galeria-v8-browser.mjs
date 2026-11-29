import {createRequire} from 'node:module';
import {resolve,join} from 'node:path';
import {mkdir} from 'node:fs/promises';
const require=createRequire(resolve('frontend/package.json'));
const {chromium}=require('playwright');
const {expect}=require('@playwright/test');
const chunks=[];
for await(const c of process.stdin) chunks.push(c);
const spec=JSON.parse(Buffer.concat(chunks).toString('utf8'));
const base='https://solqarynqa-nu.vercel.app';
if(spec.base!==base||process.env.GITHUB_REF!=='refs/heads/qa'||process.env.GITHUB_REPOSITORY!=='solqaryn/Solqaryn'||!['A','B'].includes(spec.side)||!Number.isSafeInteger(spec.tenant)||spec.tenant<=0||!Number.isSafeInteger(spec.branch)||spec.branch<=0||!/^qas[0-9a-f]{10}-[AB]-sucursal$/.test(spec.name)) throw new Error('QA scope');
const browser=await chromium.launch({headless:true});
let stage='START';
function mark(label){stage=label;console.log('QA96_UI_'+label+'_'+spec.side+'=PASS');}
function check(ok){if(!ok)throw new Error('Assertion failed');}
const ctx=await browser.newContext({viewport:spec.side==='A'?{width:1280,height:900}:{width:390,height:844},acceptDownloads:false});
try{
    const page=await ctx.newPage();
    page.setDefaultTimeout(60000);
    stage='LOGIN';
    await page.goto(base+'/login');
    await page.locator('input[autocomplete="username"]').fill(spec.user);
    await page.locator('input[autocomplete="current-password"]').fill(spec.password);
    await page.locator('button[type="submit"]').click();
    await page.locator('#empresa-id').fill(String(spec.tenant));
    await page.getByRole('button',{name:'Entrar a la empresa'}).click();
    await page.waitForURL(u=>u.pathname!=='/login',{timeout:45000});
    mark('LOGIN');
    const path='/api/sucursales/'+spec.branch+'/galeria/empresas/'+spec.tenant;
    function scoped(r,method){const u=new URL(r.url());return u.origin===base&&u.pathname===path&&r.request().method()===method&&r.request().headers()['x-empresa-id']===String(spec.tenant);}
    let leak=false,writes=0,reads=0;
    page.on('request',req=>{
        const u=new URL(req.url());
        if(u.origin!==base&&u.pathname.includes('/sucursales/'+spec.branch+'/'))leak=true;
        if(u.origin===base&&u.pathname==='/api/sucursales/'+spec.branch&&req.method()!=='GET')writes++;
        if(u.origin===base&&u.pathname.startsWith(path+'/imagenes/')&&req.headers()['authorization']?.startsWith('Bearer ')&&req.headers()['x-empresa-id']===String(spec.tenant))reads++;
    });
    stage='OPEN';
    if(spec.side==='A'){
        await page.goto(base+'/sucursales');
        await page.getByRole('button',{name:'Editar '+spec.name,exact:true}).click();
        await expect(page.getByRole('heading',{name:'Editar sucursal',exact:true})).toBeVisible();
    }else await page.goto(base+'/sucursales/'+spec.branch+'/editar');
    const g=page.getByRole('region',{name:'Galería de sucursal'});
    await expect(g.getByText('5 de 5',{exact:true})).toBeVisible();
    await expect(g.locator('img')).toHaveCount(5);
    await expect.poll(()=>g.locator('img').evaluateAll(imgs=>imgs.every(i=>i.src.startsWith('blob:')&&i.complete&&i.naturalWidth>0)),{timeout:90000}).toBe(true);
    check(reads>=5&&!leak);
    await expect.poll(()=>page.evaluate(()=>Math.max(document.documentElement.scrollWidth,document.body.scrollWidth)-document.documentElement.clientWidth),{timeout:10000}).toBeLessThanOrEqual(2);
    check(await g.evaluate(el=>el.scrollWidth<=el.clientWidth+2));
    mark('PRIVATE_BLOBS_LAYOUT');
    stage='EDIT';
    await g.getByRole('button',{name:'Hacer portada de foto 2',exact:true}).click();
    await g.getByRole('button',{name:'Quitar foto 5',exact:true}).click();
    await expect(g.getByText('4 de 5',{exact:true})).toBeVisible();
    const image=await page.evaluate(()=>{const c=document.createElement('canvas');c.width=120;c.height=80;const x=c.getContext('2d');x.fillStyle='#467ca2';x.fillRect(0,0,120,80);return c.toDataURL('image/png').split(',')[1];});
    await g.locator('input[type=file]').setInputFiles({name:'qa-sucursal.png',mimeType:'image/png',buffer:Buffer.from(image,'base64')});
    await expect(g.getByText('5 de 5',{exact:true})).toBeVisible();
    await expect(g.getByRole('button',{name:'Guardar fotos',exact:true})).toBeEnabled();
    const saved=page.waitForResponse(r=>scoped(r,'PUT'),{timeout:90000});
    await g.getByRole('button',{name:'Guardar fotos',exact:true}).click();
    await page.getByRole('button',{name:'Confirmar fotos',exact:true}).click();
    const response=await saved;
    check(response.status()===200&&response.headers()['x-solqaryn-environment']==='QA');
    const result=await response.json();
    check(result.success===true&&result.data.imagenes.length===5&&result.data.retirosPendientes===0);
    await expect(g.getByText('Galería guardada.',{exact:true})).toBeVisible({timeout:90000});
    mark('SAVE_REAL');
    stage='RELOAD';
    const reload=page.waitForResponse(r=>scoped(r,'GET'),{timeout:90000});
    await g.getByRole('button',{name:'Recargar fotos',exact:true}).click();
    const read=await reload;
    check(read.status()===200&&(await read.json()).data.version===result.data.version);
    await expect(g.getByText('5 de 5',{exact:true})).toBeVisible();
    await expect.poll(()=>g.locator('img').evaluateAll(imgs=>imgs.length===5&&imgs.every(i=>i.src.startsWith('blob:')&&i.complete&&i.naturalWidth>0)),{timeout:90000}).toBe(true);
    check(!leak&&writes===0);
    const out=join(process.env.RUNNER_TEMP,'qa96-gallery-evidence');await mkdir(out,{recursive:true});
    await g.screenshot({path:join(out,'gallery-'+spec.side+'.png')});
    mark('RELOAD_LAYOUT');mark('CERTIFICATE');
}catch{console.log('QA96_UI_'+stage+'_'+spec.side+'=FAIL');process.exitCode=1;}
finally{await ctx.close();await browser.close();}
