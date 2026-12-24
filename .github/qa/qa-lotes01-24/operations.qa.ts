import { expect, test, request as apiRequest } from '@playwright/test';
import { randomUUID } from 'node:crypto';
import type { APIRequestContext, Page } from '@playwright/test';
import { QA_CLOSURE_READER, QA_CATALOG_DENIED } from './qa-closure-reader';
const api='http://127.0.0.1:5005', front='http://127.0.0.1:4200';
if(process.env.CI!=='true'||process.env.GITHUB_REPOSITORY!=='solqaryn/Solqaryn'||process.env.GITHUB_REF!=='refs/heads/qa'||process.env.GITHUB_RUN_ATTEMPT!=='1'||process.env.PHASE7_API_URL!==api||process.env.PLAYWRIGHT_TEST_BASE_URL!==front||!/^Server=127[.]0[.]0[.]1;Port=3306;Database=solqaryn_qa_route_audit;User=root;Password=[^;]+;SslMode=Required;$/.test(process.env.ConnectionStrings__DefaultConnection||'')) throw Error('QA local descartable exclusivamente');
const original=process.env.PHASE7_ADMIN_PASSWORD!;
type Profile={id:number;nombreUsuario:string;nombreCompleto:string;fotoPerfilUrl?:string|null;rol:string};
type Kpi={metricKey:string;habilitado:boolean;orden:number;etiquetaVisible?:string|null};
async function data<T>(r:{ok():boolean;status():number;json():Promise<unknown>}):Promise<T>{
  expect(r.ok(),'HTTP '+r.status()).toBe(true);
  const j=await r.json() as {success:boolean;data:T};expect(j.success).toBe(true);expect(j.data).not.toBeNull();return j.data;
}
async function actor(user:string,password=original){
  const login=await apiRequest.newContext({baseURL:api});
  try{
    const auth=await data<{token:string}>(await login.post('/auth/login',{data:{nombreUsuario:user,password},maxRedirects:0}));
    const ctx=await apiRequest.newContext({baseURL:api,extraHTTPHeaders:{Authorization:'Bearer '+auth.token,'X-Empresa-Id':'1'}});
    try{expect((await data<{empresaId:number}>(await ctx.get('/tenant-context/1'))).empresaId).toBe(1);return ctx;}catch(e){await ctx.dispose();throw e;}
  }finally{await login.dispose();}
}
async function profile(ctx:APIRequestContext){return data<Profile>(await ctx.get('/perfil',{maxRedirects:0}));}
async function config(ctx:APIRequestContext):Promise<Kpi[]>{
  const r=await ctx.get('/dashboard/kpis/configuracion',{maxRedirects:0});expect(r.ok()).toBe(true);const k=await r.json() as Kpi[];expect(k).toHaveLength(11);expect(new Set(k.map(x=>x.metricKey)).size).toBe(11);return k;
}
async function login(page:Page,user:string){
  await page.goto('/login');await page.locator('input[formcontrolname="nombreUsuario"]').fill(user);
  await page.locator('input[formcontrolname="password"]').fill(original);await page.locator('button[type="submit"]').click();
  await page.waitForURL(u=>u.pathname==='/dashboard',{timeout:30000});
}
function matchesLocalResponse(url:string,actualMethod:string,path:string,method:string):boolean{
  const u=new URL(url);
  return actualMethod===method&&u.protocol==='http:'&&['127.0.0.1','localhost'].includes(u.hostname)&&
    u.port==='5005'&&!u.username&&!u.password&&!u.search&&u.pathname===path;
}
for(const host of ['127.0.0.1','localhost']){
  if(!matchesLocalResponse('http://'+host+':5005/perfil','PUT','/perfil','PUT')) throw Error('QA local response contract');
}
for(const url of ['https://localhost:5005/perfil','http://localhost:5006/perfil','http://localhost:5005/perfil/foto','http://example.invalid:5005/perfil','http://localhost:5005/perfil?extra=1']){
  if(matchesLocalResponse(url,'PUT','/perfil','PUT')) throw Error('Unexpected QA response identity');
}
if(matchesLocalResponse('http://localhost:5005/perfil','GET','/perfil','PUT')) throw Error('Unexpected QA response method');
function reply(page:Page,path:string,method:string){
  return page.waitForResponse(r=>matchesLocalResponse(r.url(),r.request().method(),path,method),{timeout:45000});
}
test('perfil escrituras reales y acceso independiente',async({page})=>{
  test.setTimeout(240000);
  const own=await actor(QA_CLOSURE_READER),admin=await actor('e2e_admin');
  try{
    const before=await profile(own),other=await profile(admin);
    expect(before.id).not.toBe(other.id);
    const alias='qa_perfil_'+randomUUID().replace(/-/g,'').slice(0,18),name='QA perfil descartable '+randomUUID().slice(0,8);
    expect((await own.put('/perfil',{data:{nombreUsuario:other.nombreUsuario,nombreCompleto:name},maxRedirects:0})).status()).toBe(400);
    expect(await profile(own)).toEqual(before);
    await login(page,QA_CLOSURE_READER);await page.goto('/perfil');
    const root=page.locator('app-perfil');await expect(root.locator('.perfil-layout')).toBeVisible();
    await root.locator('input[formcontrolname="nombreUsuario"]').fill(alias);
    await root.locator('input[formcontrolname="nombreCompleto"]').fill(name);
    const [saved]=await Promise.all([reply(page,'/perfil','PUT'),root.getByRole('button',{name:'Guardar cambios'}).click()]);
    expect(saved.ok(),'Perfil HTTP '+saved.status()).toBe(true);
    await expect(root.getByText('Perfil actualizado y verificado correctamente.',{exact:true})).toBeVisible();
    const renamed=await actor(alias);
    try{
      const p=await profile(renamed);expect(p.id).toBe(before.id);expect(p.nombreUsuario).toBe(alias);expect(p.nombreCompleto).toBe(name);expect(p.rol).toBe(before.rol);
      expect(await profile(admin)).toEqual(other);
      const invalid=await renamed.put('/perfil/foto',{multipart:{Foto:{name:'invalid.png',mimeType:'image/png',buffer:Buffer.from('invalid')}}});
      expect(invalid.status()).toBe(400);expect((await profile(renamed)).fotoPerfilUrl??null).toBe(before.fotoPerfilUrl??null);
      if(process.env.QA_PROFILE_PROVIDER==='available'){
        expect(before.fotoPerfilUrl??null).toBeNull();
        try{
          const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+XhZ8AAAAASUVORK5CYII=','base64');
          const uploaded=await data<Profile>(await renamed.put('/perfil/foto',{multipart:{Foto:{name:'qa.png',mimeType:'image/png',buffer:png}}}));
          expect(typeof uploaded.fotoPerfilUrl==='string'&&uploaded.fotoPerfilUrl.startsWith('https://')).toBe(true);
          expect((await profile(renamed)).fotoPerfilUrl).toBe(uploaded.fotoPerfilUrl);
        }finally{
          const deleted=await data<Profile>(await renamed.delete('/perfil/foto'));
          expect(deleted.fotoPerfilUrl??null).toBeNull();expect((await profile(renamed)).fotoPerfilUrl??null).toBeNull();
        }
        console.log('QA_LOTE23_PHOTO_HTTP_AND_DB=PASS');
      }else console.log('QA_LOTE23_PHOTO_HTTP_POSITIVE=NOT_RUN_MISSING_QA_BINDING');
      const next='Aa1!'+randomUUID();
      const currentInput=root.locator('input[formcontrolname="passwordActual"]');
      await currentInput.fill(original);await root.locator('input[formcontrolname="passwordNueva"]').fill(next);await root.locator('input[formcontrolname="passwordConfirmacion"]').fill(next);
      const [changed]=await Promise.all([reply(page,'/perfil/password','PUT'),root.locator('.password-card button[type="submit"]').click()]);
      expect(changed.ok(),'Password HTTP '+changed.status()).toBe(true);await expect(root.getByText('Contraseña actualizada correctamente.',{exact:true})).toBeVisible();
      const reopened=await actor(alias,next);
      try{expect((await profile(reopened)).id).toBe(before.id);}finally{await reopened.dispose();}
      const old=await apiRequest.newContext({baseURL:api});
      try{expect((await old.post('/auth/login',{data:{nombreUsuario:alias,password:original},maxRedirects:0})).status()).toBe(401);}finally{await old.dispose();}
      console.log('QA_LOTE23_PROFILE_PASSWORD_PERSISTENCE=PASS identity=PASS independent_login=PASS invalid_photo=PASS');
    }finally{await renamed.dispose();}
  }finally{await own.dispose();await admin.dispose();}
});
test('dashboard preferencias persistidas y aislamiento',async({page})=>{
  test.setTimeout(180000);
  const admin=await actor('e2e_admin'),reader=await actor(QA_CATALOG_DENIED);
  try{
    const initial=await config(admin),foreign=await config(reader);
    const anon=await apiRequest.newContext({baseURL:api});try{expect((await anon.put('/dashboard/kpis/configuracion',{data:initial})).status()).toBe(401);}finally{await anon.dispose();}
    expect((await admin.put('/dashboard/kpis/configuracion',{data:[initial[0],initial[0]],maxRedirects:0})).status()).toBe(400);
    expect(await config(admin)).toEqual(initial);
    await login(page,'e2e_admin');await page.goto('/dashboard');
    const settings=page.locator('.dashboard-settings');await expect(settings).toBeVisible();await settings.locator('summary').click();
    const items=settings.locator('.setting-item');await expect(items).toHaveCount(11);
    const first=items.first().locator('input[type="checkbox"]');await expect(first).toBeEnabled();
    const guardado=reply(page,'/dashboard/kpis/configuracion','PUT');await first.click();await page.locator('app-alert-dialog').getByRole('button',{name:'Guardar cambios',exact:true}).click();const save=await guardado;expect(save.ok(),'KPI HTTP '+save.status()).toBe(true);
    await expect(settings.getByText('Configuración guardada y verificada.',{exact:true})).toBeVisible();
    let persisted=await config(admin);
    expect(persisted.find(x=>x.metricKey===initial[0].metricKey)?.habilitado).toBe(!initial[0].habilitado);
    expect(await config(reader)).toEqual(foreign);
    const ordenado=reply(page,'/dashboard/kpis/configuracion','PUT');await items.first().getByRole('button',{name:'Bajar indicador'}).click();await page.locator('app-alert-dialog').getByRole('button',{name:'Guardar cambios',exact:true}).click();const reorder=await ordenado;expect(reorder.ok(),'KPI order HTTP '+reorder.status()).toBe(true);
    await expect(settings.getByText('Configuración guardada y verificada.',{exact:true})).toBeVisible();
    persisted=await config(admin);expect(persisted[0].metricKey).toBe(initial[1].metricKey);
    expect(await config(reader)).toEqual(foreign);
    await page.reload();await expect(settings).toBeVisible();await settings.locator('summary').click();await expect(items).toHaveCount(11);
    expect(await config(admin)).toEqual(persisted);
    await expect(items.nth(1).locator('input[type="checkbox"]')).toBeChecked({checked:!initial[0].habilitado});
    console.log('QA_LOTE24_DASHBOARD_PREFERENCES=PASS visibility=PASS order=PASS reload=PASS ownership=PASS invalid=PASS anonymous=PASS');
  }finally{await admin.dispose();await reader.dispose();}
});
