import { expect, test, type Page, type Request } from '@playwright/test';
import { execFileSync } from 'node:child_process';

// Real running .NET 10 backend with signed JWT and ephemeral MySQL 8.4.
// Never substitute synthetic HTTP fixtures for these authorization assertions.
const api = process.env['C1504_API_URL'];
const password = process.env['C1504_TEST_PASSWORD'];
if (process.env['CI'] !== 'true' || api !== 'http://127.0.0.1:5005' || !password) {
  throw new Error('C01-03.M04.01 requires GitHub-hosted JWT/MySQL/Chromium fixture.');
}
const target = '/configuracion/dinamica-v5';

async function login(page: Page, username: string, navigate = true): Promise<string> {
  if (navigate) await page.goto('/login');
  await page.getByRole('textbox', { name: 'Nombre de usuario' }).fill(username);
  await page.locator('input[formcontrolname="password"]').fill(password!);
  const pending = page.waitForResponse(r => r.url().endsWith('/auth/login') && r.request().method() === 'POST');
  await page.getByRole('button', { name: /Ingresar al sistema/ }).click();
  const response = await pending;
  expect(response.status()).toBe(200);
  const token: unknown = (await response.json())?.data?.token;
  expect(typeof token).toBe('string');
  expect((token as string).split('.')).toHaveLength(3);
  return token as string;
}

