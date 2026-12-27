import { expect, test } from '@playwright/test';
const {handle}=require('../server/private-entry.js');
const widths=[320,360,375,390,412,414,430,480,768,1024,1280,1440,1920,2048,2400,2560];
const routes=[['solqarynqa.cloud','/empresa-qa/acceso'],['empresa-qa.solqarynqa.cloud','/acceso'],['empresa.example.org','/acceso']];
const referencia='12345678-abcd-1234-abcd-123456789abc';
const token='a'.repeat(32)+'.'+'b'.repeat(64);
for(const width of widths) test(`AUTH07 entrada privada: tres modalidades y recuperación accesible ${width}`,async({page})=>{
 await page.setViewportSize({width,height:Math.max(720,Math.round(width*.65))});
 for(const [host,ruta] of routes){
  const origin='https://'+host;const calls:string[]=[];
  const response=await handle({method:'GET',headers:{host},query:{ruta}},{customHosts:['empresa.example.org'],fetchImpl:async()=>({status:204})});
  await page.route('**/*',async route=>{
   const request=route.request();if(request.url()!==origin+ruta)return route.abort();
   if(request.method()==='GET')return route.fulfill({status:200,headers:response.headers,body:response.html});
   const body=request.postDataJSON();calls.push(body.operacion);
   expect(request.headers()['authorization']).toBeUndefined();expect(request.headers()['cookie']).toBeUndefined();
   if(body.operacion==='canales'){expect(body.datos).toEqual({});return route.fulfill({json:{success:true,data:{canales:[3]}}});}
   if(body.operacion==='solicitar')return route.fulfill({json:{success:true,data:{referencia}}});
   if(body.operacion==='confirmar'){expect(body.datos).toEqual({referencia,comprobante:'012345'});return route.fulfill({json:{success:true,data:{tokenRecuperacion:token,expiraUtc:new Date(Date.now()+300000).toISOString()}}});}
   expect(body.operacion).toBe('restablecer');expect(body.datos.tokenRecuperacion).toBe(token);
   return route.fulfill({json:{success:true,data:{restablecida:true}}});
  });
  await page.goto(origin+ruta);
  const open=page.getByRole('button',{name:'¿Olvidaste tu contraseña?'});await open.focus();await expect(open).toBeFocused();await open.press('Enter');
  await expect(page.getByLabel('Canal',{exact:true}).locator('option')).toHaveCount(1);
  await page.getByLabel('Usuario',{exact:true}).last().fill('qa-personal');await page.getByRole('button',{name:'Enviar instrucciones'}).click();
  const code=page.getByLabel('Código de recuperación');await code.fill('012345');await expect(code).toHaveValue('012345');await page.getByRole('button',{name:'Comprobar código'}).click();
  await page.getByLabel('Nueva contraseña',{exact:true}).fill('Qa-sintetica1!');await page.getByLabel('Repite la contraseña').fill('Qa-sintetica1!');
  const overflow=await page.evaluate(()=>document.documentElement.scrollWidth-document.documentElement.clientWidth);expect(overflow).toBeLessThanOrEqual(1);
  await page.getByRole('button',{name:'Restablecer contraseña'}).click();await expect(page.getByText('Contraseña actualizada. Inicia sesión nuevamente.')).toBeVisible();
  expect(calls).toEqual(['canales','solicitar','confirmar','restablecer']);
  expect(await page.evaluate(()=>[localStorage.length,sessionStorage.length])).toEqual([0,0]);expect(page.url()).toBe(origin+ruta);
  await page.unrouteAll({behavior:'wait'});
 }
});
