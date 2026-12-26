import { expect, Page, test } from '@playwright/test';

const empresaBase = {
  nombreComercial: 'Storefront Checkout Audit',
  nombreVisibleSistema: 'Storefront Checkout Audit',
  eslogan: 'Compra simple y segura',
  descripcionSistema: 'Tienda pública de auditoría',
  mensajeLogin: 'Administración',
  copyright: '© 2026 Storefront Checkout Audit',
  mostrarCopyright: true,
  usarAnioAutomaticoCopyright: true,
  encabezadoActivo: true,
  encabezadoTexto: 'Atención pública',
  piePaginaActivo: true,
  piePaginaTexto: 'Pie público',
  moneda: 'HNL',
  locale: 'es-HN',
  simboloMoneda: 'L',
  decimalesMoneda: 2,
  zonaHoraria: 'America/Tegucigalpa',
  formatoFecha: 'dd/MM/yyyy',
  whatsApp: '+50498765432'
};

const referenciaValidada = '0123456789abcdef0123456789abcdef';
const productoVarianteReal = 95010;
const modeloClaveReal = JSON.stringify([5010, 'Modelo auditoría', 'Marca real']);
const modeloClaveDemo = JSON.stringify([101, '8 GB / 256 GB', 'Demo']);

async function prepararEmpresa(page: Page, whatsApp: string | null = empresaBase.whatsApp): Promise<void> {
  // Regla sintética explícita de este escenario; no se consulta ni inventa una regla real.
  await page.route('http://localhost:5005/tienda/telefonia?*', async route => {
    await route.fulfill({ status: 200, contentType: 'application/json', headers: { 'Access-Control-Allow-Origin': '*' },
      body: JSON.stringify({ success: true, data: { total: 1, items: [{ id: 906, paisId: 1, pais: 'Honduras QA', isoAlfa2: 'HN', prefijoId: 1, prefijo: '504', version: 1, revision: 1, rangos: [{ prefijoNacional: '9', longitudMin: 8, longitudMax: 8, troncal: null }] }] } }) });
  });
  await page.route('http://localhost:5005/tienda/bootstrap', async route => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      headers: { 'Access-Control-Allow-Origin': '*' },
      body: JSON.stringify({ success: true, data: { identidad: { ...empresaBase, whatsApp }, tema: {}, categorias: [], destacados: [] } })
    });
  });
}

function productoReal(precio = 1750, stock = 3) {
  return {
    id: 501,
    slug: 'producto-checkout-real-501',
    nombre: 'Producto Checkout Real',
    descripcion: 'Producto real para auditar el checkout.',
    categoriaId: 21,
    categoriaNombre: 'Computadoras',
    marcaNombre: 'Marca real',
    precio,
    precioOferta: null,
    cantidadDisponible: stock,
    estaAgotado: stock <= 0,
    sku: 'SKU-501',
    activo: true,
    esDestacado: false,
    imagenes: [],
    modelos: [{
      productoVarianteId: productoVarianteReal,
      modeloId: 5010,
      modeloNombre: 'Modelo auditoría',
      marcaNombre: 'Marca real',
      sku: 'SKU-501-A',
      precio,
      cantidadDisponible: stock,
      estaAgotado: stock <= 0,
      imagenes: []
    }]
  };
}

async function mockCatalogoReal(page: Page, precio = 1750, stock = 3): Promise<void> {
  const producto = productoReal(precio, stock);
  await page.route('http://localhost:5005/tienda/productos?*', async route => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      headers: { 'Access-Control-Allow-Origin': '*' },
      body: JSON.stringify({ success: true, data: { items: [producto], page: 1, pageSize: 96, totalCount: 1 } })
    });
  });
  await page.route('http://localhost:5005/tienda/productos/contexto', async route => {
    const body = route.request().postDataJSON() as { productoIds?: number[] } | null;
    const ids = new Set(Array.isArray(body?.productoIds) ? body!.productoIds : []);
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      headers: { 'Access-Control-Allow-Origin': '*' },
      body: JSON.stringify({ success: true, data: ids.has(producto.id) ? [producto] : [] })
    });
  });
}

