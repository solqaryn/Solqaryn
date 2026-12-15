import { execFileSync } from 'node:child_process';
import { auditCssTextContrast } from './css-text-contrast';
import { expect, test } from '@playwright/test';

const api = process.env['C1504_API_URL'];
const clave = process.env['C1504_TEST_PASSWORD'];
if (process.env['CI'] !== 'true' || api !== 'http://127.0.0.1:5005' || !clave) {
  throw new Error('Requiere API local y MySQL descartable de CI.');
}
const esLectura = (url: string | URL) => {
  const u = new URL(url);
  return ['http://localhost:5005', 'http://127.0.0.1:5005'].includes(u.origin) && u.pathname === '/auditoria';
};
test('JWT y MySQL reales: datos, vacío, errores controlados y recuperación de la bitácora', async ({ page }, info) => {
  await page.goto('/login');
  await page.getByRole('textbox', { name: 'Nombre de usuario' }).fill('c1504_admin_a');
  await page.locator('input[formcontrolname="password"]').fill(clave!);
  const login = page.waitForResponse(r => r.url().endsWith('/auth/login') && r.request().method() === 'POST');
  await page.getByRole('button', { name: /Ingresar al sistema/ }).click();
  expect((await login).status()).toBe(200);
  await expect(page).not.toHaveURL(/\/login(?:\?|$)/, { timeout: 30_000 });
  const lectura = page.waitForResponse(r => esLectura(r.url()) && r.request().method() === 'GET');
  await page.goto('/auditoria');
  expect((await lectura).status()).toBe(200);
  await expect(page).toHaveURL(/\/auditoria$/);
  const tarjeta = page.locator('.audit-results-card');
  await expect(tarjeta).toHaveAttribute('aria-busy', 'false');
  const filtro = page.locator('input[placeholder="Texto libre..."]');
  const buscar = async (texto: string) => {
    const respuesta = page.waitForResponse(r => esLectura(r.url()) && r.request().method() === 'GET' && new URL(r.url()).searchParams.get('texto') === texto);
    await filtro.fill(texto);
    const r = await respuesta;
    expect(r.status()).toBe(200);
    await expect(tarjeta).toHaveAttribute('aria-busy', 'false');
    return r;
  };
  const fixture = 'C0303_AUDIT_FIXTURE_A_20261214';
  const positiva = await buscar(fixture);
  expect((await positiva.json()).data.items.map((x: { descripcion: string }) => x.descripcion)).toContain(fixture);
  await expect(tarjeta.getByText(fixture, { exact: true }).first()).toBeVisible();
  const vacia = await buscar('C0303_SIN_RESULTADOS_20261214');
  expect((await vacia.json()).data.totalCount).toBe(0);
  await expect(tarjeta.getByText('No hay registros de auditoría con estos filtros.').first()).toBeVisible();
  await buscar(fixture);

  // Inyección de códigos de transporte sólo para el oráculo visual: el JWT,
  // el login y la consulta positiva/vacía anteriores sí llegan al backend real.
  // Las denegaciones A/B reales se ejecutan en el job físico xUnit independiente.
  for (const status of [403, 404, 429, 500]) {
    let resolver!: () => void;
    const listo = new Promise<void>(resolve => { resolver = resolve; });
    const handler = async (route: import('@playwright/test').Route) => {
      if (route.request().method() !== 'GET') { await route.continue(); return; }
      await listo;
      await route.fulfill({ status, contentType: 'application/json', headers: {
        'access-control-allow-origin': 'http://127.0.0.1:4200'
      }, body: JSON.stringify({ message: 'PAYLOAD_PRIVADO_CONTROLADO' }) });
    };
    await page.route(esLectura, handler);
    const consulta = page.waitForRequest(r => esLectura(r.url()) && r.method() === 'GET');
    try {
      await page.getByRole('button', { name: 'Aplicar búsqueda' }).click();
      await consulta;
      await expect(tarjeta).toHaveAttribute('aria-busy', 'true');
      await expect(tarjeta.getByText(fixture, { exact: true })).toHaveCount(0);
      resolver();
      await expect(tarjeta.getByRole('alert')).toBeVisible();
      await expect(tarjeta).not.toContainText('PAYLOAD_PRIVADO_CONTROLADO');
      const contrast = await auditCssTextContrast(tarjeta);
      expect(contrast.fallos).toHaveLength(0);
      expect(contrast.evaluados).toBeGreaterThan(0);
      await expect(tarjeta.getByText(fixture, { exact: true })).toHaveCount(0);
      for (const width of [320, 390, 768, 1280, 1440]) {
        await page.setViewportSize({ width, height: 900 });
        const reintento = tarjeta.getByRole('button', { name: 'Volver a consultar' });
        await expect(reintento).toBeVisible();
        // Ejercicio de navegación por teclado, no un foco programático del botón.
        await filtro.focus();
        for (let i = 0; i < 12 && !(await reintento.evaluate(el => document.activeElement === el)); i++) {
          await page.keyboard.press('Tab');
        }
        await expect(reintento).toBeFocused();
        await tarjeta.screenshot({ path: info.outputPath('estado-controlado-' + status + '-' + width + '.png') });
      }
    } finally {
      resolver();
      await page.unroute(esLectura, handler);
    }
    const recuperada = page.waitForResponse(r => esLectura(r.url()) && r.request().method() === 'GET');
    await tarjeta.getByRole('button', { name: 'Volver a consultar' }).press('Enter');
    expect((await recuperada).status()).toBe(200);
    await expect(tarjeta.getByText(fixture, { exact: true }).first()).toBeVisible();
  }

  // Native 500: only the disposable, single-company GitHub-hosted fixture.
  // No route interception, runtime configuration, permission or tenant changes.
  expect(process.env['GITHUB_ACTIONS']).toBe('true');
  expect(process.env['GITHUB_REPOSITORY']?.toLowerCase()).toBe('solqaryn/solqaryn');
  expect(process.env['GITHUB_REF']).toBe('refs/heads/dev');
  expect(process.env['RUNNER_ENVIRONMENT']).toBe('github-hosted');
  expect(process.env['ConnectionStrings__DefaultConnection']).toBe(
    'Server=127.0.0.1;Port=3306;Database=solqaryn_c1504_real_ci;User=root;Password=root;SslMode=Disabled;AllowPublicKeyRetrieval=True;'
  );
  const containers = execFileSync('docker', ['ps', '--filter', 'ancestor=mysql:8.4', '--format', '{{.ID}}'],
    { encoding: 'utf8', timeout: 10000 }).trim().split(/\s+/);
  expect(containers).toHaveLength(1);
  const container = containers[0]!;
  expect(container).toMatch(/^[0-9a-f]{12,64}$/);
  const sql = (statement: string) => execFileSync('docker', [
    'exec', container, 'mysql', '-uroot', '-proot', 'solqaryn_c1504_real_ci', '-Nse', statement
  ], { encoding: 'utf8', timeout: 10000, stdio: ['ignore', 'pipe', 'pipe'] }).trim();
  expect(sql('SELECT DATABASE()')).toBe('solqaryn_c1504_real_ci');
  expect(sql('SELECT COUNT(*) FROM Empresas')).toBe('1');
  expect(sql("SELECT COUNT(*) FROM RegistrosAuditoria WHERE EmpresaId=1 AND Descripcion='C0303_AUDIT_FIXTURE_A_20261214'")).toBe('1');
  const tables = () => sql("SELECT TABLE_NAME FROM INFORMATION_SCHEMA.TABLES WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME IN ('RegistrosAuditoria','C0303NativeFaultFixture') ORDER BY TABLE_NAME");
  expect(tables()).toBe('RegistrosAuditoria');
  try {
    // Reversible metadata fault on the ephemeral fixture only; never delete data.
    sql('RENAME TABLE RegistrosAuditoria TO C0303NativeFaultFixture');
    expect(tables()).toBe('C0303NativeFaultFixture');
    const native = page.waitForResponse(r => esLectura(r.url()) && r.request().method() === 'GET');
    await page.getByRole('button', { name: 'Aplicar búsqueda' }).click();
    const response = await native;
    expect(response.status()).toBe(500);
    const body = await response.text();
    expect(body).not.toMatch(/RegistrosAuditoria|C0303NativeFaultFixture|MySqlException|StackTrace/i);
    await expect(tarjeta.getByRole('alert')).toBeVisible();
    await expect(tarjeta.getByText(fixture, { exact: true })).toHaveCount(0);
    await tarjeta.screenshot({ path: info.outputPath('C0303_NATIVE_500.png') });
  } finally {
    // Reconcile actual metadata before restoring, including uncertain command results.
    if (tables() === 'C0303NativeFaultFixture') {
      sql('RENAME TABLE C0303NativeFaultFixture TO RegistrosAuditoria');
    }
    expect(tables()).toBe('RegistrosAuditoria');
  }
  const restaurada = page.waitForResponse(r => esLectura(r.url()) && r.request().method() === 'GET');
  await tarjeta.getByRole('button', { name: 'Volver a consultar' }).press('Enter');
  expect((await restaurada).status()).toBe(200);
  await expect(tarjeta.getByText(fixture, { exact: true }).first()).toBeVisible();
  await expect(tarjeta.getByRole('alert')).toHaveCount(0);

  // Native 403: send an explicitly invalid tenant selector to the real API.
  // The original authenticated request is preserved except for that selector.
  // This is a negative transport input, not an intercepted response or a grant.
  const invalidSelector = async (route: import('@playwright/test').Route) => {
    if (route.request().method() !== 'GET') { await route.continue(); return; }
    const headers = await route.request().allHeaders();
    expect(/^Bearer \S+$/.test(headers.authorization ?? '')).toBe(true);
    await route.continue({ headers: { ...headers, 'x-empresa-id': '0' } });
  };
  await page.route(esLectura, invalidSelector);
  try {
    const denied = page.waitForResponse(r => esLectura(r.url()) && r.request().method() === 'GET');
    await page.getByRole('button', { name: 'Aplicar búsqueda' }).click();
    const response = await denied;
    expect(response.status()).toBe(403);
    expect(await response.text()).not.toContain(fixture);
    await expect(tarjeta.getByRole('alert')).toContainText('No tienes permiso para consultar esta bitácora.');
    await expect(tarjeta.getByText(fixture, { exact: true })).toHaveCount(0);
    await expect(tarjeta).toHaveAttribute('aria-busy', 'false');
    await tarjeta.screenshot({ path: info.outputPath('C0303_NATIVE_403_INVALID_SELECTOR.png') });
  } finally {
    await page.unroute(esLectura, invalidSelector);
  }
  const authorizedAgain = page.waitForResponse(r => esLectura(r.url()) && r.request().method() === 'GET');
  await tarjeta.getByRole('button', { name: 'Volver a consultar' }).press('Enter');
  expect((await authorizedAgain).status()).toBe(200);
  await expect(tarjeta.getByText(fixture, { exact: true }).first()).toBeVisible();
  await expect(tarjeta.getByRole('alert')).toHaveCount(0);
});
