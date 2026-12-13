// QA only: exercise the corrected, tenant-scoped surfaces without onboarding or provider calls.
export async function checkSurfaces({page,grants,FRONT,expect,check,header,waitGet,envelope,geometry,can}) {
  const tenant=process.env.QA_LIVE_TENANT;
  const waPath='/whatsapp/iniciar-whatsapp';
  const saasPath='/saas/tenants/'+tenant;
  const subPath=saasPath+'/suscripcion';
  const limitsPath=saasPath+'/limites';
  const moduleKeys=['INVENTARIO','VENTAS','COMPRAS','REPORTES'];
  const modulePath=key=>saasPath+'/modulos/'+key+'/entitlement';
  const host=page.locator('app-configuracion');
  const wa=host.locator('app-whatsapp-business-card');
  const saas=host.locator('app-suscripcion-saas-card');
  const refresh=saas.getByRole('button',{name:'Actualizar'});
  const state=wa.locator('.status-chip');
  const button=wa.locator('button.primary-button');
  const access=async response=>{
    check(header(response,'x-solqaryn-environment')==='QA','surface response environment');
    const h=await response.request().allHeaders();
    check(h.authorization?.startsWith('Bearer ')&&h['x-empresa-id']===tenant,'surface response authorization');
    return h;
  };
  check(can(grants,{module:'Configuracion'},'Ver')&&can(grants,{module:'Configuracion'},'Editar'),'designated account has existing read/edit grants');
  const [initial]=await Promise.all([waitGet(page,subPath),page.goto(FRONT+'/configuracion',{waitUntil:'domcontentloaded'})]);
  await access(initial);
  check([200,404].includes(initial.status()),'initial subscription response');
  await expect(wa).toBeVisible();
  await expect(saas).toBeVisible();
  await expect(refresh).toBeEnabled();
  await expect(state).toHaveText('SIN CONSULTAR');
  await expect(wa.locator('.qr')).toHaveCount(0);
  await expect(button).toBeEnabled();
  const waMatch=url=>url.origin===FRONT&&url.pathname==='/api'+waPath;
  let waFailures=0;
  const failWa=async route=>{
    if(route.request().method()!=='POST')return route.fallback();
    const data=route.request().postDataJSON();
    check(String(data.empresaId)===tenant,'WhatsApp failure request tenant');
    waFailures++;
    await route.fulfill({status:503,contentType:'application/json',body:JSON.stringify({detail:'QA temporal: servicio no disponible'})});
  };
  await page.route(waMatch,failWa);
  try {
    await button.click();
    await expect(wa.getByRole('alert')).toContainText('QA temporal: servicio no disponible');
    await expect(state).toHaveText('SIN CONSULTAR');
    await expect(wa.locator('.qr')).toHaveCount(0);
    check(waFailures===1,'one intercepted unavailable response');
  } finally {await page.unroute(waMatch,failWa);}
  const [waResponse]=await Promise.all([
    page.waitForResponse(r=>waMatch(new URL(r.url()))&&r.request().method()==='POST',{timeout:45000}),
    button.click()
  ]);
  const auth=await access(waResponse);
  check(String(waResponse.request().postDataJSON().empresaId)===tenant,'real WhatsApp requested tenant');
  if(waResponse.status()===200){
    const data=await waResponse.json();
    check(data.status==='CONFIGURADA_SIN_SESION'&&data.qr===null&&data.requiereProveedorSesion===true&&
      typeof data.numeroTelefonoE164==='string'&&data.numeroTelefonoE164.length>0,'verified no-provider WhatsApp response');
    await expect(state).toHaveText(data.status);
    await expect(wa.locator('.connection-panel')).toBeVisible();
    await expect(wa.locator('.connection-panel dd').nth(1)).toHaveText(data.numeroTelefonoE164);
    await expect(wa.getByRole('img',{name:'QR no disponible'})).toBeVisible();
  }else{
    check(waResponse.status()===404,'WhatsApp configured or verified absent');
    await expect(wa.getByRole('alert')).toContainText('La empresa no tiene una configuración activa');
    await expect(state).toHaveText('SIN CONSULTAR');
  }
  await expect(wa.locator('.qr')).toHaveCount(0);
  // The deployed controller checks the authorized tenant before querying any
  // other tenant or provider. This intentionally mismatched body must be denied.
  const mismatch=tenant==='2147483647'?2147483646:2147483647;
  const denied=await page.request.post(FRONT+'/api'+waPath,{
    headers:{authorization:auth.authorization,'x-empresa-id':tenant,'content-type':'application/json'},
    data:{empresaId:mismatch},maxRedirects:0,timeout:30000,failOnStatusCode:false
  });
  check(denied.status()===403&&header(denied,'x-solqaryn-environment')==='QA','mismatched WhatsApp tenant must be denied');
  await denied.dispose();
  await geometry(page,'WhatsApp corrected surface',button);
  const subMatch=url=>url.origin===FRONT&&url.pathname==='/api'+subPath;
  let subFailures=0;
  const failSub=async route=>{
    if(route.request().method()!=='GET')return route.fallback();
    subFailures++;
    await route.fulfill({status:503,contentType:'application/json',body:JSON.stringify({detail:'QA temporal: suscripción no disponible'})});
  };
  await expect(refresh).toBeEnabled();
  await page.route(subMatch,failSub);
  try{
    await refresh.click();
    await expect(saas.getByRole('alert')).toContainText('QA temporal: suscripción no disponible');
    await expect(saas.locator('.subscription')).toHaveCount(0);
    await expect(saas.locator('form.onboarding-form')).toHaveCount(0);
    check(subFailures===1,'subscription failure recovered without onboarding');
  }finally{await page.unroute(subMatch,failSub);}
  const observed=new Map();
  const collect=r=>{
    const u=new URL(r.url());
    if(u.origin===FRONT&&r.request().method()==='GET'&&
      [limitsPath,...moduleKeys.map(modulePath)].some(p=>u.pathname==='/api'+p))observed.set(u.pathname,r);
  };
  page.on('response',collect);
  let populated=false, modules=0, filtered=false;
  try{
    const [response]=await Promise.all([waitGet(page,subPath),saas.getByRole('button',{name:'Reintentar'}).click()]);
    await access(response);
    check([200,404].includes(response.status()),'subscription recovered real response');
    populated=response.status()===200;
    if(populated){
      const sub=await envelope(response,subPath);
      check(Number.isSafeInteger(sub.id)&&sub.id>0&&typeof sub.planNombre==='string'&&typeof sub.planCodigo==='string'&&Number.isFinite(Date.parse(sub.inicioUtc)),'valid subscription data');
      await expect(saas.locator('.subscription h3')).toHaveText(sub.planNombre);
      await expect(saas.locator('.plan-code')).toHaveText(sub.planCodigo);
      await expect(saas.locator('form.onboarding-form')).toHaveCount(0);
      await expect.poll(()=>moduleKeys.every(k=>observed.has('/api'+modulePath(k)))&&observed.has('/api'+limitsPath),{timeout:45000}).toBe(true);
      await expect(saas.locator('.module-tile')).toHaveCount(4);
      for(let i=0;i<moduleKeys.length;i++){
        const key=moduleKeys[i];
        const value=await envelope(observed.get('/api'+modulePath(key)),modulePath(key));
        check(value.moduloClave===key&&typeof value.habilitado==='boolean','entitlement identity');
        const control=saas.locator('.module-tile').nth(i).locator('button');
        if(value.habilitado)await expect(control).toBeEnabled();else await expect(control).toBeDisabled();
        modules++;
      }
      const limits=await envelope(observed.get('/api'+limitsPath),limitsPath);
      check(Array.isArray(limits.items)&&Number.isSafeInteger(limits.total)&&limits.total>=limits.items.length,'limits response');
      await expect(saas.locator('.table-wrap tbody tr')).toHaveCount(limits.items.length);
      const filter=saas.locator('form.filter');
      const key=filter.locator('input[formcontrolname="clave"]');
      const filterButton=filter.getByRole('button',{name:'Filtrar'});
      const noMatch='QA_NO_MATCH_8126DF61';
      await key.fill(noMatch);
      const [none]=await Promise.all([waitGet(page,limitsPath,{clave:noMatch},200),filterButton.click()]);
      const result=await envelope(none,limitsPath);
      check(Array.isArray(result.items)&&result.items.length===0&&result.total===0,'real empty filtered limits');
      await expect(saas.getByText('No hay límites para el filtro indicado.',{exact:true})).toBeVisible();
      await key.fill('');
      const [all]=await Promise.all([waitGet(page,limitsPath,{},200),filterButton.click()]);
      const recovered=await envelope(all,limitsPath);
      check(Array.isArray(recovered.items)&&Number.isSafeInteger(recovered.total),'real limits recovery');
      await expect(saas.locator('.table-wrap tbody tr')).toHaveCount(recovered.items.length);
      filtered=true;
    }else{
      await expect(saas.locator('.empty')).toContainText('Esta empresa aún no tiene una suscripción');
      await expect(saas.locator('.subscription')).toHaveCount(0);
      if(can(grants,{module:'Configuracion'},'Crear')){
        const form=saas.locator('form.onboarding-form');
        await expect(form).toBeVisible();
        await expect(form.getByRole('button',{name:'Iniciar suscripción'})).toBeDisabled();
      }else await expect(saas.locator('form.onboarding-form')).toHaveCount(0);
    }
    await geometry(page,'SaaS corrected surface',refresh);
  }finally{page.off('response',collect);}
  console.log('QA_LOTE30_SURFACES_REQUIRED=PASS whatsapp='+waResponse.status()+' saasPopulated='+populated+' modules='+modules+' filtered='+filtered+' widths=32 mismatchedTenant=403');
  return {path:'/configuracion',whatsappStatus:waResponse.status(),whatsappRecovery:true,whatsappMismatchDenied:true,
    saasPopulated:populated,saasRecovery:true,modules,filtered,whatsappWidths:16,saasWidths:16};
}
