import { expect, test, permisosAdministradorVisual } from './tenant-aware-test';

const API = 'http://localhost:5005';
const ruta = API + '/sucursales/41/galeria/empresas/1';
const a = 'a'.repeat(32), b = 'b'.repeat(32), c = 'c'.repeat(32), version = 'd'.repeat(32);
const ok = (data: unknown) => ({ success: true, data, message: 'OK', errors: [] });
const sucursal = { id: 41, empresaId: 1, codigo: 'S-QA', nombre: 'Sucursal QA', direccion: 'Dirección de prueba', telefono: '', correo: '', zonaHoraria: 'America/Tegucigalpa', activa: true, fechaCreacion: '', fechaActualizacion: '' };

for (const viewport of [{ width: 1280, height: 900 }, { width: 390, height: 844 }]) {
  test('QA visual: galería privada de sucursal ' + viewport.width, async ({ page }, testInfo) => {
    await page.setViewportSize(viewport);
    await page.addInitScript(() => {
      localStorage.setItem('solqaryn_token', 'e2e-galeria-sucursal');
      localStorage.setItem('solqaryn_user', 'qa_visual');
      localStorage.setItem('solqaryn_nombre_completo', 'QA Visual');
      localStorage.setItem('solqaryn_rol', 'Administrador');
      localStorage.setItem('solqaryn_expira_en', '2099-12-31T23:59:59Z');
      localStorage.setItem('solqaryn_empresa_solicitada_id', '1');
    });
    const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=', 'base64');
    let imagenes = [{ id: a, portada: true }, { id: b, portada: false }];
    let escrituras = 0, datosGuardados = 0, payload = '', sinServicio = false;
    const peticiones: { url: string; auth: string | undefined; empresa: string | undefined }[] = [];
    await page.route(API + '/permisos/mis-permisos/empresa/*', r => r.fulfill({ json: ok(permisosAdministradorVisual()) }));
    await page.route(url => url.origin === API && url.pathname === '/empresas', r => r.fulfill({ json: ok([{ id: 1, nombre: 'Empresa QA', activa: true }]) }));
    await page.route(url => url.origin === API && url.pathname === '/sucursales', r => r.fulfill({ json: ok({ items: [sucursal], total: 1, pagina: 1, tamanoPagina: 10, totalPaginas: 1 }) }));
    await page.route(API + '/sucursales/41', r => {
      if (r.request().method() !== 'GET') datosGuardados++;
      return r.fulfill({ json: ok(sucursal) });
    });
    await page.route(ruta, r => {
      if (sinServicio) return r.fulfill({ status: 503, json: { success: false, message: 'No habilitada' } });
      if (r.request().method() === 'PUT') {
        escrituras++;
        payload = r.request().postDataBuffer()!.toString('utf8');
        imagenes = [{ id: b, portada: true }, { id: c, portada: false }];
      }
      return r.fulfill({ json: ok({ version: escrituras ? 'e'.repeat(32) : version, imagenes, retirosPendientes: 0 }) });
    });
    await page.route(ruta + '/imagenes/*', r => {
      const headers = r.request().headers();
      peticiones.push({ url: r.request().url(), auth: headers['authorization'], empresa: headers['x-empresa-id'] });
      return r.fulfill({ contentType: 'image/png', body: png, headers: { 'cache-control': 'no-store' } });
    });
    if (viewport.width > 600) {
      await page.goto('/sucursales');
      await page.getByRole('button', { name: 'Editar Sucursal QA', exact: true }).click();
      await expect(page.locator('app-alert-dialog').getByRole('heading',{name:'Abrir edición',exact:true})).toBeVisible();
      await page.locator('app-alert-dialog').getByRole('button',{name:'Editar',exact:true}).click();
      await expect(page.locator('app-alert-dialog')).toHaveCount(0);
      await expect(page.getByRole('heading', { name: 'Editar sucursal', exact: true })).toBeVisible();
    } else {
      await page.goto('/sucursales/41/editar');
    }
    const galeria = page.getByRole('region', { name: 'Galería de sucursal' });
    await expect(galeria.getByText('2 de 5', { exact: true })).toBeVisible();
    await expect(galeria.locator('img')).toHaveCount(2);
    expect(await galeria.locator('img').evaluateAll(imgs => imgs.every(i => (i as HTMLImageElement).src.startsWith('blob:')))).toBe(true);
    expect(peticiones.length).toBe(2);
    expect(peticiones.every(p => p.url.startsWith(ruta) && p.auth === 'Bearer e2e-galeria-sucursal' && p.empresa === '1')).toBe(true);
    const fotosIniciales = galeria.locator('img');
    const portadaInicial = (await fotosIniciales.nth(0).getAttribute('src'))!;
    const segundaInicial = (await fotosIniciales.nth(1).getAttribute('src'))!;
    expect(portadaInicial).toMatch(/^blob:/);
    expect(segundaInicial).toMatch(/^blob:/);
    expect(segundaInicial).not.toBe(portadaInicial);
    await galeria.getByRole('button', { name: 'Hacer portada de foto 2', exact: true }).click();
    // La acción siguiente es posicional: esperar el nuevo orden renderizado,
    // no sólo la finalización del clic que cambia la portada.
    await expect(fotosIniciales.nth(0)).toHaveAttribute('src', segundaInicial);
    await expect(fotosIniciales.nth(1)).toHaveAttribute('src', portadaInicial);
    await galeria.getByRole('button', { name: 'Quitar foto 2', exact: true }).click();
    await expect(galeria.getByText('1 de 5', { exact: true })).toBeVisible();
    await expect(fotosIniciales).toHaveCount(1);
    await expect(fotosIniciales.first()).toHaveAttribute('src', segundaInicial);
    const miniatura = galeria.locator('.gallery-item');
    await expect(miniatura).toHaveCount(1);
    await expect(galeria.getByRole('button', { name: 'Agregar foto JPG, PNG o WebP' })).toBeVisible();
    const cuadro = await miniatura.boundingBox();
    expect(cuadro).not.toBeNull();
    expect(cuadro!.width).toBeLessThan(210);
    expect(Math.abs(cuadro!.width - cuadro!.height)).toBeLessThan(3);
    await page.screenshot({ path: testInfo.outputPath('galeria-sucursal-miniatura-unica.png') });
    const base64 = await page.evaluate(() => {
      const canvas = document.createElement('canvas');
      canvas.width = 80; canvas.height = 60;
      const ctx = canvas.getContext('2d')!;
      ctx.fillStyle = '#436b9a'; ctx.fillRect(0, 0, 80, 60);
      return canvas.toDataURL('image/png').split(',')[1];
    });
    await galeria.locator('input[type=file]').setInputFiles({ name: 'fachada.png', mimeType: 'image/png', buffer: Buffer.from(base64, 'base64') });
    await expect(galeria.getByText('2 de 5', { exact: true })).toBeVisible();
    await expect(galeria.getByRole('button', { name: 'Guardar fotos', exact: true })).toBeEnabled();
    await galeria.getByRole('button', { name: 'Guardar fotos', exact: true }).click();
    await page.getByRole('button', { name: 'Confirmar fotos', exact: true }).click();
    await expect(galeria.getByText('Galería guardada.', { exact: true })).toBeVisible();
    expect(escrituras).toBe(1);
    expect(datosGuardados).toBe(0);
    expect(payload).toContain(version);
    expect(payload).toContain('e:' + b);
    expect(payload).toContain('n:0');
    expect(payload.indexOf('e:' + b)).toBeLessThan(payload.indexOf('n:0'));
    expect(payload).not.toContain('e:' + a);
    expect(payload).toContain('sucursal.webp');
    expect(await galeria.evaluate(el => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
    await page.screenshot({ path: testInfo.outputPath('galeria-sucursal.png') });
    sinServicio = true;
    await galeria.getByRole('button', { name: 'Recargar fotos', exact: true }).click();
    await expect(galeria.getByRole('alert')).toContainText('No se pudo cargar la galería');
    await expect(galeria.locator('img')).toHaveCount(0);
    await expect(galeria.getByRole('button', { name: 'Guardar fotos', exact: true })).toHaveCount(0);
    expect(escrituras).toBe(1);

    // El detalle de solo lectura conserva el contexto privado y no permite guardar.
    sinServicio = false;
    await page.goto('/sucursales');
    await page.getByRole('button', { name: 'Ver Sucursal QA', exact: true }).click();
    const detalle = page.getByRole('dialog');
    const lectura = detalle.getByRole('region', { name: 'Galería de sucursal' });
    await expect(lectura.getByText('2 de 5', { exact: true })).toBeVisible();
    const visor = lectura.locator('app-galeria-lectura');
    await expect(visor.getByText('Foto 1 de 2', { exact: true })).toBeVisible();
    const principal = visor.locator('.hero-img');
    await expect(principal).toHaveAttribute('src', /^blob:/);
    const origen = await principal.getAttribute('src');
    const segunda = visor.getByRole('button', { name: 'Ver fotografía 2', exact: true });
    await segunda.click();
    await expect(segunda).toHaveAttribute('aria-pressed', 'true');
    await expect(visor.getByText('Foto 2 de 2', { exact: true })).toBeVisible();
    await expect(principal).not.toHaveAttribute('src', origen!);
    await expect(lectura.locator('input[type=file]')).toHaveCount(0);
    await expect(lectura.getByRole('button', { name: 'Guardar fotos' })).toHaveCount(0);
    expect(peticiones.every(p => p.url.startsWith(ruta) && p.auth === 'Bearer e2e-galeria-sucursal' && p.empresa === '1')).toBe(true);
    expect(await detalle.evaluate(el => el.scrollWidth <= el.clientWidth + 2)).toBe(true);
    await page.screenshot({ path: testInfo.outputPath('galeria-sucursal-detalle.png') });
    await detalle.getByRole('button', { name: 'Cerrar', exact: true }).click();
    await expect(detalle).toHaveCount(0);
    expect(escrituras).toBe(1);
    expect(datosGuardados).toBe(0);
  });
}
