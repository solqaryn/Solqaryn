import { auditQaUi02 } from './qa-ui02-audit';
import type { AuditEvidence } from './qa-ui02-audit';
import { expect, Page, test } from '@playwright/test';
import type { Request } from '@playwright/test';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { detectInternalUiCopy, inspectUiCopySource, inspectRenderedUiCopy } from './qa-ui-copy-audit';
import { matchesActivePaymentMethod, paymentCatalogDiagnostic } from './qa-route-fixtures';
import type { PaymentMethodFixture, RouteFixtureManifest } from './qa-route-fixtures';
import type { ApiResponse } from '../src/app/core/models/api-response.model';
import type { BancoLookup, MetodoPago } from '../src/app/core/models/metodo-pago.model';
import { REQUIRED_QA_WIDTHS, RESPONSIVE_ROUTES, RESPONSIVE_VIEWPORTS } from '../src/app/testing/qa-responsive-catalog';
export { RESPONSIVE_ROUTES, RESPONSIVE_VIEWPORTS } from '../src/app/testing/qa-responsive-catalog';

const ADMIN_USERNAME = process.env['PHASE7_BROWSER_ADMIN_USERNAME'];
const ADMIN_PASSWORD = process.env['PHASE7_ADMIN_PASSWORD'];
const subset = process.env['QA_RESPONSIVE_WIDTHS']?.split(',').map(Number);
if (subset && (subset.some(width => !RESPONSIVE_VIEWPORTS.some(viewport => viewport.width === width)) || new Set(subset).size !== subset.length)) {
  throw new Error('QA_RESPONSIVE_WIDTHS contiene anchos inválidos o duplicados.');
}
const viewports = subset ? RESPONSIVE_VIEWPORTS.filter(viewport => subset.includes(viewport.width)) : RESPONSIVE_VIEWPORTS;

async function login(page: Page): Promise<void> {
  if (!ADMIN_USERNAME || !ADMIN_PASSWORD) throw new Error('Configura credenciales efímeras de CI para el barrido.');
  await page.goto('/login');
  await page.locator('input[formcontrolname="nombreUsuario"]').fill(ADMIN_USERNAME);
  await page.locator('input[formcontrolname="password"]').fill(ADMIN_PASSWORD);
  await page.locator('button[type="submit"]').click();
  await page.waitForURL((url) => url.pathname !== '/login', { timeout: 20_000 });
}

async function bodyOverflow(page: Page): Promise<number> {
  return page.evaluate(() => Math.max(
    document.documentElement.scrollWidth,
    document.body?.scrollWidth ?? 0
  ) - document.documentElement.clientWidth);
}

async function overflowDiagnostic(page: Page): Promise<string> {
  return page.evaluate(() => {
    const root = document.documentElement;
    const width = root.clientWidth;
    const body = document.body;
    const offenders = Array.from(body.querySelectorAll<HTMLElement>('*')).flatMap(el => {
      const rect = el.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0 || rect.right <= width + 2) return [];
      const style = getComputedStyle(el);
      if (style.visibility === 'hidden' || style.display === 'none') return [];
      for (let parent = el.parentElement; parent && parent !== body; parent = parent.parentElement) {
        if (['auto', 'scroll', 'hidden', 'clip'].includes(getComputedStyle(parent).overflowX)) return [];
      }
      return [{ tag: el.tagName, cls: (el.getAttribute('class') ?? '').slice(0, 65), right: Math.round(rect.right) }];
    }).sort((a, b) => b.right - a.right).slice(0, 5);
    return JSON.stringify({ inner: innerWidth, client: width, rootScroll: root.scrollWidth,
      bodyScroll: body.scrollWidth, bodyWidth: Math.round(body.getBoundingClientRect().width),
      gutter: getComputedStyle(root).scrollbarGutter, offenders });
  });
}

async function auditGeometry(page: Page, route: string, mobile: boolean): Promise<void> {
  const result = await page.evaluate(({ route: currentRoute, mobile: isMobile }) => {
    const viewportWidth = document.documentElement.clientWidth;
    const visible = (element: Element): element is HTMLElement => {
      const html = element as HTMLElement;
      const rect = html.getBoundingClientRect();
      const style = getComputedStyle(html);
      return style.display !== 'none' && style.visibility !== 'hidden' && rect.width > 0 && rect.height > 0;
    };
    const inHorizontalScroller = (element: Element): boolean => {
      let parent = element.parentElement;
      while (parent) {
        const style = getComputedStyle(parent);
        if ((style.overflowX === 'auto' || style.overflowX === 'scroll') && parent.scrollWidth > parent.clientWidth + 2) return true;
        parent = parent.parentElement;
      }
      return false;
    };
    const outside: Array<Record<string, unknown>> = [];
    const clipped: Array<Record<string, unknown>> = [];
    const overlaps: Array<Record<string, unknown>> = [];
    const interactive = Array.from(document.querySelectorAll<HTMLElement>(
      'main a, main button, main input, main select, main textarea, main [role="button"], main h1, main h2, .topbar'
    )).filter(visible);
    for (const element of interactive) {
      if (inHorizontalScroller(element)) continue;
      const rect = element.getBoundingClientRect();
      if (rect.left < -2 || rect.right > viewportWidth + 2) {
        outside.push({ tag: element.tagName, className: element.className, text: (element.textContent ?? '').trim().slice(0, 100), left: rect.left, right: rect.right, viewportWidth });
      }
      const style = getComputedStyle(element);
      const hasText = (element.textContent ?? '').trim().length > 0;
      if (hasText && element.scrollWidth > element.clientWidth + 2 &&
          (style.overflowX === 'hidden' || style.textOverflow === 'ellipsis' || style.whiteSpace === 'nowrap')) {
        clipped.push({ tag: element.tagName, className: element.className, text: (element.textContent ?? '').trim().slice(0, 100), scrollWidth: element.scrollWidth, clientWidth: element.clientWidth });
      }
    }
    const tables = Array.from(document.querySelectorAll<HTMLTableElement>('main table')).filter(visible).flatMap((table) => {
      if (table.getBoundingClientRect().width <= viewportWidth + 2) return [];
      return inHorizontalScroller(table) ? [] : [{ width: table.getBoundingClientRect().width, viewportWidth }];
    });
    const badTargets = isMobile ? interactive.filter((element) => !inHorizontalScroller(element)).flatMap((element) => {
      if (!/^(BUTTON|A)$/.test(element.tagName)) return [];
      const rect = element.getBoundingClientRect();
      return rect.width < 36 || rect.height < 36 ? [{ tag: element.tagName, text: (element.textContent ?? '').trim().slice(0, 60), width: rect.width, height: rect.height }] : [];
    }) : [];
    const detailFields = Array.from(document.querySelectorAll<HTMLElement>('.detalle-row .mat-mdc-form-field')).filter(visible);
    if (isMobile) {
      for (const field of detailFields) {
        const rect = field.getBoundingClientRect();
        if (rect.width < 120) overlaps.push({ kind: 'detail-field-too-narrow', label: field.querySelector('mat-label')?.textContent?.trim(), width: rect.width });
      }
    }
    for (let index = 0; index < detailFields.length; index += 1) {
      const first = detailFields[index].getBoundingClientRect();
      for (let next = index + 1; next < detailFields.length; next += 1) {
        const second = detailFields[next].getBoundingClientRect();
        const width = Math.min(first.right, second.right) - Math.max(first.left, second.left);
        const height = Math.min(first.bottom, second.bottom) - Math.max(first.top, second.top);
        if (width > 4 && height > 4) overlaps.push({ kind: 'detail-field-overlap', first: index, second: next, width, height });
      }
    }
    const hiddenInteractive = Array.from(document.querySelectorAll<HTMLElement>('main button, main a, main input, main select, main textarea')).filter((element) => element.getAttribute('aria-hidden') === 'true' && visible(element)).map((element) => element.outerHTML.slice(0, 160));
    return { currentRoute, outside, clipped, overlaps, tables, badTargets, hiddenInteractive };
  }, { route, mobile });

  expect(result.outside, `Controles/encabezados fuera del viewport en ${route}: ${JSON.stringify(result.outside)}`).toEqual([]);
  expect(result.clipped, `Contenido crítico recortado en ${route}: ${JSON.stringify(result.clipped)}`).toEqual([]);
  expect(result.overlaps, `Campos estrechos o montados en ${route}: ${JSON.stringify(result.overlaps)}`).toEqual([]);
  expect(result.tables, `Tabla sin shell horizontal en ${route}: ${JSON.stringify(result.tables)}`).toEqual([]);
  expect(result.badTargets, `Acciones táctiles pequeñas en ${route}: ${JSON.stringify(result.badTargets)}`).toEqual([]);
  expect(result.hiddenInteractive, `Controles interactivos ocultos semánticamente en ${route}`).toEqual([]);
}

