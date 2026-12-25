import { expect, test, Locator, Page, permisosAdministradorVisual } from './tenant-aware-test';

const API = 'http://localhost:5005';
const media = 'https://galerias-qa.invalid/';
const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=', 'base64');
const ok = (data: unknown) => ({ success: true, data, message: 'OK', errors: [] });
const a = 'a'.repeat(32), b = 'b'.repeat(32), c = 'c'.repeat(32), version = 'd'.repeat(32);
const categoria = { id: 41, nombre: 'Categoría QA Galería', descripcion: 'Registro sintético', activa: true, totalProductos: 0, fechaCreacion: '', fechaActualizacion: '' };
const generales = [
  { id: 11, url: media + 'producto-a.png', orden: 0, esPrincipal: true, productoVarianteId: null },
  { id: 12, url: media + 'producto-b.png', orden: 1, esPrincipal: false, productoVarianteId: null }
];
const especifica = { id: 13, url: media + 'variante.png', orden: 0, esPrincipal: true, productoVarianteId: 504 };
const variante = { id: 503, productoId: 501, productoNombre: 'Producto QA Galería', etiqueta: 'QA respaldo', sku: 'QA-503', cantidad: 8, umbralStockBajo: 2, costo: 100, precio: 180, activo: true, esTecnica: false, tieneStockBajo: false, estaAgotada: false, estadoInventario: 'Disponible', fechaCreacion: '', fechaActualizacion: '' };
const propia = { ...variante, id: 504, etiqueta: 'QA específica', sku: 'QA-504' };
const producto = { id: 501, nombre: variante.productoNombre, marca: 'QA', modelo: 'QA', cantidad: 16, costo: 100, precio: 180, precioMinimo: 180, precioMaximo: 180, umbralStockBajo: 2, tieneStockBajo: false, estaAgotado: false, estadoInventario: 'Disponible', activo: true, categoriaId: 41, categoriaNombre: categoria.nombre, imagenPrincipalUrl: generales[0].url, imagenes: [...generales, especifica], totalImagenes: 3, variantes: [variante, propia], totalVariantes: 2, usaVariantes: true, fechaCreacion: '', fechaActualizacion: '' };

async function setup(page: Page) {
  await page.addInitScript(() => {
    localStorage.setItem('solqaryn_token', 'e2e-galerias-restantes');
    localStorage.setItem('solqaryn_user', 'qa_visual');
    localStorage.setItem('solqaryn_nombre_completo', 'QA Visual');
    localStorage.setItem('solqaryn_rol', 'Administrador');
    localStorage.setItem('solqaryn_expira_en', '2099-12-31T23:59:59Z');
    localStorage.setItem('solqaryn_empresa_solicitada_id', '1');
  });
  const state = {
    imagenes: [{ id: a, url: media + 'categoria-a.png' }, { id: b, url: media + 'categoria-b.png' }],
    version, datos: 0, galerias: 0, otras: 0, payload: '', fallo: false
  };
  await page.route(media + '**', route => route.fulfill({ contentType: 'image/png', body: png }));
  await page.route(url => url.origin === API, async route => {
    const req = route.request();
    const path = new URL(req.url()).pathname;
    const method = req.method();
    if (path.startsWith('/tenant-context/') && method === 'GET') return route.fallback();
    if (path === '/categorias/41/imagenes' && method === 'PUT') {
      state.galerias++;
      state.payload = req.postDataBuffer()!.toString('utf8');
      state.imagenes = [{ id: b, url: media + 'categoria-b.png' }, { id: c, url: media + 'categoria-c.png' }];
      state.version = 'e'.repeat(32);
      return route.fulfill({ json: ok({ version: state.version, imagenes: state.imagenes }) });
    }
    if (path === '/categorias/41' && method === 'PUT') {
      state.datos++;
      return route.fulfill({ json: ok(categoria) });
    }
    if (method !== 'GET') {
      state.otras++;
      return route.fulfill({ status: 403, json: { success: false, message: 'Escritura no permitida en fixture' } });
    }
    if (path.startsWith('/permisos/mis-permisos/empresa/')) return route.fulfill({ json: ok(permisosAdministradorVisual()) });
    if (path === '/empresas') return route.fulfill({ json: ok([{ id: 1, nombre: 'Empresa QA', activa: true }]) });
    if (path === '/categorias' || path === '/categorias/activas') return route.fulfill({ json: ok([categoria]) });
    if (path === '/categorias/41') return route.fulfill({ json: ok(categoria) });
    if (path === '/categorias/41/imagenes') {
      if (state.fallo) return route.fulfill({ status: 503, json: { success: false, message: 'No disponible' } });
      return route.fulfill({ json: ok({ version: state.version, imagenes: state.imagenes }) });
    }
    if (path === '/productos') return route.fulfill({ json: ok({ items: [producto], totalCount: 1, page: 1, pageSize: 10, totalPages: 1 }) });
    if (path === '/productos/501') return route.fulfill({ json: ok(producto) });
    if (path === '/productos/501/variantes/503/imagenes') return route.fulfill({ json: ok(generales) });
    if (path === '/productos/501/variantes/504/imagenes') return route.fulfill({ json: ok([especifica]) });
    if (/^\/(?:marcas|modelos|colores|tallas|almacenes)(?:\/(?:activos|activas))?$/.test(path)) return route.fulfill({ json: ok([]) });
    return route.fulfill({ status: 404, json: { success: false, message: 'Ruta no simulada' } });
  });
  return state;
}

