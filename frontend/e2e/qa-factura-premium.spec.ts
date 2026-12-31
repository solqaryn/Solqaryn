import { test, expect } from './tenant-aware-test';
import type { Page } from '@playwright/test';

function factura(envio = false) {
  return { id:42,ventaId:41,numeroVentaOrigen:'V-QA-41',numeroFactura:'F-QA-42',numeroSerieInterna:'S-QA-42',
    fechaEmision:'2026-12-31T10:00:00Z',estado:'Emitida',moneda:'HNL',empresaNombre:'Empresa sintética A',
    empresaRTN:'RTN QA emisor',clienteNombre:'Cliente QA',clienteTelefono:'+50499990001',clienteCorreo:'cliente@example.test',
    clienteIdentidadORTN:'RTN QA cliente',vendedorNombreUsuario:'QA',importeBruto:1200,subtotal:1200,descuento:0,impuesto:180,
    impuestoIncluido:0,impuestoAdicional:180,costoEnvio: envio?20:0,costoEnvioId:envio?4:undefined,envioExonerado:false,
    total:envio?1400:1380,totalPagado:0,saldoPendiente:envio?1400:1380,metodoPago:'Efectivo',estadoPago:'Pendiente',
    detalles:[{productoId:1,productoNombre:'Bolso QA',productoCodigo:'BOL-001',varianteSku:'BOL-001',productoMarca:'Marca QA',productoModelo:'Modelo QA',cantidad:1,precioUnitario:600,descuento:0,impuesto:90,subtotal:600,totalLinea:690},{productoId:2,productoNombre:'Bolso QA',productoCodigo:'BOL-002',varianteSku:'SKU-002',productoMarca:'Marca QA',productoModelo:'Modelo QA',cantidad:1,precioUnitario:600,descuento:0,impuesto:90,subtotal:600,totalLinea:690}],
    pagos:[],descuentosAplicados:[],impuestosAplicados:[{impuestoId:1,nombre:'ISV',tasa:15,baseImponible:1200,monto:180}] };
}

