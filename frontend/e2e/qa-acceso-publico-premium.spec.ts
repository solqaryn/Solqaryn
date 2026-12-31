import { test, expect } from '@playwright/test';

const ports=4200;
const a={slug:'qa-marca-a',host:'solqarynqa.cloud',base:'/qa-marca-a',nombre:'Empresa sintética A',ambito:'a'.repeat(64),color:'#05645e',sec:'#dbf2ee',logo:'/assets/auth-marca-a.svg'};
const b={slug:'qa-marca-b',host:'qa-marca-b.example.test',base:'',nombre:'Empresa sintética B',ambito:'b'.repeat(64),color:'#6741b8',sec:'#f0e8fb',logo:'/assets/auth-marca-b.svg'};
const c={...a,host:'qa-marca-a.solqarynqa.cloud',base:''};
const anchos=[320,390,768,1280];
const origin=(m:typeof a)=>'http://'+m.host+':'+ports;
function bootstrap(m:typeof a){
 return {identidad:{nombreComercial:m.nombre,eslogan:'Identidad de ensayo',logoUrl:m.logo,moneda:'HNL',locale:'es-HN',zonaHoraria:'America/Tegucigalpa',decimalesMoneda:2,encabezadoActivo:false,piePaginaActivo:false,copyright:'',mostrarCopyright:false,usarAnioAutomaticoCopyright:false},tema:{colorPrimario:m.color,colorSecundario:m.sec,colorAcento:m.color,fondoPrincipal:'#f5f6f8',fondoTarjetas:'#ffffff',menuLateral:'#ffffff',barraSuperior:'#ffffff',encabezados:m.color,botonesPrincipales:m.color,textoPrincipal:'#202124',textoSecundario:'#454956',colorExito:'#12633d',colorAdvertencia:'#845600',colorError:'#991b1b',colorInformacion:'#1e40af'},categorias:[],destacados:[],campanas:[]};
}
for(const m of [a,b,c])for(const width of (m===c?[390,1280]:anchos)){
 test('acceso público '+m.host+' '+width,async({page},info)=>{
  await page.setViewportSize({width,height:900});
  const writes:{path:string;data:unknown;scope:string|null}[]=[];
  await page.route('**/*',async route=>{
   const request=route.request(),u=new URL(request.url());
   if(u.origin!==origin(m))return route.abort();
   if(u.pathname==='/servicio-publicacion-direccion'){
    expect(u.searchParams.get('ruta')).toBe(m.base+'/cuenta');
    return route.fulfill({json:{slug:m.slug,ambito:m.ambito,basePath:m.base,principal:'https://'+m.host+m.base,portada:bootstrap(m)}});
   }
   if(u.pathname===m.logo){
    return route.fulfill({contentType:'image/svg+xml',body:`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 180 180"><rect width="180" height="180" rx="24" fill="${m.color}"/><text x="90" y="104" text-anchor="middle" fill="white" font-size="28">QA</text></svg>`});
   }
   if(u.pathname.startsWith('/servicio-publico/')){
    expect(request.headers()['x-storefront-scope']).toBe(m.ambito);
    expect(u.searchParams.get('ruta')).toBe(m.base+'/cuenta');
    if(request.method()==='POST'){
      expect(['/servicio-publico/cuenta/acceso','/servicio-publico/cuenta/registrar']).toContain(u.pathname);
      writes.push({path:u.pathname,data:request.postDataJSON(),scope:request.headers()['x-storefront-scope']??null});
      return route.fulfill({status:u.pathname.endsWith('/registrar')?409:401,json:{success:false,message:'Datos de ensayo no admitidos',errors:[]}});
    }
    return route.fulfill({json:{success:true,data:[],errors:[]}});
   }
   if(request.method()!=='GET')return route.abort();
   const path=u.pathname===m.base+'/cuenta'?'/index.html':u.pathname;
   if(!/^\/(?:index\.html|[A-Za-z0-9_./-]+\.(?:js|css|woff2|png|svg|ico))$/.test(path))return route.abort();
   return route.fulfill({response:await route.fetch({url:'http://127.0.0.1:'+ports+path})});
  });
  await page.goto(origin(m)+m.base+'/cuenta');
  const access=page.locator('.premium-access');
  await expect(access).toBeVisible();
  const inicio=page.getByRole('navigation',{name:'Navegación de cuenta'}).getByRole('link',{name:'Inicio',exact:true});
  await expect(inicio).toBeVisible();
  await expect.poll(()=>inicio.evaluate(el=>{const r=el.getBoundingClientRect();return r.width>=44&&r.height>=44;})).toBe(true);
  await expect(access.getByRole('heading',{name:'Bienvenido de nuevo'})).toBeVisible();
  await expect(page.locator('.brand-copy strong').first()).toHaveText(m.nombre);
  await expect.poll(()=>page.evaluate(()=>getComputedStyle(document.documentElement).getPropertyValue('--color-button').trim().toLowerCase())).toBe(m.color);
  const panel=access.locator('.access-brand-art');
  if(width>=761) {
    await expect(panel).toBeVisible();
    await expect.poll(()=>panel.evaluate(el=>getComputedStyle(el).backgroundImage)).toContain('radial-gradient');
    await expect.poll(()=>page.evaluate(()=>getComputedStyle(document.documentElement).getPropertyValue('--color-primary-dark').trim().toLowerCase())).toBe(m.sec);
    const logo=panel.getByRole('img',{name:'Logo de '+m.nombre});
    await expect(logo).toHaveAttribute('src',m.logo);
    await expect.poll(()=>logo.evaluate((im:HTMLImageElement)=>im.complete&&im.naturalWidth>0)).toBe(true);
  } else await expect(panel).toBeHidden();
  const login=access.getByRole('tab',{name:'Iniciar sesión'}),register=access.getByRole('tab',{name:'Crear cuenta'});
  const loginForm=access.locator('form');
  expect(writes).toHaveLength(0);
  await expect(loginForm.locator('input')).toHaveCount(2);
  await expect(loginForm.getByRole('button',{name:'Iniciar sesión',exact:true})).toBeDisabled();
  await expect(access.getByRole('button',{name:'¿Olvidaste tu contraseña?'})).toBeVisible();
  await expect(access.getByRole('link',{name:'Continuar como invitado'})).toHaveAttribute('href',m.base+'/productos');
  await expect.poll(()=>page.evaluate(()=>document.documentElement.scrollWidth-innerWidth)).toBeLessThanOrEqual(1);
  await page.screenshot({path:info.outputPath('login.png'),fullPage:true});
  const identifier=loginForm.getByLabel('Correo o usuario'),pass=loginForm.getByLabel('Contraseña',{exact:true});
  await identifier.fill('personal.qa');await pass.fill('clave-sintetica-12345');
  await access.getByRole('button',{name:'Mostrar contraseña'}).click();await expect(pass).toHaveAttribute('type','text');
  await access.getByRole('button',{name:'Ocultar contraseña'}).click();await expect(pass).toHaveAttribute('type','password');
  await loginForm.getByRole('button',{name:'Iniciar sesión',exact:true}).click();
  await expect.poll(()=>writes.length).toBe(1);
  expect(writes[0]).toEqual({path:'/servicio-publico/cuenta/acceso',data:{correo:'personal.qa',clave:'clave-sintetica-12345'},scope:m.ambito});
  await expect(page.locator('.feedback.error')).toBeVisible();
  await login.focus();await page.keyboard.press('ArrowRight');
  await expect(register).toBeFocused();await expect(register).toHaveAttribute('aria-selected','true');
  await expect(access.getByRole('heading',{name:'Crea tu cuenta'})).toBeVisible();
  const registration=access.locator('form');
  await expect(registration.locator('input')).toHaveCount(3);
  await expect(registration.getByRole('button',{name:'Crear cuenta',exact:true})).toBeDisabled();
  await expect(registration.getByLabel('Contraseña',{exact:true})).toHaveAttribute('type','password');
  await expect.poll(()=>page.evaluate(()=>document.documentElement.scrollWidth-innerWidth)).toBeLessThanOrEqual(1);
  await page.screenshot({path:info.outputPath('registro.png'),fullPage:true});
  await registration.getByLabel('Nombre',{exact:true}).fill('Cliente sintético');
  await registration.getByLabel('Correo',{exact:true}).fill('cliente@example.invalid');
  await registration.getByLabel('Contraseña',{exact:true}).fill('corta');
  await expect(registration.getByRole('button',{name:'Crear cuenta',exact:true})).toBeDisabled();
  await registration.getByLabel('Contraseña',{exact:true}).fill('clave-sintetica-12345');
  await registration.getByRole('button',{name:'Crear cuenta',exact:true}).click();
  await expect.poll(()=>writes.length).toBe(2);
  expect(writes[1]).toEqual({path:'/servicio-publico/cuenta/registrar',data:{nombre:'Cliente sintético',correo:'cliente@example.invalid',clave:'clave-sintetica-12345'},scope:m.ambito});
  await expect(page.locator('.feedback.error')).toBeVisible();
 });
}
