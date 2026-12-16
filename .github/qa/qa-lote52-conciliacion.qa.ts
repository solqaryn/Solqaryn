import { test, expect, request as apiRequest } from '@playwright/test';
import type { APIRequestContext, APIResponse, Page, Response } from '@playwright/test';
import type { RouteFixtureManifest } from './qa-route-fixtures';

// Supplier document forms, real local fixtures only. All fixture writes are against the disposable
// MySQL/API runner; no synthetic auth, no writes to deployed business data.
const apiOrigin='http://127.0.0.1:5005';
const frontendOrigin='http://127.0.0.1:4200';
if(process.env.CI!=='true'||process.env.GITHUB_REPOSITORY!=='solqaryn/Solqaryn'||
   process.env.GITHUB_REF!=='refs/heads/qa'||process.env.E2E_TENANT_ID!=='1'||
   process.env.PHASE7_API_URL!==apiOrigin||process.env.PLAYWRIGHT_TEST_BASE_URL!==frontendOrigin||
   !/^Server=127\.0\.0\.1;Port=3306;Database=solqaryn_qa_route_audit;User=root;Password=[^;]+;SslMode=Required;$/.test(process.env.ConnectionStrings__DefaultConnection||'')){
  throw Error('QA residual requires the isolated runner');
}
type Envelope<T>={success:boolean;data:T};
function local(u:URL){return u.protocol==='http:'&&['127.0.0.1','localhost'].includes(u.hostname)&&u.port==='5005'&&!u.username&&!u.password;}
function password(){const p=process.env.PHASE7_ADMIN_PASSWORD;if(!p)throw Error('Missing disposable password');return p;}
async function data<T>(r:APIResponse|Response,stage:string):Promise<T>{
  expect(r.ok(),stage+' HTTP '+r.status()).toBe(true);
  const j=await r.json() as Envelope<T>;
  expect(j.success,stage+' envelope').toBe(true);
  expect(j.data,stage+' data').not.toBeNull();
  expect(j.data).not.toBeUndefined();
  return j.data;
}
async function actors<T>(fn:(a:APIRequestContext,b:APIRequestContext)=>Promise<T>):Promise<T>{
  const login=await apiRequest.newContext({baseURL:apiOrigin});
  const contexts:APIRequestContext[]=[];
  try{
    const auth=await data<{token:string}>(await login.post('/auth/login',{data:{nombreUsuario:process.env.PHASE7_ADMIN_USERNAME,password:password()},maxRedirects:0}),'local login');
    expect(auth.token).toBeTruthy();
    for(const tenant of [1,2]){
      const ctx=await apiRequest.newContext({baseURL:apiOrigin,extraHTTPHeaders:{Authorization:'Bearer '+auth.token,'X-Empresa-Id':String(tenant)}});
      contexts.push(ctx);
      const identity=await data<{empresaId:number;esAdministrador:boolean}>(await ctx.get('/tenant-context/'+tenant,{maxRedirects:0}),'tenant');
      expect(identity.empresaId).toBe(tenant);
      expect(identity.esAdministrador).toBe(true);
    }
    return await fn(contexts[0],contexts[1]);
  }finally{
    await Promise.all(contexts.map(x=>x.dispose()));
    await login.dispose();
  }
}
async function browserData<T>(r:Response,stage:string):Promise<T>{
  const h=await r.request().allHeaders();
  expect(h['x-empresa-id'],stage+' tenant').toBe('1');
  expect(h.authorization?.startsWith('Bearer '),stage+' actual authentication').toBe(true);
  return data<T>(r,stage);
}
function trackWrites(page:Page,paths:string[]){
  const found:string[]=[];
  page.on('request',r=>{const u=new URL(r.url());if(local(u)&&paths.some(p=>u.pathname===p||u.pathname.startsWith(p+'/'))&&['POST','PUT','PATCH','DELETE'].includes(r.method()))found.push(r.method()+' '+u.pathname);});
  return found;
}

type Match = { ordenCompraId:number; estado:number; discrepancias:{tipo:number;ordenCompraDetalleId:number;mensaje:string}[] };
function fixture(route:string, pattern:RegExp):number{
  const manifest=JSON.parse(process.env.QA_ROUTE_FIXTURE_MANIFEST||'{}') as RouteFixtureManifest;
  const entry=manifest[route], id=entry&&'url' in entry?Number(pattern.exec(entry.url)?.[1]):NaN;
  if(!Number.isInteger(id)||id<1||id>2147483647)throw Error('Missing exact disposable route fixture');
  return id;
}
const matched=()=>fixture('/ordenes-compra/1/three-way-match', /^\/ordenes-compra\/(\d+)\/three-way-match$/);
const draft=()=>fixture('/ordenes-compra/1/editar', /^\/ordenes-compra\/(\d+)\/editar$/);
const path=(id:number)=>'/conciliacion/ordenes-compra/'+id+'/three-way-match';
async function login(page:Page){
  await page.goto('/login');
  await page.locator('input[formcontrolname="nombreUsuario"]').fill(process.env.PHASE7_ADMIN_USERNAME||'');
  await page.locator('input[formcontrolname="password"]').fill(password());
  await page.locator('button[type="submit"]').click();
  await page.waitForURL(u=>u.pathname==='/dashboard',{timeout:30000});
}
test('QA52 conciliación confirmada y discrepancia real',async({page})=>{
  const a=matched(), b=draft();expect(a).not.toBe(b);
  await login(page);
  const writes=trackWrites(page,['/conciliacion','/ordenes-compra','/recepciones-compra','/facturas-proveedor']);
  for(const [id,estado] of [[a,1],[b,2]]){
    const endpoint=path(id);
    const seen=page.waitForResponse(r=>{const url=new URL(r.url());return local(url)&&url.pathname===endpoint&&r.request().method()==='GET';});
    await page.goto('/ordenes-compra/'+id+'/three-way-match');
    const actual=await browserData<Match>(await seen,'real match');
    expect(actual.ordenCompraId).toBe(id);
    expect(actual.estado).toBe(estado);
    if(estado===1)expect(actual.discrepancias).toEqual([]);
    else expect(actual.discrepancias.some(d=>d.tipo===1&&d.ordenCompraDetalleId>0)).toBe(true);
    await expect(page.locator('app-three-way-match').getByText(estado===1?'Aprobado':'Discrepancia',{exact:true})).toBeVisible();
  }
  expect(writes).toEqual([]);
});
test('QA52 aislamiento entre empresas',async()=>{
  await actors(async(a,b)=>{
    for(const id of [matched(),draft()]){
      expect((await data<Match>(await a.get(path(id),{maxRedirects:0}),'owner')).ordenCompraId).toBe(id);
      expect([403,404]).toContain((await b.get(path(id),{maxRedirects:0})).status());
    }
  });
});
