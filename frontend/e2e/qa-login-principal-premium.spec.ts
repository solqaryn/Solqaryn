import {test,expect} from '@playwright/test';
const origin='http://127.0.0.1:4200';
const brands=[
 {name:'Plataforma QA Norte',tag:'ESLOGAN QA NORTE',description:'Operación integral Norte, configurable',header:'Encabezado QA Norte',message:'Mensaje de acceso Norte',copy:'© 2026 QA Norte',color:'#075f64',secondary:'#e0f4f4',logo:'/assets/login-norte.svg',valid:true},
 {name:'Plataforma QA Sur',tag:'ESLOGAN QA SUR',description:'Operación integral Sur, configurable',header:'Encabezado QA Sur',message:'Mensaje de acceso Sur',copy:'© 2026 QA Sur',color:'#623d9c',secondary:'#f4e8fa',logo:'/assets/login-sur.svg',valid:true}
];
const sizes=[{width:320,height:740},{width:390,height:844},{width:768,height:1024},{width:945,height:1800},{width:1280,height:900}];
function theme(b:typeof brands[number]){
 return {colorPrimario:b.color,colorSecundario:b.secondary,colorAcento:b.color,fondoPrincipal:'#f4f6f8',fondoTarjetas:'#ffffff',menuLateral:b.color,barraSuperior:'#ffffff',encabezados:'#202634',botonesPrincipales:b.color,textoPrincipal:'#21232b',textoSecundario:'#484c58',colorExito:'#156a3c',colorAdvertencia:'#805000',colorError:'#a52323',colorInformacion:'#1451a0'};
}
async function mock(page:import('@playwright/test').Page,b:typeof brands[number]){
 const writes:{path:string;data:unknown}[]=[];
 await page.route('**/*',async route=>{
  const req=route.request(),u=new URL(req.url());if(u.origin!==origin)return route.abort();
  if(u.pathname==='/login')return route.fulfill({response:await route.fetch({url:origin+'/index.html'})});
  if(u.pathname==='/api/empresa-configuracion/publica')return route.fulfill({json:{success:true,data:{id:0,nombreComercial:b.name,nombreVisibleSistema:b.name,eslogan:b.tag,descripcionSistema:b.description,encabezadoActivo:true,encabezadoTexto:b.header,mensajeLogin:b.message,logoUrl:b.logo,copyright:b.copy,mostrarCopyright:true,usarAnioAutomaticoCopyright:false,piePaginaActivo:false,moneda:'HNL',zonaHoraria:'America/Tegucigalpa',formatoFecha:'dd/MM/yyyy'},errors:[]}});
  if(u.pathname==='/api/tema-visual')return route.fulfill({json:{success:true,data:theme(b),errors:[]}});
  if(u.pathname===b.logo)return b.valid?route.fulfill({contentType:'image/svg+xml',body:`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 180 180"><rect width="180" height="180" rx="24" fill="${b.color}"/><text x="90" y="104" text-anchor="middle" fill="#fff" font-size="28">QA</text></svg>`}):route.fulfill({status:404,body:''});
  if(u.pathname==='/api/auth/login'){
    expect(req.method()).toBe('POST');writes.push({path:u.pathname,data:req.postDataJSON()});
    return route.fulfill({status:401,json:{success:false,message:'Credencial sintética rechazada',errors:[]}});
  }
  if(u.pathname.startsWith('/api/auth/recuperacion/')){
    if(req.method()==='POST')writes.push({path:u.pathname,data:req.postDataJSON()});
    return route.fulfill({json:{success:true,data:[],errors:[]}});
  }
  if(u.pathname.startsWith('/api/')){
    expect(req.method()).toBe('GET');return route.fulfill({json:{success:false,data:null,errors:[]}});
  }
  if(req.method()!=='GET')return route.abort();
  return route.continue();
 });
 return writes;
}
for(const b of brands)for(const size of sizes){
 test('login principal '+b.name+' '+size.width,async({page},info)=>{
  await page.setViewportSize(size);const writes=await mock(page,b);
  await page.goto(origin+'/login');
  const root=page.locator('app-login'),form=root.locator('form');
  await expect(form.getByRole('heading',{name:'Iniciar sesión'})).toBeVisible();
  await expect(form.locator('.header p')).toHaveText(b.message);
  await expect(form.locator('.copyright')).toHaveText(b.copy);
  const compact=size.width<=820||size.width/size.height<=.8&&size.width<=1100;
  const intro=root.locator('.login-intro');
  if(compact){
   await expect(intro).toBeHidden();
   await expect(form.locator('.mobile-brand strong')).toHaveText(b.name);
   await expect(form.locator('.mobile-brand small')).toHaveText(b.tag);
   await expect(form.locator('.mobile-brand img')).toHaveAttribute('src',b.logo);
  }else{
   await expect(intro).toBeVisible();
   await expect(intro.locator('.intro-brand')).toContainText(b.name);
   await expect(intro.locator('.intro-eyebrow')).toHaveText(b.tag);
   await expect(intro.getByRole('heading')).toHaveText(b.description);
   await expect(intro.locator('.intro-description')).toHaveText(b.header);
   await expect(intro.getByRole('img',{name:'Logo de '+b.name})).toHaveAttribute('src',b.logo);
  }
  const logo=compact?form.locator('.mobile-brand img'):intro.locator('img');
  await expect.poll(()=>logo.evaluate((im:HTMLImageElement)=>im.complete&&im.naturalWidth>0)).toBe(true);
  await expect.poll(()=>page.evaluate(()=>getComputedStyle(document.documentElement).getPropertyValue('--color-button').trim().toLowerCase())).toBe(b.color);
  await expect.poll(()=>page.evaluate(()=>document.documentElement.scrollWidth-innerWidth)).toBeLessThanOrEqual(1);
  if(compact)await expect.poll(()=>form.evaluate(el=>el.getBoundingClientRect().top)).toBeLessThan(85);
  await expect(form.locator('input')).toHaveCount(2);
  await expect(form.getByRole('button',{name:'Ingresar al sistema'})).toBeDisabled();
  expect(writes).toHaveLength(0);
  await page.screenshot({path:info.outputPath('login-principal.png'),fullPage:true});
  await form.getByLabel('Nombre de usuario',{exact:true}).fill('usuario.qa');
  const pass=form.getByLabel('Contraseña',{exact:true});await pass.fill('clave-sintetica-12345');
  await form.getByRole('button',{name:'Mostrar contraseña'}).click();await expect(pass).toHaveAttribute('type','text');
  await form.getByRole('button',{name:'Ocultar contraseña'}).click();await expect(pass).toHaveAttribute('type','password');
  await form.getByRole('button',{name:'Ingresar al sistema'}).click();
  await expect(root.locator('.error-banner')).toContainText('Credencial sintética rechazada');
  expect(writes).toEqual([{path:'/api/auth/login',data:{nombreUsuario:'usuario.qa',password:'clave-sintetica-12345',accesoDirecto:true}}]);
  await form.getByRole('button',{name:'¿Olvidaste tu contraseña?'}).click();
  await expect(root.locator('app-recuperar-password')).toBeVisible();
  expect(writes.filter(w=>w.path==='/api/auth/login')).toHaveLength(1);
 });
}
test('logo no disponible usa iniciales sin icono roto y sin otra empresa',async({page},info)=>{
 const b={...brands[0],logo:'/assets/login-rotura.svg',valid:false};
 await page.setViewportSize({width:390,height:844});await mock(page,b);await page.goto(origin+'/login');
 await expect(page.locator('app-login .mobile-brand strong')).toHaveText(b.name);
 await expect(page.locator('app-login .mobile-brand .login-logo-initial')).toHaveText('PL');
 await expect(page.locator('app-login .mobile-brand img')).toHaveCount(0);
 await page.screenshot({path:info.outputPath('logo-fallback.png'),fullPage:true});
});