const perfiles = ['a4','carta','legal','oficio','a5','pos58','pos80'];
async function preparar(page: Page, empresaid: number, restringido = false) {
  const esB = empresaid === 202;
  const marca = esB ? 'Empresa sintética B' : 'Empresa sintética A';
  const color = esB ? '#7c3aed' : '#08665c';
  const logo = '/qa-logo-' + empresaid + '.svg';
  const f = { ...factura(esB), empresaNombre:marca, empresaLogoUrl:logo,
    clienteNombre:esB?'Cliente B QA':'Cliente A QA',
    clienteTelefono:esB?'+50499990002':'+50499990001',
    clienteCorreo:esB?'cliente-b@example.test':'cliente-a@example.test' };
  const intentos: string[] = [];
  await page.addInitScript(({empresaid})=>{
    localStorage.setItem('solqaryn_token','qa-factura-token-visual');
    localStorage.setItem('solqaryn_user','qa-factura');
    localStorage.setItem('solqaryn_nombre_completo','QA Factura');
    localStorage.setItem('solqaryn_rol','QA');
    localStorage.setItem('solqaryn_expira_en',new Date(Date.now()+8*3600000).toISOString());
    localStorage.setItem('solqaryn_empresa_solicitada_id',String(empresaid));
    localStorage.removeItem('solqaryn_factura_formato_pdf');
  },{empresaid});
  await page.route('**/*', async route=>{
    const u = new URL(route.request().url());
    const method = route.request().method();
    const p = u.pathname;
    if(u.hostname==='127.0.0.1' && u.port==='4200'){
      if(p===logo) return route.fulfill({contentType:'image/svg+xml',body:`<svg xmlns="http://www.w3.org/2000/svg" width="88" height="48"><rect width="88" height="48" rx="8" fill="${color}"/><text x="12" y="31" fill="white" font-size="20">QA ${esB?'B':'A'}</text></svg>`});
      return route.continue();
    }
    if(!(u.hostname==='localhost' && u.port==='5005')) return route.abort();
    const headers = {'access-control-allow-origin':'http://127.0.0.1:4200','access-control-allow-headers':'authorization, content-type, x-empresa-id, accept','access-control-allow-methods':'GET, OPTIONS','content-type':'application/json'};
    if(method==='OPTIONS') return route.fulfill({status:204,headers});
    if(method!=='GET' || /\/pdf$/.test(p)){intentos.push(method+' '+p);return route.fulfill({status:403,headers,body:'{"success":false}'});}
    let data: unknown;
    if(p==='/tenant-context/'+empresaid) data={empresaId:empresaid,usuarioId:1,rolId:1,rolNombre:'QA',esAdministrador:false};
    else if(p==='/permisos/mis-permisos/empresa/'+empresaid) data={esAdministrador:false,permisos:restringido?['Facturacion:Ver']:['Facturacion:Ver','Facturacion:Imprimir','Facturacion:Exportar','Facturacion:Compartir']};
    else if(p==='/tenant-context/'+empresaid+'/identidad') data={empresaId:empresaid,nombre:marca,logoUrl:logo,moneda:'HNL',zonaHoraria:'America/Tegucigalpa',locale:'es-HN'};
    else if(p==='/tenant-context/'+empresaid+'/tema'||p==='/tema-visual') data={colorPrimario:color,botonesPrincipales:color,colorSecundario:color,colorAcento:color,fondoPrincipal:'#f5f7fa',fondoTarjetas:'#ffffff',menuLateral:'#182536',barraSuperior:'#ffffff',encabezados:'#182536',textoPrincipal:'#182536',textoSecundario:'#4b5563'};
    else if(p==='/facturas/42') data=f;
    else if(p==='/facturas/formatos-pdf'||p==='/facturas/42/historial-envios') data=[];
    else if(p==='/facturas/correo/estado') data={configurado:false,host:'',puerto:0,modoSeguridad:'No habilitado',remitenteEnmascarado:'',timeoutSegundos:0,mensaje:'Sin proveedor habilitado'};
    else return route.fulfill({status:404,headers,body:'{"success":false}'});
    return route.fulfill({status:200,headers,body:JSON.stringify({success:true,data})});
  });
  await page.goto('/facturas/42');
  const hoja=page.locator('.invoice-workspace .factura-sheet');
  await expect(hoja).toBeVisible();
  await expect(hoja).toContainText(marca);
  await expect(hoja).toContainText('RTN QA emisor');
  await expect(hoja.locator('.codigo-comercial')).toHaveCount(2);
  await expect(hoja.locator('.codigo-comercial').first()).toHaveText('Código: BOL-001');
  await expect(hoja.locator('.codigo-comercial').last()).toContainText('Código: BOL-002');
  await expect(hoja).toContainText('No constituye comprobante fiscal autorizado');
  await expect(hoja.locator('img')).toHaveAttribute('src',logo);
  await expect.poll(()=>hoja.locator('img').evaluate((img:HTMLImageElement)=>img.complete&&img.naturalWidth>0)).toBe(true);
  await expect.poll(()=>page.evaluate(()=>getComputedStyle(document.documentElement).getPropertyValue('--color-primary').trim())).toBe(color);
  if(esB) await expect(hoja.locator('.resumen')).toContainText('Costo de envío');
  else await expect(hoja.locator('.resumen')).not.toContainText('Costo de envío');
  return {hoja,f,intentos,color};
}

