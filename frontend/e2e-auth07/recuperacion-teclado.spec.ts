import { expect, test } from '@playwright/test';
const { handle }=require('../server/private-entry.js');
test('AUTH07 teclado: navegación visible y retorno al login sin retener datos',async({page})=>{
 const host='solqarynqa.cloud',ruta='/empresa-qa/acceso',origin='https://'+host;
 const response=await handle({method:'GET',headers:{host},query:{ruta}},{fetchImpl:async()=>({status:204})});
 await page.route('**/*',async r=>{
  if(r.request().url()!==origin+ruta)return r.abort();
  if(r.request().method()==='GET')return r.fulfill({status:200,headers:response.headers,body:response.html});
  const op=r.request().postDataJSON().operacion;
  if(op==='canales')return r.fulfill({json:{success:true,data:{canales:[3]}}});
  if(op==='solicitar')return r.fulfill({json:{success:true,data:{referencia:'12345678-abcd-1234-abcd-123456789abc'}}});
  throw Error('Operación no esperada');
 });
 await page.setViewportSize({width:390,height:844});await page.goto(origin+ruta);
 const launcher=page.getByRole('button',{name:'¿Olvidaste tu contraseña?'});await launcher.focus();await launcher.press('Enter');
 await expect(page.locator('#rec-canal option')).toHaveCount(1);
 // La vista cambia: Tab siempre lleva a un control visible de recuperación, no un login oculto.
 await page.keyboard.press('Tab');expect(await page.evaluate(()=>document.activeElement?.closest('#recuperacion')!==null&&document.activeElement?.getClientRects().length!==0)).toBe(true);
 await page.locator('#rec-identificador').fill('qa-personal');await page.locator('#rec-solicitar button').focus();await page.keyboard.press('Enter');
 await expect(page.locator('#rec-codigo')).toBeVisible();await page.keyboard.press('Tab');expect(await page.evaluate(()=>document.activeElement?.closest('#recuperacion')!==null&&document.activeElement?.getClientRects().length!==0)).toBe(true);
 await page.locator('#rec-cerrar').focus();await page.keyboard.press('Enter');await expect(page.locator('#login-form')).toBeVisible();await page.keyboard.press('Tab');
 expect(await page.evaluate(()=>!!document.activeElement?.closest('#login-form')||document.activeElement?.id==='rec-abrir')).toBe(true);
 await expect(page.locator('#rec-codigo')).toHaveValue('');await expect(page.locator('#rec-identificador')).toHaveValue('');
});