async function assertNavigationMode(page: Page, mobile: boolean): Promise<void> {
  const menu = page.locator('#menu-toggle');
  const sidebar = page.locator('#main-sidebar');
  if (mobile) {
    await expect(menu).toBeVisible();
    await expect(sidebar).not.toHaveClass(/abierto/);
    await menu.click();
    await expect(sidebar).toHaveClass(/abierto/);
    await expect(page.locator('.overlay')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(sidebar).not.toHaveClass(/abierto/);
    await expect(page.locator('.overlay')).toBeHidden();
  } else {
    await expect(menu).toBeHidden();
    await expect(sidebar).toBeVisible();
    const width = await sidebar.evaluate((element) => element.getBoundingClientRect().width);
    expect(width).toBeGreaterThan(180);
  }
}

// Wait for the actual browser requests, not a fixture-side catalogue read or
// an enabled attribute that can precede NgModel/options rendering.
async function navigateWithPaymentCatalogs(page: Page, route: string, paymentMethod: PaymentMethodFixture) {
  const waitCatalog = (path: string) => page.waitForResponse(response => {
    const url = new URL(response.url());
    return ['localhost', '127.0.0.1'].includes(url.hostname) && url.port === '5005' &&
      url.pathname === path && response.request().method() === 'GET';
  }, { timeout: 10_000 });
  const [methodsResponse, banksResponse, navigation] = await Promise.all([
    waitCatalog('/metodos-pago/activos'),
    waitCatalog('/metodos-pago/bancos-activos'),
    page.goto(route, { waitUntil: 'domcontentloaded' })
  ]);
  expect(methodsResponse.ok(), 'HTTP catálogo de métodos de pago: ' + methodsResponse.status()).toBe(true);
  expect(banksResponse.ok(), 'HTTP catálogo de bancos: ' + banksResponse.status()).toBe(true);
  const methods: ApiResponse<MetodoPago[]> = await methodsResponse.json();
  const banks: ApiResponse<BancoLookup[]> = await banksResponse.json();
  const diagnostic = paymentCatalogDiagnostic(methods.data, paymentMethod);
  expect(methods.success === true && Array.isArray(methods.data) &&
    methods.data.filter(item => matchesActivePaymentMethod(item, paymentMethod)).length === 1,
    'El catálogo del navegador debe incluir la identidad activa acreditada: ' + diagnostic).toBe(true);
  expect(banks.success === true && Array.isArray(banks.data),
    'El navegador debe recibir el catálogo de bancos válido, incluso cuando esté vacío').toBe(true);
  return navigation;
}

async function auditBankPagination(page: Page): Promise<void> {
  const host = page.locator('app-cuentas-bancarias');
  const paginator = host.locator('mat-paginator');
  const select = paginator.getByRole('combobox');
  await expect(paginator).toHaveCount(1);
  await expect(select).toHaveCount(1);
  await expect(select).toHaveAttribute('aria-disabled', 'false');
  await expect(select.locator('.mat-mdc-select-value-text')).toHaveText('50');

  // Exercise pointer and keyboard without force-clicking or invoking Angular internals.
  for (const size of [25, 50]) {
    if (size === 25) {
      await select.locator('.mat-mdc-select-trigger').click();
    } else {
      await select.focus();
      await expect(select).toBeFocused();
      await select.press('Enter');
    }
    await expect(select).toHaveAttribute('aria-expanded', 'true');
    const panelId = await select.getAttribute('aria-controls');
    if (!panelId) throw new Error('Paginador bancario sin panel accesible.');
    const panel = page.getByRole('listbox').and(page.locator('.mat-mdc-select-panel'));
    await expect(panel).toHaveCount(1);
    await expect(panel).toHaveAttribute('id', panelId);
    const option = panel.getByRole('option', { name: String(size), exact: true });
    await expect(option).toBeVisible();
    const [response] = await Promise.all([
      page.waitForResponse(r => {
        const url = new URL(r.url());
        return ['http://localhost:5005', 'http://127.0.0.1:5005'].includes(url.origin) &&
          url.pathname === '/cuentas-bancarias' && r.request().method() === 'GET' &&
          url.searchParams.get('page') === '1' && url.searchParams.get('pageSize') === String(size);
      }),
      option.click()
    ]);
    expect(response.ok()).toBe(true);
    const result = await response.json();
    expect(result.page).toBe(1);
    expect(result.pageSize).toBe(size);
    expect(Number.isSafeInteger(result.totalCount) && result.totalCount >= 0).toBe(true);
    expect(result.totalPages).toBe(Math.ceil(result.totalCount / size));
    expect(Array.isArray(result.items)).toBe(true);
    expect(result.items.length).toBe(Math.min(size, result.totalCount));
    await expect(panel).toBeHidden();
    await expect(host.locator('.loading-shade')).toHaveCount(0);
    await expect(host.locator('.error-alert')).toHaveCount(0);
    await expect(host.locator('table tr').filter({ has: page.locator('button.action-view') })).toHaveCount(result.items.length);
    await expect(select.locator('.mat-mdc-select-value-text')).toHaveText(String(size));
    const range = result.totalCount === 0 ? '0 de 0' : '1–' + Math.min(size, result.totalCount) + ' de ' + result.totalCount;
    await expect(paginator.locator('.mat-mdc-paginator-range-label')).toHaveText(range);
    await expect.poll(() => bodyOverflow(page)).toBeLessThanOrEqual(2);
  }
}

async function auditFirstSelectOverlay(page: Page, route: string, paymentMethod?: PaymentMethodFixture): Promise<void> {
  const invoicePayment = /^\/facturas\/\d+\/pagos$/.test(route);
  const locationEdit = /^\/ubicaciones-almacen\/\d+\/editar$/.test(route);
  const firstSelect = page.locator('main mat-select').first();
  if (!invoicePayment && !locationEdit && (await firstSelect.count() === 0 || !(await firstSelect.isVisible()))) return;
  let select = firstSelect;
  if (invoicePayment) {
    // The invoice and its payment/bank catalogues load independently.
    // A visible arrow is not an enabled Material combobox. Require the real
    // registration control and wait for its own readiness, not a fixed delay.
    select = page.locator('main .formulario mat-select').first();
    await expect(select, 'Método de pago de la factura en ' + route).toBeVisible();
    await expect(select, 'Catálogo de pago listo en ' + route).toBeEnabled();
    await expect(select, 'Selector de pago habilitado en ' + route).toHaveAttribute('aria-disabled', 'false');
    // El catálogo está disponible, pero el operador debe elegir expresamente.
    await expect(select, 'No elegir por orden del catálogo en ' + route).toHaveClass(/mat-mdc-select-empty/);
    await expect(page.getByRole('button', { name: 'Registrar pago', exact: true })).toBeDisabled();
  }
  // On the stock edit route, physical identity is deliberately immutable.
  // Check those controls really are disabled, then exercise an editable select.
  if (/^\/inventario\/existencias\/\d+\/editar$/.test(route)) {
    for (const name of ['productoId', 'productoVarianteId', 'almacenId']) {
      const locked = page.locator('main mat-select[name="' + name + '"]');
      await expect(locked).toHaveAttribute('aria-disabled', 'true');
      await expect(locked).toHaveAttribute('aria-expanded', 'false');
    }
    select = page.locator('main mat-select[aria-disabled="false"]:visible').first();
    await expect(select, 'Selector editable de ubicación en ' + route).toBeVisible();
  }
  if (locationEdit) {
    // AlmacenId is part of the immutable physical key. Require the lock,
    // then audit the specific editable parent selector, not a disabled arrow.
    const warehouse = page.locator('main mat-select[formcontrolname="almacenId"]');
    await expect(warehouse, 'Almacén persistido en ' + route).toBeVisible();
    await expect(warehouse).toHaveAttribute('aria-disabled', 'true');
    await expect(warehouse).toHaveAttribute('aria-expanded', 'false');
    await expect(warehouse.locator('.mat-mdc-select-value-text')).toHaveText(/\S/);
    select = page.locator('main mat-select[formcontrolname="ubicacionPadreId"]');
    await expect(select, 'Selector de padre en ' + route).toBeVisible();
    await expect(select, 'Catálogo de padres listo en ' + route).toHaveAttribute('aria-disabled', 'false');
  }
  // The arrow is a real pointer target of Material's combobox. Clicking the
  // center of an empty control can hit its floating label instead.
  let panel = page.locator('.mat-mdc-select-panel').first();
  if (invoicePayment) {
    // Con el selector vacío, abrir por teclado sin tocar el botón de cobro.
    await select.focus();
    await expect(select).toBeFocused();
    await select.press('Enter');
    await expect(select, 'Combobox de pago expandido en ' + route).toHaveAttribute('aria-expanded', 'true');
    const panelId = await select.getAttribute('aria-controls');
    if (!panelId) throw new Error('El combobox de pago abierto no declara su panel');
    panel = page.getByRole('listbox').and(page.locator('.mat-mdc-select-panel[id]').filter({
      has: page.getByRole('option')
    }));
    await expect(panel, 'Panel exclusivo de pago en ' + route).toHaveCount(1);
    await expect(panel, 'Relación accesible del panel de pago en ' + route).toHaveAttribute('id', panelId);
  } else if (locationEdit) {
    await select.focus();
    await expect(select).toBeFocused();
    await select.press('Enter');
    await expect(select).toHaveAttribute('aria-expanded', 'true');
    const panelId = await select.getAttribute('aria-controls');
    if (!panelId) throw new Error('El selector de padre no declara su panel');
    panel = page.getByRole('listbox').and(page.locator('.mat-mdc-select-panel'));
    await expect(panel).toHaveCount(1);
    await expect(panel).toHaveAttribute('id', panelId);
    await expect(panel.getByRole('option', { name: 'Sin padre · nivel raíz', exact: true })).toBeVisible();
  } else if (route === '/centros-costo') {
    // With rows, the first select belongs to the paginator. Its touch
    // target is part of the combobox; the decorative arrow is not.
    select = page.locator('main mat-paginator').getByRole('combobox');
    await expect(select).toBeVisible();
    await expect(select).toBeEnabled();
    await select.click();
    await expect(select).toHaveAttribute('aria-expanded', 'true');
    const panelId = await select.getAttribute('aria-controls');
    if (!panelId) throw new Error('El paginador de centros de costo no declara su panel');
    panel = page.getByRole('listbox');
    await expect(panel).toHaveAttribute('id', panelId);
  } else {
    await select.locator('.mat-mdc-select-arrow-wrapper').click();
  }
  await expect(panel, `El select no abrió panel en ${route}`).toBeVisible();
  if (process.env.QA_RESPONSIVE_WIDTHS) {
    expect(await inspectRenderedUiCopy(page), 'Texto interno en selector de ' + route).toEqual([]);
  }
  if (invoicePayment && process.env.QA_RESPONSIVE_WIDTHS) {
    if (!paymentMethod) throw new Error('Falta identidad de método de pago acreditado en el manifest');
    await expect(panel.getByRole('option', { name: paymentMethod.nombre, exact: true }),
      'El método de pago persistido debe aparecer en el selector de la factura').toBeVisible();
  }
  const geometry = await panel.evaluate((element) => {
    const rect = element.getBoundingClientRect();
    const viewportWidth = document.documentElement.clientWidth;
    const clippedOptions = Array.from(element.querySelectorAll<HTMLElement>('.mat-mdc-option')).filter((option) => {
      const optionRect = option.getBoundingClientRect();
      return optionRect.right > viewportWidth + 2 || optionRect.left < -2 || option.scrollWidth > option.clientWidth + 2;
    }).length;
    return { left: rect.left, right: rect.right, width: rect.width, viewportWidth, clippedOptions };
  });
  expect(geometry.left, `Panel select fuera por la izquierda en ${route}`).toBeGreaterThanOrEqual(-2);
  expect(geometry.right, `Panel select fuera por la derecha en ${route}`).toBeLessThanOrEqual(geometry.viewportWidth + 2);
  expect(geometry.width, `Panel select ilegible en ${route}`).toBeGreaterThanOrEqual(Math.min(320, geometry.viewportWidth - 24));
  expect(geometry.clippedOptions, `Opciones de select recortadas en ${route}`).toBe(0);
  await page.keyboard.press('Escape');
  await expect(panel).toBeHidden();
  if (invoicePayment && process.env.QA_RESPONSIVE_WIDTHS && paymentMethod) {
    await expect(select).toHaveClass(/mat-mdc-select-empty/);
    await select.focus();
    await select.press('Enter');
    await page.getByRole('option', { name: paymentMethod.nombre, exact: true }).click();
    await expect(select.locator('.mat-mdc-select-value-text')).toHaveText(paymentMethod.nombre);
    await expect(select).toHaveAttribute('aria-expanded', 'false');
  }
  if (locationEdit) {
    await expect(select).toHaveAttribute('aria-expanded', 'false');
    await expect(page.locator('main mat-select[formcontrolname="almacenId"]')).toHaveAttribute('aria-disabled', 'true');
  }
}

type ApiActivity = { pending: Set<Request>; lastActivity: number; completed: number; aborted: number };
type InterfaceSnapshot = {
  busy: number; tables: number; rows: number; emptyMarkers: number;
  alerts: number; forms: number; tabs: number; controls: number;
};
type InterfaceEvidence = {
  settled: InterfaceSnapshot; afterInteraction: InterfaceSnapshot;
  apiCompleted: number; apiAborted: number;
};

// The initial heading alone is not proof of a loaded interface. Observe the
// actual local API requests and visible loading markers, then measure again.
// No artificial responses, injected tokens, credentials or DOM text in evidence.
async function interfaceSnapshot(page: Page, route: string): Promise<InterfaceSnapshot> {
  const root = route === '/' || route === '/login' ? 'form[aria-labelledby="login-title"]'
    : route.startsWith('/tienda') ? 'main' : '#main-content';
  return page.locator(root).first().evaluate(element => {
    const visible = (candidate: Element): boolean => {
      const rect = candidate.getBoundingClientRect();
      const style = getComputedStyle(candidate);
      return rect.width > 0 && rect.height > 0 && style.display !== 'none' && style.visibility !== 'hidden';
    };
    const count = (selector: string): number =>
      (element.matches(selector) && visible(element) ? 1 : 0) +
      [...element.querySelectorAll(selector)].filter(visible).length;
    return {
      busy: count('mat-spinner, mat-progress-spinner, [aria-busy="true"], .loading-layout[role="status"]'),
      tables: count('table, [role="table"], [role="grid"]'),
      rows: count('tbody tr:not(.mat-mdc-no-data-row), [role="row"]:not([role="columnheader"])'),
      emptyMarkers: count('.empty, .empty-state, .mat-mdc-no-data-row, [data-testid="empty-state"]'),
      alerts: count('[role="alert"]'),
      forms: count('form'),
      tabs: count('[role="tab"]'),
      controls: count('button, a[href], input, select, textarea, [role="button"], [role="combobox"]')
    };
  });
}

async function awaitSettledInterface(page: Page, route: string, errors: string[], activity: ApiActivity): Promise<InterfaceSnapshot> {
  let observed: InterfaceSnapshot | undefined;
  let idleSince = 0;
  await expect.poll(async () => {
    if (errors.length) return true;
    observed = await interfaceSnapshot(page, route);
    if (observed.busy > 0 || activity.pending.size > 0) {
      idleSince = 0;
      return false;
    }
    const now = Date.now();
    if (!idleSince) idleSince = now;
    return now - Math.max(idleSince, activity.lastActivity) >= 350;
  }, {
    timeout: 20_000, intervals: [100, 200, 350, 500],
    message: 'La interfaz no terminó la carga de datos y controles en ' + route
  }).toBe(true);
  assertNoRouteErrors(route, errors);
  if (!observed) throw new Error('No se obtuvo estado de interfaz en ' + route);
  expect(activity.pending.size, 'Solicitudes API pendientes en ' + route).toBe(0);
  expect(observed.busy, 'Indicadores de carga activos en ' + route).toBe(0);
  return observed;
}

function assertNoRouteErrors(route: string, errors: string[]): void {
  expect(errors, 'Errores definitivos en ' + route + ': ' + errors.join(' | ')).toEqual([]);
}

function monitor(target: Page, destino: string[]): ApiActivity {
  const activity: ApiActivity = { pending: new Set(), lastActivity: Date.now(), completed: 0, aborted: 0 };
  const localApi = (url: URL) => ['localhost', '127.0.0.1'].includes(url.hostname) && url.port === '5005';
  target.on('console', (message) => { if (message.type() === 'error') destino.push(message.text()); });
  target.on('pageerror', (error) => destino.push(`pageerror: ${error.message}`));
  target.on('request', request => {
    const url = new URL(request.url());
    if (localApi(url)) {
      activity.pending.add(request);
      activity.lastActivity = Date.now();
    }
    const header = request.headers()['x-empresa-id'];
    if (header && url.origin !== 'http://127.0.0.1:5005' && url.origin !== 'http://localhost:5005') {
      destino.push('Cabecera de tenant fuera de API local: ' + url.origin);
    }
  });
  target.on('requestfinished', request => {
    if (activity.pending.delete(request)) {
      activity.completed++;
      activity.lastActivity = Date.now();
    }
  });
  target.on('requestfailed', request => {
    if (activity.pending.delete(request)) {
      activity.aborted++;
      activity.lastActivity = Date.now();
    }
  });
  target.on('response', response => {
    const url = new URL(response.url());
    if (['localhost', '127.0.0.1'].includes(url.hostname) && url.port === '5005' && response.status() >= 400) {
      destino.push('API ' + response.status() + ' ' + url.pathname);
    }
  });
  return activity;
}

async function certifyRoute(page: Page, route: string, mobile: boolean, errors: string[],
  activity: ApiActivity, paymentMethod?: PaymentMethodFixture): Promise<InterfaceEvidence | undefined> {
  errors.length = 0;
  const invoicePayment = !!process.env.QA_RESPONSIVE_WIDTHS && /^\/facturas\/\d+\/pagos$/.test(route);
  if (invoicePayment && !paymentMethod) throw new Error('Falta identidad de método de pago acreditado en el manifest');
  // Only the historic unauthenticated reference in the isolated QA sweep.
  // A 403 is the intentional fail-closed result, never a successful receipt.
  const orderDenial = !!process.env.QA_RESPONSIVE_WIDTHS && route === '/tienda/pedido/1';
  const deniedPath = '/tienda/cuenta/pedidos/checkout/1';
  const failedResponses: string[] = [];
  const trackFailure = (r: import('@playwright/test').Response) => {
    if (r.status() >= 400) failedResponses.push(r.status() + ' ' + new URL(r.url()).pathname);
  };
  if (orderDenial) page.on('response', trackFailure);
  const denyResponse = orderDenial ? page.waitForResponse(r =>
    ['http://127.0.0.1:5005', 'http://localhost:5005'].includes(new URL(r.url()).origin) && new URL(r.url()).pathname === deniedPath &&
    r.request().method() === 'GET', { timeout: 20_000 }) : null;
  const response = invoicePayment && paymentMethod
    ? await navigateWithPaymentCatalogs(page, route, paymentMethod)
    : await page.goto(route, { waitUntil: 'domcontentloaded' });
  expect(response?.ok(), `HTTP no válido en ${route}`).toBe(true);
  if (denyResponse) {
    try {
      const denial = await denyResponse;
      expect(denial.status()).toBe(403);
      const headers = await denial.request().allHeaders();
      expect(headers['x-storefront-session']).toBeUndefined();
      expect(headers['x-storefront-order-key']).toBeUndefined();
      const payload = await denial.json();
      expect(payload.success).toBe(false);
      expect(payload.data == null).toBe(true);
      const main = page.locator('main#pedido-principal');
      await expect(main.getByRole('heading', { name: 'No pudimos cargar tu referencia', exact: true })).toBeVisible();
      await expect(main.getByRole('button', { name: 'Iniciar sesión', exact: true })).toBeVisible();
      await expect(main.locator('.confirmation-card, .reference-box, .order-lines, .total-box')).toHaveCount(0);
      // No other response or error is waived. Consume only the single proven
      // denial and its own standard Chromium console diagnostic.
      expect(failedResponses).toEqual(['403 ' + deniedPath]);
      const expectedApi = 'API 403 ' + deniedPath;
      const expectedConsole = 'Failed to load resource: the server responded with a status of 403 (Forbidden)';
      expect(errors.filter(e => e === expectedApi)).toHaveLength(1);
      expect(errors.filter(e => e === expectedConsole).length).toBeLessThanOrEqual(1);
      expect(errors.filter(e => e !== expectedApi && e !== expectedConsole)).toEqual([]);
      errors.splice(0, errors.length);
      console.info('QA_P2_PEDIDO_SIN_ACCESO_PASS width=' + (await page.evaluate(() => innerWidth)));
    } finally { page.off('response', trackFailure); }
  }
  const esperado = route === '/' ? '/login' : route;
  await expect.poll(() => new URL(page.url()).pathname.replace(/\/$/, '') || '/', {
    message: `Ruta solicitada ${route}: no aceptar redirecciones inesperadas`, timeout: 15_000
  }).toBe(esperado);
  assertNoRouteErrors(route, errors);
  const heading = esperado === '/login' ? page.locator('form[aria-labelledby="login-title"]')
    : route.startsWith('/tienda') ? page.locator('main h1').first() : page.locator('#main-content h1').first();
  if (esperado !== '/login') {
    await expect(route.startsWith('/tienda') ? page.locator('main').first() : page.locator('#main-content')).toBeVisible();
  }
  // A recorded HTTP/console error is already fatal under the existing contract.
  // Do not wait another 15s for a heading that cannot load after that error.
  await expect.poll(async () => errors.length > 0 || await heading.isVisible(), {
    timeout: 15_000, intervals: [100, 250, 500], message: 'Contenido principal visible en ' + route
  }).toBe(true);
  assertNoRouteErrors(route, errors);
  await expect(heading).toBeVisible();
  // Evitar medir texto durante la descarga de fuentes; sus errores siguen siendo FAIL.
  await page.evaluate(async () => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      await Promise.race([document.fonts.ready, new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error('Fuentes no listas en 10 segundos')), 10_000);
      })]);
    } finally { clearTimeout(timer); }
  });
  assertNoRouteErrors(route, errors);
  try {
    await expect.poll(async () => errors.length > 0 || await bodyOverflow(page) <= 2, { timeout: 5_000 }).toBe(true);
  } catch {
    throw new Error('Desborde de documento en ' + route + ': ' + await overflowDiagnostic(page));
  }
  assertNoRouteErrors(route, errors);
  const settled = process.env.QA_RESPONSIVE_WIDTHS ? await awaitSettledInterface(page, route, errors, activity) : undefined;
  if (settled) expect(await inspectRenderedUiCopy(page), 'Texto interno en interfaz cargada de ' + route).toEqual([]);
  if (settled && /^\/clientes\/\d+\/editar$/.test(route)) {
    const refresh = page.getByRole('region', { name: 'Crédito del cliente', exact: true })
      .getByRole('button', { name: 'Actualizar', exact: true });
    await expect(refresh).toBeVisible();
    await expect(refresh.locator('mat-icon')).toBeVisible();
    const bounds = await refresh.evaluate(button => {
      const icon = button.querySelector('mat-icon');
      if (!icon) throw new Error('Falta el icono del botón Actualizar');
      const a = icon.getBoundingClientRect(), b = button.getBoundingClientRect();
      return { outside: Math.max(b.left-a.left,b.top-a.top,a.right-b.right,a.bottom-b.bottom), height: b.height };
    });
    expect(bounds.outside, 'El icono Actualizar debe quedar dentro del botón').toBeLessThanOrEqual(2);
    expect(bounds.height, 'El botón Actualizar debe medir al menos 44 px de alto').toBeGreaterThanOrEqual(44);
    console.log('QAUI02_CLIENTE_ACTUALIZAR=PASS width=' + (await page.evaluate(() => innerWidth)));
  }
  if (settled && /^\/compras\/\d+$/.test(route)) {
    const back = page.locator('app-compra-detail').getByRole('link', { name: 'Volver a compras', exact: true });
    await expect(back).toBeVisible();
    for (let i = 0; i < 100 && !await back.evaluate(a => document.activeElement === a); i++) {
      await page.keyboard.press('Tab');
    }
    await expect(back).toBeFocused();
    await page.keyboard.press('Tab');
    await expect(back).not.toBeFocused();
    await page.evaluate(() => window.scrollBy({ top: 180, behavior: 'instant' }));
    await page.keyboard.press('Shift+Tab');
    await expect(back).toBeFocused();
    await expect.poll(() => back.evaluate(a => {
      const r = a.getBoundingClientRect();
      const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
      const barra = a.ownerDocument.querySelector('header.topbar');
      const floor = Math.max(0, barra?.getBoundingClientRect().bottom ?? 0);
      return document.activeElement === a && a.matches(':focus-visible') && r.top >= floor - 1 &&
        r.bottom <= innerHeight && hit !== null && a.contains(hit);
    }), { message: 'El enlace Volver a compras debe seguir visible al retroceder con el teclado' }).toBe(true);
    console.log('QAUI02_COMPRA_VOLVER=PASS width=' + await page.evaluate(() => innerWidth));
  }
  if (settled && /^\/compras\/\d+\/editar$/.test(route)) {
    const form = page.locator('app-compra-form');
    if (await form.locator('.proveedor-existente').isVisible()) {
      const quitar = form.getByRole('button', { name: 'Quitar proveedor seleccionado', exact: true });
      await expect(quitar).toBeVisible();
      await expect(quitar.locator('mat-icon')).toHaveAttribute('aria-hidden', 'true');
      console.log('QAUI02_COMPRA_PROVEEDOR=PASS width=' + await page.evaluate(() => innerWidth));
    }
  }
  if (settled && /^\/facturas-proveedor\/(?:nueva|\d+\/editar)$/.test(route)) {
    const form = page.locator('app-factura-proveedor-form');
    const lines = form.locator('.detail');
    const count = await lines.count();
    for (let i = 0; i < count; i++) {
      const quitar = lines.nth(i).getByRole('button', { name: 'Quitar línea ' + (i + 1), exact: true });
      await expect(quitar).toBeVisible();
      await expect(quitar.locator('mat-icon')).toHaveAttribute('aria-hidden', 'true');
    }
    if (count > 0) console.log('QAUI02_FACTURA_PROVEEDOR_LINEA=PASS width=' + await page.evaluate(() => innerWidth));
  }
  if (route.startsWith('/tienda')) await auditGeometry(page, route, mobile);
  if (route !== '/' && !route.startsWith('/tienda') && route !== '/login') {
    await auditGeometry(page, route, mobile);
    const superficies = await page.evaluate(() => {
      const probe = document.createElement('span');
      probe.style.backgroundColor = 'var(--color-surface)';
      document.body.append(probe);
      const esperado = getComputedStyle(probe).backgroundColor;
      probe.remove();
      return [...document.querySelectorAll<HTMLElement>('.app-list-surface, .mat-mdc-card')]
        .filter(el => el.getBoundingClientRect().width > 0 && el.getBoundingClientRect().height > 0 && getComputedStyle(el).visibility !== 'hidden')
        .filter(el => getComputedStyle(el).backgroundColor !== esperado)
        .map(el => ({ clase: el.className, color: getComputedStyle(el).backgroundColor, esperado }));
    });
    expect(superficies, 'Superficies que no respetan el token empresarial en ' + route).toEqual([]);
    if (process.env.QA_RESPONSIVE_WIDTHS && (route === '/compras/nueva' || route === '/ventas/nueva')) {
      // These forms deliberately fetch product options on search, rather than
      // preloading the entire catalogue. Exercise the genuine remote search.
      const sku = process.env.QA_ROUTE_FIXTURE_PRODUCT_SKU;
      if (!sku) throw new Error('Falta SKU acreditado para búsqueda comercial');
      if (route === '/ventas/nueva') {
        await page.getByRole('checkbox', { name: /Exonerar excepcionalmente/ }).check();
        await page.locator('textarea[formcontrolname="motivoExoneracionEnvio"]').fill('Retiro en mostrador QA');
      }
      const tipo = route === '/ventas/nueva' ? 'venta' : 'compra';
      await page.getByTestId(tipo + '-producto-autocomplete').fill(sku);
      const option = page.locator('.mat-mdc-autocomplete-panel .mat-mdc-option').filter({ hasText: sku });
      await expect(option).toHaveCount(1);
      await expect(option).toBeVisible();
      const productPanel = page.locator('.mat-mdc-autocomplete-panel');
      await expect(productPanel).toBeVisible();
      expect(await inspectRenderedUiCopy(page), 'Texto interno en búsqueda comercial de ' + route).toEqual([]);
      const panelRect = await productPanel.evaluate(element => {
        const rect = element.getBoundingClientRect();
        return { left: rect.left, right: rect.right, viewport: document.documentElement.clientWidth };
      });
      expect(panelRect.left, 'Búsqueda comercial fuera del viewport por la izquierda').toBeGreaterThanOrEqual(-2);
      expect(panelRect.right, 'Búsqueda comercial fuera del viewport por la derecha').toBeLessThanOrEqual(panelRect.viewport + 2);
      await option.click();
      await expect(productPanel).toBeHidden();
      await expect(page.locator('main mat-select[formcontrolname="productoId"]').first()).not.toHaveClass(/mat-mdc-select-empty/);
      await auditGeometry(page, route, mobile);
      try {
        await expect.poll(() => bodyOverflow(page), { timeout: 5_000,
          message: 'Desborde tras búsqueda comercial en ' + route }).toBeLessThanOrEqual(2);
      } catch {
        throw new Error('Desborde tras búsqueda comercial en ' + route + ': ' + await overflowDiagnostic(page));
      }
      assertNoRouteErrors(route, errors);
    }
    await auditFirstSelectOverlay(page, route, paymentMethod);
    if (route === '/cuentas-bancarias' && process.env.QA_RESPONSIVE_WIDTHS) await auditBankPagination(page);
    if (route === '/ventas/nueva') {
      const priceInputs = page.locator('main input[formcontrolname="precioUnitario"]');
      await expect(priceInputs.first(), 'Debe existir un precio unitario de catálogo').toBeVisible();
      for (let index = 0; index < await priceInputs.count(); index += 1) {
        // readonly is an HTML boolean attribute; Material serializes it as "true".
        // Verify the browser property, not a particular attribute spelling.
        await expect(priceInputs.nth(index), 'El precio unitario debe ser solo lectura').toHaveJSProperty('readOnly', true);
        await expect(priceInputs.nth(index), 'El precio unitario no debe ser editable').not.toBeEditable();
        await expect(priceInputs.nth(index), 'El precio unitario debe declarar lectura').toHaveAttribute('aria-readonly', 'true');
      }
    }
  }
  let afterInteraction: InterfaceSnapshot | undefined;
  if (settled) {
    afterInteraction = await awaitSettledInterface(page, route, errors, activity);
    expect(await bodyOverflow(page), 'Desborde de interfaz cargada en ' + route).toBeLessThanOrEqual(2);
    await auditGeometry(page, route, mobile);
    expect(await inspectRenderedUiCopy(page), 'Texto interno al terminar interacciones de ' + route).toEqual([]);
  }
  if (settled && /^\/inventario\/(?:ajustes|existencias)\/(?:nuevo|nueva|\d+\/editar)$/.test(route)) {
    // A populated hint can wrap to two lines at 320px without causing page overflow.
    // Assert actual geometry, not merely scrollWidth, after catalogue settlement.
    if (/^\/inventario\/ajustes\/\d+\/editar$/.test(route)) {
      await expect(page.locator('app-ajuste-form').getByText('Selecciona la variante física concreta.', { exact: true }).first()).toBeVisible();
    }
    await expect.poll(() => page.locator('app-ajuste-form, app-existencia-variante-form').evaluateAll(hosts =>
      hosts.flatMap(host => {
        const fields = Array.from(host.querySelectorAll('mat-form-field'));
        const visible = (node: Element) => {
          const r = node.getBoundingClientRect();
          const style = getComputedStyle(node);
          return r.width > 0 && r.height > 0 && style.display !== 'none' && style.visibility !== 'hidden';
        };
        return fields.flatMap((field, index) => Array.from(field.querySelectorAll('mat-hint, mat-error'))
          .filter(visible).flatMap(message => {
            const r = message.getBoundingClientRect();
            const own = field.getBoundingClientRect();
            const intersects = fields.some(other => {
              if (other === field || !visible(other)) return false;
              const box = other.querySelector('.mat-mdc-text-field-wrapper')?.getBoundingClientRect();
              return !!box && Math.min(r.right, box.right) - Math.max(r.left, box.left) > 2 &&
                Math.min(r.bottom, box.bottom) - Math.max(r.top, box.top) > 2;
            });
            return r.bottom > own.bottom + 2 || intersects ? [{ field: index, intersects }] : [];
          }));
      })), { message: 'Ayudas o errores de inventario superpuestos en ' + route }).toEqual([]);
  }
  const caracteresInvalidos = await page.locator('body').innerText().then(texto => /\uFFFD|Ã[¡©­³º±]/.test(texto));
  expect(caracteresInvalidos, 'Texto con codificación defectuosa en ' + route).toBe(false);
  expect(new URL(page.url()).pathname.replace(/\/$/, '') || '/', `Redirección tardía en ${route}`).toBe(esperado);
  expect(errors, `Errores de consola en ${route}: ${errors.join(' | ')}`).toEqual([]);
  return settled && afterInteraction
    ? { settled, afterInteraction, apiCompleted: activity.completed, apiAborted: activity.aborted }
    : undefined;
}

