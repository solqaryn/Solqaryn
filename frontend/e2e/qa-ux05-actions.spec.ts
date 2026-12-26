import { expect,test,type Page,type Locator } from '@playwright/test';
const widths=[320,360,375,390,412,414,430,480,768,1024,1280,1440,1920,2048,2400,2560];
const api='http://localhost:5005';
const ok=(data:unknown)=>({success:true,data,message:'OK',errors:[]});
async function fixture(page:Page) {
  await page.addInitScript(()=>{
    localStorage.setItem('solqaryn_token','fixture.'+btoa(JSON.stringify({id:1,sesionPlataforma:'true'}))+'.fixture');
    localStorage.setItem('solqaryn_user','qa_global');
    localStorage.setItem('solqaryn_nombre_completo','QA Plataforma');
    localStorage.setItem('solqaryn_rol','Administrador');
    localStorage.setItem('solqaryn_expira_en','2099-12-31T23:59:59Z');
  });
  await page.route(url=>url.origin===api,async route=>{
    const req=route.request(),path=new URL(req.url()).pathname;
    if(!['GET','HEAD','OPTIONS'].includes(req.method())) throw Error('UX-05 no autoriza escrituras: '+path);
    if(path==='/auth/plataforma/capacidades')return route.fulfill({json:ok(['UsuariosPlataforma:Ver','UsuariosPlataforma:Editar','RolesPlataforma:Ver'])});
    if(path==='/empresa-configuracion/publica')return route.fulfill({json:ok({nombreVisibleSistema:'SOLQARYN QA'})});
    if(path==='/usuarios/plataforma')return route.fulfill({json:ok([{id:9,nombreUsuario:'qa.operador',nombreCompleto:'Operador QA',rol:'Operador QA',rolId:9,activo:true,bloqueado:false}])});
    if(path==='/roles/plataforma')return route.fulfill({json:ok([{id:9,nombre:'Operador QA',activo:true,esSistema:false,esAdministrador:false}])});
    return route.fulfill({json:ok({})});
  });
  await page.goto('/plataforma');
  await expect(page.getByRole('button',{name:'Abrir mi perfil'})).toBeVisible();
}
const scale=(x:Locator)=>x.evaluate(el=>getComputedStyle(el).scale==='none'?1:Number(getComputedStyle(el).scale.split(' ')[0]));
const lift=(x:Locator)=>x.evaluate(el=>{const t=getComputedStyle(el).translate;return t==='none'?0:Number.parseFloat(t.split(' ')[1]||'0')});
test('UX-05: controles independientes de cabecera, 16 anchos, foco y movimiento reducido',async({page})=>{
  await fixture(page);
  const profile=page.getByRole('button',{name:'Abrir mi perfil'}), logout=page.getByRole('button',{name:'Cerrar sesión'});
  for(const width of widths){
    await page.setViewportSize({width,height:900});
    const rest=await profile.boundingBox();expect(rest).not.toBeNull();
    await profile.hover();
    await expect.poll(()=>scale(profile)).toBeCloseTo(1.03,2);
    expect(await lift(profile)).toBeCloseTo(-2,0);
    const b=await profile.boundingBox();expect(b!.x).toBeGreaterThanOrEqual(0);expect(b!.x+b!.width).toBeLessThanOrEqual(width+1);
    expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBe(true);
    await page.mouse.move(1,1);
    await expect.poll(()=>scale(profile)).toBeCloseTo(1,2);
  }
  await profile.focus();await page.keyboard.press('Tab');
  await expect(logout).toBeFocused();expect(await logout.evaluate(el=>Number.parseFloat(getComputedStyle(el).outlineWidth))).toBeGreaterThanOrEqual(2);
  await page.emulateMedia({reducedMotion:'reduce'});await profile.hover();
  expect(await scale(profile)).toBe(1);expect(await lift(profile)).toBe(0);
  await page.emulateMedia({reducedMotion:'no-preference'});await page.mouse.move(1,1);
  await page.getByRole('button',{name:'Usuarios',exact:true}).click();
  const table=page.getByRole('region',{name:'Tabla de usuarios de plataforma'});
  const edit=table.getByRole('button',{name:'Editar Operador QA'});
  await expect(edit).toBeVisible();await edit.hover();
  expect(await scale(edit)).toBe(1);expect(await lift(edit)).toBe(0);
  await edit.click();const save=page.getByRole('button',{name:'Guardar usuario'});
  await expect(save).toBeDisabled();await save.hover({force:true});
  expect(await scale(save)).toBe(1);expect(await lift(save)).toBe(0);
  await page.getByRole('button',{name:'Cancelar',exact:true}).last().click();
  await expect(page.getByRole('dialog',{name:'Editar usuario de plataforma'})).toHaveCount(0);
});
test('UX-05: pulsación táctil y cancelación sin activar el enlace',async({browser})=>{
  const context=await browser.newContext({baseURL: process.env.PLAYWRIGHT_TEST_BASE_URL ?? 'http://127.0.0.1:4200',viewport:{width:390,height:844},hasTouch:true,isMobile:true});
  try{
    const page=await context.newPage();await fixture(page);
    const profile=page.getByRole('button',{name:'Abrir mi perfil'});
    const initial=page.url();const box=await profile.boundingBox();expect(box).not.toBeNull();
    const cdp=await context.newCDPSession(page);
    await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:box!.x+box!.width/2,y:box!.y+box!.height/2}]});
    await expect(profile).toHaveAttribute('data-action-pressed','true');
    await expect.poll(()=>scale(profile)).toBeCloseTo(.985,2);
    await cdp.send('Input.dispatchTouchEvent',{type:'touchCancel',touchPoints:[]});
    await expect(profile).not.toHaveAttribute('data-action-pressed','true');
    await expect.poll(()=>scale(profile)).toBeCloseTo(1,2);
    expect(page.url()).toBe(initial);
    await page.emulateMedia({reducedMotion:'reduce'});
    expect(await profile.evaluate(el=>getComputedStyle(el).transitionProperty)).toBe('none');
    await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:box!.x+box!.width/2,y:box!.y+box!.height/2}]});
    expect(await scale(profile)).toBe(1);
    await cdp.send('Input.dispatchTouchEvent',{type:'touchCancel',touchPoints:[]});await cdp.detach();
    expect(page.url()).toBe(initial);
  }finally{await context.close();}
});
