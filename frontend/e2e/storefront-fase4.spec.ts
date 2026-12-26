import { qaPublicRasterFixture } from './qa-public-raster-fixture';
import { expect, Page, test } from '@playwright/test';

const empresaBase = {
  nombreComercial: 'Storefront Audit',
  nombreVisibleSistema: 'Storefront Audit',
  eslogan: 'Compra simple y segura',
  descripcionSistema: 'Tienda pública de auditoría',
  mensajeLogin: 'Administración',
  copyright: '© 2026 Storefront Audit',
  mostrarCopyright: true,
  usarAnioAutomaticoCopyright: true,
  encabezadoActivo: true,
  encabezadoTexto: 'Atención pública de auditoría',
  piePaginaActivo: true,
  piePaginaTexto: 'Pie de auditoría',
  moneda: 'HNL',
  locale: 'es-HN',
  simboloMoneda: 'L',
  decimalesMoneda: 2,
  zonaHoraria: 'America/Tegucigalpa',
  formatoFecha: 'dd/MM/yyyy',
  whatsApp: '+50498765432'
};

const imagenData = qaPublicRasterFixture;

function productoReal(
  id: number,
  nombre: string,
  opciones: { slug?: string; categoriaId?: number; categoria?: string; precio?: number; oferta?: number | null; stock?: number; imagenes?: string[] } = {}
) {
  const precio = opciones.precio ?? 1499;
  const stock = opciones.stock ?? 4;
  const oferta = opciones.oferta ?? null;
  const ofertaActiva = oferta !== null && oferta >= 0 && oferta < precio;
  const imagenes = opciones.imagenes ?? [];
  const imagenesDto = imagenes.map((url, index) => ({ url, orden: index + 1, esPrincipal: index === 0 }));
  return {
    id,
    slug: opciones.slug ?? `producto-real-${id}`,
    nombre,
    descripcion: `Descripción pública y verificable de ${nombre}.`,
    categoriaId: opciones.categoriaId ?? 21,
    categoriaNombre: opciones.categoria ?? 'Computadoras',
    marcaNombre: 'Marca real',
    precio,
    precioOferta: ofertaActiva ? oferta : null,
    ofertaActiva,
    ofertaNombre: ofertaActiva ? 'Oferta de auditoría' : null,
    ahorro: ofertaActiva ? precio - oferta! : 0,
    porcentajeAhorro: ofertaActiva ? Math.round((precio - oferta!) * 100 / precio) : 0,
    cantidadDisponible: stock,
    estaAgotado: stock <= 0,
    estadoDisponibilidad: stock <= 0 ? 'Agotado' : stock <= 3 ? 'Últimas unidades' : 'Disponible',
    sku: `SKU-${id}`,
    activo: true,
    esDestacado: false,
    imagenes: imagenesDto,
    modelos: [{
      modeloId: id * 10,
      modeloNombre: '16 GB / 512 GB',
      marcaNombre: 'Marca real',
      sku: `SKU-${id}-A`,
      precio,
      precioOferta: ofertaActiva ? oferta : null,
      ofertaActiva,
      ofertaNombre: ofertaActiva ? 'Oferta de auditoría' : null,
      ahorro: ofertaActiva ? precio - oferta! : 0,
      porcentajeAhorro: ofertaActiva ? Math.round((precio - oferta!) * 100 / precio) : 0,
      cantidadDisponible: stock,
      estaAgotado: stock <= 0,
      estadoDisponibilidad: stock <= 0 ? 'Agotado' : stock <= 3 ? 'Últimas unidades' : 'Disponible',
      imagenes: imagenesDto
    }]
  };
}

async function prepararEmpresa(page: Page): Promise<void> {
  await page.route('http://localhost:5005/tienda/bootstrap', async route => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      headers: { 'Access-Control-Allow-Origin': '*' },
      body: JSON.stringify({ success: true, data: { identidad: empresaBase, tema: {}, categorias: [], destacados: [] } })
    });
  });
}