async function mockCheckoutValido(page: Page, total = 4200,
  resolverEnvio: (body: { envio?: { ciudad?: string } }) => number | null = () => 0): Promise<void> {
  await page.route('http://localhost:5005/tienda/checkout/validar', async route => {
    const costoEnvio = resolverEnvio(route.request().postDataJSON());
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      headers: { 'Access-Control-Allow-Origin': '*' },
      body: JSON.stringify({
        success: true,
        data: {
          validacionId: referenciaValidada,
          expiraUtc: new Date(Date.now() + 10 * 60 * 1000).toISOString(),
          subtotal: total,
          costoEnvio,
          tarifaEnvio: costoEnvio === null ? null : 'Tarifa general de prueba',
          total: total + (costoEnvio ?? 0),
          lineas: [{
            productoId: 501,
            productoVarianteId: productoVarianteReal,
            modeloId: 5010,
            nombre: 'Producto Checkout Real',
            modelo: 'Modelo auditoría',
            sku: 'SKU-501-A',
            unidades: 2,
            stockDisponible: 3,
            precioUnitario: total / 2,
            total
          }]
        }
      })
    });
  });
}

async function sembrarCarrito(page: Page, fuente: 'bd' | 'demo', modeloClave: string, productoId: number, unidades: number): Promise<void> {
  await page.addInitScript(({ key, value }) => localStorage.setItem(key, value), {
    key: `storefront:carrito:v2:0:${fuente}`,
    value: JSON.stringify([{ productoId, modeloClave, unidades }])
  });
}

async function llenarComprador(page: Page): Promise<void> {
  await page.getByRole('textbox', { name: 'Nombre completo' }).fill('Cliente Auditoría');
  await page.getByRole('textbox', { name: 'Teléfono' }).fill('+504 9999-1111');
  await page.getByRole('combobox', { name: 'Regla vigente' }).selectOption('906');
  await page.getByRole('textbox', { name: 'Correo electrónico' }).fill('cliente@example.com');
  await page.getByRole('textbox', { name: 'Notas para el comercio' }).fill('Entregar por la tarde.');
}

const fiscalE2e = { version: 1, importeProductos: 4400, subtotal: 4200, totalDescuento: 200, impuestoIncluido: 0, impuestoAdicional: 630,
  impuestos: [{ nombre: 'Impuesto QA', codigo: 'ISV', monto: 630, incluidoEnPrecio: false }] };
const huellaFiscalE2e = 'f'.repeat(64);
async function mockPedidoPersistido(page: Page, productoId: number, varianteId: number, nombre: string, cantidad: number, precio: number, envio: number, modelo: string | null = null, conFiscal = false) {
  let clave = '';
  const pedido = { id: 1234, estado: 'Borrador', moneda: 'HNL', subtotal: cantidad * precio, costoEnvio: envio,
    total: cantidad * precio + envio + (conFiscal ? fiscalE2e.impuestoAdicional : 0), fiscal: conFiscal ? fiscalE2e : undefined, tarifaEnvio: 'Tarifa general de prueba', fechaUtc: new Date().toISOString(),
    lineas: [{ productoId, productoVarianteId: varianteId, nombre, modelo, cantidad, precioUnitario: precio, total: cantidad * precio }] };
  await page.route('**/tienda/cuenta/pedidos/checkout**', async route => {
    const headers = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*', 'Access-Control-Allow-Methods': 'POST,GET,OPTIONS' };
    if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 204, headers });
    const recibida = route.request().headers()['x-storefront-order-key'];
    expect(recibida).toMatch(/^[a-f0-9]{64}$/);
    if (route.request().method() === 'POST') {
      const body = route.request().postDataJSON();
      expect(body.checkout.items[0]).toMatchObject({ productoId, productoVarianteId: varianteId, unidades: cantidad });
      expect(body.subtotalEsperado).toBe(pedido.subtotal);
      expect(body.envioEsperado).toBe(envio);
      expect(body.monedaEsperada).toBe('HNL');
      expect(body.telefonoEntrada).toMatchObject({ reglaId: 906, revision: 1, valor: '+504 9999-1111' });
      if (conFiscal) {
        expect(body.huellaFiscalEsperada).toBe(huellaFiscalE2e);
        expect(body.totalEsperado).toBe(pedido.total);
      }
      clave = recibida;
    } else {
      expect(recibida).toBe(clave);
    }
    await route.fulfill({ status: route.request().method() === 'POST' ? 201 : 200, contentType: 'application/json', headers,
      body: JSON.stringify({ success: true, data: pedido }) });
  });
}

