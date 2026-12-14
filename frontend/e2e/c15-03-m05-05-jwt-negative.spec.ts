import { expect, test, type Page, type APIResponse } from '@playwright/test';

/** C15-03.M05.05 R2: pruebas NEGATIVAS con JWT firmado, API real y MySQL 8.4 efimero.
 * Sin page.route ni tokens inventados. No acredita pentest completo, archivos, jobs ni PROD. */
const api = process.env['C1504_API_URL'];
const password = process.env['C1504_TEST_PASSWORD'];
if (process.env['CI'] !== 'true' || api !== 'http://127.0.0.1:5005' || !password) {
  throw new Error('C15-03.M05.05: solo CI efimera con JWT y MySQL reales');
}
async function ingresar(page: Page, usuario: string): Promise<string> {
  await page.goto('/login');
  await page.getByRole('textbox', { name: 'Nombre de usuario' }).fill(usuario);
  await page.locator('input[formcontrolname="password"]').fill(password!);
  const response = page.waitForResponse(r =>
    r.url() === 'http://localhost:5005/auth/login' && r.request().method() === 'POST');
  await page.getByRole('button', { name: /Ingresar al sistema/ }).click();
  const actual = await response;
  expect(actual.status()).toBe(200);
  const jwt: unknown = (await actual.json())?.data?.token;
  expect(typeof jwt).toBe('string');
  expect((jwt as string).split('.')).toHaveLength(3);
  return jwt as string;
}
async function ingresarEmpresa(page: Page, usuario: 'c1504_admin_a' | 'c1504_admin_b'): Promise<string> {
  const jwt = await ingresar(page, usuario);
  // El POST de login entrega el JWT antes de que termine la seleccion de empresa.
  // Esperar la navegacion ERP posterior a confirmado evita atribuir el POST
  // recordar de ese login al siguiente intento de acceso a la consola global.
  await expect(page).toHaveURL(url =>
    url.pathname !== '/' && url.pathname !== '/login' && !url.pathname.startsWith('/plataforma'),
    { timeout: 30_000 });
  await expect(page.locator('app-tenant-selector')).toHaveCount(0);
  return jwt;
}
function observarMutaciones(page: Page) {
  const mutations: string[] = [];
  page.on('request', request => {
    if (['POST', 'PUT', 'PATCH', 'DELETE'].includes(request.method()))
      mutations.push(request.method() + ' ' + request.url());
  });
  return mutations;
}

