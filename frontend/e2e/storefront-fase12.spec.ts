import { expect, Page, Route, test } from '@playwright/test';

const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, X-Empresa-Id, X-Storefront-Session, X-Storefront-Order-Key, Authorization' };

async function rutaCuenta(page: Page, url: string, handler: (route: Route) => Promise<void>): Promise<void> {
  await page.route(url, route => route.request().method() === 'OPTIONS'
    ? route.fulfill({ status: 204, headers: cors }) : handler(route));
}

function responderCuenta(route: Route, options: Parameters<Route['fulfill']>[0]): Promise<void> {
  return route.fulfill({ ...options, headers: { ...cors, ...options?.headers } });
}

const TOKEN = 'fase12_cliente_token_seguro_0123456789ABCDEF';
const empresa = {
  nombreComercial: 'Storefront Fase 12',
  nombreVisibleSistema: 'Administración interna',
  eslogan: 'Compra sin barreras',
  descripcionSistema: 'Administrativo',
  mensajeLogin: 'Administración',
  copyright: '© 2026 Storefront Fase 12',
  mostrarCopyright: true,
  usarAnioAutomaticoCopyright: true,
  encabezadoActivo: true,
  encabezadoTexto: 'Tienda pública',
  piePaginaActivo: true,
  piePaginaTexto: 'Tienda pública',
  moneda: 'HNL',
  locale: 'es-HN',
  simboloMoneda: 'L',
  decimalesMoneda: 2,
  zonaHoraria: 'America/Tegucigalpa',
  formatoFecha: 'dd/MM/yyyy'
};

const producto = {
  id: 11,
  slug: 'producto-cuenta-11',
  nombre: 'Producto Cuenta 11',
  descripcion: 'Producto vigente para recompra.',
  categoriaId: 5,
  categoriaNombre: 'Tecnología',
  marcaNombre: 'Marca Cuenta',
  precio: 150,
  cantidadDisponible: 3,
  estaAgotado: false,
  estadoDisponibilidad: 'Disponible',
  activo: true,
  esDestacado: true,
  imagenes: [],
  modelos: [{
    productoVarianteId: 111,
    modeloId: 51,
    modeloNombre: 'Modelo actual',
    marcaNombre: 'Marca Cuenta',
    sku: 'CTA-111',
    precio: 150,
    cantidadDisponible: 3,
    estaAgotado: false,
    estadoDisponibilidad: 'Disponible',
    imagenes: []
  }, {
    productoVarianteId: 112,
    modeloId: 52,
    modeloNombre: 'Modelo historico seguro',
    marcaNombre: 'Marca Cuenta',
    sku: 'CTA-112',
    precio: 175,
    cantidadDisponible: 2,
    estaAgotado: false,
    estadoDisponibilidad: 'Disponible',
    imagenes: []
  }]
};

const pedidoSinVariante = {
  id: 7002,
  estado: 'Confirmado',
  total: 175,
  fechaUtc: '2026-09-17T16:00:00Z',
  lineas: [{
    productoId: 11,
    productoVarianteId: null,
    nombre: 'Producto Cuenta 11',
    modelo: 'Modelo historico seguro',
    cantidad: 1,
    precioUnitario: 175,
    total: 175
  }]
};

const pedido = {
  id: 7001,
  estado: 'Confirmado',
  total: 200,
  fechaUtc: '2026-09-18T16:00:00Z',
  lineas: [{
    productoId: 11,
    productoVarianteId: 111,
    nombre: 'Producto Cuenta 11',
    modelo: 'Modelo anterior',
    cantidad: 2,
    precioUnitario: 100,
    total: 200
  }]
};

async function prepararBase(page: Page): Promise<void> {
  // La identidad pública autorizada no incluye el ID interno. La vista previa local utiliza clave neutra.
  await page.route('http://localhost:5005/tienda/bootstrap', route => route.fulfill({
    status: 200, contentType: 'application/json', headers: cors, body: JSON.stringify({ success: true, data: { identidad: empresa, tema: {}, categorias: [], destacados: [] } })
  }));
  await page.route('http://localhost:5005/whatsapp/publico', route => route.fulfill({
    status: 200, contentType: 'application/json', headers: cors, body: JSON.stringify({ disponible: false, numeroTelefonoE164: null })
  }));
  await page.route('http://localhost:5005/empresa-configuracion/publica', route => route.fulfill({
    status: 200,
    contentType: 'application/json',
    headers: cors,
    body: JSON.stringify({ success: true, data: empresa })
  }));

  await page.route('http://localhost:5005/tienda/productos?*', route => route.fulfill({
    status: 200,
    contentType: 'application/json',
    headers: cors,
    body: JSON.stringify({
      success: true,
      data: { items: [producto], page: 1, pageSize: 96, totalCount: 1 }
    })
  }));

  await page.route('http://localhost:5005/tienda/productos/destacados*', route => route.fulfill({
    status: 200,
    contentType: 'application/json',
    headers: cors,
    body: JSON.stringify({ success: true, data: [producto] })
  }));

  await page.route('http://localhost:5005/tienda/productos/contexto', route => {
    if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors });
    const body = route.request().postDataJSON() as { productoIds?: number[] } | null;
    const ids = new Set(Array.isArray(body?.productoIds) ? body!.productoIds : []);
    return route.fulfill({
      status: 200,
      contentType: 'application/json',
      headers: cors,
      body: JSON.stringify({ success: true, data: ids.has(producto.id) ? [producto] : [] })
    });
  });

  await page.route('http://localhost:5005/tienda/categorias', route => route.fulfill({
    status: 200,
    contentType: 'application/json',
    headers: cors,
    body: JSON.stringify({ success: true, data: [] })
  }));
}

