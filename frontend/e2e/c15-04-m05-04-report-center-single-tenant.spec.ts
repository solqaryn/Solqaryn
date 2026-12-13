import { expect, test } from '@playwright/test';
import { writeFile } from 'node:fs/promises';
import { auditCssTextContrast } from './css-text-contrast';

const api = process.env['C1504_API_URL'];
const password = process.env['C1504_TEST_PASSWORD'];
if (process.env['CI'] !== 'true' || api !== 'http://127.0.0.1:5005' || !password) {
  throw new Error('Report acceptance requires isolated local CI.');
}
type ReportCase = { path: string; link: string; heading: string; component: string; endpoints: readonly string[]; grant?: string; admin?: boolean; submit?: boolean };
const reports: readonly ReportCase[] = [
  { path: 'ventas', link: 'Reportes de ventas', heading: 'Reporte de ventas', component: 'app-reportes-ventas', endpoints: ['/ventas/reportes/resumen', '/ventas/reportes/detalle'] },
  { path: 'compras', link: 'Reportes de compras', heading: 'Reporte de compras', component: 'app-reportes-compras', endpoints: ['/compras/reportes/detalle'] },
  { path: 'rentabilidad', link: 'Rentabilidad', heading: 'Rentabilidad de ventas', component: 'app-rentabilidad', endpoints: ['/ventas/rentabilidad/vendedores'] },
  {"path":"financieros","link":"Estados financieros","heading":"Estados financieros","component":"app-estados-financieros","grant":"Finanzas:Ver","endpoints":["/estados-financieros/1"],"submit":true},
  {"path":"administrativos","link":"Reportes administrativos","heading":"Reportes administrativos","component":"app-reportes-administrativos","grant":"ReportesAdministrativos:Ver","admin":true,"endpoints":["/reportes-administrativos/resumen","/reportes-administrativos/usuarios-accesos","/reportes-administrativos/roles-permisos","/reportes-administrativos/auditoria-resumen"]},
  {"path":"inventario/valorizacion","link":"Valorización","heading":"Valorización de inventario","component":"app-reporte-inventario-valorizacion","grant":"Inventario:Ver","endpoints":["/inventario/reportes/valorizacion/resumen"]},
  {"path":"inventario/kardex","link":"Kardex","heading":"Kardex de inventario","component":"app-reporte-inventario-kardex","grant":"MovimientosInventario:ConsultarHistorial","endpoints":["/inventario/reportes/kardex"]},
  {"path":"inventario/stock-health","link":"Salud de inventario","heading":"Salud de inventario","component":"app-reporte-stock-health","grant":"Inventario:Ver","endpoints":["/inventario/reportes/stock-health"]},
  {"path":"inventario/reconciliacion","link":"Reconciliación","heading":"Reconciliación de inventario","component":"app-reporte-reconciliacion","grant":"Inventario:Ver","endpoints":["/inventario/reportes/reconciliacion"]},
];
// Existing authenticated authority, before company B is seeded. No mocked HTTP,
// injected JWT, new grants or disabled quarantine flags.
for (const viewport of [{ width: 1280, height: 900 }, { width: 390, height: 844 }]) {
  test('C15 authorized report center single company ' + viewport.width, async ({ page }, testInfo) => {
    test.setTimeout(180_000); // Nine real navigations plus sequential keyboard traversal.
    await page.setViewportSize(viewport);
    await page.goto('/login');
    await page.getByRole('textbox', { name: 'Nombre de usuario' }).fill('c1504_admin_a');
    await page.locator('input[formcontrolname="password"]').fill(password!);
    const login = page.waitForResponse(r => r.url() === 'http://localhost:5005/auth/login' && r.request().method() === 'POST');
    await page.getByRole('button', { name: /Ingresar al sistema/ }).click();
    const response = await login;
    expect(response.status()).toBe(200);
    const jwt = (await response.json()).data.token as string;
    expect(jwt.split('.')).toHaveLength(3);
    await expect(page).not.toHaveURL(/\/login(?:\?|$)/, { timeout: 30_000 });
    const permissions = await page.request.get(api + '/permisos/mis-permisos/empresa/1', {
      headers: { Authorization: 'Bearer ' + jwt, 'X-Empresa-Id': '1' }
    });
    expect(permissions.status()).toBe(200);
    const dto = (await permissions.json()).data;
    expect(dto.operacionMultiEmpresaRestringida).toBe(false);
    expect(dto.permisos).toEqual(expect.arrayContaining(['Ventas:Ver', 'Compras:Ver']));
    await page.goto('/centro-reportes');
    const center = page.locator('app-centro-reportes');
    await expect(center.getByRole('heading', { name: 'Centro de Reportes', exact: true })).toBeVisible();
    const evidence = [];
    for (const report of reports) {
      const link = center.getByRole('link', { name: report.link, exact: true });
      if (report.grant && (!dto.permisos.includes(report.grant) || (report.admin && dto.esAdministrador !== true))) {
        await expect(link).toHaveCount(0);
        evidence.push({ path: report.path, outcome: 'NOT_AUTHORIZED_BY_EXISTING_GRANTS' });
        continue;
      }
      await expect(link).toBeVisible();
      // Exercise native sequential focus, not DOM focus injection.
      if (await link.evaluate(el => document.activeElement === el)) {
        await page.keyboard.press('Shift+Tab');
      }
      const backwards = await link.evaluate(el => {
        const links = Array.from(el.closest('nav')?.querySelectorAll('a') ?? []);
        const current = links.findIndex(item => item === document.activeElement);
        return current >= 0 && current > links.indexOf(el as HTMLAnchorElement);
      });
      let tabSteps = 0;
      for (let step = 1; step <= 160; step++) {
        await page.keyboard.press(backwards ? 'Shift+Tab' : 'Tab');
        if (await link.evaluate(el => document.activeElement === el)) {
          tabSteps = step;
          break;
        }
      }
      expect(tabSteps, report.path + ': reachable by sequential keyboard focus').toBeGreaterThan(0);
      await page.keyboard.press('Shift+Tab');
      await expect(link).not.toBeFocused();
      await page.keyboard.press('Tab');
      await expect(link).toBeFocused();
      const keyboard = await link.evaluate(el => {
        const style = getComputedStyle(el);
        return { focusVisible: el.matches(':focus-visible'), outlineStyle: style.outlineStyle,
          outlineWidth: parseFloat(style.outlineWidth) };
      });
      expect(keyboard.focusVisible).toBe(true);
      expect(keyboard.outlineStyle).not.toBe('none');
      expect(keyboard.outlineWidth).toBeGreaterThanOrEqual(2);
      const requests = report.endpoints.map(path => page.waitForResponse(r =>
        new URL(r.url()).pathname === path && r.request().method() === 'GET'));
      await page.keyboard.press('Enter');
      await expect(page).toHaveURL(new RegExp('/centro-reportes/' + report.path + '$'));
      await expect(link).toHaveAttribute('aria-current', 'page');
      await expect(center.locator(report.component).getByRole('heading', { name: report.heading, exact: true })).toBeVisible();
      const view = center.locator(report.component);
      if (report.submit) {
        await view.getByRole('radio', { name: 'Rango de fechas' }).check();
        await view.locator('input[formcontrolname="fechaDesde"]').fill('2026-01-01');
        await view.locator('input[formcontrolname="fechaHasta"]').fill('2026-01-31');
        await view.getByRole('button', { name: 'Generar estado financiero' }).click();
      }
      const actual = await Promise.all(requests);
      for (const r of actual) {
        expect(r.status()).toBe(200);
        const headers = await r.request().allHeaders();
        expect(headers['authorization']).toBe('Bearer ' + jwt);
        expect(headers['x-empresa-id']).toBe('1');
        expect((await r.json()).success).toBe(true);
      }
      if (report.grant) {
        if (report.submit) await expect(view.locator('.result')).toBeVisible();
        await expect(view.locator('mat-spinner')).toHaveCount(0);
        await expect(view.getByRole('alert')).toHaveCount(0);
      }
      const bounds = await page.evaluate(() => ({
        scroll: document.documentElement.scrollWidth, client: document.documentElement.clientWidth
      }));
      expect(bounds.scroll).toBeLessThanOrEqual(bounds.client + 2);
      const contrast = await auditCssTextContrast(center);
      expect(contrast.evaluados).toBeGreaterThan(0);
      expect(contrast.fallos).toEqual([]);
      expect(contrast.indeterminados).toEqual({});
      await page.screenshot({ path: testInfo.outputPath(report.path.replaceAll('/', '-') + '.png') });
      evidence.push({ path: report.path, outcome: 'POSITIVE_HTTP_UI', keyboard: { tabSteps, ...keyboard }, bounds, contrast, http: actual.map(r => ({ path: new URL(r.url()).pathname, status: r.status() })) });
    }
    expect(evidence.map(row => row.path)).toEqual(reports.map(report => report.path));
    await writeFile(testInfo.outputPath('report-center-single-tenant.json'), JSON.stringify({
      sha: process.env['GITHUB_SHA'], viewport, tenant: 1, restricted: false, evidence
    }, null, 2));
  });
}
