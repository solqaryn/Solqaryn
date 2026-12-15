import {createRequire} from 'node:module';
import {resolve} from 'node:path';
import {readFileSync,writeFileSync} from 'node:fs';
const require=createRequire(resolve('frontend/package.json'));
const {chromium}=require('playwright');
const {expect:baseExpect}=require('@playwright/test');
const expect=baseExpect.configure({timeout:30000});
const base='https://solqarynqa-nu.vercel.app',env=process.env;
const need=ok=>{if(!ok)throw Error('QA48 assertion');};
need(env.CI==='true'&&env.GITHUB_REPOSITORY==='solqaryn/Solqaryn'&&env.GITHUB_REF==='refs/heads/qa'&&env.GITHUB_EVENT_NAME==='push'&&env.GITHUB_RUN_ATTEMPT==='1'&&env.GITHUB_WORKFLOW==='QA - Lote 48 cuentas bancarias LIVE');
need(env.QA_LIVE_USERNAME&&env.QA_LIVE_PASSWORD&&/^[1-9]\d{0,9}$/.test(env.QA_LIVE_TENANT||'')&&Number(env.QA_LIVE_TENANT)<=2147483647);
const tenant=env.QA_LIVE_TENANT, path='/cuentas-bancarias', endpoint='/api/cuentas-bancarias';
const pair=JSON.parse(readFileSync(resolve(env.RUNNER_TEMP,'qa48-pair.json'),'utf8'));
need(pair.head===env.GITHUB_SHA&&pair.front===pair.head&&/^[a-f0-9]{40}$/.test(pair.back));
const evidence={head:pair.head,backend:pair.back,frontend:pair.front,checks:[],widths:0,reads:0,writes:0,populated:false,createForm:false,editForm:false,reconciliation:false,nextPage:false,result:'FAIL'};
const mark=k=>{evidence.checks.push(k);console.log('QA_LOTE48_'+k+'=PASS');};
const api=(r,p,m='GET')=>{const u=new URL(r.url());return u.origin===base&&u.pathname===p&&r.request().method()===m;};
const qa=(r,status=200)=>need(r.status()===status&&r.headers()['x-solqaryn-environment']==='QA');
const memberPath='/api/tenant-context/'+tenant,grantsPath='/api/permisos/mis-permisos/empresa/'+tenant;
const loginPath=u=>u.origin===base&&u.pathname==='/login';
const widths=[320,360,375,390,412,414,430,480,768,1024,1280,1440,1920,2048,2400,2560];
let stage='browser',abortList=false,aborted=0,loginPosts=0;
const browser=await chromium.launch({headless:true});
try{
 const ctx=await browser.newContext({viewport:{width:390,height:900},serviceWorkers:'block',acceptDownloads:false});
 await ctx.route('**/*',async route=>{
   const r=route.request(),u=new URL(r.url()),m=r.method();
   if(u.origin===base&&m==='GET'&&u.pathname===endpoint){
     if(abortList){abortList=false;aborted++;await route.abort('failed');return;}
     evidence.reads++;
   }
   if(['GET','HEAD','OPTIONS'].includes(m)){await route.continue();return;}
   if(m==='POST'&&u.origin===base&&['/api/auth/login','/api/auth/renovar'].includes(u.pathname)){
     if(u.pathname==='/api/auth/login')loginPosts++;
     await route.continue();return;
   }
   evidence.writes++;await route.abort();
 });
 const page=await ctx.newPage();page.setDefaultTimeout(45000);
 const form=page.locator('app-login form[aria-labelledby="login-title"]');
 stage='anonymous';
 qa(await ctx.request.get(base+endpoint+'?page=1&pageSize=50',{maxRedirects:0}),401);
 await page.goto(base+path,{waitUntil:'domcontentloaded'});await page.waitForURL(loginPath);await expect(form).toBeVisible();
 need(evidence.reads===0);mark('ANONYMOUS');
 stage='login';
 await form.locator('input[autocomplete="username"]').fill(env.QA_LIVE_USERNAME);
 await form.locator('input[autocomplete="current-password"]').fill(env.QA_LIVE_PASSWORD);
 const [login]=await Promise.all([page.waitForResponse(r=>api(r,'/api/auth/login','POST')),form.locator('button[type="submit"]').click()]);
 qa(login);const auth=await login.json();need(auth.success===true&&typeof auth.data?.token==='string'&&auth.data.token.trim()&&Date.parse(auth.data.expiraEn)>Date.now());
 const input=page.locator('#empresa-id'),enter=page.getByRole('button',{name:'Entrar a la empresa',exact:true});
 await expect(input).toBeVisible();await input.fill(tenant);
 const [member,grants]=await Promise.all([page.waitForResponse(r=>api(r,memberPath),{timeout:90000}),page.waitForResponse(r=>api(r,grantsPath),{timeout:90000}),enter.click()]);
 qa(member);qa(grants);const m=await member.json(),g=await grants.json(),mh=await member.request().allHeaders(),gh=await grants.request().allHeaders();
 need(m.success===true&&String(m.data?.empresaId)===tenant&&mh.authorization?.startsWith('Bearer '));
 need(g.success===true&&typeof g.data?.esAdministrador==='boolean'&&Array.isArray(g.data?.permisos)&&gh.authorization?.startsWith('Bearer ')&&gh['x-empresa-id']===tenant);
 const can=a=>g.data.esAdministrador||g.data.permisos.includes('Finanzas:'+a);
 need(can('Ver'));await page.waitForURL(u=>u.origin===base&&u.pathname!=='/login');mark('TENANT_PERMISSION');
 const view=page.locator('app-cuentas-bancarias'),table=view.locator('table[aria-label="Tabla de cuentas bancarias"]');
 const rows=table.locator('tr').filter({has:page.locator('button.action-view')}),paginator=view.locator('mat-paginator'),search=view.getByRole('textbox',{name:'Buscar cuentas por texto'}),filter=view.getByRole('combobox',{name:'Filtrar por estado'});
 const normalized=x=>String(x).trim().replace(/\s+/g,' ');
 async function list(action,number,size,params={}){
   const flow=stage;stage=flow+'-request';
   const [r]=await Promise.all([page.waitForResponse(r=>api(r,endpoint)&&new URL(r.url()).searchParams.get('page')===String(number)&&new URL(r.url()).searchParams.get('pageSize')===String(size)&&Object.entries(params).every(([k,v])=>new URL(r.url()).searchParams.get(k)===String(v)),{timeout:90000}),action()]);
   stage=flow+'-http';qa(r);const h=await r.request().allHeaders(),u=new URL(r.url()),d=await r.json();
   stage=flow+'-contract';
   need(h.authorization?.startsWith('Bearer ')&&h['x-empresa-id']===tenant);
   need([...u.searchParams.keys()].sort().join(',')===['page','pageSize',...Object.keys(params)].sort().join(','));
   need(d.page===number&&d.pageSize===size&&Number.isSafeInteger(d.totalCount)&&d.totalCount>=0&&d.totalPages===Math.ceil(d.totalCount/size)&&Array.isArray(d.items)&&d.items.length===Math.max(0,Math.min(size,d.totalCount-(number-1)*size)));
   need(new Set(d.items.map(x=>x.id)).size===d.items.length&&d.items.every(x=>Number.isSafeInteger(x.id)&&x.id>0&&Number.isSafeInteger(x.bancoId)&&x.bancoId>0&&typeof x.nombre==='string'&&typeof x.numeroCuenta==='string'&&typeof x.moneda==='string'&&Number.isFinite(x.saldoInicial)&&[1,2].includes(x.estado)));
   stage=flow+'-view';await page.waitForURL(u=>u.origin===base&&u.pathname===path);await expect(view.getByRole('heading',{name:'Cuentas bancarias',exact:true})).toBeVisible();await expect(table).toBeVisible();
   stage=flow+'-loading';await expect(view.locator('.loading-shade')).toHaveCount(0);
   stage=flow+'-error';await expect(view.locator('.error-alert')).toHaveCount(0);
   stage=flow+'-rows';await expect(rows).toHaveCount(d.items.length);
   if(!d.items.length){stage=flow+'-empty';await expect(table.locator('.empty-cell [role="status"]')).toHaveText('No se encontraron cuentas bancarias.');}
   else{
     stage=flow+'-rendered';
     const expected=d.items.map(x=>[x.nombre,x.numeroCuenta,x.moneda,x.estado===1?'Activa':'Inactiva'].map(normalized));
     await expect.poll(()=>rows.evaluateAll(rs=>rs.map(r=>Array.from(r.querySelectorAll('td')).slice(0,4).map(c=>(c.textContent||'').trim().replace(/\s+/g,' '))))).toEqual(expected);
   }
   stage=flow+'-paginator-label';await expect(paginator.locator('.mat-mdc-paginator-page-size-label')).toHaveText('Registros por página');
   const range=d.totalCount===0?'0 de 0':String((number-1)*size+1)+'–'+String(Math.min(number*size,d.totalCount))+' de '+String(d.totalCount);
   stage=flow+'-paginator-range';await expect(paginator.locator('.mat-mdc-paginator-range-label')).toHaveText(range);
   stage=flow;return d;
 }
 stage='list';
 let d=await list(()=>page.goto(base+path,{waitUntil:'domcontentloaded'}),1,50);
 await expect(view.getByRole('heading',{name:'Cuentas bancarias',exact:true})).toBeVisible();mark('LIST_CONTRACT');
 stage='forms';
 const newButton=view.getByRole('button',{name:'Nueva Cuenta',exact:true});
 if(can('Crear')){
   await newButton.click();const editor=view.getByRole('form',{name:'Formulario de nueva cuenta bancaria'});
   await expect(editor).toBeVisible();await expect(editor.getByRole('button',{name:'Guardar Cuenta'})).toBeDisabled();
   await view.getByRole('button',{name:'Cancelar',exact:true}).click();await expect(editor).toHaveCount(0);evidence.createForm=true;
 }else await expect(newButton).toHaveCount(0);
 if(d.items.length){
   evidence.populated=true;const first=rows.first();
   const viewButton=first.locator('button.action-view');await viewButton.click();
   const dialog=page.getByRole('dialog');await expect(dialog).toBeVisible();
   await expect(dialog.locator('h2')).toHaveText('Cuenta bancaria: '+d.items[0].nombre);
   await expect(dialog.getByText('Información de solo lectura')).toBeVisible();
   await dialog.getByRole('button',{name:'Cerrar',exact:true}).click();await expect(dialog).toHaveCount(0);
   const edit=first.locator('button.action-edit');
   if(can('Editar')){
     await edit.click();const editor=view.getByRole('form',{name:'Formulario de edición de cuenta bancaria'});
     await expect(editor.getByRole('textbox',{name:'Nombre de la cuenta'})).toHaveValue(d.items[0].nombre);
     await expect(editor.getByRole('textbox',{name:'Número de la cuenta'})).toHaveAttribute('readonly','');
     await view.getByRole('button',{name:'Cancelar edición'}).click();await expect(editor).toHaveCount(0);evidence.editForm=true;
   }else await expect(edit).toHaveCount(0);
   const recon=first.getByRole('button',{name:'Conciliar cuenta '+d.items[0].nombre,exact:true});
   if(can('Importar')||can('Crear')){
     await recon.click();await expect(view.locator('#conciliacion-title')).toBeVisible();
     await expect(view.getByRole('form',{name:'Importar estado de cuenta'})).toHaveCount(can('Importar')?1:0);
     await expect(view.getByRole('form',{name:'Registrar coincidencia bancaria'})).toHaveCount(can('Crear')?1:0);
     await view.getByRole('button',{name:'Cerrar conciliación'}).click();await expect(view.locator('#conciliacion-title')).toHaveCount(0);evidence.reconciliation=true;
   }else await expect(recon).toHaveCount(0);
 }
 mark('FORMS_AUTHORITY');
 stage='pagination';
 d=await list(async()=>{await paginator.getByRole('combobox').click();await page.getByRole('option',{name:'10',exact:true}).click();},1,10);
 const next=paginator.getByRole('button',{name:'Página siguiente',exact:true});
 if(d.totalPages>1){await list(()=>next.click(),2,10);evidence.nextPage=true;}else await expect(next).toBeDisabled();
 mark('PAGINATION');
 stage='filters';
 const synthetic='QA48NO'+env.GITHUB_RUN_ID+'ZZ';
 const empty=await list(()=>search.fill(synthetic),1,10,{searchTerm:synthetic});need(empty.totalCount===0);
 await list(()=>view.getByRole('button',{name:'Limpiar filtros'}).click(),1,10);
 const active=await list(async()=>{await filter.click();await page.getByRole('option',{name:'Activa',exact:true}).click();},1,10,{estado:1});need(active.items.every(x=>x.estado===1));
 await list(()=>view.getByRole('button',{name:'Limpiar filtros'}).click(),1,10);mark('FILTERS');
 stage='transport';
 abortList=true;await search.fill(synthetic);await expect(view.locator('.error-alert')).toBeVisible();await expect(rows).toHaveCount(0);need(aborted===1);
 await list(()=>view.getByRole('button',{name:'Reintentar consulta'}).click(),1,10,{searchTerm:synthetic});
 await list(()=>view.getByRole('button',{name:'Limpiar filtros'}).click(),1,10);mark('TRANSPORT_RECOVERY');
 stage='responsive';
 for(const width of widths){await page.setViewportSize({width,height:900});await expect(search).toBeVisible();await expect(table).toBeVisible();await expect(paginator).toBeVisible();await expect.poll(()=>page.evaluate(()=>Math.max(document.documentElement.scrollWidth,document.body.scrollWidth)-document.documentElement.clientWidth)).toBeLessThanOrEqual(2);evidence.widths++;}
 mark('RESPONSIVE');
 stage='logout';
 await page.getByRole('button',{name:'Cerrar sesión',exact:true}).click();await page.waitForURL(loginPath);await expect(form).toBeVisible();
 const reads=evidence.reads;await page.goto(base+path,{waitUntil:'domcontentloaded'});await page.waitForURL(loginPath);await expect(form).toBeVisible();need(reads===evidence.reads);mark('LOGOUT');
 need(evidence.writes===0&&evidence.widths===16&&loginPosts===1);
 evidence.result='PASS';await ctx.close();
}catch{evidence.failureStage=stage;console.error('QA_LOTE48_STAGE_FAIL='+stage);process.exitCode=1;}
finally{await browser.close();writeFileSync(resolve(env.RUNNER_TEMP,'qa48-evidence.json'),JSON.stringify(evidence)+'\n');}
