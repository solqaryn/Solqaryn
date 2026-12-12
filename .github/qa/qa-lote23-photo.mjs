import {createRequire} from 'node:module';
import {resolve} from 'node:path';
const require=createRequire(resolve('frontend/package.json'));
const {chromium,request}=require('playwright');
const {expect:baseExpect}=require('@playwright/test');
const expect=baseExpect.configure({timeout:30000});
const chunks=[];for await(const chunk of process.stdin)chunks.push(chunk);
const spec=JSON.parse(Buffer.concat(chunks).toString('utf8'));
const origin='https://solqarynqa-nu.vercel.app';
let stage='scope';
function check(ok,label){if(!ok)throw Error('QA_ASSERT:'+label);}
function actor(s,suffix){
  check(new RegExp('^qui'+process.env.GITHUB_RUN_ID+'[a-f0-9]{12}'+suffix+'$').test(s.user)&&Number.isSafeInteger(s.tenant)&&s.tenant>0&&Number.isSafeInteger(s.id)&&Number.isSafeInteger(s.role)&&typeof s.password==='string','isolated fixture');
}
function ownUrl(value){
  if(typeof value!=='string')return false;
  try{const u=new URL(value);return u.protocol==='https:'&&u.hostname==='res.cloudinary.com'&&!u.username&&!u.password&&!u.port&&u.pathname.startsWith('/riyrzmob/image/upload/')&&u.pathname.includes('/solqaryn_qa/solqaryn/perfiles/')&&/\.(?:png|jpe?g|webp)$/i.test(u.pathname);}catch{return false;}
}
function reply(page,method,path){return page.waitForResponse(r=>{const u=new URL(r.url());return u.origin===origin&&u.pathname==='/api'+path&&r.request().method()===method;},{timeout:60000});}
async function envelope(r){check(r.headers()['x-solqaryn-environment']==='QA'&&r.status()===200,'QA HTTP');const j=await r.json();check(j.success===true&&j.data!=null,'envelope');return j.data;}
async function main(){
  check(process.env.CI==='true'&&process.env.GITHUB_REPOSITORY==='solqaryn/Solqaryn'&&process.env.GITHUB_REF==='refs/heads/qa'&&process.env.GITHUB_EVENT_NAME==='push'&&process.env.GITHUB_RUN_ATTEMPT==='1'&&process.env.GITHUB_WORKFLOW==='QA - Cierre residual contabilidad y perfil','QA only');
  actor(spec.a,'A');actor(spec.b,'B');check(spec.a.id!==spec.b.id&&spec.a.tenant!==spec.b.tenant,'distinct actors');
  const raw=String(spec.b.tenant),browser=await chromium.launch({headless:true});
  let ctx,client,anon,other,permit=null,writes=0;
  const isOwn=p=>p.id===spec.b.id&&p.nombreUsuario.toLowerCase()===spec.b.user.toLowerCase();
  async function api(c,method,path,body,status=200){
    const r=await c.fetch(origin+'/api'+path,{method,data:body,maxRedirects:0,maxRetries:0,timeout:45000,failOnStatusCode:false});
    check(r.headers()['x-solqaryn-environment']==='QA'&&r.status()===status,'QA API status '+r.status());
    return status===200?envelope(r):null;
  }
  try{
    ctx=await browser.newContext({viewport:{width:1280,height:900},serviceWorkers:'block'});
    await ctx.route('**/*',async route=>{
      const r=route.request(),u=new URL(r.url()),m=r.method();
      if(['GET','HEAD','OPTIONS'].includes(m)||(u.origin===origin&&m==='POST'&&['/api/auth/login','/api/auth/renovar'].includes(u.pathname)))return route.continue();
      const h=await r.allHeaders();
      if(permit===m&&u.origin===origin&&u.pathname==='/api/perfil/foto'&&h.authorization?.startsWith('Bearer ')&&h['x-empresa-id']===raw){permit=null;writes++;return route.continue();}
      writes+=1000;return route.abort();
    });
    const page=await ctx.newPage();
    page.setDefaultTimeout(30000);page.setDefaultNavigationTimeout(45000);
    anon=await request.newContext({ignoreHTTPSErrors:false});
    stage='anonymous';
    await api(anon,'GET','/perfil',undefined,401);
    await api(anon,'DELETE','/perfil/foto',undefined,401);
    stage='login';
    await page.goto(origin+'/login',{waitUntil:'domcontentloaded'});
    const f=page.locator('app-login form[aria-labelledby="login-title"]');
    await f.locator('input[autocomplete="username"]').fill(spec.b.user);
    await f.locator('input[autocomplete="current-password"]').fill(spec.b.password);
    const [r]=await Promise.all([reply(page,'POST','/auth/login'),f.locator('button[type="submit"]').click()]);
    const a=await envelope(r);
    check(typeof a.token==='string'&&a.nombreUsuario.toLowerCase()===spec.b.user.toLowerCase(),'fixture login');
    stage='membership';
    await page.locator('#empresa-id').fill(raw);
    const [member]=await Promise.all([reply(page,'GET','/tenant-context/'+raw),page.getByRole('button',{name:'Entrar a la empresa',exact:true}).click()]);
    const m=await envelope(member);
    check(m.usuarioId===spec.b.id&&m.empresaId===spec.b.tenant&&m.rolId===spec.b.role&&m.esAdministrador===false,'fixture membership');
    await page.waitForURL(u=>u.origin===origin&&u.pathname!=='/login');
    await expect(page.locator('nav[aria-label="Navegación principal"]')).toBeAttached();
    client=await request.newContext({extraHTTPHeaders:{Authorization:'Bearer '+a.token,'X-Empresa-Id':raw,Accept:'application/json'},ignoreHTTPSErrors:false});
    const otherAuth=await api(anon,'POST','/auth/login',{nombreUsuario:spec.a.user,password:spec.a.password});
    check(otherAuth.nombreUsuario.toLowerCase()===spec.a.user.toLowerCase(),'other actor');
    other=await request.newContext({extraHTTPHeaders:{Authorization:'Bearer '+otherAuth.token,'X-Empresa-Id':String(spec.a.tenant),Accept:'application/json'},ignoreHTTPSErrors:false});
    const otherScope=await api(other,'GET','/tenant-context/'+spec.a.tenant);
    check(otherScope.usuarioId===spec.a.id&&otherScope.empresaId===spec.a.tenant,'other membership');
    const before=await api(client,'GET','/perfil'),beforeOther=await api(other,'GET','/perfil');
    check(isOwn(before)&&!before.fotoPerfilUrl&&beforeOther.id===spec.a.id&&!beforeOther.fotoPerfilUrl,'empty independent profiles');
    stage='profile UI';
    await page.goto(origin+'/perfil',{waitUntil:'domcontentloaded'});
    const card=page.locator('app-perfil .foto-card'),image=card.locator('.avatar-grande img');
    await expect(card).toBeVisible();
    await expect(image).toHaveCount(0);
    async function upload(color){
      const encoded=await page.evaluate(c=>{const canvas=document.createElement('canvas');canvas.width=64;canvas.height=64;const g=canvas.getContext('2d');g.fillStyle=c;g.fillRect(0,0,64,64);return canvas.toDataURL('image/png').split(',')[1];},color);
      await card.locator('input[type="file"]').setInputFiles({name:'qa-synthetic.png',mimeType:'image/png',buffer:Buffer.from(encoded,'base64')});
      await expect(card.getByRole('button',{name:/Guardar foto/})).toBeEnabled();
      permit='PUT';
      const [response]=await Promise.all([reply(page,'PUT','/perfil/foto'),card.getByRole('button',{name:/Guardar foto/}).click()]);
      const p=await envelope(response);
      check(permit===null&&isOwn(p)&&ownUrl(p.fotoPerfilUrl),'real QA image upload');
      const persisted=await api(client,'GET','/perfil');
      check(isOwn(persisted)&&persisted.fotoPerfilUrl===p.fotoPerfilUrl,'persisted exact photo');
      await expect(image).toHaveAttribute('src',p.fotoPerfilUrl);
      await expect.poll(()=>image.evaluate(i=>i.complete&&i.naturalWidth>0)).toBe(true);
      return p.fotoPerfilUrl;
    }
    stage='upload and readback';
    const first=await upload('#2874a6');
    stage='reload';
    await page.reload({waitUntil:'domcontentloaded'});
    await expect(image).toHaveAttribute('src',first);
    await expect.poll(()=>image.evaluate(i=>i.complete&&i.naturalWidth>0)).toBe(true);
    stage='replace';
    const second=await upload('#19a974');
    check(first!==second,'new provider asset');
    stage='remove';
    permit='DELETE';
    const [removed]=await Promise.all([reply(page,'DELETE','/perfil/foto'),card.getByRole('button',{name:/Eliminar foto/}).click()]);
    const deleted=await envelope(removed);
    check(permit===null&&isOwn(deleted)&&!deleted.fotoPerfilUrl,'confirmed API removal');
    await page.reload({waitUntil:'domcontentloaded'});
    await expect(card).toBeVisible();
    await expect(image).toHaveCount(0);
    const after=await api(client,'GET','/perfil'),afterOther=await api(other,'GET','/perfil');
    check(isOwn(after)&&!after.fotoPerfilUrl&&afterOther.id===spec.a.id&&!afterOther.fotoPerfilUrl&&writes===3&&permit===null,'independent persisted absence and exact writes');
    console.log('QA_23_PHOTO_HTTP=PASS');
  }finally{
    try{
      if(client){
        const p=await api(client,'GET','/perfil');
        check(isOwn(p),'cleanup identity');
        if(p.fotoPerfilUrl){
          check(ownUrl(p.fotoPerfilUrl),'refuse unknown photo cleanup');
          const gone=await api(client,'DELETE','/perfil/foto');
          check(isOwn(gone)&&!gone.fotoPerfilUrl&&!(await api(client,'GET','/perfil')).fotoPerfilUrl,'cleanup persisted');
        }
      }
    }finally{if(client)await client.dispose();if(other)await other.dispose();if(anon)await anon.dispose();if(ctx)await ctx.close();await browser.close();}
  }
}
main().catch(()=>{console.error('QA_23_PHOTO_HTTP=FAIL stage='+stage);process.exitCode=1;});
