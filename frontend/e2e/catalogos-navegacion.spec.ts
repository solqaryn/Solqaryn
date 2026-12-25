import { expect, test, Page, permisosAdministradorVisual } from './tenant-aware-test';

const API = 'http://localhost:5005';
const ok = (data: unknown) => ({ success: true, message: 'OK', errors: [], data });
const rutas = [
  { nombre: 'Categorías', path: '/categorias' },
  { nombre: 'Métodos de pago', path: '/metodos-pago' },
  { nombre: 'Descuentos', path: '/descuentos' },
  { nombre: 'Impuestos', path: '/impuestos' }
] as const;

async function abrirDesdeMenu(page: Page, destino: typeof rutas[number], movil: boolean) {
  const nav = page.getByRole('navigation', { name: 'Navegación principal' });
  if (movil) {
    const toggle = page.locator('#menu-toggle');
    if (await toggle.getAttribute('aria-expanded') !== 'true') await toggle.click();
    await expect(toggle).toHaveAttribute('aria-expanded', 'true');
  }
  const link = nav.getByRole('link', { name: destino.nombre, exact: true });
  await expect(link).toHaveAttribute('href', destino.path);
  await link.scrollIntoViewIfNeeded();
  // Clic real, nunca force:true ni page.goto para el cambio de módulo.
  await link.click();
  await expect(page).toHaveURL(url => url.pathname === destino.path);
  await expect(page.getByRole('main').getByRole('heading', { level: 1, name: destino.nombre, exact: true })).toBeVisible();
  if (movil) {
    // El shell cierra y oculta el menú al navegar; los locators por rol
    // excluyen ese árbol mientras está oculto. Verificar el cierre antes
    // de volver a abrirlo para comprobar la ruta activa de forma accesible.
    const toggle = page.locator('#menu-toggle');
    const sidebar = page.locator('#main-sidebar');
    await expect(toggle).toHaveAttribute('aria-expanded', 'false');
    await expect(sidebar).toBeHidden();
    await toggle.click();
    await expect(toggle).toHaveAttribute('aria-expanded', 'true');
    await expect(link).toBeVisible();
    await expect(link).toHaveAttribute('aria-current', 'page');
    await sidebar.getByRole('button', { name: 'Cerrar menú', exact: true }).click();
    await expect(toggle).toHaveAttribute('aria-expanded', 'false');
    await expect(sidebar).toBeHidden();
  } else {
    await expect(link).toHaveAttribute('aria-current', 'page');
  }
}

for (const viewport of [{ width: 1280, height: 900 }, { width: 390, height: 844 }]) {
  test.describe('Navegación de catálogos y alta de categoría ' + viewport.width, () => {
    test.use({ viewport, hasTouch: viewport.width < 600 });
    test('QA visual: navegación repetida desde menú y alta de categoría sin fotos ' + viewport.width, async ({ page }, testInfo) => {
      await page.addInitScript(() => {
        localStorage.setItem('solqaryn_token', 'e2e-catalogos-navegacion');
        localStorage.setItem('solqaryn_user', 'qa_visual');
        localStorage.setItem('solqaryn_nombre_completo', 'QA Visual');
        localStorage.setItem('solqaryn_rol', 'Administrador');
        localStorage.setItem('solqaryn_expira_en', '2099-12-31T23:59:59Z');
        localStorage.setItem('solqaryn_empresa_solicitada_id', '1');
      });
      const nombre = 'Categoría QA navegación';
      const categorias: Array<{ id: number; nombre: string; descripcion: string; activa: boolean; totalProductos: number; fechaCreacion: string; fechaActualizacion: string }> = [];
      let altas = 0, otrasEscrituras = 0;
      const leidas = new Set<string>();
      await page.route(url => url.origin === API, async route => {
        const request = route.request(), path = new URL(request.url()).pathname;
        if (path.startsWith('/tenant-context/') && request.method() === 'GET') return route.fallback();
        if (path === '/categorias' && request.method() === 'POST') {
          altas++;
          const body = request.postDataJSON();
          expect(body.nombre).toBe(nombre);
          const nueva = { id: 41, nombre, descripcion: '', activa: true, totalProductos: 0, fechaCreacion: '2026-11-29T00:00:00Z', fechaActualizacion: '2026-11-29T00:00:00Z' };
          categorias.push(nueva);
          return route.fulfill({ status: 201, json: ok(nueva) });
        }
        if (request.method() !== 'GET') {
          otrasEscrituras++;
          return route.fulfill({ status: 403, json: { success: false, message: 'Escritura no prevista' } });
        }
        if (path.startsWith('/permisos/mis-permisos/empresa/')) return route.fulfill({ json: ok(permisosAdministradorVisual()) });
        if (path === '/categorias') {
          leidas.add(path);
          return route.fulfill({ json: ok(categorias) });
        }
        if (rutas.some(r => r.path === path)) {
          leidas.add(path);
          return route.fulfill({ json: ok([]) });
        }
        return route.fulfill({ status: 404, json: { success: false, message: 'Ruta no simulada' } });
      });
      await page.goto('/categorias');
      await expect(page.getByRole('main').getByRole('heading', { level: 1, name: 'Categorías', exact: true })).toBeVisible();
      await page.getByRole('button', { name: 'Nueva categoría', exact: true }).click();
      await expect(page.locator('app-alert-dialog').getByRole('heading',{name:'Abrir formulario de alta',exact:true})).toBeVisible();
      await page.locator('app-alert-dialog').getByRole('button',{name:'Abrir formulario',exact:true}).click();
      await expect(page.locator('app-alert-dialog')).toHaveCount(0);
      const dialog = page.getByRole('dialog');
      await expect(dialog.getByRole('heading', { name: 'Nueva categoría', exact: true })).toBeVisible();
      await dialog.getByLabel('Nombre', { exact: true }).fill(nombre);
      await dialog.getByRole('button', { name: 'Guardar', exact: true }).click();
      const confirmacion = page.getByRole('dialog').last();
      await expect(confirmacion.getByRole('heading', { name: 'Confirmar creación', exact: true })).toBeVisible();
      await confirmacion.getByRole('button', { name: 'Guardar', exact: true }).click();
      await expect(dialog).toHaveCount(0);
      await expect(page.getByRole('row').filter({ hasText: nombre })).toBeVisible();
      expect(altas).toBe(1);
      const movil = viewport.width < 600;
      for (let vuelta = 0; vuelta < 2; vuelta++) {
        for (const destino of [rutas[1], rutas[2], rutas[3], rutas[0]]) {
          await abrirDesdeMenu(page, destino, movil);
          await expect(page.getByRole('dialog')).toHaveCount(0);
        }
      }
      expect([...leidas].sort()).toEqual(rutas.map(r => r.path).sort());
      expect(altas).toBe(1);
      expect(otrasEscrituras).toBe(0);
      await page.screenshot({ path: testInfo.outputPath('catalogos-navegacion.png') });
    });
  });
}
