import {createRequire} from 'node:module';
import {resolve} from 'node:path';
const require=createRequire(resolve('frontend/package.json'));
const {chromium}=require('playwright');
const {expect:baseExpect}=require('@playwright/test');
const expect=baseExpect.configure({timeout:30000});
const chunks=[];for await(const chunk of process.stdin)chunks.push(chunk);
const spec=JSON.parse(Buffer.concat(chunks).toString('utf8'));
const base='https://solqarynqa-nu.vercel.app';
function check(ok){if(!ok)throw Error('QA browser assertion');}
check(process.env.CI==='true'&&process.env.GITHUB_REPOSITORY==='solqaryn/Solqaryn'&&process.env.GITHUB_REF==='refs/heads/qa'&&process.env.GITHUB_RUN_ATTEMPT==='1');
check(new RegExp('^qui'+process.env.GITHUB_RUN_ID+'[a-f0-9]{12}A$').test(spec.user)&&Number.isSafeInteger(spec.tenant)&&spec.tenant>0&&typeof spec.password==='string');
const paths=[
 {route:'/almacenes',api:'/almacenes',heading:'Almacenes',empty:'No hay almacenes que coincidan con los filtros.',create:'Nuevo almacén',placeholder:'Código, nombre o sucursal',query:'buscar',count:'total'},
 {route:'/ubicaciones-almacen',api:'/ubicaciones-almacen',heading:'Ubicaciones internas',empty:'No hay ubicaciones que coincidan con los filtros.',create:'Nueva ubicación',placeholder:'Código, nombre, almacén o padre',query:'buscar',count:'total'},
 {route:'/inventario/reservas',api:'/reservas-inventario',heading:'Reservas de inventario',empty:'No se encontraron reservas',create:'Nueva reserva',placeholder:'Número de reserva',query:'busqueda',count:'totalCount'}
];
const browser=await chromium.launch({headless:true});
let stage='LOGIN';
try{
 const context=await browser.newContext({viewport:{width:390,height:844},acceptDownloads:false});
 const page=await context.newPage();page.setDefaultTimeout(30000);
 let unexpectedWrites=0;
 await page.route(url=>url.origin===base&&paths.some(p=>url.pathname==='/api'+p.api||url.pathname.startsWith('/api'+p.api+'/')),async route=>{
   if(route.request().method()!=='GET'){unexpectedWrites++;await route.abort();return;}
   await route.continue();
 });
 await page.goto(base+'/login');
 await page.locator('input[autocomplete="username"]').fill(spec.user);
 await page.locator('input[autocomplete="current-password"]').fill(spec.password);
 await page.locator('button[type="submit"]').click();
 await page.locator('#empresa-id').fill(String(spec.tenant));
 await page.getByRole('button',{name:'Entrar a la empresa'}).click();
 await page.waitForURL(url=>url.origin===base&&url.pathname!=='/login',{timeout:45000});
 await expect(page.locator('nav[aria-label="Navegación principal"]')).toBeAttached({timeout:45000});
 await expect.poll(()=>page.evaluate(({tenant,user})=>localStorage.getItem('solqaryn_empresa_solicitada_id')===String(tenant)&&localStorage.getItem('solqaryn_user')===user&&!!localStorage.getItem('solqaryn_token'),{tenant:spec.tenant,user:spec.user})).toBe(true);
 console.log('QA_UI01_BROWSER_LOGIN=PASS');
 async function expectRead(config,query,action){
   const [response]=await Promise.all([page.waitForResponse(r=>{
     const u=new URL(r.url());
     return u.origin===base&&u.pathname==='/api'+config.api&&r.request().method()==='GET'&&Object.entries(query).every(([k,v])=>u.searchParams.get(k)===v);
   },{timeout:45000}),action()]);
   check(response.status()===200&&response.headers()['x-solqaryn-environment']==='QA');
   const headers=await response.request().allHeaders();
   check(headers.authorization?.startsWith('Bearer ')&&headers['x-empresa-id']===String(spec.tenant));
   const payload=await response.json();
   check(payload.success===true&&Array.isArray(payload.data?.items)&&payload.data.items.length===0&&payload.data[config.count]===0);
 }
 for(const width of [390,1280]){
   await page.setViewportSize({width,height:width===390?844:900});
   for(const config of paths){
     const caseId=width+'_'+config.api.slice(1).toUpperCase().replaceAll('-','_');
     stage=caseId+'_INITIAL';
     const pageKey=config.count==='total'?'pagina':'page';
     let reads=0;
     const listener=req=>{const url=new URL(req.url());if(url.origin===base&&url.pathname==='/api'+config.api&&req.method()==='GET')reads++;};
     page.on('request',listener);
     try{
       await expectRead(config,{[pageKey]:'1'},()=>page.goto(base+config.route));
       await expect(page.getByRole('heading',{name:config.heading,exact:true})).toBeVisible();
       await expect(page.getByText(config.empty,{exact:true})).toBeVisible();
       await expect(page.getByRole('button',{name:config.create,exact:true})).toHaveCount(0);
       stage=caseId+'_FILTER';
       const input=page.getByPlaceholder(config.placeholder,{exact:true});
       const filter='NO-EXISTE-'+spec.user;
       await expectRead(config,{[config.query]:filter,[pageKey]:'1'},async()=>{
         await input.fill(filter);
         if(config.count==='totalCount')await page.getByRole('button',{name:'Filtrar',exact:true}).click();
       });
       await expect(page.getByText(config.empty,{exact:true})).toBeVisible();
       if(config.api==='/ubicaciones-almacen')await expect(page.getByRole('combobox',{name:'Nivel / padre',exact:true})).toHaveAttribute('aria-disabled','true');
       if(config.count==='totalCount'){
         stage=caseId+'_DATE_RANGE';
         const before=reads;
         await page.locator('input[name="expiraDesde"]').fill('2026-11-30T18:00');
         await page.locator('input[name="expiraHasta"]').fill('2026-11-29T08:00');
         await page.getByRole('button',{name:'Filtrar',exact:true}).click();
         await expect(page.getByRole('alert').filter({hasText:'no puede ser posterior'})).toBeVisible();
         await expect(page.locator('mat-paginator')).toHaveCount(0);
         check(reads===before);
       }
       stage=caseId+'_CLEAR';
       await expectRead(config,{[config.query]:null,[pageKey]:'1'},()=>page.getByRole('button',{name:'Limpiar',exact:true}).click());
       await expect(input).toHaveValue('');
       await expect(page.getByText(config.empty,{exact:true})).toBeVisible();
       if(config.count==='totalCount')await expect(page.getByRole('alert').filter({hasText:'no puede ser posterior'})).toHaveCount(0);
       stage=caseId+'_GEOMETRY';
       await expect.poll(()=>page.evaluate(()=>Math.max(document.documentElement.scrollWidth,document.body.scrollWidth)-document.documentElement.clientWidth)).toBeLessThanOrEqual(2);
       check(unexpectedWrites===0);
       console.log('QA_UI01_BROWSER_'+caseId+'=PASS');
     }finally{page.off('request',listener);}
   }
 }
 await context.close();
}catch(error){
 console.log('QA_UI01_BROWSER_'+stage+'=FAIL');
 process.exitCode=1;
}finally{await browser.close();}