test.describe('Storefront Fase 6 — checkout y pedido', () => {
  test.describe.configure({ retries: 0 });

  test('checkout vacío bloquea la compra y no inventa un pedido', async ({ page }) => {
    await prepararEmpresa(page);
    await page.goto('/tienda/checkout');

    await expect(page).toHaveURL(/\/tienda\/checkout$/);
    await expect(page.getByRole('heading', { level: 1, name: 'Confirma tus datos y tu forma de compra' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Tu carrito está vacío' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Preparar pedido por WhatsApp' })).toHaveCount(0);
    await expect(page.getByText(/Fase 6/)).toHaveCount(0);
  });

  test('variante física con modelo general llega exacta al checkout y habilita WhatsApp', async ({ page }) => {
    await prepararEmpresa(page);
    let consultasContactoGlobal = 0;
    await page.route('**/whatsapp/publico', route => {
      consultasContactoGlobal++;
      return route.abort();
    });
    const varianteId = 95011;
    const productoId = 509;
    const producto = {
      id: productoId,
      slug: 'uat-modelo-general-509',
      nombre: 'UAT Modelo General',
      descripcion: '',
      categoriaId: null,
      categoriaNombre: null,
      marcaNombre: 'Samsung',
      modeloNombre: '',
      precio: 150,
      precioOferta: null,
      cantidadDisponible: 10,
      estaAgotado: false,
      estadoDisponibilidad: 'Disponible',
      sku: 'UAT-GENERAL',
      activo: true,
      esDestacado: false,
      imagenes: [],
      modelos: [{
        productoVarianteId: varianteId,
        modeloId: null,
        modeloNombre: null,
        marcaNombre: 'Samsung',
        sku: 'UAT-GENERAL',
        precio: 150,
        cantidadDisponible: 10,
        estaAgotado: false,
        estadoDisponibilidad: 'Disponible',
        imagenes: []
      }]
    };

    await sembrarCarrito(page, 'bd', `variante:${varianteId}`, productoId, 1);
    await mockPedidoPersistido(page, productoId, varianteId, 'UAT Modelo General', 1, 150, 0);
    let requestContexto: unknown = null;
    await page.route('http://localhost:5005/tienda/productos/contexto', route => {
      requestContexto = route.request().postDataJSON();
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        headers: { 'Access-Control-Allow-Origin': '*' },
        body: JSON.stringify({ success: true, data: [producto] })
      });
    });

    let requestCheckout: unknown = null;
    await page.route('http://localhost:5005/tienda/checkout/validar', route => {
      requestCheckout = route.request().postDataJSON();
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        headers: { 'Access-Control-Allow-Origin': '*' },
        body: JSON.stringify({
          success: true,
          data: {
            validacionId: referenciaValidada,
            expiraUtc: new Date(Date.now() + 10 * 60 * 1000).toISOString(),
            subtotal: 150,
            costoEnvio: 0,
            tarifaEnvio: 'Tarifa general de prueba',
            total: 150,
            lineas: [{
              productoId,
              productoVarianteId: varianteId,
              modeloId: null,
              nombre: 'UAT Modelo General',
              modelo: null,
              sku: 'UAT-GENERAL',
              unidades: 1,
              stockDisponible: 10,
              precioUnitario: 150,
              total: 150
            }]
          }
        })
      });
    });

    await page.goto('/tienda/checkout?fuente=bd');
    await expect(page.getByRole('heading', { name: 'Tu compra' })).toBeVisible();
    expect(requestContexto).toEqual({ productoIds: [productoId] });
    expect(requestCheckout).toEqual({
      items: [{
        productoId,
        productoVarianteId: varianteId,
        modeloId: null,
        modeloNombre: null,
        marcaNombre: null,
        unidades: 1
      }]
    });

    await llenarComprador(page);
    await page.getByRole('button', { name: 'Preparar pedido por WhatsApp' }).click();
    await page.getByRole('button', { name: 'Registrar pedido' }).click();
    const enlace = page.getByRole('link', { name: 'Abrir WhatsApp y continuar' });
    await expect(enlace).toBeVisible();
    const href = await enlace.getAttribute('href');
    expect(href).toBeTruthy();
    const destino = new URL(href!);
    expect(destino.origin).toBe('https://wa.me');
    expect(destino.pathname).toBe('/50498765432');
    expect(consultasContactoGlobal).toBe(0);
    const mensaje = destino.searchParams.get('text') || '';
    expect(mensaje).toContain('🛍️ *Nueva solicitud de compra — Storefront Checkout Audit*');
    expect(mensaje).toContain('📦 *Producto 1*');
    expect(mensaje).toContain('*UAT Modelo General*');
    expect(mensaje).toContain('SKU: UAT-GENERAL');
    expect(mensaje).toMatch(/🔗 Ver producto: http:\/\/(?:localhost|127\.0\.0\.1):4200\/tienda\/producto\/uat-modelo-general-509/);
    expect(mensaje).toContain('Cantidad: 1');
    expect(mensaje).toContain('Precio unitario:');
    expect(mensaje).toContain('💰 *TOTAL:');
    expect(mensaje).toContain('📝 *Nota del cliente*');
    expect(mensaje).toContain('✅ Solicitud generada desde *Storefront Checkout Audit*.');
  });

  test('QA visual: fuente real revalida en servidor sin enviar precio/stock y WhatsApp usa el total autoritativo', async ({ page }) => {
    await prepararEmpresa(page);
    await sembrarCarrito(page, 'bd', modeloClaveReal, 501, 2);
    await mockCatalogoReal(page, 1750, 3);
    await mockPedidoPersistido(page, 501, productoVarianteReal, 'Producto Checkout Real', 2, 2100, 37, 'Modelo auditoría', true);

    let requestCheckout: unknown = null;
    await page.route('http://localhost:5005/tienda/checkout/validar', async route => {
      requestCheckout = route.request().postDataJSON();
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        headers: { 'Access-Control-Allow-Origin': '*' },
        body: JSON.stringify({
          success: true,
          data: {
            validacionId: referenciaValidada,
            expiraUtc: new Date(Date.now() + 10 * 60 * 1000).toISOString(),
            subtotal: 4200,
            fiscal: fiscalE2e,
            huellaFiscal: huellaFiscalE2e,
            costoEnvio: 37,
            tarifaEnvio: 'Tarifa general de prueba',
            total: 4867,
            lineas: [{
              productoId: 501,
              productoVarianteId: productoVarianteReal,
              modeloId: 5010,
              nombre: 'Producto Checkout Real',
              modelo: 'Modelo auditoría',
              sku: 'SKU-501-A',
              unidades: 2,
              stockDisponible: 3,
              precioUnitario: 2100,
              total: 4200
            }]
          }
        })
      });
    });

    await page.goto('/tienda/checkout?fuente=bd');
    await expect(page.getByRole('heading', { name: 'Tu compra' })).toBeVisible();
    expect(requestCheckout).toEqual({
      items: [{
        productoId: 501,
        productoVarianteId: productoVarianteReal,
        modeloId: null,
        modeloNombre: null,
        marcaNombre: null,
        unidades: 2
      }]
    });
    expect(JSON.stringify(requestCheckout)).not.toMatch(/precio|stock|total/i);

    const resumen = page.locator('.summary-card');
    await expect(resumen).toContainText('Producto Checkout Real');
    await expect(resumen).toContainText('2 ×');
    await expect(resumen).toContainText('2,100');
    await expect(resumen).toContainText('4,200');
    await expect(resumen).toContainText('4,867');
    await expect(resumen).toContainText('Descuentos');
    await expect(resumen).toContainText('Impuestos adicionales');
    await expect(resumen).toContainText('Tarifa general de prueba');
    await expect(page.getByRole('button', { name: 'Tarjeta no disponible' })).toBeDisabled();

    await llenarComprador(page);
    await page.getByRole('button', { name: 'Preparar pedido por WhatsApp' }).click();
    await expect(page.getByRole('link', { name: 'Abrir WhatsApp y continuar' })).toHaveCount(0);
    await page.getByRole('button', { name: 'Registrar pedido' }).click();
    const enlace = page.getByRole('link', { name: 'Abrir WhatsApp y continuar' });
    await expect(enlace).toBeVisible();
    const href = await enlace.getAttribute('href');
    expect(href).toBeTruthy();
    const destino = new URL(href!);
    expect(destino.origin).toBe('https://wa.me');
    expect(destino.pathname).toBe('/50498765432');
    const mensaje = destino.searchParams.get('text') || '';
    expect(mensaje).toContain('🔖 *Referencia:* ERP-1234');
    expect(mensaje).toContain('Producto Checkout Real');
    expect(mensaje).toContain('🛍️ *Nueva solicitud de compra — Storefront Checkout Audit*');
    expect(mensaje).toContain('👤 *Cliente*');
    expect(mensaje).toContain('Cliente Auditoría');
    expect(mensaje).toContain('📱 *Teléfono:* +50499991111');
    expect(mensaje).toContain('✉️ *Correo:* cliente@example.com');
    expect(mensaje).toContain('SKU: SKU-501-A');
    expect(mensaje).toMatch(/🔗 Ver producto: http:\/\/(?:localhost|127\.0\.0\.1):4200\/tienda\/producto\/producto-checkout-real-501/);
    expect(mensaje).toContain('Cantidad: 2');
    expect(mensaje).toContain('Precio unitario:');
    expect(mensaje).toContain('Subtotal:');
    expect(mensaje).toContain('💰 *TOTAL:');
    expect(mensaje).toContain('4200.00 HNL');
    expect(mensaje).toContain('TOTAL: 4867.00 HNL');
    expect(mensaje).toContain('Impuestos adicionales');
    expect(mensaje).toContain('Costo de envío:');
    expect(mensaje).toContain('📝 *Nota del cliente*');
    expect(mensaje).toContain('Entregar por la tarde.');
    expect(mensaje).toContain('La empresa confirmará disponibilidad, entrega y condiciones antes de finalizar la compra.');
    expect(mensaje).not.toContain('La tienda confirmará');

    const piiAntes = await page.evaluate(() => ({
      local: Object.entries(localStorage).filter(([key]) => key.startsWith('storefront:')).map(([, value]) => value).join('\n'),
      recibos: Object.keys(sessionStorage).filter(key => key.startsWith('storefront:pedido:'))
    }));
    expect(piiAntes.local).not.toContain('Cliente Auditoría');
    expect(piiAntes.local).not.toContain('cliente@example.com');
    expect(piiAntes.local).not.toContain('99991111');
    expect(piiAntes.recibos).toHaveLength(0);

    await page.getByRole('button', { name: 'Ver pedido registrado' }).click();
    await expect(page).toHaveURL(/\/tienda\/pedido\/erp-1234$/);
    await expect(page.getByRole('heading', { level: 1, name: 'Tu pedido quedó registrado' })).toBeVisible();
    await expect(page.locator('.reference-box')).toContainText('erp-1234');
    await expect(page.locator('.total-box')).toContainText('Impuestos adicionales');
    await expect(page.locator('.total-box')).toContainText('4,867');
    await page.reload();
    await expect(page.getByRole('heading', { level: 1, name: 'Tu pedido quedó registrado' })).toBeVisible();
    const guardado = await page.evaluate(() => JSON.stringify(Object.entries(sessionStorage)));
    expect(guardado).not.toContain('Cliente Auditoría');
    expect(guardado).not.toContain('cliente@example.com');
    expect(guardado).not.toContain('99991111');
  });

  test('QA visual: cotización de envío ausente bloquea la compra; cobertura nueva exige recalcular', async ({ page }) => {
    await prepararEmpresa(page);
    await sembrarCarrito(page, 'bd', modeloClaveReal, 501, 2);
    await mockCatalogoReal(page);
    await mockCheckoutValido(page, 4200, body => {
      expect(JSON.stringify(body)).not.toMatch(/precio|stock|total|monto|empresaId/i);
      return body.envio?.ciudad === 'Ciudad de prueba' ? 45 : null;
    });
    await page.goto('/tienda/checkout?fuente=bd');
    await expect(page.getByRole('heading', { name: 'Tu compra' })).toBeVisible();
    await expect(page.getByText('Por cotizar', { exact: true })).toBeVisible();
    const preparar = page.getByRole('button', { name: 'Preparar pedido por WhatsApp' });
    await expect(preparar).toBeDisabled();
    await page.getByRole('textbox', { name: 'Ciudad', exact: true }).fill('Ciudad de prueba');
    await page.getByRole('button', { name: 'Actualizar costo de envío' }).click();
    await expect(page.locator('.summary-card')).toContainText('4,245');
    await expect(preparar).toBeEnabled();
    await llenarComprador(page);
    await preparar.click();
    const enlace = page.getByRole('button', { name: 'Registrar pedido' });
    await expect(enlace).toBeVisible();
    await page.getByRole('textbox', { name: 'Ciudad', exact: true }).fill('Otra ciudad');
    await expect(enlace).toHaveCount(0);
    await expect(preparar).toBeDisabled();
    await expect(page.getByText('Por cotizar', { exact: true })).toBeVisible();
    await page.getByRole('button', { name: 'Actualizar costo de envío' }).click();
    await expect(page.getByText('Por cotizar', { exact: true })).toBeVisible();
    await expect(preparar).toBeDisabled();
  });

  test('QA visual: modificar contacto invalida el enlace de WhatsApp preparado', async ({ page }) => {
    await prepararEmpresa(page);
    await sembrarCarrito(page, 'bd', modeloClaveReal, 501, 2);
    await mockCatalogoReal(page);
    await mockCheckoutValido(page);
    await page.goto('/tienda/checkout?fuente=bd');
    await expect(page.getByRole('heading', { name: 'Tu compra' })).toBeVisible();
    await llenarComprador(page);
    const preparar = page.getByRole('button', { name: 'Preparar pedido por WhatsApp' });
    const enlace = page.getByRole('button', { name: 'Registrar pedido' });
    await preparar.click();
    await expect(enlace).toBeVisible();
    await page.getByRole('textbox', { name: 'Nombre completo' }).fill('Cliente actualizado QA');
    await expect(enlace).toHaveCount(0);
    await expect(page.getByText('Actualizaste tus datos. Prepara nuevamente la solicitud antes de abrir WhatsApp.')).toBeVisible();
    await preparar.click();
    await expect(enlace).toBeVisible();
    expect(await page.evaluate(() => Object.keys(sessionStorage).filter(key => key.startsWith('storefront:pedido:')).length)).toBe(0);
  });

  test('si vence la validación después de preparar WhatsApp bloquea la salida y exige revalidar', async ({ page }) => {
    await prepararEmpresa(page);
    await sembrarCarrito(page, 'bd', modeloClaveReal, 501, 2);
    await mockCatalogoReal(page, 1750, 3);
    await mockCheckoutValido(page);
    await page.goto('/tienda/checkout?fuente=bd');
    await llenarComprador(page);
    await page.getByRole('button', { name: 'Preparar pedido por WhatsApp' }).click();

    const enlace = page.getByRole('button', { name: 'Registrar pedido' });
    await expect(enlace).toBeVisible();
    let popups = 0;
    page.on('popup', popup => {
      popups += 1;
      void popup.close();
    });

    await page.evaluate(() => {
      const ahora = Date.now();
      Date.now = () => ahora + 11 * 60 * 1000;
    });
    await enlace.click();

    await expect(page).toHaveURL(/\/tienda\/checkout\?fuente=bd$/);
    await expect(page.getByText('La validación del carrito venció antes de abrir WhatsApp. Actualiza precios y existencias para continuar.')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Registrar pedido' })).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Preparar pedido por WhatsApp' })).toBeDisabled();
    expect(popups).toBe(0);
    const recibos = await page.evaluate(() => Object.keys(sessionStorage).filter(key => key.startsWith('storefront:pedido:')));
    expect(recibos).toHaveLength(0);
  });

  test('cambio de stock/precio devuelve conflicto y bloquea cualquier canal de salida', async ({ page }) => {
    await prepararEmpresa(page);
    await sembrarCarrito(page, 'bd', modeloClaveReal, 501, 2);
    await mockCatalogoReal(page, 1750, 3);
    await page.route('http://localhost:5005/tienda/checkout/validar', async route => {
      await route.fulfill({
        status: 409,
        contentType: 'application/json',
        headers: { 'Access-Control-Allow-Origin': '*' },
        body: JSON.stringify({ success: false, message: 'Cambió la existencia disponible. Actualiza el carrito antes de continuar.', data: null })
      });
    });

    await page.goto('/tienda/checkout?fuente=bd');
    await expect(page.getByRole('heading', { name: 'No podemos continuar todavía' })).toBeVisible();
    await expect(page.getByRole('alert')).toContainText('Cambió la existencia disponible');
    await expect(page.getByRole('button', { name: 'Preparar pedido por WhatsApp' })).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Ir al pago seguro' })).toHaveCount(0);

    const carrito = await page.evaluate(() => JSON.parse(localStorage.getItem('storefront:carrito:v2:0:bd') || '[]'));
    expect(carrito).toEqual([{ productoId: 501, modeloClave: `variante:${productoVarianteReal}`, unidades: 2 }]);
  });

  test('checkout de 51 líneas conserva todas las referencias y bloquea el envío al servidor', async ({ page }) => {
    await prepararEmpresa(page);
    await mockCatalogoReal(page);
    const productos = Array.from({ length: 51 }, (_, indice) => {
      const id = 501 + indice;
      const base = productoReal(100, 3);
      return { ...base, id, slug: 'checkout-limite-' + id, nombre: 'Checkout límite ' + id,
        sku: 'SKU-' + id, modelos: [{ ...base.modelos[0], productoVarianteId: 95010 + indice }] };
    });
    const referencias = productos.map(producto => ({
      productoId: producto.id, modeloClave: 'variante:' + producto.modelos[0].productoVarianteId, unidades: 1
    }));
    await page.addInitScript(referencias => {
      localStorage.setItem('storefront:carrito:v2:0:bd', JSON.stringify(referencias));
    }, referencias);
    let validaciones = 0;
    const headers = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Methods': 'POST, OPTIONS', 'Access-Control-Allow-Headers': 'Content-Type' };
    await page.route('http://localhost:5005/tienda/productos/contexto', async route => {
      if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 204, headers });
      const { productoIds } = route.request().postDataJSON() as { productoIds: number[] };
      return route.fulfill({ status: 200, headers, contentType: 'application/json',
        body: JSON.stringify({ success: true, data: productos.filter(producto => productoIds.includes(producto.id)) }) });
    });
    await page.route('http://localhost:5005/tienda/checkout/validar', async route => {
      if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 204, headers });
      validaciones++;
      return route.fulfill({ status: 400, headers, contentType: 'application/json', body: JSON.stringify({ success: false }) });
    });
    await page.goto('/tienda/checkout?fuente=bd');
    await expect(page.getByRole('heading', { name: 'No podemos continuar todavía' })).toBeVisible();
    await expect(page.getByRole('alert')).toContainText('hasta 50 líneas por pedido');
    await expect(page.getByRole('link', { name: 'Revisar carrito' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Preparar pedido por WhatsApp' })).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Ir al pago seguro' })).toHaveCount(0);
    expect(validaciones).toBe(0);
    expect(await page.evaluate(() => JSON.parse(localStorage.getItem('storefront:carrito:v2:0:bd') || '[]'))).toEqual(referencias);
  });

  test('demo valida formulario y finaliza en recibo efímero sin datos personales', async ({ page }) => {
    await prepararEmpresa(page);
    await sembrarCarrito(page, 'demo', modeloClaveDemo, 1, 1);
    await page.goto('/tienda/checkout');

    await expect(page.getByText('Modo demostración:')).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Tu compra' })).toBeVisible();
    await page.getByRole('button', { name: 'Simular continuación segura' }).click();
    await expect(page.getByText('Revisa los datos de contacto marcados antes de continuar.')).toBeVisible();
    await expect(page.getByText('Ingresa un nombre válido de al menos 2 caracteres.')).toBeVisible();

    await llenarComprador(page);
    await page.getByRole('button', { name: 'Simular continuación segura' }).click();
    await expect(page).toHaveURL(/\/tienda\/pedido\/demo-[a-z0-9]+$/i);
    await expect(page.getByRole('heading', { level: 1, name: 'Vista previa completada' })).toBeVisible();

    const recibos = await page.evaluate(() => Object.entries(sessionStorage)
      .filter(([key]) => key.startsWith('storefront:pedido:v1:'))
      .map(([, value]) => value));
    expect(recibos).toHaveLength(1);
    expect(recibos[0]).not.toContain('Cliente Auditoría');
    expect(recibos[0]).not.toContain('cliente@example.com');
    expect(recibos[0]).not.toContain('99991111');
  });

  test('referencia ausente o expirada no se presenta como pedido confirmado', async ({ page }) => {
    await prepararEmpresa(page);
    await page.goto('/tienda/pedido/referencia-inexistente-123');

    await expect(page.getByRole('heading', { level: 1, name: 'No encontramos una confirmación vigente en esta sesión' })).toBeVisible();
    await expect(page.getByText('La confirmación pudo vencer o haberse abierto en otro navegador. Si no finalizaste la compra en este navegador, no podemos comprobar aquí el estado del pedido.', { exact: true })).toBeVisible();
    await expect(page.locator('.success-icon')).toHaveCount(0);
  });

  test('checkout mantiene controles táctiles y sin overflow en 320px', async ({ page }) => {
    await prepararEmpresa(page);
    await sembrarCarrito(page, 'demo', modeloClaveDemo, 1, 1);
    await page.setViewportSize({ width: 320, height: 760 });
    await page.goto('/tienda/checkout');

    await expect(page.getByRole('button', { name: 'Preparar pedido por WhatsApp' })).toBeVisible();
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow).toBeLessThanOrEqual(1);
    await expect(page.getByRole('button', { name: 'Preparar pedido por WhatsApp' })).toHaveCSS('min-height', '44px');
    await expect(page.getByRole('button', { name: 'Simular continuación segura' })).toHaveCSS('min-height', '44px');
  });
});
