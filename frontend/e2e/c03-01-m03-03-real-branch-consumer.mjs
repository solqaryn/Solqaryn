// C03-01.M03.03: actual Angular profile consumer, real signed JWT and MySQL A/B.
// No intercepted responses, no persisted contextual token, no production access.
import { chromium, expect } from '@playwright/test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdir, writeFile } from 'node:fs/promises';
import { resolve, join } from 'node:path';

const origin = 'http://127.0.0.1:4200';
const api = process.env.P4_API_URL;
const password = process.env.P4_TEST_PASSWORD;
const container = process.env.C0301_MYSQL_CONTAINER;
assert.ok(process.env.CI === 'true' && process.env.GITHUB_SHA &&
  api === 'http://127.0.0.1:5005' && password &&
  /^[a-f0-9]{12,64}$/.test(container || ''), 'Requires isolated GitHub-hosted P4 CI');
const out = resolve('c0301-branch-browser-evidence');
await mkdir(out, { recursive: true });
const results = [];
const preferenceResults = [];
const matches = (response, path, method) => {
  const url = new URL(response.url());
  return ['127.0.0.1', 'localhost'].includes(url.hostname) && url.port === '5005' &&
    url.pathname === path && response.request().method() === method;
};
const sql = statement => execFileSync('docker', ['exec', container, 'mysql',
  '-uroot', '-proot', 'solqaryn_p4_http_ab_ci', '-Nse', statement],
  { encoding: 'utf8', timeout: 15000 }).trim();
