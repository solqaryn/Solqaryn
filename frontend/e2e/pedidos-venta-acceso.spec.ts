import { expect, Page, test } from '@playwright/test';

const ADMIN_USERNAME = process.env['PHASE7_ADMIN_USERNAME'] ?? 'e2e_admin';
const ADMIN_PASSWORD = process.env['PHASE7_ADMIN_PASSWORD'] ?? 'E2E.Admin#2026!';

type PermisoVentas =
  | 'Ventas:Ver'
  | 'Ventas:Crear'
  | 'Ventas:Editar'
  | 'Ventas:Confirmar'
  | 'Ventas:Anular'
  | 'Facturacion:Ver'
  | 'Facturacion:Crear'
  | 'MovimientosInventario:Confirmar';

async function loginConPermisos(page: Page, permisos: PermisoVentas[]): Promise<void> {
  await page.route('**/permisos/mis-permisos/empresa/*', async route => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        success: true,
        message: 'Permisos cargados',
        data: {
          esAdministrador: false,
          permisos: ['Dashboard:Ver', ...permisos]
        }
      })
    });
  });

  await page.goto('/login');
  await page.locator('input[formcontrolname="nombreUsuario"]').fill(ADMIN_USERNAME);
  await page.locator('input[formcontrolname="password"]').fill(ADMIN_PASSWORD);
  await page.locator('button[type="submit"]').click();
  await expect(page).toHaveURL(/\/dashboard(?:\?|$)/, { timeout: 20_000 });
}

async function mockPedidosVenta(page: Page, confirmado = false, facturado = false): Promise<void> {
  await page.route(/\/pedidos-venta(?:\/1)?(?:\?.*)?$/, async route => {
    const request = route.request();
    const url = new URL(request.url());
    const esApiPedido = request.resourceType() !== 'document'
      && (url.pathname === '/pedidos-venta' || url.pathname === '/pedidos-venta/1');

    if (!esApiPedido) {
      await route.continue();
      return;
    }

    if (url.pathname === '/pedidos-venta/1') {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          success: true,
          message: 'Pedido cargado',
          data: {
            id: 1,
            cotizacionId: 10,
            clienteId: 20,
            clienteNombreSnapshot: 'Cliente Test',
            clienteDocumentoSnapshot: '0801199912345',
            estado: confirmado ? 2 : 1,
            facturado, facturaId: facturado ? 23 : null, ventaId: facturado ? 22 : null,
            observaciones: null,
            fechaConfirmacionUtc: null,
            fechaAnulacionUtc: null,
            motivoAnulacion: null,
            subtotal: 100,
            descuento: 0,
            impuesto: 0,
            total: 100,
            detalles: []
          }
        })
      });
      return;
    }

    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        success: true,
        message: 'Pedidos cargados',
        data: {
          items: [],
          page: 1,
          pageSize: 10,
          totalCount: 0,
          totalPages: 0
        }
      })
    });
  });
}

