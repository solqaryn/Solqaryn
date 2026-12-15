import { auditCssTextContrast } from './css-text-contrast';
import { expect, test, type APIRequestContext, type Page } from '@playwright/test';

// C15-04.M05.04 R2: navegador, JWT, API y MySQL reales SOLO en CI efimera.
// No usa page.route, interceptores ni localStorage con tokens fabricados.
const api = process.env['C1504_API_URL'];
const clave = process.env['C1504_TEST_PASSWORD'];
if (process.env['CI'] !== 'true' || api !== 'http://127.0.0.1:5005' || !clave) {
  throw new Error('Requiere CI isolada con API local y password efimero.');
}

// Inventario sincronizado con A0.66; una prueba por ruta, dos viewports.
const rutasContrastePlataforma = [
  '/plataforma/cobertura-v5',
  '/plataforma/flujo-v5',
  '/plataforma/auditoria-operativa-v5',
  '/plataforma/continuidad-operativa-v5',
  '/plataforma/mysql-cutover-readonly-v5',
  '/plataforma/placement-v5',
  '/plataforma/consola-global-v5',
  '/plataforma/auditoria-tenancy-v5',
  '/plataforma/gobierno-cambios-v5',
  '/plataforma/respuesta-incidentes-v5',
  '/plataforma/revision-amenazas-v5',
  '/plataforma/experiencia-visual-v5',
  '/plataforma/trazabilidad-cobertura-v5',
  '/plataforma/revision-arquitectura-v20',
  '/plataforma/eventos-outbox-v22',
  '/plataforma/catalogo-planes-v22',
  '/plataforma/enlaces-cobro-simulacion-v22',
  '/plataforma/observabilidad-v5',
  '/plataforma/mensajeria-multicanal-v19/estados',
  '/plataforma/mensajeria-multicanal-v19',
  '/plataforma/inventario-rutas-v19',
  '/plataforma/qa-global-v19',
  '/plataforma/capacidades-v19',
  '/plataforma/capacidades-estados-v19',
  '/plataforma/capacidades-branding-v19',
  '/plataforma/auditoria-ux-v5',
  '/plataforma'
] as const;

async function ingresar(page: Page, usuario: string): Promise<string> {
  await page.goto('/login');
  await page.getByRole('textbox', { name: 'Nombre de usuario' }).fill(usuario);
  await page.locator('input[formcontrolname="password"]').fill(clave!);
  const espera = page.waitForResponse(r => r.url() ===
    'http://localhost:5005/auth/login' && r.request().method() === 'POST');
  await page.getByRole('button', { name: /Ingresar al sistema/ }).click();
  const respuesta = await espera;
  expect(respuesta.status()).toBe(200);
  const data = await respuesta.json();
  const jwt: unknown = data?.data?.token;
  expect(typeof jwt).toBe('string');
  expect((jwt as string).split('.')).toHaveLength(3);
  return jwt as string;
}

// La respuesta de autenticacion precede al selector asincrono. El caso de lectura
// empieza solo cuando termina ese flujo legitimo, sin filtrar POST ni usar sleeps.
async function ingresarParaLectura(page: Page, usuario: 'c1504_platform_only' | 'c1504_admin_a' | 'c1504_admin_b'): Promise<string> {
  const jwt = await ingresar(page, usuario);
  if (usuario === 'c1504_platform_only') {
    await expect(page.getByText('No tienes membresías empresariales activas disponibles.', { exact: true }))
      .toBeVisible({ timeout: 30_000 });
  } else {
    await expect(page).not.toHaveURL(/\/login(?:\?|$)/, { timeout: 30_000 });
  }
  return jwt;
}

// Los casos A0.78/A0.79 prueban el guard con JWT real, NO el formulario de login.
 // Login HTTP contra API ASP.NET Core + MySQL 8.4 efimero: ninguna credencial o token simulado.
async function ingresarConJwtRealParaGuard(
  page: Page, request: APIRequestContext, usuario: string, sinPreferenciaEmpresa = false
): Promise<string> {
  const respuesta = await request.post(api + '/auth/login', {
    data: { nombreUsuario: usuario, password: clave! }
  });
  expect(respuesta.status(), 'POST /auth/login real para ' + usuario).toBe(200);
  const cuerpo = await respuesta.json();
  expect(cuerpo?.success, 'Autenticacion backend real debe aprobar').toBe(true);
  const sesion = cuerpo?.data;
  expect(typeof sesion?.token, 'JWT real firmado por backend').toBe('string');
  expect(sesion.token.split('.'), 'JWT en tres segmentos').toHaveLength(3);
  expect(sesion.nombreUsuario).toBe(usuario);
  expect(typeof sesion.rol).toBe('string');
  expect(typeof sesion.expiraEn).toBe('string');

  // Equivale al estado persistido por AuthService.aplicarSesion. El JWT proviene
  // del endpoint real (no esta inventado): guard y HTTP lo revalidan al navegar.
  await page.addInitScript(({ token, nombreUsuario, nombreCompleto, rol, expiraEn, empresaId, sinPreferenciaEmpresa }) => {
    localStorage.setItem('solqaryn_token', token);
    localStorage.setItem('solqaryn_user', nombreUsuario);
    localStorage.setItem('solqaryn_nombre_completo', nombreCompleto);
    localStorage.setItem('solqaryn_rol', rol);
    localStorage.setItem('solqaryn_expira_en', expiraEn);
    if (sinPreferenciaEmpresa) {
      localStorage.removeItem('solqaryn_empresa_solicitada_id');
    } else {
      localStorage.setItem('solqaryn_empresa_solicitada_id', empresaId);
    }
  }, {
    token: sesion.token as string,
    nombreUsuario: sesion.nombreUsuario as string,
    nombreCompleto: String(sesion.nombreCompleto ?? ''),
    rol: sesion.rol as string,
    expiraEn: sesion.expiraEn as string,
    empresaId: usuario === 'c1504_admin_b' ? '2' : '1',
    sinPreferenciaEmpresa
  });
  return sesion.token as string;
}

// Observadores nativos de Chromium; ventana local hasta vista lista, antes del input.
// No es CWV de campo ni una certificacion de hardware movil.
async function medirCargaLocal(page: Page) {
  return page.evaluate(async () => {
    const supported = PerformanceObserver.supportedEntryTypes;
    if (!supported.includes('largest-contentful-paint') || !supported.includes('layout-shift')) {
      throw Error('Chromium no expone LCP/CLS; no sustituir por ceros');
    }
    type Shift = PerformanceEntry & { value: number; hadRecentInput: boolean };
    let lcpMs: number | null = null;
    const shifts: Shift[] = [];
    let notifyLcp: (() => void) | undefined;
    let timer: number | undefined;
    const collectLcp = (entries: PerformanceEntry[]) => {
      for (const entry of entries) lcpMs = Math.max(lcpMs ?? 0, entry.startTime);
      if (lcpMs !== null) notifyLcp?.();
    };
    const collectShifts = (entries: PerformanceEntry[]) => {
      for (const entry of entries) shifts.push(entry as Shift);
    };
    const lcpObserver = new PerformanceObserver(list => collectLcp(list.getEntries()));
    const clsObserver = new PerformanceObserver(list => collectShifts(list.getEntries()));
    try {
      lcpObserver.observe({ type: 'largest-contentful-paint', buffered: true });
      clsObserver.observe({ type: 'layout-shift', buffered: true });
      await document.fonts.ready;
      await new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
      collectLcp(lcpObserver.takeRecords());
      if (lcpMs === null) {
        await new Promise<void>(resolve => {
          notifyLcp = resolve;
          timer = window.setTimeout(resolve, 3000);
        });
      }
      collectLcp(lcpObserver.takeRecords());
      collectShifts(clsObserver.takeRecords());
      let cls = 0, sessionValue = 0, sessionStart = -Infinity, previous = -Infinity;
      for (const entry of shifts.sort((a, b) => a.startTime - b.startTime)) {
        if (entry.hadRecentInput) continue;
        if (entry.startTime - previous >= 1000 || entry.startTime - sessionStart >= 5000) {
          sessionStart = entry.startTime;
          sessionValue = 0;
        }
        sessionValue += entry.value;
        previous = entry.startTime;
        cls = Math.max(cls, sessionValue);
      }
      const nav = performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming | undefined;
      const paint = performance.getEntriesByType('paint').find(entry => entry.name === 'first-contentful-paint');
      return {
        ttfbMs: nav ? nav.responseStart - nav.requestStart : null,
        fcpMs: paint ? paint.startTime : null,
        lcpMs, cls,
        layoutShiftCount: shifts.filter(entry => !entry.hadRecentInput).length,
        sampleUntilMs: performance.now(),
        scope: 'laboratorio-local-hasta-vista-lista-antes-de-interaccion'
      };
    } finally {
      if (timer !== undefined) window.clearTimeout(timer);
      lcpObserver.disconnect();
      clsObserver.disconnect();
    }
  });
}

function verificarCargaLocal(metrics: Awaited<ReturnType<typeof medirCargaLocal>>) {
  expect(metrics.ttfbMs).not.toBeNull();
  expect(Number.isFinite(metrics.ttfbMs)).toBe(true);
  expect(metrics.ttfbMs!).toBeGreaterThanOrEqual(0);
  expect(metrics.fcpMs).not.toBeNull();
  expect(Number.isFinite(metrics.fcpMs)).toBe(true);
  expect(metrics.fcpMs!).toBeGreaterThan(0);
  expect(metrics.lcpMs).not.toBeNull();
  expect(Number.isFinite(metrics.lcpMs)).toBe(true);
  expect(metrics.lcpMs!).toBeGreaterThan(0);
  expect(Number.isFinite(metrics.cls)).toBe(true);
  expect(metrics.cls).toBeGreaterThanOrEqual(0);
  expect(metrics.sampleUntilMs).toBeGreaterThanOrEqual(metrics.lcpMs!);
}

