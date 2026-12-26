import { expect, Page, test } from '@playwright/test';

const empresaBase = {
  nombreComercial: 'Storefront Home Audit',
  nombreVisibleSistema: 'Storefront Home Audit',
  eslogan: 'Compra simple y segura',
  descripcionSistema: 'Portada comercial de auditoría',
  mensajeLogin: 'Administración',
  copyright: '© 2026 Storefront Home Audit',
  mostrarCopyright: true,
  usarAnioAutomaticoCopyright: true,
  encabezadoActivo: true,
  encabezadoTexto: 'Atención pública de auditoría',
  piePaginaActivo: true,
  piePaginaTexto: 'Compra simple y segura',
  moneda: 'HNL',
  locale: 'es-HN',
  simboloMoneda: 'L',
  decimalesMoneda: 2,
  zonaHoraria: 'America/Tegucigalpa',
  formatoFecha: 'dd/MM/yyyy',
  whatsApp: '9876-5432'
};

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

async function abrirHome(page: Page): Promise<void> {
  await page.goto('/tienda');
  await expect(page.locator('.storefront')).toBeVisible();
  await expect(page.locator('main#contenido-principal h1')).toBeAttached();
}

async function activarBaseDatos(page: Page): Promise<void> {
  await page.getByRole('group', { name: 'Origen de datos' })
    .getByRole('button', { name: 'Base de datos' }).click();
}