test.describe('PedidoVenta - seguridad frontend', () => {
  test('redirige a login cuando no existe sesión autenticada', async ({ page }) => {
    await page.goto('/pedidos-venta');
    await expect(page).toHaveURL(/\/login(?:\?|$)/);
  });

  test('deniega el listado a un usuario sin Ventas:Ver', async ({ page }) => {
    await loginConPermisos(page, []);
    await page.goto('/pedidos-venta');

    await expect(page).toHaveURL(/\/dashboard(?:\?|$)/);
    await expect(page).not.toHaveURL(/\/pedidos-venta(?:\?|$)/);
  });

  test('respeta Ventas:Crear en la acción Nuevo pedido', async ({ page }) => {
    await mockPedidosVenta(page);
    await loginConPermisos(page, ['Ventas:Ver']);
    await page.goto('/pedidos-venta');

    await expect(page.getByRole('heading', { name: 'Pedidos de venta' })).toBeVisible();
    await expect(page.getByRole('link', { name: /Nuevo pedido/ })).toHaveCount(0);

    await page.unroute('**/permisos/mis-permisos/empresa/*');
  });

  test('muestra Nuevo pedido cuando existe Ventas:Crear', async ({ page }) => {
    await mockPedidosVenta(page);
    await loginConPermisos(page, ['Ventas:Ver', 'Ventas:Crear']);
    await page.goto('/pedidos-venta');

    await expect(page.getByRole('link', { name: /Nuevo pedido/ })).toBeVisible();
  });

  test('oculta acciones mutativas del detalle sin permisos', async ({ page }) => {
    await mockPedidosVenta(page);
    await loginConPermisos(page, ['Ventas:Ver']);
    await page.goto('/pedidos-venta/1');

    await expect(page.getByRole('heading', { name: 'Pedido PED-1' })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Editar' })).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Confirmar' })).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Anular' })).toHaveCount(0);
  });

  test('muestra Editar y Confirmar solo con permisos del lifecycle en Borrador', async ({ page }) => {
    await mockPedidosVenta(page);
    await loginConPermisos(page, ['Ventas:Ver', 'Ventas:Editar', 'Ventas:Confirmar']);
    await page.goto('/pedidos-venta/1');

    await expect(page.getByRole('link', { name: 'Editar' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Confirmar' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Anular' })).toHaveCount(0);
  });

  const grants: PermisoVentas[] = ['Ventas:Ver','Ventas:Crear','Ventas:Confirmar','Facturacion:Ver','Facturacion:Crear','MovimientosInventario:Confirmar'];

  test('no habilita facturación sin permiso fiscal', async ({page}) => {
    await mockPedidosVenta(page,true);
    await loginConPermisos(page,['Ventas:Ver','Ventas:Crear','Ventas:Confirmar']);
    await page.goto('/pedidos-venta/1');
    await expect(page.getByRole('heading',{name:'Pedido PED-1'})).toBeVisible();
    await expect(page.getByRole('button',{name:'Facturar pedido',exact:true})).toHaveCount(0);
  });

  test('factura con total esperado y conserva el enlace sin registrar cobro', async ({page}) => {
    await mockPedidosVenta(page,true);
    await page.route('**/metodos-pago/activos',route=>route.fulfill({status:200,contentType:'application/json',body:JSON.stringify({success:true,data:[{id:1,codigo:'Efectivo',nombre:'Efectivo',activo:true,orden:10}]})}));
    let solicitudes = 0;
    await page.route('**/pedidos-venta/1/facturar',async route=>{
      solicitudes++;
      expect(route.request().method()).toBe('POST');
      expect(route.request().postDataJSON()).toEqual({metodoPago:'Efectivo',totalEsperado:100});
      await route.fulfill({status:200,contentType:'application/json',body:JSON.stringify({success:true,data:{id:22,facturaId:23,numeroFactura:'FAC-000023',total:100}})});
    });
    await loginConPermisos(page,grants);
    await page.goto('/pedidos-venta/1');
    await page.getByRole('button',{name:'Facturar pedido',exact:true}).click();
    await expect(page.getByRole('dialog')).toContainText('No se efectuará ningún cobro');
    await page.getByRole('button',{name:'Emitir factura'}).click();
    await expect(page.getByRole('heading',{name:'Pedido facturado'})).toBeVisible();
    await expect(page.getByRole('link',{name:/Ver factura/})).toHaveAttribute('href','/facturas/23');
    await expect(page.getByRole('button',{name:'Facturar pedido',exact:true})).toHaveCount(0);
    expect(solicitudes).toBe(1);
  });

  test('pedido facturado conserva enlace y no permite facturar ni anular nuevamente',async ({page})=>{
    await mockPedidosVenta(page,true,true);
    await loginConPermisos(page,[...grants,'Ventas:Anular']);
    await page.goto('/pedidos-venta/1');
    await expect(page.getByRole('link',{name:/Ver factura/})).toBeVisible();
    await expect(page.getByRole('button',{name:'Facturar pedido',exact:true})).toHaveCount(0);
    await expect(page.getByRole('button',{name:'Anular',exact:true})).toHaveCount(0);
  });
});