test.describe('V24 C01-03.M04.01 private configuration tenant A/B', () => {
  test.describe.configure({ retries: 0 });

  test('anonymous visitor cannot access private configuration', async ({ page }) => {
    await page.goto(target);
    await expect(page).toHaveURL(/login/);
    await expect(page.getByRole('heading', { name: 'Configuración dinámica' })).toHaveCount(0);
  });

  for (const [username, tenant] of [['c1504_admin_a', 1], ['c1504_admin_b', 2]] as const) {
    test(username + ' sees scoped configuration with accessible viewport', async ({ page }) => {
      test.setTimeout(180_000);
      const jwt = await login(page, username);
      const membership = await page.request.get(api + '/tenant-context/' + tenant, {
        headers: { Authorization: 'Bearer ' + jwt }
      });
      expect(membership.status()).toBe(200);
      await page.evaluate(id => localStorage.setItem('solqaryn_empresa_solicitada_id', String(id)), tenant);
      await page.goto(target);
      await expect(page.getByRole('heading', { name: 'Configuración dinámica' })).toBeVisible();
      await expect(page.locator('app-empresa-configuracion-tenant-card')).toBeVisible();
      await expect(page.getByText('Empresa #' + tenant, { exact: false })).toBeVisible();
      await expect(page.getByRole('link', { name: 'Ver todos los ajustes' })).toHaveAttribute('href', '/configuracion');
      // Chromium compositor pinch zoom is native CDP, not CSS zoom nor desktop text zoom.
      // It measures zoomed viewport behavior but does not certify desktop zoom at 200%.
      const cdp = await page.context().newCDPSession(page);
      try {
        for (const width of [320, 390, 768, 1280, 1440]) {
          await page.setViewportSize({ width, height: 900 });
          await cdp.send('Emulation.setPageScaleFactor', { pageScaleFactor: 1 });
          const at100 = await page.evaluate(() => ({
            scale: window.visualViewport?.scale ?? 0,
            scrollWidth: document.documentElement.scrollWidth,
            clientWidth: document.documentElement.clientWidth
          }));
          expect(at100.scale, 'Chromium zoom baseline must be 100%').toBeCloseTo(1, 1);
          expect(at100.scrollWidth, 'Horizontal body overflow at ' + width).toBeLessThanOrEqual(at100.clientWidth + 2);
          await page.screenshot({ path: 'test-results/c0103-m0401-' + username + '-' + width + '-zoom100.png' });

          await cdp.send('Emulation.setPageScaleFactor', { pageScaleFactor: 2 });
          const at200 = await page.evaluate(() => ({
            scale: window.visualViewport?.scale ?? 0,
            visualWidth: window.visualViewport?.width ?? 0,
            layoutWidth: document.documentElement.clientWidth,
            scrollWidth: document.documentElement.scrollWidth
          }));
          expect(at200.scale, 'Chromium pinch zoom must actually reach 200%').toBeGreaterThanOrEqual(1.99);
          expect(at200.visualWidth, 'Zoom should shrink the visual viewport').toBeLessThan(at200.layoutWidth * 0.55);
          expect(at200.scrollWidth, 'No document-level overflow from pinch zoom').toBeLessThanOrEqual(at200.layoutWidth + 2);
          await expect(page.getByRole('heading', { name: 'Configuración dinámica' })).toBeVisible();
          await page.screenshot({ path: 'test-results/c0103-m0401-' + username + '-' + width + '-zoom200-pinch.png' });
        }
      } finally {
        await cdp.send('Emulation.setPageScaleFactor', { pageScaleFactor: 1 });
        await cdp.detach();
      }

      // Real keyboard traversal must reach the intended action, not merely leave BODY.
      const settingsLink = page.getByRole('link', { name: 'Ver todos los ajustes' });
      let focusedByKeyboard = false;
      for (let press = 0; press < 80; press++) {
        await page.keyboard.press('Tab');
        if (await settingsLink.evaluate(el => document.activeElement === el)) {
          focusedByKeyboard = true;
          break;
        }
      }
      expect(focusedByKeyboard, 'Tab must reach the actual settings link without .focus()').toBe(true);
    });
  }

  test('JWT company A cannot request company B with forged client headers', async ({ page }) => {
    const jwt = await login(page, 'c1504_admin_a');
    const foreign = await page.request.get(api + '/tenant-context/2', {
      headers: { Authorization: 'Bearer ' + jwt, 'X-Empresa-Id': '2' }
    });
    expect([403,404]).toContain(foreign.status());
    await page.evaluate(() => localStorage.setItem('solqaryn_empresa_solicitada_id', '2'));
    await page.goto(target);
    await expect(page.getByRole('heading', { name: 'Configuración dinámica' })).toHaveCount(0);
  });

  test('tampered JWT signature rejected by real API', async ({ page }) => {
    const jwt = await login(page, 'c1504_admin_a');
    const [header, payload, signature] = jwt.split('.');
    const altered = [header,payload,(signature[0] === 'A' ? 'B' : 'A') + signature.slice(1)].join('.');
    const result = await page.request.get(api + '/tenant-context/1', {
      headers: { Authorization:'Bearer ' + altered }
    });
    expect(result.status()).toBe(401);
  });
  // V26 test-only: live RBAC/JWT/MySQL evidence, not a UI mock or frontend grant.
  test('A0.97 - authenticated grants and real config read authorize the private route', async ({ page }) => {
    const jwt = await login(page, 'c1504_admin_a');
    const headers = { Authorization: 'Bearer ' + jwt, 'Cache-Control': 'no-store' };
    const ownPerms = await page.request.get(api + '/permisos/mis-permisos/empresa/1', { headers });
    expect(ownPerms.status(), 'Live permissions endpoint must serve company A').toBe(200);
    const granted: {
      success?: boolean;
      data?: { esAdministrador?: boolean; permisos?: string[]; rutasHabilitadas?: string[] };
    } = await ownPerms.json();
    expect(granted.success).toBe(true);
    expect(granted.data?.esAdministrador).toBe(true);
    expect(granted.data?.permisos).toContain('Configuracion:Ver');
    expect(granted.data?.rutasHabilitadas).toContain('configuracion/dinamica-v5');

    const ownConfig = await page.request.get(api + '/empresa-configuracion/tenant/1', { headers });
    expect(ownConfig.status(), 'Actual tenant A config must exist').toBe(200);
    const config: { success?: boolean; data?: { empresaId?: number } } = await ownConfig.json();
    expect(config.success).toBe(true);
    expect(config.data?.empresaId).toBe(1);

    await page.evaluate(() => localStorage.setItem('solqaryn_empresa_solicitada_id', '1'));
    await page.goto(target);
    await expect(page.getByRole('heading', { name: 'Configuración dinámica' })).toBeVisible();
    await expect(page.locator('app-empresa-configuracion-tenant-card')).toBeVisible();
  });

  test('A0.98 - JWT tenant A cannot read B permissions or B configuration', async ({ page, browser }) => {
    const jwtA = await login(page, 'c1504_admin_a');
    // A's authenticated Angular session redirects /login and detaches its password form.
    // Authenticate tenant B in a separate BrowserContext; preserve both signed JWTs.
    const tenantBContext = await browser.newContext();
    try {
      const tenantBPage = await tenantBContext.newPage();
      const jwtB = await login(tenantBPage, 'c1504_admin_b');
      for (const endpoint of ['/permisos/mis-permisos/empresa/2', '/empresa-configuracion/tenant/2']) {
        // A real tenant-B 200 rules out a missing endpoint as a false security PASS.
        const ownB = await tenantBPage.request.get(api + endpoint, {
          headers: { Authorization: 'Bearer ' + jwtB }
        });
        expect(ownB.status(), 'Actual tenant B endpoint exists: ' + endpoint).toBe(200);

        const cross = await page.request.get(api + endpoint, {
          headers: { Authorization: 'Bearer ' + jwtA, 'X-Empresa-Id': '2' }
        });
        expect([403, 404], 'Cross-tenant access denied: ' + endpoint).toContain(cross.status());
        const body = await cross.text();
        expect(body, 'Denial must not leak tenant B identity').not.toContain('Empresa B efimera C15');
      }
    } finally {
      await tenantBContext.close();
    }
  });


  // C02-01.M05.06: real JWT/MySQL renewal and permissions overlap a new
  // login in the SAME Angular document. Delay only the real GET, never its
  // credentials, status or response body.
  test('C02-01.M05.06 - renewed A permission response cannot disturb confirmed B session', async ({ page }) => {
    test.setTimeout(180_000);
    const jwtA = await login(page, 'c1504_admin_a');
    const ownA = await page.request.get(api + '/tenant-context/1', {
      headers: { Authorization: 'Bearer ' + jwtA }
    });
    expect(ownA.status()).toBe(200);
    const actorA = (await ownA.json()).data.usuarioId;
    await page.evaluate(() => localStorage.setItem('solqaryn_empresa_solicitada_id', '1'));
    await page.goto(target);
    await expect(page.getByRole('heading', { name: 'Configuración dinámica' })).toBeVisible();
    const documentStart = await page.evaluate(() => performance.timeOrigin);
    let renewalStarted = false;
    let delayedA: Request | undefined;
    let releaseA!: () => void;
    const delay = new Promise<void>(resolve => { releaseA = resolve; });
    let bContextGets = 0;
    const onRequest = (request: Request) => {
      if (request.method() === 'POST' && /\/auth\/renovar(?:\?|$)/.test(request.url())) renewalStarted = true;
      if (request.method() === 'GET' && /\/tenant-context\/2(?:\?|$)/.test(request.url())) bContextGets++;
    };
    page.on('request', onRequest);
    const aPermissions = /\/permisos\/mis-permisos\/empresa\/1(?:\?|$)/;
    await page.route(aPermissions, async route => {
      if (renewalStarted && !delayedA && route.request().method() === 'GET') {
        delayedA = route.request();
        await delay;
      }
      await route.continue();
    });
    try {
      const renewed = page.waitForResponse(response =>
        response.request().method() === 'POST' && /\/auth\/renovar(?:\?|$)/.test(response.url()));
      // Make renewal due; the service's own timer and real API issue the JWT.
      await page.evaluate(() => {
        localStorage.setItem('solqaryn_last_renew', String(Date.now() - 6 * 60_000));
        localStorage.setItem('solqaryn_last_activity', String(Date.now()));
      });
      const renewal = await renewed;
      expect(renewal.status()).toBe(200);
      const renewalBody = await renewal.json();
      expect(renewalBody.success).toBe(true);
      const jwtRenewedA: unknown = renewalBody.data?.token;
      expect(typeof jwtRenewedA).toBe('string');
      await expect.poll(() => !!delayedA, { timeout: 45_000 }).toBe(true);
      const requestA = delayedA!;
      expect((await requestA.headerValue('authorization')) === 'Bearer ' + jwtRenewedA).toBe(true);

      await page.getByRole('button', { name: 'Cerrar sesión' }).click();
      await expect(page).toHaveURL(/\/login(?:[?#]|$)/);
      const confirmedB = page.waitForResponse(response =>
        response.request().method() === 'GET' && /\/tenant-context\/2(?:\?|$)/.test(response.url()));
      const jwtB = await login(page, 'c1504_admin_b', false);
      expect(jwtB !== jwtA && jwtB !== jwtRenewedA).toBe(true);
      const responseB = await confirmedB;
      expect(responseB.status()).toBe(200);
      expect((await responseB.request().headerValue('authorization')) === 'Bearer ' + jwtB).toBe(true);
      const contextB = (await responseB.json()).data;
      expect(contextB.empresaId).toBe(2);
      expect(contextB.usuarioId).not.toBe(actorA);
      await expect(page).not.toHaveURL(/\/login(?:[?#]|$)/, { timeout: 30_000 });
      await expect(page.locator('.user-name')).toHaveText('Empresa B efimera C15');
      await expect(page.locator('app-tenant-selector')).toHaveCount(0);
      expect(await page.evaluate(() => performance.timeOrigin)).toBe(documentStart);
      const clockB = await page.evaluate(() => localStorage.getItem('solqaryn_last_renew'));

      const late = page.waitForResponse(response => response.request() === requestA);
      releaseA();
      const lateResponse = await late;
      expect(lateResponse.status(), 'old signed A request reaches real backend').toBe(200);
      expect((await lateResponse.json()).success).toBe(true);
      await lateResponse.finished();
      await page.evaluate(() => new Promise<void>(resolve =>
        requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));
      await expect(page).not.toHaveURL(/\/login(?:[?#]|$)/);
      await expect(page.locator('.user-name')).toHaveText('Empresa B efimera C15');
      await expect(page.locator('app-tenant-selector')).toHaveCount(0);
      const stateB = await page.evaluate(expected => ({
        tokenPreserved: localStorage.getItem('solqaryn_token') === expected,
        requestedCompany: localStorage.getItem('solqaryn_empresa_solicitada_id'),
        lastRenew: localStorage.getItem('solqaryn_last_renew'),
        sessionError: sessionStorage.getItem('solqaryn_session_message')
      }), jwtB);
      expect(stateB).toEqual({ tokenPreserved: true, requestedCompany: '2', lastRenew: clockB, sessionError: null });
      expect(bContextGets, 'one server confirmation for single-membership B').toBe(1);
      const denied = await page.request.get(api + '/tenant-context/1', {
        headers: { Authorization: 'Bearer ' + jwtB, 'X-Empresa-Id': '1' }
      });
      expect([403, 404]).toContain(denied.status());
    } finally {
      releaseA();
      page.off('request', onRequest);
      await page.unroute(aPermissions);
    }
  });


  // L09: the old renewal is denied by the real API after SQL membership
  // revocation, not by route.fulfill, a forged token or a simulated 401.
  test('C02-01.M05.06 - revoked A renewal cannot close confirmed B session', async ({ page }) => {
    test.setTimeout(180_000);
    const connection = Object.fromEntries((process.env['ConnectionStrings__DefaultConnection'] ?? '')
      .split(';').filter(part => part.includes('=')).map(part => {
        const index = part.indexOf('=');
        return [part.slice(0, index).trim().toLowerCase(), part.slice(index + 1).trim()];
      }));
    if (process.env['GITHUB_ACTIONS'] !== 'true' || process.env['CI'] !== 'true' ||
        api !== 'http://127.0.0.1:5005' || connection['server'] !== '127.0.0.1' ||
        connection['port'] !== '3306' || connection['database'] !== 'solqaryn_c1504_real_ci' ||
        connection['user'] !== 'root' || !connection['password']) {
      throw new Error('L09 membership mutation requires the isolated V24 MySQL fixture.');
    }
    const containers = execFileSync('docker', ['ps', '--filter', 'ancestor=mysql:8.4', '--format', '{{.ID}}'],
      { encoding: 'utf8', timeout: 10_000 }).trim().split(/\s+/).filter(Boolean);
    expect(containers).toHaveLength(1);
    const mysql = (sql: string) => execFileSync('docker', [
      'exec', '-e', 'MYSQL_PWD', containers[0], 'mysql', '-uroot', 'solqaryn_c1504_real_ci', '-Nse', sql
    ], { encoding: 'utf8', timeout: 10_000, env: { ...process.env, MYSQL_PWD: connection['password'] } }).trim();
    const aMembership = " FROM UsuarioEmpresas ue JOIN Usuarios u ON u.Id=ue.UsuarioId" +
      " WHERE u.NombreUsuario='c1504_admin_a' AND ue.EmpresaId=1";
    expect(mysql("SELECT COUNT(*) FROM Empresas WHERE (Id=1 AND Nombre='Empresa A efimera C15')" +
      " OR (Id=2 AND Nombre='Empresa B efimera C15')")).toBe('2');
    expect(mysql("SELECT COUNT(*)" + aMembership + " AND ue.Activa=1")).toBe('1');
    expect(mysql("SELECT COUNT(*) FROM UsuarioEmpresas ue JOIN Usuarios u ON u.Id=ue.UsuarioId" +
      " WHERE u.NombreUsuario='c1504_admin_a' AND ue.Activa=1")).toBe('1');
    expect(mysql("SELECT COUNT(*) FROM Usuarios u JOIN Roles r ON r.Id=u.RolId" +
      " WHERE u.NombreUsuario='c1504_admin_a' AND r.Ambito=1 AND r.Activo=1 AND r.Eliminado=0")).toBe('1');

    const jwtA = await login(page, 'c1504_admin_a');
    const ownA = await page.request.get(api + '/tenant-context/1', {
      headers: { Authorization: 'Bearer ' + jwtA }
    });
    expect(ownA.status()).toBe(200);
    const actorA = (await ownA.json()).data.usuarioId;
    await page.evaluate(() => localStorage.setItem('solqaryn_empresa_solicitada_id', '1'));
    await page.goto(target);
    await expect(page.getByRole('heading', { name: 'Configuración dinámica' })).toBeVisible();
    const documentStart = await page.evaluate(() => performance.timeOrigin);
    const renewPath = /\/auth\/renovar(?:\?|$)/;
    let delayedA: Request | undefined;
    let releaseA!: () => void;
    const delay = new Promise<void>(resolve => { releaseA = resolve; });
    let revoked = false;
    let bContextGets = 0;
    let renewPosts = 0;
    const onRequest = (request: Request) => {
      if (request.method() === 'POST' && renewPath.test(request.url())) renewPosts++;
      if (request.method() === 'GET' && /\/tenant-context\/2(?:\?|$)/.test(request.url())) bContextGets++;
    };
    page.on('request', onRequest);
    await page.route(renewPath, async route => {
      if (!delayedA && route.request().method() === 'POST') {
        delayedA = route.request();
        await delay;
      }
      await route.continue();
    });
    try {
      await page.evaluate(() => {
        localStorage.setItem('solqaryn_last_renew', String(Date.now() - 6 * 60_000));
        localStorage.setItem('solqaryn_last_activity', String(Date.now()));
      });
      await expect.poll(() => !!delayedA, { timeout: 45_000 }).toBe(true);
      const requestA = delayedA!;
      expect((await requestA.headerValue('authorization')) === 'Bearer ' + jwtA).toBe(true);

      await page.getByRole('button', { name: 'Cerrar sesión' }).click();
      await expect(page).toHaveURL(/\/login(?:[?#]|$)/);
      const confirmedB = page.waitForResponse(response =>
        response.request().method() === 'GET' && /\/tenant-context\/2(?:\?|$)/.test(response.url()));
      const jwtB = await login(page, 'c1504_admin_b', false);
      expect(jwtB !== jwtA).toBe(true);
      const responseB = await confirmedB;
      expect(responseB.status()).toBe(200);
      expect((await responseB.request().headerValue('authorization')) === 'Bearer ' + jwtB).toBe(true);
      const contextB = (await responseB.json()).data;
      expect(contextB.empresaId).toBe(2);
      expect(contextB.usuarioId).not.toBe(actorA);
      await expect(page).not.toHaveURL(/\/login(?:[?#]|$)/, { timeout: 30_000 });
      await expect(page.locator('.user-name')).toHaveText('Empresa B efimera C15');
      await expect(page.locator('app-tenant-selector')).toHaveCount(0);
      const clockB = await page.evaluate(() => localStorage.getItem('solqaryn_last_renew'));

      // Only the synthetic membership A, after B is confirmed. Never modify B.
      // The original signed request still reaches AuthController unchanged.
      const changed = mysql("UPDATE UsuarioEmpresas ue JOIN Usuarios u ON u.Id=ue.UsuarioId" +
        " SET ue.Activa=0 WHERE u.NombreUsuario='c1504_admin_a' AND ue.EmpresaId=1 AND ue.Activa=1;" +
        " SELECT ROW_COUNT()");
      revoked = changed === '1';
      expect(changed).toBe('1');
      expect(mysql("SELECT COUNT(*)" + aMembership + " AND ue.Activa=0")).toBe('1');
      const late = page.waitForResponse(response => response.request() === requestA);
      releaseA();
      const lateResponse = await late;
      expect(lateResponse.status(), 'live API denies renewal of revoked A').toBe(401);
      await lateResponse.finished();
      await page.evaluate(() => new Promise<void>(resolve =>
        requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));
      await expect(page).not.toHaveURL(/\/login(?:[?#]|$)/);
      await expect(page.locator('.user-name')).toHaveText('Empresa B efimera C15');
      await expect(page.locator('app-tenant-selector')).toHaveCount(0);
      expect(await page.evaluate(() => performance.timeOrigin)).toBe(documentStart);
      expect(await page.evaluate(expected => ({
        tokenPreserved: localStorage.getItem('solqaryn_token') === expected,
        requestedCompany: localStorage.getItem('solqaryn_empresa_solicitada_id'),
        lastRenew: localStorage.getItem('solqaryn_last_renew'),
        sessionError: sessionStorage.getItem('solqaryn_session_message')
      }), jwtB)).toEqual({ tokenPreserved: true, requestedCompany: '2', lastRenew: clockB, sessionError: null });
      expect(bContextGets).toBe(1);
      expect(renewPosts, 'one renewal POST, no duplicate replay').toBe(1);
      const ownB = await page.request.get(api + '/tenant-context/2', {
        headers: { Authorization: 'Bearer ' + jwtB }
      });
      expect(ownB.status()).toBe(200);
      const denied = await page.request.get(api + '/tenant-context/1', {
        headers: { Authorization: 'Bearer ' + jwtB, 'X-Empresa-Id': '1' }
      });
      expect([403, 404]).toContain(denied.status());
    } finally {
      releaseA();
      page.off('request', onRequest);
      try {
        await page.unroute(renewPath);
      } finally {
        if (revoked) {
          expect(mysql("UPDATE UsuarioEmpresas ue JOIN Usuarios u ON u.Id=ue.UsuarioId" +
            " SET ue.Activa=1 WHERE u.NombreUsuario='c1504_admin_a' AND ue.EmpresaId=1 AND ue.Activa=0;" +
            " SELECT ROW_COUNT()")).toBe('1');
          expect(mysql("SELECT COUNT(*)" + aMembership + " AND ue.Activa=1")).toBe('1');
        }
      }
    }
  });

});