async function activarBaseDatos(page: Page): Promise<void> {
  await page.getByRole('group', { name: 'Origen de datos' })
    .getByRole('button', { name: 'Base de datos' }).click();
}

async function mockFuenteReal(
  page: Page,
  producto: ReturnType<typeof productoReal>,
  catalogo: ReturnType<typeof productoReal>[] = [producto],
  detalleStatus = 200
): Promise<void> {
  await page.route('http://localhost:5005/tienda/productos?*', async route => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      headers: { 'Access-Control-Allow-Origin': '*' },
      body: JSON.stringify({ success: true, data: { items: catalogo, page: 1, pageSize: 96, totalCount: catalogo.length } })
    });
  });

  await page.route('http://localhost:5005/tienda/productos/*', async route => {
    const url = new URL(route.request().url());
    if (route.request().method() === 'POST' && url.pathname.endsWith('/tienda/productos/contexto')) {
      const body = route.request().postDataJSON() as { productoIds?: number[] } | null;
      const ids = new Set(Array.isArray(body?.productoIds) ? body!.productoIds : []);
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        headers: { 'Access-Control-Allow-Origin': '*' },
        body: JSON.stringify({ success: true, data: catalogo.filter(item => ids.has(item.id)) })
      });
      return;
    }
    if (detalleStatus !== 200) {
      await route.fulfill({
        status: detalleStatus,
        contentType: 'application/json',
        headers: { 'Access-Control-Allow-Origin': '*' },
        body: JSON.stringify({ success: false, message: detalleStatus === 404 ? 'Producto no encontrado.' : 'Servicio temporalmente no disponible.' })
      });
      return;
    }
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      headers: { 'Access-Control-Allow-Origin': '*' },
      body: JSON.stringify({ success: true, data: producto })
    });
  });

  await page.route('http://localhost:5005/tienda/categorias', async route => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      headers: { 'Access-Control-Allow-Origin': '*' },
      body: JSON.stringify({
        success: true,
        data: [{ id: 21, slug: 'computadoras-21', nombre: 'Computadoras', descripcion: 'Equipos publicados.', totalProductos: catalogo.filter(item => item.categoriaId === 21).length }]
      })
    });
  });
}

