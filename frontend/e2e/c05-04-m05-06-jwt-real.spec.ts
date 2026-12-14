import { expect, test, type APIRequestContext, type Page } from '@playwright/test';
import { mkdir, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';

const api = process.env['C0504REAL_API_URL'];
const clave = process.env['C0504REAL_TEST_PASSWORD'];
if (process.env['CI'] !== 'true' || api !== 'http://127.0.0.1:5005' || !clave) throw Error('C05 requiere CI aislada con API local');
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
    empresaId: usuario === 'c0504real_admin_b' ? '2' : '1',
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


// Primera entrada real de teclado, mediante Event Timing nativo. No es INP
// de campo ni un sustituto de la prueba sobre hardware movil.
async function medirPrimeraEntradaLocal(page: Page) {
  return page.evaluate(async () => {
    if (!PerformanceObserver.supportedEntryTypes.includes('first-input')) {
      throw Error('Chromium no expone first-input');
    }
    type Entrada = PerformanceEntry & { processingStart: number; processingEnd: number };
    return new Promise<{
      scope: string; event: string; startTimeMs: number;
      processingStartMs: number; processingEndMs: number;
      inputDelayMs: number; durationMs: number;
    }>((resolve, reject) => {
      const observer = new PerformanceObserver(list => {
        const first = list.getEntries()[0] as Entrada | undefined;
        if (!first) return;
        window.clearTimeout(timer);
        observer.disconnect();
        resolve({
          scope: 'laboratorio-local-primera-entrada-no-inp-campo',
          event: first.name,
          startTimeMs: first.startTime,
          processingStartMs: first.processingStart,
          processingEndMs: first.processingEnd,
          inputDelayMs: first.processingStart - first.startTime,
          durationMs: first.duration
        });
      });
      const timer = window.setTimeout(() => {
        observer.disconnect();
        reject(Error('Sin evidencia nativa de primera entrada'));
      }, 3000);
      try {
        observer.observe({ type: 'first-input', buffered: true });
      } catch (error) {
        window.clearTimeout(timer);
        observer.disconnect();
        reject(error);
      }
    });
  });
}

function esDirectorio(url: string) {
  const u = new URL(url);
  return u.port === '5005' && u.pathname === '/plataforma/empresas';
}
async function tabHasta(page: Page, target: ReturnType<Page['locator']>) {
  for (let i = 0; i < 70; i++) {
    await page.keyboard.press('Tab');
    if (await target.evaluate(el => document.activeElement === el)) return;
  }
  throw Error('Control no alcanzable por teclado');
}
for (const width of [320, 375, 768, 1280]) {
  test('directorio real responsive y densidad ' + width, async ({ page, request }, info) => {
    await page.setViewportSize({ width, height: 900 });
    await ingresarConJwtRealParaGuard(page, request, 'c0504real_platform_only', true);
    let gets = 0;
    const writes: string[] = [];
    page.on('request', r => {
      const u = new URL(r.url());
      if (esDirectorio(r.url()) && r.method() === 'GET') gets++;
      if (u.port === '5005' && (u.pathname === '/plataforma/empresas' || u.pathname.startsWith('/plataforma/empresas/')) && !['GET','OPTIONS','HEAD'].includes(r.method())) writes.push(r.method());
    });
    const [first] = await Promise.all([page.waitForResponse(r => esDirectorio(r.url()) && r.request().method() === 'GET'), page.goto('/plataforma')]);
    expect(first.status()).toBe(200);
    expect(first.headers()['cache-control']).toContain('no-store');
    const envelope = await first.json();
    expect(envelope.success).toBe(true);
    const data = envelope.data;
    expect(data.pagina).toBe(1);
    expect(data.tamano).toBe(25);
    expect(data.items).toHaveLength(25);
    expect(data.total).toBeGreaterThanOrEqual(27);
    expect(new Set(data.items.map((e: { id: number }) => e.id)).size).toBe(25);
    expect(data.items).toEqual(expect.arrayContaining([expect.objectContaining({id: 1}), expect.objectContaining({id: 2}), expect.objectContaining({id: 10001, activa: false})]));
    const tabla = page.getByRole('table', {name:'Empresas registradas'});
    await expect(tabla).toBeVisible();
    await expect(tabla.locator('tbody tr')).toHaveCount(25);
    for (const item of data.items) await expect(tabla.getByText(item.nombre, {exact:true})).toBeVisible();
    const metrics = await medirCargaLocal(page);
    verificarCargaLocal(metrics);
    expect(metrics.lcpMs!).toBeLessThanOrEqual(2500);
    expect(metrics.cls).toBeLessThanOrEqual(0.1);
    // Body-only attachments are not retained by the list/JUnit report.
    const metricsPath = info.outputPath(`c05-local-${width}.json`);
    await mkdir(dirname(metricsPath), { recursive: true });
    await writeFile(metricsPath, JSON.stringify(metrics, null, 2), 'utf8');
    await info.attach('c05-local-' + width, { path: metricsPath, contentType: 'application/json' });
    const summary = page.locator('details.ui-lightness-v5 > summary');
    await tabHasta(page, summary);
    await page.keyboard.press('Enter');
    await expect(page.getByTestId('c0504-success')).toContainText('25 empresas');
    const reducir = page.getByRole('button',{name:'Reducir detalles',exact:true});
    await tabHasta(page,reducir);
    expect((await reducir.boundingBox())?.height ?? 0).toBeGreaterThanOrEqual(44);
    await page.keyboard.press('Enter');
    const ampliar = page.getByRole('button',{name:'Ver criterios',exact:true});
    await expect(ampliar).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(reducir).toBeFocused();
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(2);
    expect(gets).toBe(1);
    expect(writes).toEqual([]);
    const input = await medirPrimeraEntradaLocal(page);
    expect(input.event).toBe('keydown');
    expect(input.startTimeMs).toBeGreaterThanOrEqual(metrics.sampleUntilMs);
    for (const value of [input.startTimeMs, input.processingStartMs, input.processingEndMs, input.inputDelayMs, input.durationMs]) {
      expect(Number.isFinite(value)).toBe(true);
      expect(value).toBeGreaterThanOrEqual(0);
    }
    expect(input.processingStartMs).toBeGreaterThanOrEqual(input.startTimeMs);
    expect(input.processingEndMs).toBeGreaterThanOrEqual(input.processingStartMs);
    const inputPath = info.outputPath(`c05-input-${width}.json`);
    await writeFile(inputPath, JSON.stringify(input, null, 2), 'utf8');
    await info.attach('first-input-' + width, { path: inputPath, contentType: 'application/json' });
    // El recorrido de paginacion real no debe quedar limitado a escritorio:
    // 320/375/768 ejercitan Tab+Enter, y conservamos el click previo a 1280.
    const anterior = page.getByRole('button',{name:'Anterior',exact:true});
    const siguiente = page.getByRole('button',{name:'Siguiente',exact:true});
    await expect(anterior).toBeDisabled();
    await expect(siguiente).toBeEnabled();
    if (width !== 1280) {
      await tabHasta(page, siguiente);
      await expect(siguiente).toBeFocused();
    }
    const [second] = await Promise.all([
      page.waitForResponse(r=>esDirectorio(r.url()) && r.request().method()==='GET'),
      width === 1280 ? siguiente.click() : page.keyboard.press('Enter')
    ]);
    expect(second.status()).toBe(200);
    expect(second.headers()['cache-control']).toContain('no-store');
    const nextEnvelope = await second.json();
    expect(nextEnvelope.success).toBe(true);
    const next = nextEnvelope.data;
    expect(next.pagina).toBe(2);
    expect(next.tamano).toBe(25);
    expect(next.total).toBe(data.total);
    expect(next.items.length).toBeGreaterThan(0);
    expect(next.items.length).toBeLessThanOrEqual(25);
    expect(next.items).toHaveLength(Math.min(25, data.total - 25));
    const ids = new Set(data.items.map((e:{id:number})=>e.id));
    expect(next.items.every((e:{id:number})=>!ids.has(e.id))).toBe(true);
    expect(new Set(next.items.map((e:{id:number})=>e.id)).size).toBe(next.items.length);
    await expect(tabla.locator('tbody tr')).toHaveCount(next.items.length);
    for (const item of next.items) await expect(tabla.getByText(item.nombre,{exact:true})).toBeVisible();
    await expect(anterior).toBeEnabled();
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(2);
    expect(gets).toBe(2);
    expect(writes).toEqual([]);
    if (width !== 1280) {
      // La vista sustituye el DOM al cargar; buscar el control real de la nueva pagina.
      await tabHasta(page, anterior);
      await expect(anterior).toBeFocused();
      const [third] = await Promise.all([
        page.waitForResponse(r=>esDirectorio(r.url()) && r.request().method()==='GET'),
        page.keyboard.press('Enter')
      ]);
      expect(third.status()).toBe(200);
      expect(third.headers()['cache-control']).toContain('no-store');
      const previousEnvelope = await third.json();
      expect(previousEnvelope.success).toBe(true);
      const previous = previousEnvelope.data;
      expect(previous.pagina).toBe(1);
      expect(previous.tamano).toBe(25);
      expect(previous.total).toBe(data.total);
      expect(previous.items.map((e:{id:number})=>e.id)).toEqual(data.items.map((e:{id:number})=>e.id));
      await expect(tabla.locator('tbody tr')).toHaveCount(25);
      for (const item of previous.items) await expect(tabla.getByText(item.nombre,{exact:true})).toBeVisible();
      await expect(anterior).toBeDisabled();
      expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(2);
      expect(gets).toBe(3);
      expect(writes).toEqual([]);
    }
    const paginationPath = info.outputPath(`c05-pagination-${width}.json`);
    await writeFile(paginationPath, JSON.stringify({
      scope: 'laboratorio-local-paginacion-jwt-mysql-no-hardware',
      width, forward: width === 1280 ? 'click' : 'keyboard',
      returnedToFirst: width !== 1280, gets, writes: writes.length,
      page1Rows: data.items.length, page2Rows: next.items.length
    }, null, 2), 'utf8');
    await info.attach('pagination-' + width, {path: paginationPath, contentType: 'application/json'});
    const screenshotPath = info.outputPath(`c05-layout-${width}.png`);
    await page.screenshot({ path: screenshotPath, fullPage: true });
    await info.attach('layout-' + width, { path: screenshotPath, contentType: 'image/png' });
  });
}
for(const usuario of ['c0504real_admin_a','c0504real_admin_b']){
  test('denegacion empresarial '+usuario,async({page,request})=>{
    const jwt=await ingresarConJwtRealParaGuard(page,request,usuario);
    const r=await request.get(api+'/plataforma/empresas?pagina=1&tamano=25',{headers:{Authorization:'Bearer '+jwt}});
    expect(r.status()).toBe(403);
    expect(await r.text()).not.toContain('Empresa CI C05');
    let gets=0;
    page.on('request',r=>{if(esDirectorio(r.url())&&r.method()==='GET')gets++;});
    await page.goto('/plataforma');
    await expect(page).toHaveURL(/\/login\?plataforma=denegado/);
    await expect(page.getByRole('table',{name:'Empresas registradas'})).toHaveCount(0);
    expect(gets).toBe(0);
  });
}
test('anonimo sin directorio',async({page,request})=>{
  expect((await request.get(api+'/plataforma/empresas?pagina=1&tamano=25')).status()).toBe(401);
  let gets=0;
  page.on('request',r=>{if(esDirectorio(r.url())&&r.method()==='GET')gets++;});
  await page.goto('/plataforma');
  await expect(page).toHaveURL(/\/login/);
  await expect(page.getByRole('table',{name:'Empresas registradas'})).toHaveCount(0);
  expect(gets).toBe(0);
});