async function exigirCuarentena(response: APIResponse): Promise<void> {
  expect(response.status(), 'cuarentena P0 multiempresa, no autorización 403').toBe(503);
  const body: unknown = await response.json();
  expect(body).toMatchObject({ success: false, code: 'TENANT_DATA_ISOLATION_REQUIRED' });
}
test.describe('C15-03.M05.05 — negativa JWT y tenancy HTTP real', () => {
  test.describe.configure({ retries: 0 });

  test('anonimo no consulta tenant ni puede entrar en guia privada', async ({ page, request }) => {
    const resp = await request.get(api + '/tenant-context/1', { headers: { 'X-Empresa-Id': '1' } });
    expect([401, 403]).toContain(resp.status());
    const platform = await request.get(api + '/plataforma/sesion');
    expect([401, 403]).toContain(platform.status());
    const mutations = observarMutaciones(page);
    await page.goto('/plataforma/auditoria-tenancy-v5');
    await expect(page).toHaveURL(/\/login(?:\?|$)/);
    await expect(page.locator('section.tenancy-audit')).toHaveCount(0);
    expect(mutations).toEqual([]);
  });

  test('firma JWT adulterada se rechaza en API y navegador privado', async ({ page, request }) => {
    const jwt = await ingresar(page, 'c1504_platform_only');
    const initial = await request.get(api + '/plataforma/sesion',
      { headers: { Authorization: 'Bearer ' + jwt } });
    expect(initial.status()).toBe(200);
    const parts = jwt.split('.');
    const sig = parts[2];
    expect(sig.length).toBeGreaterThan(10);
    const bad = [parts[0], parts[1], (sig[0] === 'A' ? 'B' : 'A') + sig.slice(1)].join('.');
    const response = await request.get(api + '/plataforma/sesion',
      { headers: { Authorization: 'Bearer ' + bad } });
    expect([401, 403]).toContain(response.status());
    await page.evaluate(token => localStorage.setItem('solqaryn_token', token), bad);
    const mutations = observarMutaciones(page);
    await page.goto('/plataforma/auditoria-tenancy-v5');
    await expect(page).toHaveURL(/\/login(?:\?|$)/);
    await expect(page.locator('section.tenancy-audit')).toHaveCount(0);
    expect(mutations).toEqual([]);
  });

  test('A: suplantar X-Empresa-Id B no habilita lectura B o consola global', async ({ page, request }) => {
    const jwt = await ingresarEmpresa(page, 'c1504_admin_a');
    const auth = { Authorization: 'Bearer ' + jwt };
    const own = await request.get(api + '/tenant-context/1',
      { headers: { ...auth, 'X-Empresa-Id': '1' } });
    expect(own.status()).toBe(200);
    expect((await own.json())?.data?.empresaId).toBe(1);
    const spoof = await request.get(api + '/tenant-context/2',
      { headers: { ...auth, 'X-Empresa-Id': '2' } });
    expect([403, 404]).toContain(spoof.status());
    const denied = await request.get(api + '/plataforma/sesion',
      { headers: { ...auth, 'X-Empresa-Id': '2' } });
    expect(denied.status()).toBe(403);
    const mutations = observarMutaciones(page);
    await page.goto('/plataforma/auditoria-tenancy-v5');
    await expect(page).toHaveURL(/\/login\?plataforma=denegado/);
    await expect(page.locator('section.tenancy-audit')).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Seleccionar mi empresa autorizada' })).toBeVisible();
    await expect(page.locator('app-tenant-selector')).toHaveCount(0);
    expect(mutations).toEqual([]);
  });

  test('B: suplantar X-Empresa-Id A no habilita lectura A o consola global', async ({ page, request }) => {
    const jwt = await ingresarEmpresa(page, 'c1504_admin_b');
    const auth = { Authorization: 'Bearer ' + jwt };
    const own = await request.get(api + '/tenant-context/2',
      { headers: { ...auth, 'X-Empresa-Id': '2' } });
    expect(own.status()).toBe(200);
    expect((await own.json())?.data?.empresaId).toBe(2);
    const spoof = await request.get(api + '/tenant-context/1',
      { headers: { ...auth, 'X-Empresa-Id': '1' } });
    expect([403, 404]).toContain(spoof.status());
    const denied = await request.get(api + '/plataforma/sesion',
      { headers: { ...auth, 'X-Empresa-Id': '1' } });
    expect(denied.status()).toBe(403);
    const mutations = observarMutaciones(page);
    await page.goto('/plataforma/auditoria-tenancy-v5');
    await expect(page).toHaveURL(/\/login\?plataforma=denegado/);
    await expect(page.locator('section.tenancy-audit')).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Seleccionar mi empresa autorizada' })).toBeVisible();
    await expect(page.locator('app-tenant-selector')).toHaveCount(0);
    expect(mutations).toEqual([]);
  });

  test('rol empresa no escala a plataforma por encabezado de tenant arbitrario', async ({ page, request }) => {
    const jwt = await ingresarEmpresa(page, 'c1504_admin_a');
    const suspiciousHeaders = {
      Authorization: 'Bearer ' + jwt, 'X-Empresa-Id': '999999'
    };
    const platform = await request.get(api + '/plataforma/sesion',
      { headers: suspiciousHeaders });
    expect(platform.status()).toBe(403);
    const other = await request.get(api + '/tenant-context/999999',
      { headers: suspiciousHeaders });
    expect([403, 404]).toContain(other.status());
    const mutations = observarMutaciones(page);
    await page.goto('/plataforma/auditoria-tenancy-v5');
    await expect(page.locator('section.tenancy-audit')).toHaveCount(0);
    await expect(page).toHaveURL(/\/login\?plataforma=denegado/);
    await expect(page.getByRole('button', { name: 'Seleccionar mi empresa autorizada' })).toBeVisible();
    await expect(page.locator('app-tenant-selector')).toHaveCount(0);
    expect(mutations).toEqual([]);
  });
  // Estas rutas siguen en cuarentena P0 multiempresa: 503 TIPADO no es 403 ni PASS de ownership.
  // El positivo real permitido se prueba con tenant-context. Nunca relajar la cuarentena.
  test('sucursales: JWT A/B positivo en tenant-context y cuarentena comercial exacta', async ({ browser, request }) => {
    for (const [usuario, propia, ajena] of [
      ['c1504_admin_a', 1, 2], ['c1504_admin_b', 2, 1]
    ] as const) {
      const context = await browser.newContext();
      try {
        const page = await context.newPage();
        const jwt = await ingresar(page, usuario);
        const headers = { Authorization: 'Bearer ' + jwt, 'X-Empresa-Id': String(propia) };
        const ownTenant = await request.get(api + '/tenant-context/' + propia, { headers });
        expect(ownTenant.status()).toBe(200);
        expect((await ownTenant.json())?.data?.empresaId).toBe(propia);
        const crossTenant = await request.get(api + '/tenant-context/' + ajena, { headers });
        expect([403, 404]).toContain(crossTenant.status());
        await exigirCuarentena(await request.get(api + '/sucursales/activas?empresaId=' + propia, { headers }));
        await exigirCuarentena(await request.get(api + '/sucursales/activas?empresaId=' + ajena, { headers }));
      } finally {
        await context.close();
      }
    }
  });

  test('configuracion tenant-first: lectura propia autorizada, B denegada y logo ajeno en cuarentena', async ({ page, request }) => {
    const jwt = await ingresar(page, 'c1504_admin_a');
    const headers = { Authorization: 'Bearer ' + jwt, 'X-Empresa-Id': '1' };
    expect((await request.get(api + '/tenant-context/1', { headers })).status()).toBe(200);
    expect([403, 404]).toContain((await request.get(api + '/tenant-context/2', { headers })).status());
    // V22 permite exclusivamente GET privado del tenant verificado con JWT, membresia y Configuracion.Ver.
    // Un 200 propio es esperado; no afirmar que ese acceso es un bypass P0.
    const ownBrand = await request.get(api + '/empresa-configuracion/tenant/1', { headers });
    expect(ownBrand.status(), 'branding propio autenticado por servidor y MySQL').toBe(200);
    expect((await ownBrand.json())?.data?.empresaId, 'respuesta atada a Empresa 1').toBe(1);
    expect(ownBrand.headers()['cache-control'] ?? '', 'no guardar marca privada en caches').toContain('no-store');
    const foreignBrand = await request.get(api + '/empresa-configuracion/tenant/2', { headers });
    expect([403, 404], 'nunca entregar marca de Empresa 2 a Empresa 1').toContain(foreignBrand.status());
    // Mutador multipart extranjero permanece bloqueado por P0, no simular grant con 503.
    const denied = await request.post(api + '/empresa-configuracion/tenant/2/logo', {
      headers, multipart: { logo: { name: 'test.png', mimeType: 'image/png',
        buffer: Buffer.from('CI-only-invalid-png') } }
    });
    await exigirCuarentena(denied);
  });

  test('control plane QA: admin empresa B no eleva rol y middleware conserva cuarentena', async ({ page, request }) => {
    const jwt = await ingresar(page, 'c1504_admin_b');
    const headers = { Authorization: 'Bearer ' + jwt, 'X-Empresa-Id': '2' };
    const global = await request.get(api + '/plataforma/sesion', { headers });
    expect(global.status(), 'empresa B no es plataforma').toBe(403);
    const denied = await request.get(api +
      '/plataforma/gestion/qa/evidencias/ab70b055b3c8bb10b11a5088b5e82d69e74bdbc4', { headers });
    await exigirCuarentena(denied);
  });
  test('JWT alg none y payload reescrito no autorizan recursos ni consola', async ({ page, request }) => {
    const signed = await ingresarEmpresa(page, 'c1504_admin_a');
    const parts = signed.split('.');
    expect(parts).toHaveLength(3);
    const ownHeaders = { Authorization: 'Bearer ' + signed, 'X-Empresa-Id': '1' };
    const positive = await request.get(api + '/tenant-context/1', { headers: ownHeaders });
    expect(positive.status(), 'JWT original debe ser aceptado antes de las mutaciones').toBe(200);
    const unsignedHeader = Buffer.from(JSON.stringify({ alg: 'none', typ: 'JWT' })).toString('base64url');
    const withoutSignature = [unsignedHeader, parts[1], ''].join('.');
    const claims = JSON.parse(Buffer.from(parts[1]!, 'base64url').toString('utf8')) as Record<string, unknown>;
    const changedClaims = { ...claims, exp: Number(claims['exp'] ?? 0) + 86401 };
    const forgedPayload = Buffer.from(JSON.stringify(changedClaims)).toString('base64url');
    const editedPayload = [parts[0], forgedPayload, parts[2]].join('.');
    for (const forged of [withoutSignature, editedPayload]) {
      for (const tenant of [1, 2]) {
        const response = await request.get(api + '/tenant-context/' + tenant, {
          headers: { Authorization: 'Bearer ' + forged, 'X-Empresa-Id': String(tenant) }
        });
        expect([401, 403], 'JWT sin firma valida nunca abre tenant ' + tenant).toContain(response.status());
      }
      const platform = await request.get(api + '/plataforma/sesion', {
        headers: { Authorization: 'Bearer ' + forged, 'X-Empresa-Id': '2' }
      });
      expect([401, 403], 'JWT manipulado nunca concede rol plataforma').toContain(platform.status());
    }
    await page.evaluate(token => localStorage.setItem('solqaryn_token', token), withoutSignature);
    const mutations = observarMutaciones(page);
    await page.goto('/plataforma/auditoria-tenancy-v5');
    await expect(page).toHaveURL(/\/login(?:\?|$)/);
    await expect(page.locator('section.tenancy-audit')).toHaveCount(0);
    expect(mutations).toEqual([]);
  });


  test('revocacion de pertenencia en MySQL sin renovar JWT deniega tenant B', async ({ page, request }) => {
    // Frontera R2 en GitHub-hosted: JWT previamente emitido y MySQL 8.4 efimero; sin mocks.
    const jwt = await ingresar(page, 'c1504_admin_b');
    const headers = { Authorization: 'Bearer ' + jwt, 'X-Empresa-Id': '2' };
    const before = await request.get(api + '/tenant-context/2', { headers });
    expect(before.status(), 'control positivo de membresia B').toBe(200);
    expect((await before.json())?.data?.empresaId).toBe(2);
    const { execFileSync } = await import('node:child_process');
    const container = execFileSync('docker',
      ['ps', '--filter', 'ancestor=mysql:8.4', '--format', '{{.ID}}'], { encoding: 'utf8' })
      .trim().split(/\r?\n/)[0];
    expect(container, 'contenedor MySQL 8.4 aislado').toMatch(/^[0-9a-f]{12,64}$/);
    const setMembership = (active: 0 | 1): void => {
      const sql = 'UPDATE UsuarioEmpresas ue JOIN Usuarios u ON u.Id=ue.UsuarioId ' +
        'SET ue.Activa=' + active + ', ue.FechaActualizacion=UTC_TIMESTAMP(6) ' +
        "WHERE u.NombreUsuario='c1504_admin_b' AND ue.EmpresaId=2;" +
        'SELECT ue.Activa FROM UsuarioEmpresas ue JOIN Usuarios u ON u.Id=ue.UsuarioId ' +
        "WHERE u.NombreUsuario='c1504_admin_b' AND ue.EmpresaId=2;";
      const state = execFileSync('docker',
        ['exec', '-i', container!, 'mysql', '-uroot', '-proot',
          'solqaryn_c1504_real_ci', '-Nse', sql], { encoding: 'utf8' }).trim();
      expect(state, 'readback SQL Activa=' + active).toBe(String(active));
    };
    try {
      setMembership(0);
      const revoked = await request.get(api + '/tenant-context/2', { headers });
      expect([401, 403, 404], 'JWT anterior a revocacion nunca concede B').toContain(revoked.status());
      const cross = await request.get(api + '/tenant-context/1', {
        headers: { ...headers, 'X-Empresa-Id': '1' }
      });
      expect([403, 404], 'revocacion tampoco concede A').toContain(cross.status());
    } finally {
      setMembership(1); // Rollback de datos CI aun cuando la asercion falle.
    }
    const restored = await request.get(api + '/tenant-context/2', { headers });
    expect(restored.status(), 'control positivo de restauracion CI').toBe(200);
  });


  test('credencial contextual no escala a JWT base ni cambia sucursal A/B', async ({ browser, request }) => {
    // CI aislada, misma API real y misma base Oracle MySQL 8.4 del resto del spec.
    // No se modifica el runtime ni se levanta la cuarentena comercial.
    const { execFileSync } = await import('node:child_process');
    const container = execFileSync('docker', ['ps', '--filter', 'ancestor=mysql:8.4',
      '--format', '{{.ID}}'], { encoding: 'utf8' }).trim().split(/\r?\n/)[0];
    expect(container).toMatch(/^[0-9a-f]{12,64}$/);
    const sql = (statement: string): string => execFileSync('docker',
      ['exec', '-i', container!, 'mysql', '-uroot', '-proot',
        'solqaryn_c1504_real_ci', '-Nse', statement],
      { encoding: 'utf8', timeout: 15000 }).trim();
    const fixtures = [
      { tenant: 1, user: 'c1504_admin_a', code: 'C15-M0505-CONTEXT-A' },
      { tenant: 2, user: 'c1504_admin_b', code: 'C15-M0505-CONTEXT-B' }
    ] as const;
    expect(sql("SELECT COUNT(*) FROM Sucursales WHERE Codigo IN ('C15-M0505-CONTEXT-A','C15-M0505-CONTEXT-B')")).toBe('0');
    try {
      sql("INSERT INTO Sucursales (EmpresaId,Codigo,Nombre,ZonaHoraria,Activa,Eliminado,FechaCreacion,FechaActualizacion) VALUES " +
        "(1,'C15-M0505-CONTEXT-A','Sucursal A CI','America/Tegucigalpa',1,0,UTC_TIMESTAMP(6),UTC_TIMESTAMP(6))," +
        "(2,'C15-M0505-CONTEXT-B','Sucursal B CI','America/Tegucigalpa',1,0,UTC_TIMESTAMP(6),UTC_TIMESTAMP(6))");
      const ids = fixtures.map(f => {
        const value = sql("SELECT Id FROM Sucursales WHERE EmpresaId=" + f.tenant +
          " AND Codigo='" + f.code + "' AND Activa=1 AND Eliminado=0");
        expect(value).toMatch(/^[1-9][0-9]*$/);
        return Number(value);
      });
      expect(ids[0]).not.toBe(ids[1]);
      for (const [i, f] of fixtures.entries()) {
        const own = ids[i]!, other = ids[1 - i]!, foreign = fixtures[1 - i]!.tenant;
        const context = await browser.newContext();
        try {
          const base = await ingresar(await context.newPage(), f.user);
          const baseHeaders = { Authorization: 'Bearer ' + base, 'X-Empresa-Id': String(f.tenant) };
          const catalog = await request.get(api + '/tenant-context/sesion/sucursales/' + f.tenant,
            { headers: baseHeaders });
          expect(catalog.status()).toBe(200);
          const choices = (await catalog.json())?.data;
          expect(Array.isArray(choices) && choices.every((x: { empresaId: number }) => x.empresaId === f.tenant)).toBe(true);
          expect(choices.some((x: { id: number }) => x.id === own)).toBe(true);
          expect(choices.some((x: { id: number }) => x.id === other)).toBe(false);
          const forbiddenCatalog = await request.get(api + '/tenant-context/sesion/sucursales/' + foreign,
            { headers: { ...baseHeaders, 'X-Empresa-Id': String(foreign) } });
          expect(forbiddenCatalog.status()).toBe(403);
          const issued = await request.post(api + '/tenant-context/sesion', {
            headers: { ...baseHeaders, 'X-Sucursal-Id': String(own) },
            data: { empresaId: f.tenant, sucursalId: own }
          });
          expect(issued.status()).toBe(200);
          const scoped = (await issued.json())?.data;
          expect(scoped?.empresaId).toBe(f.tenant);
          expect(scoped?.sucursalId).toBe(own);
          // Do not include credential text in assertion failures.
          expect(typeof scoped?.token === 'string' && scoped.token.split('.').length === 3 && scoped.token !== base).toBe(true);
          const headers = { Authorization: 'Bearer ' + scoped.token,
            'X-Empresa-Id': String(f.tenant), 'X-Sucursal-Id': String(own) };
          // D2262: direct session projection and default-scheme isolation use
          // issued credentials, not fabricated JWTs or a route mock.
          const sessionUrl = api + '/tenant-context/sesion';
          const assertCurrentSession = async () => {
            const response = await request.get(sessionUrl, { headers });
            expect(response.status()).toBe(200);
            expect(response.headers()['cache-control'] ?? '').toContain('no-store');
            expect((await response.json())?.data).toMatchObject({
              empresaId: f.tenant, sucursalId: own, rolId: scoped.rolId
            });
          };
          await assertCurrentSession();
          expect((await request.get(sessionUrl, { headers: baseHeaders })).status()).toBe(401);
          const resource = await request.get(api + '/tenant-context/sesion/sucursal', { headers });
          expect(resource.status()).toBe(200);
          expect((await resource.json())?.data).toMatchObject({ id: own, empresaId: f.tenant, codigo: f.code });
          expect(resource.headers()['cache-control'] ?? '').toContain('no-store');
          // Negative acceptance of the scoped permissions consumer, using only
          // existing grants from this ephemeral CI fixture and the already-issued JWT.
          const permissionsUrl = api + '/tenant-context/sesion/permisos';
          const readPermissions = async (): Promise<string[]> => {
            const response = await request.get(permissionsUrl, { headers });
            expect(response.status()).toBe(200);
            expect(response.headers()['cache-control'] ?? '').toContain('no-store');
            const grants: unknown = (await response.json())?.data?.permisos;
            expect(Array.isArray(grants)).toBe(true);
            expect((grants as unknown[]).every(x => typeof x === 'string')).toBe(true);
            return grants as string[];
          };
          const beforeGrants = await readPermissions();
          expect(beforeGrants).toContain('Sucursales:Ver');
          expect(beforeGrants).toContain('Configuracion:Ver');
          expect(new Set(beforeGrants.map(x => x.toLowerCase())).size).toBe(beforeGrants.length);
          expect((await request.get(permissionsUrl, { headers: baseHeaders })).status()).toBe(401);
          expect((await request.get(permissionsUrl, { headers: {
            ...headers, 'X-Empresa-Id': String(foreign)
          } })).status()).toBe(403);
          expect((await request.get(permissionsUrl, { headers: {
            ...headers, 'X-Sucursal-Id': String(other)
          } })).status()).toBe(403);
          const roleId = scoped?.rolId;
          expect(Number.isSafeInteger(roleId) && roleId > 0).toBe(true);
          // Modulo Configuracion=13, Accion Ver=1, Ambito Empresa=1.
          // Keep Sucursales:Ver intact so the context remains valid while a
          // different existing grant is revoked and then restored exactly.
          const grant = sql("SELECT CONCAT_WS(':',rp.Id,rp.PermisoId) FROM RolPermisos rp " +
            "JOIN Permisos p ON p.Id=rp.PermisoId WHERE rp.RolId=" + roleId +
            " AND p.Modulo=13 AND p.Accion=1 AND p.Ambito=1 AND p.Activo=1 AND p.Eliminado=0");
          expect(grant).toMatch(/^[1-9][0-9]*:[1-9][0-9]*$/);
          const [grantId, permissionId] = grant.split(':').map(Number);
          const grantFilter = "Id=" + grantId + " AND RolId=" + roleId + " AND PermisoId=" + permissionId;
          try {
            expect(sql("DELETE FROM RolPermisos WHERE " + grantFilter + "; SELECT ROW_COUNT();")).toBe('1');
            expect(sql("SELECT COUNT(*) FROM RolPermisos WHERE " + grantFilter)).toBe('0');
            const afterRevocation = await readPermissions();
            expect(afterRevocation).toEqual(beforeGrants.filter(x => x !== 'Configuracion:Ver'));
          } finally {
            sql("INSERT INTO RolPermisos (Id,RolId,PermisoId) SELECT " +
              grantId + "," + roleId + "," + permissionId +
              " WHERE NOT EXISTS (SELECT 1 FROM RolPermisos WHERE " + grantFilter + ")");
            expect(sql("SELECT COUNT(*) FROM RolPermisos WHERE " + grantFilter)).toBe('1');
          }
          expect(await readPermissions()).toEqual(beforeGrants);
          const wrongBranch = await request.get(api + '/tenant-context/sesion/sucursal',
            { headers: { ...headers, 'X-Sucursal-Id': String(other) } });
          expect(wrongBranch.status()).toBe(403);
          const wrongTenant = await request.get(api + '/tenant-context/sesion/sucursal',
            { headers: { ...headers, 'X-Empresa-Id': String(foreign) } });
          expect(wrongTenant.status()).toBe(403);
          const badIssue = await request.post(api + '/tenant-context/sesion', {
            headers: { ...baseHeaders, 'X-Sucursal-Id': String(other) },
            data: { empresaId: f.tenant, sucursalId: other }
          });
          expect(badIssue.status()).toBe(403);
          // The catalogue accepts only a canonical tenant selector and no branch
          // selector; issuance must validate headers against the body even when
          // the body itself identifies an authorized branch.
          for (const invalid of [
            { 'X-Empresa-Id': '0' + f.tenant },
            { 'X-Empresa-Id': String(f.tenant) + ',' + String(foreign) },
            { 'X-Sucursal-Id': String(own) }
          ]) {
            const rejected = await request.get(api + '/tenant-context/sesion/sucursales/' + f.tenant,
              { headers: { ...baseHeaders, ...invalid } });
            expect(rejected.status(), 'catalogue rejects ambiguous or branch selector').toBe(403);
          }
          for (const invalid of [
            { 'X-Empresa-Id': String(foreign), 'X-Sucursal-Id': String(own) },
            { 'X-Empresa-Id': String(f.tenant), 'X-Sucursal-Id': '0' + own },
            { 'X-Empresa-Id': String(f.tenant), 'X-Sucursal-Id': String(own) + ',' + String(other) }
          ]) {
            const rejected = await request.post(api + '/tenant-context/sesion', {
              headers: { ...baseHeaders, ...invalid },
              data: { empresaId: f.tenant, sucursalId: own }
            });
            expect(rejected.status(), 'authorized body cannot override invalid selector').toBe(403);
          }
          const afterInvalidSelectors = await request.get(api + '/tenant-context/sesion/sucursales/' + f.tenant,
            { headers: baseHeaders });
          expect(afterInvalidSelectors.status()).toBe(200);
          expect((await afterInvalidSelectors.json())?.data).toEqual(choices);
          await assertCurrentSession();
          // Base JWT cannot substitute a scoped credential; scoped JWT cannot reissue
          // itself, enumerate base-session catalogues or escalate to the global console.
          expect((await request.get(api + '/tenant-context/sesion/sucursal',
            { headers: baseHeaders })).status()).toBe(401);
          const scopedOnly = { Authorization: headers.Authorization };
          const baseSelector = await request.get(api + '/tenant-context/empresas', { headers: baseHeaders });
          expect(baseSelector.status()).toBe(200);
          expect(baseSelector.headers()['cache-control'] ?? '').toContain('no-store');
          const companies: unknown = (await baseSelector.json())?.data;
          expect(Array.isArray(companies)).toBe(true);
          expect((companies as { empresaId: number }[]).map(x => x.empresaId)).toEqual([f.tenant]);
          for (const path of ['/tenant-context/empresas',
            '/tenant-context/' + f.tenant, '/tenant-context/' + foreign]) {
            expect((await request.get(api + path, { headers: scopedOnly })).status(),
              'contextual credential rejected by base scheme: ' + path).toBe(401);
          }
          // Reject ambiguous/noncanonical selectors on every scoped projection.
          for (const url of [sessionUrl, api + '/tenant-context/sesion/sucursal', permissionsUrl]) {
            for (const invalid of [
              { 'X-Empresa-Id': String(foreign) },
              { 'X-Sucursal-Id': String(other) },
              { 'X-Empresa-Id': '0' + f.tenant },
              { 'X-Sucursal-Id': String(own) + ',' + String(other) }
            ]) {
              expect((await request.get(url, { headers: { ...headers, ...invalid } })).status(),
                'noncanonical or foreign selector rejected: ' + url).toBe(403);
            }
          }
          await assertCurrentSession();
          expect((await request.get(api + '/tenant-context/sesion/sucursales/' + f.tenant,
            { headers: scopedOnly })).status()).toBe(401);
          expect((await request.post(api + '/tenant-context/sesion', {
            headers: scopedOnly, data: { empresaId: f.tenant, sucursalId: own }
          })).status()).toBe(401);
          expect([401, 403]).toContain((await request.get(api + '/plataforma/sesion',
            { headers: scopedOnly })).status());
          const revoke = "UPDATE Sucursales SET Activa=0 WHERE Id=" + own + " AND EmpresaId=" + f.tenant +
            " AND Codigo='" + f.code + "' AND Activa=1; SELECT ROW_COUNT();";
          expect(sql(revoke)).toBe('1');
          try {
            expect((await request.get(sessionUrl, { headers })).status()).toBe(403);
            expect((await request.get(api + '/tenant-context/sesion/sucursal', { headers })).status()).toBe(403);
            expect((await request.get(permissionsUrl, { headers })).status()).toBe(403);
            expect((await request.post(api + '/tenant-context/sesion', {
              headers: { ...baseHeaders, 'X-Sucursal-Id': String(own) },
              data: { empresaId: f.tenant, sucursalId: own }
            })).status()).toBe(403);
          } finally {
            expect(sql("UPDATE Sucursales SET Activa=1 WHERE Id=" + own + " AND EmpresaId=" + f.tenant +
              " AND Codigo='" + f.code + "' AND Activa=0; SELECT ROW_COUNT();")).toBe('1');
          }
          await assertCurrentSession();
          expect((await request.get(api + '/tenant-context/sesion/sucursal', { headers })).status()).toBe(200);
          expect(await readPermissions()).toEqual(beforeGrants);
          // Membership revocation must also invalidate an already issued scoped
          // credential, not merely the base JWT. Exercise both tenants using
          // the original membership row and restore it even on assertion failure.
          const membership = " FROM UsuarioEmpresas ue JOIN Usuarios u ON u.Id=ue.UsuarioId" +
            " WHERE u.NombreUsuario='" + f.user + "' AND ue.EmpresaId=" + f.tenant;
          expect(sql("SELECT COUNT(*)" + membership)).toBe('1');
          expect(sql("SELECT ue.Activa" + membership)).toBe('1');
          const membershipId = sql("SELECT ue.Id" + membership);
          expect(membershipId).toMatch(/^[1-9][0-9]*$/);
          const membershipTarget = " WHERE Id=" + membershipId + " AND EmpresaId=" + f.tenant +
            " AND UsuarioId=(SELECT Id FROM Usuarios WHERE NombreUsuario='" + f.user + "')";
          try {
            expect(sql("UPDATE UsuarioEmpresas SET Activa=0" + membershipTarget +
              " AND Activa=1; SELECT ROW_COUNT();")).toBe('1');
            expect(sql("SELECT ue.Activa" + membership)).toBe('0');
            for (const url of [sessionUrl, api + '/tenant-context/sesion/sucursal', permissionsUrl]) {
              const denied = await request.get(url, { headers });
              expect([401, 403], 'revoked membership rejects existing scoped JWT: ' + url).toContain(denied.status());
            }
            const deniedIssue = await request.post(sessionUrl, {
              headers: { ...baseHeaders, 'X-Sucursal-Id': String(own) },
              data: { empresaId: f.tenant, sucursalId: own }
            });
            expect([401, 403, 404]).toContain(deniedIssue.status());
          } finally {
            sql("UPDATE UsuarioEmpresas SET Activa=1" + membershipTarget + " AND Activa=0");
            expect(sql("SELECT COUNT(*)" + membership)).toBe('1');
            expect(sql("SELECT ue.Activa" + membership)).toBe('1');
          }
          await assertCurrentSession();
          expect((await request.get(api + '/tenant-context/sesion/sucursal', { headers })).status()).toBe(200);
          expect(await readPermissions()).toEqual(beforeGrants);

          // Account lifecycle is an independent live authority condition: a
          // valid signature and active membership must not resurrect a blocked
          // or disabled actor. Change only the original disposable CI user.
          const actorTarget = " WHERE NombreUsuario='" + f.user +
            "' AND Id=(SELECT UsuarioId FROM UsuarioEmpresas WHERE Id=" + membershipId + ")";
          expect(sql("SELECT CONCAT_WS(':',Activo,Bloqueado,Eliminado) FROM Usuarios" + actorTarget)).toBe('1:0:0');
          for (const state of [
            { column: 'Bloqueado', previous: 0, denied: 1, expected: '1:1:0' },
            { column: 'Activo', previous: 1, denied: 0, expected: '0:0:0' }
          ] as const) {
            try {
              expect(sql("UPDATE Usuarios SET " + state.column + "=" + state.denied +
                actorTarget + " AND " + state.column + "=" + state.previous + "; SELECT ROW_COUNT();")).toBe('1');
              expect(sql("SELECT CONCAT_WS(':',Activo,Bloqueado,Eliminado) FROM Usuarios" + actorTarget)).toBe(state.expected);
              expect(sql("SELECT ue.Activa" + membership)).toBe('1');
              for (const url of [sessionUrl, api + '/tenant-context/sesion/sucursal', permissionsUrl]) {
                const denied = await request.get(url, { headers });
                expect([401, 403], 'live actor state rejects existing scoped credential: ' + state.column).toContain(denied.status());
              }
              for (const url of [api + '/tenant-context/empresas', api + '/tenant-context/' + f.tenant,
                api + '/tenant-context/sesion/sucursales/' + f.tenant]) {
                const denied = await request.get(url, { headers: baseHeaders });
                expect([401, 403], 'live actor state rejects existing base credential: ' + state.column).toContain(denied.status());
              }
            } finally {
              sql("UPDATE Usuarios SET " + state.column + "=" + state.previous +
                actorTarget + " AND " + state.column + "=" + state.denied);
              expect(sql("SELECT CONCAT_WS(':',Activo,Bloqueado,Eliminado) FROM Usuarios" + actorTarget)).toBe('1:0:0');
            }
            await assertCurrentSession();
            expect(await readPermissions()).toEqual(beforeGrants);
            const restoredCatalog = await request.get(api + '/tenant-context/sesion/sucursales/' + f.tenant,
              { headers: baseHeaders });
            expect(restoredCatalog.status()).toBe(200);
            expect((await restoredCatalog.json())?.data).toEqual(choices);
          }
        } finally {
          await context.close();
        }
      }
    } finally {
      sql("DELETE FROM Sucursales WHERE (EmpresaId=1 AND Codigo='C15-M0505-CONTEXT-A') OR (EmpresaId=2 AND Codigo='C15-M0505-CONTEXT-B')");
    }
  });

  test('autoridad global revocada en MySQL deniega el mismo JWT hasta restaurar la asignacion', async ({ page, request }) => {
    const jwt = await ingresar(page, 'c1504_platform_only');
    const headers = { Authorization: 'Bearer ' + jwt };
    const session = api + '/plataforma/sesion';
    const verifySession = async () => {
      const response = await request.get(session, { headers });
      expect(response.status()).toBe(200);
      expect(response.headers()['cache-control'] ?? '').toContain('no-store');
      expect((await response.json())?.data).toMatchObject({
        nombreUsuario: 'c1504_platform_only', ambito: 'Plataforma', esAdministrador: true
      });
    };
    await verifySession();

    const { execFileSync } = await import('node:child_process');
    const containers = execFileSync('docker', ['ps', '--filter', 'ancestor=mysql:8.4', '--format', '{{.ID}}'],
      { encoding: 'utf8', timeout: 15000 }).trim().split(/\s+/);
    expect(containers).toHaveLength(1);
    expect(containers[0]).toMatch(/^[0-9a-f]{12,64}$/);
    const sql = (statement: string): string => execFileSync('docker',
      ['exec', '-i', containers[0]!, 'mysql', '-uroot', '-proot',
        'solqaryn_c1504_real_ci', '-Nse', statement],
      { encoding: 'utf8', timeout: 15000 }).trim();
    // Exclusivamente la asignacion preexistente sembrada por el workflow efimero.
    const join = " FROM UsuarioRolesPlataforma ur JOIN Usuarios u ON u.Id=ur.UsuarioId " +
      "JOIN Roles r ON r.Id=ur.RolId WHERE u.NombreUsuario='c1504_platform_only' " +
      "AND r.NombreNormalizado='C1504_GLOBAL_CI'";
    expect(sql('SELECT COUNT(*)' + join)).toBe('1');
    expect(sql('SELECT ur.Activa' + join)).toBe('1');
    const id = sql('SELECT ur.Id' + join);
    expect(id).toMatch(/^[1-9][0-9]*$/);
    const target = " WHERE Id=" + id + " AND UsuarioId=(SELECT Id FROM Usuarios WHERE NombreUsuario='c1504_platform_only')" +
      " AND RolId=(SELECT Id FROM Roles WHERE NombreNormalizado='C1504_GLOBAL_CI')";
    try {
      expect(sql('UPDATE UsuarioRolesPlataforma SET Activa=0' + target + ' AND Activa=1; SELECT ROW_COUNT();')).toBe('1');
      expect(sql('SELECT ur.Activa' + join)).toBe('0');
      const denied = await request.get(session, { headers });
      expect([401, 403]).toContain(denied.status());
      for (const tenant of [1, 2]) {
        const result = await request.get(api + '/tenant-context/' + tenant,
          { headers: { ...headers, 'X-Empresa-Id': String(tenant) } });
        expect([401, 403, 404]).toContain(result.status());
      }
    } finally {
      // Restaurar solo la fila original: nunca crear una asignacion nueva.
      sql('UPDATE UsuarioRolesPlataforma SET Activa=1' + target + ' AND Activa=0');
      expect(sql('SELECT COUNT(*)' + join)).toBe('1');
      expect(sql('SELECT ur.Activa' + join)).toBe('1');
    }
    await verifySession();
  });

});