async function prepararCuentaAutenticada(
  page: Page,
  registrarCabeceras?: (ok: boolean) => void,
  pedidosMock: Array<typeof pedido | typeof pedidoSinVariante> = [pedido],
  perfilMock = { id: 12, nombre: 'Cliente Fase 12', correo: 'cliente@example.com' }
): Promise<void> {
  await page.addInitScript(token => {
    sessionStorage.setItem('storefront:cuenta:session:v1', token);
  }, TOKEN);

  const autorizado = (pageRequest: import('@playwright/test').Request) => {
    const ok = pageRequest.headers()['x-storefront-session'] === TOKEN;
    registrarCabeceras?.(ok);
    return ok;
  };

  await rutaCuenta(page, 'http://localhost:5005/tienda/cuenta', route => {
    if (!autorizado(route.request())) return responderCuenta(route, { status: 401, contentType: 'application/json', body: JSON.stringify({ success: false, message: 'No autorizado' }) });
    return responderCuenta(route, {
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ success: true, data: perfilMock })
    });
  });

  await rutaCuenta(page, 'http://localhost:5005/tienda/cuenta/direcciones', route => {
    if (!autorizado(route.request())) return responderCuenta(route, { status: 401, contentType: 'application/json', body: JSON.stringify({ success: false }) });
    return responderCuenta(route, {
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        success: true,
        data: [{ id: 1, alias: 'Casa', recibe: 'Cliente Fase 12', telefono: '9999-9999', direccion: 'Colonia segura', predeterminada: true }]
      })
    });
  });

  await rutaCuenta(page, 'http://localhost:5005/tienda/cuenta/favoritos', route => {
    if (!autorizado(route.request())) return responderCuenta(route, { status: 401, contentType: 'application/json', body: JSON.stringify({ success: false }) });
    return responderCuenta(route, { status: 200, contentType: 'application/json', body: JSON.stringify({ success: true, data: [11] }) });
  });

  await rutaCuenta(page, 'http://localhost:5005/tienda/cuenta/pedidos', route => {
    if (!autorizado(route.request())) return responderCuenta(route, { status: 401, contentType: 'application/json', body: JSON.stringify({ success: false }) });
    return responderCuenta(route, { status: 200, contentType: 'application/json', body: JSON.stringify({ success: true, data: pedidosMock }) });
  });

  await rutaCuenta(page, 'http://localhost:5005/tienda/cuenta/notificaciones', route => {
    if (!autorizado(route.request())) return responderCuenta(route, { status: 401, contentType: 'application/json', body: JSON.stringify({ success: false }) });
    return responderCuenta(route, {
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ success: true, data: [{ pedidoId: 7001, estado: 'Confirmado', mensaje: 'Pedido #7001 confirmado.', fechaUtc: '2026-09-18T17:00:00Z' }] })
    });
  });
}

