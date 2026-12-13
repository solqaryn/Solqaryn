import { expect, test } from '@playwright/test';
import { writeFile } from 'node:fs/promises';
import { auditCssTextContrast } from './css-text-contrast';

const api = process.env['C1504_API_URL'];
const password = process.env['C1504_TEST_PASSWORD'];
if (process.env['CI'] !== 'true' || api !== 'http://127.0.0.1:5005' || !password) {
  throw new Error('Report acceptance requires isolated local CI.');
}
const reports = [
  { path: 'ventas', link: 'Reportes de ventas', heading: 'Reporte de ventas', component: 'app-reportes-ventas', endpoints: ['/ventas/reportes/resumen', '/ventas/reportes/detalle'] },
  { path: 'compras', link: 'Reportes de compras', heading: 'Reporte de compras', component: 'app-reportes-compras', endpoints: ['/compras/reportes/detalle'] },
  { path: 'rentabilidad', link: 'Rentabilidad', heading: 'Rentabilidad de ventas', component: 'app-rentabilidad', endpoints: ['/ventas/rentabilidad/vendedores'] },
] as const;
// Existing authenticated authority, before company B is seeded. No mocked HTTP,
// injected JWT, new grants or disabled quarantine flags.
for (const viewport of [{ width: 1280, height: 900 }, { width: 390, height: 844 }]) {
  test('C15 authorized report center single company ' + viewport.width, async ({ page }, testInfo) => {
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
      await expect(link).toBeVisible();
      await link.focus();
      await expect(link).toBeFocused();
      const requests = report.endpoints.map(path => page.waitForResponse(r =>
        new URL(r.url()).pathname === path && r.request().method() === 'GET'));
      await page.keyboard.press('Enter');
      await expect(page).toHaveURL(new RegExp('/centro-reportes/' + report.path + '$'));
      await expect(link).toHaveAttribute('aria-current', 'page');
      await expect(center.locator(report.component).getByRole('heading', { name: report.heading, exact: true })).toBeVisible();
      const actual = await Promise.all(requests);
      for (const r of actual) {
        expect(r.status()).toBe(200);
        const headers = await r.request().allHeaders();
        expect(headers['authorization']).toBe('Bearer ' + jwt);
        expect(headers['x-empresa-id']).toBe('1');
        expect((await r.json()).success).toBe(true);
      }
      const bounds = await page.evaluate(() => ({
        scroll: document.documentElement.scrollWidth, client: document.documentElement.clientWidth
      }));
      expect(bounds.scroll).toBeLessThanOrEqual(bounds.client + 2);
      const contrast = await auditCssTextContrast(center);
      expect(contrast.evaluados).toBeGreaterThan(0);
      expect(contrast.fallos).toEqual([]);
      await page.screenshot({ path: testInfo.outputPath(report.path + '.png') });
      evidence.push({ path: report.path, bounds, contrast, http: actual.map(r => ({ path: new URL(r.url()).pathname, status: r.status() })) });
    }
    await writeFile(testInfo.outputPath('report-center-single-tenant.json'), JSON.stringify({
      sha: process.env['GITHUB_SHA'], viewport, tenant: 1, restricted: false, evidence
    }, null, 2));
  });
}