for(const empresaid of [195,202]) for(const width of [320,390,768,1280]) {
  test('factura premium '+empresaid+' '+width, async ({page}, info)=>{
    await page.setViewportSize({width,height:900});
    const {f,intentos}=await preparar(page,empresaid);
    const aside=page.locator('.invoice-aside');
    const hoja=page.locator('.invoice-workspace .factura-sheet');
    await expect(aside).toBeVisible();
    await expect(aside.getByRole('button',{name:'Compartir por WhatsApp'})).toBeVisible();
    await expect.poll(()=>page.evaluate(()=>document.documentElement.scrollWidth <= innerWidth+1)).toBe(true);
    await expect(aside.locator('button.action-icon svg')).toHaveCount(4);
    await expect.poll(()=>hoja.evaluate(el=>parseFloat(getComputedStyle(el).minWidth)>=680)).toBe(true);
    const escala=page.getByRole('button',{name:'Restablecer zoom'});
    const antes=await escala.innerText();
    await page.getByRole('button',{name:'Aumentar zoom'}).click();
    await expect(escala).not.toHaveText(antes);
    await escala.click();
    await expect(escala).toHaveText(antes);
    await page.screenshot({path:info.outputPath('detalle.png'),fullPage:true});
    const whatsapp=aside.getByRole('button',{name:'Compartir por WhatsApp'});
    await whatsapp.click();
    const dialog=page.getByRole('dialog');
    await expect(dialog).toBeVisible();
    await expect(dialog.locator('.factura-sheet')).toContainText(f.empresaNombre);
    await expect(dialog).toContainText(f.clienteTelefono);
    await expect(dialog.getByRole('button',{name:'Cerrar vista previa'}).locator('svg')).toBeVisible();
    await expect.poll(()=>dialog.locator('.dialog-settings').evaluate(el=>el.scrollWidth <= el.clientWidth+1)).toBe(true);
    await expect(dialog.getByRole('button',{name:'Preparar enlace'})).toBeVisible();
    await expect.poll(()=>dialog.evaluate(e=>e.contains(document.activeElement))).toBe(true);
    await page.screenshot({path:info.outputPath('whatsapp.png')});
    await page.keyboard.press('Escape');
    await expect(dialog).toHaveCount(0);
    await aside.getByRole('button',{name:'Enviar por correo'}).click();
    await expect(dialog).toBeVisible();
    await expect(dialog.getByLabel('Correo del destinatario')).toHaveValue(f.clienteCorreo);
    await expect.poll(()=>dialog.locator('.dialog-settings').evaluate(el=>el.scrollWidth <= el.clientWidth+1)).toBe(true);
    await expect(dialog.getByRole('button',{name:'Enviar',exact:true})).toBeDisabled();
    await page.screenshot({path:info.outputPath('correo.png')});
    await dialog.getByRole('button',{name:'Cerrar vista previa'}).click();
    await aside.getByRole('button',{name:'Configurar impresión'}).first().click();
    await expect(dialog).toBeVisible();
    await expect(dialog.locator('input[type=radio]')).toHaveCount(7);
    await expect.poll(()=>dialog.locator('.dialog-settings').evaluate(el=>el.scrollWidth <= el.clientWidth+1)).toBe(true);
    for(const formato of perfiles){
      await dialog.locator('input[value="'+formato+'"]').check();
      await expect(dialog.locator('.factura-sheet')).toHaveAttribute('data-formato',formato);
      if(formato==='a4'||formato==='pos58'||formato==='pos80') await page.screenshot({path:info.outputPath('impresion-'+formato+'.png')});
    }
    await expect(dialog.getByRole('button',{name:'Continuar a imprimir'})).toBeEnabled();
    await dialog.getByRole('button',{name:'Cerrar vista previa'}).click();
    await expect(dialog).toHaveCount(0);
    expect(intentos).toEqual([]);
  });
}

test('lector sin permisos no obtiene acciones de impresión ni difusión',async({page})=>{
  await page.setViewportSize({width:1280,height:900});
  const {hoja,intentos}=await preparar(page,195,true);
  await expect(hoja).toBeVisible();
  for(const name of ['Compartir por WhatsApp','Enviar por correo','Configurar impresión']) await expect(page.getByRole('button',{name})).toHaveCount(0);
  expect(intentos).toEqual([]);
});