const fixture = [
  { tenant: 1, username: 'p4_admin_a', code: 'P4-C0301-BROWSER-A' },
  { tenant: 2, username: 'p4_admin_b', code: 'P4-C0301-BROWSER-B' }
];
const ids = fixture.map(f => {
  const raw = sql("SELECT Id FROM Sucursales WHERE EmpresaId=" + f.tenant +
    " AND Codigo='" + f.code + "' AND Activa=1 AND Eliminado=0");
  assert.ok(/^[1-9][0-9]*$/.test(raw), 'Expected one active synthetic branch');
  return Number(raw);
});
assert.notEqual(ids[0], ids[1]);
const browser = await chromium.launch({ headless: true });
const contexts = [];
try {
  for (let i = 0; i < fixture.length; i++) {
    const f = fixture[i], own = ids[i], foreign = ids[1-i];
    const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
    contexts.push(context);
    const page = await context.newPage();
    await page.goto(origin + '/login');
    await page.getByRole('textbox', { name: 'Nombre de usuario' }).fill(f.username);
    await page.locator('input[formcontrolname="password"]').fill(password);
    const authenticated = page.waitForResponse(r => matches(r, '/auth/login', 'POST'));
    const verified = page.waitForResponse(r => matches(r, '/tenant-context/' + f.tenant, 'GET'));
    // C02-01.M05.04: observe the actual automatic login route, before any manual navigation.
    const memberships = page.waitForResponse(r => matches(r, '/tenant-context/empresas', 'GET'));
    const permissions = page.waitForResponse(r => matches(r, '/permisos/mis-permisos/empresa/' + f.tenant, 'GET'));
    const catalog = page.waitForResponse(r => matches(r, '/productos', 'GET'));
    await page.getByRole('button', { name: /Ingresar al sistema/ }).click();
    const login = await authenticated;
    assert.equal(login.status(), 200, 'Real UI login');
    const jwt = (await login.json())?.data?.token;
    assert.ok(typeof jwt === 'string' && jwt.split('.').length === 3, 'Signed base session');
    const membership = await verified;
    assert.equal(membership.status(), 200, 'Server verified unique tenant membership');
    assert.equal((await membership.json())?.data?.empresaId, f.tenant);
    await page.waitForFunction(n => localStorage.getItem('solqaryn_empresa_solicitada_id') === String(n), f.tenant);
    const listed = await memberships;
    assert.equal(listed.status(), 200, 'Real membership listing');
    const membershipData = (await listed.json())?.data;
    assert.ok(Array.isArray(membershipData) && membershipData.length === 1 &&
      membershipData[0]?.empresaId === f.tenant, 'Exactly one active membership in the isolated fixture');
    const granted = await permissions;
    assert.equal(granted.status(), 200, 'Real tenant permission response');
    const rights = (await granted.json())?.data;
    assert.ok(rights?.operacionMultiEmpresaRestringida === true &&
      rights.permisos?.includes('Productos:Ver') &&
      rights.capacidadesHabilitadas?.includes('Productos:Ver') &&
      rights.rutasHabilitadas?.includes('productos') &&
      !rights.rutasHabilitadas?.includes('dashboard'),
      'Restricted multi-company fixture permits the catalog, not the dashboard');
    await expect(page).toHaveURL(origin + '/productos', { timeout: 30000 });
    const loaded = await catalog;
    assert.equal(loaded.status(), 200, 'Real authorized catalog request');
    const catalogHeaders = await loaded.request().allHeaders();
    assert.ok(catalogHeaders.authorization === 'Bearer ' + jwt, 'Signed base JWT on initial route');
    assert.equal(catalogHeaders['x-empresa-id'], String(f.tenant));
    await expect(page.getByRole('heading', { name: 'Productos', exact: true })).toBeVisible();
    console.log('C0201_M0504_REAL_UNIQUE_LOGIN_ROUTE_TENANT_' + f.tenant + '_PASS');

    // C06-01.M06.06: the public institutional surface remains independent of the private shell, even with a real signed session.
    await page.goto(origin + '/conoce-solqaryn');
    await expect(page.getByTestId('c0601-public-saas-landing')).toBeVisible({ timeout: 30000 });
    await expect(page.locator('main')).toHaveCount(1);
    await expect(page.locator('#main-sidebar, #main-content, .user-copy')).toHaveCount(0);
    await expect(page).toHaveTitle('SOLQARYN | Plataforma de gestión empresarial');
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', 'noindex,nofollow,noarchive');
    assert.ok(await page.evaluate(t => localStorage.getItem('solqaryn_token') === t, jwt), 'Base session preserved on institutional landing');
    console.log('C0601_M0606_REAL_SIGNED_LANDING_TENANT_' + f.tenant + '_PASS');

    await page.goto(origin + '/perfil');
    const section = page.locator('section[aria-labelledby="sucursal-contextual-titulo"]');
    await expect(section).toBeVisible({ timeout: 30000 });
    await expect(page.locator('#main-sidebar')).toHaveCount(1);
    const list = page.waitForResponse(r => matches(r, '/tenant-context/sesion/sucursales/' + f.tenant, 'GET'));
    await section.getByRole('button', { name: 'Consultar opciones' }).click();
    const listResponse = await list;
    assert.equal(listResponse.status(), 200);
    const options = (await listResponse.json())?.data;
    assert.ok(Array.isArray(options) && options.length > 0 && options.every(x => x.empresaId === f.tenant));
    assert.ok(options.some(x => x.id === own) && !options.some(x => x.id === foreign),
      'Only own real branch appears in server selection');
    const selector = section.locator('select#sucursal-contextual');
    await expect(selector.locator('option[value="' + own + '"]')).toHaveCount(1);
    await expect(selector.locator('option[value="' + foreign + '"]')).toHaveCount(0);
    await selector.selectOption(String(own));
    const button = section.getByRole('button', { name: 'Verificar acceso' });
    const issued = page.waitForResponse(r => matches(r, '/tenant-context/sesion', 'POST'));
    const read = page.waitForResponse(r => matches(r, '/tenant-context/sesion/sucursal', 'GET'));
    await button.click();
    const issuedResponse = await issued;
    assert.equal(issuedResponse.status(), 200);
    const scoped = (await issuedResponse.json())?.data;
    assert.ok(scoped?.empresaId === f.tenant && scoped?.sucursalId === own &&
      typeof scoped.token === 'string' && scoped.token.split('.').length === 3 &&
      scoped.token !== jwt, 'Scoped credential distinct from base JWT');
    const resourceResponse = await read;
    assert.equal(resourceResponse.status(), 200);
    const resource = (await resourceResponse.json())?.data;
    assert.ok(resource?.id === own && resource?.empresaId === f.tenant && resource?.codigo === f.code);
    const headers = await resourceResponse.request().allHeaders();
    // Do not print or serialize tokens even when an assertion fails.
    assert.ok(headers.authorization === 'Bearer ' + scoped.token, 'Scoped bearer reached actual API');
    assert.equal(headers['x-empresa-id'], String(f.tenant));
    assert.equal(headers['x-sucursal-id'], String(own));
    const confirmation = section.getByRole('status').filter({ hasText: 'Acceso confirmado en esta consulta:' });
    await expect(confirmation).toContainText(f.code);
    assert.ok(await page.evaluate(t => localStorage.getItem('solqaryn_token') === t, jwt),
      'Contextual token must never replace base session');
    assert.ok(await page.evaluate(t => ![...Object.values(localStorage), ...Object.values(sessionStorage)].includes(t), scoped.token),
      'Contextual token must never be persisted');
    await section.screenshot({ path: join(out, 'tenant-' + f.tenant + '-success.png') });

    // Adversarial request changes ONLY the outgoing selection to the other tenant's
    // real branch. The real HTTP API, not a mock, must reject it and Angular must clear success.
    let modified = 0;
    const attack = async route => {
      const request = route.request();
      const u = new URL(request.url());
      if (u.port !== '5005' || u.pathname !== '/tenant-context/sesion' || request.method() !== 'POST')
        return route.continue();
      const payload = request.postDataJSON();
      assert.ok(payload?.empresaId === f.tenant && payload?.sucursalId === own, 'Real consumer submission expected');
      modified++;
      return route.continue({ postData: JSON.stringify({ empresaId: f.tenant, sucursalId: foreign }) });
    };
    await page.route('**/tenant-context/sesion', attack);
    try {
      const rejection = page.waitForResponse(r => matches(r, '/tenant-context/sesion', 'POST'));
      await button.click();
      const denied = await rejection;
      assert.equal(denied.status(), 403, 'Foreign branch must be rejected by real JWT/RBAC');
      assert.equal(modified, 1);
      await expect(section.getByRole('alert')).toContainText('No se pudo confirmar el acceso');
      await expect(confirmation).toHaveCount(0);
      assert.ok(await page.evaluate(t => localStorage.getItem('solqaryn_token') === t, jwt),
        'A scoped denial must not replace or terminate the base session');
    } finally {
      await page.unroute('**/tenant-context/sesion', attack);
    }

    // Change actual MySQL authority while this browser retains a valid JWT and
    // stale branch options. Verify the previously issued scoped credential and
    // the next real UI submission are both denied, with no client-side fallback.
    const deactivate = "UPDATE Sucursales SET Activa=0 WHERE Id=" + own +
      " AND EmpresaId=" + f.tenant + " AND Codigo='" + f.code + "' AND Activa=1; SELECT ROW_COUNT();";
    assert.equal(sql(deactivate), '1', 'Exactly one synthetic branch revoked');
    try {
      const previous = await page.request.get(api + '/tenant-context/sesion/sucursal', {
        headers: { Authorization: 'Bearer ' + scoped.token, 'X-Empresa-Id': String(f.tenant), 'X-Sucursal-Id': String(own) }
      });
      assert.equal(previous.status(), 403, 'Previously issued contextual JWT denied after real revocation');
      const rejection = page.waitForResponse(r => matches(r, '/tenant-context/sesion', 'POST'));
      await button.click();
      assert.equal((await rejection).status(), 403, 'Stale UI selection denied by current DB authority');
      await expect(section.getByRole('alert')).toContainText('No se pudo confirmar el acceso');
      await expect(confirmation).toHaveCount(0);
      assert.ok(await page.evaluate(t => localStorage.getItem('solqaryn_token') === t, jwt),
        'Branch revocation does not elevate or replace the base JWT');
      await section.screenshot({ path: join(out, 'tenant-' + f.tenant + '-revoked.png') });
    } finally {
      assert.equal(sql("UPDATE Sucursales SET Activa=1 WHERE Id=" + own +
        " AND EmpresaId=" + f.tenant + " AND Codigo='" + f.code + "' AND Activa=0; SELECT ROW_COUNT();"), '1');
    }

    // Manipulate the same browser storage with the same signed base JWT.
    // A tenant hint cannot retain an already verified A/B permission proof.
    const stalePosts = [];
    const observeStale = req => {
      const u = new URL(req.url());
      if (u.port === '5005' && u.pathname === '/tenant-context/sesion' && req.method() === 'POST')
        stalePosts.push(true);
    };
    page.on('request', observeStale);
    try {
      await expect(button).toBeVisible();
      await page.evaluate(other => {
        const target = [...document.querySelectorAll('section[aria-labelledby="sucursal-contextual-titulo"] button')]
          .find(element => element.textContent?.includes('Verificar acceso'));
        if (!target) throw new Error('Expected real contextual button before storage mutation');
        localStorage.setItem('solqaryn_empresa_solicitada_id', String(other));
        target.click();
      }, fixture[1-i].tenant);
      await expect(section).toHaveCount(0);
      assert.equal(stalePosts.length, 0, 'Stale contextual UI must not dispatch a new scoped-token POST');
      assert.ok(await page.evaluate(t => localStorage.getItem('solqaryn_token') === t, jwt),
        'Hint change does not replace the signed base identity');
      assert.equal(await page.evaluate(() => localStorage.getItem('solqaryn_empresa_solicitada_id')), String(fixture[1-i].tenant));
      // Restoring the old hint alone must not revive the old proof.
      await page.evaluate(n => localStorage.setItem('solqaryn_empresa_solicitada_id', String(n)), f.tenant);
      await expect(section).toHaveCount(0);
    } finally {
      page.off('request', observeStale);
    }

    results.push({ tenant: f.tenant, branch: own, uiLogin: 200, uniqueMembershipList: 200,
      initialPermissions: 200, initialAllowedRoute: '/productos', initialCatalog: 200, list: 200, issue: 200,
      resource: 200, foreignBranch: 403, revokedExistingJWT: 403, revokedSelection: 403,
      baseTokenPreserved: true, scopedTokenNotPersisted: true, staleHintDenied: true });
    console.log('C0301_M0303_REAL_BROWSER_TENANT_' + f.tenant + '_PASS');
  }
  assert.equal(results.length, 2);

  // D317: retain actual per-user preference across completely fresh browser contexts.
  // Both actors have the SAME two active memberships but DIFFERENT saved selections.
  // The only writes to the preference store are the genuine UI requests above.
  assert.equal(process.env.GITHUB_REPOSITORY, 'solqaryn/Solqaryn');
  assert.equal(process.env.GITHUB_REF, 'refs/heads/dev');
  assert.equal(sql('SELECT DATABASE()'), 'solqaryn_p4_http_ab_ci');
  const readPreferences = () => sql(
    "SELECT CONCAT(u.NombreUsuario, ':', p.EmpresaId, ':', p.Version) " +
    "FROM PreferenciasEmpresaUsuario p JOIN Usuarios u ON u.Id=p.UsuarioId " +
    "WHERE u.NombreUsuario IN ('p4_admin_a','p4_admin_b') AND p.RevocadaUtc IS NULL " +
    "ORDER BY u.NombreUsuario");
  const saved = readPreferences();
  const rows = saved.split('\n');
  assert.equal(rows.length, 2, 'Both real unique selections must have been persisted');
  assert.match(rows[0], /^p4_admin_a:1:[1-9][0-9]*$/);
  assert.match(rows[1], /^p4_admin_b:2:[1-9][0-9]*$/);
  const crossPair = "((u.NombreUsuario='p4_admin_a' AND m.EmpresaId=2) OR " +
    "(u.NombreUsuario='p4_admin_b' AND m.EmpresaId=1))";
  assert.equal(sql("SELECT COUNT(*) FROM UsuarioEmpresas m JOIN Usuarios u ON u.Id=m.UsuarioId WHERE " + crossPair),
    '0', 'Only fresh isolated cross-membership fixtures may be inserted');
  let expanded = false;
  try {
    const inserted = sql(
      "INSERT INTO UsuarioEmpresas (UsuarioId,EmpresaId,RolId,Activa,FechaCreacion,FechaActualizacion) " +
      "SELECT actor.Id,m.EmpresaId,m.RolId,TRUE,UTC_TIMESTAMP(6),UTC_TIMESTAMP(6) " +
      "FROM Usuarios actor JOIN Usuarios existing ON " +
      "((actor.NombreUsuario='p4_admin_a' AND existing.NombreUsuario='p4_admin_b') OR " +
      "(actor.NombreUsuario='p4_admin_b' AND existing.NombreUsuario='p4_admin_a')) " +
      "JOIN UsuarioEmpresas m ON m.UsuarioId=existing.Id AND m.Activa=1 " +
      "WHERE ((existing.NombreUsuario='p4_admin_b' AND m.EmpresaId=2) OR " +
      "(existing.NombreUsuario='p4_admin_a' AND m.EmpresaId=1)); SELECT ROW_COUNT();");
    expanded = true;
    assert.equal(inserted, '2', 'Copy only existing fixture membership roles; no new grants');
    for (let i = 0; i < fixture.length; i++) {
      const f = fixture[i];
      const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
      contexts.push(context);
      const page = await context.newPage();
      await page.goto(origin + '/login');
      assert.ok(await page.evaluate(() => !localStorage.getItem('solqaryn_token')),
        'No session transferred from another browser context');
      // A browser hint for the OTHER authorized company must not override SQL.
      await page.evaluate(other => localStorage.setItem('solqaryn_empresa_solicitada_id', String(other)), fixture[1-i].tenant);
      await page.getByRole('textbox', { name: 'Nombre de usuario' }).fill(f.username);
      await page.locator('input[formcontrolname="password"]').fill(password);
      const wait = (route, method) => page.waitForResponse(r => matches(r, route, method), { timeout: 30000 });
      const authenticated = wait('/auth/login', 'POST');
      const memberships = wait('/tenant-context/empresas', 'GET');
      const preference = wait('/tenant-context/preferencia/resolver', 'POST');
      const verified = wait('/tenant-context/' + f.tenant, 'GET');
      const permissions = wait('/permisos/mis-permisos/empresa/' + f.tenant, 'GET');
      const catalog = wait('/productos', 'GET');
      await page.getByRole('button', { name: /Ingresar al sistema/ }).click();
      const responses = await Promise.all([authenticated, memberships, preference, verified, permissions, catalog]);
      for (const response of responses) assert.equal(response.status(), 200, 'Actual authorized HTTP response');
      const jwt = (await responses[0].json())?.data?.token;
      assert.ok(typeof jwt === 'string' && jwt.split('.').length === 3, 'Real signed login JWT');
      const list = (await responses[1].json())?.data;
      assert.ok(Array.isArray(list) && list.length === 2, 'Two live memberships');
      assert.deepEqual(list.map(x => x.empresaId).sort((a,b) => a-b), [1,2]);
      const pref = await responses[2].json();
      const expectedVersion = Number(rows[i].split(':')[2]);
      assert.ok(Number.isSafeInteger(expectedVersion) && expectedVersion > 0);
      assert.equal(pref.codigo, 'OK');
      assert.equal(pref.empresaId, f.tenant, 'Resolve the persistent personal hint, not storage');
      assert.equal(pref.version, expectedVersion);
      const preferenceHeaders = await responses[2].request().allHeaders();
      assert.ok(preferenceHeaders.authorization === 'Bearer ' + jwt, 'Personal API uses signed actor');
      assert.ok(!preferenceHeaders['x-empresa-id'], 'Personal lookup has no client tenant authority');
      assert.equal((await responses[3].json())?.data?.empresaId, f.tenant);
      const rights = (await responses[4].json())?.data;
      assert.ok(rights?.permisos?.includes('Productos:Ver') &&
        rights?.rutasHabilitadas?.includes('productos'), 'Server actually permits initial route');
      await expect(page).toHaveURL(origin + '/productos', { timeout: 30000 });
      await expect(page.getByRole('heading', { name: 'Productos', exact: true })).toBeVisible();
      const headers = await responses[5].request().allHeaders();
      assert.ok(headers.authorization === 'Bearer ' + jwt, 'Initial catalog uses real base JWT');
      assert.equal(headers['x-empresa-id'], String(f.tenant));
      assert.equal(await page.evaluate(() => localStorage.getItem('solqaryn_empresa_solicitada_id')), String(f.tenant));
      await page.screenshot({ path: join(out, 'persistent-preference-tenant-' + f.tenant + '.png') });
      preferenceResults.push({ tenant: f.tenant, memberships: [1,2], persistentVersion: expectedVersion,
        freshBrowser: true, foreignHintIgnored: true, resolver: 200, verified: 200, allowedRoute: '/productos', catalog: 200 });
      console.log('C0201_M0504_REAL_PERSISTENT_LOGIN_TENANT_' + f.tenant + '_PASS');
    }
    assert.equal(preferenceResults.length, 2);
    assert.equal(readPreferences(), saved, 'Automatic reuse must not rewrite either actor preference');
  } finally {
    if (expanded) {
      assert.equal(sql("DELETE m FROM UsuarioEmpresas m JOIN Usuarios u ON u.Id=m.UsuarioId WHERE " +
        crossPair + "; SELECT ROW_COUNT();"), '2', 'Remove exactly the two synthetic test memberships');
    }
  }

} finally {
  try {
    await writeFile(join(out, 'metrics.json'), JSON.stringify({
      sha: process.env.GITHUB_SHA, mechanism: 'real browser UI + signed JWT + ephemeral Oracle EF MySQL 8.4',
      scope: 'unique membership and durable personal preference across two fresh authenticated browsers, real authorized catalog navigation, profile branch consumer, cross-tenant rejection and revocation; no all ERP routes claim',
      results,
      preferenceResults
    }, null, 2));
  } finally {
    await Promise.all(contexts.map(c => c.close()));
    await browser.close();
  }
}
