import {createRequire} from 'node:module';
import {resolve,join} from 'node:path';
import {mkdir} from 'node:fs/promises';
const require=createRequire(resolve('frontend/package.json'));
const {chromium}=require('playwright');
const {expect:baseExpect}=require('@playwright/test');
const expect=baseExpect.configure({timeout:45000});
const input=[];for await(const chunk of process.stdin)input.push(chunk);
const spec=JSON.parse(Buffer.concat(input).toString('utf8'));
const base='https://solqarynqa-nu.vercel.app';
const targets={A:['sucursales','almacenes'],B:['almacenes']};
const listConfig={
 sucursales:{heading:'Sucursales',search:'Código, nombre, dirección, teléfono o correo',table:'Tabla de sucursales'},
 almacenes:{heading:'Almacenes',search:'Código, nombre o sucursal',table:'Tabla de almacenes'}
};
const check=(ok)=>{if(!ok)throw Error('QA assertion');};
check(process.env.GITHUB_REPOSITORY==='solqaryn/Solqaryn'&&process.env.GITHUB_REF==='refs/heads/qa'&&process.env.GITHUB_RUN_ATTEMPT==='1');
check(['A','B'].includes(spec.side)&&/^qh\d+[AB]$/.test(spec.user)&&spec.user.endsWith(spec.side)&&Number.isSafeInteger(spec.tenant)&&spec.tenant>0);
check(spec.records.length===targets[spec.side].length&&new Set(spec.records.map(r=>r.kind)).size===targets[spec.side].length&&spec.records.every(r=>targets[spec.side].includes(r.kind)&&Number.isSafeInteger(r.id)&&r.id>0&&r.name===spec.user&&r.source==='compras'&&r.reference===spec.user+'C2'&&Number.isSafeInteger(r.document)&&r.document>0));
const out=join(process.env.RUNNER_TEMP,'qa-historial-evidence');await mkdir(out,{recursive:true});
const browser=await chromium.launch({headless:true});
let stage='LOGIN',failures=0;
try{
 const context=await browser.newContext({viewport:spec.side==='A'?{width:1280,height:900}:{width:390,height:844},acceptDownloads:false});
 const page=await context.newPage();page.setDefaultTimeout(45000);
 await page.goto(base+'/login');
 await page.locator('input[autocomplete="username"]').fill(spec.user);
 await page.locator('input[autocomplete="current-password"]').fill(spec.password);
 await page.locator('button[type="submit"]').click();
 await page.locator('#empresa-id').fill(String(spec.tenant));
 await page.getByRole('button',{name:'Entrar a la empresa'}).click();
 await page.waitForURL(u=>u.origin===base&&u.pathname!=='/login',{timeout:45000});
 await expect(page.locator('nav[aria-label="Navegación principal"]')).toBeAttached({timeout:45000});
 check(await page.evaluate(({tenant,user})=>localStorage.getItem('solqaryn_empresa_solicitada_id')===String(tenant)&&localStorage.getItem('solqaryn_user')===user&&!!localStorage.getItem('solqaryn_token'),{tenant:spec.tenant,user:spec.user}));
 console.log('QA_H14_UI_'+spec.side+'_LOGIN=PASS');
 for(const record of spec.records){
   const tag='QA_H14_UI_'+spec.side+'_'+record.kind.toUpperCase().replaceAll('-','_');
   const root='/api/historial-comercial/'+record.kind+'/'+record.id+'/empresas/'+spec.tenant;
   const responses=[];
   let badRequests=0;
   const listen=r=>{const u=new URL(r.url());if(u.pathname.startsWith('/api/historial-comercial/')){if(u.origin!==base||!(u.pathname===root||u.pathname.startsWith(root+'/')))badRequests++;responses.push(r);}};
   page.on('response',listen);
   try{
     stage='NAV';
     const path='/'+record.kind, endpoint='/api'+path, config=listConfig[record.kind];
     await page.goto(base+path);
     await page.waitForURL(u=>u.origin===base&&u.pathname===path,{timeout:45000});
     stage='LIST_HEADING';
     await expect(page.getByRole('heading',{name:config.heading,exact:true})).toBeVisible({timeout:45000});
     stage='LIST_INITIAL';
     const table=page.locator('[aria-label="'+config.table+'"] table.app-data-table');
     await expect(table).toBeAttached({timeout:45000});
     const search=page.getByPlaceholder(config.search,{exact:true});
     await expect(search).toBeVisible({timeout:45000});
     stage='SEARCH_RESPONSE';
     // Wait for the real debounced filtered request, not the unfiltered list.
     const [result]=await Promise.all([
       page.waitForResponse(r=>{
         const u=new URL(r.url());
         return u.origin===base&&u.pathname===endpoint&&r.request().method()==='GET'&&u.searchParams.get('buscar')===record.name&&u.searchParams.get('pagina')==='1';
       },{timeout:45000}),
       search.fill(record.name)
     ]);
     stage='SEARCH_AUTHORITY';
     const headers=await result.request().allHeaders();
     check(result.status()===200&&result.headers()['x-solqaryn-environment']==='QA'&&headers.authorization?.startsWith('Bearer ')&&headers['x-empresa-id']===String(spec.tenant));
     stage='SEARCH_RECORD_ID';
     const envelope=await result.json();
     check(envelope.success===true&&envelope.data?.pagina===1&&Array.isArray(envelope.data.items)&&envelope.data.items.filter(r=>r.id===record.id&&r.nombre===record.name).length===1);
     stage='RECORD_ROW';
     const action=page.locator('button[aria-label="Ver '+record.name+'"]');
     const row=table.locator('tbody tr').filter({has:action});
     await expect(row).toHaveCount(1,{timeout:45000});
     await expect(row).toBeVisible({timeout:45000});
     await expect(row.locator('td').nth(1).locator('strong')).toHaveText(record.name,{timeout:45000});
     stage='RECORD_OPEN';
     const view=row.locator('button[aria-label="Ver '+record.name+'"]');
     await expect(view).toBeEnabled({timeout:45000});
     await view.click();
     console.log(tag+'_FILTERED_RECORD=PASS');
     stage='OPEN';
     await page.getByRole('button',{name:'Historial comercial',exact:true}).click();
     const d=page.getByRole('dialog').filter({has:page.getByRole('heading',{name:'Historial comercial',exact:true})});
     await expect(d).toBeVisible();
     const select=d.getByLabel('Fuente del historial',{exact:true});
     await expect(select).toBeVisible();
     stage='SOURCE';
     await select.selectOption(record.source);
     await expect(d.getByText(record.reference,{exact:true})).toBeVisible({timeout:60000});
     const expectedPath=record.source==='ventas'?'/ventas/':'/compras/';
     await expect(d.getByRole('link',{name:'Ver documento de origen '+record.reference,exact:true})).toHaveAttribute('href',expectedPath+record.document);
     stage='DATE';
     await d.getByLabel('Desde',{exact:true}).fill('2026-11-16');
     await expect(d.getByText('No hay registros para esta fuente y el intervalo seleccionado.',{exact:true})).toBeVisible();
     await expect(d.getByText(record.reference,{exact:true})).toHaveCount(0);
     await d.getByRole('button',{name:'Limpiar fechas',exact:true}).click();
     await expect(d.getByText(record.reference,{exact:true})).toBeVisible();
     stage='HTTP_SCOPE';
     check(badRequests===0&&responses.length>=3);
     for(const r of responses){
       const h=await r.request().allHeaders();
       check(r.status()===200&&r.request().method()==='GET'&&h.authorization?.startsWith('Bearer ')&&h['x-empresa-id']===String(spec.tenant)&&r.headers()['x-solqaryn-environment']==='QA'&&(r.headers()['cache-control']||'').includes('no-store'));
     }
     check(responses.some(r=>new URL(r.url()).pathname===root)&&responses.some(r=>new URL(r.url()).pathname===root+'/'+record.source&&new URL(r.url()).searchParams.get('desde')==='2026-11-16'));
     stage='LAYOUT';
     await expect.poll(()=>d.evaluate(el=>el.scrollWidth-el.clientWidth)).toBeLessThanOrEqual(2);
     await expect.poll(()=>page.evaluate(()=>Math.max(document.documentElement.scrollWidth,document.body.scrollWidth)-document.documentElement.clientWidth)).toBeLessThanOrEqual(2);
     await d.screenshot({path:join(out,spec.side+'-'+record.kind+'.png')});
     stage='CLOSE';
     await d.getByRole('button',{name:'Cerrar historial',exact:true}).click();
     await expect(d).toHaveCount(0);
     console.log(tag+'=PASS');
   }catch{failures++;console.log(tag+'_FAIL_'+stage+'=FAIL');}
   finally{page.off('response',listen);}
 }
 stage='SCENARIO_SUMMARY';
 check(failures===0);
 console.log('QA_H14_UI_'+spec.side+'_COMPLETE=PASS');
}catch{console.log('QA_H14_UI_'+spec.side+'_FAIL_'+stage+'=FAIL');process.exitCode=1;}
finally{await browser.close();}
