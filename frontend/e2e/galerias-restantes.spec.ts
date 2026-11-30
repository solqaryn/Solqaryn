import { expect, test, Locator, Page } from './tenant-aware-test';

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
    if (path.startsWith('/permisos/mis-permisos/empresa/')) return route.fulfill({ json: ok({ esAdministrador: true, permisos: [] }) });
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
      await expect(gallery.getByText('Crear galería propia', { exact: true })).toBeVisible();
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
      await expect(gallery.getByText('Agregar imágenes', { exact: true })).toBeVisible();
      await expect(gallery.locator('.variant-gallery-item.fallback')).toHaveCount(0);
      await expect(gallery.getByRole('button', { name: 'Eliminar imagen', exact: true })).toBeVisible();
      await sinDesborde(gallery);
      await gallery.screenshot({ path: testInfo.outputPath('variante-propia.png') });
      expect(state.otras + state.datos + state.galerias).toBe(0);
    });
  });
}
