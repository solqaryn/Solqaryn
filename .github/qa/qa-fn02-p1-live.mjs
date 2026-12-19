import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { readFileSync, writeFileSync } from 'node:fs';
import assert from 'node:assert/strict';
const env=process.env,base='https://solqarynqa-nu.vercel.app',endpoint='/api/ventas',missing=2147483647;
assert(env.CI==='true'&&env.GITHUB_REPOSITORY==='solqaryn/Solqaryn'&&env.GITHUB_REF==='refs/heads/qa'&&env.GITHUB_EVENT_NAME==='push'&&env.GITHUB_RUN_ATTEMPT==='1'&&env.GITHUB_WORKFLOW==='QA-FN-02 P1 - Validación conjunta en QA desplegado');
assert(env.QA_LIVE_USERNAME&&env.QA_LIVE_PASSWORD&&/^[1-9]\d{0,9}$/.test(env.QA_LIVE_TENANT||''));
const tenant=env.QA_LIVE_TENANT,pair=JSON.parse(readFileSync(resolve(env.RUNNER_TEMP,'qa-fn02-p1-identity.json'),'utf8'));
assert(pair.head===env.QA_FN02_APP_SHA&&pair.front===pair.head&&pair.back===pair.head&&/^[a-f0-9]{40}$/.test(pair.back));
const require=createRequire(resolve('frontend/package.json'));
const {chromium}=require('playwright'),{expect:baseExpect}=require('@playwright/test');
const expect=baseExpect.configure({timeout:20000});
const evidence={head:pair.head,backend:pair.back,frontend:pair.front,checks:[],authenticReads:0,simulatedSaves:0,unexpectedWrites:0,result:'FAIL'};
const mark=n=>{evidence.checks.push(n);console.log('QA_FN02_P1_'+n+'=PASS');};
const isApi=(r,p,m='GET')=>{const u=new URL(r.url());return u.origin===base&&u.pathname===p&&r.request().method()===m;};
const qa=(r,status=200)=>assert(r.status()===status&&r.headers()['x-solqaryn-environment']==='QA');
const loginUrl=u=>u.origin===base&&u.pathname==='/login';


