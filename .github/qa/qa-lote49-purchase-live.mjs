import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { readFileSync, writeFileSync } from 'node:fs';
import assert from 'node:assert/strict';

const env=process.env, base='https://solqarynqa-nu.vercel.app', endpoint='/api/ordenes-compra';
const missing=2147483647, provider={id:2147483601,nombre:'QA49 Proveedor sintetico'},
  product={id:2147483602,nombre:'QA49 Producto sintetico'},
  variant={id:2147483603,productoId:product.id,etiqueta:'QA49 Variante sintetica',sku:'QA49-SKU',activo:true,eliminado:false},
  request={id:2147483604,numeroSolicitud:'QA49-SC'};
const pageData=items=>({items,totalCount:items.length,page:1,pageSize:100,totalPages:items.length?1:0});
const envelope=data=>({success:true,data,message:'',errors:[]});
const rejected={success:false,data:null,message:'QA49 rechazo controlado',errors:[]};
const draft={id:missing,numeroOrden:'QA49-ORDEN',estado:'Borrador',proveedorId:provider.id,
  proveedorNombre:provider.nombre,solicitudCompraId:request.id,moneda:'HNL',condicionesCompra:'QA49',
  observaciones:'QA49 borrador controlado',fechaEsperadaUtc:null,
  detalles:[{id:2147483605,productoId:product.id,productoVarianteId:variant.id,cantidadOrdenada:2,
    precioUnitario:100,descuento:5,impuesto:10,subtotal:200,total:205,observacion:'QA49 linea'}],
  subtotal:200,descuento:5,impuesto:10,total:205};
function validatePayload(body,edit){
  assert(body&&body.proveedorId===provider.id&&body.solicitudCompraId===request.id&&body.moneda==='HNL');
  assert(Array.isArray(body.detalles)&&body.detalles.length===1);
  const d=body.detalles[0];
  assert(d.productoId===product.id&&d.productoVarianteId===variant.id&&d.cantidadOrdenada===(edit?3:2)&&
    d.precioUnitario===100&&d.descuento===5&&d.impuesto===10);
}
if(process.argv[2]==='--self-test'){
  const good={proveedorId:provider.id,solicitudCompraId:request.id,moneda:'HNL',detalles:[{...draft.detalles[0]}]};
  validatePayload(good,false);
  validatePayload({...good,detalles:[{...good.detalles[0],cantidadOrdenada:3}]},true);
  assert.throws(()=>validatePayload({...good,proveedorId:1},false));
  assert.throws(()=>validatePayload({...good,detalles:[]},false));
  assert.throws(()=>validatePayload(good,true));
  console.log('QA49_CONTRACT_SELF_TEST=PASS');process.exit(0);
}
assert(env.CI==='true'&&env.GITHUB_REPOSITORY==='solqaryn/Solqaryn'&&env.GITHUB_REF==='refs/heads/qa'&&
  env.GITHUB_EVENT_NAME==='push'&&env.GITHUB_RUN_ATTEMPT==='1'&&env.GITHUB_WORKFLOW==='QA - Lote 49 editores LIVE');
assert(env.QA_LIVE_USERNAME&&env.QA_LIVE_PASSWORD&&/^[1-9]\d{0,9}$/.test(env.QA_LIVE_TENANT||'')&&Number(env.QA_LIVE_TENANT)<=2147483647);
const tenant=env.QA_LIVE_TENANT,pair=JSON.parse(readFileSync(resolve(env.RUNNER_TEMP,'qa49-identity.json'),'utf8'));
assert(pair.head===env.GITHUB_SHA&&pair.front===pair.head&&/^[a-f0-9]{40}$/.test(pair.back));
const require=createRequire(resolve('frontend/package.json'));
const {chromium}=require('playwright');
const {expect:baseExpect}=require('@playwright/test');
const expect=baseExpect.configure({timeout:30000});
const evidence={head:pair.head,backend:pair.back,frontend:pair.front,checks:[],createWidths:0,editWidths:0,
  authenticReads:0,authenticDraft:false,populationMode:'browser-fixtures-only',simulatedSaves:0,unexpectedWrites:0,result:'FAIL'};