test.describe('C15 UX R2 - JWT firmado en MySQL 8.4 descartable', () => {
  test.describe.configure({ retries: 0 });

  test('contraste CSS: capas planas alfa, texto alfa y fondo no determinable', async ({ page }) => {
    // Control instrumental separado: no reemplaza las rutas de la aplicación.
    await page.setContent(`<main style="background:rgb(255,255,255);color:rgb(0,0,0);font:16px Arial">
      <p style="background:rgba(0,0,0,.1)"><span style="background:rgba(255,255,255,.5)">positivo</span></p>
      <p style="color:rgba(0,0,0,.5)">negativo</p>
      <p style="background:linear-gradient(white,black)"><span style="background:rgba(255,255,255,.5)">indeterminado</span></p>
      <p style="opacity:.8">opacidad agrupada</p>
    </main>`);
    const resultado = await auditCssTextContrast(page.getByRole('main'));
    expect(resultado.total).toBe(4);
    expect(resultado.evaluados).toBe(2);
    expect(resultado.compuestos).toBe(2);
    expect(resultado.fallos).toHaveLength(1);
    expect(resultado.fallos[0]).toMatchObject({ ordinal: 2, minimo: 4.5 });
    expect(resultado.fallos[0]!.ratio).toBeCloseTo(3.9767, 3);
    expect(resultado.indeterminados).toEqual({ imagen_o_gradiente: 1, composicion: 1 });
  });

  test('rol global ingresa a auditoria UX privada responsive', async ({ page }) => {
    await ingresar(page, 'c1504_platform_only');
    for (const width of [375, 1280]) {
      await page.setViewportSize({ width, height: 840 });
      const sesion = page.waitForResponse(r =>
        r.url().includes('/plataforma/sesion') && r.request().method() === 'GET');
      const documento = await page.goto('/plataforma/auditoria-ux-v5');
      expect(documento?.status()).toBe(200);
      expect((await sesion).status()).toBe(200);
      await expect(page).toHaveURL(/\/plataforma\/auditoria-ux-v5$/);
      await expect(page.locator('[data-testid="ux-audit-v19"]')).toBeVisible();
      await expect(page.locator('[data-testid="ux-surface"][data-state="NO_MEDIDO"]')).toHaveCount(5);
      await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1);
      const ancho = await page.evaluate(() => document.documentElement.scrollWidth);
      expect(ancho).toBeLessThanOrEqual(width + 1);
    }
  });

  test('rol empresarial sin autoridad global: 403 y cero datos privados', async ({ page }) => {
    await ingresar(page, 'c1504_admin_a');
    const sesion = page.waitForResponse(r =>
      r.url().includes('/plataforma/sesion') && r.request().method() === 'GET');
    await page.goto('/plataforma/auditoria-ux-v5');
    expect((await sesion).status()).toBe(403);
    await expect(page).toHaveURL(/\/login\?plataforma=denegado/);
    await expect(page.locator('[data-testid="ux-audit-v19"]')).toHaveCount(0);
    await expect(page.locator('[data-testid="ux-surface"]')).toHaveCount(0);
  });

  test('miembro A autorizado, B denegado al navegar detalle dinamico', async ({ page, request }) => {
    const jwt = await ingresar(page, 'c1504_admin_a');
    const headers = { Authorization: 'Bearer ' + jwt };
    const propia = await request.get(api + '/tenant-context/1', { headers });
    expect(propia.status()).toBe(200);
    expect((await propia.json())?.data?.empresaId).toBe(1);
    const ajena = await request.get(api + '/tenant-context/2', { headers });
    expect([403, 404]).toContain(ajena.status());

    await page.evaluate(() => localStorage.setItem('solqaryn_empresa_solicitada_id', '1'));
    const tenantA = page.waitForResponse(r =>
      r.url().includes('/tenant-context/1') && r.request().method() === 'GET');
    await page.goto('/perfil');
    expect((await tenantA).status()).toBe(200);
    await expect(page.getByRole('heading', { name: 'Mi perfil' })).toBeVisible();

    await page.evaluate(() => localStorage.setItem('solqaryn_empresa_solicitada_id', '2'));
    const tenantB = page.waitForResponse(r =>
      r.url().includes('/tenant-context/2') && r.request().method() === 'GET');
    await page.goto('/productos/999999/editar');
    expect([403, 404]).toContain((await tenantB).status());
    await expect(page).toHaveURL(/\/login(?:\?|$)/);
    await expect(page.getByRole('heading', { name: 'Mi perfil' })).toHaveCount(0);
  });

  test('JWT firmado con firma alterada pierde sesion y pantalla privada', async ({ page, request }) => {
    const jwt = await ingresar(page, 'c1504_platform_only');
    const valido = await request.get(api + '/plataforma/sesion', {
      headers: { Authorization: 'Bearer ' + jwt }
    });
    expect(valido.status()).toBe(200);
    const partes = jwt.split('.');
    const firma = partes[2];
    const firmaMal = (firma[0] === 'A' ? 'B' : 'A') + firma.slice(1);
    const adulterado = [partes[0], partes[1], firmaMal].join('.');
    const invalido = await request.get(api + '/plataforma/sesion', {
      headers: { Authorization: 'Bearer ' + adulterado }
    });
    expect([401, 403]).toContain(invalido.status());
    await page.evaluate(token => localStorage.setItem('solqaryn_token', token), adulterado);
    await page.goto('/plataforma/auditoria-ux-v5');
    await expect(page).toHaveURL(/\/login(?:\?|$)/);
    await expect(page.locator('[data-testid="ux-audit-v19"]')).toHaveCount(0);
  });
  test('WCAG puntual: foco, contraste y rendimiento local UX autenticada 320-1280', async ({ page }) => {
    await ingresar(page, 'c1504_platform_only');
    for (const width of [320, 375, 768, 1280]) {
      await page.setViewportSize({ width, height: 840 });
      await page.goto('/plataforma/auditoria-ux-v5', { waitUntil: 'load' });
      const enlace = page.getByRole('link', { name: 'Volver a administración global' });
      await expect(enlace).toBeVisible();
      const metrics = await medirCargaLocal(page);
      verificarCargaLocal(metrics);
      let focused = false;
      for (let i = 0; i < 32; i++) {
        await page.keyboard.press('Tab');
        focused = await enlace.evaluate(el => el === document.activeElement);
        if (focused) break;
      }
      expect(focused, 'Tab real alcanza enlace de regreso').toBe(true);
      const outline = await enlace.evaluate(el => parseFloat(getComputedStyle(el).outlineWidth));
      expect(outline).toBeGreaterThan(0);
      const contraste = await page.locator('.ux-surface').first().evaluate(el => {
        const fg = getComputedStyle(el.querySelector('h3')!).color;
        const bg = getComputedStyle(el).backgroundColor;
        const luminancia = (color: string) => {
          const match = color.match(/^rgba?\(\s*(\d+),\s*(\d+),\s*(\d+)/);
          if (!match) throw Error('Color no RGB: ' + color);
          const [r, g, b] = match.slice(1, 4).map(Number).map(v => {
            const n = v / 255;
            return n <= .04045 ? n / 12.92 : ((n + .055) / 1.055) ** 2.4;
          });
          return .2126 * r + .7152 * g + .0722 * b;
        };
        const a = luminancia(fg), b = luminancia(bg);
        return (Math.max(a, b) + .05) / (Math.min(a, b) + .05);
      });
      expect(contraste).toBeGreaterThanOrEqual(4.5);
      console.log('C15_AUTH_UX_LOCAL_SAMPLE ' + JSON.stringify({ width, contraste, ...metrics }));
      // Estas muestras localhost no equivalen a CWV RUM ni auditoria WCAG global.
    }
  });



  for (const ruta of [...rutasContrastePlataforma, '/conoce-solqaryn', '/login']) {
  test('C15 contraste de texto medible: ' + ruta + ', movil y escritorio', async ({ page, request }, testInfo) => {
    test.setTimeout(180_000);
    const publica = ruta === '/conoce-solqaryn' || ruta === '/login';
    if (!publica) {
      const jwt = await ingresarParaLectura(page, 'c1504_platform_only');
      const probe = await request.get(api + '/plataforma/sesion', {
        headers: { Authorization: 'Bearer ' + jwt }
      });
      expect(probe.status()).toBe(200);
    }
    const mutaciones: string[] = [];
    page.on('request', req => {
      if (req.url().includes('localhost:5005') && /^(POST|PUT|PATCH|DELETE)$/.test(req.method())) {
        mutaciones.push(req.method() + ' ' + new URL(req.url()).pathname);
      }
    });
      for (const width of [320, 1280]) {
        await page.setViewportSize({ width, height: 840 });
        const sesion = publica ? null : page.waitForResponse(r =>
          r.url().includes('/plataforma/sesion') && r.request().method() === 'GET');
        const respuesta = await page.goto(ruta);
        expect(respuesta?.status()).toBe(200);
        if (sesion) expect((await sesion).status()).toBe(200);
        await expect(page).toHaveURL(url => url.pathname === ruta);
        const main = page.getByRole('main');
        await expect(main).toHaveCount(1);
        if (ruta === '/login') {
          await expect(main.getByRole('heading', { name: 'Iniciar sesión', exact: true })).toBeVisible();
          await expect(main.getByRole('textbox', { name: 'Nombre de usuario' })).toBeVisible();
          await expect(main.locator('input[formcontrolname="password"]')).toBeVisible();
        } else {
          await expect(main.getByRole('heading', { level: 1 }).first()).toBeVisible();
        }
        if (publica) {
          expect(await page.evaluate(() => Boolean(localStorage.getItem('solqaryn_token')))).toBe(false);
        }
        expect.soft(await page.evaluate(() => document.documentElement.scrollWidth),
          'Sin desborde horizontal: ' + ruta + ' ' + width).toBeLessThanOrEqual(width + 1);
        const metrics = await medirCargaLocal(page);
        verificarCargaLocal(metrics);
        await page.evaluate(() => document.fonts.ready);
        const evidencia = await auditCssTextContrast(main);
        // Los fondos complejos, iconos, imagenes, solapamientos, estados no visitados
        // y otros criterios WCAG no se certifican por esta medicion de colores CSS.
        const id = ruta.split('/').pop() + '-' + width;
        await testInfo.attach('rendimiento-' + id, {
          body: JSON.stringify({ ruta, width, ...metrics }), contentType: 'application/json'
        });
        console.log((publica ? 'C15_PUBLIC_UX_LOCAL_SAMPLE ' : 'C15_AUTH_UX_LOCAL_SAMPLE ') +
          JSON.stringify({ ruta, width, ...metrics }));
        await testInfo.attach('contraste-' + id, {
          body: JSON.stringify({ ruta, width, ...evidencia }), contentType: 'application/json'
        });
        expect(evidencia.controlPositivo).toBeCloseTo(21, 8);
        expect(evidencia.controlNegativo).toBeLessThan(4.5);
        expect.soft(evidencia.evaluados, 'muestra no vacia: ' + id).toBeGreaterThan(0);
        expect.soft(evidencia.fallos, 'contraste CSS medible: ' + id).toEqual([]);
        // Muestra de teclado en la misma matriz real, sin activar acciones ni
        // forzar foco. No equivale a auditar todos los controles de cada ruta.
        let pasos = 0;
        let objetivo = await main.evaluate(root => {
          const activo = document.activeElement;
          return activo instanceof HTMLElement && activo !== root &&
            root.contains(activo) && activo.tabIndex >= 0;
        });
        while (!objetivo && pasos < 120) {
          await page.keyboard.press('Tab');
          pasos++;
          objetivo = await main.evaluate(root => {
            const activo = document.activeElement;
            return activo instanceof HTMLElement && activo !== root &&
              root.contains(activo) && activo.tabIndex >= 0;
          });
        }
        expect(objetivo, 'Teclado alcanza un control del contenido: ' + id).toBe(true);
        const control = await page.evaluateHandle(() => document.activeElement);
        try {
          const foco = await main.evaluate(root => {
            const el = document.activeElement as HTMLElement;
            const rect = el.getBoundingClientRect();
            const css = getComputedStyle(el);
            const x0 = Math.max(0, rect.left), x1 = Math.min(innerWidth, rect.right);
            const y0 = Math.max(0, rect.top), y1 = Math.min(innerHeight, rect.bottom);
            const visible = x1 > x0 && y1 > y0 && [0.25, 0.5, 0.75].some(x =>
              [0.25, 0.5, 0.75].some(y => {
                const hit = document.elementFromPoint(x0 + (x1 - x0) * x, y0 + (y1 - y0) * y);
                return hit === el || (hit !== null && el.contains(hit));
              }));
            return { dentro: root.contains(el), tag: el.tagName, visible,
              focusVisible: el.matches(':focus-visible'),
              outline: css.outlineStyle, outlineWidth: css.outlineWidth,
              boxShadow: css.boxShadow };
          });
          await testInfo.attach('teclado-' + id, {
            body: JSON.stringify({ ruta, width, pasos, ...foco }), contentType: 'application/json'
          });
          expect(foco.dentro, 'Foco dentro de main: ' + id).toBe(true);
          expect(foco.visible, 'Control enfocado no totalmente oculto: ' + id).toBe(true);
          expect(foco.focusVisible, 'Modalidad de teclado real: ' + id).toBe(true);
          await page.keyboard.press('Tab');
          await page.keyboard.press('Shift+Tab');
          expect(await control.evaluate(el => document.activeElement === el),
            'Retroceso de teclado al mismo control: ' + id).toBe(true);
        } finally {
          await control.dispose();
        }
      }
    expect(mutaciones).toEqual([]);
  });
  }

  test('A0.26 - LCP y CLS reales de UX privada JWT en cuatro anchos', async ({ page }) => {
    // Observer antes de cada navegacion: nunca rellenar un metric ausente con cero.
    await page.addInitScript(() => {
      const state = {
        lcpMs: null as number | null,
        cls: 0,
        lcpSupported: PerformanceObserver.supportedEntryTypes.includes('largest-contentful-paint'),
        clsSupported: PerformanceObserver.supportedEntryTypes.includes('layout-shift')
      };
      (window as Window & { __c1504Vitals?: typeof state }).__c1504Vitals = state;
      if (state.lcpSupported) {
        new PerformanceObserver(list => {
          for (const entry of list.getEntries()) {
            state.lcpMs = Math.round(entry.startTime * 100) / 100;
          }
        }).observe({ type: 'largest-contentful-paint', buffered: true });
      }
      if (state.clsSupported) {
        new PerformanceObserver(list => {
          for (const entry of list.getEntries()) {
            const shift = entry as PerformanceEntry & { value: number; hadRecentInput: boolean };
            if (!shift.hadRecentInput) state.cls += shift.value;
          }
        }).observe({ type: 'layout-shift', buffered: true });
      }
    });
    await ingresar(page, 'c1504_platform_only');
    for (const width of [320, 375, 768, 1280]) {
      await page.setViewportSize({ width, height: 840 });
      await page.goto('/plataforma/auditoria-ux-v5', { waitUntil: 'load' });
      await expect(page.locator('[data-testid="ux-audit-v19"]')).toBeVisible();
      await page.waitForTimeout(800);
      const vitals = await page.evaluate(() =>
        (window as Window & { __c1504Vitals?: {
          lcpMs: number | null; cls: number; lcpSupported: boolean; clsSupported: boolean
        } }).__c1504Vitals
      );
      expect(vitals?.lcpSupported, 'LCP soportado por Chromium').toBe(true);
      expect(vitals?.clsSupported, 'CLS soportado por Chromium').toBe(true);
      expect(vitals?.lcpMs, 'LCP ausente no equivale a PASS').not.toBeNull();
      expect(vitals!.lcpMs).toBeGreaterThan(0);
      expect(vitals!.lcpMs).toBeLessThan(10000);
      expect(vitals!.cls, 'CLS de carga sin desplazamientos inesperados').toBeLessThanOrEqual(0.1);
      console.log('C15_AUTH_UX_REAL_LCP_CLS ' + JSON.stringify({ width, ...vitals }));
    }
    // localhost CI es una muestra diagnostica, no Core Web Vitals de produccion.
  });

  test('A0.27 - credenciales erradas rechazan JWT y no revelan UX privada', async ({ page }) => {
    // Integracion sin mocks: POST real a la API efimera respaldada por MySQL CI.
    await page.goto('/login');
    await page.getByRole('textbox', { name: 'Nombre de usuario' }).fill('c1504_admin_a');
    await page.locator('input[formcontrolname="password"]').fill(clave! + '-incorrecta');
    const respuestaPendiente = page.waitForResponse(r =>
      r.url() === 'http://localhost:5005/auth/login' && r.request().method() === 'POST');
    await page.getByRole('button', { name: /Ingresar al sistema/ }).click();
    const respuesta = await respuestaPendiente;
    expect(respuesta.status(), 'El backend debe rechazar contraseña incorrecta').toBe(401);
    await expect(page.getByRole('alert')).toBeVisible();
    await expect(page.locator('[data-testid="ux-audit-v19"]')).toHaveCount(0);
    expect(await page.evaluate(() => localStorage.getItem('solqaryn_token'))).toBeNull();
    await page.goto('/plataforma/auditoria-ux-v5');
    await expect(page).toHaveURL(/\/login(?:[?#]|$)/);
    await expect(page.locator('[data-testid="ux-surface"]')).toHaveCount(0);
    // No confundir error visible y ausencia de token con revocacion global de sesiones.
  });

  test('A0.28 - continuidad de plataforma con JWT real y responsive 320/1280', async ({ page }) => {
    await ingresar(page, 'c1504_platform_only');
    for (const width of [320, 1280]) {
      await page.setViewportSize({ width, height: 840 });
      const sesion = page.waitForResponse(r =>
        r.url().includes('/plataforma/sesion') && r.request().method() === 'GET');
      await page.goto('/plataforma/continuidad-operativa-v5');
      expect((await sesion).status()).toBe(200);
      await expect(page).toHaveURL(/\/plataforma\/continuidad-operativa-v5$/);
      await expect(page.getByRole('heading', { level: 1, name: 'Controles de recuperación y aislamiento' })).toBeVisible();
      await expect(page.getByRole('region', { name: 'Límites de autoridad' })).toBeVisible();
      await expect(page.getByRole('link', { name: 'Regresar a plataforma' })).toBeVisible();
      const ancho = await page.evaluate(() => document.documentElement.scrollWidth);
      expect(ancho, 'No debe desbordar horizontalmente').toBeLessThanOrEqual(width + 1);
    }
  });

  test('A0.29 - rol empresarial recibe 403 y no ve continuidad de plataforma', async ({ page }) => {
    await ingresar(page, 'c1504_admin_a');
    const sesion = page.waitForResponse(r =>
      r.url().includes('/plataforma/sesion') && r.request().method() === 'GET');
    await page.goto('/plataforma/continuidad-operativa-v5');
    expect((await sesion).status()).toBe(403);
    await expect(page).toHaveURL(/\/login\?plataforma=denegado/);
    await expect(page.getByRole('heading', { name: 'Controles de recuperación y aislamiento' })).toHaveCount(0);
    await expect(page.getByRole('region', { name: 'Límites de autoridad' })).toHaveCount(0);
    // Backend y guard reales; ninguna respuesta interceptada.
  });


  test('A0.30 - revalidacion de continuidad con JWT firmado y sin mutaciones', async ({ page }) => {
    await ingresar(page, 'c1504_platform_only');
    for (const width of [320, 1280]) {
      await page.setViewportSize({ width, height: 840 });
      await page.goto('/plataforma/continuidad-operativa-v5');
      const boton = page.getByRole('button', { name: 'Revalidar sesión de continuidad' });
      const guia = page.getByRole('region', { name: 'Límites de autoridad' });
      await expect(boton).toBeEnabled();
      await expect(guia).toBeVisible();
      const sesion = page.waitForResponse(r =>
        r.url().includes('/plataforma/sesion') && r.request().method() === 'GET');
      await boton.click();
      const respuesta = await sesion;
      expect(respuesta.status(), 'Revalidacion debe consultar backend autentico').toBe(200);
      await expect(page.locator('section[aria-label="Estado de acceso"]').getByRole('status'))
        .toContainText('Sesión revalidada. Solo consulta documental.');
      await expect(guia).toBeVisible();
      await expect(page.locator('.controles li')).toHaveCount(4);
      await expect(boton).toBeEnabled();
      const ancho = await page.evaluate(() => document.documentElement.scrollWidth);
      expect(ancho).toBeLessThanOrEqual(width + 1);
    }
    // Flujo GET autentico en CI; no acredita revocacion ni WCAG global.
  });

  test('A0.31 - teclado real activa revalidacion JWT sin HTTP mutante', async ({ page }) => {
    await ingresarParaLectura(page, 'c1504_platform_only');
    for (const width of [320, 1280]) {
      await page.setViewportSize({ width, height: 840 });
      await page.goto('/plataforma/continuidad-operativa-v5');
      const boton = page.getByRole('button', { name: 'Revalidar sesión de continuidad' });
      await expect(boton).toBeVisible();
      await expect(boton).toBeEnabled();

      // La navegacion comienza con Tab real: no se llama .focus() ni .click().
      let alcanzado = false;
      for (let i = 0; i < 64; i++) {
        await page.keyboard.press('Tab');
        alcanzado = await boton.evaluate(el => el === document.activeElement);
        if (alcanzado) break;
      }
      expect(alcanzado, 'El boton de revalidacion debe ser alcanzable con Tab').toBe(true);

      const mutaciones: string[] = [];
      page.on('request', req => {
        if (['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method())) {
          mutaciones.push(req.method() + ' ' + new URL(req.url()).pathname);
        }
      });
      const sesion = page.waitForResponse(r =>
        r.url().includes('/plataforma/sesion') && r.request().method() === 'GET');
      await page.keyboard.press('Enter');
      expect((await sesion).status(), 'Revalidacion accesible consulta GET real').toBe(200);
      await expect(page.locator('section[aria-label="Estado de acceso"]').getByRole('status'))
        .toContainText('Sesión revalidada. Solo consulta documental.');
      expect(mutaciones, 'La revalidacion no debe enviar solicitudes mutantes').toEqual([]);
      expect(await page.evaluate(() => document.documentElement.scrollWidth))
        .toBeLessThanOrEqual(width + 1);
    }
    // Verifica interaccion puntual teclado/API, no acredita WCAG ni RUM global.
  });


  test('A0.32 - recarga sin token revierte UX privada al login y API rechaza anonimato', async ({ page, request }) => {
    for (const width of [320, 1280]) {
      await page.setViewportSize({ width, height: 840 });
      await ingresar(page, 'c1504_platform_only');
      await page.goto('/plataforma/continuidad-operativa-v5');
      await expect(page.getByRole('heading', {
        name: 'Controles de recuperación y aislamiento'
      })).toBeVisible();

      // Simular perdida de la credencial persistida sin simular HTTP ni falsificar JWT.
      // La recarga reinicializa AuthService desde almacenamiento real del navegador.
      await page.evaluate(() => {
        localStorage.removeItem('solqaryn_token');
        localStorage.removeItem('solqaryn_expira_en');
      });
      await page.reload();
      await expect(page).toHaveURL(/\/login(?:[?#]|$)/);
      await expect(page.getByRole('heading', {
        name: 'Controles de recuperación y aislamiento'
      })).toHaveCount(0);
      await expect(page.getByRole('region', { name: 'Límites de autoridad' })).toHaveCount(0);
      expect(await page.evaluate(() => localStorage.getItem('solqaryn_token'))).toBeNull();
      expect(await page.evaluate(() => document.documentElement.scrollWidth))
        .toBeLessThanOrEqual(width + 1);
    }

    const sinBearer = await request.get(api + '/plataforma/sesion');
    expect(sinBearer.status(), 'API real debe denegar peticion sin JWT').toBe(401);
    // No demuestra revocacion de tokens ya emitidos ni cumplimiento WCAG global.
  });


  test('A0.33 - tres guias de plataforma autorizadas, responsive y lectura real', async ({ page }) => {
    const rutas = [
      { path: '/plataforma/observabilidad-v5', heading: 'Diagnóstico y señales seguras' },
      { path: '/plataforma/auditoria-tenancy-v5', heading: 'Fronteras de aislamiento y evidencia' },
      { path: '/plataforma/respuesta-incidentes-v5', heading: 'Respuesta, revocación y recuperación segura' }
    ];
    await ingresarParaLectura(page, 'c1504_platform_only');
    const mutaciones: string[] = [];
    page.on('request', req => {
      if (['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method())) {
        mutaciones.push(req.method() + ' ' + new URL(req.url()).pathname);
      }
    });
    for (const width of [320, 1280]) {
      await page.setViewportSize({ width, height: 840 });
      for (const ruta of rutas) {
        const sesion = page.waitForResponse(r =>
          r.url().includes('/plataforma/sesion') && r.request().method() === 'GET');
        const documento = await page.goto(ruta.path);
        expect(documento?.status()).toBe(200);
        expect((await sesion).status(), 'Autorizacion real del backend').toBe(200);
        expect(new URL(page.url()).pathname).toBe(ruta.path);
        await expect(page.getByRole('heading', { level: 1, name: ruta.heading })).toBeVisible();
        await expect(page.locator('main#main-content')).toBeVisible();
        await expect(page.getByRole('main'), 'Un solo landmark principal por pagina').toHaveCount(1);
        expect(await page.evaluate(() => document.documentElement.scrollWidth))
          .toBeLessThanOrEqual(width + 1);
      }
    }
    expect(mutaciones, 'Visitar guias de solo lectura no debe mutar datos').toEqual([]);
    // Muestra de tres superficies, no cobertura WCAG ni produccion global.
  });

  // Cada ruta tiene contexto de navegador aislado y credencial JWT real nueva.
  // Evita que el estado de redireccion de una ruta afecte el login de la siguiente.
  for (const ruta of [
    { path: '/plataforma/observabilidad-v5', heading: 'Diagnóstico y señales seguras', panel: '.observability-guide' },
    { path: '/plataforma/auditoria-tenancy-v5', heading: 'Fronteras de aislamiento y evidencia', panel: '.tenancy-audit' },
    { path: '/plataforma/respuesta-incidentes-v5', heading: 'Respuesta, revocación y recuperación segura', panel: '.incident-guide' }
  ]) {
    test(`A0.34 - empresa A denegada en ${ruta.path}`, async ({ page }) => {
      await ingresar(page, 'c1504_admin_a');
      const sesion = page.waitForResponse(r =>
        r.url().includes('/plataforma/sesion') && r.request().method() === 'GET');
      await page.goto(ruta.path);
      expect((await sesion).status(), 'Backend debe negar autoridad global').toBe(403);
      await expect(page).toHaveURL(/\/login\?plataforma=denegado/);
      await expect(page.getByRole('heading', { level: 1, name: ruta.heading })).toHaveCount(0);
      await expect(page.locator(ruta.panel), 'No filtrar el contenido de la guia').toHaveCount(0);
    });
  }
  // A0.34 son tres pruebas aisladas de API real; no sustituye auditoria tenant B por modulo.

  test('A0.35 - teclado, foco visible y revalidacion JWT en tres guias privadas', async ({ page }) => {
    const rutas = [
      { path: '/plataforma/observabilidad-v5', accion: 'Revalidar acceso de observabilidad' },
      { path: '/plataforma/auditoria-tenancy-v5', accion: 'Revalidar sesión de auditoría de tenancy' },
      { path: '/plataforma/respuesta-incidentes-v5', accion: 'Revalidar sesión de plataforma' }
    ];
    await ingresarParaLectura(page, 'c1504_platform_only');
    const mutaciones: string[] = [];
    page.on('request', req => {
      if (['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method())) {
        mutaciones.push(req.method() + ' ' + new URL(req.url()).pathname);
      }
    });
    for (const width of [320, 1280]) {
      await page.setViewportSize({ width, height: 840 });
      for (const ruta of rutas) {
        const documento = await page.goto(ruta.path);
        expect(documento?.status()).toBe(200);
        expect(new URL(page.url()).pathname, 'Ruta privada debe conservar URL autorizada').toBe(ruta.path);
        const boton = page.getByRole('button', { name: ruta.accion, exact: true });
        await expect(boton).toBeVisible();
        await expect(boton).toBeEnabled();
        let foco = false;
        for (let paso = 0; paso < 96; paso++) {
          await page.keyboard.press('Tab');
          foco = await boton.evaluate(el => el === document.activeElement);
          if (foco) break;
        }
        expect(foco, 'Tab real debe alcanzar el control en ' + ruta.path).toBe(true);
        const estilo = await boton.evaluate(el => {
          const s = getComputedStyle(el);
          return { ancho: parseFloat(s.outlineWidth), tipo: s.outlineStyle };
        });
        expect(estilo.ancho, 'Foco visible de al menos 2px').toBeGreaterThanOrEqual(2);
        expect(estilo.tipo).not.toBe('none');
        const respuesta = page.waitForResponse(r =>
          r.url().includes('/plataforma/sesion') && r.request().method() === 'GET');
        await page.keyboard.press('Enter');
        expect((await respuesta).status(), 'Revalidacion JWT backend real').toBe(200);
        expect(new URL(page.url()).pathname).toBe(ruta.path);
        expect(await page.evaluate(() => document.documentElement.scrollWidth))
          .toBeLessThanOrEqual(width + 1);
      }
    }
    expect(mutaciones, 'La navegacion y revalidacion son solo lectura').toEqual([]);
    // Muestra R2 en CI descartable; no certifica WCAG ni rendimiento global.
  });

  test('A0.36 - JWT empresa B solo permite tenant B y deniega UX global', async ({ page, request }) => {
    // Identidad empresarial B persistida unicamente en MySQL 8.4 efimero de CI.
    const jwt = await ingresar(page, 'c1504_admin_b');
    const headers = { Authorization: 'Bearer ' + jwt };
    const propia = await request.get(api + '/tenant-context/2', { headers });
    expect(propia.status(), 'B consulta B con JWT real').toBe(200);
    expect((await propia.json())?.data?.empresaId).toBe(2);
    const ajena = await request.get(api + '/tenant-context/1', { headers });
    expect([403, 404], 'B no puede leer datos de A').toContain(ajena.status());

    await page.setViewportSize({ width: 320, height: 840 });
    const sesion = page.waitForResponse(r =>
      r.url().includes('/plataforma/sesion') && r.request().method() === 'GET');
    await page.goto('/plataforma/auditoria-ux-v5');
    expect((await sesion).status(), 'B no tiene permiso global').toBe(403);
    await expect(page).toHaveURL(/\/login\?plataforma=denegado/);
    await expect(page.locator('[data-testid="ux-audit-v19"]')).toHaveCount(0);
    await expect(page.locator('[data-testid="ux-surface"]')).toHaveCount(0);
    expect(await page.evaluate(() => document.documentElement.scrollWidth))
      .toBeLessThanOrEqual(321);
    // No afirmar certificacion WCAG o revocacion global con esta muestra.
  });


  // A0.37: tres superficies de plataforma y dos anchos, con una sesión JWT B nueva
  // por visita. API/tenants reales, sin interceptores ni permisos falsificados.
  for (const ruta of [
    { path: '/plataforma/observabilidad-v5', panel: '.observability-guide' },
    { path: '/plataforma/auditoria-tenancy-v5', panel: '.tenancy-audit' },
    { path: '/plataforma/respuesta-incidentes-v5', panel: '.incident-guide' }
  ]) {
    test('A0.37 - empresa B denegada en ' + ruta.path + ' en movil y escritorio', async ({ browser, request }) => {
      for (const width of [320, 1280]) {
        // Aislar cada ancho: el guard puede conservar JWT B tras el 403 y /login
        // redirige sesiones ya autenticadas; reusar page invalida el segundo login.
        const contexto = await browser.newContext({
          baseURL: 'http://127.0.0.1:4200',
          viewport: { width, height: 840 }
        });
        try {
          const page = await contexto.newPage();
          const jwt = await ingresar(page, 'c1504_admin_b');
          const headers = { Authorization: 'Bearer ' + jwt };
          const propia = await request.get(api + '/tenant-context/2', { headers });
          expect(propia.status(), 'Empresa B puede consultar B').toBe(200);
          expect((await propia.json())?.data?.empresaId).toBe(2);
          const ajena = await request.get(api + '/tenant-context/1', { headers });
          expect([403, 404], 'Empresa B no lee datos de A').toContain(ajena.status());
          const sesion = page.waitForResponse(r =>
            r.url().includes('/plataforma/sesion') && r.request().method() === 'GET');
          await page.goto(ruta.path);
          expect((await sesion).status(), 'API niega privilegios globales').toBe(403);
          await expect(page).toHaveURL(/\/login\?plataforma=denegado/);
          await expect(page.locator(ruta.panel), 'No filtrar panel privado').toHaveCount(0);
          expect(await page.evaluate(() => document.documentElement.scrollWidth))
            .toBeLessThanOrEqual(width + 1);
        } finally {
          await contexto.close();
        }
      }
    });
  }


  test('A0.38 - empresa B denegada en continuidad global con API real', async ({ browser, request }) => {
    // R2: JWT B emitido por API/MySQL efimero. Contexto aislado por viewport
    // para impedir la reutilizacion de sesiones tras una denegacion 403.
    for (const width of [320, 1280]) {
      const contexto = await browser.newContext({
        baseURL: 'http://127.0.0.1:4200',
        viewport: { width, height: 840 }
      });
      try {
        const page = await contexto.newPage();
        const jwt = await ingresarParaLectura(page, 'c1504_admin_b');
        const headers = { Authorization: 'Bearer ' + jwt };
        const propia = await request.get(api + '/tenant-context/2', { headers });
        expect(propia.status(), 'B solo accede a su empresa').toBe(200);
        expect((await propia.json())?.data?.empresaId).toBe(2);
        const ajena = await request.get(api + '/tenant-context/1', { headers });
        expect([403, 404], 'B no puede consultar A').toContain(ajena.status());
        const global = await request.get(api + '/plataforma/sesion', { headers });
        expect(global.status(), 'B no dispone del rol global').toBe(403);

        const mutantes: string[] = [];
        page.on('request', r => {
          if (['POST', 'PUT', 'PATCH', 'DELETE'].includes(r.method())) {
            mutantes.push(r.method() + ' ' + r.url());
          }
        });
        const sesion = page.waitForResponse(r =>
          r.url().includes('/plataforma/sesion') && r.request().method() === 'GET');
        await page.goto('/plataforma/continuidad-operativa-v5');
        expect((await sesion).status(), 'Guard con GET real rechaza B').toBe(403);
        await expect(page).toHaveURL(/\/login\?plataforma=denegado/);
        await expect(page.getByRole('heading', { name: 'Controles de recuperación y aislamiento' })).toHaveCount(0);
        await expect(page.getByRole('region', { name: 'Límites de autoridad' })).toHaveCount(0);
        await expect(page.getByRole('button', { name: 'Seleccionar mi empresa autorizada', exact: true })).toBeVisible();
        await expect(page.locator('app-tenant-selector')).toHaveCount(0);
        expect(mutantes, 'Una denegacion no modifica datos').toEqual([]);
        const ancho = await page.evaluate(() => document.documentElement.scrollWidth);
        expect(ancho, 'Pantalla denegada sin desbordamiento').toBeLessThanOrEqual(width + 1);
      } finally {
        await contexto.close();
      }
    }
    // Prueba de continuidad global especifica; no acredita WCAG o RUM de todo el ERP.
  });


  // A0.39: rutas globales adicionales no incluidas en las 22 pruebas previas.
  // JWT firmado y API/MySQL efimeros, sin page.route ni mocks HTTP.
  test('A0.39 - cobertura y flujo V5 solo para plataforma global en dos anchos', async ({ page }) => {
    await ingresarParaLectura(page, 'c1504_platform_only');
    const rutas = [
      { path: '/plataforma/cobertura-v5', heading: 'Cobertura V5 · trazabilidad' },
      { path: '/plataforma/flujo-v5', heading: 'Ciclo V5 · estados y controles' }
    ];
    const mutaciones: string[] = [];
    page.on('request', req => {
      if (['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method())) {
        mutaciones.push(req.method() + ' ' + new URL(req.url()).pathname);
      }
    });
    for (const width of [320, 1280]) {
      await page.setViewportSize({ width, height: 840 });
      for (const ruta of rutas) {
        const sesion = page.waitForResponse(r =>
          r.url().includes('/plataforma/sesion') && r.request().method() === 'GET');
        const respuesta = await page.goto(ruta.path);
        expect(respuesta?.status()).toBe(200);
        expect((await sesion).status(), 'API global con JWT firmado').toBe(200);
        await expect(page).toHaveURL(new RegExp(ruta.path.replaceAll('/', '\\/') + '$'));
        await expect(page.getByRole('heading', { level: 1, name: ruta.heading })).toBeVisible();
        await expect(page.getByRole('main'), 'Un unico landmark main').toHaveCount(1);
        await expect(page.locator('section.plataforma')).toBeVisible();
        if (ruta.path.endsWith('/flujo-v5')) {
          await expect(page.getByTestId('release-success')).toBeVisible();
          await expect(page.getByTestId('release-empty')).toHaveAttribute('data-evidence-state', 'vacio');
        } else {
          await expect(page.getByRole('button', { name: 'Alto contraste de cobertura' })).toBeVisible();
        }
        expect(await page.evaluate(() => document.documentElement.scrollWidth))
          .toBeLessThanOrEqual(width + 1);
      }
    }
    expect(mutaciones, 'La consulta V5 no puede crear efectos de escritura').toEqual([]);
  });

  test('A0.39 - empresa B no accede a cobertura ni flujo V5', async ({ browser, request }) => {
    for (const ruta of ['/plataforma/cobertura-v5', '/plataforma/flujo-v5']) {
      for (const width of [320, 1280]) {
        const contexto = await browser.newContext({
          baseURL: 'http://127.0.0.1:4200',
          viewport: { width, height: 840 }
        });
        try {
          const page = await contexto.newPage();
          const jwt = await ingresarParaLectura(page, 'c1504_admin_b');
          const directa = await request.get(api + '/plataforma/sesion', {
            headers: { Authorization: 'Bearer ' + jwt }
          });
          expect(directa.status(), 'La API debe negar el rol empresarial B').toBe(403);
          const mutaciones: string[] = [];
          page.on('request', req => {
            if (['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method())) {
              mutaciones.push(req.method() + ' ' + new URL(req.url()).pathname);
            }
          });
          const sesion = page.waitForResponse(r =>
            r.url().includes('/plataforma/sesion') && r.request().method() === 'GET');
          await page.goto(ruta);
          expect((await sesion).status()).toBe(403);
          await expect(page).toHaveURL(/\/login\?plataforma=denegado/);
          await expect(page.locator('section.plataforma')).toHaveCount(0);
          await expect(page.getByRole('heading', { name: /Cobertura V5|Ciclo V5/ })).toHaveCount(0);
          expect(mutaciones, 'Denegar acceso no debe mutar datos').toEqual([]);
          expect(await page.evaluate(() => document.documentElement.scrollWidth))
            .toBeLessThanOrEqual(width + 1);
        } finally {
          await contexto.close();
        }
      }
    }
  });

  test('A0.39 - alto contraste de cobertura alcanzable con Tab y activable con Space', async ({ page }) => {
    await ingresar(page, 'c1504_platform_only');
    const sesion = page.waitForResponse(r =>
      r.url().includes('/plataforma/sesion') && r.request().method() === 'GET');
    await page.goto('/plataforma/cobertura-v5');
    expect((await sesion).status()).toBe(200);
    const boton = page.getByRole('button', { name: 'Alto contraste de cobertura' });
    await expect(boton).toBeVisible();
    await expect(boton).toHaveAttribute('aria-pressed', 'false');
    let accesible = false;
    for (let intento = 0; intento < 90; intento++) {
      await page.keyboard.press('Tab');
      accesible = await boton.evaluate(elemento => elemento === document.activeElement);
      if (accesible) break;
    }
    expect(accesible, 'El control debe ser alcanzable con Tab real').toBe(true);
    await page.keyboard.press('Space');
    await expect(boton).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('.v5-coverage-contrast')).toBeVisible();
    await page.keyboard.press('Space');
    await expect(boton).toHaveAttribute('aria-pressed', 'false');
    await expect(page.locator('.v5-coverage-contrast')).toHaveCount(0);
    // Muestra funcional de teclado: no sustituye contraste WCAG ni auditoria global.
  });


  // A0.41: control adversarial simetrico del tenant A con JWT real.
  // No equivale a certificar todas las rutas ni permisos de produccion.
  test('A0.41 - empresa A con JWT real no accede a cobertura ni flujo global', async ({ browser, request }) => {
    for (const ruta of ['/plataforma/cobertura-v5', '/plataforma/flujo-v5']) {
      for (const width of [320, 1280]) {
        const contexto = await browser.newContext({
          baseURL: 'http://127.0.0.1:4200',
          viewport: { width, height: 840 }
        });
        try {
          const page = await contexto.newPage();
          const jwt = await ingresarParaLectura(page, 'c1504_admin_a');
          const headers = { Authorization: 'Bearer ' + jwt };
          const propia = await request.get(api + '/tenant-context/1', { headers });
          expect(propia.status(), 'A puede consultar su tenant').toBe(200);
          expect((await propia.json())?.data?.empresaId).toBe(1);
          const ajena = await request.get(api + '/tenant-context/2', { headers });
          expect([403, 404], 'A no puede consultar tenant B').toContain(ajena.status());
          const global = await request.get(api + '/plataforma/sesion', { headers });
          expect(global.status(), 'A no tiene permiso global').toBe(403);

          const mutaciones: string[] = [];
          page.on('request', req => {
            if (['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method())) {
              mutaciones.push(req.method() + ' ' + new URL(req.url()).pathname);
            }
          });
          const sesion = page.waitForResponse(r =>
            r.url().includes('/plataforma/sesion') && r.request().method() === 'GET');
          await page.goto(ruta);
          expect((await sesion).status()).toBe(403);
          await expect(page).toHaveURL(/\/login\?plataforma=denegado/);
          await expect(page.locator('section.plataforma')).toHaveCount(0);
          await expect(page.getByRole('heading', { name: /Cobertura V5|Ciclo V5/ })).toHaveCount(0);
          expect(mutaciones, 'Rol empresarial no debe provocar mutaciones globales').toEqual([]);
          expect(await page.evaluate(() => document.documentElement.scrollWidth))
            .toBeLessThanOrEqual(width + 1);
        } finally {
          await contexto.close();
        }
      }
    }
  });

  // A0.40: un JWT de plataforma con firma adulterada nunca autoriza
  // las rutas globales de cobertura/flujo, aunque el token tenga claims validos.
  // Navegador + API reales en CI con MySQL efimero; sin page.route ni focus().
  test('A0.40 - firma JWT adulterada deniega cobertura y flujo sin filtrar datos', async ({ browser, request }) => {
    for (const ruta of ['/plataforma/cobertura-v5', '/plataforma/flujo-v5']) {
      for (const width of [320, 1280]) {
        const contexto = await browser.newContext({
          baseURL: 'http://127.0.0.1:4200',
          viewport: { width, height: 840 }
        });
        try {
          const page = await contexto.newPage();
          const jwt = await ingresarParaLectura(page, 'c1504_platform_only');
          const partes = jwt.split('.');
          expect(partes).toHaveLength(3);
          const firma = partes[2];
          const firmaAlterada = (firma[0] === 'A' ? 'B' : 'A') + firma.slice(1);
          const tokenAlterado = [partes[0], partes[1], firmaAlterada].join('.');
          const apiDenegada = await request.get(api + '/plataforma/sesion', {
            headers: { Authorization: 'Bearer ' + tokenAlterado }
          });
          expect([401, 403], 'La API real rechaza la firma alterada').toContain(apiDenegada.status());

          await page.evaluate(token => localStorage.setItem('solqaryn_token', token), tokenAlterado);
          const mutaciones: string[] = [];
          page.on('request', req => {
            if (['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method())) {
              mutaciones.push(req.method() + ' ' + new URL(req.url()).pathname);
            }
          });
          await page.goto(ruta);
          await expect(page).toHaveURL(/\/login(?:\?|$)/);
          await expect(page.locator('section.plataforma')).toHaveCount(0);
          await expect(page.getByRole('heading', { name: /Cobertura V5|Ciclo V5/ })).toHaveCount(0);
          expect(mutaciones, 'Una firma invalida no debe producir escrituras').toEqual([]);
          expect(await page.evaluate(() => document.documentElement.scrollWidth))
            .toBeLessThanOrEqual(width + 1);
        } finally {
          await contexto.close();
        }
      }
    }
    // Muestra negativa JWT puntual: no certifica la UX completa, WCAG ni RUM.
  });


  // A0.42: dos superficies adicionales del plan, JWT de plataforma real y tenant B.
  // Test de navegador autentico/CI MySQL efimera; no constituye certificacion global.
  test('A0.42 - inventario de rutas y trazabilidad solo plataforma con JWT real', async ({ page }) => {
    const rutas = [
      { path: '/plataforma/inventario-rutas-v19', heading: 'Inventario de programas y rutas declaradas' },
      { path: '/plataforma/trazabilidad-cobertura-v5', heading: 'Revisión de cobertura del plan' }
    ];
    await ingresarParaLectura(page, 'c1504_platform_only');
    const mutaciones: string[] = [];
    page.on('request', req => {
      if (['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method())) {
        mutaciones.push(req.method() + ' ' + new URL(req.url()).pathname);
      }
    });
    for (const width of [320, 1280]) {
      await page.setViewportSize({ width, height: 840 });
      for (const ruta of rutas) {
        const sesion = page.waitForResponse(r =>
          r.url().includes('/plataforma/sesion') && r.request().method() === 'GET');
        const respuesta = await page.goto(ruta.path);
        expect(respuesta?.status()).toBe(200);
        expect((await sesion).status(), 'JWT de plataforma debe pasar API real').toBe(200);
        expect(new URL(page.url()).pathname).toBe(ruta.path);
        await expect(page.getByRole('heading', { level: 1, name: ruta.heading })).toBeVisible();
        await expect(page.getByRole('main'), 'Un unico landmark main').toHaveCount(1);
        if (ruta.path.endsWith('/inventario-rutas-v19')) {
          await expect(page.getByTestId('c1304-route-catalogo')).toBeVisible();
        } else {
          await expect(page.getByRole('heading', { name: 'Sin certificación automática' })).toBeVisible();
        }
        expect(await page.evaluate(() => document.documentElement.scrollWidth))
          .toBeLessThanOrEqual(width + 1);
      }
    }
    expect(mutaciones, 'Navegacion de catalogos no debe escribir').toEqual([]);
  });

  test('A0.42 - empresa B no puede leer inventario ni trazabilidad global', async ({ browser, request }) => {
    const rutas = [
      { path: '/plataforma/inventario-rutas-v19', heading: 'Inventario de programas y rutas declaradas' },
      { path: '/plataforma/trazabilidad-cobertura-v5', heading: 'Revisión de cobertura del plan' }
    ];
    for (const ruta of rutas) {
      for (const width of [320, 1280]) {
        const contexto = await browser.newContext({
          baseURL: 'http://127.0.0.1:4200',
          viewport: { width, height: 840 }
        });
        try {
          const page = await contexto.newPage();
          const jwt = await ingresarParaLectura(page, 'c1504_admin_b');
          const headers = { Authorization: 'Bearer ' + jwt };
          const propia = await request.get(api + '/tenant-context/2', { headers });
          expect(propia.status()).toBe(200);
          expect((await propia.json())?.data?.empresaId).toBe(2);
          const ajena = await request.get(api + '/tenant-context/1', { headers });
          expect([403, 404]).toContain(ajena.status());
          const apiGlobal = await request.get(api + '/plataforma/sesion', { headers });
          expect(apiGlobal.status()).toBe(403);

          const mutaciones: string[] = [];
          page.on('request', req => {
            if (['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method())) {
              mutaciones.push(req.method() + ' ' + new URL(req.url()).pathname);
            }
          });
          const sesion = page.waitForResponse(r =>
            r.url().includes('/plataforma/sesion') && r.request().method() === 'GET');
          await page.goto(ruta.path);
          expect((await sesion).status()).toBe(403);
          await expect(page).toHaveURL(/\/login\?plataforma=denegado/);
          await expect(page.getByRole('heading', { level: 1, name: ruta.heading })).toHaveCount(0);
          await expect(page.getByTestId('c1304-route-catalogo')).toHaveCount(0);
          expect(mutaciones, 'Empresa B denegada no debe escribir').toEqual([]);
          expect(await page.evaluate(() => document.documentElement.scrollWidth))
            .toBeLessThanOrEqual(width + 1);
        } finally {
          await contexto.close();
        }
      }
    }
  });


  // A0.43: la raiz autenticada ya expone main#main-content.
  // La guia es una section interna y no puede duplicar ese landmark.
  test('A0.43 - guia de amenazas con JWT plataforma y un solo landmark principal', async ({ page }) => {
    await ingresarParaLectura(page, 'c1504_platform_only');
    const mutaciones: string[] = [];
    page.on('request', req => {
      if (['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method())) {
        mutaciones.push(req.method() + ' ' + new URL(req.url()).pathname);
      }
    });
    for (const width of [320, 1280]) {
      await page.setViewportSize({ width, height: 840 });
      const sesion = page.waitForResponse(r =>
        r.url().includes('/plataforma/sesion') && r.request().method() === 'GET');
      const respuesta = await page.goto('/plataforma/revision-amenazas-v5');
      expect(respuesta?.status()).toBe(200);
      expect((await sesion).status()).toBe(200);
      await expect(page.getByRole('heading', { level: 1, name: 'Verificaciones de acceso y abuso' })).toBeVisible();
      await expect(page.locator('section.threat-guide')).toBeVisible();
      await expect(page.getByRole('main'), 'El shell autenticado conserva un solo landmark main').toHaveCount(1);
      await expect(page.locator('.threat-list li')).toHaveCount(4);
      expect(await page.evaluate(() => document.documentElement.scrollWidth))
        .toBeLessThanOrEqual(width + 1);
    }
    expect(mutaciones, 'Consultar guia no ejecuta mutaciones').toEqual([]);
  });

  test('A0.43 - empresa B sin grant global no puede ver la guia ni sus superficies', async ({ browser, request }) => {
    for (const width of [320, 1280]) {
      const contexto = await browser.newContext({
        baseURL: 'http://127.0.0.1:4200',
        viewport: { width, height: 840 }
      });
      try {
        const page = await contexto.newPage();
        const jwt = await ingresarParaLectura(page, 'c1504_admin_b');
        const global = await request.get(api + '/plataforma/sesion', {
          headers: { Authorization: 'Bearer ' + jwt }
        });
        expect(global.status()).toBe(403);
        const mutaciones: string[] = [];
        page.on('request', req => {
          if (['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method())) {
            mutaciones.push(req.method() + ' ' + new URL(req.url()).pathname);
          }
        });
        const sesion = page.waitForResponse(r =>
          r.url().includes('/plataforma/sesion') && r.request().method() === 'GET');
        await page.goto('/plataforma/revision-amenazas-v5');
        expect((await sesion).status()).toBe(403);
        await expect(page).toHaveURL(/\/login\?plataforma=denegado/);
        await expect(page.locator('.threat-guide')).toHaveCount(0);
        await expect(page.locator('.threat-list li')).toHaveCount(0);
        await expect(page.getByRole('heading', { name: 'Verificaciones de acceso y abuso' })).toHaveCount(0);
        expect(mutaciones, 'Una cuenta empresarial sin grant global no escribe').toEqual([]);
      } finally {
        await contexto.close();
      }
    }
  });


  // A0.44: ampliar muestra de rutas globales con rol autentico y empresa B
  // denegada. API JWT firmada y MySQL efimero: cero page.route y cero mocks.
  test('A0.44 - pantallas globales de arquitectura y QA con JWT real y teclado', async ({ page }) => {
    await ingresarParaLectura(page, 'c1504_platform_only');
    const rutas = ['/plataforma/qa-global-v19', '/plataforma/revision-arquitectura-v20'];
    const mutaciones: string[] = [];
    page.on('request', req => {
      if (['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method())) {
        mutaciones.push(req.method() + ' ' + new URL(req.url()).pathname);
      }
    });
    for (const width of [320, 1280]) {
      await page.setViewportSize({ width, height: 840 });
      for (const ruta of rutas) {
        const sesion = page.waitForResponse(r =>
          r.url().includes('/plataforma/sesion') && r.request().method() === 'GET');
        const documento = await page.goto(ruta);
        expect(documento?.status()).toBe(200);
        expect((await sesion).status()).toBe(200);
        expect(new URL(page.url()).pathname).toBe(ruta);
        await expect(page.getByRole('main'), 'Solo un main visible por ruta').toHaveCount(1);
        await expect(page.getByRole('heading', { level: 1 }), 'Un h1 por ruta').toHaveCount(1);
        await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
        expect((await page.getByRole('heading', { level: 1 }).textContent())?.trim().length)
          .toBeGreaterThan(0);
        expect(await page.evaluate(() => document.documentElement.scrollWidth))
          .toBeLessThanOrEqual(width + 1);
        await page.keyboard.press('Tab');
        expect(await page.evaluate(() =>
          document.activeElement !== document.body &&
          document.activeElement !== document.documentElement),
          'Tab de teclado debe alcanzar control navegable').toBe(true);
      }
    }
    expect(mutaciones, 'Auditoria global de solo lectura sin HTTP mutante').toEqual([]);
  });

  test('A0.44 - empresa B sin permiso global no accede a arquitectura ni QA', async ({ browser, request }) => {
    for (const ruta of ['/plataforma/qa-global-v19', '/plataforma/revision-arquitectura-v20']) {
      for (const width of [320, 1280]) {
        const contexto = await browser.newContext({
          baseURL: 'http://127.0.0.1:4200',
          viewport: { width, height: 840 }
        });
        try {
          const page = await contexto.newPage();
          const jwt = await ingresarParaLectura(page, 'c1504_admin_b');
          const respuestaApi = await request.get(api + '/plataforma/sesion', {
            headers: { Authorization: 'Bearer ' + jwt }
          });
          expect(respuestaApi.status(), 'JWT de empresa B denegado por API real').toBe(403);
          const mutaciones: string[] = [];
          page.on('request', req => {
            if (['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method())) {
              mutaciones.push(req.method() + ' ' + new URL(req.url()).pathname);
            }
          });
          const sesion = page.waitForResponse(r =>
            r.url().includes('/plataforma/sesion') && r.request().method() === 'GET');
          await page.goto(ruta);
          expect((await sesion).status()).toBe(403);
          await expect(page).toHaveURL(/\/login\?plataforma=denegado/);
          expect(new URL(page.url()).pathname).not.toBe(ruta);
          expect(mutaciones, 'Sin peticiones HTTP mutantes tras denegacion').toEqual([]);
          expect(await page.evaluate(() => document.documentElement.scrollWidth))
            .toBeLessThanOrEqual(width + 1);
        } finally {
          await contexto.close();
        }
      }
    }
  });


  // A0.46: prueba adversarial de landmark y lectura global. El shell ya
  // contiene main#main-content; el componente interno debe ser section.
  test('A0.46 - consola global JWT plataforma, landmark unico y Tab real', async ({ page }) => {
    await ingresarParaLectura(page, 'c1504_platform_only');
    const mutaciones: string[] = [];
    page.on('request', req => {
      if (['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method())) {
        mutaciones.push(req.method() + ' ' + new URL(req.url()).pathname);
      }
    });
    for (const width of [320, 1280]) {
      await page.setViewportSize({ width, height: 840 });
      const sesion = page.waitForResponse(r =>
        r.url().includes('/plataforma/sesion') && r.request().method() === 'GET');
      const documento = await page.goto('/plataforma/consola-global-v5');
      expect(documento?.status()).toBe(200);
      expect((await sesion).status()).toBe(200);
      await expect(page).toHaveURL(/\/plataforma\/consola-global-v5$/);
      await expect(page.locator('section.control-plane')).toBeVisible();
      await expect(page.getByRole('main'), 'Un solo main provisto por el shell').toHaveCount(1);
      await expect(page.getByRole('heading', { level: 1, name: 'Consola global auditada' })).toBeVisible();
      expect(await page.evaluate(() => document.documentElement.scrollWidth))
        .toBeLessThanOrEqual(width + 1);
      await page.keyboard.press('Tab');
      expect(await page.evaluate(() =>
        document.activeElement !== document.body &&
        document.activeElement !== document.documentElement),
        'Tab real debe alcanzar un control enfocable').toBe(true);
    }
    expect(mutaciones, 'Consulta de consola no ejecuta HTTP mutante').toEqual([]);
  });

  test('A0.46 - empresa B no obtiene consola global con JWT firmado', async ({ browser, request }) => {
    for (const width of [320, 1280]) {
      const contexto = await browser.newContext({
        baseURL: 'http://127.0.0.1:4200',
        viewport: { width, height: 840 }
      });
      try {
        const page = await contexto.newPage();
        const jwt = await ingresarParaLectura(page, 'c1504_admin_b');
        const respuestaApi = await request.get(api + '/plataforma/sesion', {
          headers: { Authorization: 'Bearer ' + jwt }
        });
        expect(respuestaApi.status()).toBe(403);
        const mutaciones: string[] = [];
        page.on('request', req => {
          if (['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method())) {
            mutaciones.push(req.method() + ' ' + new URL(req.url()).pathname);
          }
        });
        const sesion = page.waitForResponse(r =>
          r.url().includes('/plataforma/sesion') && r.request().method() === 'GET');
        await page.goto('/plataforma/consola-global-v5');
        expect((await sesion).status()).toBe(403);
        await expect(page).toHaveURL(/\/login\?plataforma=denegado/);
        await expect(page.locator('.control-plane')).toHaveCount(0);
        expect(mutaciones, 'Denegacion sin operaciones mutantes').toEqual([]);
        expect(await page.evaluate(() => document.documentElement.scrollWidth))
          .toBeLessThanOrEqual(width + 1);
      } finally {
        await contexto.close();
      }
    }
  });


  // A0.47: contraste local con JWT real; nunca grants ni persistencia.
  test('A0.47 - contraste global con teclado es local, reversible y sin escrituras', async ({ page }) => {
    await ingresarParaLectura(page, 'c1504_platform_only');
    const mutaciones: string[] = [];
    page.on('request', req => {
      if (['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method())) {
        mutaciones.push(req.method() + ' ' + new URL(req.url()).pathname);
      }
    });
    for (const width of [320, 1280]) {
      await page.setViewportSize({ width, height: 840 });
      const sesion = page.waitForResponse(r =>
        r.url().includes('/plataforma/sesion') && r.request().method() === 'GET');
      const response = await page.goto('/plataforma/consola-global-v5');
      expect(response?.status()).toBe(200);
      expect((await sesion).status()).toBe(200);
      const grupo = page.getByTestId('c0204-branding');
      const normal = page.getByTestId('c0204-brand-institucional');
      const alto = page.getByTestId('c0204-brand-contraste');
      await expect(grupo).toBeVisible();
      await expect(normal).toHaveAttribute('aria-pressed', 'true');
      await expect(alto).toHaveAttribute('aria-pressed', 'false');
      const fondo = await grupo.evaluate(e => getComputedStyle(e).backgroundColor);
      await normal.click();
      await page.keyboard.press('Tab');
      await expect(alto, 'Tab real debe alcanzar contraste alto').toBeFocused();
      await page.keyboard.press('Space');
      await expect(alto).toHaveAttribute('aria-pressed', 'true');
      await expect(normal).toHaveAttribute('aria-pressed', 'false');
      await expect(grupo).toHaveClass(/control-brand--contrast/);
      await expect(page.getByTestId('c0204-brand-state')).toHaveText('Contraste alto seleccionado');
      const colores = await grupo.evaluate(e => ({
        fondo: getComputedStyle(e).backgroundColor,
        texto: getComputedStyle(e).color
      }));
      expect(colores.fondo).not.toBe(fondo);
      expect(colores.texto).toBe('rgb(255, 255, 255)');
      await page.reload();
      await expect(normal).toHaveAttribute('aria-pressed', 'true');
      await expect(alto).toHaveAttribute('aria-pressed', 'false');
      expect(await page.evaluate(() => document.documentElement.scrollWidth))
        .toBeLessThanOrEqual(width + 1);
    }
    expect(mutaciones, 'Apariencia local sin HTTP mutante').toEqual([]);
  });


  // A0.48: nueva superficie privada, JWT firmado y MySQL efimero en CI.
  test('A0.48 - observabilidad privada: teclado, responsive y revalidacion sin mutaciones', async ({ page }) => {
    await ingresarParaLectura(page, 'c1504_platform_only');
    const mutaciones: string[] = [];
    page.on('request', req => {
      if (['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method())) {
        mutaciones.push(req.method() + ' ' + new URL(req.url()).pathname);
      }
    });
    for (const width of [320, 1280]) {
      await page.setViewportSize({ width, height: 840 });
      const sesion = page.waitForResponse(r =>
        r.url().includes('/plataforma/sesion') && r.request().method() === 'GET');
      const documento = await page.goto('/plataforma/observabilidad-v5');
      expect(documento?.status()).toBe(200);
      expect((await sesion).status()).toBe(200);
      await expect(page).toHaveURL(/\/plataforma\/observabilidad-v5$/);
      await expect(page.locator('.observability-guide')).toBeVisible();
      await expect(page.getByRole('main')).toHaveCount(1);
      await expect(page.getByRole('heading', {
        level: 1, name: 'Diagnóstico y señales seguras'
      })).toHaveCount(1);
      const revalidar = page.getByRole('button', { name: 'Revalidar acceso de observabilidad' });
      await expect(revalidar).toBeEnabled();
      let foco = false;
      for (let n = 0; n < 60; n++) {
        await page.keyboard.press('Tab');
        foco = await revalidar.evaluate(el => el === document.activeElement);
        if (foco) break;
      }
      expect(foco, 'Tab real debe alcanzar revalidacion').toBe(true);
      const respuesta = page.waitForResponse(r =>
        r.url().includes('/plataforma/sesion') && r.request().method() === 'GET');
      await page.keyboard.press('Enter');
      expect((await respuesta).status()).toBe(200);
      await expect(page.getByText(
        'Sesión revalidada. Información solo de lectura, sin datos operativos.'
      )).toBeVisible();
      expect(await page.evaluate(() => document.documentElement.scrollWidth))
        .toBeLessThanOrEqual(width + 1);
    }
    expect(mutaciones, 'Guia no crea ni modifica datos').toEqual([]);
  });

  test('A0.48 - empresa B no lee observabilidad global con JWT real', async ({ page, request }) => {
    const jwt = await ingresar(page, 'c1504_admin_b');
    const backend = await request.get(api + '/plataforma/sesion', {
      headers: { Authorization: 'Bearer ' + jwt }
    });
    expect(backend.status()).toBe(403);
    for (const width of [320, 1280]) {
      await page.setViewportSize({ width, height: 840 });
      const sesion = page.waitForResponse(r =>
        r.url().includes('/plataforma/sesion') && r.request().method() === 'GET');
      await page.goto('/plataforma/observabilidad-v5');
      expect((await sesion).status()).toBe(403);
      await expect(page).toHaveURL(/\/login\?plataforma=denegado/);
      await expect(page.locator('.observability-guide')).toHaveCount(0);
      expect(await page.evaluate(() => document.documentElement.scrollWidth))
        .toBeLessThanOrEqual(width + 1);
    }
  });


  // A0.49: pantalla privada de incidentes, sin iniciar restauraciones reales.
  test('A0.49 - incidentes privados: JWT real, teclado, responsive y solo lectura', async ({ page }) => {
    await ingresarParaLectura(page, 'c1504_platform_only');
    const mutaciones: string[] = [];
    page.on('request', req => {
      if (['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method())) {
        mutaciones.push(req.method() + ' ' + new URL(req.url()).pathname);
      }
    });
    for (const width of [320, 1280]) {
      await page.setViewportSize({ width, height: 840 });
      const sesion = page.waitForResponse(r =>
        r.url().includes('/plataforma/sesion') && r.request().method() === 'GET');
      const documento = await page.goto('/plataforma/respuesta-incidentes-v5');
      expect(documento?.status()).toBe(200);
      expect((await sesion).status()).toBe(200);
      await expect(page.locator('.incident-guide')).toBeVisible();
      await expect(page.getByRole('main')).toHaveCount(1);
      await expect(page.getByRole('heading', {
        level: 1, name: 'Respuesta, revocación y recuperación segura'
      })).toBeVisible();
      await expect(page.getByRole('heading', { name: 'Sin incidentes conectados' }))
        .toBeVisible();
      const revalidar = page.getByRole('button', { name: 'Revalidar sesión de plataforma' });
      await expect(revalidar).toBeVisible();
      let foco = false;
      for (let n = 0; n < 65; n++) {
        await page.keyboard.press('Tab');
        foco = await revalidar.evaluate(el => el === document.activeElement);
        if (foco) break;
      }
      expect(foco, 'Tecla Tab llega a revalidacion').toBe(true);
      const refresco = page.waitForResponse(r =>
        r.url().includes('/plataforma/sesion') && r.request().method() === 'GET');
      await page.keyboard.press('Enter');
      expect((await refresco).status()).toBe(200);
      await expect(page.getByText(
        'Sesión administradora confirmada por la API; ninguna operación de respuesta a incidentes fue ejecutada.'
      )).toBeVisible();
      expect(await page.evaluate(() => document.documentElement.scrollWidth))
        .toBeLessThanOrEqual(width + 1);
    }
    expect(mutaciones, 'Guia de incidentes no realiza escrituras').toEqual([]);
  });

  test('A0.49 - empresa B denegada en incidentes privados con JWT real', async ({ page, request }) => {
    const token = await ingresar(page, 'c1504_admin_b');
    const backend = await request.get(api + '/plataforma/sesion', {
      headers: { Authorization: 'Bearer ' + token }
    });
    expect(backend.status()).toBe(403);
    for (const width of [320, 1280]) {
      await page.setViewportSize({ width, height: 840 });
      const sesion = page.waitForResponse(r =>
        r.url().includes('/plataforma/sesion') && r.request().method() === 'GET');
      await page.goto('/plataforma/respuesta-incidentes-v5');
      expect((await sesion).status()).toBe(403);
      await expect(page).toHaveURL(/\/login\?plataforma=denegado/);
      await expect(page.locator('.incident-guide')).toHaveCount(0);
      expect(await page.evaluate(() => document.documentElement.scrollWidth))
        .toBeLessThanOrEqual(width + 1);
    }
  });


  // A0.50: gobierno de cambios real; detecta main anidado y denegacion por JWT.
  test('A0.50 - gobierno V5: JWT real, main unico, teclado y GET sin mutaciones', async ({ page }) => {
    await ingresarParaLectura(page, 'c1504_platform_only');
    const cambios: string[] = [];
    page.on('request', request => {
      if (['POST', 'PUT', 'PATCH', 'DELETE'].includes(request.method())) {
        cambios.push(request.method() + ' ' + new URL(request.url()).pathname);
      }
    });
    for (const width of [320, 1280]) {
      await page.setViewportSize({ width, height: 840 });
      const sesion = page.waitForResponse(r =>
        r.url().includes('/plataforma/sesion') && r.request().method() === 'GET');
      const documento = await page.goto('/plataforma/gobierno-cambios-v5');
      expect(documento?.status()).toBe(200);
      expect((await sesion).status()).toBe(200);
      await expect(page.getByRole('main')).toHaveCount(1);
      await expect(page.getByRole('heading', {
        level: 1, name: 'Decisiones y controles V5'
      })).toHaveCount(1);
      const revalidar = page.getByRole('button', { name: 'Revalidar sesión de plataforma' });
      await expect(revalidar).toBeEnabled();
      let foco = false;
      for (let n = 0; n < 65; n++) {
        await page.keyboard.press('Tab');
        foco = await revalidar.evaluate(el => el === document.activeElement);
        if (foco) break;
      }
      expect(foco, 'Tab llega a revalidar').toBe(true);
      const siguiente = page.waitForResponse(r =>
        r.url().includes('/plataforma/sesion') && r.request().method() === 'GET');
      await page.keyboard.press('Enter');
      expect((await siguiente).status()).toBe(200);
      await expect(page.getByText(
        'Sesión de plataforma revalidada correctamente. La vista sigue siendo solo lectura.'
      )).toBeVisible();
      expect(await page.evaluate(() => document.documentElement.scrollWidth))
        .toBeLessThanOrEqual(width + 1);
    }
    expect(cambios, 'Gobierno no muta backend').toEqual([]);
  });

  test('A0.50 - empresa B denegada por API real y guard en gobierno privado', async ({ page, request }) => {
    const token = await ingresar(page, 'c1504_admin_b');
    const backend = await request.get(api + '/plataforma/sesion', {
      headers: { Authorization: 'Bearer ' + token }
    });
    expect(backend.status()).toBe(403);
    for (const width of [320, 1280]) {
      await page.setViewportSize({ width, height: 840 });
      const sesion = page.waitForResponse(r =>
        r.url().includes('/plataforma/sesion') && r.request().method() === 'GET');
      await page.goto('/plataforma/gobierno-cambios-v5');
      expect((await sesion).status()).toBe(403);
      await expect(page).toHaveURL(url =>
        url.pathname === '/login' && url.searchParams.get('plataforma') === 'denegado');
      await expect(page.getByRole('heading', { name: 'Decisiones y controles V5' }))
        .toHaveCount(0);
      expect(await page.evaluate(() => document.documentElement.scrollWidth))
        .toBeLessThanOrEqual(width + 1);
    }
  });


  // A0.51: firma JWT falsificada: el guard y la API real no exponen gobierno privado.
  test('A0.51 - JWT con firma alterada bloquea gobierno V5 en mobile y desktop', async ({ page, request }) => {
    const jwt = await ingresarParaLectura(page, 'c1504_platform_only');
    const valido = await request.get(api + '/plataforma/sesion', {
      headers: { Authorization: 'Bearer ' + jwt }
    });
    expect(valido.status()).toBe(200);
    const partes = jwt.split('.');
    expect(partes).toHaveLength(3);
    const firma = partes[2];
    expect(firma.length).toBeGreaterThan(12);
    const alterada = (firma[0] === 'A' ? 'B' : 'A') + firma.slice(1);
    const falsificado = [partes[0], partes[1], alterada].join('.');
    const denegado = await request.get(api + '/plataforma/sesion', {
      headers: { Authorization: 'Bearer ' + falsificado }
    });
    expect([401, 403], 'Firma manipulada se rechaza en API real').toContain(denegado.status());
    const mutaciones: string[] = [];
    page.on('request', req => {
      if (['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method())) {
        mutaciones.push(req.method() + ' ' + new URL(req.url()).pathname);
      }
    });
    await page.evaluate(token => localStorage.setItem('solqaryn_token', token), falsificado);
    for (const width of [320, 1280]) {
      await page.setViewportSize({ width, height: 840 });
      await page.goto('/plataforma/gobierno-cambios-v5');
      await expect(page).toHaveURL(/\/login(?:[?#]|$)/);
      await expect(page.getByRole('heading', { name: 'Decisiones y controles V5' })).toHaveCount(0);
      await expect(page.locator('section.governance')).toHaveCount(0);
      expect(await page.evaluate(() => document.documentElement.scrollWidth))
        .toBeLessThanOrEqual(width + 1);
    }
    expect(mutaciones, 'Rechazo de JWT no modifica informacion operativa').toEqual([]);
  });



  // A0.52: placement privado, sin DSN ni cutover; JWT/API/MySQL reales de CI.
  test('A0.52 - placement: plataforma con JWT real, Tab/Enter y solo GET', async ({ page }) => {
    await ingresarParaLectura(page, 'c1504_platform_only');
    const mutaciones: string[] = [];
    page.on('request', req => {
      if (['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method())) {
        mutaciones.push(req.method() + ' ' + new URL(req.url()).pathname);
      }
    });
    for (const width of [320, 1280]) {
      await page.setViewportSize({ width, height: 840 });
      const sesion = page.waitForResponse(r =>
        r.url().includes('/plataforma/sesion') && r.request().method() === 'GET');
      const documento = await page.goto('/plataforma/placement-v5');
      expect(documento?.status()).toBe(200);
      expect((await sesion).status()).toBe(200);
      await expect(page.getByRole('main')).toHaveCount(1);
      await expect(page.getByRole('heading', {
        level: 1, name: 'Placement compartido y dedicado'
      })).toBeVisible();
      await expect(page.getByRole('heading', { name: 'Modalidades previstas' }))
        .toBeVisible();
      await expect(page.getByText('Placement, router del servidor y migraciones reales: NO_MEDIDO / NO_EJECUTADO.'))
        .toBeVisible();
      const revalidar = page.getByRole('button', { name: 'Revalidar sesión de placement' });
      await expect(revalidar).toBeEnabled();
      let foco = false;
      for (let n = 0; n < 65; n++) {
        await page.keyboard.press('Tab');
        foco = await revalidar.evaluate(el => el === document.activeElement);
        if (foco) break;
      }
      expect(foco, 'Tab alcanza revalidacion placement').toBe(true);
      const refresco = page.waitForResponse(r =>
        r.url().includes('/plataforma/sesion') && r.request().method() === 'GET');
      await page.keyboard.press('Enter');
      expect((await refresco).status()).toBe(200);
      await expect(page.getByText('Sesión revalidada. Solo consulta documental, sin migraciones.'))
        .toBeVisible();
      expect(await page.evaluate(() => document.documentElement.scrollWidth))
        .toBeLessThanOrEqual(width + 1);
    }
    expect(mutaciones, 'Placement no crea migraciones ni cambios desde browser').toEqual([]);
  });

  test('A0.52 - empresa B no accede a placement global con JWT firmado', async ({ page, request }) => {
    const token = await ingresar(page, 'c1504_admin_b');
    const backend = await request.get(api + '/plataforma/sesion', {
      headers: { Authorization: 'Bearer ' + token }
    });
    expect(backend.status()).toBe(403);
    for (const width of [320, 1280]) {
      await page.setViewportSize({ width, height: 840 });
      const sesion = page.waitForResponse(r =>
        r.url().includes('/plataforma/sesion') && r.request().method() === 'GET');
      await page.goto('/plataforma/placement-v5');
      expect((await sesion).status()).toBe(403);
      await expect(page).toHaveURL(url =>
        url.pathname === '/login' && url.searchParams.get('plataforma') === 'denegado');
      await expect(page.getByRole('heading', { name: 'Placement compartido y dedicado' }))
        .toHaveCount(0);
      await expect(page.locator('section.placement-review')).toHaveCount(0);
      expect(await page.evaluate(() => document.documentElement.scrollWidth))
        .toBeLessThanOrEqual(width + 1);
    }
  });

  // A0.53: sustituye la sesion sintetica de C15-01 por JWT firmado y API/MySQL reales.
  test('A0.53 - cobertura real: plataforma JWT, teclado Tab y 4 dimensiones NO_MEDIDO', async ({ page }) => {
    await ingresarParaLectura(page, 'c1504_platform_only');
    const mutaciones: string[] = [];
    page.on('request', req => {
      if (['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method())) {
        mutaciones.push(req.method() + ' ' + new URL(req.url()).pathname);
      }
    });
    for (const width of [320, 1280]) {
      await page.setViewportSize({ width, height: 840 });
      const sesion = page.waitForResponse(r =>
        r.url().includes('/plataforma/sesion') && r.request().method() === 'GET');
      const documento = await page.goto('/plataforma/trazabilidad-cobertura-v5');
      expect(documento?.status()).toBe(200);
      expect((await sesion).status()).toBe(200);
      await expect(page.getByTestId('c1501-loaded')).toBeVisible();
      await expect(page.locator('section.coverage-shell[aria-labelledby="coverage-title"]'))
        .toHaveCount(1);
      await expect(page.locator('section[aria-labelledby="coverage-dimensions"]'))
        .toHaveCount(1);
      await expect(page.locator('.coverage-list li')).toHaveCount(4);
      await expect(page.locator('.coverage-shell [role="status"]')).toContainText('NO_MEDIDO');
      const volver = page.getByRole('link', { name: 'Regresar a administración de plataforma' });
      await expect(volver).toBeVisible();
      let foco = false;
      for (let n = 0; n < 100; n++) {
        await page.keyboard.press('Tab');
        foco = await volver.evaluate(el => el === document.activeElement);
        if (foco) break;
      }
      expect(foco, 'Tab autentico alcanza enlace de regreso').toBe(true);
      const objetivo = await volver.evaluate(el => {
        const rect = el.getBoundingClientRect();
        return { width: rect.width, height: rect.height,
          outline: parseFloat(getComputedStyle(el).outlineWidth) };
      });
      expect(objetivo.width).toBeGreaterThanOrEqual(44);
      expect(objetivo.height).toBeGreaterThanOrEqual(44);
      expect(objetivo.outline).toBeGreaterThanOrEqual(3);
      expect(await page.evaluate(() => document.documentElement.scrollWidth))
        .toBeLessThanOrEqual(width + 1);
    }
    expect(mutaciones, 'Auditoria de cobertura solo lectura').toEqual([]);
  });

  test('A0.53 - cobertura global niega empresa B mediante JWT real y API 403', async ({ page, request }) => {
    const token = await ingresar(page, 'c1504_admin_b');
    const backend = await request.get(api + '/plataforma/sesion', {
      headers: { Authorization: 'Bearer ' + token }
    });
    expect(backend.status()).toBe(403);
    for (const width of [320, 1280]) {
      await page.setViewportSize({ width, height: 840 });
      const sesion = page.waitForResponse(r =>
        r.url().includes('/plataforma/sesion') && r.request().method() === 'GET');
      await page.goto('/plataforma/trazabilidad-cobertura-v5');
      expect((await sesion).status()).toBe(403);
      await expect(page).toHaveURL(url =>
        url.pathname === '/login' && url.searchParams.get('plataforma') === 'denegado');
      await expect(page.getByTestId('c1501-loaded')).toHaveCount(0);
      await expect(page.locator('.coverage-list li')).toHaveCount(0);
      await expect(page.getByRole('heading', { name: 'Revisión de cobertura del plan' }))
        .toHaveCount(0);
      expect(await page.evaluate(() => document.documentElement.scrollWidth))
        .toBeLessThanOrEqual(width + 1);
    }
  });


  // A0.54: cobertura global autenticada adicional; cutover permanece solo lectura.
  test('A0.54 - cutover privado: JWT real, tema por teclado y cero mutaciones', async ({ page }) => {
    await ingresarParaLectura(page, 'c1504_platform_only');
    const mutaciones: string[] = [];
    page.on('request', req => {
      if (['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method())) {
        mutaciones.push(req.method() + ' ' + new URL(req.url()).pathname);
      }
    });
    for (const width of [320, 1280]) {
      await page.setViewportSize({ width, height: 840 });
      const sesion = page.waitForResponse(r =>
        r.url().includes('/plataforma/sesion') && r.request().method() === 'GET');
      const documento = await page.goto('/plataforma/mysql-cutover-readonly-v5');
      expect(documento?.status()).toBe(200);
      expect((await sesion).status()).toBe(200);
      await expect(page.getByRole('main')).toHaveCount(1);
      await expect(page.locator('section.cutover[aria-labelledby="cutover-title"]')).toHaveCount(1);
      await expect(page.getByRole('heading', {
        level: 1, name: 'Controles de preparación para cutover'
      })).toHaveCount(1);
      await expect(page.getByTestId('c1204-cutover-private').locator('li')).toHaveCount(4);
      await expect(page.getByRole('note', { name: 'Límite de operación' }))
        .toContainText('NO OPERATIVO');
      await expect(page.getByText('NO_AUTORIZADO')).toBeVisible();
      const revalidar = page.getByTestId('c1204-m0402-revalidate');
      let focoRevalidar = false;
      for (let n = 0; n < 100; n++) {
        await page.keyboard.press('Tab');
        focoRevalidar = await revalidar.evaluate(el => el === document.activeElement);
        if (focoRevalidar) break;
      }
      expect(focoRevalidar, 'Tab llega a revalidar cutover').toBe(true);
      const respuesta = page.waitForResponse(r =>
        r.url().includes('/plataforma/sesion') && r.request().method() === 'GET');
      await page.keyboard.press('Enter');
      expect((await respuesta).status()).toBe(200);
      await expect(page.getByTestId('c1204-m0402-state')).toContainText('Éxito');
      const contraste = page.getByTestId('c1204-m0403-theme-alto-contraste');
      let focoContraste = false;
      for (let n = 0; n < 12; n++) {
        await page.keyboard.press('Tab');
        focoContraste = await contraste.evaluate(el => el === document.activeElement);
        if (focoContraste) break;
      }
      expect(focoContraste, 'Tema alcanzable con teclado real').toBe(true);
      await page.keyboard.press('Space');
      await expect(contraste).toHaveAttribute('aria-pressed', 'true');
      await expect(page.locator('section.cutover')).toHaveClass(/contraste-alto/);
      expect(await page.evaluate(() => document.documentElement.scrollWidth))
        .toBeLessThanOrEqual(width + 1);
    }
    expect(mutaciones, 'Cutover no ejecuta operaciones MySQL desde UI').toEqual([]);
  });

  test('A0.54 - empresa B no lee controles privados de cutover con JWT real', async ({ page, request }) => {
    const token = await ingresar(page, 'c1504_admin_b');
    const acceso = await request.get(api + '/plataforma/sesion', {
      headers: { Authorization: 'Bearer ' + token }
    });
    expect(acceso.status()).toBe(403);
    for (const width of [320, 1280]) {
      await page.setViewportSize({ width, height: 840 });
      const sesion = page.waitForResponse(r =>
        r.url().includes('/plataforma/sesion') && r.request().method() === 'GET');
      await page.goto('/plataforma/mysql-cutover-readonly-v5');
      expect((await sesion).status()).toBe(403);
      await expect(page).toHaveURL(url =>
        url.pathname === '/login' && url.searchParams.get('plataforma') === 'denegado');
      await expect(page.getByTestId('c1204-cutover-private')).toHaveCount(0);
      await expect(page.getByTestId('c1204-m0403-branding')).toHaveCount(0);
      await expect(page.getByRole('heading', {
        name: 'Controles de preparación para cutover'
      })).toHaveCount(0);
      expect(await page.evaluate(() => document.documentElement.scrollWidth))
        .toBeLessThanOrEqual(width + 1);
    }
  });


  test('A0.56 - auditoría operativa privada conserva un main, teclado y HTTP GET auténticos', async ({ page }) => {
    await ingresarParaLectura(page, 'c1504_platform_only');
    const mutaciones: string[] = [];
    page.on('request', solicitud => {
      if (/^(POST|PUT|PATCH|DELETE)$/.test(solicitud.method()) &&
          solicitud.url().includes('localhost:5005')) {
        mutaciones.push(solicitud.method() + ' ' + solicitud.url());
      }
    });
    for (const width of [320, 1280]) {
      await page.setViewportSize({ width, height: 840 });
      const sesion = page.waitForResponse(r =>
        r.url().includes('/plataforma/sesion') && r.request().method() === 'GET');
      const documento = await page.goto('/plataforma/auditoria-operativa-v5');
      expect(documento?.status()).toBe(200);
      expect((await sesion).status()).toBe(200);
      await expect(page.getByRole('main')).toHaveCount(1);
      await expect(page.locator('#main-content main'), 'No duplicar el landmark main del shell').toHaveCount(0);
      await expect(page.locator('section.audit-view[aria-labelledby="audit-view-title"]')).toHaveCount(1);
      await expect(page.getByRole('heading', { level: 1, name: 'Controles de ejecución y evidencia' })).toBeVisible();
      const boton = page.getByRole('button', { name: 'Revalidar sesión de auditoría' });
      let focusReal = false;
      for (let n = 0; n < 100; n++) {
        await page.keyboard.press('Tab');
        focusReal = await boton.evaluate(elemento => elemento === document.activeElement);
        if (focusReal) break;
      }
      expect(focusReal, 'Teclado Tab llega a revalidación privada').toBe(true);
      const revalidar = page.waitForResponse(r =>
        r.url().includes('/plataforma/sesion') && r.request().method() === 'GET');
      await page.keyboard.press('Enter');
      expect((await revalidar).status()).toBe(200);
      const estadoAcceso = page.locator('section.audit-state[aria-label="Estado de acceso y consulta"]').getByRole('status');
      await expect(estadoAcceso).toHaveCount(1);
      await expect(estadoAcceso).toContainText('Sesión de plataforma revalidada correctamente');
      expect(await page.evaluate(() => document.documentElement.scrollWidth))
        .toBeLessThanOrEqual(width + 1);
    }
    expect(mutaciones, 'La vista es de solo lectura después del login').toEqual([]);
  });

  test('A0.56 - tenant B rechaza auditoría operativa y no renderiza contenido protegido', async ({ page, request }) => {
    const jwt = await ingresar(page, 'c1504_admin_b');
    const directo = await request.get(api + '/plataforma/sesion', {
      headers: { Authorization: 'Bearer ' + jwt }
    });
    expect(directo.status()).toBe(403);
    for (const width of [320, 1280]) {
      await page.setViewportSize({ width, height: 840 });
      const sesion = page.waitForResponse(r =>
        r.url().includes('/plataforma/sesion') && r.request().method() === 'GET');
      await page.goto('/plataforma/auditoria-operativa-v5');
      expect((await sesion).status()).toBe(403);
      await expect(page).toHaveURL(url =>
        url.pathname === '/login' && url.searchParams.get('plataforma') === 'denegado');
      await expect(page.locator('section.audit-view')).toHaveCount(0);
      await expect(page.getByRole('heading', { name: 'Controles de ejecución y evidencia' })).toHaveCount(0);
    }
  });


  // A0.57: another private route with the same nested-main accessibility regression.
  test('A0.57 - experiencia visual JWT real: región única, Tab/Space y responsive', async ({ page }) => {
    await ingresarParaLectura(page, 'c1504_platform_only');
    const mutaciones: string[] = [];
    page.on('request', solicitud => {
      if (/^(POST|PUT|PATCH|DELETE)$/.test(solicitud.method()) &&
          solicitud.url().includes('localhost:5005')) {
        mutaciones.push(solicitud.method() + ' ' + solicitud.url());
      }
    });
    for (const width of [320, 1280]) {
      await page.setViewportSize({ width, height: 840 });
      const sesion = page.waitForResponse(r =>
        r.url().includes('/plataforma/sesion') && r.request().method() === 'GET');
      const documento = await page.goto('/plataforma/experiencia-visual-v5');
      expect(documento?.status()).toBe(200);
      expect((await sesion).status()).toBe(200);
      await expect(page.getByRole('main')).toHaveCount(1);
      const region = page.locator('section.visual-shell[aria-labelledby="visual-title"]');
      await expect(region).toHaveCount(1);
      await expect(page.getByRole('heading', { level: 1, name: 'Configuración visual permitida' })).toHaveCount(1);
      await expect(page.getByTestId('c1304-m0402-panel')).toContainText('SIN_VERIFICAR');
      const contraste = page.getByTestId('c1304-contrast');
      let foco = false;
      for (let intento = 0; intento < 120; intento++) {
        await page.keyboard.press('Tab');
        foco = await contraste.evaluate(elemento => elemento === document.activeElement);
        if (foco) break;
      }
      expect(foco, 'Tab real llega a contraste sin focus() programático').toBe(true);
      await page.keyboard.press('Space');
      await expect(contraste).toHaveAttribute('aria-pressed', 'true');
      await expect(region).toHaveClass(/visual-contrast/);
      const compacta = page.getByTestId('c1304-compact');
      let focoCompacta = false;
      for (let intento = 0; intento < 24; intento++) {
        await page.keyboard.press('Tab');
        focoCompacta = await compacta.evaluate(elemento => elemento === document.activeElement);
        if (focoCompacta) break;
      }
      expect(focoCompacta, 'Tab alcanza selector de densidad').toBe(true);
      await page.keyboard.press('Enter');
      await expect(compacta).toHaveAttribute('aria-pressed', 'true');
      await expect(region).toHaveClass(/visual-compact/);
      expect(await page.evaluate(() => document.documentElement.scrollWidth))
        .toBeLessThanOrEqual(width + 1);
    }
    expect(mutaciones, 'La UI visual solo cambia estado local, sin operaciones backend').toEqual([]);
  });

  test('A0.57 - empresa B con JWT real recibe 403 y no ve referencia visual privada', async ({ page, request }) => {
    const token = await ingresar(page, 'c1504_admin_b');
    const backend = await request.get(api + '/plataforma/sesion', {
      headers: { Authorization: 'Bearer ' + token }
    });
    expect(backend.status()).toBe(403);
    for (const width of [320, 1280]) {
      await page.setViewportSize({ width, height: 840 });
      const sesion = page.waitForResponse(r =>
        r.url().includes('/plataforma/sesion') && r.request().method() === 'GET');
      await page.goto('/plataforma/experiencia-visual-v5');
      expect((await sesion).status()).toBe(403);
      await expect(page).toHaveURL(url =>
        url.pathname === '/login' && url.searchParams.get('plataforma') === 'denegado');
      await expect(page.locator('section.visual-shell')).toHaveCount(0);
      await expect(page.getByTestId('c1304-contrast')).toHaveCount(0);
      await expect(page.getByRole('heading', { name: 'Configuración visual permitida' })).toHaveCount(0);
      expect(await page.evaluate(() => document.documentElement.scrollWidth))
        .toBeLessThanOrEqual(width + 1);
    }
  });


  // A0.59: dos pruebas R2 de alcance limitado, sin mocks ni concesiones empresariales.
  test('A0.59 - estados multicanal JWT real: vacio, lectura y responsive', async ({ page }) => {
    await ingresarParaLectura(page, 'c1504_platform_only');
    const escrituras: string[] = [];
    page.on('request', solicitud => {
      if (/^(POST|PUT|PATCH|DELETE)$/.test(solicitud.method()) &&
          solicitud.url().includes('localhost:5005')) {
        escrituras.push(solicitud.method() + ' ' + new URL(solicitud.url()).pathname);
      }
    });
    for (const width of [320, 1280]) {
      await page.setViewportSize({ width, height: 840 });
      const sesion = page.waitForResponse(r =>
        r.url().includes('/plataforma/sesion') && r.request().method() === 'GET');
      const documento = await page.goto('/plataforma/mensajeria-multicanal-v19/estados');
      expect(documento?.status()).toBe(200);
      expect((await sesion).status(), 'Autorizacion de plataforma viene del backend').toBe(200);
      await expect(page.getByRole('main')).toHaveCount(1);
      const panel = page.getByRole('region', { name: 'Estado del panel de mensajería multicanal', exact: true });
      await expect(panel).toHaveCount(1);
      await expect(panel.getByRole('heading', { level: 1, name: 'Estado del panel de mensajería multicanal', exact: true })).toHaveCount(1);
      await expect(panel).toBeVisible();
      await expect(panel).toHaveAttribute('aria-busy', 'false');
      await expect(page.getByTestId('m0402-vacio')).toContainText('Sin mensajes verificados');
      await expect(page.getByTestId('m0402-exito')).toHaveCount(0);
      await expect(page.getByTestId('m0402-error')).toHaveCount(0);
      expect(await page.evaluate(() => document.documentElement.scrollWidth))
        .toBeLessThanOrEqual(width + 1);
      const retorno = panel.getByRole('link', { name: 'Volver al panel multicanal', exact: true });
      await expect(retorno).toHaveAttribute('href', '/plataforma/mensajeria-multicanal-v19');
      for (let i = 0; i < 120 && !(await retorno.evaluate(el => el === document.activeElement)); i++) {
        await page.keyboard.press('Tab');
      }
      await expect(retorno).toBeFocused();
      await page.keyboard.press('Enter');
      await expect(page).toHaveURL(url => url.pathname === '/plataforma/mensajeria-multicanal-v19');
    }
    expect(escrituras, 'Inspeccionar estado no envia mensajes ni escribe datos').toEqual([]);
  });

  test('A0.59 - empresa B JWT real no renderiza estados privados multicanal', async ({ page, request }) => {
    const jwt = await ingresar(page, 'c1504_admin_b');
    const directo = await request.get(api + '/plataforma/sesion', {
      headers: { Authorization: 'Bearer ' + jwt }
    });
    expect(directo.status(), 'API no admite rol empresarial como plataforma').toBe(403);
    for (const width of [320, 1280]) {
      await page.setViewportSize({ width, height: 840 });
      const sesion = page.waitForResponse(r =>
        r.url().includes('/plataforma/sesion') && r.request().method() === 'GET');
      await page.goto('/plataforma/mensajeria-multicanal-v19/estados');
      expect((await sesion).status()).toBe(403);
      await expect(page).toHaveURL(url =>
        url.pathname === '/login' && url.searchParams.get('plataforma') === 'denegado');
      await expect(page.locator('section.estado-mensajeria')).toHaveCount(0);
      await expect(page.getByTestId('m0402-vacio')).toHaveCount(0);
      expect(await page.evaluate(() => document.documentElement.scrollWidth))
        .toBeLessThanOrEqual(width + 1);
    }
  });



  // A0.60: P2 a11y, ruta existente con shell main. JWT y base reales, sin HTTP mock.
  test('A0.60 - capacidades privadas: un main, region etiquetada y Tab con JWT real', async ({ page }) => {
    await ingresarParaLectura(page, 'c1504_platform_only');
    const mutaciones: string[] = [];
    page.on('request', req => {
      if (['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method()) &&
          req.url().includes('localhost:5005')) {
        mutaciones.push(req.method() + ' ' + new URL(req.url()).pathname);
      }
    });
    for (const width of [320, 1280]) {
      await page.setViewportSize({ width, height: 840 });
      const sesion = page.waitForResponse(res =>
        res.url().includes('/plataforma/sesion') && res.request().method() === 'GET');
      const documento = await page.goto('/plataforma/capacidades-estados-v19');
      expect(documento?.status()).toBe(200);
      expect((await sesion).status()).toBe(200);
      await expect(page.getByRole('main'), 'Solo el main de la shell').toHaveCount(1);
      const region = page.locator('section.estados[aria-labelledby="estados-title"]');
      await expect(region).toBeVisible();
      await expect(page.getByRole('heading', {
        level: 1, name: 'Estado de capacidades y permisos'
      })).toHaveCount(1);
      await expect(region.locator('[data-testid^="estado-"]')).toHaveCount(1);
      await expect(region.getByTestId('estado-denegado')).toHaveCount(0);
      const volver = region.getByRole('link', { name: 'Volver a plataforma' });
      let foco = false;
      for (let intento = 0; intento < 120; intento++) {
        await page.keyboard.press('Tab');
        foco = await volver.evaluate(el => el === document.activeElement);
        if (foco) break;
      }
      expect(foco, 'Tab real llega al enlace de retorno').toBe(true);
      expect(await volver.evaluate(el => parseFloat(getComputedStyle(el).outlineWidth)))
        .toBeGreaterThan(0);
      expect(await page.evaluate(() => document.documentElement.scrollWidth))
        .toBeLessThanOrEqual(width + 1);
    }
    expect(mutaciones, 'Consulta de capacidades no muta backend').toEqual([]);
  });

  test('A0.60 - empresa B con JWT firmado no ve estados globales protegidos', async ({ page, request }) => {
    const jwt = await ingresar(page, 'c1504_admin_b');
    const directo = await request.get(api + '/plataforma/sesion', {
      headers: { Authorization: 'Bearer ' + jwt }
    });
    expect(directo.status()).toBe(403);
    for (const width of [320, 1280]) {
      await page.setViewportSize({ width, height: 840 });
      const sesion = page.waitForResponse(res =>
        res.url().includes('/plataforma/sesion') && res.request().method() === 'GET');
      await page.goto('/plataforma/capacidades-estados-v19');
      expect((await sesion).status()).toBe(403);
      await expect(page).toHaveURL(url =>
        url.pathname === '/login' && url.searchParams.get('plataforma') === 'denegado');
      await expect(page.locator('section.estados')).toHaveCount(0);
      await expect(page.getByRole('heading', { name: 'Estado de capacidades y permisos' })).toHaveCount(0);
      await expect(page.locator('[data-testid^="estado-"]')).toHaveCount(0);
    }
  });



  // A0.61: ruta anteriormente no cubierta. JWT firmado, API .NET10 y MySQL8.4 efimero.
  test('A0.61 - auditoria de tenancy privada: JWT, cuatro frentes y teclado real', async ({ page }) => {
    await ingresarParaLectura(page, 'c1504_platform_only');
    const escrituras: string[] = [];
    page.on('request', req => {
      if (['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method()) &&
          req.url().includes('localhost:5005')) {
        escrituras.push(req.method() + ' ' + new URL(req.url()).pathname);
      }
    });
    for (const width of [320, 1280]) {
      await page.setViewportSize({ width, height: 840 });
      const sesion = page.waitForResponse(res =>
        res.url().includes('/plataforma/sesion') && res.request().method() === 'GET');
      const documento = await page.goto('/plataforma/auditoria-tenancy-v5');
      expect(documento?.status()).toBe(200);
      expect((await sesion).status()).toBe(200);
      await expect(page.getByRole('main')).toHaveCount(1);
      const panel = page.locator('section.tenancy-audit');
      await expect(panel).toBeVisible();
      await expect(panel.getByRole('heading', { level: 1, name: 'Fronteras de aislamiento y evidencia' })).toBeVisible();
      await expect(panel.locator('ol.fronteras > li')).toHaveCount(4);
      await expect(panel.getByText('NO_MEDIDO', { exact: false })).toBeVisible();
      const saltar = panel.getByRole('link', { name: 'Saltar a los cuatro frentes de revisión' });
      let alcanzado = false;
      for (let i = 0; i < 120; i++) {
        await page.keyboard.press('Tab');
        alcanzado = await saltar.evaluate(el => el === document.activeElement);
        if (alcanzado) break;
      }
      expect(alcanzado, 'Tab real debe alcanzar enlace de salto').toBe(true);
      await page.keyboard.press('Enter');
      await expect(panel.locator('#fronteras-title')).toBeFocused();
      expect(await page.evaluate(() => document.documentElement.scrollWidth))
        .toBeLessThanOrEqual(width + 1);
    }
    const revalidacion = page.waitForResponse(res =>
      res.url().includes('/plataforma/sesion') && res.request().method() === 'GET');
    await page.getByRole('button', { name: 'Revalidar sesión de auditoría de tenancy' }).click();
    expect((await revalidacion).status()).toBe(200);
    await expect(page.getByText('Sesión revalidada. Solo guía de revisión, no pentest real.')).toBeVisible();
    expect(escrituras, 'Guía privada no altera API ni ejecuta pentest').toEqual([]);
  });

  test('A0.61 - empresa B con JWT firmado no obtiene auditoria de tenancy global', async ({ page, request }) => {
    const jwt = await ingresar(page, 'c1504_admin_b');
    const directo = await request.get(api + '/plataforma/sesion', {
      headers: { Authorization: 'Bearer ' + jwt }
    });
    expect(directo.status(), 'Backend rechaza empresa sin rol global').toBe(403);
    for (const width of [320, 1280]) {
      await page.setViewportSize({ width, height: 840 });
      const sesion = page.waitForResponse(res =>
        res.url().includes('/plataforma/sesion') && res.request().method() === 'GET');
      await page.goto('/plataforma/auditoria-tenancy-v5');
      expect((await sesion).status()).toBe(403);
      await expect(page).toHaveURL(url =>
        url.pathname === '/login' && url.searchParams.get('plataforma') === 'denegado');
      await expect(page.locator('section.tenancy-audit')).toHaveCount(0);
      await expect(page.getByRole('heading', { name: 'Fronteras de aislamiento y evidencia' })).toHaveCount(0);
      await expect(page.locator('ol.fronteras > li')).toHaveCount(0);
    }
  });


  // A0.62: una firma JWT alterada debe perder autoridad global en HTTP y navegador.
  test('A0.62 - JWT adulterado pierde ruta privada de auditoria tenancy', async ({ page, request }) => {
    const jwt = await ingresar(page, 'c1504_platform_only');
    const autorizada = await request.get(api + '/plataforma/sesion', {
      headers: { Authorization: 'Bearer ' + jwt }
    });
    expect(autorizada.status()).toBe(200);
    const partes = jwt.split('.');
    const firma = partes[2];
    expect(firma.length).toBeGreaterThan(20);
    const alterada = (firma[0] === 'A' ? 'B' : 'A') + firma.slice(1);
    const jwtFalso = [partes[0], partes[1], alterada].join('.');
    const denegada = await request.get(api + '/plataforma/sesion', {
      headers: { Authorization: 'Bearer ' + jwtFalso }
    });
    expect([401, 403], 'Servidor debe rechazar firma JWT no autentica').toContain(denegada.status());

    for (const width of [320, 1280]) {
      await page.setViewportSize({ width, height: 840 });
      await page.evaluate(token => localStorage.setItem('solqaryn_token', token), jwtFalso);
      await page.goto('/plataforma/auditoria-tenancy-v5');
      await expect(page).toHaveURL(/\/login(?:\?|$)/);
      await expect(page.locator('section.tenancy-audit')).toHaveCount(0);
      await expect(page.getByRole('heading', {
        name: 'Fronteras de aislamiento y evidencia'
      })).toHaveCount(0);
      expect(await page.evaluate(() => document.documentElement.scrollWidth))
        .toBeLessThanOrEqual(width + 1);
      if (width === 320) await ingresar(page, 'c1504_platform_only');
    }
  });

  // A0.63: JWT firmado tenant A no equivale a permiso de plataforma.
  test('A0.63 - empresa A JWT real no obtiene auditoria de tenancy global', async ({ page, request }) => {
    const jwt = await ingresar(page, 'c1504_admin_a');
    const directo = await request.get(api + '/plataforma/sesion', {
      headers: { Authorization: 'Bearer ' + jwt }
    });
    expect(directo.status(), 'Rol empresarial A no es permiso global').toBe(403);
    for (const width of [320, 1280]) {
      await page.setViewportSize({ width, height: 840 });
      const sesion = page.waitForResponse(res =>
        res.url().includes('/plataforma/sesion') && res.request().method() === 'GET');
      await page.goto('/plataforma/auditoria-tenancy-v5');
      expect((await sesion).status()).toBe(403);
      await expect(page).toHaveURL(url =>
        url.pathname === '/login' && url.searchParams.get('plataforma') === 'denegado');
      await expect(page.locator('section.tenancy-audit')).toHaveCount(0);
      await expect(page.getByRole('heading', { name: 'Fronteras de aislamiento y evidencia' })).toHaveCount(0);
      await expect(page.locator('ol.fronteras > li')).toHaveCount(0);
      expect(await page.evaluate(() => document.documentElement.scrollWidth))
        .toBeLessThanOrEqual(width + 1);
    }
  });


  // A0.64: alcance R2 test-only; un usuario global autenticado debe acceder sin mouse.
  test('A0.64 - revalidación privada de tenancy por Tab y Enter reales', async ({ page }) => {
    await ingresarParaLectura(page, 'c1504_platform_only');
    const mutaciones: string[] = [];
    page.on('request', req => {
      if (/^(POST|PUT|PATCH|DELETE)$/.test(req.method()) &&
          req.url().includes('localhost:5005')) {
        mutaciones.push(req.method() + ' ' + new URL(req.url()).pathname);
      }
    });
    for (const width of [320, 1280]) {
      await page.setViewportSize({ width, height: 840 });
      const sesion = page.waitForResponse(res =>
        res.url().includes('/plataforma/sesion') && res.request().method() === 'GET');
      const documento = await page.goto('/plataforma/auditoria-tenancy-v5');
      expect(documento?.status()).toBe(200);
      expect((await sesion).status()).toBe(200);
      const region = page.locator('section.tenancy-audit');
      await expect(region).toBeVisible();
      await expect(page.getByRole('main')).toHaveCount(1);
      const boton = page.getByRole('button', { name: 'Revalidar sesión de auditoría de tenancy' });
      await expect(boton).toBeVisible();
      let foco = false;
      for (let intento = 0; intento < 120; intento++) {
        await page.keyboard.press('Tab');
        foco = await boton.evaluate(el => el === document.activeElement);
        if (foco) break;
      }
      expect(foco, 'Tab llega al control sin .focus() artificial').toBe(true);
      const revalidacion = page.waitForResponse(res =>
        res.url().includes('/plataforma/sesion') && res.request().method() === 'GET');
      await page.keyboard.press('Enter');
      expect((await revalidacion).status()).toBe(200);
      await expect(page.getByText('Sesión revalidada. Solo guía de revisión, no pentest real.'))
        .toBeVisible();
      expect(await page.evaluate(() => document.documentElement.scrollWidth))
        .toBeLessThanOrEqual(width + 1);
    }
    expect(mutaciones, 'Tab y Enter solo provocan GET y no mutan recursos empresariales').toEqual([]);
  });


  // A0.65: region viva y salto accesible con JWT firmado, sin autorizacion simulada.
  test('A0.65 - acceso a frentes por teclado y anuncio de sesión', async ({ page }) => {
    await ingresarParaLectura(page, 'c1504_platform_only');
    const mutaciones: string[] = [];
    page.on('request', req => {
      if (/^(POST|PUT|PATCH|DELETE)$/.test(req.method()) &&
          req.url().includes('localhost:5005')) {
        mutaciones.push(req.method() + ' ' + new URL(req.url()).pathname);
      }
    });
    for (const width of [320, 1280]) {
      await page.setViewportSize({ width, height: 840 });
      const sesion = page.waitForResponse(res =>
        res.url().includes('/plataforma/sesion') && res.request().method() === 'GET');
      const documento = await page.goto('/plataforma/auditoria-tenancy-v5');
      expect(documento?.status()).toBe(200);
      expect((await sesion).status()).toBe(200);
      const estado = page.locator('section.tenancy-audit section.estado');
      await expect(estado).toHaveAttribute('aria-live', 'polite');
      await expect(estado).toHaveAttribute('aria-atomic', 'true');
      await expect(estado).toHaveAttribute('aria-busy', 'false');
      await expect(estado.getByRole('status')).toContainText('Sesión verificada');
      const salto = page.getByRole('link', { name: 'Saltar a los cuatro frentes de revisión' });
      await expect(salto).toBeVisible();
      let alcanzado = false;
      for (let intento = 0; intento < 160; intento++) {
        await page.keyboard.press('Tab');
        alcanzado = await salto.evaluate(el => el === document.activeElement);
        if (alcanzado) break;
      }
      expect(alcanzado, 'Tab llega al enlace sin .focus() artificial').toBe(true);
      await page.keyboard.press('Enter');
      await expect(page.locator('#fronteras-title')).toBeFocused();
      await expect(page.locator('ol.fronteras')).toHaveAttribute('aria-labelledby', 'fronteras-title');
      await expect(page.locator('ol.fronteras li')).toHaveCount(4);
      await expect(page).toHaveURL(/\/plataforma\/auditoria-tenancy-v5$/);
      expect(await page.evaluate(() => document.documentElement.scrollWidth))
        .toBeLessThanOrEqual(width + 1);
    }
    expect(mutaciones, 'Navegacion accesible solo lectura no muta API').toEqual([]);
  });


  // A0.66: inventario AST de rutas de plataforma (contrato estatico, no prueba HTTP).
  test('A0.66 - todas las rutas privadas directas de plataforma conservan guard y nombre unico', async () => {
    const { existsSync, readFileSync } = await import('node:fs');
    const { resolve } = await import('node:path');
    const ts = await import('typescript');
    const sourcePath = [
      resolve(process.cwd(), 'src/app/app.routes.ts'),
      resolve(process.cwd(), 'frontend/src/app/app.routes.ts')
    ].find(p => existsSync(p));
    expect(sourcePath, 'app.routes.ts debe estar presente en el checkout exact-SHA').toBeDefined();
    const sourceText = readFileSync(sourcePath!, 'utf8');
    const ast = ts.createSourceFile(sourcePath!, sourceText, ts.ScriptTarget.Latest, true);
    const catalogo: { ruta: string; guard: boolean }[] = [];
    const visit = (node: import('typescript').Node): void => {
      if (ts.isObjectLiteralExpression(node)) {
        const property = (name: string) => node.properties.find(p =>
          ts.isPropertyAssignment(p) && p.name.getText(ast) === name);
        const path = property('path');
        if (path && ts.isPropertyAssignment(path) &&
            ts.isStringLiteral(path.initializer) &&
            (path.initializer.text === 'plataforma' ||
             path.initializer.text.startsWith('plataforma/'))) {
          const route = path.initializer.text;
          const guardProp = property('canActivate');
          const guard = Boolean(guardProp && ts.isPropertyAssignment(guardProp) &&
            ts.isArrayLiteralExpression(guardProp.initializer) &&
            guardProp.initializer.elements.some(e => ts.isIdentifier(e) &&
              e.text === 'plataformaGuard'));
          catalogo.push({ ruta: route, guard });
        }
      }
      ts.forEachChild(node, visit);
    };
    visit(ast);
    expect(catalogo.length, 'baseline de 24 rutas privadas de plataforma').toBeGreaterThanOrEqual(24);
    const noGuard = catalogo.filter(x => !x.guard).map(x => x.ruta);
    expect(noGuard, 'toda ruta de plataforma debe conservar plataformaGuard').toEqual([]);
    const nombres = catalogo.map(x => x.ruta);
    expect(new Set(nombres).size, 'sin rutas de plataforma duplicadas').toBe(nombres.length);
    expect(nombres).toContain('plataforma/auditoria-ux-v5');
    expect(nombres).toContain('plataforma/auditoria-tenancy-v5');
    expect(nombres).toContain('plataforma');
    expect([...rutasContrastePlataforma].sort(), 'Cobertura de contraste sin rutas omitidas ni obsoletas')
      .toEqual(nombres.map(ruta => '/' + ruta).sort());
    // No hay certificacion de UX/routing de lazy modules, JWT HTTP ni backend RBAC en esta prueba.
  });


  // A0.67: ocho arrays ERP importados; solo contrato estatico, no autorizacion runtime.
  test('A0.67 - 51 rutas ERP importadas preservan autenticacion, RBAC y contrato de permisos', async () => {
    const { existsSync, readFileSync } = await import('node:fs');
    const { resolve } = await import('node:path');
    const ts = await import('typescript');
    const archivos = [
      'features/inventario/ajustes.routes.ts',
      'features/compras/facturas-proveedor/facturas-proveedor.routes.ts',
      'features/pedidos-venta/pedidos-venta.routes.ts',
      'features/inventario/transferencias.routes.ts',
      'features/inventario/conteos.routes.ts',
      'features/inventario/reservas.routes.ts',
      'features/finanzas/cuentas-por-cobrar/cuentas-por-cobrar.routes.ts',
      'features/finanzas/cuentas-por-pagar/cuentas-por-pagar.routes.ts'
    ];
    const registros: { archivo: string; ruta: string; auth: boolean; rbac: boolean; metadata: boolean }[] = [];
    for (const archivo of archivos) {
      const fuente = [
        resolve(process.cwd(), 'src/app', archivo),
        resolve(process.cwd(), 'frontend/src/app', archivo)
      ].find(existsSync);
      expect(fuente, 'No ocultar fuente de ruta privada: ' + archivo).toBeDefined();
      const ast = ts.createSourceFile(fuente!, readFileSync(fuente!, 'utf8'), ts.ScriptTarget.Latest, true);
      const propiedad = (obj: import('typescript').ObjectLiteralExpression, nombre: string) =>
        obj.properties.find(p => ts.isPropertyAssignment(p) &&
          (ts.isIdentifier(p.name) || ts.isStringLiteral(p.name)) && p.name.text === nombre);
      const visita = (nodo: import('typescript').Node): void => {
        if (ts.isObjectLiteralExpression(nodo)) {
          const path = propiedad(nodo, 'path');
          if (path && ts.isPropertyAssignment(path) && ts.isStringLiteral(path.initializer)) {
            const can = propiedad(nodo, 'canActivate');
            const guards = can && ts.isPropertyAssignment(can) &&
              ts.isArrayLiteralExpression(can.initializer)
                ? can.initializer.elements.filter(ts.isIdentifier).map(x => x.text) : [];
            const data = propiedad(nodo, 'data');
            const metadata = Boolean(data && ts.isPropertyAssignment(data) &&
              ts.isObjectLiteralExpression(data.initializer) &&
              ['modulo', 'accion'].every(campo => {
                const v = propiedad(data.initializer as import('typescript').ObjectLiteralExpression, campo);
                return Boolean(v && ts.isPropertyAssignment(v) &&
                  ts.isStringLiteral(v.initializer) && v.initializer.text.trim().length);
              }));
            registros.push({ archivo, ruta: path.initializer.text,
              auth: guards.includes('authGuard'),
              rbac: guards.includes('permisoGuard'), metadata });
          }
        }
        ts.forEachChild(nodo, visita);
      };
      visita(ast);
    }
    expect(registros.length, 'baseline de 51 declaraciones ERP importadas').toBeGreaterThanOrEqual(51);
    expect(registros.filter(x => !x.auth || !x.rbac || !x.metadata),
      'sin ruta ERP sin guard o metadatos de permiso').toEqual([]);
    expect(new Set(registros.map(x => x.ruta)).size,
      'sin ambiguedad de rutas ERP importadas').toBe(registros.length);
    expect(registros.some(x => x.ruta.includes(':id'))).toBe(true);
    // No demuestra llamadas HTTP, JWT valido, permisos efectivos, accesibilidad o UX de 160 pantallas.
  });


  // A0.68: rutas ERP importadas, JWT firmado y aislamiento real del tenant.
  // No hay page.route, respuestas HTTP fabricadas ni cambios de permisos en datos productivos.
  for (const destino of [
    { nombre: 'ajustes-inventario', ruta: '/inventario/ajustes' },
    { nombre: 'transferencias', ruta: '/inventario/transferencias' },
    { nombre: 'pedidos-venta', ruta: '/pedidos-venta' },
    { nombre: 'facturas-proveedor', ruta: '/facturas-proveedor' },
    { nombre: 'cuentas-por-pagar', ruta: '/cuentas-por-pagar' },
    { nombre: 'conteos-inventario', ruta: '/inventario/conteos' },
    { nombre: 'reservas-inventario', ruta: '/inventario/reservas' },
    { nombre: 'cuentas-por-cobrar', ruta: '/cuentas-por-cobrar' }
  ]) {
    for (const ancho of [320, 1280]) {
      test(`A0.68 - tenant B no suplanta A en ${destino.nombre} a ${ancho}px`, async ({ page, request }) => {
        await page.setViewportSize({ width: ancho, height: 840 });
        // Complete the authenticated tenant selector before changing its persisted
        // intent; login's HTTP response alone does not finish that asynchronous flow.
        const jwt = await ingresarParaLectura(page, 'c1504_admin_b');
        await expect.poll(() => page.evaluate(() =>
          localStorage.getItem('solqaryn_empresa_solicitada_id')),
          { message: 'Contexto inicial B materializado por la sesion real' }).toBe('2');
        const headers = { Authorization: 'Bearer ' + jwt };
        const propia = await request.get(api + '/tenant-context/2', { headers });
        expect(propia.status(), 'Empresa B valida con JWT y MySQL reales').toBe(200);
        expect((await propia.json())?.data?.empresaId).toBe(2);
        const ajena = await request.get(api + '/tenant-context/1', { headers });
        expect([403, 404], 'Backend deniega empresa A ajena').toContain(ajena.status());

        // localStorage es una solicitud, nunca fuente de autoridad de tenancy.
        // La recarga de la ruta exige materializar de nuevo contexto en el backend.
        await page.evaluate(() => localStorage.setItem('solqaryn_empresa_solicitada_id', '1'));
        const bloqueo = page.waitForResponse(res =>
          res.url().includes('/tenant-context/1') && res.request().method() === 'GET');
        await page.goto(destino.ruta);
        expect([403, 404], 'Revalidacion HTTP no concede tenant A').toContain((await bloqueo).status());
        await expect(page).toHaveURL(url => url.pathname === '/login');
        const scroll = await page.evaluate(() => document.documentElement.scrollWidth);
        expect(scroll, 'Login de acceso denegado no desborda').toBeLessThanOrEqual(ancho + 1);
      });
    }
  }

  // A0.68Q: una membresía válida no levanta la cuarentena P0 de rutas no habilitadas.
  for (const endpoint of ['/conteos-inventario', '/reservas-inventario', '/cuentas-por-cobrar']) {
    for (const empresa of [{ id: 1, usuario: 'c1504_admin_a' }, { id: 2, usuario: 'c1504_admin_b' }]) {
      test(`A0.68Q - cuarentena real ${endpoint} con empresa propia ${empresa.id}`, async ({ page, request }) => {
        const jwt = await ingresarConJwtRealParaGuard(page, request, empresa.usuario);
        const headers = { Authorization: 'Bearer ' + jwt, 'X-Empresa-Id': String(empresa.id) };
        const propia = await request.get(api + '/tenant-context/' + empresa.id, { headers });
        expect(propia.status()).toBe(200);
        expect((await propia.json())?.data?.empresaId).toBe(empresa.id);
        const respuesta = await request.get(api + endpoint, { headers });
        expect(respuesta.status()).toBe(503);
        const cuerpo = await respuesta.json();
        expect(cuerpo.success).toBe(false);
        expect(cuerpo.code).toBe('TENANT_DATA_ISOLATION_REQUIRED');
        expect(cuerpo.data).toBeUndefined();
        expect(respuesta.headers()['cache-control']).toContain('no-store');
      });
    }
  }

  // A0.68S: la ruta real no debe montar CxC cuando la proyeccion server-side la mantiene en cuarentena.
  for (const empresa of [{ id: 1, usuario: 'c1504_admin_a' }, { id: 2, usuario: 'c1504_admin_b' }]) {
    test(`A0.68S - guard CxC real conserva cuarentena empresa ${empresa.id}`, async ({ page, request }) => {
      const jwt = await ingresarConJwtRealParaGuard(page, request, empresa.usuario);
      const headers = { Authorization: 'Bearer ' + jwt, 'X-Empresa-Id': String(empresa.id) };
      const pathPermisos = '/permisos/mis-permisos/empresa/' + empresa.id;
      const permisos = await request.get(api + pathPermisos, { headers });
      expect(permisos.status()).toBe(200);
      const cuerpo = await permisos.json();
      expect(cuerpo.success).toBe(true);
      expect(cuerpo.data.operacionMultiEmpresaRestringida).toBe(true);
      expect(cuerpo.data.rutasHabilitadas).not.toContain('cuentas-por-cobrar');
      const rutas = cuerpo.data.rutasHabilitadas as string[];
      const consultas: string[] = [];
      page.on('request', req => {
        if (req.method() === 'GET' && ['fetch', 'xhr'].includes(req.resourceType()) &&
            new URL(req.url()).pathname === '/cuentas-por-cobrar') consultas.push(req.url());
      });
      const permisosNavegador = page.waitForResponse(res =>
        new URL(res.url()).pathname === pathPermisos && res.request().method() === 'GET');
      await page.goto('/cuentas-por-cobrar');
      const respuestaNavegador = await permisosNavegador;
      expect(respuestaNavegador.status()).toBe(200);
      expect((await respuestaNavegador.json()).data.rutasHabilitadas).not.toContain('cuentas-por-cobrar');
      await expect(page).toHaveURL(url => url.pathname === '/perfil' || rutas.includes(url.pathname.slice(1)));
      await expect(page.locator('app-cuentas-por-cobrar')).toHaveCount(0);
      expect(consultas).toEqual([]);
    });
  }

  // A0.69: evidencia incremental de reflujo a 200% sobre superficies globales
  // autenticas: JWT firmado, HTTP .NET y MySQL descartable, sin page.route.
  test('A0.69 - reflujo 200% y foco visible por teclado en 5 superficies JWT reales', async ({ page, request }) => {
    const jwt = await ingresarParaLectura(page, 'c1504_platform_only');
    const probe = await request.get(api + '/plataforma/sesion', {
      headers: { Authorization: 'Bearer ' + jwt }
    });
    expect(probe.status(), 'JWT firmado y rol plataforma verificados en API real').toBe(200);
    const mutaciones: string[] = [];
    page.on('request', req => {
      if (req.url().includes('localhost:5005') &&
          /^(POST|PUT|PATCH|DELETE)$/.test(req.method())) {
        mutaciones.push(req.method() + ' ' + new URL(req.url()).pathname);
      }
    });
    for (const ruta of [
      '/plataforma/auditoria-tenancy-v5',
      '/plataforma/observabilidad-v5',
      '/plataforma/capacidades-estados-v19',
      '/plataforma/cobertura-v5',
      '/plataforma/auditoria-operativa-v5'
    ]) {
      for (const width of [320, 390, 768, 1280, 1440]) {
        await page.setViewportSize({ width, height: 840 });
        const sesion = page.waitForResponse(r =>
          r.url().includes('/plataforma/sesion') && r.request().method() === 'GET');
        const respuesta = await page.goto(ruta);
        expect(respuesta?.status(), 'Angular dev local accesible').toBe(200);
        expect((await sesion).status(), 'Backend JWT firmado autoriza plataforma').toBe(200);
        await expect(page).toHaveURL(url => url.pathname === ruta);
        await expect(page.getByRole('main')).toHaveCount(1);
        const raizAntes = await page.locator('html').evaluate(el =>
          parseFloat(getComputedStyle(el).fontSize));
        expect(raizAntes, 'font-size inicial cuantificable').toBeGreaterThan(0);
        await page.evaluate(() => { document.documentElement.style.fontSize = '200%'; });
        const raizDespues = await page.locator('html').evaluate(el =>
          parseFloat(getComputedStyle(el).fontSize));
        expect(raizDespues, 'texto raiz realmente ampliado, no solo estilo declarado')
          .toBeGreaterThanOrEqual(raizAntes * 1.9);
        const dimensiones = await page.evaluate(() => {
          const viewport = document.documentElement.clientWidth;
          const excedentes = Array.from(document.querySelectorAll('.plataforma *'))
            .filter(el => el.getBoundingClientRect().right > viewport + 2)
            .slice(0, 8).map(el => el.tagName.toLowerCase() + '.' +
              String(el.getAttribute('class') || '').replace(/\\s+/g, '.').slice(0, 90));
          return {
            contenido: document.documentElement.scrollWidth,
            viewport,
            excedentes
          };
        });
        const diagnostico = dimensiones.contenido > dimensiones.viewport + 2
          ? await page.evaluate(() => ({
              html: document.documentElement.scrollWidth,
              body: document.body.scrollWidth,
              main: document.querySelector('main')?.scrollWidth,
              tarjeta: document.querySelector('.v5-card--coverage')?.getBoundingClientRect().right,
              region: document.querySelector('.v5-coverage-scroll')?.getBoundingClientRect().right
            })) : null;
        expect(dimensiones.contenido,
          'reflujo sin scroll lateral a 200%: ' + ruta + ' ' + width +
          ' elementos_desbordados=' + JSON.stringify(dimensiones.excedentes) +
          ' limites=' + JSON.stringify(diagnostico))
          .toBeLessThanOrEqual(dimensiones.viewport + 2);
        if (ruta === '/plataforma/cobertura-v5' && width <= 390) {
          const zona = page.locator('.v5-coverage-scroll');
          const recorte = await page.locator('.v5-card--coverage')
            .evaluate(el => getComputedStyle(el).overflowX);
          expect(recorte, 'recorte solo en tarjeta, no sobre el body').toBe('clip');
          expect(await zona.evaluate(el => getComputedStyle(el).overflowX),
            'tabla ancha sigue con desplazamiento horizontal propio').toBe('auto');
          const caja = await zona.evaluate(el => {
            const b = el.getBoundingClientRect();
            return {
              izquierda: b.left,
              derecha: b.right,
              viewport: document.documentElement.clientWidth,
              disponible: el.clientWidth,
              total: el.scrollWidth,
              desbordeDocumento: document.documentElement.scrollWidth
            };
          });
          expect(caja.izquierda, 'matriz local no sale del borde izquierdo').toBeGreaterThanOrEqual(-2);
          expect(caja.derecha, 'matriz local no sobresale del viewport').toBeLessThanOrEqual(caja.viewport + 2);
          expect(caja.total, 'tabla conserva columnas completas desplazables').toBeGreaterThan(caja.disponible);
          await zona.evaluate(el => { el.scrollLeft = el.scrollWidth; });
          expect(await zona.evaluate(el => el.scrollLeft), 'desplazamiento horizontal queda dentro de la tabla')
            .toBeGreaterThan(0);
          expect(caja.desbordeDocumento, 'tabla local no desplaza body').toBeLessThanOrEqual(caja.viewport + 2);
        }
        let focoVisible = false;
        for (let intento = 0; intento < 120; intento++) {
          await page.keyboard.press('Tab');
          focoVisible = await page.evaluate(() => {
            const el = document.activeElement as HTMLElement | null;
            if (!el || el === document.body) return false;
            const rect = el.getBoundingClientRect();
            const css = getComputedStyle(el);
            return rect.width > 0 && rect.height > 0 &&
              css.visibility !== 'hidden' && css.display !== 'none' &&
              (parseFloat(css.outlineWidth) > 0 || css.boxShadow !== 'none');
          });
          if (focoVisible) break;
        }
        expect(focoVisible, 'foco perceptible por Tab real a 200%: ' + ruta).toBe(true);
      }
    }
    expect(mutaciones, 'navegacion y reflujo no modifican datos').toEqual([]);
  });


  // A0.70: cuatro guias privadas nuevas, roles reales y control de teclado sin .focus().
  // Incremento positivo R2 en CI: JWT firmado, backend HTTP y MySQL 8.4 efimero.
  test('A0.70 - cuatro guias privadas JWT reales, semantica y teclado responsive', async ({ page, request }) => {
    const jwt = await ingresarParaLectura(page, 'c1504_platform_only');
    const autorizado = await request.get(api + '/plataforma/sesion', {
      headers: { Authorization: 'Bearer ' + jwt }
    });
    expect(autorizado.status(), 'La autoridad procede del backend real').toBe(200);
    const mutaciones: string[] = [];
    page.on('request', req => {
      if (req.url().includes('localhost:5005') &&
          /^(POST|PUT|PATCH|DELETE)$/.test(req.method())) {
        mutaciones.push(req.method() + ' ' + new URL(req.url()).pathname);
      }
    });
    for (const destino of [
          {
                "path": "/plataforma/continuidad-operativa-v5",
                "heading": "Controles de recuperación y aislamiento",
                "link": "Regresar a plataforma"
          },
          {
                "path": "/plataforma/revision-amenazas-v5",
                "heading": "Verificaciones de acceso y abuso",
                "link": "Volver a administración de plataforma"
          },
          {
                "path": "/plataforma/respuesta-incidentes-v5",
                "heading": "Respuesta, revocación y recuperación segura",
                "link": "Regresar a plataforma"
          },
          {
                "path": "/plataforma/gobierno-cambios-v5",
                "heading": "Decisiones y controles V5",
                "link": "Volver a administración de plataforma"
          }
    ]) {
      for (const ancho of [375, 1280]) {
        await page.setViewportSize({ width: ancho, height: 840 });
        const sesion = page.waitForResponse(res =>
          res.url().includes('/plataforma/sesion') && res.request().method() === 'GET');
        const navegacion = await page.goto(destino.path);
        expect(navegacion?.status(), destino.path + ' Angular localhost').toBe(200);
        expect((await sesion).status(), destino.path + ' JWT autorizado').toBe(200);
        await expect(page).toHaveURL(url => url.pathname === destino.path);
        await expect(page.getByRole('heading', { name: destino.heading, level: 1 })).toBeVisible();
        const regreso = page.getByRole('link', { name: destino.link });
        await expect(regreso).toBeVisible();
        const dimensiones = await page.evaluate(() => ({
          documento: document.documentElement.scrollWidth,
          viewport: document.documentElement.clientWidth
        }));
        expect(dimensiones.documento, 'no overflow horizontal: ' + destino.path + ' ' + ancho)
          .toBeLessThanOrEqual(dimensiones.viewport + 2);
        let alcanzable = false;
        for (let i = 0; i < 120; i++) {
          await page.keyboard.press('Tab');
          alcanzable = await regreso.evaluate(el => el === document.activeElement);
          if (alcanzable) break;
        }
        expect(alcanzable, 'Tab fisico debe alcanzar regreso: ' + destino.path).toBe(true);
      }
    }
    expect(mutaciones, 'La auditoria de lectura no muta recursos de API').toEqual([]);
  });


  // A0.71: regresion negativa genuina de acceso a cuatro rutas globales privadas.
  // JWT de tenant A/B emitido por la API real, permiso comercial no implica permiso plataforma.
  // MySQL 8.4 efimero, HTTP sin interceptores, navegacion Chromium y vista denegada.
  for (const destino of [
    { ruta: '/plataforma/continuidad-operativa-v5', titulo: 'Controles de recuperación y aislamiento' },
    { ruta: '/plataforma/revision-amenazas-v5', titulo: 'Verificaciones de acceso y abuso' },
    { ruta: '/plataforma/respuesta-incidentes-v5', titulo: 'Respuesta, revocación y recuperación segura' },
    { ruta: '/plataforma/gobierno-cambios-v5', titulo: 'Decisiones y controles V5' }
  ]) {
    for (const identidad of [
      { usuario: 'c1504_admin_a', empresaId: 1 },
      { usuario: 'c1504_admin_b', empresaId: 2 }
    ]) {
      for (const ancho of [375, 1280]) {
        test(`A0.71 - empresa ${identidad.empresaId} sin rol plataforma no abre ${destino.ruta} a ${ancho}px`,
          async ({ page, request }) => {
          await page.setViewportSize({ width: ancho, height: 840 });
          // Completar el selector y su POST personal de preferencia durante
          // el login, ANTES de auditar si la navegación denegada escribe datos.
          const jwt = await ingresarParaLectura(page, identidad.usuario);
          const headers = { Authorization: 'Bearer ' + jwt };
          const propio = await request.get(api + '/tenant-context/' + identidad.empresaId, { headers });
          expect(propio.status(), 'Empresa valida con JWT firmado/MySQL reales').toBe(200);
          const plataforma = await request.get(api + '/plataforma/sesion', { headers });
          expect(plataforma.status(), 'Un tenant admin no posee permiso de plataforma').toBe(403);
          const mutaciones: string[] = [];
          page.on('request', req => {
            if (req.url().includes('localhost:5005') &&
              /^(POST|PUT|PATCH|DELETE)$/.test(req.method())) {
              mutaciones.push(req.method() + ' ' + new URL(req.url()).pathname);
            }
          });
          const rechazo = page.waitForResponse(res =>
            res.url().includes('/plataforma/sesion') && res.request().method() === 'GET');
          await page.goto(destino.ruta);
          expect((await rechazo).status(), 'La ruta privada consulta backend real').toBe(403);
          await expect(page).toHaveURL(/\/login\?plataforma=denegado/);
          // Ni selector ni POST de preferencia pueden activarse sin intervención
          // explícita tras la denegación de privilegio de plataforma.
          await expect(page.locator('app-tenant-selector')).toHaveCount(0);
          await expect(page.getByRole('heading', { name: destino.titulo })).toHaveCount(0);
          const contenido = await page.evaluate(() => document.documentElement.scrollWidth);
          expect(contenido, 'Sin desborde en pantalla de denegacion').toBeLessThanOrEqual(ancho + 2);
          expect(mutaciones, 'Una lectura denegada no modifica recursos protegidos').toEqual([]);
        });
      }
    }
  }

  // A0.72: firma JWT manipulada no permite exfiltrar cuatro guias globales.
  // Casos adversariales en Chromium/API .NET/MySQL 8.4 efimeros; no se falsifica HTTP.
  for (const destino of [
    { ruta: '/plataforma/continuidad-operativa-v5', titulo: 'Controles de recuperación y aislamiento' },
    { ruta: '/plataforma/revision-amenazas-v5', titulo: 'Verificaciones de acceso y abuso' },
    { ruta: '/plataforma/respuesta-incidentes-v5', titulo: 'Respuesta, revocación y recuperación segura' },
    { ruta: '/plataforma/gobierno-cambios-v5', titulo: 'Decisiones y controles V5' }
  ]) {
    for (const ancho of [375, 1280]) {
      test(`A0.72 - JWT con firma alterada denegado en ${destino.ruta} a ${ancho}px`,
        async ({ page, request }) => {
          await page.setViewportSize({ width: ancho, height: 840 });
          const jwt = await ingresarParaLectura(page, 'c1504_platform_only');
          const autentica = await request.get(api + '/plataforma/sesion', {
            headers: { Authorization: 'Bearer ' + jwt }
          });
          expect(autentica.status(), 'JWT original autorizado por backend real').toBe(200);
          const partes = jwt.split('.');
          expect(partes).toHaveLength(3);
          const firma = partes[2];
          expect(firma.length).toBeGreaterThan(20);
          const rota = (firma[0] === 'A' ? 'B' : 'A') + firma.slice(1);
          const falsificado = [partes[0], partes[1], rota].join('.');
          const denegada = await request.get(api + '/plataforma/sesion', {
            headers: { Authorization: 'Bearer ' + falsificado }
          });
          expect([401, 403], 'Servidor no debe aceptar firma falsa').toContain(denegada.status());
          const mutaciones: string[] = [];
          page.on('request', req => {
            if (req.url().includes('localhost:5005') &&
                /^(POST|PUT|PATCH|DELETE)$/.test(req.method())) {
              mutaciones.push(req.method() + ' ' + new URL(req.url()).pathname);
            }
          });
          await page.evaluate(token => localStorage.setItem('solqaryn_token', token), falsificado);
          await page.goto(destino.ruta);
          await expect(page).toHaveURL(/\/login(?:[?#]|$)/);
          await expect(page.getByRole('heading', { name: destino.titulo })).toHaveCount(0);
          await expect(page.getByRole('textbox', { name: 'Nombre de usuario' })).toBeVisible();
          await expect(page.locator('input[formcontrolname="password"]')).toBeVisible();
          expect(await page.evaluate(() => document.documentElement.scrollWidth),
            'Login de rechazo sin desbordes').toBeLessThanOrEqual(ancho + 2);
          expect(mutaciones, 'La firma inválida no habilita escritura en API').toEqual([]);
        });
    }
  }

  // A0.73: ataque distinto al cambio de firma (A0.72): cabecera "alg":"none"
  // y firma ausente. API real debe fallar cerrada sin fuga UX ni mutaciones.
  for (const destino of [
    { ruta: '/plataforma/continuidad-operativa-v5', titulo: 'Controles de recuperación y aislamiento' },
    { ruta: '/plataforma/revision-amenazas-v5', titulo: 'Verificaciones de acceso y abuso' },
    { ruta: '/plataforma/respuesta-incidentes-v5', titulo: 'Respuesta, revocación y recuperación segura' },
    { ruta: '/plataforma/gobierno-cambios-v5', titulo: 'Decisiones y controles V5' }
  ]) {
    for (const ancho of [375, 1280]) {
      test(`A0.73 - JWT sin firma alg none denegado en ${destino.ruta} a ${ancho}px`,
        async ({ page, request }) => {
          await page.setViewportSize({ width: ancho, height: 840 });
          const jwt = await ingresarParaLectura(page, 'c1504_platform_only');
          const autorizada = await request.get(api + '/plataforma/sesion', {
            headers: { Authorization: 'Bearer ' + jwt }
          });
          expect(autorizada.status(), 'Control: JWT real firmado funciona').toBe(200);
          const partes = jwt.split('.');
          expect(partes).toHaveLength(3);
          const cabeceraSinAlgoritmo = 'eyJhbGciOiJub25lIiwidHlwIjoiSldUIn0';
          const sinFirma = cabeceraSinAlgoritmo + '.' + partes[1] + '.';
          const denegada = await request.get(api + '/plataforma/sesion', {
            headers: { Authorization: 'Bearer ' + sinFirma }
          });
          expect([401, 403], 'ASP.NET Core nunca acepta alg none').toContain(denegada.status());
          const escrituras: string[] = [];
          page.on('request', req => {
            if (req.url().includes('localhost:5005') &&
                /^(POST|PUT|PATCH|DELETE)$/.test(req.method())) {
              escrituras.push(req.method() + ' ' + new URL(req.url()).pathname);
            }
          });
          await page.evaluate(token => localStorage.setItem('solqaryn_token', token), sinFirma);
          await page.goto(destino.ruta);
          await expect(page).toHaveURL(/\/login(?:[?#]|$)/);
          await expect(page.getByRole('heading', { name: destino.titulo })).toHaveCount(0);
          await expect(page.getByRole('textbox', { name: 'Nombre de usuario' })).toBeVisible();
          await expect(page.locator('input[formcontrolname="password"]')).toBeVisible();
          expect(await page.evaluate(() => document.documentElement.scrollWidth),
            'Reflujo 375/1280 sin datos privados').toBeLessThanOrEqual(ancho + 2);
          expect(escrituras, 'Un JWT no firmado no habilita mutaciones').toEqual([]);
        });
    }
  }

  // A0.74: regresar mediante historial del navegador tras perder JWT legitimo.
  // El contenido privado no debe resucitar de historial/cache sin reautenticacion.
  for (const ancho of [375, 1280]) {
    test('A0.74 - Back sin JWT no restaura gobierno global a ' + ancho + 'px',
      async ({ page, request }) => {
        await page.setViewportSize({ width: ancho, height: 840 });
        const jwt = await ingresar(page, 'c1504_platform_only');
        const vigente = await request.get(api + '/plataforma/sesion', {
          headers: { Authorization: 'Bearer ' + jwt }
        });
        expect(vigente.status(), 'Control firmado y autorizado con API real').toBe(200);
        await page.goto('/plataforma/gobierno-cambios-v5');
        await expect(page.getByRole('heading', { name: 'Decisiones y controles V5' })).toBeVisible();

        await page.evaluate(() => localStorage.removeItem('solqaryn_token'));
        const anonima = await request.get(api + '/plataforma/sesion');
        expect(anonima.status(), 'El backend deniega una sesion sin Bearer').toBe(401);
        await page.goto('/login');
        await page.goBack();
        await expect(page).toHaveURL(/\/login(?:[?#]|$)/);
        await expect(page.getByRole('heading', { name: 'Decisiones y controles V5' })).toHaveCount(0);
        await expect(page.getByRole('textbox', { name: 'Nombre de usuario' })).toBeVisible();
        expect(await page.evaluate(() => document.documentElement.scrollWidth),
          'Reflujo de login luego de historial').toBeLessThanOrEqual(ancho + 2);
      });
  }

  // A0.75: activar enlaces de regreso con Tab + Enter reales, sin click/focus artificial.
  // Valida cuatro superficies globales con JWT firmado y autorizacion HTTP/MySQL real.
  for (const destino of [
    { ruta: '/plataforma/continuidad-operativa-v5', titulo: 'Controles de recuperación y aislamiento', volver: 'Regresar a plataforma' },
    { ruta: '/plataforma/revision-amenazas-v5', titulo: 'Verificaciones de acceso y abuso', volver: 'Volver a administración de plataforma' },
    { ruta: '/plataforma/respuesta-incidentes-v5', titulo: 'Respuesta, revocación y recuperación segura', volver: 'Regresar a plataforma' },
    { ruta: '/plataforma/gobierno-cambios-v5', titulo: 'Decisiones y controles V5', volver: 'Volver a administración de plataforma' }
  ]) {
    test('A0.75 - Enter real vuelve desde ' + destino.ruta, async ({ page, request }) => {
      // Esperar que concluya el login y no contabilizar su POST legítimo de
      // preferencia como una escritura causada por la navegación de lectura.
      const jwt = await ingresarParaLectura(page, 'c1504_platform_only');
      const control = await request.get(api + '/plataforma/sesion', {
        headers: { Authorization: 'Bearer ' + jwt }
      });
      expect(control.status(), 'JWT firmado con privilegio global en API real').toBe(200);
      const escrituras: string[] = [];
      page.on('request', req => {
        if (req.url().includes('localhost:5005') && /^(POST|PUT|PATCH|DELETE)$/.test(req.method())) {
          escrituras.push(req.method() + ' ' + new URL(req.url()).pathname);
        }
      });
      for (const ancho of [375, 1280]) {
        await page.setViewportSize({ width: ancho, height: 840 });
        const sesion = page.waitForResponse(res =>
          res.url().includes('/plataforma/sesion') && res.request().method() === 'GET');
        await page.goto(destino.ruta);
        expect((await sesion).status(), 'Backend verifica la ruta privada').toBe(200);
        await expect(page.getByRole('heading', { level: 1, name: destino.titulo })).toBeVisible();
        const enlace = page.getByRole('link', { name: destino.volver });
        await expect(enlace).toBeVisible();
        let enfocado = false;
        for (let i = 0; i < 120; i++) {
          await page.keyboard.press('Tab');
          enfocado = await enlace.evaluate(el => el === document.activeElement);
          if (enfocado) break;
        }
        expect(enfocado, 'El enlace debe alcanzarse mediante Tab real').toBe(true);
        await page.keyboard.press('Enter');
        await expect(page).toHaveURL(url => url.pathname === '/plataforma');
        await expect(page.getByRole('heading', { level: 1, name: 'Administración global' })).toBeVisible();
        expect(await page.evaluate(() => document.documentElement.scrollWidth),
          'Navegacion por teclado sin overflow horizontal').toBeLessThanOrEqual(ancho + 2);
      }
      expect(escrituras, 'Los enlaces de solo lectura no mutan API').toEqual([]);
    });
  }


  // A0.76: una sola region main y H1 semantico en cuatro guias privadas.
  // JWT y MySQL reales solo en entorno GitHub-hosted; cero mutaciones de negocio.
  for (const destino of [
    { ruta: '/plataforma/continuidad-operativa-v5', titulo: 'Controles de recuperación y aislamiento' },
    { ruta: '/plataforma/revision-amenazas-v5', titulo: 'Verificaciones de acceso y abuso' },
    { ruta: '/plataforma/respuesta-incidentes-v5', titulo: 'Respuesta, revocación y recuperación segura' },
    { ruta: '/plataforma/gobierno-cambios-v5', titulo: 'Decisiones y controles V5' }
  ]) {
    test('A0.76 - landmark unico real en ' + destino.ruta, async ({ page, request }) => {
      const jwt = await ingresarParaLectura(page, 'c1504_platform_only');
      const autorizado = await request.get(api + '/plataforma/sesion', {
        headers: { Authorization: 'Bearer ' + jwt }
      });
      expect(autorizado.status(), 'Control positivo JWT firmado y backend real').toBe(200);
      const mutaciones: string[] = [];
      page.on('request', req => {
        if (req.url().includes('localhost:5005') && /^(POST|PUT|PATCH|DELETE)$/.test(req.method())) {
          mutaciones.push(req.method() + ' ' + new URL(req.url()).pathname);
        }
      });
      for (const ancho of [375, 1280]) {
        await page.setViewportSize({ width: ancho, height: 840 });
        const sesion = page.waitForResponse(res =>
          res.url().includes('/plataforma/sesion') && res.request().method() === 'GET');
        await page.goto(destino.ruta);
        expect((await sesion).status(), 'Backend autoriza la ruta privada').toBe(200);
        await expect(page.locator('main'), 'Landmark principal unico').toHaveCount(1);
        await expect(page.locator('main main'), 'Ningun landmark main anidado').toHaveCount(0);
        await expect(page.locator('main h1'), 'Un H1 dentro del landmark principal').toHaveCount(1);
        await expect(page.getByRole('main').getByRole('heading', {
          level: 1, name: destino.titulo
        })).toBeVisible();
        expect(await page.evaluate(() => document.documentElement.scrollWidth),
          'Vista sin desborde horizontal').toBeLessThanOrEqual(ancho + 2);
      }
      expect(mutaciones, 'Las vistas auditadas solo deben leer').toEqual([]);
    });
  }

  // A0.77: cuatro superficies privadas adicionales, JWT HTTP MySQL reales.
  // Afirmaciones de auditoria limitadas a las rutas observadas.
  for (const destino of [
    { ruta: '/plataforma/auditoria-operativa-v5', titulo: 'Controles de ejecución y evidencia' },
    { ruta: '/plataforma/placement-v5', titulo: 'Placement compartido y dedicado' },
    { ruta: '/plataforma/observabilidad-v5', titulo: 'Diagnóstico y señales seguras' },
    { ruta: '/plataforma/mysql-cutover-readonly-v5', titulo: 'Controles de preparación para cutover' }
  ]) {
    test('A0.77 - main y H1 con JWT real en ' + destino.ruta, async ({ page, request }) => {
      const jwt = await ingresarParaLectura(page, 'c1504_platform_only');
      const autorizada = await request.get(api + '/plataforma/sesion', {
        headers: { Authorization: 'Bearer ' + jwt }
      });
      expect(autorizada.status(), 'JWT de plataforma firmado y autorizado').toBe(200);
      const mutaciones: string[] = [];
      page.on('request', req => {
        if (req.url().includes('localhost:5005') &&
            /^(POST|PUT|PATCH|DELETE)$/.test(req.method())) {
          mutaciones.push(req.method() + ' ' + new URL(req.url()).pathname);
        }
      });
      for (const ancho of [375, 1280]) {
        await page.setViewportSize({ width: ancho, height: 840 });
        const verificacion = page.waitForResponse(res =>
          res.url().includes('/plataforma/sesion') && res.request().method() === 'GET');
        await page.goto(destino.ruta);
        expect((await verificacion).status(), 'API autoriza la ruta privada').toBe(200);
        await expect(page.locator('main'), 'Landmark principal unico').toHaveCount(1);
        await expect(page.locator('main main'), 'Sin main anidados').toHaveCount(0);
        await expect(page.locator('main h1'), 'Un H1 dentro del main').toHaveCount(1);
        await expect(page.getByRole('main').getByRole('heading', {
          level: 1, name: destino.titulo
        })).toBeVisible();
        expect(await page.evaluate(() => document.documentElement.scrollWidth),
          'Reflujo sin overflow a ' + ancho + 'px').toBeLessThanOrEqual(ancho + 2);
      }
      expect(mutaciones, 'La pantalla privada no debe escribir en API').toEqual([]);
    });
  }


  // A0.78: matriz negativa independiente en cuatro rutas globales reales.
  // JWT empresarial firmado con ASP.NET Core y MySQL 8.4 efimero; sin mocks.
  for (const destino of [
    { ruta: '/plataforma/auditoria-operativa-v5', titulo: 'Controles de ejecución y evidencia' },
    { ruta: '/plataforma/placement-v5', titulo: 'Placement compartido y dedicado' },
    { ruta: '/plataforma/observabilidad-v5', titulo: 'Diagnóstico y señales seguras' },
    { ruta: '/plataforma/mysql-cutover-readonly-v5', titulo: 'Controles de preparación para cutover' }
  ]) {
    test('A0.78 - empresa sin RBAC global no ve ' + destino.ruta,
      async ({ page, request }) => {
        for (const ancho of [375, 1280]) {
          await page.setViewportSize({ width: ancho, height: 840 });
          const jwt = await ingresarConJwtRealParaGuard(page, request, 'c1504_admin_a');
          const apiDenegada = await request.get(api + '/plataforma/sesion', {
            headers: { Authorization: 'Bearer ' + jwt }
          });
          expect(apiDenegada.status(), 'Empresa A no tiene permisos globales').toBe(403);
          const denegada = page.waitForResponse(res =>
            res.url().includes('/plataforma/sesion') && res.request().method() === 'GET');
          await page.goto(destino.ruta);
          expect((await denegada).status(), 'Guard debe consultar API real').toBe(403);
          await expect(page).toHaveURL(/\/login\?plataforma=denegado/);
          await expect(page.getByRole('heading', {
            level: 1, name: destino.titulo
          })).toHaveCount(0);
          expect(await page.evaluate(() => document.documentElement.scrollWidth),
            'Denegacion responsive sin desborde a ' + ancho + 'px')
            .toBeLessThanOrEqual(ancho + 2);
        }
      });
  }

  // A0.79: rutas de placement y observabilidad con tenant B real.
  // Este control R2 exige JWT firmado, backend HTTP y MySQL 8.4 efimero.
  for (const destino of [
    { ruta: '/plataforma/placement-v5', titulo: 'Placement compartido y dedicado' },
    { ruta: '/plataforma/observabilidad-v5', titulo: 'Diagnóstico y señales seguras' }
  ]) {
    test('A0.79 - tenant B real denegado en ' + destino.ruta,
      async ({ page, request }) => {
        const escrituras: string[] = [];
        page.on('request', req => {
          if (req.url().includes('localhost:5005') &&
              /^(POST|PUT|PATCH|DELETE)$/.test(req.method())) {
            escrituras.push(req.method() + ' ' + new URL(req.url()).pathname);
          }
        });
        for (const ancho of [375, 1280]) {
          await page.setViewportSize({ width: ancho, height: 840 });
          const jwt = await ingresarConJwtRealParaGuard(page, request, 'c1504_admin_b');
          const backend = await request.get(api + '/plataforma/sesion', {
            headers: { Authorization: 'Bearer ' + jwt }
          });
          expect(backend.status(), 'Empresa B carece de RBAC global').toBe(403);
          const escriturasTrasLogin = escrituras.length;
          const verificacion = page.waitForResponse(res =>
            res.url().includes('/plataforma/sesion') &&
            res.request().method() === 'GET');
          await page.goto(destino.ruta);
          expect((await verificacion).status(), 'Guard usa backend real').toBe(403);
          await expect(page).toHaveURL(url =>
            url.pathname === '/login' &&
            url.searchParams.get('plataforma') === 'denegado');
          await expect(page.getByRole('heading', {
            level: 1, name: destino.titulo
          })).toHaveCount(0);
          expect(await page.evaluate(() => document.documentElement.scrollWidth),
            'Denegacion sin desborde horizontal').toBeLessThanOrEqual(ancho + 2);
          expect(escrituras.slice(escriturasTrasLogin),
            'Navegacion denegada no escribe datos empresariales').toEqual([]);
        }
      });
  }


  // A0.81: rutas globales audit/SQL con JWT verdadero de empresa B.
  // La API y MySQL 8.4 son servicios efimeros de GitHub-hosted.
  for (const destino of [
    { ruta: '/plataforma/auditoria-operativa-v5', titulo: 'Controles de ejecución y evidencia' },
    { ruta: '/plataforma/mysql-cutover-readonly-v5', titulo: 'Controles de preparación para cutover' }
  ]) {
    test('A0.81 - tenant B sin RBAC global no ve ' + destino.ruta,
      async ({ page, request }) => {
        const jwt = await ingresarConJwtRealParaGuard(page, request, 'c1504_admin_b');
        const check = await request.get(api + '/plataforma/sesion', {
          headers: { Authorization: 'Bearer ' + jwt }
        });
        expect(check.status(), 'RBAC real deniega rol empresarial B').toBe(403);
        const escrituras: string[] = [];
        page.on('request', req => {
          if (req.url().includes('localhost:5005') &&
              /^(POST|PUT|PATCH|DELETE)$/.test(req.method())) {
            escrituras.push(req.method() + ' ' + new URL(req.url()).pathname);
          }
        });
        for (const ancho of [375, 1280]) {
          await page.setViewportSize({ width: ancho, height: 840 });
          const inicio = escrituras.length;
          const respuesta = page.waitForResponse(res =>
            res.url().includes('/plataforma/sesion') &&
            res.request().method() === 'GET');
          await page.goto(destino.ruta);
          expect((await respuesta).status(), 'Guard verifica autorizacion HTTP').toBe(403);
          await expect(page).toHaveURL(url =>
            url.pathname === '/login' && url.searchParams.get('plataforma') === 'denegado');
          await expect(page.getByRole('heading', {
            level: 1, name: destino.titulo
          })).toHaveCount(0);
          // En una sesion JWT autentica ya vigente, el 403 mantiene visible el
          // selector empresarial y el rechazo global; no exige formulario de
          // login ni puede navegar automaticamente al ERP.
          const rechazoGlobal = page.getByRole('alert').filter({
            hasText: 'Tu sesión no posee autoridad global de SOLQARYN'
          });
          await expect(rechazoGlobal).toBeVisible();
          await expect(page.locator('[aria-label="Selección de empresa"]')).toBeVisible();
          await page.waitForTimeout(300);
          await expect(page).toHaveURL(url =>
            url.pathname === '/login' && url.searchParams.get('plataforma') === 'denegado');
          await expect(rechazoGlobal).toBeVisible();
          expect(await page.evaluate(() => document.documentElement.scrollWidth),
            'No hay desborde ni datos privados').toBeLessThanOrEqual(ancho + 2);
          expect(escrituras.slice(inicio), 'Denegacion nunca muta recursos').toEqual([]);
        }
      });
  }

  // A0.82: dos vistas comerciales globales nuevas, solo lectura.
  // Control positivo plataforma y negativos empresas A/B con JWT firmado,
  // ASP.NET Core, MySQL 8.4 efimero y Chromium reales; nunca pago real.
  for (const destino of [
    { ruta: '/plataforma/catalogo-planes-v22', titulo: 'Catálogo de planes',
      testid: 'c0401-planes-reference' },
    { ruta: '/plataforma/enlaces-cobro-simulacion-v22', titulo: 'Enlaces de cobro',
      testid: 'c0404-payment-preview' }
  ]) {
    test('A0.82 - plataforma JWT real accede a ' + destino.ruta,
      async ({ page, request }) => {
        const jwt = await ingresarConJwtRealParaGuard(page, request, 'c1504_platform_only');
        const control = await request.get(api + '/plataforma/sesion', {
          headers: { Authorization: 'Bearer ' + jwt }
        });
        expect(control.status(), 'Plataforma autenticada en backend real').toBe(200);
        const mutaciones: string[] = [];
        page.on('request', req => {
          if (req.url().includes('localhost:5005') &&
              /^(POST|PUT|PATCH|DELETE)$/.test(req.method())) {
            mutaciones.push(req.method() + ' ' + new URL(req.url()).pathname);
          }
        });
        for (const ancho of [375, 1280]) {
          await page.setViewportSize({ width: ancho, height: 840 });
          const sesion = page.waitForResponse(res =>
            res.url().includes('/plataforma/sesion') && res.request().method() === 'GET');
          await page.goto(destino.ruta);
          expect((await sesion).status(), 'Guard revalida JWT real').toBe(200);
          await expect(page.getByTestId(destino.testid)).toBeVisible();
          await expect(page.getByRole('heading', { level: 1, name: destino.titulo }))
            .toBeVisible();
          expect(await page.evaluate(() => document.documentElement.scrollWidth))
            .toBeLessThanOrEqual(ancho + 2);
        }
        expect(mutaciones, 'Vista informativa no cobra ni muta API').toEqual([]);
      });
    for (const identidad of [
      { usuario: 'c1504_admin_a', empresa: 'A' },
      { usuario: 'c1504_admin_b', empresa: 'B' }
    ]) {
      test('A0.82 - empresa ' + identidad.empresa + ' denegada en ' + destino.ruta,
        async ({ page, request }) => {
          // Esta prueba aísla el rechazo GLOBAL: conserva JWT firmado y RBAC real,
          // sin forzar una preferencia de empresa que active navegacion ERP asincrona.
          const jwt = await ingresarConJwtRealParaGuard(page, request, identidad.usuario, true);
          const control = await request.get(api + '/plataforma/sesion', {
            headers: { Authorization: 'Bearer ' + jwt }
          });
          expect(control.status(), 'Empresa no tiene RBAC global').toBe(403);
          const mutaciones: string[] = [];
          page.on('request', req => {
            if (req.url().includes('localhost:5005') &&
                /^(POST|PUT|PATCH|DELETE)$/.test(req.method())) {
              mutaciones.push(req.method() + ' ' + new URL(req.url()).pathname);
            }
          });
          for (const ancho of [375, 1280]) {
            await page.setViewportSize({ width: ancho, height: 840 });
            const sesion = page.waitForResponse(res =>
              res.url().includes('/plataforma/sesion') && res.request().method() === 'GET');
            await page.goto(destino.ruta);
            expect((await sesion).status(), 'Backend rechaza acceso global').toBe(403);
            await expect(page).toHaveURL(url =>
              url.pathname === '/login' && url.searchParams.get('plataforma') === 'denegado');
            await expect(page.getByTestId(destino.testid)).toHaveCount(0);
            await expect(page.getByRole('heading', { level: 1, name: destino.titulo }))
              .toHaveCount(0);
            // JWT empresarial valido + HTTP 403 no implica sesion anonima:
            // /login conserva el contexto y ofrece seleccionar empresa si falta tenant.
            // Aceptar solo una superficie de recuperacion, nunca contenido privado.
            const selectorEmpresa = page.locator(
              '.login-card[aria-label="Selección de empresa"]'
            );
            const campoUsuario = page.getByRole('textbox', {
              name: 'Nombre de usuario'
            });
            await expect(selectorEmpresa.or(campoUsuario).first()).toBeVisible();
            // Evita un falso PASS transitorio: una membresía ERP válida no puede
            // desviar el rechazo global a /productos tras renderizar /login.
            await page.waitForTimeout(300);
            await expect(page).toHaveURL(url =>
              url.pathname === '/login' && url.searchParams.get('plataforma') === 'denegado');
            if (await selectorEmpresa.isVisible()) {
              await expect(selectorEmpresa.getByRole('alert'))
                .toContainText('no posee autoridad global');
            }
            expect(await page.evaluate(() => document.documentElement.scrollWidth))
              .toBeLessThanOrEqual(ancho + 2);
          }
          expect(mutaciones, 'Denegacion no hace operaciones comerciales').toEqual([]);
        });
    }
  }


  // A0.83: cobertura incremental de tres superficies privadas REALES;
  // la UI puede informar sobre contratos locales, pero la identidad y la
  // denegacion proceden del backend JWT/RBAC con MySQL 8.4 efimero.
  // No certifica el inventario global de rutas ni mediciones CWV de campo.
  for (const destino of [
    { ruta: '/plataforma/capacidades-v19', titulo: 'Catálogo global de módulos y capacidades' },
    { ruta: '/plataforma/revision-arquitectura-v20', titulo: 'Revisión de arquitectura e integraciones' },
    { ruta: '/plataforma/eventos-outbox-v22', titulo: 'Observabilidad del outbox' }
  ]) {
    test('A0.83 - JWT real y reflow privado en ' + destino.ruta,
      async ({ page, request }) => {
        const jwt = await ingresarConJwtRealParaGuard(page, request, 'c1504_platform_only');
        const control = await request.get(api + '/plataforma/sesion', {
          headers: { Authorization: 'Bearer ' + jwt }
        });
        expect(control.status(), 'Autoridad global validada en API y MySQL reales').toBe(200);
        for (const ancho of [320, 390, 768, 1280, 1440]) {
          await page.setViewportSize({ width: ancho, height: 840 });
          const sesion = page.waitForResponse(res =>
            res.url().includes('/plataforma/sesion') && res.request().method() === 'GET');
          await page.goto(destino.ruta);
          expect((await sesion).status(), 'Guard de plataforma en API real').toBe(200);
          await expect(page).toHaveURL(url => url.pathname === destino.ruta);
          await expect(page.getByRole('heading', { level: 1, name: destino.titulo })).toBeVisible();
          const medidas = await page.evaluate(() => ({
            html: document.documentElement.scrollWidth,
            body: document.body.scrollWidth
          }));
          expect(Math.max(medidas.html, medidas.body),
            'No hay desborde horizontal del documento a ' + ancho).toBeLessThanOrEqual(ancho + 2);
        }
      });
    test('A0.83 - tenant B denegado sin fugas en ' + destino.ruta,
      async ({ page, request }) => {
        const jwt = await ingresarConJwtRealParaGuard(page, request, 'c1504_admin_b', true);
        const control = await request.get(api + '/plataforma/sesion', {
          headers: { Authorization: 'Bearer ' + jwt }
        });
        expect(control.status(), 'Rol de empresa B no es administrador global').toBe(403);
        const mutaciones: string[] = [];
        page.on('request', req => {
          if (req.url().includes('localhost:5005') &&
              /^(POST|PUT|PATCH|DELETE)$/.test(req.method())) {
            mutaciones.push(req.method() + ' ' + new URL(req.url()).pathname);
          }
        });
        await page.setViewportSize({ width: 390, height: 840 });
        const sesion = page.waitForResponse(res =>
          res.url().includes('/plataforma/sesion') && res.request().method() === 'GET');
        await page.goto(destino.ruta);
        expect((await sesion).status()).toBe(403);
        await expect(page).toHaveURL(url =>
          url.pathname === '/login' && url.searchParams.get('plataforma') === 'denegado');
        await expect(page.getByRole('heading', { level: 1, name: destino.titulo })).toHaveCount(0);
        await page.waitForTimeout(300);
        await expect(page).toHaveURL(url =>
          url.pathname === '/login' && url.searchParams.get('plataforma') === 'denegado');
        expect(mutaciones, 'Navegacion denegada no muta recursos del API').toEqual([]);
      });
  }

  // A0.84: prueba real de navegación por teclado y foco visible. La sesión
  // y la autorización global proceden de API JWT + MySQL 8.4 efímero.
  // Prueba solo estas tres superficies, NO acredita WCAG global/zoom 200.
  for (const destino of [
    { ruta: '/plataforma/capacidades-v19', titulo: 'Catálogo global de módulos y capacidades' },
    { ruta: '/plataforma/revision-arquitectura-v20', titulo: 'Revisión de arquitectura e integraciones' },
    { ruta: '/plataforma/eventos-outbox-v22', titulo: 'Observabilidad del outbox' }
  ]) {
    test('A0.84 - teclado Tab y foco visible en ' + destino.ruta,
      async ({ page, request }) => {
        const jwt = await ingresarConJwtRealParaGuard(
          page, request, 'c1504_platform_only'
        );
        const autorizada = await request.get(api + '/plataforma/sesion', {
          headers: { Authorization: 'Bearer ' + jwt }
        });
        expect(autorizada.status(), 'JWT firmado y permiso global de backend').toBe(200);
        const escrituras: string[] = [];
        page.on('request', req => {
          if (req.url().includes('localhost:5005') &&
              /^(POST|PUT|PATCH|DELETE)$/.test(req.method())) {
            escrituras.push(req.method() + ' ' + new URL(req.url()).pathname);
          }
        });
        for (const ancho of [320, 390, 768, 1280, 1440]) {
          await page.setViewportSize({ width: ancho, height: 840 });
          const sesion = page.waitForResponse(res =>
            res.url().includes('/plataforma/sesion') &&
            res.request().method() === 'GET');
          await page.goto(destino.ruta);
          expect((await sesion).status(), 'Guard JWT HTTP real').toBe(200);
          await expect(page.getByRole('heading', {
            level: 1, name: destino.titulo
          })).toBeVisible();
          const focos = new Set<string>();
          for (let paso = 0; paso < 16; paso++) {
            await page.keyboard.press('Tab');
            const foco = await page.evaluate(() => {
              const el = document.activeElement;
              if (!(el instanceof HTMLElement) || el === document.body) {
                return null;
              }
              const rect = el.getBoundingClientRect();
              const css = getComputedStyle(el);
              const etiqueta = el.getAttribute('aria-label') ||
                el.getAttribute('title') || el.textContent?.trim().slice(0, 64) || '';
              return {
                tag: el.tagName, etiqueta,
                visible: rect.width > 0 && rect.height > 0 &&
                  css.visibility !== 'hidden' && css.display !== 'none',
                focoTeclado: el.matches(':focus-visible')
              };
            });
            if (foco?.visible && foco.focoTeclado && foco.etiqueta &&
                /^(A|BUTTON|INPUT|SELECT|TEXTAREA)$/.test(foco.tag)) {
              focos.add(foco.tag + ':' + foco.etiqueta);
            }
          }
          expect(focos.size, 'Dos controles etiquetados alcanzables con Tab en ' +
            destino.ruta + ' a ' + ancho).toBeGreaterThanOrEqual(2);
          const scroll = await page.evaluate(() => ({
            html: document.documentElement.scrollWidth,
            body: document.body.scrollWidth
          }));
          expect(Math.max(scroll.html, scroll.body),
            'Sin desborde horizontal del body').toBeLessThanOrEqual(ancho + 2);
        }
        expect(escrituras, 'Prueba de foco sin modificar datos de API').toEqual([]);
      });
  }

  // A0.85: reflow real de texto 200% por CSS raiz, NO zoom nativo.
  // JWT firmado, backend y MySQL efimero: sin mocks ni cambios de runtime.
  for (const destino of [
    { ruta: '/plataforma/capacidades-v19', titulo: 'Catálogo global de módulos y capacidades' },
    { ruta: '/plataforma/revision-arquitectura-v20', titulo: 'Revisión de arquitectura e integraciones' },
    { ruta: '/plataforma/eventos-outbox-v22', titulo: 'Observabilidad del outbox' }
  ]) {
    test('A0.85 - reflow texto 200% JWT real ' + destino.ruta,
      async ({ page, request }) => {
        const jwt = await ingresarConJwtRealParaGuard(
          page, request, 'c1504_platform_only'
        );
        const autorizada = await request.get(api + '/plataforma/sesion', {
          headers: { Authorization: 'Bearer ' + jwt }
        });
        expect(autorizada.status(), 'Autoridad real del backend').toBe(200);
        const mutaciones: string[] = [];
        page.on('request', req => {
          if (req.url().includes('localhost:5005') &&
              /^(POST|PUT|PATCH|DELETE)$/.test(req.method())) {
            mutaciones.push(req.method() + ' ' + new URL(req.url()).pathname);
          }
        });
        for (const ancho of [320, 390, 768, 1280, 1440]) {
          await page.setViewportSize({ width: ancho, height: 840 });
          const sesion = page.waitForResponse(res =>
            res.url().includes('/plataforma/sesion') &&
            res.request().method() === 'GET');
          await page.goto(destino.ruta);
          expect((await sesion).status(), 'JWT firmado validado HTTP').toBe(200);
          const titulo = page.getByRole('heading', {
            level: 1, name: destino.titulo
          });
          await expect(titulo).toBeVisible();
          const normal = await titulo.evaluate(el =>
            parseFloat(getComputedStyle(el).fontSize));
          const base = await page.evaluate(() =>
            parseFloat(getComputedStyle(document.documentElement).fontSize));
          expect(base, 'Tamano raiz calculado').toBeGreaterThan(0);
          const slug = destino.ruta.split('/').pop() || 'plataforma';
          if (ancho === 320 || ancho === 1440) {
            await page.screenshot({
              path: 'test-results/c1504-a110-' + slug + '-' + ancho + '-texto100.png',
              fullPage: true
            });
          }
          await page.evaluate(px => {
            document.documentElement.style.fontSize = px + 'px';
          }, base * 2);
          const aumentado = await titulo.evaluate(el =>
            parseFloat(getComputedStyle(el).fontSize));
          expect(aumentado, 'Titulo responde al texto 200% en ' + ancho)
            .toBeGreaterThanOrEqual(normal * 1.5);
          await expect(titulo).toBeVisible();
          const medidas = await page.evaluate(() => ({
            html: document.documentElement.scrollWidth,
            body: document.body.scrollWidth
          }));
          expect(Math.max(medidas.html, medidas.body),
            'Sin overflow con texto 200% en ' + ancho)
            .toBeLessThanOrEqual(ancho + 2);
          if (ancho === 320 || ancho === 1440) {
            await page.screenshot({
              path: 'test-results/c1504-a110-' + slug + '-' + ancho + '-texto200.png',
              fullPage: true
            });
          }
        }
        expect(mutaciones, 'Solo lectura sin cambios de API').toEqual([]);
      });
  }


  // A113/A0.86: nuevas rutas privadas JWT reales; CSS root x2 NO es zoom nativo.
  // Solo pruebas de lectura: sin alterar backend, roles ni proveedores.
  for (const destino of [
    { ruta: '/plataforma/observabilidad-v5', titulo: 'Diagnóstico y señales seguras' },
    { ruta: '/plataforma/inventario-rutas-v19', titulo: 'Inventario de programas y rutas declaradas' },
    { ruta: '/plataforma/mensajeria-multicanal-v19', titulo: 'Mensajería multicanal' }
  ]) {
    test('A0.86 - reflow texto 200% JWT real ' + destino.ruta, async ({ page, request }) => {
      test.setTimeout(180_000);
      const jwt = await ingresarConJwtRealParaGuard(page, request, 'c1504_platform_only');
      const autorizado = await request.get(api + '/plataforma/sesion', {
        headers: { Authorization: 'Bearer ' + jwt }
      });
      expect(autorizado.status(), 'JWT firmado aprobado').toBe(200);
      const escrituras: string[] = [];
      page.on('request', req => {
        if (req.url().includes('localhost:5005') &&
            /^(POST|PUT|PATCH|DELETE)$/.test(req.method())) {
          escrituras.push(req.method() + ' ' + new URL(req.url()).pathname);
        }
      });
      for (const ancho of [320, 390, 768, 1280, 1440]) {
        await page.setViewportSize({ width: ancho, height: 840 });
        const sesion = page.waitForResponse(res =>
          res.url().includes('/plataforma/sesion') && res.request().method() === 'GET');
        const respuesta = await page.goto(destino.ruta);
        expect(respuesta?.status(), 'HTTP de ruta privada').toBe(200);
        expect((await sesion).status(), 'HTTP sesión privada').toBe(200);
        const titulo = page.getByRole('heading', { level: 1, name: destino.titulo });
        await expect(titulo).toBeVisible();
        const raiz = await page.evaluate(() =>
          parseFloat(getComputedStyle(document.documentElement).fontSize));
        expect(raiz).toBeGreaterThan(0);
        const slug = destino.ruta.split('/').pop()!;
        if (ancho === 320 || ancho === 1440) {
          await page.screenshot({ path: 'test-results/c1504-a113-' + slug + '-' +
            ancho + '-texto100.png', fullPage: true });
        }
        await page.evaluate(px => { document.documentElement.style.fontSize = px + 'px'; },
          raiz * 2);
        await expect(titulo, 'Titulo debe conservarse a 200%').toBeVisible();
        const medidas = await page.evaluate(() => ({
          html: document.documentElement.scrollWidth,
          body: document.body.scrollWidth,
          viewport: window.innerWidth
        }));
        expect(Math.max(medidas.html, medidas.body),
          'No overflow global con texto 200%').toBeLessThanOrEqual(medidas.viewport + 2);
        if (ancho === 320 || ancho === 1440) {
          await page.screenshot({ path: 'test-results/c1504-a113-' + slug + '-' +
            ancho + '-texto200.png', fullPage: true });
        }
      }
      expect(escrituras, 'Sin mutaciones HTTP').toEqual([]);
    });
  }


  // A114/A0.87: la evidencia positiva A113 no prueba rechazo de empresa B.
  // El guard consulta autoridad global del backend MySQL 8.4; sin mocks,
  // sin otorgar permisos ni crear recursos. Esperar estabilidad post-403.
  for (const destino of [
    { ruta: '/plataforma/observabilidad-v5', titulo: 'Diagnóstico y señales seguras' },
    { ruta: '/plataforma/inventario-rutas-v19', titulo: 'Inventario de programas y rutas declaradas' },
    { ruta: '/plataforma/mensajeria-multicanal-v19', titulo: 'Mensajería multicanal' }
  ]) {
    test('A0.87 - tenant B denegado sin fugas en ' + destino.ruta,
      async ({ page, request }) => {
        test.setTimeout(180_000);
        const jwt = await ingresarConJwtRealParaGuard(page, request, 'c1504_admin_b', true);
        const control = await request.get(api + '/plataforma/sesion', {
          headers: { Authorization: 'Bearer ' + jwt }
        });
        expect(control.status(), 'JWT B valido, pero sin rol global').toBe(403);
        const mutaciones: string[] = [];
        page.on('request', req => {
          if (req.url().includes('localhost:5005') &&
              /^(POST|PUT|PATCH|DELETE)$/.test(req.method())) {
            mutaciones.push(req.method() + ' ' + new URL(req.url()).pathname);
          }
        });
        for (const ancho of [320, 390, 768, 1280, 1440]) {
          await page.setViewportSize({ width: ancho, height: 840 });
          const sesion = page.waitForResponse(res =>
            res.url().includes('/plataforma/sesion') &&
            res.request().method() === 'GET');
          await page.goto(destino.ruta);
          expect((await sesion).status(), 'Denegacion por autoridad HTTP real').toBe(403);
          await expect(page).toHaveURL(url =>
            url.pathname === '/login' &&
            url.searchParams.get('plataforma') === 'denegado');
          await expect(page.getByRole('heading', {
            level: 1, name: destino.titulo
          }), 'Ninguna cabecera privada renderizada').toHaveCount(0);
          await page.waitForTimeout(300);
          await expect(page).toHaveURL(url =>
            url.pathname === '/login' &&
            url.searchParams.get('plataforma') === 'denegado');
          const tamanos = await page.evaluate(() => ({
            html: document.documentElement.scrollWidth,
            body: document.body.scrollWidth
          }));
          expect(Math.max(tamanos.html, tamanos.body),
            'Sin overflow global en denegacion a ' + ancho)
            .toBeLessThanOrEqual(ancho + 2);
        }
        expect(mutaciones, 'RBAC denegado no provoca escrituras API').toEqual([]);
      });
  }


  // A115/A0.88: nuevas rutas privadas JWT reales; CSS root x2 NO es zoom nativo.
  // Solo pruebas de lectura: sin alterar backend, roles ni proveedores.
  for (const destino of [
    { ruta: '/plataforma/capacidades-branding-v19', titulo: 'Branding y capacidades permitidas' },
  ]) {
    test('A0.88 - reflow texto 200% JWT real ' + destino.ruta, async ({ page, request }) => {
      test.setTimeout(180_000);
      const jwt = await ingresarConJwtRealParaGuard(page, request, 'c1504_platform_only');
      const autorizado = await request.get(api + '/plataforma/sesion', {
        headers: { Authorization: 'Bearer ' + jwt }
      });
      expect(autorizado.status(), 'JWT firmado aprobado').toBe(200);
      const escrituras: string[] = [];
      page.on('request', req => {
        if (req.url().includes('localhost:5005') &&
            /^(POST|PUT|PATCH|DELETE)$/.test(req.method())) {
          escrituras.push(req.method() + ' ' + new URL(req.url()).pathname);
        }
      });
      for (const ancho of [320, 390, 768, 1280, 1440]) {
        await page.setViewportSize({ width: ancho, height: 840 });
        const sesion = page.waitForResponse(res =>
          res.url().includes('/plataforma/sesion') && res.request().method() === 'GET');
        const respuesta = await page.goto(destino.ruta);
        expect(respuesta?.status(), 'HTTP de ruta privada').toBe(200);
        expect((await sesion).status(), 'HTTP sesión privada').toBe(200);
        const titulo = page.getByRole('heading', { level: 1, name: destino.titulo });
        await expect(titulo).toBeVisible();
        const raiz = await page.evaluate(() =>
          parseFloat(getComputedStyle(document.documentElement).fontSize));
        expect(raiz).toBeGreaterThan(0);
        const slug = destino.ruta.split('/').pop()!;
        if (ancho === 320 || ancho === 1440) {
          await page.screenshot({ path: 'test-results/c1504-a115-' + slug + '-' +
            ancho + '-texto100.png', fullPage: true });
        }
        await page.evaluate(px => { document.documentElement.style.fontSize = px + 'px'; },
          raiz * 2);
        await expect(titulo, 'Titulo debe conservarse a 200%').toBeVisible();
        const medidas = await page.evaluate(() => ({
          html: document.documentElement.scrollWidth,
          body: document.body.scrollWidth,
          viewport: window.innerWidth
        }));
        expect(Math.max(medidas.html, medidas.body),
          'No overflow global con texto 200%').toBeLessThanOrEqual(medidas.viewport + 2);
        if (ancho === 320 || ancho === 1440) {
          await page.screenshot({ path: 'test-results/c1504-a115-' + slug + '-' +
            ancho + '-texto200.png', fullPage: true });
        }
      }
      expect(escrituras, 'Sin mutaciones HTTP').toEqual([]);
    });
  }



  // A115/A0.89: la evidencia positiva A113 no prueba rechazo de empresa B.
  // El guard consulta autoridad global del backend MySQL 8.4; sin mocks,
  // sin otorgar permisos ni crear recursos. Esperar estabilidad post-403.
  for (const destino of [
    { ruta: '/plataforma/capacidades-branding-v19', titulo: 'Branding y capacidades permitidas' },
  ]) {
    test('A0.89 - tenant B denegado sin fugas en ' + destino.ruta,
      async ({ page, request }) => {
        test.setTimeout(180_000);
        const jwt = await ingresarConJwtRealParaGuard(page, request, 'c1504_admin_b', true);
        const control = await request.get(api + '/plataforma/sesion', {
          headers: { Authorization: 'Bearer ' + jwt }
        });
        expect(control.status(), 'JWT B valido, pero sin rol global').toBe(403);
        const mutaciones: string[] = [];
        page.on('request', req => {
          if (req.url().includes('localhost:5005') &&
              /^(POST|PUT|PATCH|DELETE)$/.test(req.method())) {
            mutaciones.push(req.method() + ' ' + new URL(req.url()).pathname);
          }
        });
        for (const ancho of [320, 390, 768, 1280, 1440]) {
          await page.setViewportSize({ width: ancho, height: 840 });
          const sesion = page.waitForResponse(res =>
            res.url().includes('/plataforma/sesion') &&
            res.request().method() === 'GET');
          await page.goto(destino.ruta);
          expect((await sesion).status(), 'Denegacion por autoridad HTTP real').toBe(403);
          await expect(page).toHaveURL(url =>
            url.pathname === '/login' &&
            url.searchParams.get('plataforma') === 'denegado');
          await expect(page.getByRole('heading', {
            level: 1, name: destino.titulo
          }), 'Ninguna cabecera privada renderizada').toHaveCount(0);
          await page.waitForTimeout(300);
          await expect(page).toHaveURL(url =>
            url.pathname === '/login' &&
            url.searchParams.get('plataforma') === 'denegado');
          const tamanos = await page.evaluate(() => ({
            html: document.documentElement.scrollWidth,
            body: document.body.scrollWidth
          }));
          expect(Math.max(tamanos.html, tamanos.body),
            'Sin overflow global en denegacion a ' + ancho)
            .toBeLessThanOrEqual(ancho + 2);
        }
        expect(mutaciones, 'RBAC denegado no provoca escrituras API').toEqual([]);
      });
  }



  // A116/A0.90: Tab y Enter reales sobre CTA de branding autenticado.
  // Capturas pre-foco/foco de la misma corrida; no es zoom nativo 200% ni before historico.
  test('A0.90 - branding accesible teclado real JWT cinco anchos', async ({ page, request }) => {
    test.setTimeout(180_000);
    const jwt = await ingresarConJwtRealParaGuard(page, request, 'c1504_platform_only');
    const autorizado = await request.get(api + '/plataforma/sesion', {
      headers: { Authorization: 'Bearer ' + jwt }
    });
    expect(autorizado.status(), 'JWT global real aprobado').toBe(200);
    const mutaciones: string[] = [];
    page.on('request', req => {
      if (req.url().includes('localhost:5005') &&
          /^(POST|PUT|PATCH|DELETE)$/.test(req.method())) {
        mutaciones.push(req.method() + ' ' + new URL(req.url()).pathname);
      }
    });
    for (const ancho of [320, 390, 768, 1280, 1440]) {
      await page.setViewportSize({ width: ancho, height: 840 });
      const sesion = page.waitForResponse(res =>
        res.url().includes('/plataforma/sesion') && res.request().method() === 'GET');
      const respuesta = await page.goto('/plataforma/capacidades-branding-v19');
      expect(respuesta?.status(), 'Ruta Angular real').toBe(200);
      expect((await sesion).status(), 'API JWT real').toBe(200);
      const retorno = page.getByRole('link', { name: 'Volver a plataforma' });
      await expect(retorno).toBeVisible();
      if (ancho === 320 || ancho === 1440) {
        await page.screenshot({
          path: 'test-results/c1504-a116-branding-' + ancho + '-antes-tab.png',
          fullPage: true
        });
      }
      let focoNatural = false;
      for (let intento = 0; intento < 80; intento++) {
        await page.keyboard.press('Tab');
        if (await retorno.evaluate(el => document.activeElement === el)) {
          focoNatural = true;
          break;
        }
      }
      expect(focoNatural, 'Tab real alcanza link a ' + ancho).toBe(true);
      const anillo = await retorno.evaluate(el => ({
        estilo: getComputedStyle(el).outlineStyle,
        ancho: parseFloat(getComputedStyle(el).outlineWidth)
      }));
      expect(anillo.estilo, 'Contorno visible al teclado').not.toBe('none');
      expect(anillo.ancho, 'Contorno de foco >=2px').toBeGreaterThanOrEqual(2);
      if (ancho === 320 || ancho === 1440) {
        await page.screenshot({
          path: 'test-results/c1504-a116-branding-' + ancho + '-foco-tab.png',
          fullPage: true
        });
      }
      const navegacion = page.waitForURL(url => url.pathname === '/plataforma');
      await page.keyboard.press('Enter');
      await navegacion;
      await expect(page).toHaveURL(url => url.pathname === '/plataforma');
      const dimensiones = await page.evaluate(() => ({
        html: document.documentElement.scrollWidth,
        body: document.body.scrollWidth,
        viewport: window.innerWidth
      }));
      expect(Math.max(dimensiones.html, dimensiones.body),
        'Retorno no produce overflow global').toBeLessThanOrEqual(dimensiones.viewport + 2);
    }
    expect(mutaciones, 'Navegacion no cambia datos de API').toEqual([]);
  });



  // A117/A0.91: el privilegio global no deriva de un JWT con firma adulterada.
  // API y guard reales, sin route mocks ni alteraciones del runtime.
  test('A0.91 - branding rechazo JWT adulterado cinco anchos', async ({ page, request }) => {
    test.setTimeout(180_000);
    const mutaciones: string[] = [];
    page.on('request', peticion => {
      if (peticion.url().includes('localhost:5005') &&
          /^(POST|PUT|PATCH|DELETE)$/.test(peticion.method())) {
        mutaciones.push(peticion.method() + ' ' + new URL(peticion.url()).pathname);
      }
    });
    for (const ancho of [320, 390, 768, 1280, 1440]) {
      await page.setViewportSize({ width: ancho, height: 840 });
      // El navegador recibe exclusivamente el token adulterado; el login de fixture
      // usa API real, como las pruebas del guard A0.78/A0.79.
      await page.goto('/login');
      const autenticacion = await request.post(api + '/auth/login', {
        data: { nombreUsuario: 'c1504_platform_only', password: clave! }
      });
      expect(autenticacion.status()).toBe(200);
      const cuerpo = await autenticacion.json();
      expect(cuerpo?.success).toBe(true);
      const sesion = cuerpo?.data;
      expect(sesion?.nombreUsuario).toBe('c1504_platform_only');
      expect(typeof sesion?.token).toBe('string');
      expect(typeof sesion?.rol).toBe('string');
      expect(typeof sesion?.expiraEn).toBe('string');
      const jwt: string = sesion.token;
      const control = await request.get(api + '/plataforma/sesion', {
        headers: { Authorization: 'Bearer ' + jwt }
      });
      expect(control.status(), 'JWT global valido antes de adulterar').toBe(200);
      const partes = jwt.split('.');
      expect(partes).toHaveLength(3);
      const firma = partes[2]!;
      expect(firma.length).toBeGreaterThan(8);
      const firmaFalsa = (firma[0] === 'A' ? 'B' : 'A') + firma.slice(1);
      const falso = [partes[0], partes[1], firmaFalsa].join('.');
      const rechazo = await request.get(api + '/plataforma/sesion', {
        headers: { Authorization: 'Bearer ' + falso }
      });
      expect([401, 403], 'Firma adulterada rechazada por API real')
        .toContain(rechazo.status());
      await page.evaluate(({ token, nombreUsuario, nombreCompleto, rol, expiraEn }) => {
        localStorage.setItem('solqaryn_token', token);
        localStorage.setItem('solqaryn_user', nombreUsuario);
        localStorage.setItem('solqaryn_nombre_completo', nombreCompleto);
        localStorage.setItem('solqaryn_rol', rol);
        localStorage.setItem('solqaryn_expira_en', expiraEn);
        localStorage.removeItem('solqaryn_empresa_solicitada_id');
      }, { token: falso, nombreUsuario: sesion.nombreUsuario,
        nombreCompleto: String(sesion.nombreCompleto ?? ''), rol: sesion.rol, expiraEn: sesion.expiraEn });
      await page.goto('/plataforma/capacidades-branding-v19');
      await expect(page).toHaveURL(/\/login(?:\?|$)/);
      await expect(page.getByRole('heading', {
        level: 1, name: 'Branding y capacidades permitidas'
      }), 'Sin contenido privado tras rechazo JWT').toHaveCount(0);
      const dimension = await page.evaluate(() => ({
        html: document.documentElement.scrollWidth,
        body: document.body.scrollWidth,
        viewport: window.innerWidth
      }));
      expect(Math.max(dimension.html, dimension.body),
        'Sin overflow en pantalla denegada ' + ancho)
        .toBeLessThanOrEqual(dimension.viewport + 2);
    }
    expect(mutaciones, 'JWT adulterado no permite mutaciones API').toEqual([]);
  });


  // A118/A0.92: el navegador NO debe resucitar UI privada tras una denegacion
  // real por RBAC de empresa B y recarga completa. No usar route mocks.
  test('A0.92 - branding tenant B no revive tras recarga cinco anchos', async ({ page, request }) => {
    test.setTimeout(180_000);
    const jwt = await ingresarConJwtRealParaGuard(page, request, 'c1504_admin_b', true);
    const preflight = await request.get(api + '/plataforma/sesion', {
      headers: { Authorization: 'Bearer ' + jwt }
    });
    expect(preflight.status(), 'JWT B valido pero sin autoridad global').toBe(403);
    const mutaciones: string[] = [];
    page.on('request', peticion => {
      if (peticion.url().includes('localhost:5005') &&
          /^(POST|PUT|PATCH|DELETE)$/.test(peticion.method())) {
        mutaciones.push(peticion.method() + ' ' + new URL(peticion.url()).pathname);
      }
    });
    for (const ancho of [320, 390, 768, 1280, 1440]) {
      await page.setViewportSize({ width: ancho, height: 840 });
      const sesion = page.waitForResponse(respuesta =>
        respuesta.url().includes('/plataforma/sesion') &&
        respuesta.request().method() === 'GET');
      await page.goto('/plataforma/capacidades-branding-v19');
      expect((await sesion).status(), 'HTTP real deniega empresa B ' + ancho).toBe(403);
      await expect(page).toHaveURL(url =>
        url.pathname === '/login' &&
        url.searchParams.get('plataforma') === 'denegado');
      await page.reload();
      await expect(page).toHaveURL(url => url.pathname === '/login');
      await expect(page.getByRole('heading', {
        level: 1, name: 'Branding y capacidades permitidas'
      }), 'Sin contenido privado tras recarga ' + ancho).toHaveCount(0);
      const dimension = await page.evaluate(() => ({
        html: document.documentElement.scrollWidth,
        body: document.body.scrollWidth,
        viewport: window.innerWidth
      }));
      expect(Math.max(dimension.html, dimension.body),
        'Sin overflow tras recarga denegada ' + ancho)
        .toBeLessThanOrEqual(dimension.viewport + 2);
    }
    expect(mutaciones, 'No escribir datos de API ante RBAC 403 y recarga').toEqual([]);
  });


  // A119/A0.93: con JWT B valido, un 403 global muestra el gate
  // autentico de empresa, NO el formulario de contrasena. Usar Tab real.
  test('A0.93 - teclado del gate RBAC real en cinco anchos', async ({ page, request }) => {
    test.setTimeout(180_000);
    const jwt = await ingresarConJwtRealParaGuard(page, request, 'c1504_admin_b', true);
    const autoridad = await request.get(api + '/plataforma/sesion', {
      headers: { Authorization: 'Bearer ' + jwt }
    });
    expect(autoridad.status(), 'JWT B valido pero sin autoridad de plataforma').toBe(403);
    const mutaciones: string[] = [];
    page.on('request', peticion => {
      if (peticion.url().includes('localhost:5005') &&
          /^(POST|PUT|PATCH|DELETE)$/.test(peticion.method())) {
        mutaciones.push(peticion.method() + ' ' + new URL(peticion.url()).pathname);
      }
    });
    for (const ancho of [320, 390, 768, 1280, 1440]) {
      await page.setViewportSize({ width: ancho, height: 840 });
      const sesion = page.waitForResponse(respuesta =>
        respuesta.url().includes('/plataforma/sesion') &&
        respuesta.request().method() === 'GET');
      await page.goto('/plataforma/capacidades-branding-v19');
      expect((await sesion).status(), '403 autenticado real en ' + ancho).toBe(403);
      await expect(page).toHaveURL(url =>
        url.pathname === '/login' &&
        url.searchParams.get('plataforma') === 'denegado');
      // JWT B sigue autenticado: LoginComponent muestra selector tenant y
      // alerta global, no obliga a ingresar nuevamente la contrasena.
      const control = page.getByRole('button', { name: /Acceder a la consola global/i });
      await expect(control, 'Gate accesible tras 403 real').toBeVisible();
      await expect(page.getByRole('alert'), 'Rechazo RBAC explicito')
        .toContainText('no posee autoridad global');
      await expect(page.getByRole('textbox', { name: 'Nombre de usuario' }),
        'Un JWT vigente debe mostrar el gate y no duplicar credenciales').toHaveCount(0);
      await expect(page.getByRole('heading', {
        level: 1, name: 'Branding y capacidades permitidas'
      }), 'No mostrar la pagina privada denegada').toHaveCount(0);
      if (ancho === 320 || ancho === 1440) {
        await page.screenshot({
          path: 'test-results/c1504-a119-denegado-' + ancho + '-antes-tab.png',
          fullPage: true
        });
      }
      let focoNatural = false;
      for (let salto = 0; salto < 80; salto++) {
        await page.keyboard.press('Tab');
        if (await control.evaluate(el => document.activeElement === el)) {
          focoNatural = true;
          break;
        }
      }
      expect(focoNatural, 'Tab real alcanza control del gate en ' + ancho).toBe(true);
      await expect(control, 'El gate preserva foco natural de teclado').toBeFocused();
      if (ancho === 320 || ancho === 1440) {
        await page.screenshot({
          path: 'test-results/c1504-a119-denegado-' + ancho + '-foco-tab.png',
          fullPage: true
        });
      }
      const dimensiones = await page.evaluate(() => ({
        html: document.documentElement.scrollWidth,
        body: document.body.scrollWidth,
        viewport: window.innerWidth
      }));
      expect(Math.max(dimensiones.html, dimensiones.body),
        'Sin overflow global del login denegado ' + ancho)
        .toBeLessThanOrEqual(dimensiones.viewport + 2);
    }
    expect(mutaciones, 'La denegacion y teclado no escriben en API').toEqual([]);
  });


  // A120/A0.94: el acceso por Enter al gate nunca convierte JWT tenant B
  // en autorizacion global. Navegacion y HTTP de backend reales, sin mocks.
  test('A0.94 - Enter no eleva RBAC empresa B en cinco anchos', async ({ page, request }) => {
    test.setTimeout(180_000);
    const jwt = await ingresarConJwtRealParaGuard(page, request, 'c1504_admin_b', true);
    const preflight = await request.get(api + '/plataforma/sesion', {
      headers: { Authorization: 'Bearer ' + jwt }
    });
    expect(preflight.status(), 'JWT B firmado carece de autoridad global').toBe(403);
    const mutaciones: string[] = [];
    page.on('request', peticion => {
      if (peticion.url().includes('localhost:5005') &&
          /^(POST|PUT|PATCH|DELETE)$/.test(peticion.method())) {
        mutaciones.push(peticion.method() + ' ' + new URL(peticion.url()).pathname);
      }
    });
    for (const ancho of [320, 390, 768, 1280, 1440]) {
      await page.setViewportSize({ width: ancho, height: 840 });
      const primera = page.waitForResponse(r =>
        r.url().includes('/plataforma/sesion') && r.request().method() === 'GET');
      await page.goto('/plataforma/capacidades-branding-v19');
      expect((await primera).status(), '403 initial real ' + ancho).toBe(403);
      await expect(page).toHaveURL(url =>
        url.pathname === '/login' && url.searchParams.get('plataforma') === 'denegado');
      const control = page.getByRole('button', { name: /Acceder a la consola global/i });
      await expect(control, 'Control del gate visible').toBeVisible();
      let encontrado = false;
      for (let paso = 0; paso < 80; paso++) {
        await page.keyboard.press('Tab');
        if (await control.evaluate(el => document.activeElement === el)) {
          encontrado = true;
          break;
        }
      }
      expect(encontrado, 'Teclado llega al gate sin .focus()').toBe(true);
      if (ancho === 320 || ancho === 1440) {
        await page.screenshot({
          path: 'test-results/c1504-a120-rbac-' + ancho + '-antes-enter.png',
          fullPage: true
        });
      }
      const segundo = page.waitForResponse(r =>
        r.url().includes('/plataforma/sesion') && r.request().method() === 'GET');
      await page.keyboard.press('Enter');
      expect((await segundo).status(), 'Enter no eleva RBAC B ' + ancho).toBe(403);
      await expect(page).toHaveURL(url =>
        url.pathname === '/login' && url.searchParams.get('plataforma') === 'denegado');
      await expect(page.getByRole('alert')).toContainText('no posee autoridad global');
      await expect(page.getByRole('heading', {
        level: 1, name: 'Branding y capacidades permitidas'
      }), 'Enter jamas revela titulo privado').toHaveCount(0);
      const tamanos = await page.evaluate(() => ({
        html: document.documentElement.scrollWidth,
        body: document.body.scrollWidth,
        viewport: window.innerWidth
      }));
      expect(Math.max(tamanos.html, tamanos.body),
        'Sin overflow tras Enter denegado ' + ancho)
        .toBeLessThanOrEqual(tamanos.viewport + 2);
      if (ancho === 320 || ancho === 1440) {
        await page.screenshot({
          path: 'test-results/c1504-a120-rbac-' + ancho + '-denegado.png',
          fullPage: true
        });
      }
    }
    expect(mutaciones, 'Enter denegado sin mutaciones en API').toEqual([]);
  });


  // A123: el test anterior usaba zoom2 y width50% artificiales sobre
  // main: GitHub-hosted mostro 324x34024px en viewport320, no reflow util.
  // Probar texto raiz al 200% conservando ancho natural. No es zoom NATIVO.
  test('A0.95 - texto 200 por ciento en auditoria privada sin overflow', async ({ page }) => {
    test.setTimeout(180_000);
    await ingresarParaLectura(page, 'c1504_platform_only');
    const mutaciones: string[] = [];
    page.on('request', req => {
      if (req.url().includes('localhost:5005') &&
          /^(POST|PUT|PATCH|DELETE)$/.test(req.method())) {
        mutaciones.push(req.method() + ' ' + new URL(req.url()).pathname);
      }
    });
    for (const ancho of [320, 390, 768, 1280, 1440]) {
      await page.setViewportSize({ width: ancho, height: 840 });
      const sesion = page.waitForResponse(r =>
        r.url().includes('/plataforma/sesion') && r.request().method() === 'GET');
      await page.goto('/plataforma/auditoria-ux-v5');
      expect((await sesion).status(), 'HTTP real de plataforma ' + ancho).toBe(200);
      const paginaPrivada = page.locator('[data-testid="ux-audit-v19"]');
      await expect(paginaPrivada, 'Pantalla privada autorizada').toBeVisible();
      await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1);
      const fuenteBase = await page.evaluate(() =>
        parseFloat(getComputedStyle(document.documentElement).fontSize));
      expect(fuenteBase, 'Fuente base numerica').toBeGreaterThan(0);
      if (ancho === 320 || ancho === 1440) {
        await page.screenshot({path: 'test-results/c1504-a123-texto-' + ancho + '-100.png', fullPage: true});
      }
      await page.evaluate(() => { document.documentElement.style.fontSize = '200%'; });
      try {
        await expect(paginaPrivada, 'Superficie visible con texto 200%').toBeVisible();
        const diagnostico = await paginaPrivada.evaluate(elemento => {
          const rect = elemento.getBoundingClientRect();
          return {
            fuentePx: parseFloat(getComputedStyle(document.documentElement).fontSize),
            viewport: window.innerWidth,
            html: document.documentElement.scrollWidth,
            body: document.body.scrollWidth,
            izquierda: rect.left, derecha: rect.right,
            titulo: elemento.querySelector('h1')?.getBoundingClientRect().width ?? 0
          };
        });
        if (ancho === 320 || ancho === 1440) {
          await page.screenshot({path: 'test-results/c1504-a123-texto-' + ancho + '-200.png', fullPage: true});
        }
        expect(diagnostico.fuentePx, 'Tamaño calculado al 200% ' + ancho)
          .toBeGreaterThanOrEqual(fuenteBase * 1.99);
        expect(diagnostico.fuentePx, 'Tamaño no mayor al 200% ' + ancho)
          .toBeLessThanOrEqual(fuenteBase * 2.01);
        expect(diagnostico.titulo, 'Título visible con texto 200%').toBeGreaterThan(0);
        expect(diagnostico.izquierda, 'Sin corte izquierdo ' + ancho).toBeGreaterThanOrEqual(-2);
        expect(diagnostico.derecha, 'Sin corte derecho ' + ancho)
          .toBeLessThanOrEqual(diagnostico.viewport + 2);
        expect(Math.max(diagnostico.html, diagnostico.body),
          'Sin overflow horizontal con texto 200% en ' + ancho)
          .toBeLessThanOrEqual(diagnostico.viewport + 2);
      } finally {
        await page.evaluate(() => { document.documentElement.style.removeProperty('font-size'); });
      }
    }
    expect(mutaciones, 'Sin mutaciones HTTP por ampliar texto').toEqual([]);
  });


  // A124 incremental: web real de catalogo solo informativo, no hay PSP ni cobro.
  // Login y rechazo tenant B se prueban contra API/JWT/MySQL 8.4 de CI efimera.
  test('A0.96 - catálogo de planes real, controles UX y veto tenant B', async ({ page, request }) => {
    test.setTimeout(180_000);
    const jwt = await ingresarConJwtRealParaGuard(page, request, 'c1504_platform_only', true);
    const autorizada = await request.get(api + '/plataforma/sesion', {
      headers: { Authorization: 'Bearer ' + jwt }
    });
    expect(autorizada.status(), 'Admin global real').toBe(200);
    const mutaciones: string[] = [];
    page.on('request', req => {
      if (req.url().includes('localhost:5005') &&
          /^(POST|PUT|PATCH|DELETE)$/.test(req.method())) {
        mutaciones.push(req.method() + ' ' + new URL(req.url()).pathname);
      }
    });
    for (const ancho of [320, 390, 768, 1280, 1440]) {
      await page.setViewportSize({ width: ancho, height: 840 });
      const sesion = page.waitForResponse(r =>
        r.url().includes('/plataforma/sesion') && r.request().method() === 'GET');
      await page.goto('/plataforma/catalogo-planes-v22');
      expect((await sesion).status(), 'API autoriza global ' + ancho).toBe(200);
      await expect(page).toHaveURL(/\/plataforma\/catalogo-planes-v22$/);
      const superficie = page.getByTestId('c0401-planes-reference');
      await expect(superficie).toBeVisible();
      await expect(superficie.getByRole('heading', {
        name: 'Catálogo de planes', level: 1
      })).toBeVisible();
      await expect(page.getByTestId('c0401-private')).toBeVisible();
      await expect(page.getByTestId('c0401-unapproved'))
        .toContainText('SIN_POLITICA_COMERCIAL_APROBADA');
      await expect(page.getByTestId('c0401-denied')).toHaveCount(0);
      const regresar = superficie.getByRole('link', { name: 'Volver a plataforma' });
      await expect(regresar).toBeVisible();
      let tabLlego = false;
      for (let paso = 0; paso < 60; paso++) {
        await page.keyboard.press('Tab');
        if (await regresar.evaluate(el => el === document.activeElement)) {
          tabLlego = true;
          break;
        }
      }
      expect(tabLlego, 'Tab llega sin .focus en ' + ancho).toBe(true);
      if (ancho === 320 || ancho === 1440) {
        await page.screenshot({
          path: 'test-results/c1504-a124-planes-' + ancho + '-100.png',
          fullPage: true
        });
      }
      const original = await page.evaluate(() =>
        parseFloat(getComputedStyle(document.documentElement).fontSize));
      expect(original).toBeGreaterThan(0);
      await page.evaluate(() => { document.documentElement.style.fontSize = '200%'; });
      try {
        await expect(superficie).toBeVisible();
        await expect(regresar).toBeVisible();
        const d = await superficie.evaluate(el => ({
          fuente: parseFloat(getComputedStyle(document.documentElement).fontSize),
          html: document.documentElement.scrollWidth,
          body: document.body.scrollWidth,
          width: window.innerWidth,
          left: el.getBoundingClientRect().left,
          right: el.getBoundingClientRect().right
        }));
        if (ancho === 320 || ancho === 1440) {
          await page.screenshot({
            path: 'test-results/c1504-a124-planes-' + ancho + '-text200.png',
            fullPage: true
          });
        }
        expect(d.fuente).toBeGreaterThanOrEqual(original * 1.99);
        expect(d.left, 'Sin corte izquierda ' + ancho).toBeGreaterThanOrEqual(-2);
        expect(d.right, 'Sin corte derecha ' + ancho).toBeLessThanOrEqual(d.width + 2);
        expect(Math.max(d.html, d.body), 'Sin overflow global ' + ancho)
          .toBeLessThanOrEqual(d.width + 2);
      } finally {
        await page.evaluate(() => {
          document.documentElement.style.removeProperty('font-size');
        });
      }
    }
    expect(mutaciones, 'La vista informativa no muta contratos ni cobros').toEqual([]);
    const otra = await page.context().newPage();
    try {
      const jwtB = await ingresarConJwtRealParaGuard(otra, request, 'c1504_admin_b', true);
      const sinPrivilegio = await request.get(api + '/plataforma/sesion', {
        headers: { Authorization: 'Bearer ' + jwtB }
      });
      expect(sinPrivilegio.status()).toBe(403);
      for (const ancho of [320, 1440]) {
        await otra.setViewportSize({ width: ancho, height: 840 });
        const res = otra.waitForResponse(r =>
          r.url().includes('/plataforma/sesion') && r.request().method() === 'GET');
        await otra.goto('/plataforma/catalogo-planes-v22');
        expect((await res).status()).toBe(403);
        await expect(otra).toHaveURL(/\/login\?plataforma=denegado/);
        await expect(otra.getByTestId('c0401-private')).toHaveCount(0);
        await expect(otra.getByTestId('c0401-planes-reference')).toHaveCount(0);
      }
    } finally {
      await otra.close();
    }
  });



  // A125: negativa real de autenticacion, sin mocks de guard ni session.
  // El navegador carece de JWT; el API ASP.NET Core con MySQL 8.4 debe dar 401.
  test('A0.97 - anónimo sin JWT no ve catálogo privado de planes', async ({ page, request }) => {
    test.setTimeout(180_000);
    const noAutorizada = await request.get(api + '/plataforma/sesion');
    expect(noAutorizada.status(), 'HTTP real exige JWT al anónimo').toBe(401);
    const mutaciones: string[] = [];
    page.on('request', req => {
      if (req.url().includes('localhost:5005') &&
          /^(POST|PUT|PATCH|DELETE)$/.test(req.method())) {
        mutaciones.push(req.method() + ' ' + new URL(req.url()).pathname);
      }
    });
    for (const ancho of [320, 390, 768, 1280, 1440]) {
      await page.setViewportSize({ width: ancho, height: 840 });
      await page.goto('/plataforma/catalogo-planes-v22');
      await expect(page, 'Guard anónimo ' + ancho).toHaveURL(/\/login(?:\?|$)/);
      await expect(page.getByTestId('c0401-private')).toHaveCount(0);
      await expect(page.getByTestId('c0401-planes-reference')).toHaveCount(0);
      const geometry = await page.evaluate(() => ({
        html: document.documentElement.scrollWidth,
        body: document.body.scrollWidth,
        width: window.innerWidth
      }));
      expect(Math.max(geometry.html, geometry.body),
        'Login sin desbordamiento tras guard anónimo ' + ancho)
        .toBeLessThanOrEqual(geometry.width + 2);
      if (ancho === 320 || ancho === 1440) {
        await page.screenshot({
          path: 'test-results/c1504-a125-anon-denied-' + ancho + '.png',
          fullPage: true
        });
      }
    }
    expect(mutaciones, 'Negativa anónima no genera mutación API').toEqual([]);
  });

  // A126: emulacion de pinch REAL por CDP en Chromium, distinta del text resize.
  // No representa el Zoom 200% del menu del navegador ni WCAG global.
  test('A0.98 - pinch Chromium 200% conserva guard anónimo, foco y ancho', async ({ page, request }) => {
    test.setTimeout(180_000);
    const noAutorizada = await request.get(api + '/plataforma/sesion');
    expect(noAutorizada.status(), 'Sesión privada denegada sin JWT real').toBe(401);
    const cdp = await page.context().newCDPSession(page);
    try {
      for (const ancho of [320, 390, 768, 1280, 1440]) {
        await page.setViewportSize({ width: ancho, height: 840 });
        await page.goto('/plataforma/catalogo-planes-v22');
        await expect(page).toHaveURL(/\/login(?:\?|$)/);
        await expect(page.getByTestId('c0401-planes-reference')).toHaveCount(0);
        await cdp.send('Emulation.setPageScaleFactor', { pageScaleFactor: 2 });
        const vista = await page.evaluate(() => ({
          scale: window.visualViewport?.scale ?? 0,
          cssWidth: window.innerWidth,
          docWidth: Math.max(document.documentElement.scrollWidth, document.body.scrollWidth)
        }));
        expect(vista.scale, 'Pinch de Chromium aplicado a ' + ancho).toBeGreaterThanOrEqual(1.95);
        expect(vista.docWidth, 'Sin desbordamiento CSS en ' + ancho)
          .toBeLessThanOrEqual(vista.cssWidth + 2);
        await page.keyboard.press('Tab');
        const enfocado = await page.evaluate(() => {
          const e = document.activeElement;
          if (!e || e === document.body) return false;
          const cs = window.getComputedStyle(e);
          return cs.visibility !== 'hidden' && cs.display !== 'none';
        });
        expect(enfocado, 'Tab conserva foco real con pinch ' + ancho).toBe(true);
        if (ancho === 320 || ancho === 1440) {
          await page.screenshot({
            path: 'test-results/c1504-a126-pinch200-login-' + ancho + '.png',
            fullPage: true
          });
        }
        await cdp.send('Emulation.setPageScaleFactor', { pageScaleFactor: 1 });
      }
    } finally {
      await cdp.send('Emulation.setPageScaleFactor', { pageScaleFactor: 1 });
      await cdp.detach();
    }
  });


  // C15 positive acceptance of the sector route omitted from the global matrices.
  // Only verified company membership and the real, read-only sector preview.
  for (const actor of [{ id: 1, user: 'c1504_admin_a' }, { id: 2, user: 'c1504_admin_b' }]) {
    test('A0.99 - sector privado, landmark unico y teclado para empresa ' + actor.id, async ({ page, request }, testInfo) => {
      test.setTimeout(180_000);
      const jwt = await ingresarConJwtRealParaGuard(page, request, actor.user);
      const headers = { Authorization: 'Bearer ' + jwt };
      const own = await request.get(api + '/tenant-context/' + actor.id, { headers });
      expect(own.status()).toBe(200);
      expect((await own.json()).data.empresaId).toBe(actor.id);
      const foreign = await request.get(api + '/tenant-context/' + (3 - actor.id), { headers });
      expect([403, 404]).toContain(foreign.status());
      // The fixture is quarantined: the dashboard link must not bypass the server's
      // projected permissions. Verify the exact permitted fallback before pressing Enter.
      const permissionResponse = await request.get(api + '/permisos/mis-permisos/empresa/' + actor.id, {
        headers: { ...headers, 'X-Empresa-Id': String(actor.id) }
      });
      expect(permissionResponse.status()).toBe(200);
      const permissionBody = await permissionResponse.json();
      expect(permissionBody.success).toBe(true);
      const projection = permissionBody.data;
      expect(projection.operacionMultiEmpresaRestringida).toBe(true);
      const allows = (permission: string, route: string) =>
        projection.permisos.includes(permission) &&
        projection.capacidadesHabilitadas.includes(permission) &&
        projection.rutasHabilitadas.includes(route);
      expect(allows('Dashboard:Ver', 'dashboard'), 'dashboard is not authorized in this restricted fixture').toBe(false);
      expect(allows('Productos:Ver', 'productos'), 'fallback is authorized by the actual projection').toBe(true);
      const writes: string[] = [];
      page.on('request', req => {
        if (new URL(req.url()).hostname === 'localhost' &&
            new URL(req.url()).port === '5005' &&
            /^(POST|PUT|PATCH|DELETE)$/.test(req.method())) {
          writes.push(req.method() + ' ' + new URL(req.url()).pathname);
        }
      });
      for (const width of [320, 390, 768, 1280, 1440]) {
        await page.setViewportSize({ width, height: 840 });
        const context = page.waitForResponse(r =>
          new URL(r.url()).pathname === '/tenant-context/' + actor.id && r.request().method() === 'GET');
        await page.goto('/extensiones-sectoriales');
        const verified = await context;
        expect(verified.status()).toBe(200);
        expect((await verified.json()).data.empresaId).toBe(actor.id);
        await expect(page).toHaveURL(url => url.pathname === '/extensiones-sectoriales');
        const main = page.locator('main#main-content');
        await expect(main).toBeVisible();
        const sector = main.getByRole('region', { name: 'Capacidades por rubro' });
        await expect(sector).toBeVisible();
        await expect(page.locator('main, [role="main"]')).toHaveCount(1);
        await expect(sector.getByRole('heading', { level: 1, name: 'Capacidades por rubro' })).toBeVisible();
        await expect(sector.getByRole('status')).toContainText('Sin módulos conectados');
        await expect(sector.getByText('No conectado', { exact: true })).toHaveCount(4);
        await expect(sector.locator('form, button, input, select, textarea')).toHaveCount(0);
        const link = sector.getByRole('link', { name: 'Volver al panel' });
        await expect(link).toBeVisible();
        let reached = false;
        for (let step = 0; step < 120; step++) {
          await page.keyboard.press('Tab');
          if (await link.evaluate(el => document.activeElement === el)) { reached = true; break; }
        }
        expect(reached, 'Tab real alcanza el retorno').toBe(true);
        expect(await link.evaluate(el => el.matches(':focus-visible'))).toBe(true);
        await page.keyboard.press('Tab');
        await page.keyboard.press('Shift+Tab');
        await expect(link).toBeFocused();
        const geometry = await page.evaluate(() => ({
          width: document.documentElement.clientWidth,
          scroll: Math.max(document.documentElement.scrollWidth, document.body.scrollWidth)
        }));
        expect(geometry.scroll - geometry.width).toBeLessThanOrEqual(2);
        await page.evaluate(() => document.fonts.ready);
        const contrast = await auditCssTextContrast(sector);
        expect(contrast.controlPositivo).toBeCloseTo(21, 8);
        expect(contrast.controlNegativo).toBeLessThan(4.5);
        expect(contrast.evaluados).toBeGreaterThan(0);
        expect(contrast.fallos).toEqual([]);
        await testInfo.attach('sector-' + actor.id + '-' + width, {
          body: JSON.stringify({ tenantFixture: actor.id, width, geometry, contrast, reached }),
          contentType: 'application/json'
        });
        await page.screenshot({ path: 'test-results/c1504-sector-' + actor.id + '-' + width + '.png', fullPage: true });
        // Exercise the real keyboard action, not only focus or href.
        await expect(link).toHaveAttribute('href', '/dashboard');
        await page.keyboard.press('Enter');
        await expect(page).toHaveURL(url => url.pathname === '/productos');
        await expect(sector).toHaveCount(0);
        await expect(main).toBeVisible();
        const destination = await page.evaluate(() => ({
          path: window.location.pathname,
          width: document.documentElement.clientWidth,
          scroll: Math.max(document.documentElement.scrollWidth, document.body.scrollWidth)
        }));
        expect(destination.path).toBe('/productos');
        expect(destination.scroll - destination.width).toBeLessThanOrEqual(2);
        await testInfo.attach('sector-return-' + actor.id + '-' + width, {
          body: JSON.stringify({ tenantFixture: actor.id, requestedWidth: width, destination }),
          contentType: 'application/json'
        });
      }
      expect(writes).toEqual([]);
    });
  }

  // A0.101: el orden debe funcionar fuera de la tabla oculta en móvil y
  // mantener el foco durante la recarga real, sin alterar permisos ni datos.
  for (const actor of [{ id: 1, user: 'c1504_admin_a' }, { id: 2, user: 'c1504_admin_b' }]) {
    test('A0.101 - orden de productos por teclado A/B ' + actor.id, async ({ page, request }) => {
      test.setTimeout(120_000);
      const jwt = await ingresarConJwtRealParaGuard(page, request, actor.user);
      const headers = { Authorization: 'Bearer ' + jwt };
      const own = await request.get(api + '/tenant-context/' + actor.id, { headers });
      expect(own.status()).toBe(200);
      expect((await own.json()).data.empresaId).toBe(actor.id);
      const foreign = await request.get(api + '/tenant-context/' + (3 - actor.id), { headers });
      expect([403, 404]).toContain(foreign.status());
      const writes: string[] = [];
      page.on('request', req => {
        if (new URL(req.url()).port === '5005' && /^(POST|PUT|PATCH|DELETE)$/.test(req.method())) {
          writes.push(req.method() + ' ' + new URL(req.url()).pathname);
        }
      });
      const sorted = (field: string, direction: string) => page.waitForResponse(r => {
        const url = new URL(r.url());
        return url.port === '5005' && url.pathname === '/productos' &&
          r.request().method() === 'GET' && url.searchParams.get('sortBy') === field &&
          url.searchParams.get('sortDirection') === direction;
      });
      await page.setViewportSize({ width: 390, height: 840 });
      const initial = sorted('Nombre', 'asc');
      await page.goto('/productos');
      expect((await initial).status()).toBe(200);
      const main = page.locator('main#main-content');
      const ready = main.getByText(/Catálogo cargado:/);
      await expect(ready).toBeVisible();
      const field = main.getByRole('combobox', { name: 'Ordenar por' });
      for (const [width, value, label] of [[390, 'Precio', 'Precio'], [1440, 'Nombre', 'Nombre']] as const) {
        await page.setViewportSize({ width, height: 840 });
        await expect(field).toBeVisible();
        const chosen = sorted(value, 'asc');
        await field.selectOption(value);
        expect((await chosen).status()).toBe(200);
        await expect(ready).toBeVisible();
        await field.focus();
        await page.keyboard.press('Tab');
        const direction = main.getByRole('button', { name: 'Orden: ascendente', exact: true });
        await expect(direction).toBeFocused();
        const reversed = sorted(value, 'desc');
        await page.keyboard.press('Enter');
        expect((await reversed).status()).toBe(200);
        await expect(ready).toBeVisible();
        await expect(main.getByRole('button', { name: 'Orden: descendente', exact: true })).toBeFocused();
        if (width === 1440) {
          await expect(main.getByRole('columnheader', { name: label, exact: true })).toHaveAttribute('aria-sort', 'descending');
        }
      }
      expect(writes).toEqual([]);
    });
  }

  test('A0.100 - sector privado no se monta sin JWT', async ({ page, request }) => {
    const denied = await request.get(api + '/tenant-context/1');
    expect(denied.status()).toBe(401);
    await page.goto('/extensiones-sectoriales');
    await expect(page).toHaveURL(/\/login(?:\?|$)/);
    await expect(page.locator('app-sector-modules-readonly')).toHaveCount(0);
  });

});
