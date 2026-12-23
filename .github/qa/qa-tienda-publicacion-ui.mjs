import { chromium, expect } from '@playwright/test';
import assert from 'node:assert/strict';
const ui='http://127.0.0.1:4200';
const [a,b]=(process.env.QA_TIENDA_EMPRESAS||'').split(',').map(Number);
assert.ok(a>0&&b>0&&a!==b);
assert.equal(process.env.PHASE7_API_URL,'http://127.0.0.1:5005');
const allowed=new Set([ui,'http://localhost:5005','http://127.0.0.1:5005']);
const host=await chromium.launch({headless:true});
async function login(user,empresa){
  const ctx=await host.newContext({viewport:{width:390,height:844},serviceWorkers:'block'});
  await ctx.route('**/*',r=>{
    const q=r.request(), url=new URL(q.url()), m=q.method();
    if(!allowed.has(url.origin)) return r.abort('blockedbyclient');
    if(['GET','OPTIONS','HEAD'].includes(m))return r.continue();
    if(url.origin!==ui&&((m==='POST'&&/\/auth\/(login|renovar)$/.test(url.pathname)) ||
      (m==='PUT'&&url.pathname.endsWith('/empresa-configuracion/tenant/'+a+'/tienda-publicada')&&user==='editora')))return r.continue();
    return r.abort('blockedbyclient');
  });
  const p=await ctx.newPage();
  await p.goto(ui+'/login');
  const f=p.locator('app-login form[aria-labelledby="login-title"]');
  await f.locator('input[autocomplete="username"]').fill(user);
  await f.locator('input[autocomplete="current-password"]').fill(process.env.PHASE7_ADMIN_PASSWORD);
  const [auth]=await Promise.all([p.waitForResponse(r=>new URL(r.url()).pathname.endsWith('/auth/login')&&r.request().method()==='POST'),f.locator('button[type="submit"]').click()]);
  assert.equal(auth.status(),200);
  const id=p.locator('#empresa-id');
  await expect(id).toBeVisible({timeout:20000});
  await id.fill(String(empresa));
  const [membership,grants]=await Promise.all([
    p.waitForResponse(r=>new URL(r.url()).pathname.endsWith('/tenant-context/'+empresa)),
    p.waitForResponse(r=>new URL(r.url()).pathname.endsWith('/permisos/mis-permisos/empresa/'+empresa)),
    p.getByRole('button',{name:'Entrar a la empresa',exact:true}).click()
  ]);
  assert.equal(membership.status(),200);assert.equal(grants.status(),200);
  assert.equal((await membership.json()).data?.empresaId,empresa);
  await p.waitForURL(u=>u.pathname!=='/login');
  await p.goto(ui+'/configuracion');
  const card=p.locator('app-tienda-publicacion-card');
  await expect(card.getByRole('heading',{name:'Publicación de la tienda'})).toBeVisible({timeout:20000});
  await expect(card.getByLabel('Identificador de la tienda')).toBeVisible({timeout:20000});
  return {ctx,p,card};
}
try{
  const e=await login('editora',a);
  const c=e.card;
  await expect(c.getByLabel('Identificador de la tienda')).toHaveValue('empresa-'+a);
  await c.getByLabel('Identificador de la tienda').fill('tienda-registro-ui');
  await c.getByLabel('Dominio propio',{exact:true}).fill('demo-tienda-registro.com');
  await c.getByLabel('Habilitar subdominio').check();
  await c.getByLabel('Dirección principal').selectOption('subdominio');
  await c.getByLabel('Publicar tienda').check();
  const [save]=await Promise.all([
    e.p.waitForResponse(r=>r.request().method()==='PUT'&&new URL(r.url()).pathname.endsWith('/tienda-publicada')),
    c.getByRole('button',{name:'Guardar registro',exact:true}).click()
  ]);
  assert.equal(save.status(),200);
  await expect(c.getByRole('status')).toContainText('Registro guardado');
  assert.equal((await save.json()).data?.estadoDominio,'pendiente');
  await e.p.reload();
  await expect(c.getByLabel('Identificador de la tienda')).toHaveValue('tienda-registro-ui');
  await expect(c.getByLabel('Publicar tienda')).toBeChecked();
  await expect(c.getByLabel('Dirección principal')).toHaveValue('subdominio');
  await expect(c.getByRole('option',{name:'Dominio propio',exact:true})).toHaveJSProperty('disabled',true);
  await expect(c.getByText('Pendiente de verificar titularidad, DNS y HTTPS',{exact:false})).toBeVisible();
  const bounds=await c.locator('section').evaluate(n=>{const b=n.getBoundingClientRect();return {left:b.left,right:b.right,w:document.documentElement.clientWidth,overflow:n.scrollWidth-n.clientWidth};});
  assert.ok(bounds.left>=-2&&bounds.right<=bounds.w+2&&bounds.overflow<=2,JSON.stringify(bounds));
  await c.locator('section').screenshot({path:process.env.RUNNER_TEMP+'/qa-tienda-registro-editor.png'});
  await e.ctx.close();
  const r=await login('lectora',a);
  await expect(r.card.getByLabel('Identificador de la tienda')).toHaveValue('tienda-registro-ui');
  await expect(r.card.getByLabel('Identificador de la tienda')).toBeDisabled();
  await expect(r.card.getByRole('button',{name:'Guardar registro',exact:true})).toHaveCount(0);
  await r.ctx.close();
  const x=await login('editorb',b);
  await expect(x.card.getByLabel('Identificador de la tienda')).toHaveValue('empresa-'+b);
  await expect(x.card.getByLabel('Dominio propio',{exact:true})).toHaveValue('');
  await expect(x.card.getByLabel('Publicar tienda')).not.toBeChecked();
  await x.ctx.close();
  console.log('QA_TIENDA_PUBLICACION_NAVEGADOR=PASS');
}finally{await host.close();}