let stage='launch', closing=false, permisoPendiente=null, terminarEspera=()=>{};
const browser=await chromium.launch({headless:true});
try{
 const ctx=await browser.newContext({viewport:{width:1440,height:900},serviceWorkers:'block',acceptDownloads:false});
 await ctx.route('**/*',async route=>{
  const r=route.request(),u=new URL(r.url()),method=r.method();
  try{
    if(method==='GET'&&u.origin===base&&u.pathname==='/api/permisos/mis-permisos/empresa/'+tenant&&permisoPendiente){
      const hold=permisoPendiente; permisoPendiente=null;
      hold.start();
      await hold.gate;
    }
    if(closing)return;
    if(['GET','HEAD','OPTIONS'].includes(method)||(method==='POST'&&u.origin===base&&['/api/auth/login','/api/auth/renovar'].includes(u.pathname))){await route.continue();return;}
    evidence.unexpectedWrites++;await route.abort();
  }catch(error){if(!closing)throw error;}
 });
 const page=await ctx.newPage();page.setDefaultTimeout(30000);
 const login=page.locator('app-login form[aria-labelledby="login-title"]');
 const path='/ventas',createPath=path+'/nueva',editPath=path+'/'+missing+'/editar';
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
  for (const permiso of ['Ventas:Ver','Ventas:Crear','Productos:Ver','Marcas:Ver','Facturacion:Ver']) assert(g.data.esAdministrador||g.data.permisos.includes(permiso),'Permiso faltante en usuario QA: '+permiso);
  await page.waitForURL(u=>u.origin===base&&u.pathname!=='/login');mark('TENANT_AUTHORITY');
  const headers={Authorization:'Bearer '+auth.data.token,'X-Empresa-Id':tenant,'Cache-Control':'no-cache'};

  const read=async(path,status=200)=>{
    const r=await ctx.request.get(base+path,{headers,maxRedirects:0,timeout:40000});qa(r,status);
    evidence.authenticReads++;
    if(status!==200)return null;
    const j=await r.json();assert(j.success===true);return j.data;
  };
  stage='runtime-defensive-check';
  const before=await read('/api/ventas?page=1&pageSize=10');
  // Bypass only the empty-line validator using an existing sellable QA product.
  // An absent payment method is an independent barrier to all persistence.
  const catalog=await read('/api/productos?page=1&pageSize=10&activo=true&tipoInventario=MercaderiaVenta');
  const product=catalog?.items?.find(item=>Number.isSafeInteger(item?.id)&&item.id>0&&item.activo===true);
  assert(product,'La empresa de prueba no tiene un producto de venta activo');
  const metodoPago='QA_FN02_INEXISTENTE_'+crypto.randomUUID();
  const datos={clienteNombre:'Cliente final',metodoPago,detalles:[{productoId:product.id,cantidad:1,precioUnitario:1}]};
  const check=await ctx.request.post(base+'/api/ventas',{headers,data:{...datos,estadoPago:'Pendiente'},maxRedirects:0});
  assert([400,422].includes(check.status())&&check.headers()['x-solqaryn-environment']==='QA','No se pudo demostrar la barrera del método de pago');
  assert(JSON.stringify(await check.json()).includes('no existe en el catálogo'),'No se acreditó el rechazo previo a toda escritura');
  const invalid=await ctx.request.post(base+'/api/ventas',{headers,data:{...datos,estadoPago:'Pagado'},maxRedirects:0});
  assert([400,422].includes(invalid.status()),'Venta inválida no rechazada');
  assert(invalid.headers()['x-solqaryn-environment']==='QA','Respuesta no pertenece a QA');
  const message=await invalid.json();
  assert(JSON.stringify(message).includes('El estado de pago no se edita en el borrador'),'No consta la nueva validación de estado');
  const after=await read('/api/ventas?page=1&pageSize=10');
  assert.equal(after.totalCount,before.totalCount);
  assert(Array.isArray(await read('/api/cuentas-por-cobrar')));
  mark('COBRO_REGLA_LIVE_SIN_ESCRITURAS');
  stage='navegar';
  await page.goto(base+'/marcas',{waitUntil:'domcontentloaded'});
  const nav=page.getByRole('navigation',{name:'Navegación principal'});
  await expect(nav.getByRole('link',{name:'Marcas',exact:true})).toBeVisible();
  const currentUser=await page.evaluate(()=>localStorage.getItem('solqaryn_user'));
  // Plant a stale browser preference only, never a record in the QA database.
  await page.evaluate(({tenant,userId,nombre})=>{
    sessionStorage.setItem('solqaryn.navigation.v2.'+tenant+'.'+userId+'.productos',JSON.stringify({marcaId:2147483647,search:'QA_FN02_NO_HEREDAR',page:2}));
    sessionStorage.setItem('solqaryn.navigation.v1.'+encodeURIComponent((nombre||'').toLowerCase())+'.productos',JSON.stringify({marcaId:2147483647}));
  },{tenant,userId:m.data.usuarioId,nombre:currentUser});
  let startPermission,releasePermission;
  const permissionStarted=new Promise(r=>{startPermission=r;});
  const gate=new Promise(r=>{releasePermission=r;});
  permisoPendiente={start:startPermission,gate};
  terminarEspera=releasePermission;
  async function verifyProductLoad(click){
    const loaded=Promise.all(['/api/productos','/api/marcas','/api/colores','/api/tallas','/api/categorias'].map(path=>
      page.waitForResponse(r=>isApi(r,path),{timeout:45000})));
    await click();
    const all=await loaded;
    all.forEach(r=>qa(r));
    const list=all[0], url=new URL(list.url());
    assert.equal(url.searchParams.get('page'),'1');
    for(const f of ['search','marcaId','modeloId','categoriaId','colorId','tallaId','activo','agotado'])assert(!url.searchParams.has(f),'Filtro heredado: '+f);
    for(const r of all)assert((await r.json()).success===true);
    await expect(page.getByRole('heading',{name:'Productos',exact:true})).toBeVisible();
    await expect(page.getByText('No fue posible cargar los filtros de productos')).toHaveCount(0);
    await expect(page.getByText('No fue posible cargar los productos')).toHaveCount(0);
    evidence.authenticReads+=all.length;
  }
  await verifyProductLoad(async()=>{
    await nav.getByRole('link',{name:'Productos',exact:true}).click();
    await Promise.race([permissionStarted,new Promise((_,reject)=>setTimeout(()=>reject(Error('La ruta no revalidó permisos')),15000))]);
    try {
      await expect(nav.getByRole('link',{name:'Productos',exact:true})).toBeVisible();
      await expect(nav.getByRole('link',{name:'Marcas',exact:true})).toBeVisible();
    } finally { releasePermission(); }
  });
  await expect(nav.getByRole('link',{name:'Productos',exact:true})).toHaveAttribute('aria-current','page');
  mark('MENU_ESCRITORIO_ESTABLE');
  await nav.getByRole('link',{name:'Marcas',exact:true}).click();
  await expect(page.getByRole('heading',{name:'Marcas',exact:true})).toBeVisible();
  await page.setViewportSize({width:390,height:844});
  await page.getByRole('button',{name:'Abrir menú principal'}).click();
  await verifyProductLoad(()=>nav.getByRole('link',{name:'Productos',exact:true}).click());
  await page.getByRole('button',{name:'Abrir menú principal'}).click();
  await expect(nav.getByRole('link',{name:'Productos',exact:true})).toHaveAttribute('aria-current','page');
  mark('MENU_MOVIL_Y_FILTROS');
  assert.equal(evidence.unexpectedWrites,0);
  evidence.result='PASS';
} catch(error) {
  console.error('QA_FN02_P1_FAILED_STAGE='+stage);
  throw error;
} finally {
  closing=true;
  terminarEspera();
  await browser.close();
  writeFileSync(resolve(env.RUNNER_TEMP,'qa-fn02-p1-evidence.json'),JSON.stringify(evidence,null,2));
}