async function esperarDetalleDemo(page: Page): Promise<void> {
  await expect(page.getByRole('heading', { level: 1, name: 'Laptop Pro 14' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Agregar al carrito' })).toBeEnabled();
}

async function gestoSwipeIzquierda(page: Page, selector: string): Promise<void> {
  const elemento = page.locator(selector);
  await elemento.dispatchEvent('pointerdown', { pointerId: 1, pointerType: 'touch', clientX: 310, clientY: 220, isPrimary: true });
  await elemento.dispatchEvent('pointerup', { pointerId: 1, pointerType: 'touch', clientX: 170, clientY: 224, isPrimary: true });
}

test.use({ reducedMotion: 'reduce' });

test.describe('Storefront Fase 4 — detalle público de producto', () => {
  test.describe.configure({ retries: 0 });

  test('QA P3 galería ignora referencias inválidas y duplicadas sin ampliar el acceso', async ({ page }) => {
    await prepararEmpresa(page);
    const raster = imagenData('Fotografía válida');
    const principal = productoReal(180, 'Producto QA galería segura', {
      imagenes: ['data:image/svg+xml,%3Csvg%3E%3C/svg%3E', 'javascript:void(0)', raster, raster]
    });
    await mockFuenteReal(page, principal);
    await page.goto('/tienda/producto/producto-real-180');
    await activarBaseDatos(page);
    await expect(page.getByRole('heading', { level: 1, name: 'Producto QA galería segura' })).toBeVisible();
    await expect(page.locator('.main-image-button img')).toHaveAttribute('src', raster);
    await expect(page.locator('.thumbnail')).toHaveCount(0);
    await expect(page.locator('.image-position').first()).toHaveText('1 / 1');
    await expect(page.getByRole('button', { name: 'Pausar imágenes', exact: true })).toHaveCount(0);
  });

  test('QA visual: una foto ocupa toda la galería y cinco unidades habilitan compra', async ({ page }) => {
    await prepararEmpresa(page);
    const principal = productoReal(181, 'Producto QA una foto', { stock: 5, imagenes: [imagenData('Única')] });
    await mockFuenteReal(page, principal);
    await page.setViewportSize({ width: 1366, height: 900 });
    await page.goto('/tienda/producto/producto-real-181');
    await activarBaseDatos(page);
    await expect(page.getByRole('heading', { level: 1, name: 'Producto QA una foto' })).toBeVisible();
    await expect(page.locator('.thumbnail')).toHaveCount(0);
    await expect(page.locator('.main-image-button img')).toHaveCSS('object-fit', 'contain');
    await expect(page.getByRole('spinbutton', { name: 'Cantidad de producto' })).toHaveAttribute('max', '5');
    await expect(page.getByRole('button', { name: 'Agregar al carrito' })).toBeEnabled();
    const footer = page.locator('footer.store-footer');
    await expect(footer).toHaveCount(1);
    await expect(footer.getByText('Pie de auditoría', { exact: true })).toBeVisible();
    await expect(footer.getByRole('link', { name: 'Productos', exact: true })).toHaveAttribute('href', '/tienda/productos');
    for (const width of [320, 360, 390, 414, 480, 768, 1024, 1280, 1366, 1440, 1920, 2048, 2400, 2560]) {
      await page.setViewportSize({ width, height: 900 });
      await expect(page.locator('.main-image-button img')).toBeVisible();
      const stageWidth = (await page.locator('.gallery-stage').boundingBox())!.width;
      const galleryWidth = (await page.locator('.gallery').boundingBox())!.width;
      expect(Math.abs(stageWidth - galleryWidth)).toBeLessThanOrEqual(2);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)).toBeTruthy();
      const footerGeometry = await footer.evaluate(el => {
        const grid = el.querySelector<HTMLElement>('.footer-grid')!;
        const bounds = grid.getBoundingClientRect();
        return { left: bounds.left, right: bounds.right, width: window.innerWidth,
          paddingBottom: parseFloat(getComputedStyle(el).paddingBottom),
          columns: getComputedStyle(grid).gridTemplateColumns.split(' ').length };
      });
      expect(footerGeometry.left).toBeGreaterThanOrEqual(0);
      expect(footerGeometry.right).toBeLessThanOrEqual(footerGeometry.width + 1);
      expect(footerGeometry.columns).toBe(width < 761 ? 1 : width < 1081 ? 2 : 3);
      if (width < 761) expect(footerGeometry.paddingBottom).toBeGreaterThanOrEqual(82);
      else expect(footerGeometry.paddingBottom).toBe(0);
    }
  });

  test('QA visual: miniaturas compactas y todas accesibles', async ({ page }) => {
    await prepararEmpresa(page);
    const principal = productoReal(182, 'Producto QA tres fotos', { imagenes: [imagenData('Uno'), imagenData('Dos'), imagenData('Tres')] });
    await mockFuenteReal(page, principal);
    await page.setViewportSize({ width: 1366, height: 900 });
    await page.goto('/tienda/producto/producto-real-182');
    await activarBaseDatos(page);
    const miniaturas = page.locator('.thumbnail');
    await expect(miniaturas).toHaveCount(3);
    const first = (await miniaturas.nth(0).boundingBox())!;
    const second = (await miniaturas.nth(1).boundingBox())!;
    expect(second.y - first.y - first.height).toBeGreaterThanOrEqual(6);
    expect(second.y - first.y - first.height).toBeLessThanOrEqual(10);
    for (let i = 0; i < 3; i++) {
      await miniaturas.nth(i).click();
      await expect(page.locator('.image-position').first()).toHaveText(`${i + 1} / 3`);
    }
    await page.setViewportSize({ width: 390, height: 844 });
    const mobileFirst = (await miniaturas.nth(0).boundingBox())!;
    const mobileSecond = (await miniaturas.nth(1).boundingBox())!;
    expect(mobileSecond.x - mobileFirst.x - mobileFirst.width).toBeGreaterThanOrEqual(6);
    expect(mobileSecond.x - mobileFirst.x - mobileFirst.width).toBeLessThanOrEqual(10);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)).toBeTruthy();
  });


  test('URL demo directa muestra detalle independiente y cantidad nunca supera stock', async ({ page }) => {
    await prepararEmpresa(page);
    await page.setViewportSize({ width: 1366, height: 900 });
    await page.goto('/tienda/producto/demo-producto-1');
    await esperarDetalleDemo(page);

    await expect(page).toHaveURL(/\/tienda\/producto\/demo-producto-1$/);
    await expect(page.getByRole('navigation', { name: 'Migas de pan' })).toContainText('Computadoras');
    await expect(page.locator('dialog.detail-dialog')).toHaveCount(0);
    await expect(page.locator('dialog.lightbox')).toHaveCount(1);

    const cantidad = page.getByRole('spinbutton', { name: 'Cantidad de producto' });
    await expect(cantidad).toHaveAttribute('max', '5');
    await cantidad.fill('999');
    await cantidad.press('Tab');
    await expect(cantidad).toHaveValue('5');

    await page.getByRole('button', { name: 'Agregar al carrito' }).click();
    const header = page.locator('app-storefront-header');
    await expect(header.getByRole('button', { name: 'Abrir carrito con 5 unidades' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Stock ya agregado', exact: true })).toBeDisabled();

    const persistido = await page.evaluate(() => {
      const valor = localStorage.getItem('storefront:carrito:v2:0:demo');
      return valor ? JSON.parse(valor) : null;
    });
    expect(persistido).toHaveLength(1);
    expect(Object.keys(persistido[0]).sort()).toEqual(['modeloClave', 'productoId', 'unidades']);
    expect(persistido[0].productoId).toBe(1);
    expect(persistido[0].unidades).toBe(5);
  });

  test('botón icono volver restaura exactamente búsqueda, variante y posición del catálogo', async ({ page }) => {
    await prepararEmpresa(page);
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/tienda/productos?q=Laptop&orden=precio-desc');
    const tarjeta = page.locator('article.product-card').filter({ hasText: 'Laptop Pro 14' });
    await expect(tarjeta).toBeVisible();

    const modeloCatalogo = tarjeta.getByLabel('Modelo de Laptop Pro 14');
    await modeloCatalogo.selectOption({ label: '16 GB / 512 GB' });
    const modeloAntes = await modeloCatalogo.inputValue();

    await tarjeta.scrollIntoViewIfNeeded();
    await page.evaluate(() => window.scrollBy(0, 90));
    const scrollAntes = await page.evaluate(() => Math.round(window.scrollY));

    const verProducto = tarjeta.getByRole('link', { name: 'Ver producto' });
    await expect(verProducto).toHaveAttribute('href', '/tienda/producto/demo-producto-1');
    await verProducto.click();
    await esperarDetalleDemo(page);
    await expect(page).toHaveURL(/\/tienda\/producto\/demo-producto-1$/);
    const retornoGuardado = await page.evaluate(() => sessionStorage.getItem('storefront:retorno-catalogo:v1'));
    expect(retornoGuardado).toContain(modeloAntes);

    const volver = page.getByRole('button', { name: 'Volver a la pantalla anterior' });
    await expect(volver).toBeVisible();
    await expect(volver.locator('app-store-icon')).toHaveCount(1);
    await expect(volver).toHaveText('');
    await volver.click();

    await expect(page).toHaveURL(/\/tienda\/productos\?q=Laptop&orden=precio-desc$/);
    await expect(page.locator('app-storefront-header').getByRole('searchbox')).toHaveValue('Laptop');
    await expect(tarjeta).toBeVisible();
    await expect(modeloCatalogo).toHaveValue(modeloAntes);
    await expect.poll(async () => Math.abs((await page.evaluate(() => Math.round(window.scrollY))) - scrollAntes))
      .toBeLessThanOrEqual(4);
    await expect.poll(() => page.evaluate(() => sessionStorage.getItem('storefront:retorno-catalogo:v1')))
      .toBeNull();
  });

  test('fuente real muestra galería, SKU, promoción y relacionados sin inventar datos', async ({ page }) => {
    await prepararEmpresa(page);
    const imagenes = [imagenData('Vista 1'), imagenData('Vista 2'), imagenData('Vista 3')];
    const principal = productoReal(101, 'Laptop Real Pro', { slug: 'laptop-real-pro-101', oferta: 1299, imagenes });
    const relacionado = productoReal(102, 'Laptop Relacionada', { slug: 'laptop-relacionada-102', precio: 1899, categoriaId: 21 });
    const otro = productoReal(103, 'Audio Externo', { slug: 'audio-externo-103', categoriaId: 22, categoria: 'Audio' });
    await mockFuenteReal(page, principal, [principal, relacionado, otro]);

    await page.goto('/tienda/producto/laptop-real-pro-101');
    await activarBaseDatos(page);

    await expect(page.getByRole('heading', { level: 1, name: 'Laptop Real Pro' })).toBeVisible();
    await expect(page.locator('.product-kicker')).toContainText('SKU SKU-101-A');
    await expect(page.locator('.previous-price')).toContainText('1,499');
    await expect(page.locator('.price-block strong')).toContainText('1,299');
    await expect(page.locator('.thumbnail')).toHaveCount(3);
    await expect(page.locator('.image-position').first()).toHaveText('1 / 3');

    await page.getByRole('button', { name: 'Imagen siguiente' }).click();
    await expect(page.locator('.image-position').first()).toHaveText('2 / 3');
    await gestoSwipeIzquierda(page, '.gallery-stage');
    await expect(page.locator('.image-position').first()).toHaveText('3 / 3');

    const relacionados = page.locator('.related-card');
    await expect(relacionados).toHaveCount(1);
    await expect(relacionados).toContainText('Laptop Relacionada');
    await expect(relacionados).not.toContainText('Audio Externo');
    await expect(page.locator('.spec-list')).toContainText('Marca real');
    await expect(page.locator('.spec-list')).toContainText('SKU-101-A');
  });

  test('lightbox amplía solo fotografías, conserva índice y devuelve foco al detalle', async ({ page }) => {
    await prepararEmpresa(page);
    const imagenes = [imagenData('Foto 1'), imagenData('Foto 2'), imagenData('Foto 3')];
    const principal = productoReal(111, 'Producto Fotográfico', { slug: 'producto-fotografico-111', imagenes });
    await mockFuenteReal(page, principal);

    await page.goto('/tienda/producto/producto-fotografico-111');
    await activarBaseDatos(page);
    const imagenPrincipal = page.getByRole('button', { name: /Ampliar imagen 1 de 3/ });
    await imagenPrincipal.click();

    const dialog = page.locator('dialog.lightbox');
    await expect(dialog).toBeVisible();
    await expect(dialog.getByRole('button', { name: 'Agregar al carrito' })).toHaveCount(0);
    await expect(dialog.locator('.lightbox-controls span')).toHaveText('1 / 3');
    await dialog.getByRole('button', { name: 'Imagen siguiente ampliada' }).click();
    await expect(dialog.locator('.lightbox-controls span')).toHaveText('2 / 3');

    await page.keyboard.press('Escape');
    await expect(dialog).not.toBeVisible();
    await expect(page.locator('.image-position').first()).toHaveText('2 / 3');
    const imagenDos = page.getByRole('button', { name: /Ampliar imagen 2 de 3/ });
    await expect(imagenDos).toBeFocused();

    await imagenDos.click();
    await dialog.getByRole('button', { name: 'Cerrar imagen ampliada' }).click();
    await expect(dialog).not.toBeVisible();
    await expect(page.locator('.image-position').first()).toHaveText('2 / 3');
  });

  test('precio promocional y carrito usan una sola regla sin persistir precios manipulables', async ({ page }) => {
    await prepararEmpresa(page);
    const principal = productoReal(121, 'Producto Promocional', { slug: 'producto-promocional-121', precio: 1499, oferta: 1299, stock: 4, imagenes: [imagenData('Promo')] });
    await mockFuenteReal(page, principal);

    await page.goto('/tienda/producto/producto-promocional-121');
    await activarBaseDatos(page);
    const cantidad = page.getByRole('spinbutton', { name: 'Cantidad de producto' });
    await cantidad.fill('2');
    await cantidad.press('Tab');
    await page.getByRole('button', { name: 'Agregar al carrito' }).click();

    const header = page.locator('app-storefront-header');
    await expect(header.getByRole('button', { name: 'Abrir carrito con 2 unidades' })).toBeVisible();
    await expect(header.locator('.cart-copy small')).toContainText('2,598');

    const persistido = await page.evaluate(() => {
      const valor = localStorage.getItem('storefront:carrito:v2:0:bd');
      return valor ? JSON.parse(valor) : null;
    });
    expect(persistido).toHaveLength(1);
    expect(Object.keys(persistido[0]).sort()).toEqual(['modeloClave', 'productoId', 'unidades']);
    expect(persistido[0].unidades).toBe(2);

    await page.reload();
    await activarBaseDatos(page);
    await expect(page.locator('app-storefront-header').getByRole('button', { name: 'Abrir carrito con 2 unidades' })).toBeVisible();
    await expect(page.locator('app-storefront-header .cart-copy small')).toContainText('2,598');
  });

  test('stock 0 representa agotado, cantidad 0 y bloquea todas las compras del detalle', async ({ page }) => {
    await prepararEmpresa(page);
    const agotado = productoReal(126, 'Producto Agotado', { slug: 'producto-agotado-126', stock: 0, imagenes: [imagenData('Agotado')] });
    await mockFuenteReal(page, agotado);

    await page.goto('/tienda/producto/producto-agotado-126');
    await activarBaseDatos(page);
    await expect(page.getByRole('heading', { level: 1, name: 'Producto Agotado' })).toBeVisible();
    await expect(page.locator('.availability')).toContainText('Agotado');

    const cantidad = page.getByRole('spinbutton', { name: 'Cantidad de producto' });
    await expect(cantidad).toBeDisabled();
    await expect(cantidad).toHaveAttribute('max', '0');
    await expect(cantidad).toHaveValue('0');
    await expect(page.getByRole('button', { name: 'Producto agotado', exact: true })).toBeDisabled();
    await expect(page.getByRole('button', { name: 'Comprar por WhatsApp', exact: true })).toBeDisabled();
  });

  test('slug histórico se reemplaza por el slug canónico sin duplicar historial', async ({ page }) => {
    await prepararEmpresa(page);
    const principal = productoReal(128, 'Producto Canónico', { slug: 'producto-canonico-128', imagenes: [imagenData('Canon')] });
    await mockFuenteReal(page, principal);

    await page.goto('/tienda/producto/nombre-viejo-128');
    await activarBaseDatos(page);
    await expect(page.getByRole('heading', { level: 1, name: 'Producto Canónico' })).toBeVisible();
    await expect(page).toHaveURL(/\/tienda\/producto\/producto-canonico-128$/);

    await page.goBack();
    await expect(page).not.toHaveURL(/\/tienda\/producto\/nombre-viejo-128$/);
  });

  test('404 e inactivo se controlan sin convertirlos en productos demo', async ({ page }) => {
    await prepararEmpresa(page);
    const principal = productoReal(131, 'Producto inexistente', { slug: 'producto-inexistente-131' });
    let consultasDetalle = 0;
    await mockFuenteReal(page, principal, [], 404);
    page.on('request', request => {
      if (/\/tienda\/productos\/[^?]+$/.test(request.url())) consultasDetalle += 1;
    });

    await page.goto('/tienda/producto/producto-inexistente-131');
    await activarBaseDatos(page);
    await expect(page.getByRole('heading', { name: 'No encontramos este producto' })).toBeVisible();
    expect(consultasDetalle).toBeGreaterThan(0);
    await expect(page.getByText('Laptop Pro 14', { exact: true })).toHaveCount(0);
  });

  test('error real permanece visible y no cae silenciosamente a fixtures', async ({ page }) => {
    await prepararEmpresa(page);
    const principal = productoReal(141, 'Producto Error', { slug: 'producto-error-141' });
    await mockFuenteReal(page, principal, [], 503);

    await page.goto('/tienda/producto/producto-error-141');
    await activarBaseDatos(page);
    const alert = page.getByRole('alert');
    await expect(alert).toContainText('No pudimos cargar este producto');
    await expect(alert).toContainText('No se sustituyeron los datos reales por ejemplos');
    await expect(page.getByText('Laptop Pro 14', { exact: true })).toHaveCount(0);
  });

  test('QA lote 42: respuesta de producto inválida permite recuperar el detalle sin simular un 404', async ({ page }) => {
    await prepararEmpresa(page);
    const principal = productoReal(142, 'Producto recuperado', { slug: 'producto-reintento-142' });
    await mockFuenteReal(page, principal);
    let consultas = 0;
    await page.route('http://localhost:5005/tienda/productos/producto-reintento-142', async route => {
      consultas += 1;
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        headers: { 'Access-Control-Allow-Origin': '*' },
        body: JSON.stringify(consultas === 1
          ? { success: false, data: null, message: 'Error temporal' }
          : { success: true, data: principal })
      });
    });
    await page.goto('/tienda/producto/producto-reintento-142');
    await expect(page.getByRole('heading', { name: 'No encontramos este producto' })).toBeVisible();
    await activarBaseDatos(page);
    const alert = page.locator('#detalle-producto .state-card[role="alert"]');
    await expect(alert).toContainText('No pudimos cargar este producto');
    await expect(page.getByRole('heading', { name: 'No encontramos este producto' })).toHaveCount(0);
    await alert.getByRole('button', { name: 'Intentar de nuevo' }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'Producto recuperado' })).toBeVisible();
    expect(consultas).toBe(2);
  });

  test('QA lote 42: favorito tardío no modifica un producto de otra fuente', async ({ page }) => {
    await prepararEmpresa(page);
    const principal = productoReal(145, 'Producto real favorito', { slug: 'demo-producto-1' });
    await mockFuenteReal(page, principal);
    const token = 'qa_favorite_test_session_0123456789abcd';
    await page.addInitScript(value => sessionStorage.setItem('storefront:cuenta:session:v1', value), token);
    const headers = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'X-Storefront-Session, Content-Type', 'Access-Control-Allow-Methods': 'GET, PUT, OPTIONS' };
    const perfil = { id: 12, nombre: 'Cliente de prueba', correo: 'qa@example.invalid' };
    await page.route('http://localhost:5005/tienda/cuenta', route => route.fulfill({
      status: 200, contentType: 'application/json', headers,
      body: JSON.stringify({ success: true, data: perfil })
    }));
    await page.route('http://localhost:5005/tienda/cuenta/favoritos', route => route.fulfill({
      status: 200, contentType: 'application/json', headers,
      body: JSON.stringify({ success: true, data: [] })
    }));
    let liberar!: () => void;
    let iniciar!: () => void;
    const espera = new Promise<void>(resolve => { liberar = resolve; });
    const iniciada = new Promise<void>(resolve => { iniciar = resolve; });
    let escrituras = 0;
    await page.route('http://localhost:5005/tienda/cuenta/favoritos/145', async route => {
      if (route.request().method() === 'OPTIONS') {
        await route.fulfill({ status: 204, headers });
        return;
      }
      expect(route.request().method()).toBe('PUT');
      expect(route.request().headers()['x-storefront-session']).toBe(token);
      escrituras += 1;
      iniciar();
      await espera;
      await route.fulfill({ status: 200, contentType: 'application/json', headers, body: JSON.stringify({ success: true, data: {} }) });
    });
    try {
      await page.goto('/tienda/producto/demo-producto-1');
      await esperarDetalleDemo(page);
      await activarBaseDatos(page);
      await expect(page.getByRole('heading', { level: 1, name: 'Producto real favorito' })).toBeVisible();
      const favorito = page.locator('.favorite-toggle');
      await expect(favorito).toHaveText('Guardar en favoritos');
      await expect(favorito).toBeEnabled();
      await favorito.click();
      await iniciada;
      await page.getByRole('group', { name: 'Origen de datos' }).getByRole('button', { name: 'Datos de ejemplo' }).click();
      await esperarDetalleDemo(page);
      const respuesta = page.waitForResponse(r => r.url().endsWith('/tienda/cuenta/favoritos/145') && r.request().method() === 'PUT');
      liberar();
      await respuesta;
      await expect(favorito).toBeEnabled();
      await expect(favorito).toHaveAttribute('aria-pressed', 'false');
      await expect(page.getByText('Producto guardado en favoritos.', { exact: true })).toHaveCount(0);
      expect(escrituras).toBe(1);
    } finally {
      liberar();
    }
  });

  test('móvil conserva swipe, CTA fijo, lightbox y no produce overflow desde 320px', async ({ page }) => {
    await prepararEmpresa(page);
    const imagenes = [imagenData('Móvil 1'), imagenData('Móvil 2'), imagenData('Móvil 3')];
    const principal = productoReal(151, 'Producto Móvil', { slug: 'producto-movil-151', imagenes, stock: 3 });
    await mockFuenteReal(page, principal);

    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/tienda/producto/producto-movil-151');
    await activarBaseDatos(page);
    const barra = page.locator('.mobile-buy-bar');
    await expect(barra).toBeVisible();
    await expect(barra).toContainText('Últimas unidades · 3 unidades');
    const cta = barra.getByRole('button', { name: 'Agregar' });
    expect(await cta.evaluate(element => Math.round(element.getBoundingClientRect().height))).toBeGreaterThanOrEqual(44);

    await expect(page.locator('.image-position').first()).toHaveText('1 / 3');
    await gestoSwipeIzquierda(page, '.gallery-stage');
    await expect(page.locator('.image-position').first()).toHaveText('2 / 3');

    for (const width of [1000, 760, 390, 320]) {
      await page.setViewportSize({ width, height: 844 });
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      expect(overflow, `overflow horizontal a ${width}px`).toBeLessThanOrEqual(0);
    }

    await page.setViewportSize({ width: 320, height: 700 });
    const imagen = page.getByRole('button', { name: /Ampliar imagen 2 de 3/ });
    await imagen.click();
    const lightbox = page.locator('dialog.lightbox');
    await expect(lightbox).toBeVisible();
    await expect(lightbox.locator('.lightbox-controls span')).toHaveText('2 / 3');
    await gestoSwipeIzquierda(page, '.lightbox-stage');
    await expect(lightbox.locator('.lightbox-controls span')).toHaveText('3 / 3');
    await page.keyboard.press('Escape');
    await expect(lightbox).not.toBeVisible();
    await expect(page.locator('.image-position').first()).toHaveText('3 / 3');
  });

  test('WhatsApp en demo muestra mensaje estructurado sin enviar nada', async ({ page }) => {
    await prepararEmpresa(page);
    await page.goto('/tienda/producto/demo-producto-1');
    await esperarDetalleDemo(page);

    const cantidad = page.getByRole('spinbutton', { name: 'Cantidad de producto' });
    await cantidad.fill('2');
    await cantidad.press('Tab');
    await page.getByRole('button', { name: 'Ver mensaje de WhatsApp' }).click();

    const preview = page.getByRole('region', { name: 'Vista previa de WhatsApp' });
    await expect(preview).toContainText('VISTA PREVIA — NO ENVIADO');
    await expect(preview).toContainText('Laptop Pro 14');
    await expect(preview).toContainText('Cantidad: *2*');
    await expect(preview).toContainText('TOTAL: 36980.00 HNL');
  });
});
