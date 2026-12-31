import { expect, test } from '@playwright/test';
const {handle}=require('../server/private-entry.js');

const routes=[
 ['solqarynqa.cloud','/qa-recovery-a/acceso'],
 ['solqarynqa.cloud','/qa-recovery-b/acceso'],
 ['qa-recovery-a.solqarynqa.cloud','/acceso'],
 ['qa-recovery-b.solqarynqa.cloud','/acceso'],
 ['recovery-a.example.org','/acceso'],
 ['recovery-b.example.org','/acceso']
];

for(const width of [320,1280]) for(const [host,ruta] of routes) test(`AUTH10 disponibilidad privada ${host}${ruta} ${width}`,async({page})=>{
 const origin='https://'+host;
 const response=await handle({method:'GET',headers:{host},query:{ruta}},{customHosts:['recovery-a.example.org','recovery-b.example.org'],fetchImpl:async()=>({status:204})});
 expect(response.status).toBe(200);
 const calls:string[]=[];
 let fase:'vacio'|'activo'|'error'|'invalido'='vacio';
 let release!:()=>void;
 const gate=new Promise<void>(resolve=>{release=resolve;});
 await page.route('**/*',async route=>{
  const request=route.request();
  if(request.url()!==origin+ruta)return route.abort();
  if(request.method()==='GET')return route.fulfill({status:200,headers:response.headers,body:response.html});
  const body=request.postDataJSON();calls.push(body.operacion);
  expect(request.headers()['authorization']).toBeUndefined();
  expect(request.headers()['cookie']).toBeUndefined();
  if(body.operacion==='canales'){
   expect(body.datos).toEqual({});
   if(fase==='vacio'){await gate;return route.fulfill({json:{success:true,data:{canales:[]}}});}
   if(fase==='activo')return route.fulfill({json:{success:true,data:{canales:[1]}}});
   if(fase==='invalido')return route.fulfill({json:{success:true,data:{canales:[1,1]}}});
   return route.fulfill({status:503,json:{success:false}});
  }
  expect(body.operacion).toBe('solicitar');expect(body.datos.canal).toBe(1);
  expect(body.datos.identificador).toBe('qa-operador');
  return route.fulfill({json:{success:true,data:{referencia:'12345678-abcd-1234-abcd-123456789abc'}}});
 });
 await page.setViewportSize({width,height:800});
 await page.goto(origin+ruta);
 await page.getByRole('button',{name:'¿Olvidaste tu contraseña?'}).click();
 const form=page.locator('#rec-solicitar');
 const user=page.locator('#rec-identificador');
 const select=page.locator('#rec-canal');
 const send=page.getByRole('button',{name:'Enviar instrucciones'});
 await expect(send).toBeDisabled();await expect(select).toBeDisabled();
 release();
 await expect(page.getByRole('status').filter({hasText:'No hay canales de recuperación disponibles'})).toBeVisible();
 await user.fill('qa-operador');await expect(send).toBeDisabled();await expect(select).toBeDisabled();
 await form.evaluate(el=>el.dispatchEvent(new Event('submit',{bubbles:true,cancelable:true})));
 expect(calls).toEqual(['canales']);
 fase='activo';
 await page.getByRole('button',{name:'Volver a comenzar'}).click();
 await expect(select).toBeEnabled();await expect(select).toHaveValue('1');await expect(send).toBeDisabled();
 await user.fill('   ');await expect(send).toBeDisabled();
 await user.fill('qa-operador');await expect(send).toBeEnabled();
 await select.evaluate(el=>{const option=document.createElement('option');option.value='3';option.textContent='No autorizado';el.append(option);(el as HTMLSelectElement).value='3';el.dispatchEvent(new Event('change',{bubbles:true}));});
 await expect(send).toBeDisabled();
 await form.evaluate(el=>el.dispatchEvent(new Event('submit',{bubbles:true,cancelable:true})));
 expect(calls).toEqual(['canales','canales']);
 await select.selectOption('1');await expect(send).toBeEnabled();
 await send.click();await expect(page.getByLabel('Código de recuperación')).toBeVisible();
 expect(calls).toEqual(['canales','canales','solicitar']);
 fase='error';await page.getByRole('button',{name:'Volver a comenzar'}).click();
 await expect(page.getByRole('status').filter({hasText:'No fue posible completar'})).toBeVisible();
 await user.fill('qa-operador');await expect(send).toBeDisabled();await expect(select).toBeDisabled();
 fase='invalido';await page.getByRole('button',{name:'Volver a comenzar'}).click();
 await expect(page.getByRole('status').filter({hasText:'No fue posible completar'})).toBeVisible();
 await user.fill('qa-operador');await expect(send).toBeDisabled();await expect(select).toBeDisabled();
 await form.evaluate(el=>el.dispatchEvent(new Event('submit',{bubbles:true,cancelable:true})));
 expect(calls).toEqual(['canales','canales','solicitar','canales','canales']);
 await expect(page.getByRole('button',{name:'Volver al inicio de sesión'})).toBeEnabled();
});