// C15-03.M05.06: measurable regression of the authorized denial/recovery
// surface. Real HTTP timings are observations, not a manufactured SLO.
test('C15-03.M05.06 alternating real A/B reads and accessible denial recovery', async ({browser,request},info) => {
  const { auditCssTextContrast }=await import('./css-text-contrast');
  const samples:{tenant:number;case:string;ms:number;status:number|null}[]=[];
  const sessions=[
    {tenant:1,other:2,user:'c1504_admin_a'},
    {tenant:2,other:1,user:'c1504_admin_b'}
  ] as const;
  const tokens:string[]=[];
  const contexts:Awaited<ReturnType<typeof browser.newContext>>[]=[];
  try {
    for(const session of sessions){
      const context=await browser.newContext({viewport:{width:1280,height:900}});
      contexts.push(context);
      tokens.push(await ingresarEmpresa(await context.newPage(),session.user));
    }
    for(let repetition=0;repetition<5;repetition++){
      for(const [index,session] of sessions.entries()){
        const headers={Authorization:'Bearer '+tokens[index],'X-Empresa-Id':String(session.tenant)};
        for(const [target,kind] of [[session.tenant,'own'],[session.other,'cross']] as const){
          const start=performance.now();
          const response=await request.get(api+'/tenant-context/'+target,{headers});
          const status=response.status();
          const raw=await response.text();
          samples.push({tenant:session.tenant,case:kind,ms:performance.now()-start,status});
          if(kind==='own'){
            expect(status).toBe(200);
            expect(JSON.parse(raw)?.data?.empresaId).toBe(session.tenant);
          }else{
            expect([403,404]).toContain(status);
            // Authorization middleware can return an empty denial. A non-empty
            // response must still be valid JSON without tenant data.
            if(raw.trim()!=='') expect(JSON.parse(raw)?.data==null).toBe(true);
          }
          await response.dispose();
        }
      }
    }
    for(const [index,session] of sessions.entries()){
      const page=contexts[index]!.pages()[0]!;
      const mutations=observarMutaciones(page);
      for(const width of [320,390,768,1280,1440]){
        await page.setViewportSize({width,height:900});
        const start=performance.now();
        await page.goto('/plataforma/auditoria-tenancy-v5');
        await expect(page).toHaveURL(/\/login\?plataforma=denegado/);
        const recover=page.getByRole('button',{name:'Seleccionar mi empresa autorizada',exact:true});
        await expect(recover).toBeVisible();
        await expect(recover).toBeEnabled();
        samples.push({tenant:session.tenant,case:'denial-ui-'+width,ms:performance.now()-start,status:null});
        await expect(page.locator('section.tenancy-audit')).toHaveCount(0);
        let reached=false;
        for(let i=0;i<80;i++){
          await page.keyboard.press('Tab');
          if(await recover.evaluate(el=>el===document.activeElement)){
            reached=true;break;
          }
        }
        expect(reached,'recovery must be reachable by Tab').toBe(true);
        await expect(recover).toBeFocused();
        const geometry=await recover.evaluate(el=>{
          const r=el.getBoundingClientRect();
          const hit=document.elementFromPoint(r.left+r.width/2,r.top+r.height/2);
          return {focus:el.matches(':focus-visible'),visible:r.width>0&&r.height>0&&r.left>=-2&&r.right<=innerWidth+2&&r.top>=-2&&r.bottom<=innerHeight+2&&(hit===el||el.contains(hit)),overflow:Math.max(document.documentElement.scrollWidth,document.body.scrollWidth)-document.documentElement.clientWidth};
        });
        expect(geometry.focus).toBe(true);
        expect(geometry.visible).toBe(true);
        expect(geometry.overflow).toBeLessThanOrEqual(2);
        const contrast=await auditCssTextContrast(recover);
        expect(contrast.evaluados).toBeGreaterThan(0);
        expect(contrast.fallos).toEqual([]);
        expect(contrast.indeterminados).toEqual({});
        await page.screenshot({path:info.outputPath('denied-'+session.tenant+'-'+width+'.png'),fullPage:true});
      }
      expect(mutations).toEqual([]);
    }
  }finally{
    // Evidence contains only observed timings, status, synthetic tenant IDs;
    // no credentials, response bodies, user data or fabricated baselines.
    await info.attach('c1503-regression-observations',{body:JSON.stringify(samples),contentType:'application/json'});
    for(const context of contexts) await context.close();
  }
});