test.describe('Storefront Fase 7 — home comercial', () => {
  test.describe.configure({ retries: 0 });

  test('QA visual: una portada compacta real sin duplicación, 16 anchos', async ({ page }) => {
    await prepararEmpresa(page);
    await abrirHome(page);
    const hero = page.locator('.hero');
    await expect(hero).toHaveCount(1);
    await expect(hero.getByRole('heading', { level: 1 })).toHaveText('Laptop Pro 14');
    await expect(hero.locator('.hero-price')).toBeVisible();
    await expect(hero.getByRole('button', { name: 'Ver producto' })).toBeVisible();
    for (const width of [320,360,375,390,412,414,430,480,768,1024,1280,1366,1920,2048,2400,2560]) {
      await page.setViewportSize({ width, height: 900 });
      // Measure the frame and all children in one layout snapshot after the
      // viewport has settled; individually awaited rectangles can be from
      // different frames while fonts/images/layout are updating.
      const geometry = await hero.evaluate(async element => {
        await document.fonts.ready;
        await new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
        const rect = (node: Element) => {
          const { x, y, width, height } = node.getBoundingClientRect();
          return { x, y, width, height };
        };
        const selectors = ['h1', '.hero-price', '.hero-copy button.primary', '.hero-visual'];
        return {
          frame: rect(element),
          parts: selectors.map(selector => {
            const part = element.querySelector(selector);
            if (!part) throw new Error('Componente ausente: ' + selector);
            return { selector, bounds: rect(part) };
          }),
          noOverflow: document.documentElement.scrollWidth <= window.innerWidth + 1
        };
      });
      const { frame } = geometry;
      expect(frame.height, 'hero a ' + width).toBeLessThan(420);
      for (const { selector, bounds } of geometry.parts) {
        const label = width + 'px ' + selector;
        expect(bounds.x, label).toBeGreaterThanOrEqual(frame.x - 1);
        expect(bounds.x+bounds.width, label).toBeLessThanOrEqual(frame.x+frame.width+1);
        expect(bounds.y+bounds.height, label).toBeLessThanOrEqual(frame.y+frame.height+1);
      }
      expect(geometry.noOverflow, 'overflow a ' + width).toBeTruthy();
    }
    await expect(page.locator('.hero-placeholder,.hero-checkout,.benefits,.purchase-path,.featured-grid')).toHaveCount(0);
    await expect(page.getByText('Todo lo que buscas', { exact: false })).toHaveCount(0);
  });

  test('bootstrap inicial consolida identidad, tema, categorías y destacados en una sola llamada', async ({ page }) => {
    const requests = {
      bootstrap: 0,
      identidad: 0,
      whatsapp: 0,
      tema: 0,
      categorias: 0,
      destacados: 0
    };

    page.on('request', request => {
      const url = request.url();
      if (/\/tienda\/bootstrap(?:\?|$)/.test(url)) requests.bootstrap += 1;
      if (/\/empresa-configuracion\/publica(?:\?|$)/.test(url)) requests.identidad += 1;
      if (/\/whatsapp\/publico(?:\?|$)/.test(url)) requests.whatsapp += 1;
      if (/\/tema-visual(?:\?|$)/.test(url)) requests.tema += 1;
      if (/\/tienda\/categorias(?:\?|$)/.test(url)) requests.categorias += 1;
      if (/\/tienda\/productos\/destacados(?:\?|$)/.test(url)) requests.destacados += 1;
    });

    await page.route('http://localhost:5005/tienda/bootstrap', async route => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        headers: { 'Access-Control-Allow-Origin': '*' },
        body: JSON.stringify({
          success: true,
          data: {
            identidad: empresaBase,
            tema: {
              colorPrimario: '#8b0000',
              colorSecundario: '#660000',
              colorAcento: '#b22222',
              fondoPrincipal: '#ffffff',
              fondoTarjetas: '#ffffff',
              menuLateral: '#8b0000',
              barraSuperior: '#ffffff',
              encabezados: '#111111',
              botonesPrincipales: '#8b0000',
              textoPrincipal: '#111111',
              textoSecundario: '#555555',
              colorExito: '#008000',
              colorAdvertencia: '#a06000',
              colorError: '#b00020',
              colorInformacion: '#005ea8'
            },
            categorias: [],
            destacados: []
          }
        })
      });
    });

    await abrirHome(page);

    await expect(page.locator('app-storefront-header .brand strong')).toContainText('Storefront Home Audit');
    await expect.poll(() => requests.bootstrap).toBe(1);
    expect(requests.identidad).toBe(0);
    expect(requests.whatsapp).toBe(0);
    expect(requests.tema).toBe(0);
    expect(requests.categorias).toBe(0);
    expect(requests.destacados).toBe(0);
  });

  test('demo: portada comercial no duplica catálogo, filtros ni paginación', async ({ page }) => {
    await prepararEmpresa(page);
    await page.setViewportSize({ width: 1366, height: 900 });
    await abrirHome(page);

    await expect(page.locator('app-storefront-header .skip-link')).toHaveAttribute('href', new URL(page.url()).pathname + new URL(page.url()).search + '#contenido-principal');
    await expect(page.locator('.category-card')).toHaveCount(6);
    await expect(page.locator('.hero')).toHaveCount(1);
    await expect(page.locator('.filters')).toHaveCount(0);
    await expect(page.locator('.catalog-toolbar')).toHaveCount(0);
    await expect(page.locator('.pagination')).toHaveCount(0);
    await expect(page.locator('article.product-card')).toHaveCount(0);
    await expect(page.locator('app-storefront-header').getByRole('link', { name: 'Productos', exact: true })).toHaveAttribute('href', '/tienda/productos');
    await expect(page.locator('#categorias').getByRole('link', { name: 'Ver todas', exact: false })).toHaveAttribute('href', '/tienda/categorias');
  });

  test('búsqueda del home navega al catálogo canónico y conserva el término', async ({ page }) => {
    await prepararEmpresa(page);
    await abrirHome(page);

    const search = page.locator('app-storefront-header').getByRole('searchbox', { name: 'Buscar productos, marcas o modelos' });
    await search.fill('Wireless Studio');
    await search.press('Enter');

    await expect(page).toHaveURL(/\/tienda\/productos\?q=Wireless(?:%20|\+)Studio/);
    await expect(page.getByRole('heading', { level: 1, name: 'Productos', exact: true })).toBeVisible();
    await expect(page.getByRole('status').filter({ hasText: '1 productos encontrados' })).toBeVisible();
    await expect(page.locator('article.product-card')).toContainText('Audífonos Wireless Studio');
  });

  test('categorías del home abren la URL pública canónica por slug', async ({ page }) => {
    await prepararEmpresa(page);
    await abrirHome(page);

    await page.getByRole('button', { name: 'Explorar Audio', exact: true }).click();
    await expect(page).toHaveURL(/\/tienda\/categoria\/demo-categoria-2$/);
    await expect(page.getByRole('heading', { level: 1, name: 'Audio', exact: true })).toBeVisible();
  });

  test('destacados demo respetan la marca comercial y navegan al detalle real', async ({ page }) => {
    await prepararEmpresa(page);
    await abrirHome(page);

    const destacado = page.locator('.hero');
    await expect(destacado).toHaveCount(1);
    await expect(destacado).toContainText('Laptop Pro 14');
    await destacado.getByRole('button', { name: 'Ver producto' }).click();
    await expect(page).toHaveURL(/\/tienda\/producto\/demo-producto-1$/);
    await expect(page.getByRole('heading', { level: 1, name: 'Laptop Pro 14', exact: true })).toBeVisible();
  });

  test('fuente real consulta destacados limitados sin descargar el catálogo completo', async ({ page }) => {
    await prepararEmpresa(page);
    const foto = 'https://qa-images.example.test/producto.png';
    await page.route(foto, route => route.fulfill({ status: 200, contentType: 'image/png', body: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/nxQAAAAASUVORK5CYII=', 'base64') }));
    let solicitudesCatalogoCompleto = 0;
    let solicitudesDestacados = 0;
    page.on('request', request => {
      if (/\/tienda\/productos(?:\?|$)/.test(request.url())) solicitudesCatalogoCompleto += 1;
      if (/\/tienda\/productos\/destacados(?:\?|$)/.test(request.url())) solicitudesDestacados += 1;
    });
    await page.route('http://localhost:5005/tienda/categorias', async route => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        headers: { 'Access-Control-Allow-Origin': '*' },
        body: JSON.stringify({
          success: true,
          data: [
            { id: 71, slug: 'hogar-real-71', nombre: 'Hogar real', descripcion: 'Categoría desde BD', totalProductos: 4 },
            { id: 72, slug: 'oficina-real-72', nombre: 'Oficina real', descripcion: 'Categoría desde BD', totalProductos: null }
          ]
        })
      });
    });
    await page.route('http://localhost:5005/tienda/productos/destacados?*', async route => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        headers: { 'Access-Control-Allow-Origin': '*' },
        body: JSON.stringify({
          success: true,
          data: [{
            id: 501,
            slug: 'laptop-real-501',
            nombre: 'Laptop Real Destacada',
            descripcion: 'Producto destacado persistido',
            categoriaId: 72,
            categoriaNombre: 'Oficina real',
            marcaNombre: 'Marca real',
            modeloNombre: 'Pro',
            precio: 12345,
            precioOferta: null,
            cantidadDisponible: 5,
            estaAgotado: false,
            sku: 'REAL-501',
            activo: true,
            esDestacado: true,
            fechaCreacion: '2026-09-18T12:00:00Z',
            imagenPrincipalUrl: foto,
            imagenes: [{ url: foto, orden: 0 }],
            modelos: [{
              productoVarianteId: 9001,
              modeloId: 77,
              modeloNombre: '16 GB / 512 GB',
              marcaNombre: 'Marca real',
              sku: 'REAL-501',
              precio: 12345,
              cantidadDisponible: 5,
              estaAgotado: false,
              imagenes: []
            }]
          }]
        })
      });
    });

    await abrirHome(page);
    await activarBaseDatos(page);

    await expect(page.locator('.category-card')).toHaveCount(2);
    await expect(page.getByRole('button', { name: 'Explorar Hogar real' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Explorar Oficina real' })).toBeVisible();
    await expect(page.locator('.hero')).toHaveCount(1);
    await expect(page.locator('.hero')).toContainText('Laptop Real Destacada');
    await expect(page.locator('.hero-price')).toContainText(/12[,.]345/);
    await expect(page.locator('.hero-visual img')).toHaveAttribute('src', foto);
    await expect.poll(() => page.locator('.hero-visual img').evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0);
    await expect(page.getByText('Producto destacado', { exact: true })).toBeVisible();
    await expect(page.getByText('Destacado de la tienda', { exact: true })).toHaveCount(0);
    await expect.poll(() => solicitudesCatalogoCompleto).toBe(0);
    await expect.poll(() => solicitudesDestacados).toBe(1);
  });

  test('fuente real sin destacados mantiene fallback comercial honesto', async ({ page }) => {
    await prepararEmpresa(page);
    await page.route('http://localhost:5005/tienda/categorias', async route => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        headers: { 'Access-Control-Allow-Origin': '*' },
        body: JSON.stringify({ success: true, data: [] })
      });
    });
    await page.route('http://localhost:5005/tienda/productos/destacados?*', async route => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        headers: { 'Access-Control-Allow-Origin': '*' },
        body: JSON.stringify({ success: true, data: [] })
      });
    });

    await abrirHome(page);
    await activarBaseDatos(page);

    await expect(page.locator('.hero')).toHaveCount(0);
    await expect(page.getByText('Aún no hay productos marcados como destacados', { exact: true })).toBeVisible();
    await expect(page.locator('.hero-placeholder,.hero-checkout,.benefits,.purchase-path,.featured-grid')).toHaveCount(0);
    await expect(page.locator('main > section').first()).not.toHaveClass(/hero/);
  });
  test('error de categorías reales permanece visible y nunca cae silenciosamente a demo', async ({ page }) => {
    await prepararEmpresa(page);
    await page.route('http://localhost:5005/tienda/categorias', async route => {
      await route.fulfill({
        status: 503,
        contentType: 'application/json',
        headers: { 'Access-Control-Allow-Origin': '*' },
        body: JSON.stringify({ success: false, message: 'Servicio no disponible' })
      });
    });
    await page.route('http://localhost:5005/tienda/productos/destacados?*', async route => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        headers: { 'Access-Control-Allow-Origin': '*' },
        body: JSON.stringify({ success: true, data: [] })
      });
    });

    await abrirHome(page);
    await activarBaseDatos(page);

    await expect(page.getByRole('heading', { name: 'No pudimos cargar las categorías' })).toBeVisible();
    await expect(page.locator('.category-card')).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Explorar Computadoras' })).toHaveCount(0);
  });

  test('QA lote 42: bootstrap tardío no sustituye la fuente de portada seleccionada', async ({ page }) => {
    let liberar!: () => void;
    let iniciar!: () => void;
    const demora = new Promise<void>(resolve => { liberar = resolve; });
    const iniciada = new Promise<void>(resolve => { iniciar = resolve; });
    const headers = { 'Access-Control-Allow-Origin': '*' };
    await page.route('http://localhost:5005/tienda/bootstrap', async route => {
      iniciar();
      await demora;
      await route.fulfill({
        status: 200, contentType: 'application/json', headers,
        body: JSON.stringify({
          success: true, data: {
            identidad: empresaBase,
            tema: {
              colorPrimario: '#8b0000', colorSecundario: '#660000', colorAcento: '#b22222',
              fondoPrincipal: '#ffffff', fondoTarjetas: '#ffffff', menuLateral: '#8b0000', barraSuperior: '#ffffff',
              encabezados: '#111111', botonesPrincipales: '#8b0000', textoPrincipal: '#111111', textoSecundario: '#555555',
              colorExito: '#008000', colorAdvertencia: '#a06000', colorError: '#b00020', colorInformacion: '#005ea8'
            },
            categorias: [{ id: 77, slug: 'anterior-77', nombre: 'Categoría anterior', totalProductos: null }],
            destacados: []
          }
        })
      });
    });
    await page.route('http://localhost:5005/tienda/categorias', route => route.fulfill({
      status: 200, contentType: 'application/json', headers,
      body: JSON.stringify({ success: true, data: [
        { id: 78, slug: 'vigente-78', nombre: 'Categoría vigente', totalProductos: null }
      ] })
    }));
    await page.route('http://localhost:5005/tienda/productos/destacados?*', route => route.fulfill({
      status: 200, contentType: 'application/json', headers,
      body: JSON.stringify({ success: true, data: [] })
    }));
    try {
      await abrirHome(page);
      await iniciada;
      await activarBaseDatos(page);
      await expect(page.getByRole('button', { name: 'Explorar Categoría vigente' })).toBeVisible();
      const respuesta = page.waitForResponse(r => r.url() === 'http://localhost:5005/tienda/bootstrap');
      liberar();
      await respuesta;
      await expect(page.locator('app-storefront-header .brand strong')).toContainText('Storefront Home Audit');
      await expect(page.getByRole('button', { name: 'Explorar Categoría vigente' })).toBeVisible();
      await expect(page.getByRole('button', { name: 'Explorar Categoría anterior' })).toHaveCount(0);
      await expect(page.locator('.hero')).toHaveCount(0);
    } finally {
      liberar();
    }
  });

  test('carrito ya hidratado conserva continuidad al volver al home y la portada refluye hasta 320px', async ({ page }) => {
    await prepararEmpresa(page);
    await page.setViewportSize({ width: 1366, height: 900 });
    await page.goto('/tienda/productos');
    await expect(page.getByRole('status').filter({ hasText: '14 productos encontrados' })).toBeVisible();

    const laptop = page.locator('article.product-card').filter({ hasText: 'Laptop Pro 14' });
    await laptop.getByRole('button', { name: 'Agregar Laptop Pro 14' }).click();
    const catalogHeader = page.locator('app-storefront-header');
    await expect(catalogHeader.getByRole('button', { name: 'Abrir carrito con 1 unidades' })).toBeVisible();
    await catalogHeader.getByRole('link', { name: 'Inicio', exact: true }).click();

    await expect(page).toHaveURL(/\/tienda$/);
    const homeHeader = page.locator('app-storefront-header');
    await expect(homeHeader.getByRole('button', { name: 'Abrir carrito con 1 unidades' })).toBeVisible();
    await homeHeader.getByRole('button', { name: 'Abrir carrito con 1 unidades' }).click();
    await expect(page).toHaveURL(/\/tienda\/carrito$/);
    await expect(page.locator('.cart-item')).toContainText('Laptop Pro 14');

    await page.goto('/tienda');
    for (const width of [760, 390, 320]) {
      await page.setViewportSize({ width, height: 844 });
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      expect(overflow, `overflow horizontal a ${width}px`).toBeLessThanOrEqual(0);
    }

    await page.setViewportSize({ width: 320, height: 844 });
    const ctas = await page.locator('.hero .button').evaluateAll(elements =>
      elements.map(element => Math.round(element.getBoundingClientRect().height))
    );
    expect(ctas.length).toBeGreaterThan(0);
    expect(ctas.every(height => height >= 44)).toBe(true);
  });
});
