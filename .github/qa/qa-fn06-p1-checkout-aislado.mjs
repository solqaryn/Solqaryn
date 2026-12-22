
import { chromium, expect } from '@playwright/test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { writeFile } from 'node:fs/promises';

const ui = 'http://127.0.0.1:4200';
const api = 'http://localhost:5005';
assert.equal(process.env.GITHUB_REPOSITORY, 'solqaryn/Solqaryn');
assert.equal(process.env.GITHUB_REF, 'refs/heads/qa');
assert.equal(process.env.QA_P1_DB, 'solqaryn_qa_route_audit');
const [company, product, variant, stock] = (process.env.QA_P1_FIXTURE || '').split(',').map(Number);
assert.ok([company,product,variant,stock].every(n=>Number.isSafeInteger(n)&&n>0),'missing disposable fixture');
const productName = 'QAFN06P1 Producto';
const report = {scope:'isolated-browser-api-mysql', commit: process.env.GITHUB_SHA, checkouts:[], result:'FAIL'};
const sql = q => execFileSync('mysql',['--protocol=TCP','-h','127.0.0.1','-P','3306','-u','root','--ssl-mode=REQUIRED','-N','-B',process.env.QA_P1_DB,'-e',q],{encoding:'utf8'}).trim();
const money = n => Math.round(Number(n)*100);
const endpoint = r => new URL(r.url()).pathname;
async function body(response, stage, statuses=[200]) {
  const status = typeof response.status === 'function' ? response.status() : response.status;
  assert.ok(statuses.includes(status), stage + ': status '+status);
  const payload=await response.json(); assert.equal(payload.success,true,stage); assert.ok(payload.data,stage);
  return payload.data;
}
// El actor se crea únicamente en el MySQL efímero y solo puede leer Ventas.
const source=process.env.PHASE7_ADMIN_USERNAME;
assert.equal(source,'e2e_admin');
const grants=sql('SELECT COUNT(*) FROM Permisos WHERE Modulo=5 AND Accion=1 AND Ambito=1 AND Activo=1 AND Eliminado=0;');
assert.equal(grants,'1','un permiso Ventas.Ver de empresa');
assert.equal(sql("SELECT COUNT(*) FROM Usuarios WHERE NombreUsuario='e2e_admin';"),'1','identidad semilla local');
sql(`START TRANSACTION;
INSERT INTO Roles (Nombre,NombreNormalizado,Descripcion,EsSistema,EsAdministrador,Ambito,EmpresaId,Activo,Eliminado,FechaCreacion)
VALUES ('QA FN06 lector','QA FN06 LECTOR','Lectura ERP aislada',0,0,1,${company},1,0,UTC_TIMESTAMP(6));
SET @rol=LAST_INSERT_ID();
INSERT INTO RolPermisos (RolId,PermisoId)
SELECT @rol,Id FROM Permisos WHERE Modulo=5 AND Accion=1 AND Ambito=1 AND Activo=1 AND Eliminado=0;
INSERT INTO Usuarios (NombreUsuario,NombreCompleto,PasswordHash,RolId,Activo,Bloqueado,Eliminado,FechaCreacion)
SELECT 'qafn06lector','QA FN06 lector',PasswordHash,@rol,1,0,0,UTC_TIMESTAMP(6) FROM Usuarios WHERE NombreUsuario='e2e_admin';
SET @usuario=LAST_INSERT_ID();
INSERT INTO UsuarioEmpresas (UsuarioId,EmpresaId,RolId,Activa,FechaCreacion,FechaActualizacion)
VALUES (@usuario,${company},@rol,1,UTC_TIMESTAMP(6),UTC_TIMESTAMP(6));
COMMIT;`);
const login=await fetch(api+'/auth/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({nombreUsuario:'qafn06lector',password:process.env.PHASE7_ADMIN_PASSWORD})});
const jwt=(await body(login,'ERP synthetic session')).token;
assert.ok(typeof jwt==='string'&&jwt.length>20);
const tenant=await body(await fetch(api+'/tenant-context/'+company,{headers:{Authorization:'Bearer '+jwt,'X-Empresa-Id':String(company)}}),'membresia lector ERP');
assert.equal(tenant.empresaId,company);
const browser=await chromium.launch({headless:true});
const writes=new Set(['/tienda/productos/contexto','/tienda/checkout/validar','/tienda/cuenta/registrar','/tienda/cuenta/pedidos/checkout','/tienda/cuenta/logout']);
const identities=new Set();
try {
  for(const authenticated of [false,true]) {
    const persona=authenticated?'cuenta':'invitado';
    report.stage=persona;
    const ctx=await browser.newContext({viewport:{width:1280,height:920},serviceWorkers:'block'});
    let externalRequestsBlocked=0;
    let orderPosts=0;
    try {
      await ctx.route('**/*',async route=>{
        const req=route.request(), u=new URL(req.url()), verb=req.method();
        if(![ui,api].includes(u.origin)) {externalRequestsBlocked++; return route.abort('blockedbyclient');}
        if(verb==='GET'||verb==='OPTIONS'||verb==='HEAD') return route.continue();
        if(u.origin===api&&verb==='POST'&&writes.has(u.pathname)) {
          if(u.pathname==='/tienda/cuenta/pedidos/checkout') orderPosts++;
          return route.continue();
        }
        return route.abort('blockedbyclient');
      });
      const page=await ctx.newPage();
      const email='qa-fn06-'+persona+'-'+process.env.GITHUB_RUN_ID+'@example.invalid';
      const customerName='QA FN06 '+persona;
      if(authenticated) {
        await page.goto(ui+'/tienda/cuenta');
        await page.getByRole('tab',{name:'Crear cuenta'}).click();
        const form=page.locator('form').filter({has:page.locator('[formcontrolname="nombre"]')});
        await form.locator('[formcontrolname="nombre"]').fill(customerName);
        await form.locator('[formcontrolname="correo"]').fill(email);
        await form.locator('[formcontrolname="clave"]').fill('Qa!'+randomBytes(18).toString('hex'));
        const reg=page.waitForResponse(r=>endpoint(r)==='/tienda/cuenta/registrar'&&r.request().method()==='POST');
        await form.getByRole('button',{name:'Crear cuenta',exact:true}).click();
        await body(await reg,'registro cuenta');
        await expect(page.getByRole('button',{name:'Cerrar sesión'})).toBeVisible();
      }
      await page.goto(ui+'/tienda/productos');
      const card=page.locator('article.product-card').filter({hasText:productName});
      await expect(card).toHaveCount(1,{timeout:25000});
      await card.getByRole('link',{name:'Ver producto',exact:true}).click();
      await page.waitForURL('**/tienda/producto/*');
      await expect(page.getByRole('heading',{name:productName,exact:true})).toBeVisible();
      const add=page.locator('.add-main');
      await expect(add).toBeEnabled({timeout:20000});
      await add.click();
      // Real UI add; do not populate browser storage manually. Make a real
      // navigation to the cart and continue through its checkout action.
      await page.goto(ui+'/tienda/carrito');
      await expect(page.getByRole('heading',{name:productName,exact:true})).toBeVisible();
      await page.getByRole('link',{name:/continuar (?:con la compra|al checkout)/i}).click();
      await page.waitForURL('**/tienda/checkout');
      for(const [field,value] of Object.entries({nombre:customerName,correo:email,telefono:'00000000',departamento:'Francisco Morazan',ciudad:'Tegucigalpa',zona:'Zona QA',modalidad:'Entrega'})) {
        await page.locator('[formcontrolname="'+field+'"]').fill(value);
      }
      const quotation=page.waitForResponse(r=>endpoint(r)==='/tienda/checkout/validar'&&r.request().method()==='POST');
      await page.getByRole('button',{name:'Actualizar costo de envío'}).click();
      const quote=await body(await quotation,'cotizacion entrega');
      assert.equal(quote.lineas.length,1);
      assert.equal(quote.lineas[0].productoId,product);
      assert.equal(quote.lineas[0].productoVarianteId,variant);
      assert.equal(quote.lineas[0].unidades,1);
      assert.equal(money(quote.lineas[0].precioUnitario),10000);
      assert.equal(money(quote.costoEnvio),3725);
      assert.ok(typeof quote.huellaFiscal==='string'&&quote.huellaFiscal.length===64);
      await page.getByRole('button',{name:'Preparar pedido por WhatsApp'}).click();
      const registered=page.waitForResponse(r=>endpoint(r)==='/tienda/cuenta/pedidos/checkout'&&r.request().method()==='POST');
      await page.getByRole('button',{name:'Registrar pedido',exact:true}).click();
      const response=await registered;
      assert.equal(Boolean(response.request().headers()['x-storefront-session']),authenticated,'customer session mode');
      const posted=response.request().postDataJSON();
      assert.equal(posted.checkout.items[0].productoVarianteId,variant);
      assert.equal(posted.huellaFiscalEsperada,quote.huellaFiscal);
      const order=await body(response,'pedido nuevo',[201]);
      assert.ok(Number.isSafeInteger(order.id)&&order.id>0&&!identities.has(order.id),'independent order identity');
      identities.add(order.id);
      assert.equal(order.estado,'Borrador');
      assert.equal(money(order.total),money(quote.total));
      assert.equal(money(order.costoEnvio),3725);
      const read=page.waitForResponse(r=>endpoint(r)==='/tienda/cuenta/pedidos/checkout/'+order.id&&r.request().method()==='GET');
      await page.getByRole('button',{name:'Ver pedido registrado',exact:true}).click();
      await page.waitForURL('**/tienda/pedido/erp-'+order.id);
      const receipt=await body(await read,'recibo desde pantalla');
      assert.equal(receipt.id,order.id);
      assert.equal(money(receipt.total),money(quote.total));
      await expect(page.getByRole('heading',{name:'Tu pedido quedó registrado'})).toBeVisible();
      const receiptReload=page.waitForResponse(r=>endpoint(r)==='/tienda/cuenta/pedidos/checkout/'+order.id&&r.status()===200);
      await page.reload(); assert.equal((await body(await receiptReload,'recibo recargado')).id,order.id);
      if(authenticated) {
        const history=page.waitForResponse(r=>endpoint(r)==='/tienda/cuenta/pedidos'&&r.status()===200);
        await page.goto(ui+'/tienda/cuenta');
        assert.ok((await body(await history,'historial propio')).some(p=>p.id===order.id));
        await expect(page.locator('.orders-list summary').filter({hasText:'Pedido #'+order.id})).toBeVisible();
      }
      const erp=await body(await fetch(api+'/pedidos-venta/'+order.id,{headers:{Authorization:'Bearer '+jwt,'X-Empresa-Id':String(company)}}),'lectura ERP');
      assert.equal(erp.id,order.id); assert.ok([1,'Borrador'].includes(erp.estado));
      assert.equal(erp.cotizacionId,null);
      assert.equal(money(erp.total),money(quote.total));
      assert.equal(erp.detalles.length,1);
      assert.equal(erp.detalles[0].productoId,product);
      assert.equal(erp.detalles[0].productoVarianteId,variant);
      assert.equal(sql(`SELECT COUNT(*) FROM PedidosVenta p JOIN PedidoVentaDetalles d ON p.Id=d.PedidoVentaId JOIN Clientes c ON c.Id=p.ClienteId WHERE p.Id=${order.id} AND p.EmpresaId=${company} AND p.Estado=1 AND c.Correo='${email}' AND d.ProductoId=${product} AND d.ProductoVarianteId=${variant} AND d.Cantidad=1 AND d.PrecioUnitario=100 AND p.CostoEnvio=37.25 AND p.MonedaCheckout='HNL' AND JSON_VALID(p.EntregaCheckoutJson)=1;`),'1');
      assert.equal(sql(`SELECT COUNT(*) FROM ExistenciasVariante WHERE Id=${stock} AND StockFisico=3 AND StockReservado=0 AND StockDisponible=3;`),'1');
      assert.equal(orderPosts,1);
      report.checkouts.push({persona, order:order.id, product,variant,subtotal:quote.subtotal,shipping:quote.costoEnvio,total:quote.total, currency:order.moneda,erp:'PASS',receipt:'PASS',sql:'PASS', externalRequestsBlocked});
      console.log('QA_FN06_P1_'+(authenticated?'ACCOUNT':'GUEST')+'=PASS');
    } finally { await ctx.close(); }
  }
  assert.equal(report.checkouts.length,2);
  assert.equal(sql(`SELECT COUNT(*) FROM PedidoVentaDetalles WHERE ProductoVarianteId=${variant};`),'2');
  report.result='PASS';
} finally {
  await browser.close();
  await writeFile(process.env.RUNNER_TEMP+'/qa-fn06-p1-evidence.json',JSON.stringify(report,null,2)+'\n');
}