test.describe('Storefront Fase 12 — cuenta de cliente y evolución', () => {
  test.describe.configure({ retries: 0 });

  test('checkout y catálogo siguen disponibles sin cuenta', async ({ page }) => {
    await prepararBase(page);
    let llamadasCuenta = 0;
    await rutaCuenta(page, 'http://localhost:5005/tienda/cuenta**', route => {
      llamadasCuenta += 1;
      return responderCuenta(route, { status: 500, contentType: 'application/json', body: '{}' });
    });

    await page.goto('/tienda/productos');
    await expect(page).toHaveURL(/\/tienda\/productos/);
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();

    await page.goto('/tienda/checkout');
    await expect(page).toHaveURL(/\/tienda\/checkout/);
    await expect(page.getByRole('heading', { level: 1, name: 'Confirma tus datos y tu forma de compra' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Tu carrito está vacío' })).toBeVisible();
    expect(llamadasCuenta).toBe(0);
  });

  test('crear cuenta es opcional y guarda la sesión solo en sessionStorage', async ({ page }) => {
    await prepararBase(page);

    await rutaCuenta(page, 'http://localhost:5005/tienda/cuenta/registrar', route => responderCuenta(route, {
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        success: true,
        data: {
          token: TOKEN,
          expiraUtc: new Date(Date.now() + 60000).toISOString(),
          perfil: { id: 12, nombre: 'Cliente Nuevo', correo: 'nuevo@example.com' }
        }
      })
    }));
    await rutaCuenta(page, 'http://localhost:5005/tienda/cuenta/direcciones', route => responderCuenta(route, { status: 200, contentType: 'application/json', body: JSON.stringify({ success: true, data: [] }) }));
    await rutaCuenta(page, 'http://localhost:5005/tienda/cuenta/favoritos', route => responderCuenta(route, { status: 200, contentType: 'application/json', body: JSON.stringify({ success: true, data: [] }) }));
    await rutaCuenta(page, 'http://localhost:5005/tienda/cuenta/pedidos', route => responderCuenta(route, { status: 200, contentType: 'application/json', body: JSON.stringify({ success: true, data: [] }) }));
    await rutaCuenta(page, 'http://localhost:5005/tienda/cuenta/notificaciones', route => responderCuenta(route, { status: 200, contentType: 'application/json', body: JSON.stringify({ success: true, data: [] }) }));

    await page.goto('/tienda/cuenta');
    const invitado = page.getByRole('link', { name: 'Continuar como invitado', exact: true });
    await expect(invitado).toBeVisible();
    await expect(invitado).toHaveAttribute('href', '/tienda/productos');
    await invitado.click();
    await expect(page).toHaveURL(/\/tienda\/productos/);
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    expect(await page.evaluate(() => sessionStorage.getItem('storefront:cuenta:session:v1'))).toBeNull();
    await page.goto('/tienda/cuenta');
    await page.getByRole('tab', { name: 'Crear cuenta' }).click();
    await page.getByLabel('Nombre').fill('Cliente Nuevo');
    await page.getByLabel('Correo').fill('nuevo@example.com');
    await page.getByLabel('Contraseña', { exact: true }).fill('UnaClaveSegura12');
    await page.getByRole('button', { name: 'Crear cuenta' }).click();

    await expect(page.getByRole('heading', { level: 2, name: 'Cliente Nuevo' })).toBeVisible();
    const storage = await page.evaluate(() => ({
      session: sessionStorage.getItem('storefront:cuenta:session:v1'),
      local: localStorage.getItem('storefront:cuenta:session:v1')
    }));
    expect(storage.session).toBe(TOKEN);
    expect(storage.local).toBeNull();
  });

  test('historial direcciones favoritos y notificaciones usan la sesión de cliente', async ({ page }) => {
    await prepararBase(page);
    const cabeceras: boolean[] = [];
    await prepararCuentaAutenticada(page, ok => cabeceras.push(ok));

    await page.goto('/tienda/cuenta');

    await expect(page.getByRole('heading', { level: 2, name: 'Cliente Fase 12' })).toBeVisible();
    await expect(page.getByRole('region', { name: 'Direcciones guardadas' }).getByText('Casa', { exact: false }).first()).toBeVisible();
    await expect(page.getByText('Producto Cuenta 11', { exact: true }).first()).toBeVisible();
    await expect(page.getByText('Pedido #7001 confirmado.', { exact: true })).toBeVisible();
    await expect(page.getByText('Pedido #7001', { exact: true })).toBeVisible();
    expect(cabeceras.length).toBeGreaterThanOrEqual(5);
    expect(cabeceras.every(Boolean)).toBe(true);
  });

  test('cuenta autenticada con nombre, correo e historial extensos no desborda en 16 anchos', async ({ page }) => {
    await prepararBase(page);
    const marca = 'QA44TEST12345678901abcdef123456';
    const nombre = marca + ' A';
    const correo = marca.toLowerCase() + 'a@example.invalid';
    const historico = marca + ' historico';
    const largo = { ...pedido, lineas: [{ ...pedido.lineas[0], nombre: historico }] };
    await prepararCuentaAutenticada(page, undefined, [largo], { id: 12, nombre, correo });
    await page.goto('/tienda/cuenta');
    await expect(page.locator('.account-main')).toHaveAttribute('aria-busy', 'false');
    await expect(page.locator('.account-summary h2')).toHaveText(nombre);
    await expect(page.locator('.account-summary p').last()).toHaveText(correo);
    const detalle = page.locator('.orders-list details');
    await expect(detalle).toHaveCount(1);
    await detalle.locator('summary').click();
    await expect(detalle.locator('.order-lines')).toContainText(historico);
    for (const width of [320,360,375,390,412,414,430,480,768,1024,1280,1440,1920,2048,2400,2560]) {
      await page.setViewportSize({ width, height: 900 });
      await expect(page.locator('.account-summary')).toBeVisible();
      await expect(detalle.locator('.order-lines')).toBeVisible();
      await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(2);
      await expect.poll(() => page.locator('.account-summary').evaluate(el => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(2);
    }
  });

  test('recompra histórica sin variante usa snapshot de modelo y no el primer modelo actual', async ({ page }) => {
    await prepararBase(page);
    await prepararCuentaAutenticada(page, undefined, [pedidoSinVariante]);

    await page.goto('/tienda/cuenta');
    await page.locator('details summary').filter({ hasText: 'Pedido #7002' }).click();
    await page.getByRole('button', { name: 'Volver a comprar con existencias y precios actuales' }).click();
    await expect(page).toHaveURL(/\/tienda\/carrito/);

    const carrito = await page.evaluate(() => {
      const key = Object.keys(localStorage).find(item => item.startsWith('storefront:carrito:v2:') && item.endsWith(':bd')) || '';
      return key ? JSON.parse(localStorage.getItem(key) || '[]') : [];
    });
    expect(carrito).toEqual([{ productoId: 11, modeloClave: 'variante:112', unidades: 1 }]);
  });

  test('recompra guarda solo referencias y vuelve a validar catálogo vigente', async ({ page }) => {
    await prepararBase(page);
    await prepararCuentaAutenticada(page);

    await page.goto('/tienda/cuenta');
    await page.locator('details summary').filter({ hasText: 'Pedido #7001' }).click();
    await page.getByRole('button', { name: 'Volver a comprar con existencias y precios actuales' }).click();
    await expect(page).toHaveURL(/\/tienda\/carrito/);

    const carrito = await page.evaluate(() => {
      const key = Object.keys(localStorage).find(item => item.startsWith('storefront:carrito:v2:') && item.endsWith(':bd')) || '';
      return { key, raw: key ? localStorage.getItem(key) : null };
    });
    expect(carrito.key).toContain(':0:bd');
    expect(carrito.raw).not.toBeNull();
    const referencias = JSON.parse(carrito.raw || '[]');
    expect(referencias).toEqual([{ productoId: 11, modeloClave: 'variante:111', unidades: 2 }]);
    expect(carrito.raw).not.toContain('precio');
    expect(carrito.raw).not.toContain('100');
  });

  test('recompra conserva una variante del carrito que no pertenece al historial', async ({ page }) => {
    await prepararBase(page);
    await prepararCuentaAutenticada(page);
    const ajeno = { ...producto, id: 22, slug: 'producto-cuenta-22', nombre: 'Producto adicional QA',
      modelos: [{ ...producto.modelos[0], productoVarianteId: 221, modeloId: 61, sku: 'QA-221' }] };
    const solicitudes: number[][] = [];
    await page.route('http://localhost:5005/tienda/productos/contexto', route => {
      if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors });
      const { productoIds } = route.request().postDataJSON() as { productoIds: number[] };
      solicitudes.push(productoIds);
      return route.fulfill({ status: 200, contentType: 'application/json', headers: cors,
        body: JSON.stringify({ success: true, data: [producto, ajeno].filter(p => productoIds.includes(p.id)) }) });
    });
    await page.goto('/tienda/cuenta');
    await expect(page.getByRole('heading', { level: 2, name: 'Cliente Fase 12' })).toBeVisible();
    const key = 'storefront:carrito:v2:0:bd';
    const previa = { productoId: 22, modeloClave: 'variante:221', unidades: 1 };
    await page.evaluate(({ key, previa }) => localStorage.setItem(key, JSON.stringify([previa])), { key, previa });
    await page.locator('details summary').filter({ hasText: 'Pedido #7001' }).click();
    await page.getByRole('button', { name: 'Volver a comprar con existencias y precios actuales' }).click();
    await expect(page).toHaveURL(/\/tienda\/carrito/);
    expect(solicitudes).toContainEqual([22, 11]);
    const refs = await page.evaluate(key => JSON.parse(localStorage.getItem(key) || '[]'), key);
    expect(refs).toEqual([previa, { productoId: 11, modeloClave: 'variante:111', unidades: 2 }]);
    await page.getByRole('group', { name: 'Origen de datos' }).getByRole('button', { name: 'Base de datos' }).click();
    await expect(page.locator('.cart-item')).toHaveCount(2);
    await expect(page.getByRole('heading', { name: 'Producto adicional QA', exact: true })).toBeVisible();
  });
});