async function sinDesborde(region: Locator) {
  await expect.poll(() => region.evaluate(el => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(2);
}
async function cuadrada(item: Locator) {
  await expect(item).toBeVisible();
  await expect.poll(async () => {
    const rect = await item.boundingBox();
    return rect ? Math.abs(rect.width - rect.height) : Infinity;
  }).toBeLessThan(3);
}

for (const viewport of [{ width: 1280, height: 900 }, { width: 390, height: 844 }]) {
  test.describe('Galerías restantes ' + viewport.width, () => {
    test.use({ viewport, hasTouch: viewport.width < 600 });
    test('QA visual: categorías, portada, guardado simulado y consulta ' + viewport.width, async ({ page }, testInfo) => {
      const state = await setup(page);
      if (viewport.width > 600) {
        await page.goto('/categorias');
        await page.getByRole('row').filter({ hasText: categoria.nombre }).getByTitle('Editar', { exact: true }).click();
        await expect(page.locator('app-alert-dialog').getByRole('heading',{name:'Abrir edición',exact:true})).toBeVisible();
        await page.locator('app-alert-dialog').getByRole('button',{name:'Editar',exact:true}).click();
        await expect(page.locator('app-alert-dialog')).toHaveCount(0);
      } else await page.goto('/categorias/41/editar');
      const gallery = page.getByRole('region', { name: 'Imágenes de la categoría' });
      await expect(gallery.getByText('2/5 fotos', { exact: true })).toBeVisible();
      const items = gallery.locator('.gallery-item');
      await expect(items).toHaveCount(2);
      if (viewport.width > 600) await items.nth(1).hover();
      await gallery.getByRole('button', { name: 'Establecer foto 2 como portada', exact: true }).click();
      await expect(items.nth(0).locator('img')).toHaveAttribute('src', media + 'categoria-b.png');
      await expect(items.nth(1).locator('img')).toHaveAttribute('src', media + 'categoria-a.png');
      if (viewport.width > 600) await items.nth(1).hover();
      await gallery.getByRole('button', { name: 'Retirar foto 2', exact: true }).click();
      await expect(items).toHaveCount(1);
      await expect(items.first().locator('img')).toHaveAttribute('src', media + 'categoria-b.png');
      await cuadrada(items.first());
      await expect(gallery.getByRole('button', { name: 'Agregar foto JPG, PNG o WebP' })).toBeVisible();
      await sinDesborde(gallery);
      await gallery.screenshot({ path: testInfo.outputPath('categoria-miniatura.png') });
      const archivos = gallery.locator('input[type=file]');
      await archivos.setInputFiles(Array.from({ length: 5 }, (_, n) => ({ name: 'extra-' + n + '.png', mimeType: 'image/png', buffer: png })));
      await expect(gallery.getByRole('alert')).toContainText('hasta cinco imágenes');
      await expect(items).toHaveCount(1);
      await archivos.setInputFiles({ name: 'categoria-nueva.png', mimeType: 'image/png', buffer: png });
      await expect(gallery.getByText('2/5 fotos', { exact: true })).toBeVisible();
      await expect(items.nth(1).locator('img')).toHaveAttribute('src', /^blob:/);
      await page.getByRole('button', { name: 'Guardar', exact: true }).click();
      await expect(page.getByRole('heading', { name: 'Confirmar actualización', exact: true })).toBeVisible();
      await page.getByRole('dialog').last().getByRole('button', { name: 'Guardar', exact: true }).click();
      await expect.poll(() => state.galerias).toBe(1);
      expect(state.datos).toBe(1);
      expect(state.payload).toContain(version);
      expect(state.payload).toContain('e:' + b);
      expect(state.payload).toContain('n:0');
      expect(state.payload.indexOf('e:' + b)).toBeLessThan(state.payload.indexOf('n:0'));
      expect(state.payload).not.toContain('e:' + a);
      await page.goto('/categorias');
      await page.getByRole('button', { name: 'Ver ' + categoria.nombre, exact: true }).click();
      const dialog = page.getByRole('dialog');
      const viewer = dialog.locator('app-galeria-lectura');
      await expect(viewer.getByText('Foto 1 de 2', { exact: true })).toBeVisible();
      await expect(viewer.locator('.hero-img')).toHaveAttribute('src', media + 'categoria-b.png');
      await viewer.getByRole('button', { name: 'Ver fotografía 2', exact: true }).click();
      await expect(viewer.locator('.hero-img')).toHaveAttribute('src', media + 'categoria-c.png');
      await expect(viewer.getByRole('button', { name: 'Ver fotografía 2', exact: true })).toHaveAttribute('aria-pressed', 'true');
      await expect(dialog.locator('input[type=file]')).toHaveCount(0);
      await expect(dialog.getByRole('button', { name: 'Guardar', exact: true })).toHaveCount(0);
      await sinDesborde(dialog);
      await viewer.screenshot({ path: testInfo.outputPath('categoria-detalle.png') });
      await dialog.getByRole('button', { name: 'Cerrar', exact: true }).click();
      await expect(dialog).toHaveCount(0);
      state.fallo = true;
      await page.getByRole('button', { name: 'Ver ' + categoria.nombre, exact: true }).click();
      await expect(dialog.getByRole('alert')).toContainText('No fue posible consultar las imágenes');
      await expect(dialog.locator('app-galeria-lectura')).toHaveCount(0);
      expect(state.galerias).toBe(1);
      expect(state.datos).toBe(1);
      expect(state.otras).toBe(0);
    });

    test('QA visual: productos, galería general y visor ' + viewport.width, async ({ page }, testInfo) => {
      const state = await setup(page);
      if (viewport.width > 600) {
        await page.goto('/productos');
        await page.getByRole('button', { name: 'Editar ' + producto.nombre, exact: true }).click();
        await expect(page.locator('app-alert-dialog').getByRole('heading',{name:'Abrir edición',exact:true})).toBeVisible();
        await page.locator('app-alert-dialog').getByRole('button',{name:'Editar',exact:true}).click();
        await expect(page.locator('app-alert-dialog')).toHaveCount(0);
      } else await page.goto('/productos/501/editar');
      const gallery = page.getByRole('region', { name: 'Fotos generales del producto' });
      await expect(gallery.getByText('2/5 fotos', { exact: true })).toBeVisible();
      const items = gallery.locator('.gallery-item');
      await expect(items).toHaveCount(2);
      if (viewport.width > 600) await items.nth(1).hover();
      await items.nth(1).getByRole('button', { name: 'Marcar imagen como principal', exact: true }).click();
      await expect(gallery.locator('.gallery-item.principal img')).toHaveAttribute('src', generales[1].url);
      if (viewport.width > 600) await items.first().hover();
      await items.first().getByRole('button', { name: 'Quitar imagen', exact: true }).click();
      await expect(items).toHaveCount(1);
      await expect(items.first().locator('img')).toHaveAttribute('src', generales[1].url);
      await cuadrada(items.first());
      await expect(gallery.locator('.gallery-upload')).toBeVisible();
      await sinDesborde(gallery);
      await gallery.screenshot({ path: testInfo.outputPath('producto-editor.png') });
      await gallery.locator('input[type=file]').setInputFiles({ name: 'producto-nuevo.png', mimeType: 'image/png', buffer: png });
      await expect(gallery.getByText('2/5 fotos', { exact: true })).toBeVisible();
      await expect(items.nth(1).locator('img')).toHaveAttribute('src', /^blob:/);
      // No persistir cambios: el producto de detalle conserva el fixture inicial.
      await page.goto('/productos/501');
      const hero = page.locator('app-producto-imagen[data-variant="hero"] img');
      await expect(hero).toHaveAttribute('src', generales[0].url);
      await expect(hero).toHaveAttribute('fetchpriority', 'high');
      const detail = page.locator('.galeria');
      await expect(detail.locator('.galeria-item')).toHaveCount(3);
      await sinDesborde(detail);
      await detail.getByRole('button', { name: 'Ampliar imagen 2 de ' + producto.nombre, exact: true }).click();
      const lightbox = page.getByRole('dialog', { name: 'Imagen ampliada de ' + producto.nombre, exact: true });
      await expect(lightbox.locator('img')).toHaveAttribute('src', generales[1].url);
      await lightbox.screenshot({ path: testInfo.outputPath('producto-visor.png') });
      await lightbox.getByRole('button', { name: 'Cerrar imagen ampliada', exact: true }).click();
      await expect(lightbox).toHaveCount(0);
      expect(state.otras + state.datos + state.galerias).toBe(0);
    });

    test('QA visual: variantes, respaldo y fotografías específicas ' + viewport.width, async ({ page }, testInfo) => {
      const state = await setup(page);
      await page.goto('/productos/501/variantes');
      await page.getByRole('button', { name: 'Administrar imágenes de ' + variante.etiqueta, exact: true }).click();
      const gallery = page.locator('#galeria-variante');
      await expect(gallery.getByRole('button', { name: 'Crear galería propia JPG, PNG o WebP' })).toBeVisible();
      await expect(gallery.getByText('0/5 específicas', { exact: true })).toBeVisible();
      await cuadrada(gallery.locator('.gallery-item').first());
      await cuadrada(gallery.locator('.gallery-upload'));
      await expect(gallery.locator('.gallery-grid > .gallery-upload')).toHaveCount(1);
      await expect(gallery.locator('.variant-gallery-item.fallback')).toHaveCount(2);
      await expect(gallery.getByText('General · respaldo', { exact: true })).toHaveCount(2);
      await expect(gallery.getByRole('button', { name: 'Eliminar imagen', exact: true })).toHaveCount(0);
      await expect(gallery.getByRole('button', { name: 'Marcar como principal', exact: true })).toHaveCount(0);
      await sinDesborde(gallery);
      await gallery.screenshot({ path: testInfo.outputPath('variante-respaldo.png') });
      await gallery.getByRole('button', { name: 'Cerrar galería de variante', exact: true }).click();
      await expect(gallery).toHaveCount(0);
      await page.getByRole('button', { name: 'Administrar imágenes de ' + propia.etiqueta, exact: true }).click();
      await expect(gallery.locator('.variant-gallery-item.principal img')).toHaveAttribute('src', especifica.url);
      await expect(gallery.getByRole('button', { name: 'Agregar imágenes JPG, PNG o WebP' })).toBeVisible();
      await expect(gallery.getByText('1/5 específicas', { exact: true })).toBeVisible();
      await cuadrada(gallery.locator('.gallery-item').first());
      await cuadrada(gallery.locator('.gallery-upload'));
      await expect.poll(async () => (await gallery.getByRole('button', { name: 'Eliminar imagen', exact: true }).boundingBox())?.height ?? 0).toBeGreaterThanOrEqual(44);
      await expect(gallery.locator('.variant-gallery-item.fallback')).toHaveCount(0);
      await expect(gallery.getByRole('button', { name: 'Eliminar imagen', exact: true })).toBeVisible();
      await sinDesborde(gallery);
      await gallery.screenshot({ path: testInfo.outputPath('variante-propia.png') });
      expect(state.otras + state.datos + state.galerias).toBe(0);
    });
  });
}

const sinImagen = { ...producto, id: 502, nombre: 'Producto QA sin imagen', imagenPrincipalUrl: null, imagenes: [], totalImagenes: 0, variantes: [], totalVariantes: 0, usaVariantes: false };
const imagenRota = { ...sinImagen, id: 505, nombre: 'Producto QA imagen rota', imagenPrincipalUrl: media + 'rota.png' };
const productosConsumo = [producto, sinImagen, imagenRota];
const detallesConsumo = productosConsumo.map((p, n) => ({
  id: 81 + n, productoId: p.id, productoVarianteId: n === 0 ? variante.id : null,
  productoNombre: p.nombre, productoMarca: p.marca, productoModelo: p.modelo,
  productoSku: n === 0 ? variante.sku : null, productoImagenPrincipalUrl: p.imagenPrincipalUrl,
  cantidad: 1, costoUnitario: 100, precioUnitario: 100, subtotal: 100
}));
const calculoConsumo = { importeBruto: 300, importeProductos: 300, subtotal: 300, subtotalNeto: 300, totalDescuento: 0, descuentosAplicados: [], impuestosAplicados: [], totalImpuesto: 0, impuestoIncluido: 0, impuestoAdicional: 0, costoEnvio: 0, envioExonerado: false, total: 300 };
function transaccionConsumo(n: number) {
  return { ...calculoConsumo, id: 601 + n, numeroCompra: 'C-GAL-QA-' + n, numeroVenta: 'V-GAL-QA-' + n,
    fecha: '2026-11-29T12:00:00Z', fechaCreacion: '2026-11-29T12:00:00Z',
    clienteNombre: 'Cliente QA', proveedorNombre: 'Proveedor QA', estado: 'Borrador',
    estadoPago: 'Pendiente', metodoPago: 'Efectivo', impuesto: 0, descuento: 0, utilidadBruta: 0,
    notas: '', detalles: n === 0 ? detallesConsumo : [detallesConsumo[n]] };
}
async function setupConsumidores(page: Page) {
  const state = Object.assign(await setup(page), { calculosEdicionVenta: 0 });
  await page.route(media + 'rota.png', route => route.abort('failed'));
  await page.route(url => url.origin === API, async route => {
    const req = route.request(), path = new URL(req.url()).pathname;
    if (path === '/compras/calcular' && req.method() === 'POST') return route.fulfill({ json: ok(calculoConsumo) });
    if (path === '/ventas/601/calcular' && req.method() === 'POST') {
      const body = req.postDataJSON();
      expect(body.detalles.map((detalle: { productoId: number; cantidad: number }) => [detalle.productoId, detalle.cantidad]))
        .toEqual(detallesConsumo.map(detalle => [detalle.productoId, detalle.cantidad]));
      state.calculosEdicionVenta++;
      return route.fulfill({ json: ok(calculoConsumo) });
    }
    if (req.method() !== 'GET') return route.fallback();
    if (path === '/productos/502') return route.fulfill({ json: ok(sinImagen) });
    if (path === '/productos/505') return route.fulfill({ json: ok(imagenRota) });
    if (path === '/costos-envio') return route.fulfill({ json: ok([]) });
    if (path === '/metodos-pago/activos') return route.fulfill({ json: ok([{ id: 1, codigo: 'EFECTIVO', nombre: 'Efectivo', tipo: 'Efectivo', activo: true, orden: 0 }]) });
    if (/^\/(?:compras|ventas)$/.test(path)) return route.fulfill({ json: ok({ items: [0,1,2].map(transaccionConsumo), totalCount: 3, page: 1, pageSize: 10, totalPages: 1 }) });
    if (/^\/(?:compras|ventas)\/601$/.test(path)) return route.fulfill({ json: ok(transaccionConsumo(0)) });
    if (/^\/(?:compras|ventas)\/601\/documentos$/.test(path)) return route.fulfill({ json: ok([]) });
    if (path === '/inventario/movimientos/paged') return route.fulfill({ json: ok({
      items: detallesConsumo.map((d, n) => ({ ...d, id: 801+n, tipo: 'Entrada', causa: 'Compra', cantidad: 1, stockAnterior: 7, stockNuevo: 8, costoUnitario: 100, precioUnitario: 100, fecha: '2026-11-29T12:00:00Z', almacenId: null, ubicacionAlmacenId: null, referenciaTipo: 'Compra', referenciaId: 601, origenTipo: 'Compra', origenId: 601, creadoPorNombreUsuario: 'QA' })),
      totalCount: 3, page: 1, pageSize: 25, totalPages: 1
    }) });
    return route.fallback();
  });
  return state;
}
async function verificarMiniaturas(contenedor: Locator, selector: string, varianteVisual: 'thumbnail' | 'line') {
  const fotos = contenedor.locator(selector + ' app-producto-imagen[data-variant="' + varianteVisual + '"]');
  await expect(fotos).toHaveCount(3);
  const imagen = fotos.nth(0).locator('img');
  await imagen.scrollIntoViewIfNeeded();
  await expect(imagen).toHaveAttribute('src', generales[0].url);
  await expect(imagen).toHaveAttribute('loading', 'lazy');
  await expect(imagen).toHaveAttribute('alt', 'Imagen de ' + producto.nombre);
  await expect.poll(() => imagen.evaluate((el: HTMLImageElement) => el.complete && el.naturalWidth > 0)).toBe(true);
  for (const n of [1,2]) {
    await fotos.nth(n).scrollIntoViewIfNeeded();
    await expect(fotos.nth(n).getByRole('img', { name: /no tiene imagen disponible|Producto sin imagen disponible/ })).toBeVisible();
    await expect(fotos.nth(n).locator('img')).toHaveCount(0);
  }
  for (let n = 0; n < 3; n++) {
    await cuadrada(fotos.nth(n));
  }
}
for (const viewport of [{ width: 1280, height: 900 }, { width: 390, height: 844 }]) {
  test.describe('Consumidores de miniaturas ' + viewport.width, () => {
    test.use({ viewport, hasTouch: viewport.width < 600 });
    for (const modulo of ['compras', 'ventas']) {
      test('QA visual: miniaturas de ' + modulo + ' en listado, detalle y editor ' + viewport.width, async ({ page }, testInfo) => {
        const state = await setupConsumidores(page);
        await page.goto('/' + modulo);
        const table = page.locator('table.app-data-table');
        await verificarMiniaturas(table, '.transaction-image-cell', 'thumbnail');
        await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(2);
        await table.screenshot({ path: testInfo.outputPath(modulo + '-miniaturas-listado.png') });
        const numero = (modulo === 'compras' ? 'C' : 'V') + '-GAL-QA-0';
        await table.getByRole('button', { name: 'Ver ' + numero, exact: true }).click();
        const dialog = page.getByRole('dialog');
        await verificarMiniaturas(dialog, '.producto-imagen-cell', 'thumbnail');
        await sinDesborde(dialog);
        await dialog.screenshot({ path: testInfo.outputPath(modulo + '-miniaturas-detalle.png') });
        await dialog.getByRole('button', { name: 'Cerrar', exact: true }).click();
        await expect(dialog).toHaveCount(0);
        await table.getByRole('button', { name: 'Editar ' + numero, exact: true }).click();
        await expect(page.locator('app-alert-dialog').getByRole('heading',{name:'Abrir edición',exact:true})).toBeVisible();
        await page.locator('app-alert-dialog').getByRole('button',{name:'Editar',exact:true}).click();
        await expect(page.locator('app-alert-dialog')).toHaveCount(0);
        await verificarMiniaturas(dialog, '.col-imagen', 'line');
        if (modulo === 'ventas') await expect.poll(() => state.calculosEdicionVenta).toBe(1);
        await sinDesborde(dialog);
        await dialog.screenshot({ path: testInfo.outputPath(modulo + '-miniaturas-editor.png') });
        await dialog.getByRole('button', { name: 'Cancelar', exact: true }).click();
        await expect(page.locator('app-alert-dialog').getByRole('heading',{name:'Descartar cambios',exact:true})).toBeVisible();
        await page.locator('app-alert-dialog').getByRole('button',{name:'Descartar cambios',exact:true}).click();
        await expect(dialog).toHaveCount(0);
        expect(state.otras + state.datos + state.galerias).toBe(0);
      });
    }
    test('QA visual: miniaturas de Kardex y degradación accesible ' + viewport.width, async ({ page }, testInfo) => {
      const state = await setupConsumidores(page);
      await page.route(url => url.origin === API && url.pathname === '/productos', route => {
        const url = new URL(route.request().url());
        expect(url.searchParams.get('page')).toBe('1');
        expect(url.searchParams.get('pageSize')).toBe('100');
        return route.fulfill({ json: ok({ items: [producto], totalCount: 1, page: 1, pageSize: 100, totalPages: 1 }) });
      });
      await page.goto('/inventario/movimientos');
      const table = page.locator('table').filter({ has: page.locator('.producto-imagen-cell') });
      await verificarMiniaturas(table, '.producto-imagen-cell', 'thumbnail');
      await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(2);
      await table.screenshot({ path: testInfo.outputPath('kardex-miniaturas.png') });
      expect(state.otras + state.datos + state.galerias).toBe(0);
    });
  });
}
