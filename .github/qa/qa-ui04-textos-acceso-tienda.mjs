import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { readFileSync,writeFileSync } from 'node:fs';
import assert from 'node:assert/strict';
const env=process.env,base='https://solqarynqa-nu.vercel.app';
assert(env.CI==='true'&&env.GITHUB_REPOSITORY==='solqaryn/Solqaryn'&&env.GITHUB_REF==='refs/heads/qa'&&env.GITHUB_EVENT_NAME==='push'&&env.GITHUB_RUN_ATTEMPT==='1'&&env.GITHUB_WORKFLOW==='QA-UI-04 Textos de acceso y Tienda');
const pair=JSON.parse(readFileSync(resolve(env.RUNNER_TEMP,'qa-ui02-identity.json'),'utf8'));
assert(pair.head===env.GITHUB_SHA&&pair.front==='8b138de959602d0c15f208f9746e599a4b1dd5ae'&&/^[a-f0-9]{40}$/.test(pair.back));
const require=createRequire(resolve('frontend/package.json'));const {chromium}=require('playwright'),{expect:baseExpect}=require('@playwright/test');
const expect=baseExpect.configure({timeout:12000});
const e={cases:[],head:pair.head,backend:pair.back,frontend:pair.front,unexpectedWrites:0,result:'FAIL'};
const browser=await chromium.launch({headless:true});
try{
 for(const route of ['/login','/tienda'])for(const width of [390,1280]){
    const item={route,width,checks:[]};e.cases.push(item);
    const ctx=await browser.newContext({viewport:{width,height:900},locale:'es-HN',serviceWorkers:'block',acceptDownloads:false});
    const paths=new Set(['/api/empresa-configuracion/publica','/api/empresa-configuracion/whatsapp-publico','/api/tienda/bootstrap','/api/tienda/productos','/api/tienda/categorias','/api/tienda/destacados','/api/tienda/ofertas','/api/tienda/productos/destacados','/api/tienda/productos/ofertas']);
    await ctx.route('**/*',async r=>{
      const req=r.request(),method=req.method(),u=new URL(req.url());
      if(!['GET','HEAD','OPTIONS'].includes(method)){e.unexpectedWrites++;await r.abort();return;}
      if(u.origin===base&&(!u.pathname.startsWith('/api/')||paths.has(u.pathname)))await r.continue();else await r.abort();
    });
    const page=await ctx.newPage();let phase='navigation';
    try{
      assert((await page.goto(base+route,{waitUntil:'domcontentloaded',timeout:45000}))?.ok());
      await expect(page.locator('html')).toHaveAttribute('lang',/^es(?:[-_].+)?$/i);
      item.checks.push('IDIOMA_DECLARADO');
      if(route==='/login'){
        const form=page.locator('app-login form[aria-labelledby="login-title"]'),user=form.locator('input[autocomplete="username"]'),password=form.locator('input[autocomplete="current-password"]');
        phase='etiquetas-y-accion';
        await expect(form.getByRole('heading',{name:'Iniciar sesión',exact:true})).toBeVisible();
        await expect(user).toHaveAccessibleName('Nombre de usuario');
        await expect(password).toHaveAccessibleName('Contraseña');
        await expect(form.getByRole('button',{name:'Mostrar contraseña',exact:true})).toBeVisible();
        await expect(form.getByRole('button',{name:'Ingresar al sistema',exact:true})).toBeDisabled();
        item.checks.push('TITULO_ETIQUETAS_ACCION');
        phase='validacion-en-blanco';
        await user.focus();await page.keyboard.press('Tab');
        await expect(form.getByText('Ingresa tu nombre de usuario.',{exact:true})).toBeVisible();
        await password.focus();await page.keyboard.press('Tab');
        await expect(form.getByText('Ingresa tu contraseña.',{exact:true})).toBeVisible();
        item.checks.push('MENSAJES_CAMPO_OBLIGATORIO');
        // No envío; sólo interacción local y mensajes visibles.
      }else{
        phase='titulos-y-accion-publicos';
        await expect(page.locator('h1#hero-title')).toHaveText(/^Todo lo que buscas,\s*sin complicar la compra\.$/);
        await expect(page.locator('#categories-title')).toHaveText('Encuentra una ruta rápida a lo que necesitas');
        await expect(page.locator('#featured-title')).toHaveText('Productos destacados');
        const search=page.getByRole('button',{name:'Buscar productos',exact:true});
        if(width===1280)await expect(search).toBeVisible();
        else {
          const navigation=page.getByRole('button',{name:'Abrir navegación',exact:true});
          if(await navigation.isVisible())await expect(navigation).toBeEnabled();else await expect(search).toBeVisible();
        }
        item.checks.push('TITULOS_ACCION_PUBLICA_TILDES');
      }
      item.pass=true;
    }catch(err){item.failure=err.name;item.phase=phase;}
    console.log('QAUI04_ROUTE_CASE '+JSON.stringify(item));
    await ctx.close();
 }
 e.result=e.cases.length===4&&e.cases.every(c=>c.pass)&&e.unexpectedWrites===0?'PASS':'FINDINGS';
}finally{await browser.close();writeFileSync(resolve(env.RUNNER_TEMP,'qa-ui02-evidence.json'),JSON.stringify(e)+'\n');}
