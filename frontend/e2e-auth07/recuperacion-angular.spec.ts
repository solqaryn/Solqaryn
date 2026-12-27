import { expect, test } from '@playwright/test';
import { existsSync, statSync } from 'node:fs';
import { resolve, sep, extname } from 'node:path';
const widths=[320,360,375,390,412,414,430,480,768,1024,1280,1440,1920,2048,2400,2560];
const cases=[{host:'solqarynqa-nu.vercel.app',ruta:'/login',publica:false,basePath:''},
 {host:'solqarynqa.cloud',ruta:'/empresa-qa/cuenta',publica:true,basePath:'/empresa-qa'},
 {host:'empresa-qa.solqarynqa.cloud',ruta:'/cuenta',publica:true,basePath:''},
 {host:'empresa.example.org',ruta:'/cuenta',publica:true,basePath:''}];
const mime:Record<string,string>={'.js':'application/javascript','.mjs':'application/javascript','.html':'text/html','.css':'text/css','.svg':'image/svg+xml','.woff2':'font/woff2','.png':'image/png','.ico':'image/x-icon'};
const identidad={id:0,nombreComercial:'Empresa QA',nombreVisibleSistema:'Empresa QA',eslogan:'',descripcionSistema:'Compra segura',mensajeLogin:'Acceso',copyright:'',mostrarCopyright:false,usarAnioAutomaticoCopyright:false,encabezadoActivo:false,piePaginaActivo:false,moneda:'HNL',locale:'es-HN',simboloMoneda:'L',decimalesMoneda:2,zonaHoraria:'America/Tegucigalpa',formatoFecha:'dd/MM/yyyy'};
const tema={colorPrimario:'#173d65',colorSecundario:'#163250',colorAcento:'#156fa0',fondoPrincipal:'#ffffff',fondoTarjetas:'#ffffff',encabezados:'#111111',textoPrincipal:'#152235',textoSecundario:'#444444',botonesPrincipales:'#173d65'};
const referencia='12345678-abcd-1234-abcd-123456789abc',token='a'.repeat(32)+'.'+'b'.repeat(64),ambito='c'.repeat(64);
for(const width of widths)test(`AUTH07 Angular: ERP y tres rutas públicas ${width}`,async({browser})=>{
 test.setTimeout(90000);
 for(const caso of cases){
  const context=await browser.newContext({viewport:{width,height:900}});
  try{
   const page=await context.newPage();const origin='https://'+caso.host;
   const dir=resolve(caso.publica?'dist/solqaryn-public-qa/browser':'dist/solqaryn-frontend/browser');
   const llamadas:string[]=[];
   await page.route('**/*',async route=>{
    const req=route.request(),url=new URL(req.url());if(url.origin!==origin)return route.abort();
    if(url.pathname==='/servicio-publicacion-direccion'&&caso.publica){expect(url.searchParams.get('ruta')).toBe(caso.ruta);return route.fulfill({json:{slug:'empresa-qa',ambito,basePath:caso.basePath,principal:'https://solqarynqa.cloud/empresa-qa',portada:{identidad,tema,categorias:[],destacados:[]}}});}
    if(url.pathname.includes('/recuperacion/')){
      const op=url.pathname.split('/').at(-1)!;llamadas.push(op);
      const h=req.headers();expect(h.authorization).toBeUndefined();expect(h['x-empresa-id']).toBeUndefined();expect(h['x-storefront-session']).toBeUndefined();
      if(caso.publica){expect(h['x-storefront-scope']).toBe(ambito);expect(url.searchParams.get('ruta')).toBe(caso.ruta);expect(url.pathname).toBe('/servicio-publico/cuenta/recuperacion/'+op);}
      else expect(url.pathname).toBe('/api/auth/recuperacion/'+op);
      const body=req.postDataJSON();
      if(op==='canales'){expect(body).toEqual({});return route.fulfill({json:{success:true,data:{canales:[3]}}});}
      if(op==='solicitar'){expect(body.identificador).toBe('qa-personal');expect(body.canal).toBe(3);return route.fulfill({status:202,json:{success:true,data:{referencia}}});}
      if(op==='confirmar'){expect(body).toEqual({referencia,comprobante:'012345'});return route.fulfill({json:{success:true,data:{tokenRecuperacion:token,expiraUtc:new Date(Date.now()+120000).toISOString()}}});}
      expect(op).toBe('restablecer');expect(body.tokenRecuperacion).toBe(token);return route.fulfill({json:{success:true,data:{restablecida:true}}});
    }
    if(url.pathname.startsWith('/api/')||url.pathname.startsWith('/servicio-publico/')){
      if(url.pathname.endsWith('/cuenta'))return route.fulfill({status:401,json:{success:false}});
      return route.fulfill({json:{success:true,data:identidad}});
    }
    const target=resolve(dir,'.'+url.pathname);if(target!==dir&&!target.startsWith(dir+sep))return route.abort();
    const file=url.pathname===caso.ruta?resolve(dir,'index.html'):target;
    if(!existsSync(file)||!statSync(file).isFile())return route.fulfill({status:404,body:''});
    return route.fulfill({path:file,contentType:mime[extname(file)]||'application/octet-stream'});
   });
   await page.goto(origin+caso.ruta);await page.getByRole('button',{name:'¿Olvidaste tu contraseña?'}).click();
   const form=page.locator('app-recuperar-password');await expect(form).toBeVisible();await expect(form.locator('option')).toHaveCount(1);
   await form.getByLabel('Correo o usuario').fill('qa-personal');await form.getByRole('button',{name:'Enviar instrucciones'}).click();
   const input=form.getByLabel('Código de recuperación');await input.fill('012345');await expect(input).toHaveValue('012345');await form.getByRole('button',{name:'Comprobar código'}).click();
   await form.getByLabel('Nueva contraseña',{exact:true}).fill('Qa-sintetica1!');await form.getByLabel('Repite la contraseña').fill('Qa-sintetica1!');
   const geometry=await form.evaluate(el=>({width:document.documentElement.clientWidth,right:Math.max(...[...el.querySelectorAll('input,button,select')].map(e=>e.getBoundingClientRect().right)),left:Math.min(...[...el.querySelectorAll('input,button,select')].map(e=>e.getBoundingClientRect().left))}));
   expect(geometry.right).toBeLessThanOrEqual(geometry.width+1);expect(geometry.left).toBeGreaterThanOrEqual(-1);
   await form.getByRole('button',{name:'Restablecer contraseña'}).click();await expect(page.getByText('Contraseña actualizada. Inicia sesión nuevamente.')).toBeVisible();
   expect(llamadas).toEqual(['canales','solicitar','confirmar','restablecer']);expect(page.url()).toBe(origin+caso.ruta);
   expect(await page.evaluate(t=>Object.values(localStorage).concat(Object.values(sessionStorage)).some(v=>v.includes(t)),token)).toBe(false);
  }finally{await context.close();}
 }
});