test.describe('Responsive global — route sweep y regression gate', () => {
  test.describe.configure({ mode: process.env.QA_RESPONSIVE_WIDTHS ? 'parallel' : 'default', retries: 0 });

  test('el catálogo compartido no repite rutas y cubre los anchos QA', () => {
    expect(new Set(RESPONSIVE_ROUTES).size).toBe(RESPONSIVE_ROUTES.length);
    const widths = RESPONSIVE_VIEWPORTS.map(viewport => Number(viewport.width));
    expect(new Set(widths).size).toBe(widths.length);
    expect(REQUIRED_QA_WIDTHS.filter(width => !widths.includes(width))).toEqual([]);
  });

  test('QA-UI-01 — textos internos ausentes de plantillas y literales de aplicación', () => {
    test.skip(!process.env.QA_RESPONSIVE_WIDTHS, 'Control exclusivo de la matriz QA desechable.');
    for (const sample of ['plan de implementación', 'planes de implementación', 'plan implementación', 'plan de implementacion', 'N6.7', 'ERP-N1.3/N1.4', 'ERP-N1.4', 'Fase 7', 'roadmap', 'microtarea', 'pendiente de implementar']) {
      expect(detectInternalUiCopy(sample), 'El detector debe rechazar ' + sample).not.toEqual([]);
    }
    for (const sample of ['Plan actual', 'Pago pendiente', 'No hay datos', 'Vista de demostración', 'Política de impuestos (JSON)']) {
      expect(detectInternalUiCopy(sample), 'El detector debe respetar ' + sample).toEqual([]);
    }
    const audit = inspectUiCopySource(resolve(process.cwd(), 'src'));
    expect(audit.files, 'Inventario transversal de fuentes').toBeGreaterThan(0);
    console.info('[QA-UI-01-COPY] fuentes=' + audit.files + ' hallazgos=' + audit.findings.length);
    expect(audit.findings, 'Textos internos encontrados en fuentes de la aplicación').toEqual([]);
  });

  if (process.env.QA_P2_ORDER_RECOVERY === 'true') {
    for (const viewport of viewports) {
      test(`QA P2 referencia protegida ${viewport.name}x${viewport.height}`, async ({ browser }, testInfo) => {
        const guest = await browser.newContext({ baseURL: testInfo.project.use.baseURL,
          viewport: { width: viewport.width, height: viewport.height } });
        try {
          const page = await guest.newPage();
          const errors: string[] = [];
          const result = await certifyRoute(page, '/tienda/pedido/1', viewport.mobile, errors, monitor(page, errors));
          expect(result).toBeDefined();
          expect(errors).toEqual([]);
        } finally { await guest.close(); }
      });
    }
  }
  for (const viewport of viewports) {
    test(`${viewport.name}x${viewport.height} recorre todas las rutas reales`, async ({ page, browser }, testInfo) => {
      test.setTimeout(45 * 60_000);
      const size = { width: viewport.width, height: viewport.height };
      await page.setViewportSize(size);
      page.setDefaultTimeout(8000);
      page.setDefaultNavigationTimeout(12000);
      const manifest: RouteFixtureManifest = JSON.parse(process.env.QA_ROUTE_FIXTURE_MANIFEST ?? '{}');
      if (process.env.QA_RESPONSIVE_WIDTHS && !process.env.QA_ROUTE_FIXTURE_MANIFEST) throw new Error('Falta manifest de fixtures reales.');
      // The normal sweep remains exhaustive. Only the separately identified,
      // disposable recovery workflow may select the exact previously failed routes.
      const recovery = process.env.QA_AUTH01_RECOVERY_ROUTES;
      let rutas: readonly string[] = RESPONSIVE_ROUTES;
      if (recovery) {
        if (process.env.CI !== 'true' || process.env.GITHUB_REF !== 'refs/heads/qa' ||
            process.env.GITHUB_WORKFLOW !== 'QA - AUTH01 recuperación granular del barrido' ||
            !process.env.QA_RESPONSIVE_WIDTHS || process.env.QA_UI02_ROUTES === 'true')
          throw new Error('Selección granular denegada fuera de recuperación QA.');
        const seleccion: unknown = JSON.parse(recovery)[String(viewport.width)];
        if (!Array.isArray(seleccion) || !seleccion.length ||
            new Set(seleccion).size !== seleccion.length ||
            seleccion.some(r => typeof r !== 'string' || !RESPONSIVE_ROUTES.includes(r)))
          throw new Error('Selección granular no acreditada.');
        rutas = seleccion;
      }
      const resultados: { ruta: string; urlProbada?: string; estado: 'PASS' | 'FAIL' | 'NOT_RUN'; motivo?: string;
        modo?: 'LOGIN' | 'TIENDA_PREVIEW' | 'AUTH_FIXTURE' | 'AUTH_BASE'; interfaz?: InterfaceEvidence; accesibilidad?: AuditEvidence }[] =
        rutas.map(ruta => ({ ruta, estado: 'NOT_RUN' }));
      const errors: string[] = [];
      const guestErrors: string[] = [];
      const pageActivity = monitor(page, errors);
      const guestContext = await browser.newContext({ baseURL: testInfo.project.use.baseURL, viewport: size });
      try {
        const guest = await guestContext.newPage();
        guest.setDefaultTimeout(8000);
        guest.setDefaultNavigationTimeout(12000);
        const guestActivity = monitor(guest, guestErrors);
        let falloLogin: string | undefined;
        try {
          await login(page);
          await assertNavigationMode(page, viewport.mobile);
        } catch (error) {
          falloLogin = error instanceof Error ? error.message.slice(0, 500) : 'No se pudo abrir una sesión de prueba.';
        }
        for (const resultado of resultados) {
          const route = resultado.ruta;
          const publico = route === '/' || route === '/login' || route.startsWith('/tienda');
          if (!publico && falloLogin) {
            resultado.motivo = falloLogin;
            continue;
          }
          const fixture = manifest[route];
          // Every parameterized administrative route must be backed by an
          // explicitly verified record. The storefront development build is
          // a preview and must never be counted as authenticated live data.
          resultado.modo = route.startsWith('/tienda') ? 'TIENDA_PREVIEW' :
            publico ? 'LOGIN' : fixture && 'url' in fixture ? 'AUTH_FIXTURE' : 'AUTH_BASE';
          if (process.env.QA_RESPONSIVE_WIDTHS && !publico && /\/1(?:\/|$)/.test(route) && !fixture) {
            resultado.estado = 'FAIL';
            resultado.motivo = 'Ruta parametrizada sin identidad persistida acreditada.';
            continue;
          }
          if (fixture && 'error' in fixture) {
            resultado.estado = 'FAIL';
            resultado.motivo = fixture.error;
            continue;
          }
          const urlProbada = fixture && 'url' in fixture ? fixture.url : route;
          resultado.urlProbada = urlProbada;
          let isolated: Page | undefined;
          try {
            let target = publico ? guest : page;
            let routeErrors = publico ? guestErrors : errors;
            let routeActivity = publico ? guestActivity : pageActivity;
            // A late response from a prior page must not be attributed to the next route.
            // Use the already authenticated browser context; never inject or bypass auth.
            if (process.env.QA_RESPONSIVE_WIDTHS) {
              isolated = await target.context().newPage();
              target = isolated;
              await target.setViewportSize(size);
              target.setDefaultTimeout(8000);
              target.setDefaultNavigationTimeout(12000);
              routeErrors = [];
              routeActivity = monitor(target, routeErrors);
            }
            resultado.interfaz = await test.step(route, () => certifyRoute(target, urlProbada, viewport.mobile, routeErrors,
              routeActivity, fixture && 'url' in fixture ? fixture.paymentMethod : undefined));
            if (process.env.QA_RESPONSIVE_WIDTHS && !resultado.interfaz) {
              throw new Error('Evidencia del estado cargado ausente.');
            }
            if (process.env.QA_UI02_ROUTES === 'true') {
              resultado.accesibilidad = await test.step('QA-UI-02: ' + route, () => auditQaUi02(target));
            }
            resultado.estado = 'PASS';
          } catch (error) {
            resultado.estado = 'FAIL';
            resultado.motivo = error instanceof Error ? error.message.slice(0, 1600) : 'Falló una comprobación de la ruta.';
          } finally {
            if (isolated) await isolated.close();
          }
        }
      } finally {
        const path = testInfo.outputPath('qa-route-audit.json');
        mkdirSync(dirname(path), { recursive: true });
        writeFileSync(path, JSON.stringify({ width: viewport.width, sha: process.env['GITHUB_SHA'] ?? null, resultados }, null, 2));
        await guestContext.close();
      }
      if (process.env.QA_UI02_ROUTES === 'true') {
        const count = resultados.filter(r => r.accesibilidad).length;
        const affected = resultados.filter(r => r.accesibilidad?.findings.length).length;
        console.info('QAUI02_ROUTE_COVERAGE width=' + viewport.width + ' measured=' + count + ' affected=' + affected);
        expect(resultados, 'Matriz oficial: 150 rutas únicas').toHaveLength(150);
        expect(count, 'No certificar rutas que no se pudieron medir').toBe(150);
        expect(resultados.flatMap(r => (r.accesibilidad?.findings ?? []).map(f => ({ ruta: r.ruta, ...f }))),
          'Hallazgos de accesibilidad e iconografía').toEqual([]);
      }
      // Include the precise failure in CI output as well as the JSON artifact.
      expect(resultados.filter(resultado => resultado.estado !== 'PASS')
        .map(({ ruta, estado, motivo }) => ({ ruta, estado, motivo }))).toEqual([]);
    });
  }
});