const mark=name=>{evidence.checks.push(name);console.log('QA49_'+name+'=PASS');};
const isApi=(r,p,m='GET')=>{const u=new URL(r.url());return u.origin===base&&u.pathname===p&&r.request().method()===m;};
const qa=(r,status=200)=>assert(r.status()===status&&r.headers()['x-solqaryn-environment']==='QA');
const loginUrl=u=>u.origin===base&&u.pathname==='/login';
const viewports=[{width:320,height:568},{width:360,height:800},{width:375,height:812},{width:390,height:844},
  {width:412,height:915},{width:414,height:896},{width:430,height:932},{width:480,height:960},
  {width:768,height:1024},{width:1024,height:768},{width:1280,height:800},{width:1440,height:900},
  {width:1920,height:1080},{width:2048,height:1152},{width:2400,height:1350},{width:2560,height:1440}];
let stage='launch',simulation=false,detailState='Borrador',catalogProbe=0,variantProbe=0,expectedSave=null,loginPosts=0;
const keys=[];
const browser=await chromium.launch({headless:true});
try{
  const ctx=await browser.newContext({viewport:viewports[3],serviceWorkers:'block',acceptDownloads:false});
  await ctx.route('**/*',async route=>{
    const r=route.request(),u=new URL(r.url()),m=r.method();
    if(u.origin===base&&m==='GET'){
      if(!simulation&&catalogProbe===1&&u.pathname==='/api/productos'&&u.searchParams.get('pageSize')==='100'){
        catalogProbe=2;await route.fulfill({status:503,json:rejected});return;
      }
      if(simulation){
        const values={
          '/api/proveedores/activos':envelope([provider]),
          '/api/solicitudes-compra':envelope(pageData([request])),
          '/api/productos':envelope(pageData([product])),
          ['/api/productos/'+product.id+'/variantes']:envelope([variant]),
          [endpoint+'/'+missing]:envelope({...draft,estado:detailState})
        };
        if(Object.hasOwn(values,u.pathname)){
          const h=await r.allHeaders();
          assert(h.authorization?.startsWith('Bearer ')&&h['x-empresa-id']===tenant);
          if(u.pathname==='/api/productos/'+product.id+'/variantes'&&variantProbe===1){
            variantProbe=2;await route.fulfill({status:200,json:rejected});return;
          }
          await route.fulfill({status:200,json:values[u.pathname]});return;
        }
      }
    }
    if(['GET','HEAD','OPTIONS'].includes(m)){await route.continue();return;}
    if(m==='POST'&&u.origin===base&&['/api/auth/login','/api/auth/renovar'].includes(u.pathname)){
      if(u.pathname==='/api/auth/login')loginPosts++;
      await route.continue();return;
    }
    if(simulation&&expectedSave&&u.origin===base&&m===expectedSave.method&&u.pathname===expectedSave.path){
      const s=expectedSave;expectedSave=null;
      const h=await r.allHeaders();
      assert(h.authorization?.startsWith('Bearer ')&&h['x-empresa-id']===tenant);
      validatePayload(r.postDataJSON(),m==='PUT');
      if(m==='POST'){assert(h['idempotency-key']);keys.push(h['idempotency-key']);}
      evidence.simulatedSaves++;await s.gate;await route.fulfill({status:200,json:rejected});return;
    }
    evidence.unexpectedWrites++;await route.abort();
  });
  const page=await ctx.newPage();page.setDefaultTimeout(45000);
  const login=page.locator('app-login form[aria-labelledby="login-title"]');
  const path='/ordenes-compra',createPath=path+'/nueva',editPath=path+'/'+missing+'/editar';
  stage='anonymous';
  qa(await ctx.request.get(base+endpoint+'?page=1&pageSize=10',{maxRedirects:0}),401);
  await page.goto(base+createPath,{waitUntil:'domcontentloaded'});await page.waitForURL(loginUrl);await expect(login).toBeVisible();mark('ANONYMOUS');
  stage='login';
  await login.locator('input[autocomplete="username"]').fill(env.QA_LIVE_USERNAME);
  await login.locator('input[autocomplete="current-password"]').fill(env.QA_LIVE_PASSWORD);
  const [authenticated]=await Promise.all([page.waitForResponse(r=>isApi(r,'/api/auth/login','POST')),login.locator('button[type="submit"]').click()]);
  qa(authenticated);const auth=await authenticated.json();
  assert(auth.success===true&&typeof auth.data?.token==='string'&&auth.data.token.trim()&&Date.parse(auth.data.expiraEn)>Date.now());
  const enterprise=page.locator('#empresa-id');await expect(enterprise).toBeVisible();await enterprise.fill(tenant);
  const [membership,grants]=await Promise.all([page.waitForResponse(r=>isApi(r,'/api/tenant-context/'+tenant),{timeout:90000}),
    page.waitForResponse(r=>isApi(r,'/api/permisos/mis-permisos/empresa/'+tenant),{timeout:90000}),
    page.getByRole('button',{name:'Entrar a la empresa',exact:true}).click()]);
  qa(membership);qa(grants);const m=await membership.json(),g=await grants.json();
  assert(m.success===true&&String(m.data?.empresaId)===tenant&&(await membership.request().allHeaders()).authorization?.startsWith('Bearer '));
  assert(g.success===true&&typeof g.data?.esAdministrador==='boolean'&&Array.isArray(g.data?.permisos));
  const gh=await grants.request().allHeaders();assert(gh.authorization?.startsWith('Bearer ')&&gh['x-empresa-id']===tenant);
  assert(['Ver','Crear','Editar'].every(a=>g.data.esAdministrador||g.data.permisos.includes('Compras:'+a)));
  await page.waitForURL(u=>u.origin===base&&u.pathname!=='/login');mark('TENANT_AUTHORITY');
  const headers={Authorization:'Bearer '+auth.data.token,'X-Empresa-Id':tenant,'Cache-Control':'no-cache'};
  async function liveData(r,status=200){
    qa(r,status);const h=await r.request().allHeaders();assert(h.authorization?.startsWith('Bearer ')&&h['x-empresa-id']===tenant);
    evidence.authenticReads++;if(status!==200)return null;
    const j=await r.json();assert(j.success===true);return j.data;
  }
  async function apiRead(p,status=200){
    const r=await ctx.request.get(base+p,{headers,maxRedirects:0,timeout:45000});qa(r,status);evidence.authenticReads++;
    if(status!==200)return null;
    const j=await r.json();assert(j.success===true);return j.data;
  }
  const host=page.locator('app-orden-compra-form'),form=host.locator('form');
  const retry=host.getByRole('button',{name:'Reintentar carga del editor',exact:true});
  const create=host.getByRole('button',{name:'Crear orden',exact:true}),save=host.getByRole('button',{name:'Guardar cambios',exact:true});
  const cancel=host.getByRole('button',{name:'Cancelar',exact:true}),back=host.getByRole('button',{name:'Volver',exact:true});
  const select=name=>host.locator('mat-select[formcontrolname="'+name+'"]');
  const input=name=>host.locator('input[formcontrolname="'+name+'"]');
  async function choose(locator,name){
    await expect(locator).not.toHaveAttribute('aria-disabled','true');
    await locator.locator('.mat-mdc-select-arrow-wrapper').click();
    await page.getByRole('option',{name,exact:true}).click();
    await expect(locator).toHaveAttribute('aria-expanded','false');
  }
  async function bounds(locator){
    await locator.scrollIntoViewIfNeeded();
    await expect.poll(()=>locator.evaluate(el=>{const r=el.getBoundingClientRect();return r.width>0&&r.height>0&&r.left>=-1&&r.right<=innerWidth+1;})).toBe(true);
  }
  async function responsive(which,button){
    for(const v of viewports){
      stage=which+'-'+v.width;await page.setViewportSize(v);
      await expect(form).toBeVisible();await bounds(host.locator('.line-card').first());await bounds(host.locator('aside.totals'));await bounds(button);
      await expect.poll(()=>page.evaluate(()=>Math.max(document.documentElement.scrollWidth,document.body.scrollWidth)-document.documentElement.clientWidth)).toBeLessThanOrEqual(2);
      evidence[which+'Widths']++;
    }
    await page.setViewportSize(viewports[4]);
  }
  stage='authentic-catalog-recovery';await page.goto(base+'/dashboard');catalogProbe=1;
  await page.goto(base+createPath);
  await expect(retry).toBeVisible();await expect(form).toHaveCount(0);assert(catalogProbe===2);
  const [prod,sup,req]=await Promise.all([
    page.waitForResponse(r=>isApi(r,'/api/productos')&&new URL(r.url()).searchParams.get('pageSize')==='100'),
    page.waitForResponse(r=>isApi(r,'/api/proveedores/activos')),
    page.waitForResponse(r=>isApi(r,'/api/solicitudes-compra')&&new URL(r.url()).searchParams.get('estado')==='Aprobada'),
    retry.click()
  ]);
  assert(Array.isArray((await liveData(prod)).items)&&Array.isArray(await liveData(sup))&&Array.isArray((await liveData(req)).items));
  await expect(form).toBeVisible();await expect(retry).toHaveCount(0);await expect(host.getByRole('heading',{name:'Nueva orden de compra',exact:true})).toBeVisible();
  await cancel.click();await page.waitForURL(u=>u.origin===base&&u.pathname===path);mark('AUTHENTIC_CATALOG_RECOVERY');
  stage='missing-detail';
  await apiRead(endpoint+'/'+missing,404);
  const [missingResponse]=await Promise.all([page.waitForResponse(r=>isApi(r,endpoint+'/'+missing)),page.goto(base+editPath)]);
  await liveData(missingResponse,404);await expect(retry).toBeVisible();await expect(form).toHaveCount(0);await expect(save).toHaveCount(0);
  await page.goto(base+path+'/abc/editar');await expect(host.getByRole('alert')).toContainText('El identificador de la orden de compra no es válido.');
  await expect(retry).toHaveCount(0);await expect(form).toHaveCount(0);mark('REAL_404_INVALID_ID');
  stage='authentic-population';
  const drafts=await apiRead(endpoint+'?page=1&pageSize=10&estado=Borrador');
  assert(Array.isArray(drafts.items)&&Number.isSafeInteger(drafts.totalCount)&&drafts.totalCount>=drafts.items.length);
  if(drafts.items.length){
    const id=drafts.items[0].id;assert(Number.isSafeInteger(id)&&id>0&&id!==missing);
    const detail=await apiRead(endpoint+'/'+id);assert(detail.id===id&&['Borrador',1].includes(detail.estado)&&Array.isArray(detail.detalles)&&detail.detalles.length>0);
    const [loaded]=await Promise.all([page.waitForResponse(r=>isApi(r,endpoint+'/'+id)),page.goto(base+path+'/'+id+'/editar')]);
    assert((await liveData(loaded)).id===id);await expect(form).toBeVisible();await expect(input('moneda')).toHaveValue(detail.moneda);
    await expect(host.locator('.line-card')).toHaveCount(detail.detalles.length);
    await cancel.click();await page.waitForURL(u=>u.origin===base&&u.pathname===path);evidence.authenticDraft=true;evidence.populationMode='authentic-draft-plus-browser-fixtures';
  }
  mark('AUTHENTIC_POPULATION_INVENTORY');
  // All subsequent positive/rejected saves use browser-controlled inputs and responses;
  // no mock request reaches the QA business API and no record is inserted/updated.
  simulation=true;variantProbe=1;stage='fixture-create';
  await page.goto(base+createPath);await expect(form).toBeVisible();
  await create.click();await expect(host.getByRole('alert')).toContainText('Revise los campos obligatorios');
  assert.equal(evidence.simulatedSaves,0);
  await choose(select('proveedorId'),provider.nombre);await choose(select('solicitudCompraId'),request.numeroSolicitud);
  await choose(select('productoId'),product.nombre);
  const retryVariant=host.getByRole('button',{name:'Reintentar variantes de línea 1',exact:true});
  await expect(retryVariant).toBeVisible();await expect(create).toBeDisabled();await expect(select('productoVarianteId')).toHaveAttribute('aria-disabled','true');
  assert.equal(variantProbe,2);await retryVariant.click();await expect(retryVariant).toHaveCount(0);
  await choose(select('productoVarianteId'),variant.etiqueta);
  await input('cantidadOrdenada').fill('2');await input('precioUnitario').fill('100');await input('descuento').fill('5');await input('impuesto').fill('10');
  await expect(host.locator('aside.totals .grand strong')).toHaveText('205.00');
  await host.getByRole('button',{name:'Agregar línea',exact:true}).click();await expect(host.locator('.line-card')).toHaveCount(2);
  await host.getByRole('button',{name:'Eliminar línea 2',exact:true}).click();await expect(host.locator('.line-card')).toHaveCount(1);
  await expect(host.getByRole('button',{name:'Eliminar línea 1',exact:true})).toBeDisabled();
  await input('moneda').fill('US');await create.click();await expect(host.getByRole('alert')).toContainText('Revise los campos obligatorios');
  assert.equal(evidence.simulatedSaves,0);await input('moneda').fill('HNL');mark('CREATE_VALIDATION_VARIANTS_TOTALS');
  await responsive('create',create);mark('CREATE_RESPONSIVE');
  async function hold(button,method,p){
    let release;const gate=new Promise(resolve=>{release=resolve;});
    const before=evidence.simulatedSaves;expectedSave={method,path:p,gate};
    try{
      await button.click();await expect(form).toHaveAttribute('aria-busy','true');
      await expect(form.locator('fieldset')).toHaveAttribute('inert','');
      await expect(form.locator('section.lines')).toHaveAttribute('inert','');
      await expect(button).toBeDisabled();await expect(back).toBeDisabled();await expect(cancel).toBeDisabled();
      await expect.poll(()=>evidence.simulatedSaves).toBe(before+1);assert(expectedSave===null);
    }finally{release();}
    await expect(host.getByRole('alert')).toContainText(rejected.message);
    await expect(form).toHaveAttribute('aria-busy','false');
    await expect(form.locator('fieldset')).not.toHaveAttribute('inert','');
    await expect(form.locator('section.lines')).not.toHaveAttribute('inert','');
    await expect(button).toBeEnabled();await expect(back).toBeEnabled();await expect(cancel).toBeEnabled();
  }
  stage='create-save-recovery';await hold(create,'POST',endpoint);await hold(create,'POST',endpoint);
  assert(keys.length===2&&keys[0]===keys[1]);await expect(input('cantidadOrdenada')).toHaveValue('2');
  await expect(select('productoVarianteId')).toContainText(variant.etiqueta);mark('CREATE_PENDING_REJECTION_IDEMPOTENCY');
  await cancel.click();await page.waitForURL(u=>u.origin===base&&u.pathname===path);
  stage='fixture-edit';await page.goto(base+editPath);await expect(host.getByRole('heading',{name:'Editar orden de compra',exact:true})).toBeVisible();
  await expect(select('productoVarianteId')).toContainText(variant.etiqueta);
  await expect(input('cantidadOrdenada')).toHaveValue('2');await expect(host.locator('aside.totals .grand strong')).toHaveText('205.00');
  await input('cantidadOrdenada').fill('3');await expect(host.locator('aside.totals .grand strong')).toHaveText('305.00');mark('EDIT_HYDRATION_TOTALS');
  await responsive('edit',save);mark('EDIT_RESPONSIVE');
  stage='edit-save-recovery';await hold(save,'PUT',endpoint+'/'+missing);await expect(input('cantidadOrdenada')).toHaveValue('3');mark('EDIT_PENDING_REJECTION');
  await cancel.click();await page.waitForURL(u=>u.origin===base&&u.pathname===path);
  stage='non-draft';detailState='Aprobada';await page.goto(base+editPath);
  await expect(host.getByRole('alert')).toContainText('Solo las órdenes en borrador pueden editarse.');
  await expect(form).toHaveCount(0);await expect(save).toHaveCount(0);mark('NON_DRAFT_DENIED');
  simulation=false;await apiRead(endpoint+'/'+missing,404);mark('NO_BUSINESS_WRITES');
  stage='logout';await page.getByRole('button',{name:'Cerrar sesión',exact:true}).click();await page.waitForURL(loginUrl);await expect(login).toBeVisible();mark('LOGOUT');
  assert(evidence.unexpectedWrites===0&&evidence.simulatedSaves===3&&evidence.createWidths===16&&evidence.editWidths===16&&loginPosts===1&&evidence.authenticReads>=7);
  evidence.result='PASS';await ctx.close();
}catch{evidence.failureStage=stage;console.error('QA49_FAILURE_STAGE='+stage);process.exitCode=1;}
finally{await browser.close();writeFileSync(resolve(env.RUNNER_TEMP,'qa49-evidence.json'),JSON.stringify(evidence)+'\n');}
