// C15-04.M05.04: independent private native-zoom evidence in isolated P4/V19 CI.
// No response interception, JWT storage injection or grants. V19 creates synthetic clients/providers via real API and reads isolated SQL product fixtures.
import { chromium, expect } from '@playwright/test';
import assert from 'node:assert/strict';
import { waitForJsonResponse } from './c1504-fresh-json-response.mjs';
import { mkdtemp, mkdir, writeFile, readFile, rm } from 'node:fs/promises';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const exec = promisify(execFile);
const origin = 'http://127.0.0.1:4200';
const suite = process.env.C1504_NATIVE_ZOOM_SUITE ?? 'P4';
assert.ok(suite === 'P4' || suite === 'V19', 'Unknown native zoom suite');
const api = suite === 'P4' ? process.env.P4_API_URL : process.env.C1504_API_URL;
const password = suite === 'P4' ? process.env.P4_TEST_PASSWORD : process.env.C1504_TEST_PASSWORD;
assert.ok(process.env.CI === 'true' && /^[a-f0-9]{40}$/.test(process.env.GITHUB_SHA || '') &&
  api === 'http://127.0.0.1:5005' && password && process.env.DISPLAY,
  'Requires isolated GitHub CI and X11');
const users = suite === 'P4' ? [[1,'p4_admin_a'],[2,'p4_admin_b']] : [[1,'c1504_admin_a'],[2,'c1504_admin_b']];
async function seedV19Fixtures() {
  const connection = process.env.ConnectionStrings__DefaultConnection ?? '';
  assert.ok(process.env.GITHUB_REF === 'refs/heads/dev' &&
    /(?:^|;)Server=127\.0\.0\.1;/.test(connection) &&
    /(?:^|;)Database=solqaryn_c1504_real_ci;/.test(connection), 'Requires isolated V19 DEV database');
  async function call(method, path, status, jwt, tenant, body) {
    const headers = {};
    if (jwt) headers.authorization = 'Bearer ' + jwt;
    if (tenant != null) headers['X-Empresa-Id'] = String(tenant);
    if (body !== undefined) headers['content-type'] = 'application/json';
    const response = await fetch(api + path, { method, headers,
      body: body === undefined ? undefined : JSON.stringify(body),
      redirect:'error', signal:AbortSignal.timeout(15000) });
    assert.ok((Array.isArray(status) ? status : [status]).includes(response.status),
      method + ' ' + path + ': unexpected HTTP ' + response.status);
    if (response.status >= 400) return null;
    const data = await response.json();
    return data?.data ?? data?.Data ?? data;
  }
  function idOf(value) {
    const id = Number(value?.id ?? value?.Id);
    assert.ok(Number.isInteger(id) && id > 0, 'Fixture ID missing');
    return id;
  }
  const fixtures = [];
  for (const [tenant, username] of users) {
    const label = tenant === 1 ? 'A' : 'B';
    const auth = await call('POST','/auth/login',200,null,null,{nombreUsuario:username,password});
    const jwt = auth?.token;
    assert.ok(typeof jwt === 'string' && jwt.split('.').length === 3,'Signed JWT missing');
    const member = await call('GET','/tenant-context/'+tenant,200,jwt);
    assert.equal(member?.empresaId,tenant,'Wrong membership');
    await call('GET','/tenant-context/'+(tenant===1?2:1),[403,404],jwt);
    const typeId = idOf(await call('POST','/tipo-clientes',201,jwt,tenant,
      {nombre:'General V19 A/B',colorHex:'#2A4C68',activo:true,esPredeterminado:true}));
    const id = idOf(await call('POST','/clientes',201,jwt,tenant,
      {nombre:'Cliente privado '+label,tipoClienteId:typeId}));
    await call('PUT','/clientes/'+id,200,jwt,tenant,{nombre:'Cliente editado '+label,tipoClienteId:typeId});
    const providerId = idOf(await call('POST','/proveedores',201,jwt,tenant,
      {nombre:'Proveedor privado '+label}));
    await call('PUT','/proveedores/'+providerId,200,jwt,tenant,{nombre:'Proveedor editado '+label,activo:true});
    const productName='C1504NativeProduct'+label;
    const productPage=await call('GET','/productos?page=1&pageSize=10&search='+productName,200,jwt,tenant);
    const matching=productPage?.items?.filter(x=>x.nombre===productName);
    assert.equal(matching?.length,1,'Real isolated product fixture must be unique');
    const productId=idOf(matching[0]);
    const compraNumber='C1504-C-'+tenant;
    const ventaNumber='C1504-V-'+tenant;
    const facturaNumber='C1504-F-'+tenant;
    const compraPage=await call('GET','/compras?page=1&pageSize=10&search='+compraNumber,200,jwt,tenant);
    const ventaPage=await call('GET','/ventas?page=1&pageSize=10&search='+ventaNumber,200,jwt,tenant);
    const compraMatches=compraPage?.items?.filter(x=>x.numeroCompra===compraNumber);
    const ventaMatches=ventaPage?.items?.filter(x=>x.numeroVenta===ventaNumber);
    assert.equal(compraMatches?.length,1,'Real isolated purchase fixture required');
    assert.equal(ventaMatches?.length,1,'Real isolated sale fixture required');
    const compraId=idOf(compraMatches[0]), ventaId=idOf(ventaMatches[0]);
    const invoice=await call('GET','/facturas/venta/'+ventaId,200,jwt,tenant);
    assert.equal(invoice?.numeroFactura,facturaNumber);
    const facturaId=idOf(invoice);
    const documents=[
      {route:'/compras',id:compraId,number:compraNumber,field:'numeroCompra',back:'/compras',backName:'Volver a compras',error:'No se pudo cargar la compra. Regresa al listado y vuelve a intentarlo.'},
      {route:'/ventas',id:ventaId,number:ventaNumber,field:'numeroVenta',back:'/ventas',backName:'Volver a ventas',error:'No se pudo cargar la venta. Regresa al listado y vuelve a intentarlo.'},
      {route:'/facturas',id:facturaId,number:facturaNumber,field:'numeroFactura',back:'/ventas',backName:'Volver a ventas',error:'No se pudo cargar la factura. Regresa a ventas y vuelve a intentarlo.'}
    ];
    for(const doc of documents){
      const item=await call('GET',doc.route+'/'+doc.id,200,jwt,tenant);
      assert.equal(idOf(item),doc.id);
      assert.equal(item?.[doc.field],doc.number);
      assert.ok(item?.detalles?.some(x=>x.productoNombre===productName),'Real product detail required');
    }
    fixtures.push({tenant,label,jwt,id,providerId,typeId,productId,productName,documents});
  }
  for (const own of fixtures) {
    const foreign = fixtures.find(x=>x.tenant!==own.tenant);
    assert.notEqual(own.id,foreign.id,'Fixtures must differ');
    const rows = await call('GET','/clientes',200,own.jwt,own.tenant);
    assert.ok(Array.isArray(rows) && rows.some(x=>Number(x.id??x.Id)===own.id) &&
      !rows.some(x=>Number(x.id??x.Id)===foreign.id),'Fixture list isolation failed');
    const client = await call('GET','/clientes/'+own.id,200,own.jwt,own.tenant);
    assert.equal(client?.nombre,'Cliente editado '+own.label);
    await call('GET','/clientes/'+foreign.id,404,own.jwt,own.tenant);
    assert.notEqual(own.providerId,foreign.providerId,'Provider fixtures must differ');
    const providers = await call('GET','/proveedores',200,own.jwt,own.tenant);
    assert.ok(Array.isArray(providers) && providers.some(x=>Number(x.id??x.Id)===own.providerId) &&
      !providers.some(x=>Number(x.id??x.Id)===foreign.providerId),'Provider list isolation failed');
    const provider = await call('GET','/proveedores/'+own.providerId,200,own.jwt,own.tenant);
    assert.equal(provider?.nombre,'Proveedor editado '+own.label);
    await call('GET','/proveedores/'+foreign.providerId,404,own.jwt,own.tenant);
    assert.notEqual(own.typeId,foreign.typeId,'Classification fixtures must differ');
    const classification = await call('GET','/tipo-clientes/'+own.typeId,200,own.jwt,own.tenant);
    assert.equal(Number(classification?.id),own.typeId);
    assert.equal(classification?.nombre,'General V19 A/B');
    assert.equal(classification?.colorHex?.toLowerCase(),'#2a4c68');
    await call('GET','/tipo-clientes/'+foreign.typeId,404,own.jwt,own.tenant);
    assert.notEqual(own.productId,foreign.productId,'Distinct tenant product fixtures required');
    const product=await call('GET','/productos/'+own.productId,200,own.jwt,own.tenant);
    assert.equal(idOf(product),own.productId);
    assert.equal(product?.nombre,own.productName);
    await call('GET','/productos/'+foreign.productId,404,own.jwt,own.tenant);
    for (const doc of own.documents) {
      const other=foreign.documents.find(x=>x.route===doc.route);
      assert.ok(other && doc.id!==other.id,'A/B document IDs must differ');
      await call('GET',other.route+'/'+other.id,404,own.jwt,own.tenant);
    }
  }
  return fixtures.map(({tenant,id,providerId,typeId,productId,productName,documents})=>({tenant,id,providerId,typeId,productId,productName,documents}));
}
const clientFixtures = suite === 'V19' ? await seedV19Fixtures() : [];
const out = resolve('c1504-private-native-zoom-evidence');
await mkdir(out, { recursive: true });
const evidence = [];
const contrastEvidence = [];
const clientFormEvidence = [];
const providerFormEvidence = [];
const classificationFormEvidence = [];
const configurationEvidence = [];
const sectorEvidence = [];
const transactionEvidence = [];
const roleEvidence = [];
const userEvidence = [];
const permissionEvidence = [];
const productDetailEvidence = [];
const transactionDetailEvidence = [];
const routeCoverage = [];
// Additional V19 read-pilot lists use existing grants, never grant new access.
const listCases = suite === 'V19' ? {
  '/proveedores': { title:'Proveedores', createTitle:'Nuevo Proveedor' },
  '/tipo-clientes': { title:'Clasificaciones de Clientes', createTitle:'Nueva Clasificación' }
} : {};
let lastZoomAt = 0;
const quarantine = [];
const isApi = (response, pathname, method = 'GET') => {
  const url = new URL(response.url());
  return ['127.0.0.1', 'localhost'].includes(url.hostname) && url.port === '5005' &&
    url.pathname === pathname && response.request().method() === method;
};
async function verifiedRequest(response, jwt, tenant) {
  assert.equal(response.status(), 200);
  const headers = await response.request().allHeaders();
  // Never serialize header values, JWT, credentials or response bodies in evidence.
  assert.ok(headers.authorization === 'Bearer ' + jwt, 'Signed base JWT required');
  assert.ok(headers['x-empresa-id'] === String(tenant), 'Wrong enterprise header');
}
async function geometry(page) {
  return page.evaluate(() => ({ inner: innerWidth, height: innerHeight,
    client: document.documentElement.clientWidth,
    scroll: Math.max(document.documentElement.scrollWidth, document.body.scrollWidth),
    dpr: devicePixelRatio, visualScale: visualViewport?.scale ?? 1 }));
}
async function bounds(locator, scroll = true) {
  if (scroll) await locator.scrollIntoViewIfNeeded();
  const b = await locator.evaluate(el => {
    const r = el.getBoundingClientRect();
    return { left: r.left, right: r.right, top: r.top, bottom: r.bottom,
      width: r.width, height: r.height, vw: document.documentElement.clientWidth,
      vh: innerHeight };
  });
  assert.ok(b.width > 0 && b.height > 0 && b.left >= -2 && b.right <= b.vw + 2,
    'Control outside horizontal viewport');
  assert.ok(b.top >= -2 && b.bottom <= b.vh + 2, 'Control outside vertical viewport after scroll');
  return b;
}
async function naturalFocus(locator) {
  const result = await locator.evaluate(el => {
    const r = el.getBoundingClientRect();
    const left = Math.max(0, r.left), right = Math.min(innerWidth, r.right);
    const top = Math.max(0, r.top), bottom = Math.min(innerHeight, r.bottom);
    let visiblePoints = 0;
    if (right > left && bottom > top) {
      for (const x of [0.2, 0.5, 0.8]) for (const y of [0.2, 0.5, 0.8]) {
        const hit = document.elementFromPoint(left + (right-left)*x, top + (bottom-top)*y);
        if (hit && (hit === el || el.contains(hit))) visiblePoints++;
      }
    }
    return { active: document.activeElement === el, visiblePoints,
      rect: { left: r.left, top: r.top, right: r.right, bottom: r.bottom },
      viewport: { width: innerWidth, height: innerHeight } };
  });
  assert.ok(result.active && result.visiblePoints > 0,
    `Native keyboard focus is fully obscured or lost: ${JSON.stringify(result)}`);
  return result;
}
async function tabTo(page, locator) {
  await expect(locator).toBeVisible();
  await expect(locator).toBeEnabled();
  for (let attempt = 0; attempt < 100; attempt++) {
    await page.keyboard.press('Tab');
    if (await locator.evaluate(el => document.activeElement === el)) {
      const focus = await locator.evaluate(el => {
        const s = getComputedStyle(el);
        const p = el.closest('mat-form-field');
        return { visible: el.matches(':focus-visible'), outline: s.outlineStyle,
          outlineWidth: s.outlineWidth, shadow: s.boxShadow,
          materialFocused: !!p?.classList.contains('mat-focused') };
      });
      assert.ok(focus.visible, 'Keyboard focus-visible state missing');
      // Do not scroll or click after Tab: the evidence must reflect native focus.
      await page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))));
      const natural = await naturalFocus(locator);
      return { attempts: attempt + 1, focus, natural, bounds: await bounds(locator, false) };
    }
  }
  assert.fail('Control unreachable by sequential Tab navigation');
}
async function capture(page, name) {
  await page.bringToFront();
  await page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))));
  // Let the native zoom bubble dismiss before physical capture; no DOM masking.
  const settleMs = Math.max(0, 5000 - (Date.now() - lastZoomAt));
  if (settleMs) await new Promise(done => setTimeout(done, settleMs));
  const path = join(out, name + '.png');
  await exec('ffmpeg', ['-nostdin','-hide_banner','-loglevel','error','-f','x11grab',
    '-draw_mouse','0','-video_size','1600x1200','-i',process.env.DISPLAY,
    '-frames:v','1','-threads','1','-y',path], { timeout: 15000 });
  const png = await readFile(path);
  assert.ok(png.length >= 24 && png.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10])));
  assert.equal(png.readUInt32BE(16),1600);
  assert.equal(png.readUInt32BE(20),1200);
  return { filename: name + '.png', width:1600, height:1200, settleMs };
}
// Audit the rendered private surface at the actual browser zoom, reusing the
// calibrated CSS oracle. Never store text, headers or credentials.
async function measurePrivateContrast(page, tenant, route, zoom, state) {
  if (suite !== 'V19') return;
  const { auditCssTextContrast } = await import('./css-text-contrast.ts');
  const main = page.getByRole('main');
  await expect(main).toHaveCount(1);
  await expect(main).toBeVisible();
  await page.evaluate(async () => {
    await document.fonts.ready;
    await new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done)));
  });
  if (route === '/productos' && (state === 'ready' || state === 'keyboard-focus')) {
    const modelField = main.locator('mat-form-field').filter({
      has: page.locator('mat-label').filter({hasText:/^Modelo$/})
    });
    await expect(modelField.locator('mat-select')).toBeDisabled();
    const label = modelField.locator('mat-label');
    await expect(label).toBeVisible();
    const labelSample = await auditCssTextContrast(label);
    contrastEvidence.push({tenant, route, zoom, state:state+'-modelo-label', ...labelSample});
    assert.ok(labelSample.evaluados > 0, 'Dependent Modelo label must be measurable');
    assert.deepEqual(labelSample.indeterminados, {}, 'Dependent Modelo label composition');
  }
  if (route === '/clientes/:id/editar' && (state === 'form-ready' || state === 'unsaved-form')) {
    const creditFields = main.locator('section[aria-labelledby="credito-cliente-title"] mat-form-field');
    for (const name of ['moneda','limiteCredito','diasCredito','umbralAlertaPorcentaje']) {
      const control = creditFields.locator('input[formcontrolname="'+name+'"]');
      await expect(control).toHaveCount(1);
      if (await control.isDisabled()) {
        const label = creditFields.filter({has:page.locator('input[formcontrolname="'+name+'"]')}).locator('mat-label');
        await expect(label).toBeVisible();
        const readOnlyLabel = await auditCssTextContrast(label);
        assert.ok(readOnlyLabel.evaluados > 0, 'Read-only credit label must be measurable: '+name);
        assert.deepEqual(readOnlyLabel.indeterminados, {}, 'Read-only credit label composition: '+name);
        assert.deepEqual(readOnlyLabel.fallos, [], 'Read-only credit label contrast: '+name);
        await expect(control).toBeDisabled();
        await expect(main.locator('section[aria-labelledby="credito-cliente-title"]').getByRole('button', {name: /^(Guardar|Crear) política$/})).toBeDisabled();
      }
    }
  }
  const readonlyConfigLabels = [];
  if ((route === '/configuracion/dinamica-v5' || route === '/configuracion') && state === 'keyboard-focus') {
    const card = main.locator('app-empresa-configuracion-tenant-card');
    await expect(card).toHaveCount(1);
    for (const name of ['nombre','rtn','direccion','moneda','zonaHoraria','impuestosJson','emisionJson','correoRemitente','correoNombreRemitente']) {
      const controlSelector = '[formcontrolname="'+name+'"]';
      const control = card.locator(controlSelector);
      await expect(control).toHaveCount(1);
      await expect(control).toBeDisabled();
      const label = card.locator('mat-form-field').filter({has:page.locator(controlSelector)}).locator('mat-label');
      await expect(label).toBeVisible();
      const labelSample = await auditCssTextContrast(label);
      assert.ok(labelSample.evaluados > 0, 'Read-only configuration label must be measurable: '+name);
      assert.deepEqual(labelSample.indeterminados, {}, 'Read-only configuration label composition: '+name);
      assert.ok(Math.abs(labelSample.controlPositivo - 21) < 1e-8, 'Configuration label positive control');
      assert.ok(labelSample.controlNegativo < 4.5, 'Configuration label negative control');
      assert.deepEqual(labelSample.fallos, [], 'Read-only configuration label contrast: '+name);
      await expect(control).toBeDisabled();
      readonlyConfigLabels.push({control:name, ...labelSample});
    }
    await expect(card.getByRole('button',{name:'Guardar configuración tenant'})).toHaveCount(0);
  }
  const readonlyTemplateLabels = [];
  if (route === '/configuracion' && state === 'keyboard-focus') {
    const card = main.locator('app-empresa-configuracion-plantillas-tenant-card');
    await expect(card).toHaveCount(1);
    for (const name of ['tipoPlantilla','asunto','cuerpo']) {
      const controlSelector = '[formcontrolname="'+name+'"]';
      const control = card.locator(controlSelector);
      await expect(control).toHaveCount(1);
      await expect(control).toBeDisabled();
      const label = card.locator('mat-form-field').filter({has:page.locator(controlSelector)}).locator('mat-label');
      await expect(label).toBeVisible();
      const labelSample = await auditCssTextContrast(label);
      assert.ok(labelSample.evaluados > 0, 'Read-only template label must be measurable: '+name);
      assert.deepEqual(labelSample.indeterminados, {}, 'Read-only template label composition: '+name);
      assert.ok(Math.abs(labelSample.controlPositivo - 21) < 1e-8, 'Template label positive control');
      assert.ok(labelSample.controlNegativo < 4.5, 'Template label negative control');
      assert.deepEqual(labelSample.fallos, [], 'Read-only template label contrast: '+name);
      await expect(control).toBeDisabled();
      readonlyTemplateLabels.push({control:name, ...labelSample});
    }
    await expect(card.getByRole('button',{name:'Guardar plantilla'})).toHaveCount(0);
  }
  let readonlyUserRoleLabel;
  if (route === '/usuarios/:id/editar' && state === 'keyboard-focus') {
    const field = main.locator('app-usuario-form mat-form-field.readonly-role');
    await expect(field).toHaveCount(1);
    const control = field.locator('input');
    const label = field.locator('mat-label');
    await expect(control).toBeDisabled();
    await expect(label).toHaveText('Rol actual');
    await expect(label).toBeVisible();
    await expect(main.locator('mat-select[formcontrolname="rolId"]')).toHaveCount(0);
    readonlyUserRoleLabel = await auditCssTextContrast(label);
    assert.ok(readonlyUserRoleLabel.evaluados > 0, 'Read-only current role label must be measurable');
    assert.deepEqual(readonlyUserRoleLabel.indeterminados, {}, 'Read-only role label composition');
    assert.ok(Math.abs(readonlyUserRoleLabel.controlPositivo - 21) < 1e-8, 'Role label positive control');
    assert.ok(readonlyUserRoleLabel.controlNegativo < 4.5, 'Role label negative control');
    assert.deepEqual(readonlyUserRoleLabel.fallos, [], 'Read-only current role label contrast');
    await expect(control).toBeDisabled();
  }
  const sample = await auditCssTextContrast(main);
  if (['/clientes/nuevo', '/clientes/:id/editar', '/proveedores/nuevo', '/proveedores/:id/editar', '/roles/nuevo', '/tipo-clientes/nuevo'].includes(route)) {
    const labelForeground = sample.detalleIndeterminado.filter(item => item.tag === 'mat-label' && item.razon === 'foreground');
    assert.deepEqual(labelForeground, [], 'Editable form label foreground must be measurable: ' + route + ' ' + state + ' ' + tenant + ' ' + zoom);
    assert.deepEqual(sample.fallos.filter(item => item.tag === 'mat-label'), [],
      'Editable form label contrast: ' + route + ' ' + state + ' ' + tenant + ' ' + zoom);
  }
  if (state === 'keyboard-focus' && ['/configuracion', '/configuracion/dinamica-v5'].includes(route)) {
    assert.equal(sample.detalleIndeterminado.filter(item => item.propiedades.includes('opacity')).length, 0,
      'Configuration text must not depend on group opacity: ' + route + ' ' + tenant + ' ' + zoom);
  }
  if (state === 'keyboard-focus' && route === '/permisos') {
    assert.equal(sample.detalleIndeterminado.filter(item => item.propiedades.includes('backdrop_filter')).length, 0,
      'Permissions text must not depend on backdrop filters: ' + tenant + ' ' + zoom);
    const hint = main.locator('.form-actions .save-hint');
    await expect(hint).toBeVisible();
    const hintSample = await auditCssTextContrast(hint);
    assert.ok(hintSample.evaluados > 0, 'Permissions save hint must be measurable');
    assert.deepEqual(hintSample.indeterminados, {}, 'Permissions save hint composition');
    assert.deepEqual(hintSample.fallos, [], 'Permissions save hint contrast');
  }
  contrastEvidence.push({tenant, route, zoom, state, ...sample, ...(readonlyConfigLabels.length ? {readonlyConfigLabels} : {}), ...(readonlyTemplateLabels.length ? {readonlyTemplateLabels} : {}), ...(readonlyUserRoleLabel ? {readonlyUserRoleLabel} : {})});
  assert.ok(Math.abs(sample.controlPositivo - 21) < 1e-8, 'Contrast positive control');
  assert.ok(sample.controlNegativo < 4.5, 'Contrast negative control');
  assert.ok(sample.evaluados > 0, 'Expected measurable text: ' + route + ' ' + zoom + ' ' + state);
}
async function testForm(page, input, tenant, route) {
  const writes = [];
  const observe = req => {
    const url = new URL(req.url());
    if (['127.0.0.1','localhost'].includes(url.hostname) && url.port === '5005' &&
        ['POST','PUT','PATCH','DELETE'].includes(req.method())) writes.push(req.method());
  };
  page.on('request',observe);
  try {
    const nameFocus = await tabTo(page,input);
    const original = await input.inputValue();
    await page.keyboard.press('Control+A');
    await page.keyboard.type('CI teclado 200');
    assert.equal(await input.inputValue(),'CI teclado 200');
    const typed = await capture(page,`${tenant}-${route.slice(1)}-form-200-input`);
    await page.keyboard.press('Control+A');
    await page.keyboard.press('Backspace');
    if (original) await page.keyboard.type(original);
    assert.equal(await input.inputValue(),original);
    await page.keyboard.press('Tab');
    assert.ok(await input.evaluate(el => document.activeElement !== el && document.activeElement?.matches(':focus-visible')),'Keyboard cannot leave form input');
    assert.deepEqual(writes,[],'Editing without submit must not mutate API state');
    return { nameFocus, typed, restored:true, noMutation:true };
  } finally { page.off('request',observe); }
}
async function testClassificationColor(page, tenant, zoomFactor, label = 'tipo-clientes') {
  const picker = page.locator('input.native-color-picker[type="color"]');
  const hex = page.locator('input[formcontrolname="colorHex"]');
  await expect(picker).toHaveAccessibleName('Seleccionar color de la clasificación');
  const original = await hex.inputValue();
  assert.match(original, /^#[0-9a-f]{6}$/i);
  const writes = [];
  const watch = req => {
    const url = new URL(req.url());
    if (['127.0.0.1','localhost'].includes(url.hostname) && url.port === '5005' &&
        ['POST','PUT','PATCH','DELETE'].includes(req.method())) writes.push(req.method());
  };
  page.on('request',watch);
  try {
    const focus = await tabTo(page,picker);
    assert.notEqual(focus.focus.outline,'none','Color picker needs a visible keyboard outline');
    assert.ok(Number.parseFloat(focus.focus.outlineWidth) >= 2,'Color picker keyboard outline too thin');
    const picked = original.toLowerCase() === '#245678' ? '#356789' : '#245678';
    await picker.fill(picked);
    await expect(hex).toHaveValue(picked);
    const hexFocus = await tabTo(page,hex);
    assert.equal(hexFocus.attempts,1,'Hexadecimal field must immediately follow the native color picker in keyboard order');
    await page.keyboard.press('Control+A');
    await page.keyboard.type(original);
    await expect(hex).toHaveValue(original);
    await expect(picker).toHaveValue(original.toLowerCase());
    await page.keyboard.press('Tab');
    assert.ok(await hex.evaluate(el => document.activeElement !== el &&
      document.activeElement?.matches(':focus-visible')),'Cannot leave color hex control');
    assert.deepEqual(writes,[],'Unsaved color changes must not mutate API state');
    const image = await capture(page,tenant+'-'+label+'-color-'+Math.round(zoomFactor*100));
    return {focus,hexFocus,image,restored:true,noMutation:true};
  } finally { page.off('request',watch); }
}
for (const [tenant, username] of users) {
  const root = await mkdtemp(join(tmpdir(),'c1504-private-'));
  const extension = join(root,'extension');
  let context;
  try {
    await mkdir(extension);
    await writeFile(join(extension,'manifest.json'),JSON.stringify({manifest_version:3,
      name:'SOLQARYN local native zoom evidence',version:'1.0.0',permissions:['tabs'],
      background:{service_worker:'background.js'}}));
    await writeFile(join(extension,'background.js'),'chrome.runtime.onInstalled.addListener(() => {});');
    // Prevent Chromium's native password-save bubble from obscuring physical X11 evidence.
    // Only the disposable CI profile is configured; application auth remains unchanged.
    const profile = join(root,'profile');
    await mkdir(join(profile,'Default'),{recursive:true});
    await writeFile(join(profile,'Default','Preferences'),JSON.stringify({
      credentials_enable_service:false,profile:{password_manager_enabled:false},
      translate:{enabled:false},intl:{accept_languages:'es-HN,es,en'}}));
    context = await chromium.launchPersistentContext(profile,{
      headless:false,viewport:null,args:['--window-size=1440,1000',
        '--disable-extensions-except='+extension,'--load-extension='+extension]});
    const worker = context.serviceWorkers()[0] ?? await context.waitForEvent('serviceworker',{timeout:15000});
    const page = context.pages()[0] ?? await context.newPage();

    if (suite === 'V19' && tenant === 1) {
      // Synthetic browser controls test the measurement algorithm only.
      // They are not product-route or tenant acceptance evidence.
      await page.setContent(`<main style="background: white; color: black">
        <p id="srgb-positive" style="color:color-mix(in srgb, black 75%, white)">Positive</p>
        <p id="srgb-negative" style="color:color-mix(in srgb, white 95%, black)">Negative</p>
        <p id="srgb-alpha" style="color:color(srgb 0 0 0 / 0.8);background-color:color(srgb 1 1 1 / 0.8)">Alpha</p>
        <p id="srgb-background" style="color:black;background-color:color-mix(in srgb, white 90%, black)">Background</p>
        <p id="wide-gamut" style="color:color(display-p3 0.2 0.2 0.2)">Unsupported space</p>
        <p id="group-opacity" style="color:color(srgb 0 0 0);opacity:0.5">Unsupported composition</p>
      </main>`);
      const {auditCssTextContrast} = await import('./css-text-contrast.ts');
      const controls = {};
      for (const id of ['srgb-positive','srgb-negative','srgb-alpha','srgb-background','wide-gamut','group-opacity']) {
        const locator = page.locator('#'+id);
        controls[id] = {css:await locator.evaluate(el=>({color:getComputedStyle(el).color,background:getComputedStyle(el).backgroundColor})),
          audit:await auditCssTextContrast(locator)};
      }
      for (const id of ['srgb-positive','srgb-alpha','srgb-background']) {
        assert.equal(controls[id].audit.evaluados,1,'Expected measurable sRGB: '+id);
        assert.deepEqual(controls[id].audit.fallos,[],'Expected positive contrast: '+id);
      }
      assert.match(controls['srgb-positive'].css.color,/^color\(srgb /,'Expected computed sRGB serialization');
      assert.match(controls['srgb-background'].css.background,/^color\(srgb /,'Expected computed sRGB background');
      assert.equal(controls['srgb-alpha'].audit.compuestos,1,'Expected alpha composition');
      assert.equal(controls['srgb-negative'].audit.evaluados,1);
      assert.equal(controls['srgb-negative'].audit.fallos.length,1,'Insufficient sRGB contrast must fail');
      assert.ok(controls['srgb-negative'].audit.fallos[0].ratio<4.5);
      assert.equal(controls['wide-gamut'].audit.evaluados,0);
      assert.equal(controls['wide-gamut'].audit.indeterminados.foreground,1);
      assert.equal(controls['group-opacity'].audit.evaluados,0);
      assert.equal(controls['group-opacity'].audit.indeterminados.composicion,1);
      assert.deepEqual(controls['wide-gamut'].audit.detalleIndeterminado,
        [{ordinal:1,tag:'p',razon:'foreground',propiedades:['color_no_srgb'],profundidad:0}]);
      assert.deepEqual(controls['group-opacity'].audit.detalleIndeterminado,
        [{ordinal:1,tag:'p',razon:'composicion',propiedades:['opacity'],profundidad:0}]);
      console.log('[C1504_CONTRAST_SRGB_CONTROLS]',JSON.stringify(controls));
      await writeFile(join(out,'contrast-srgb-controls.json'),JSON.stringify({sha:process.env.GITHUB_SHA,controls},null,2));
    }
    async function zoom(factor) {
      const actual = await worker.evaluate(async ({url,factor}) => {
        const tabs = await chrome.tabs.query({});
        const tab = tabs.find(t => t.url === url);
        if (tab?.id == null) throw Error('CI tab not found');
        await chrome.tabs.setZoomSettings(tab.id,{mode:'automatic',scope:'per-tab'});
        await chrome.tabs.setZoom(tab.id,factor);
        return chrome.tabs.getZoom(tab.id);
      },{url:page.url(),factor});
      assert.ok(Math.abs(actual-factor)<0.001,'Native Chrome zoom mismatch');
      lastZoomAt = Date.now();
      return actual;
    }
    await page.goto(origin+'/login');
    await page.getByRole('textbox',{name:'Nombre de usuario'}).fill(username);
    await page.locator('input[formcontrolname="password"]').fill(password);
    const [{response:auth,body:authBody},{response:verified,body:membershipBody},initialCatalog] = await Promise.all([
      waitForJsonResponse(page,r=>isApi(r,'/auth/login','POST')),
      waitForJsonResponse(page,r=>isApi(r,'/tenant-context/'+tenant)),
      page.waitForResponse(r=>isApi(r,'/productos')),
      page.getByRole('button',{name:/Ingresar al sistema/}).click()
    ]);
    assert.equal(auth.status(),200);
    const jwt = authBody?.data?.token;
    assert.ok(typeof jwt==='string' && jwt.split('.').length===3,'Expected signed JWT');
    assert.equal(verified.status(),200);
    assert.equal(membershipBody?.data?.empresaId,tenant);
    await expect(page).toHaveURL(origin+'/productos',{timeout:30000});
    await verifiedRequest(initialCatalog,jwt,tenant);
    await expect(page.getByRole('heading',{name:'Productos',exact:true})).toBeVisible();
    for (const route of ['/productos','/perfil','/clientes',...Object.keys(listCases)]) {
      const listCase = listCases[route];
      let listCapture;
      if (route==='/clientes' || listCase) {
        [listCapture] = await Promise.all([waitForJsonResponse(page,r=>isApi(r,route)),page.goto(origin+route)]);
      } else if (route!=='/productos') await page.goto(origin+route);
      if (route==='/clientes') {
        const {response,body}=listCapture;
        await verifiedRequest(response,jwt,tenant);
        const rows = body?.data;
        const own = tenant===1?'A':'B', foreign = tenant===1?'B':'A';
        assert.ok(Array.isArray(rows),'Expected real client list');
        assert.ok(rows.some(row=>row.nombre==='Cliente editado '+own),'Own fixture missing');
        assert.ok(!rows.some(row=>row.nombre==='Cliente editado '+foreign || row.nombre==='Cliente privado '+foreign),'Foreign fixture exposed');
        await expect(page.locator('.results-summary')).toBeVisible();
        await expect(page.getByRole('heading',{name:'Clientes',exact:true})).toBeVisible();
      }
      if (listCase) {
        const {response,body}=listCapture;
        await verifiedRequest(response,jwt,tenant);
        assert.ok(Array.isArray(body?.data),'Expected authenticated list');
        await expect(page.getByRole('heading',{name:listCase.title,exact:true})).toBeVisible();
      }
      await expect(page).toHaveURL(origin+route);
      const target = route==='/productos' ? page.getByRole('textbox',{name:'Buscar productos'}) :
        route==='/clientes' ? page.getByRole('textbox',{name:'Buscar clientes'}) :
        listCase ? page.locator('a[href="'+route+'/nuevo"]') :
        page.locator('section[aria-labelledby="sucursal-contextual-titulo"]').getByRole('button',{name:'Consultar opciones'});
      await expect(target).toBeVisible({timeout:30000});
      const beforeZoom = await zoom(1);
      await page.waitForFunction(()=>Math.abs(devicePixelRatio-1)<0.1);
      const before = await geometry(page);
      assert.ok(before.scroll<=before.client+2,'Root overflow at 100%');
      const control100 = await bounds(target);
      const baseline = await capture(page,`${tenant}-${route.slice(1)}-100`);
      await measurePrivateContrast(page,tenant,route,beforeZoom,'ready');
      const afterZoom = await zoom(2);
      await page.waitForFunction(b=>devicePixelRatio/b.dpr>1.95 && devicePixelRatio/b.dpr<2.05 &&
        Math.abs(innerWidth*2-b.inner)<=12,before,{timeout:10000});
      const after = await geometry(page);
      assert.ok(Math.abs(after.visualScale-1)<0.01,'Unexpected pinch zoom');
      assert.ok(after.scroll<=after.client+2,'Root overflow at 200%');
      assert.ok(after.inner*after.dpr<=1600,'Physical viewport exceeds X11 capture');
      const focus = await tabTo(page,target);
      const focused = await capture(page,`${tenant}-${route.slice(1)}-200-focus`);
      await measurePrivateContrast(page,tenant,route,afterZoom,'keyboard-focus');
      let formKeyboard = null;
      let color200 = null;
      if(route==='/productos') {
        const sentinel='C15-native-zoom-no-match';
        const search = page.waitForResponse(r=>isApi(r,'/productos') &&
          [...new URL(r.url()).searchParams.values()].includes(sentinel));
        await page.keyboard.type(sentinel);
        await verifiedRequest(await search,jwt,tenant);
        await expect(target).toHaveValue(sentinel);
        await expect(page.locator('.catalog-success')).toContainText('0 productos');
        await expect(page.locator('.empty:visible').filter({hasText:'No se encontraron productos con los filtros seleccionados.'}).first()).toBeVisible();
      } else if (route==='/clientes') {
        const sentinel='C15-native-zoom-no-client';
        await page.keyboard.type(sentinel);
        await expect(target).toHaveValue(sentinel);
        await expect(page.locator('.results-summary')).toContainText('0 clientes');
        await expect(page.locator('.empty:visible').filter({hasText:'No hay clientes que coincidan con los filtros.'}).first()).toBeVisible();
      } else if (listCase) {
        // Navigate with keyboard only; do not submit or modify records.
        await page.keyboard.press('Enter');
        await expect(page).toHaveURL(origin+route+'/nuevo');
        await expect(page.getByRole('heading',{name:listCase.createTitle,exact:true})).toBeVisible();
        const input = page.locator('form input[formcontrolname="nombre"]');
        await expect(input).toBeVisible();
        formKeyboard = await testForm(page,input,tenant,route);
        if (route === '/tipo-clientes') color200 = await testClassificationColor(page,tenant,afterZoom);
        await measurePrivateContrast(page,tenant,route+'/nuevo',afterZoom,'unsaved-form');
        const formGeometry = await geometry(page);
        assert.ok(formGeometry.scroll<=formGeometry.client+2,'Create form root overflow at 200%');
      } else {
        const [{response,body}]=await Promise.all([
          waitForJsonResponse(page,r=>isApi(r,'/tenant-context/sesion/sucursales/'+tenant)),page.keyboard.press('Enter')
        ]);
        await verifiedRequest(response,jwt,tenant);
        const rows=body?.data;
        assert.ok(Array.isArray(rows) && rows.every(x=>x.empresaId===tenant),'Unexpected enterprise option');
      }
      const functional = await capture(page,`${tenant}-${route.slice(1)}-200-action`);
      const item = {tenant,route,beforeZoom,afterZoom,before,after,control100,focus,baseline,focused,functional,formKeyboard,
        action:route==='/productos'?'search-real-GET':route==='/clientes'?'client-filter-after-real-GET':listCase?'read-list-and-keyboard-create-navigation':'branch-options-real-GET'};
      if (color200) item.color200 = color200;
      const restoredZoom = await zoom(1);
      if (listCase) {
        await page.waitForFunction(()=>Math.abs(devicePixelRatio-1)<0.1);
        const form100 = await geometry(page);
        assert.ok(form100.scroll<=form100.client+2,'Create form root overflow at 100%');
        const input = page.locator('form input[formcontrolname="nombre"]');
        const focus100 = await tabTo(page,input);
        await measurePrivateContrast(page,tenant,route+'/nuevo',restoredZoom,'unsaved-form');
        const image = await capture(page,tenant+'-'+route.slice(1)+'-form-100');
        item.form100 = {geometry:form100,focus:focus100,image};
        if (route === '/tipo-clientes') item.color100 = await testClassificationColor(page,tenant,restoredZoom);
      }
      evidence.push(item);
    }
    if (suite === 'V19') {
      const own = clientFixtures.find(f=>f.tenant===tenant);
      assert.ok(own, 'Own client fixture required');
      const cases = [
        {path:'/clientes/nuevo',route:'/clientes/nuevo',label:'/clientes-nuevo',title:'Nuevo Cliente',value:''},
        {path:'/clientes/'+own.id+'/editar',route:'/clientes/:id/editar',label:'/clientes-editar',title:'Editar Cliente',value:'Cliente editado '+(tenant===1?'A':'B'),readPath:'/clientes/'+own.id},
        {path:'/proveedores/'+own.providerId+'/editar',route:'/proveedores/:id/editar',label:'/proveedores-editar',title:'Editar Proveedor',value:'Proveedor editado '+(tenant===1?'A':'B'),readPath:'/proveedores/'+own.providerId,provider:true}
      ];
      for (const scenario of cases) {
        const edit = scenario.value !== '';
        const read = edit ? page.waitForResponse(r=>isApi(r,scenario.readPath)) : null;
        await page.goto(origin+scenario.path);
        if (read) await verifiedRequest(await read,jwt,tenant);
        await expect(page).toHaveURL(origin+scenario.path);
        await expect(page.getByRole('heading',{name:scenario.title,exact:true})).toBeVisible();
        const input = page.locator('form input[formcontrolname="nombre"]');
        await expect(input).toHaveValue(scenario.value);
        if (edit && !scenario.provider) {
          await expect(page.locator('section[aria-labelledby="credito-cliente-title"] .error-message')).toBeVisible();
        }
        const beforeZoom = await zoom(1);
        await page.waitForFunction(()=>Math.abs(devicePixelRatio-1)<0.1);
        const before = await geometry(page);
        assert.ok(before.scroll<=before.client+2,'Client form overflow at 100%');
        await bounds(input);
        const baseline = await capture(page,tenant+'-'+scenario.label.slice(1)+'-100');
        await measurePrivateContrast(page,tenant,scenario.route,beforeZoom,'form-ready');
        const afterZoom = await zoom(2);
        await page.waitForFunction(b=>devicePixelRatio/b.dpr>1.95 && devicePixelRatio/b.dpr<2.05 &&
          Math.abs(innerWidth*2-b.inner)<=12,before,{timeout:10000});
        const after = await geometry(page);
        assert.ok(Math.abs(after.visualScale-1)<0.01 && after.scroll<=after.client+2,'Client form native zoom or overflow');
        const keyboard = await testForm(page,input,tenant,scenario.label);
        await expect(input).toHaveValue(scenario.value);
        if (!edit) await expect(page.getByText('El nombre es obligatorio',{exact:true})).toBeVisible();
        await measurePrivateContrast(page,tenant,scenario.route,afterZoom,'unsaved-form');
        // The original visible credit warning is a flat text surface. Demand
        // a measured sample, not merely an empty list of failures.
        if (edit && !scenario.provider) {
          const warning = page.locator('section[aria-labelledby="credito-cliente-title"] .error-message');
          const { auditCssTextContrast } = await import('./css-text-contrast.ts');
          const result = await auditCssTextContrast(warning);
          assert.ok(result.evaluados>0,'Credit warning must be measured');
          assert.deepEqual(result.fallos,[],'Credit warning contrast');
        }
        const functional = await capture(page,tenant+'-'+scenario.label.slice(1)+'-200');
        const result = {tenant,route:scenario.route,beforeZoom,afterZoom,before,after,baseline,functional,keyboard};
        if (scenario.provider) {
          const persisted = await page.request.get(api + scenario.readPath, {headers:{authorization:'Bearer '+jwt,'X-Empresa-Id':String(tenant)}});
          assert.equal(persisted.status(),200,'Provider readback must remain authorized');
          assert.equal((await persisted.json())?.data?.nombre,scenario.value,'Unsaved keyboard editing changed provider');
          const foreign = clientFixtures.find(f=>f.tenant!==tenant);
          assert.ok(foreign && foreign.providerId!==own.providerId,'Missing foreign provider fixture');
          const denied = await page.request.get(api+'/proveedores/'+foreign.providerId, {headers:{authorization:'Bearer '+jwt,'X-Empresa-Id':String(tenant)}});
          assert.equal(denied.status(),404,'Foreign provider detail must be denied');
          providerFormEvidence.push({...result,persistedUnchanged:true,foreignDenied:true});
        } else clientFormEvidence.push(result);
        await zoom(1);
      }

      // Restricted route projection is authoritative. Direct read permission
      // is not an edit-route grant. No UI request to either detail is allowed.
      const foreign = clientFixtures.find(f=>f.tenant!==tenant);
      assert.ok(foreign && foreign.typeId!==own.typeId);
      const detailGets = [];
      const watchClassification = req => {
        const url = new URL(req.url());
        if (['127.0.0.1','localhost'].includes(url.hostname) && url.port === '5005' &&
            req.method()==='GET' && /^\/tipo-clientes\/\d+$/.test(url.pathname)) detailGets.push(url.pathname);
      };
      page.on('request',watchClassification);
      try {
        for (const id of [own.typeId,foreign.typeId]) {
          const [{response:p,body}] = await Promise.all([
            waitForJsonResponse(page,r=>isApi(r,'/permisos/mis-permisos/empresa/'+tenant)),
            page.goto(origin+'/tipo-clientes/'+id+'/editar')
          ]);
          assert.equal(p.status(),200);
          assert.equal((await p.request().allHeaders()).authorization,'Bearer '+jwt);
          const dto = body?.data;
          assert.equal(dto?.operacionMultiEmpresaRestringida,true);
          assert.ok(Array.isArray(dto.rutasHabilitadas) && !dto.rutasHabilitadas.includes('tipo-clientes/:id/editar'),
            'Restricted classification edit must not be projected');
          await expect(page.getByRole('heading',{name:'Productos',exact:true})).toBeVisible();
          assert.equal(new URL(page.url()).pathname,'/productos');
          await expect(page.locator('app-tipo-cliente-form')).toHaveCount(0);
        }
        assert.deepEqual(detailGets,[],'Denied classification edit must not request either record');
        classificationFormEvidence.push({tenant,route:'/tipo-clientes/:id/editar',outcome:'DENIED',ownAndForeign:true,detailGets:0});
      } finally {page.off('request',watchClassification);}
      
      // Actual projected read-only configuration surface: same tenant JWT,
      // native zoom, one main landmark, keyboard refresh and no mutations.
      const configRoute='/configuracion/dinamica-v5';
      const configPath='/empresa-configuracion/tenant/'+tenant;
      const configWrites=[];
      const watchConfig=req=>{
        const u=new URL(req.url());
        if (['127.0.0.1','localhost'].includes(u.hostname) && u.port==='5005' &&
            ['POST','PUT','PATCH','DELETE'].includes(req.method())) configWrites.push(req.method());
      };
      page.on('request',watchConfig);
      try {
        const [{response,body}]=await Promise.all([
          waitForJsonResponse(page,r=>isApi(r,configPath),configRoute),page.goto(origin+configRoute)
        ]);
        await verifiedRequest(response,jwt,tenant);
        assert.equal(body?.data?.empresaId,tenant);
        await expect(page).toHaveURL(origin+configRoute);
        await expect(page.getByRole('heading',{name:'Configuración dinámica',exact:true})).toBeVisible();
        const card=page.locator('app-empresa-configuracion-tenant-card');
        await expect(card.getByText('Empresa #'+tenant,{exact:true})).toBeVisible();
        await expect(card.locator('input[formcontrolname="nombre"]')).toBeDisabled();
        await expect(card.getByRole('button',{name:'Guardar configuración tenant'})).toHaveCount(0);
        const link=page.getByRole('link',{name:'Ver todos los ajustes'});
        const reload=card.getByRole('button',{name:'Recargar',exact:true});
        const samples=[];
        for (const factor of [1,2]) {
          const actual=await zoom(factor);
          await page.waitForFunction(f=>Math.abs(devicePixelRatio-f)<0.1,factor);
          const geom=await geometry(page);
          assert.ok(geom.scroll<=geom.client+2 && Math.abs(geom.visualScale-1)<0.01,'Configuration root overflow or pinch zoom');
          if(factor===2) assert.ok(Math.abs(geom.inner*2-samples[0].geometry.inner)<=12,'Native reflow missing');
          const focus=await tabTo(page,link);
          await measurePrivateContrast(page,tenant,configRoute,actual,'keyboard-focus');
          const screenshot=await capture(page,tenant+'-configuracion-dinamica-'+factor*100);
          // The shared card must be keyboard-visible at each physical zoom factor.
          const reloadFocus=await tabTo(page,reload);
          const reloadScreenshot=await capture(page,tenant+'-configuracion-dinamica-recargar-'+factor*100);
          samples.push({zoom:actual,geometry:geom,focus,screenshot,reloadFocus,reloadScreenshot});
        }
        const focus=samples.at(-1).reloadFocus;
        const [{response:refreshed,body:refreshBody}]=await Promise.all([
          waitForJsonResponse(page,r=>isApi(r,configPath),configRoute),page.keyboard.press('Enter')
        ]);
        await verifiedRequest(refreshed,jwt,tenant);
        assert.equal(refreshBody?.data?.empresaId,tenant);
        await expect(card.getByText('Empresa #'+tenant,{exact:true})).toBeVisible();
        assert.deepEqual(configWrites,[],'Read-only configuration must not mutate API state');
        configurationEvidence.push({tenant,route:configRoute,samples,refreshFocus:focus,refreshed:true,noMutation:true});
        await zoom(1);
      } finally {page.off('request',watchConfig);}
    }
    // V19: projected general settings retain the authorized tenant card even
    // when the legacy unscoped read is blocked by multi-company isolation.
    if (suite === 'V19') {
      const route='/configuracion';
      const configPath='/empresa-configuracion/tenant/'+tenant;
      const writes=[];
      const observe=req=>{
        const u=new URL(req.url());
        if (['127.0.0.1','localhost'].includes(u.hostname) && u.port==='5005' &&
            ['POST','PUT','PATCH','DELETE'].includes(req.method())) writes.push(req.method());
      };
      page.on('request',observe);
      try {
        const [{response:denied,body:deniedBody},{response,body}]=await Promise.all([
          waitForJsonResponse(page,r=>isApi(r,'/empresa-configuracion'),route),
          waitForJsonResponse(page,r=>isApi(r,configPath),route),page.goto(origin+route)
        ]);
        assert.equal(denied.status(),503,'Unscoped configuration must remain blocked');
        assert.equal(deniedBody?.code,'TENANT_DATA_ISOLATION_REQUIRED');
        const deniedHeaders=await denied.request().allHeaders();
        assert.ok(deniedHeaders.authorization==='Bearer '+jwt,'Legacy rejection must use signed session');
        assert.equal(deniedHeaders['x-empresa-id'],String(tenant));
        await verifiedRequest(response,jwt,tenant);
        assert.equal(body?.data?.empresaId,tenant);
        await expect(page).toHaveURL(origin+route);
        await expect(page.getByRole('heading',{name:'Configuración de la empresa',exact:true})).toBeVisible();
        await expect(page.getByTestId('configuracion-empresa-no-disponible')).toBeVisible();
        await expect(page.locator('form.form-card')).toHaveCount(0);
        const card=page.locator('app-empresa-configuracion-tenant-card');
        await expect(card.getByText('Empresa #'+tenant,{exact:true})).toBeVisible();
        await expect(card.locator('input[formcontrolname="nombre"]')).toBeDisabled();
        await expect(card.getByRole('button',{name:'Guardar configuración tenant'})).toHaveCount(0);
        const reload=card.getByRole('button',{name:'Recargar',exact:true});
        const samples=[];
        for(const factor of [1,2]) {
          const actual=await zoom(factor);
          await page.waitForFunction(f=>Math.abs(devicePixelRatio-f)<0.1,factor);
          const g=await geometry(page);
          assert.ok(g.scroll<=g.client+2 && Math.abs(g.visualScale-1)<0.01,'General configuration root overflow or pinch zoom');
          if(factor===2) assert.ok(Math.abs(g.inner*2-samples[0].geometry.inner)<=12,'Native reflow missing');
          const focus=await tabTo(page,reload);
          await measurePrivateContrast(page,tenant,route,actual,'keyboard-focus');
          const screenshot=await capture(page,tenant+'-configuracion-general-'+factor*100);
          samples.push({zoom:actual,geometry:g,focus,screenshot});
        }
        const [{response:refreshed,body:refreshBody}]=await Promise.all([
          waitForJsonResponse(page,r=>isApi(r,configPath),route),page.keyboard.press('Enter')
        ]);
        await verifiedRequest(refreshed,jwt,tenant);
        assert.equal(refreshBody?.data?.empresaId,tenant);
        await expect(card.getByText('Empresa #'+tenant,{exact:true})).toBeVisible();
        await expect(page.getByTestId('configuracion-empresa-no-disponible')).toBeVisible();
        assert.deepEqual(writes,[],'General read-only configuration must not mutate API state');
        configurationEvidence.push({tenant,route,samples,refreshed:true,noMutation:true,legacyDenied:503});
        await zoom(1);
      } finally {page.off('request',observe);}
    }
    // V19: actual paginated purchase/sale lists, not a fixture interception.
    if (suite === 'V19') {
      for (const scenario of [
        {route:'/compras',title:'Compras',label:'Buscar por número o proveedor',empty:'No hay compras registradas.'},
        {route:'/ventas',title:'Ventas',label:'Buscar por número o cliente',empty:'No hay ventas registradas.'}
      ]) {
        const {route}=scenario;
        const writes=[];
        const observe=req=>{
          const u=new URL(req.url());
          if (['127.0.0.1','localhost'].includes(u.hostname) && u.port==='5005' &&
              ['POST','PUT','PATCH','DELETE'].includes(req.method())) writes.push(req.method());
        };
        page.on('request',observe);
        try {
          const [{response,body}]=await Promise.all([
            waitForJsonResponse(page,r=>isApi(r,route)),page.goto(origin+route)
          ]);
          await verifiedRequest(response,jwt,tenant);
          const data=body?.data;
          assert.ok(Array.isArray(data?.items) && Number.isInteger(data.totalCount) && data.totalCount>=0,
            'Expected authenticated paginated list');
          assert.equal(new URL(page.url()).pathname,route);
          await expect(page.getByRole('heading',{name:scenario.title,level:1})).toBeVisible();
          const target=page.getByRole('textbox',{name:scenario.label,exact:true});
          const samples=[];
          for (const factor of [1,2]) {
            const actual=await zoom(factor);
            await page.waitForFunction(f=>Math.abs(devicePixelRatio-f)<0.1,factor);
            const g=await geometry(page);
            assert.ok(Math.abs(g.visualScale-1)<0.01 && g.scroll<=g.client+2,'Transaction list overflow or pinch zoom');
            assert.ok(g.inner*g.dpr<=1600,'Transaction viewport exceeds X11 capture');
            if (factor===2) assert.ok(Math.abs(g.inner*2-samples[0].geometry.inner)<=12,'Transaction native reflow missing');
            const focus=await tabTo(page,target);
            const screenshot=await capture(page,tenant+'-'+route.slice(1)+'-'+factor*100+'-focus');
            await measurePrivateContrast(page,tenant,route,actual,'keyboard-focus');
            samples.push({zoom:actual,geometry:g,focus,screenshot});
          }
          const sentinel='C15-native-no-match-'+tenant;
          const [{response:negative,body:negativeBody}]=await Promise.all([
            waitForJsonResponse(page,r=>isApi(r,route) && new URL(r.url()).searchParams.get('search')===sentinel),
            (async()=>{
              await page.keyboard.press('Control+a');
              await page.keyboard.insertText(sentinel);
              await expect(target).toHaveValue(sentinel);
            })()
          ]);
          await verifiedRequest(negative,jwt,tenant);
          const result=negativeBody?.data;
          assert.ok(Array.isArray(result?.items) && result.items.length===0 && result.totalCount===0,
            'Impossible search must return an empty page');
          await expect(page.locator('.empty:visible').filter({hasText:scenario.empty}).first()).toBeVisible();
          const emptyScreenshot=await capture(page,tenant+'-'+route.slice(1)+'-200-empty');
          await expect.poll(()=>new URL(page.url()).searchParams.get('search')).toBe(sentinel);
          await expect(target).toBeFocused();
          const [{response:reset,body:resetBody}]=await Promise.all([
            waitForJsonResponse(page,r=>isApi(r,route) && !new URL(r.url()).searchParams.get('search')),
            (async()=>{
              await page.keyboard.press('Control+a');
              await page.keyboard.press('Backspace');
              await expect(target).toHaveValue('');
            })()
          ]);
          await verifiedRequest(reset,jwt,tenant);
          const restoredData=resetBody?.data;
          assert.ok(Array.isArray(restoredData?.items) && restoredData.totalCount===data.totalCount,
            'Clearing search must restore the isolated list');
          assert.deepEqual(writes,[],'Transaction read/filter must not mutate API state');
          await expect.poll(()=>new URL(page.url()).searchParams.get('search')).toBe(null);
          await expect(target).toBeFocused();
          transactionEvidence.push({tenant,route,samples,emptyScreenshot,noMutation:true,negativeSearch:true,restored:true,restoredFocus:true});
          await zoom(1);
        } finally {page.off('request',observe);}
      }
    }
    // V19: actual role administration routes; never submit or grant privileges.
    if (suite === 'V19') {
      const writes=[];
      const observe=req=>{
        const u=new URL(req.url());
        if (['127.0.0.1','localhost'].includes(u.hostname) && u.port==='5005' &&
            ['POST','PUT','PATCH','DELETE'].includes(req.method())) writes.push(req.method());
      };
      page.on('request',observe);
      try {
        const [{response,body}]=await Promise.all([
          waitForJsonResponse(page,r=>isApi(r,'/roles')),page.goto(origin+'/roles')
        ]);
        await verifiedRequest(response,jwt,tenant);
        const roles=body?.data;
        assert.ok(Array.isArray(roles) && roles.length>0,'Authenticated roles list required');
        const role=roles.find(x=>Number.isInteger(x.id) && x.id>0 && typeof x.nombre==='string' && x.nombre.length>0);
        assert.ok(role,'Existing role required; do not manufacture a role');
        await expect(page).toHaveURL(origin+'/roles');
        await expect(page.getByRole('heading',{name:'Roles',exact:true})).toBeVisible();
        async function sampleRole(route,target,label,check) {
          const samples=[];
          for (const factor of [1,2]) {
            const actual=await zoom(factor);
            await page.waitForFunction(f=>Math.abs(devicePixelRatio-f)<0.1,factor);
            const g=await geometry(page);
            assert.ok(Math.abs(g.visualScale-1)<0.01 && g.scroll<=g.client+2,'Role route overflow or pinch zoom');
            assert.ok(g.inner*g.dpr<=1600,'Role viewport exceeds X11 capture');
            if (factor===2) assert.ok(Math.abs(g.inner*2-samples[0].geometry.inner)<=12,'Role native reflow missing');
            await check();
            if (route !== '/roles') {
              const policy=await page.evaluate(()=>{
                const root=getComputedStyle(document.documentElement);
                return {scroll:root.scrollBehavior,padding:root.scrollPaddingBlockStart,
                  topbar:getComputedStyle(document.querySelector('.topbar')).position};
              });
              assert.equal(policy.scroll,'auto','Role form keyboard scroll must be immediate');
              assert.equal(policy.padding,factor===2?'8px':'80px','Role form scroll padding');
              assert.equal(policy.topbar,factor===2?'static':'sticky','Role form topbar must not obscure keyboard focus at compact zoom');
            }
            const focus=await tabTo(page,target);
            const screenshot=await capture(page,tenant+'-'+label+'-'+factor*100+'-focus');
            await measurePrivateContrast(page,tenant,route,actual,'keyboard-focus');
            samples.push({zoom:actual,geometry:g,focus,screenshot});
          }
          return samples;
        }
        const create=page.locator('a[href="/roles/nuevo"]');
        const listSamples=await sampleRole('/roles',create,'roles',async()=>{
          const visibleList=page.locator('.table-desktop:visible, .cards-mobile:visible');
          await expect(visibleList).toHaveCount(1);
          await expect(visibleList.getByText(role.nombre,{exact:true}).first()).toBeVisible();
        });
        await page.keyboard.press('Enter');
        await expect(page).toHaveURL(origin+'/roles/nuevo');
        await expect(page.getByRole('heading',{name:'Nuevo rol',exact:true})).toBeVisible();
        const name=page.locator('input[formcontrolname="nombre"]');
        const admin=page.getByRole('checkbox',{name:'Acceso total (administrador)'});
        const submit=page.locator('button[type="submit"]');
        const createSamples=await sampleRole('/roles/nuevo',name,'roles-nuevo',async()=>{
          await expect(name).toHaveValue('');
          await expect(admin).not.toBeChecked();
          await expect(submit).toBeDisabled();
        });
        const createForm=await testForm(page,name,tenant,'/roles-nuevo');
        await expect(name).toHaveValue('');
        await expect(admin).not.toBeChecked();
        await expect(submit).toBeDisabled();
        const invalidNameField=page.locator('mat-form-field').filter({has:name});
        await expect(invalidNameField).toHaveClass(/mat-form-field-invalid/);
        await expect(invalidNameField.locator('mat-label')).toBeVisible();
        const { auditCssTextContrast: auditRoleField } = await import('./css-text-contrast.ts');
        const invalidNameContrast=[];
        for (const factor of [1,2]) {
          const actual=await zoom(factor);
          await page.waitForFunction(f=>Math.abs(devicePixelRatio-f)<0.1,factor);
          const sample=await auditRoleField(invalidNameField);
          assert.ok(sample.evaluados>0,'Required role name label must be measured');
          assert.deepEqual(sample.detalleIndeterminado.filter(item=>item.tag==='mat-label'),[],'Required role label must not be indeterminate');
          assert.deepEqual(sample.fallos,[],'Required role name contrast at '+factor*100+'%');
          invalidNameContrast.push({zoom:actual,...sample});
          await measurePrivateContrast(page,tenant,'/roles/nuevo',actual,'required-name-blur');
        }
        createForm.invalidNameContrast=invalidNameContrast;
        await expect(submit).toBeDisabled();
        const editPath='/roles/'+role.id+'/editar';
        const [{response:detail,body:detailBody}]=await Promise.all([
          waitForJsonResponse(page,r=>isApi(r,'/roles/'+role.id)),page.goto(origin+editPath)
        ]);
        await verifiedRequest(detail,jwt,tenant);
        assert.equal(detailBody?.data?.id,role.id);
        assert.equal(detailBody?.data?.nombre,role.nombre);
        await expect(page).toHaveURL(origin+editPath);
        await expect(page.getByRole('heading',{name:'Editar rol',exact:true})).toBeVisible();
        const description=page.locator('textarea[formcontrolname="descripcion"]');
        const editSamples=await sampleRole('/roles/:id/editar',description,'roles-editar',async()=>{
          await expect(name).toHaveValue(role.nombre);
          await expect(admin).toHaveCount(0);
        });
        const editForm=await testForm(page,description,tenant,'/roles-editar');
        await expect(name).toHaveValue(role.nombre);
        await expect(admin).toHaveCount(0);
        assert.deepEqual(writes,[],'Role acceptance must not change roles or grants');
        roleEvidence.push(
          {tenant,route:'/roles',samples:listSamples,noMutation:true},
          {tenant,route:'/roles/nuevo',samples:createSamples,form:createForm,noMutation:true,requiredName:true,adminDefaultFalse:true},
          {tenant,route:'/roles/:id/editar',samples:editSamples,form:editForm,noMutation:true,adminNotEditable:true}
        );
        await zoom(1);
      } finally {page.off('request',observe);}
    }
    // V19: exercise projected user list, detail and unsaved edit for each real CI identity.
    if (suite === 'V19') {
      const writes=[];
      const observe=req=>{
        const u=new URL(req.url());
        if (['127.0.0.1','localhost'].includes(u.hostname) && u.port==='5005' &&
            ['POST','PUT','PATCH','DELETE'].includes(req.method())) writes.push(req.method());
      };
      page.on('request',observe);
      try {
        const [{response,body}]=await Promise.all([
          waitForJsonResponse(page,r=>isApi(r,'/usuarios/paginado')),page.goto(origin+'/usuarios')
        ]);
        await verifiedRequest(response,jwt,tenant);
        const rows=Array.isArray(body?.data)?body.data:body?.data?.items;
        assert.ok(Array.isArray(rows),'Authenticated user list required');
        assert.ok(!new URL(response.url()).searchParams.has('search'),'Initial list must omit absent search');
        const foreignUsername=users.find(([otherTenant])=>otherTenant!==tenant)?.[1];
        assert.ok(foreignUsername,'Foreign CI identity required');
        assert.ok(!rows.some(x=>x.nombreUsuario===foreignUsername),'Foreign tenant identity exposed');
        const own=rows.find(x=>x.nombreUsuario===username);
        assert.ok(own && Number.isInteger(own.id) && own.id>0 &&
          typeof own.nombreCompleto==='string' && own.nombreCompleto.length>0,'Current CI identity missing from list');
        await expect(page).toHaveURL(origin+'/usuarios');
        await expect(page.getByRole('heading',{name:'Usuarios',exact:true})).toBeVisible();
        async function sampleUser(route,target,label,check) {
          const samples=[];
          for (const factor of [1,2]) {
            const actual=await zoom(factor);
            await page.waitForFunction(f=>Math.abs(devicePixelRatio-f)<0.1,factor);
            const g=await geometry(page);
            assert.ok(Math.abs(g.visualScale-1)<0.01 && g.scroll<=g.client+2,'User route overflow or pinch zoom');
            assert.ok(g.inner*g.dpr<=1600,'User viewport exceeds X11 capture');
            if (factor===2) assert.ok(Math.abs(g.inner*2-samples[0].geometry.inner)<=12,'User native reflow missing');
            await check();
            const focus=await tabTo(page,target);
            const screenshot=await capture(page,tenant+'-'+label+'-'+factor*100+'-focus');
            await measurePrivateContrast(page,tenant,route,actual,'keyboard-focus');
            samples.push({zoom:actual,geometry:g,focus,screenshot});
          }
          return samples;
        }
        const search=page.getByPlaceholder('Escribe para buscar...');
        // Exercise the actual search and clear flow without changing membership or grants.
        for (const [term, present] of [[username,true],[foreignUsername,false],['',true]]) {
          const [{response:filtered,body:filteredBody}]=await Promise.all([
            waitForJsonResponse(page,r=>isApi(r,'/usuarios/paginado') &&
              (term ? new URL(r.url()).searchParams.get('search')===term :
                !new URL(r.url()).searchParams.has('search'))),
            search.fill(term)
          ]);
          await verifiedRequest(filtered,jwt,tenant);
          const filteredRows=Array.isArray(filteredBody?.data)?filteredBody.data:filteredBody?.data?.items;
          assert.ok(Array.isArray(filteredRows),'Filtered authenticated user list required');
          assert.equal(filteredRows.some(x=>x.id===own.id),present,'Own identity search or clear mismatch');
          assert.ok(!filteredRows.some(x=>x.nombreUsuario===foreignUsername),'Foreign tenant identity exposed by search');
          const ownLink=page.locator('a[href="/usuarios/'+own.id+'"]:visible');
          if (present) await expect(ownLink.first()).toBeVisible();
          else await expect(ownLink).toHaveCount(0);
        }
        const listSamples=await sampleUser('/usuarios',search,'usuarios',async()=>{
          await expect(page.locator('a[href="/usuarios/'+own.id+'"]:visible').first()).toBeVisible();
        });
        const detailPath='/usuarios/'+own.id;
        const [{response:detail,body:detailBody}]=await Promise.all([
          waitForJsonResponse(page,r=>isApi(r,detailPath)),page.goto(origin+detailPath)
        ]);
        await verifiedRequest(detail,jwt,tenant);
        assert.equal(detailBody?.data?.id,own.id);
        assert.equal(detailBody?.data?.nombreUsuario,username);
        await expect(page).toHaveURL(origin+detailPath);
        await expect(page.getByRole('heading',{name:'Detalle de usuario',exact:true})).toBeVisible();
        const detailSamples=await sampleUser('/usuarios/:id',page.getByRole('link',{name:'Volver al listado',exact:true}),'usuarios-detalle',async()=>{
          await expect(page.getByRole('heading',{name:own.nombreCompleto,exact:true})).toBeVisible();
          const badge=page.locator('app-usuario-detail .estado-badges .badge');
          const detailUser=detailBody.data;
          assert.equal(typeof detailUser.activo,'boolean');
          assert.equal(typeof detailUser.bloqueado,'boolean');
          await expect(badge).toHaveCount(1);
          await expect(badge).toBeVisible();
          await expect(badge).toHaveText(detailUser.bloqueado?'Bloqueado':detailUser.activo?'Activo':'Inactivo');
          const {auditCssTextContrast}=await import('./css-text-contrast.ts');
          const badgeAudit=await auditCssTextContrast(badge);
          assert.equal(badgeAudit.evaluados,1,'User status badge must be measurable');
          assert.deepEqual(badgeAudit.fallos,[],'User status badge contrast');
        });
        const editPath=detailPath+'/editar';
        const [{response:edit,body:editBody}]=await Promise.all([
          waitForJsonResponse(page,r=>isApi(r,detailPath)),page.goto(origin+editPath)
        ]);
        await verifiedRequest(edit,jwt,tenant);
        assert.equal(editBody?.data?.id,own.id);
        assert.equal(editBody?.data?.nombreCompleto,own.nombreCompleto);
        await expect(page).toHaveURL(origin+editPath);
        await expect(page.getByRole('heading',{name:'Editar usuario',exact:true})).toBeVisible();
        const fullName=page.locator('input[formcontrolname="nombreCompleto"]');
        const loginName=page.locator('input[formcontrolname="nombreUsuario"]');
        const editSamples=await sampleUser('/usuarios/:id/editar',fullName,'usuarios-editar',async()=>{
          await expect(fullName).toHaveValue(own.nombreCompleto);
          await expect(loginName).toHaveValue(username);
          const password=page.locator('input[formcontrolname="nuevaPassword"]');
          if (await password.count()) await expect(password).toHaveValue('');
        });
        const form=await testForm(page,fullName,tenant,'/usuarios-editar');
        await expect(fullName).toHaveValue(own.nombreCompleto);
        await expect(loginName).toHaveValue(username);
        assert.deepEqual(writes,[],'User acceptance must not change identities, roles or grants');
        userEvidence.push(
          {tenant,route:'/usuarios',samples:listSamples,noMutation:true},
          {tenant,route:'/usuarios/:id',samples:detailSamples,noMutation:true},
          {tenant,route:'/usuarios/:id/editar',samples:editSamples,form,noMutation:true}
        );
        await zoom(1);
      } finally {page.off('request',observe);}
    }
    // The restricted multi-tenant capability contract does not expose /sucursales.
    // Assert the actual guard, not a positive GET for a quarantined route.
    let branchGets=0;
    const watchBranches=request=>{
      const u=new URL(request.url());
      if (['127.0.0.1','localhost'].includes(u.hostname) && u.port==='5005' &&
          u.pathname==='/sucursales' && request.method()==='GET') branchGets++;
    };
    page.on('request',watchBranches);
    try {
      const [{response,body}]=await Promise.all([
        waitForJsonResponse(page,r=>isApi(r,'/permisos/mis-permisos/empresa/'+tenant)),page.goto(origin+'/sucursales')
      ]);
      assert.equal(response.status(),200);
      const headers=await response.request().allHeaders();
      assert.ok(headers.authorization==='Bearer '+jwt,'Signed JWT required for capability query');
      const dto=body?.data;
      assert.ok(dto?.operacionMultiEmpresaRestringida===true && Array.isArray(dto.rutasHabilitadas) &&
        Array.isArray(dto.capacidadesHabilitadas),'Expected live restricted capabilities');
      assert.ok(!dto.rutasHabilitadas.includes('sucursales') &&
        !dto.capacidadesHabilitadas.includes('Sucursales:Ver'),'Branch route unexpectedly enabled');
      // Productos restaura la búsqueda sintética del caso positivo previo al redirigir.
      await expect(page).toHaveURL(origin+'/productos?search=C15-native-zoom-no-match');
      await expect(page.locator('app-sucursales-list')).toHaveCount(0);
      await expect(page.getByRole('heading',{name:'Productos',exact:true})).toBeVisible();
      assert.equal(branchGets,0,'Quarantined branch route must not issue branch list GET');
      quarantine.push({tenant,route:'/sucursales',outcome:'DENIED',branchGets});
      if (suite === 'V19') {
        assert.ok(dto.rutasHabilitadas.every(r=>typeof r==='string' && r.length>0),
          'Invalid projected route pattern');
        const projected = [...new Set(dto.rutasHabilitadas.map(r=>'/'+r.replace(/^\/+/,'')))].sort();
        routeCoverage.push({tenant,projected});
      }
    } finally {page.off('request',watchBranches);}
    if (suite === 'V19') {
      // A restricted actor may have a root sales/purchase grant but no nested report capability.
      const reportRoutes = ['financieros','administrativos','inventario/valorizacion','inventario/kardex',
        'inventario/stock-health','inventario/reconciliacion','ventas','compras','rentabilidad'];
      const [{response:reportResponse,body:reportBody}]=await Promise.all([
        waitForJsonResponse(page,r=>isApi(r,'/permisos/mis-permisos/empresa/'+tenant)),
        page.goto(origin+'/centro-reportes')
      ]);
      assert.equal(reportResponse.status(),200);
      assert.equal((await reportResponse.request().allHeaders()).authorization,'Bearer '+jwt);
      const reportDto=reportBody?.data;
      assert.equal(reportDto?.operacionMultiEmpresaRestringida,true);
      assert.ok(Array.isArray(reportDto.rutasHabilitadas) && Array.isArray(reportDto.capacidadesHabilitadas));
      assert.ok(reportDto.capacidadesHabilitadas.includes('Ventas:Ver') &&
        reportDto.capacidadesHabilitadas.includes('Compras:Ver'),'Expected existing commercial capabilities');
      assert.ok(reportRoutes.every(r=>!reportDto.rutasHabilitadas.includes('centro-reportes/'+r)),
        'Review the test if a nested report is legitimately projected');
      await expect(page).toHaveURL(origin+'/centro-reportes');
      const center=page.locator('app-centro-reportes');
      await expect(center.getByRole('heading',{name:'Centro de Reportes',exact:true})).toBeVisible();
      await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
      await expect(center.getByRole('status')).toContainText('No tienes reportes habilitados');
      await expect(center.locator('nav a')).toHaveCount(0);
      await expect(center.locator('router-outlet')).toHaveCount(0);
      const deniedReports=[];
      for(const child of ['ventas','compras','rentabilidad']){
        const [{response:denialResponse}]=await Promise.all([
          waitForJsonResponse(page,r=>isApi(r,'/permisos/mis-permisos/empresa/'+tenant)),
          page.goto(origin+'/centro-reportes/'+child)
        ]);
        assert.equal(denialResponse.status(),200);
        assert.equal((await denialResponse.request().allHeaders()).authorization,'Bearer '+jwt);
        await expect(page.getByRole('heading',{name:'Productos',exact:true})).toBeVisible();
        assert.equal(new URL(page.url()).pathname,'/productos');
        await expect(page.locator('app-centro-reportes')).toHaveCount(0);
        deniedReports.push('centro-reportes/'+child);
      }
      await writeFile(join(out,'report-center-'+tenant+'.json'),JSON.stringify({
        sha:process.env.GITHUB_SHA,tenant,restricted:true,projectedReports:0,visibleLinks:0,deniedReports
      },null,2));
    }
    if (suite === 'V19') {
      // Read the existing role matrix; never save or create authority.
      const route = '/permisos';
      assert.ok(routeCoverage.find(x=>x.tenant===tenant)?.projected.includes(route),
        'Permission matrix must be server-projected');
      const writes = [];
      const observe = req => {
        const u = new URL(req.url());
        if (['127.0.0.1','localhost'].includes(u.hostname) && u.port==='5005' &&
            ['POST','PUT','PATCH','DELETE'].includes(req.method())) writes.push(req.method());
      };
      page.on('request',observe);
      try {
        const samples = [];
        for (const factor of [1,2]) {
          const [{response:rolesResponse,body:rolesBody},{response:matrixResponse,body:matrixBody}]=await Promise.all([
            waitForJsonResponse(page,r=>isApi(r,'/roles')),
            waitForJsonResponse(page,r=>/^\/permisos\/matriz\/[1-9]\d*$/.test(new URL(r.url()).pathname) &&
              isApi(r,new URL(r.url()).pathname)),
            page.goto(origin+route)
          ]);
          await verifiedRequest(rolesResponse,jwt,tenant);
          await verifiedRequest(matrixResponse,jwt,tenant);
          const role = rolesBody?.data?.find(x=>x.esAdministrador===false);
          assert.ok(Number.isInteger(role?.id) && role.id>0 && typeof role.nombre==='string' && role.nombre.length>0,
            'Existing non-admin role required');
          assert.equal(new URL(matrixResponse.url()).pathname,'/permisos/matriz/'+role.id);
          const items = matrixBody?.data;
          assert.ok(Array.isArray(items) && items.length>0 && items.every(x=>
            typeof x.modulo==='string' && x.modulo.length>0 && typeof x.accion==='string' &&
            typeof x.permitido==='boolean'),'Real permission matrix required');
          await expect(page).toHaveURL(origin+route);
          await expect(page.getByRole('heading',{name:'Permisos por rol',exact:true})).toBeVisible();
          await expect(page.getByRole('heading',{name:'Acciones disponibles',exact:true})).toBeVisible();
          await expect(page.locator('.selector-rol mat-select')).toContainText(role.nombre);
          const target = page.getByPlaceholder('Ej. Ventas');
          const actual = await zoom(factor);
          await page.waitForFunction(f=>Math.abs(devicePixelRatio-f)<0.1,factor);
          const g = await geometry(page);
          assert.ok(Math.abs(g.visualScale-1)<0.01 && g.scroll<=g.client+2,'Permission matrix root overflow or pinch zoom');
          assert.ok(g.inner*g.dpr<=1600,'Permission matrix viewport exceeds X11 capture');
          if (factor===2) assert.ok(Math.abs(g.inner*2-samples[0].geometry.inner)<=12,'Permission matrix native reflow missing');
          const focus = await tabTo(page,target);
          assert.ok(focus.focus.outline!=='none' || focus.focus.shadow!=='none','Permission filter focus indicator missing');
          const screenshot = await capture(page,tenant+'-permisos-'+factor*100+'-focus');
          await measurePrivateContrast(page,tenant,route,actual,'keyboard-focus');
          const modules = page.locator('.modulo-card');
          const allCount = new Set(items.map(x=>x.modulo)).size;
          await expect(modules).toHaveCount(allCount);
          await page.keyboard.type(items[0].modulo);
          await expect(target).toHaveValue(items[0].modulo);
          const checks = modules.first().getByRole('checkbox');
          const firstModule = items.filter(x=>x.modulo===items[0].modulo);
          await expect(modules.first()).toBeVisible();
          await expect(checks).toHaveCount(firstModule.length);
          for (const [i,item] of firstModule.entries()) {
            if (item.permitido) await expect(checks.nth(i)).toBeChecked();
            else await expect(checks.nth(i)).not.toBeChecked();
          }
          await page.keyboard.press('Control+a');
          await page.keyboard.type('C15-native-zoom-no-permission-module');
          await expect(modules).toHaveCount(0);
          await expect(page.getByText('No hay módulos que coincidan con el filtro.',{exact:true})).toBeVisible();
          await page.keyboard.press('Control+a');
          await page.keyboard.press('Backspace');
          await expect(target).toHaveValue('');
          await expect(modules).toHaveCount(allCount);
          await expect(target).toBeFocused();
          samples.push({zoom:actual,geometry:g,focus,screenshot,positiveFilter:true,negativeFilter:true,restored:true});
        }
        assert.deepEqual(writes,[],'Permission matrix acceptance must not mutate roles or grants');
        permissionEvidence.push({tenant,route,samples,noMutation:true});
        await zoom(1);
      } finally {page.off('request',observe);}
    }
    if (suite === 'V19') {
      // Read-only product detail, using real isolated A/B rows and the current UI projection.
      const route='/productos/:id';
      assert.ok(routeCoverage.find(x=>x.tenant===tenant)?.projected.includes(route),'Product detail must be projected');
      const own=clientFixtures.find(x=>x.tenant===tenant);
      const foreign=clientFixtures.find(x=>x.tenant!==tenant);
      assert.ok(own && foreign && own.productId!==foreign.productId);
      const path='/productos/'+own.productId;
      const foreignPath='/productos/'+foreign.productId;
      const writes=[];
      const observe=req=>{
        const u=new URL(req.url());
        if (['127.0.0.1','localhost'].includes(u.hostname) && u.port==='5005' &&
            ['POST','PUT','PATCH','DELETE'].includes(req.method())) writes.push(req.method());
      };
      page.on('request',observe);
      try {
        const [{response,body}]=await Promise.all([
          waitForJsonResponse(page,r=>isApi(r,path),path),page.goto(origin+path)
        ]);
        await verifiedRequest(response,jwt,tenant);
        assert.equal(body?.data?.id,own.productId);
        assert.equal(body?.data?.nombre,own.productName);
        await expect(page).toHaveURL(origin+path);
        await expect(page.getByRole('heading',{name:'Detalle de producto',exact:true})).toBeVisible();
        await expect(page.getByRole('heading',{name:own.productName,exact:true})).toBeVisible();
        await expect(page.getByRole('heading',{name:foreign.productName,exact:true})).toHaveCount(0);
        const target=page.getByRole('link',{name:'Volver a productos',exact:true});
        const samples=[];
        for (const factor of [1,2]) {
          const actual=await zoom(factor);
          await page.waitForFunction(f=>Math.abs(devicePixelRatio-f)<0.1,factor);
          const g=await geometry(page);
          assert.ok(Math.abs(g.visualScale-1)<0.01 && g.scroll<=g.client+2,'Product detail overflow or pinch zoom');
          assert.ok(g.inner*g.dpr<=1600,'Product detail exceeds X11 capture');
          if(factor===2) assert.ok(Math.abs(g.inner*2-samples[0].geometry.inner)<=12,'Product detail native reflow missing');
          const focus=await tabTo(page,target);
          assert.ok(focus.focus.outline!=='none' || focus.focus.shadow!=='none','Product detail focus indicator missing');
          const screenshot=await capture(page,tenant+'-producto-detalle-'+factor*100+'-focus');
          await measurePrivateContrast(page,tenant,route,actual,'keyboard-focus');
          // Both disposable tenant fixtures deliberately carry low stock.
          // Verify the real semantic badge separately from the page-wide oracle.
          assert.equal(body.data.tieneStockBajo,true,'Low-stock fixture must reach the detail DTO');
          assert.equal(body.data.estaAgotado,false,'Fixture must remain positive stock');
          const expectedStock=tenant===1?3:7;
          assert.equal(body.data.cantidad,expectedStock,'Product detail must aggregate the real tenant variant');
          assert.equal(body.data.umbralStockBajo,10,'Product detail must aggregate the variant threshold');
          assert.equal(body.data.variantes?.length,1,'Exactly one isolated technical variant required');
          const variant=body.data.variantes[0];
          assert.equal(variant.productoId,own.productId);
          assert.equal(variant.sku,'C1504-VARIANTE-'+tenant);
          assert.equal(variant.esTecnica,true);
          assert.equal(variant.activo,true);
          assert.equal(variant.cantidad,expectedStock);
          assert.equal(variant.umbralStockBajo,10);
          assert.equal(variant.tieneStockBajo,true);
          assert.equal(variant.estaAgotada,false);
          const stockBadge=page.locator('main .detail-header .badge.danger');
          await expect(stockBadge).toHaveCount(1);
          await expect(stockBadge).toHaveText('Stock bajo');
          await expect(stockBadge).toBeVisible();
          const {auditCssTextContrast}=await import('./css-text-contrast.ts');
          const stockBadgeContrast=await auditCssTextContrast(stockBadge);
          assert.ok(stockBadgeContrast.evaluados>0,'Stock badge must be measurable');
          assert.deepEqual(stockBadgeContrast.indeterminados,{},'Stock badge composition must be determinate');
          assert.ok(Math.abs(stockBadgeContrast.controlPositivo-21)<1e-8 && stockBadgeContrast.controlNegativo<4.5,'Stock badge contrast controls');
          assert.deepEqual(stockBadgeContrast.fallos,[],'Stock badge must meet WCAG contrast');
          samples.push({zoom:actual,geometry:g,focus,screenshot,stockBadgeContrast});
        }
        await page.keyboard.press('Enter');
        await expect(page).toHaveURL(u=>u.pathname==='/productos');
        await expect(page.getByRole('heading',{name:'Productos',exact:true})).toBeVisible();
        const [{response:denied,body:deniedBody}]=await Promise.all([
          waitForJsonResponse(page,r=>isApi(r,foreignPath),foreignPath),page.goto(origin+foreignPath)
        ]);
        assert.equal(denied.status(),404,'Foreign product must be concealed');
        const headers=await denied.request().allHeaders();
        assert.ok(headers.authorization==='Bearer '+jwt && headers['x-empresa-id']===String(tenant),'Foreign check must use own JWT and tenant');
        assert.ok(deniedBody?.data==null,'Foreign product body exposed');
        await expect(page.getByText('El producto no existe o fue eliminado.',{exact:true})).toBeVisible();
        await expect(page.getByRole('heading',{name:foreign.productName,exact:true})).toHaveCount(0);
        // Chrome per-tab zoom may reset on a full document navigation. Set the
        // required native zoom on the denied document itself, not the previous page.
        const deniedZoom=await zoom(2);
        await page.waitForFunction(f=>Math.abs(devicePixelRatio-f)<0.1,2);
        const deniedGeometry=await geometry(page);
        assert.ok(deniedGeometry.scroll<=deniedGeometry.client+2 && Math.abs(deniedGeometry.dpr-2)<0.1,'Denied product must reflow at 200%: '+JSON.stringify(deniedGeometry));
        assert.ok(Math.abs(deniedGeometry.visualScale-1)<0.01 && deniedGeometry.inner*deniedGeometry.dpr<=1600,'Denied product requires native zoom within X11 capture');
        assert.ok(Math.abs(deniedGeometry.inner*2-samples[0].geometry.inner)<=12,'Denied product native reflow missing');
        const deniedFocus=await tabTo(page,target);
        const deniedScreenshot=await capture(page,tenant+'-producto-detalle-200-denied');
        await measurePrivateContrast(page,tenant,route,deniedZoom,'foreign-denied');
        assert.deepEqual(writes,[],'Product detail must not mutate API state');
        productDetailEvidence.push({tenant,route,samples,keyboardReturn:true,foreignDenied:true,deniedGeometry,deniedFocus,deniedScreenshot,noMutation:true});
        await zoom(1);
      } finally {page.off('request',observe);}
    }
    if (suite === 'V19') {
      // Read-only real transactional detail; no grants or mutations from the browser.
      const own=clientFixtures.find(x=>x.tenant===tenant);
      const foreign=clientFixtures.find(x=>x.tenant!==tenant);
      for(const doc of own.documents) {
        const route=doc.route+'/:id';
        assert.ok(routeCoverage.find(x=>x.tenant===tenant)?.projected.includes(route),'Transaction detail must be projected: '+route);
        const other=foreign.documents.find(x=>x.route===doc.route);
        assert.ok(other && other.id!==doc.id);
        const path=doc.route+'/'+doc.id, foreignPath=doc.route+'/'+other.id;
        const writes=[];
        const observe=req=>{
          const u=new URL(req.url());
          if (['127.0.0.1','localhost'].includes(u.hostname) && u.port==='5005' &&
              ['POST','PUT','PATCH','DELETE'].includes(req.method())) writes.push(req.method());
        };
        page.on('request',observe);
        try {
          const [{response,body}]=await Promise.all([
            waitForJsonResponse(page,r=>isApi(r,path),path),page.goto(origin+path)
          ]);
          await verifiedRequest(response,jwt,tenant);
          assert.equal(body?.data?.id,doc.id);
          assert.equal(body?.data?.[doc.field],doc.number);
          assert.ok(body?.data?.detalles?.some(x=>x.productoNombre===own.productName));
          await expect(page).toHaveURL(origin+path);
          await expect(page.getByText(doc.number,{exact:true}).first()).toBeVisible();
          // Invoice cells contain hidden thermal-print classification text; use the
          // visible accessible cell name, not the concatenated DOM text.
          const productLocator=name=>doc.route==='/facturas'
            ? page.locator('main .tabla-productos').getByRole('cell',{name,exact:true})
            : page.getByText(name,{exact:true});
          await expect(productLocator(own.productName).first()).toBeVisible();
          await expect(productLocator(foreign.productName)).toHaveCount(0);
          await expect(page.getByText(foreign.productName,{exact:true})).toHaveCount(0);
          const target=page.getByRole('link',{name:doc.backName,exact:true});
          const samples=[];
          for(const factor of [1,2]) {
            const actual=await zoom(factor);
            await page.waitForFunction(f=>Math.abs(devicePixelRatio-f)<0.1,factor);
            const g=await geometry(page);
            assert.ok(Math.abs(g.visualScale-1)<0.01 && g.scroll<=g.client+2,'Transaction detail overflow or pinch zoom: '+route+' '+JSON.stringify(g));
            assert.ok(g.inner*g.dpr<=1600,'Transaction detail exceeds X11 capture');
            if(factor===2) assert.ok(Math.abs(g.inner*2-samples[0].geometry.inner)<=12,'Transaction detail native reflow missing');
            const focus=await tabTo(page,target);
            assert.ok(focus.focus.outline!=='none' || focus.focus.shadow!=='none','Transaction detail focus indicator missing');
            const screenshot=await capture(page,tenant+'-'+doc.route.slice(1)+'-detalle-'+factor*100+'-focus');
            let badgeAudit;
            if(doc.route!=='/facturas') {
              const badge=page.locator('main .header-row .badge');
              await expect(badge).toHaveCount(1);
              await expect(badge).toBeVisible();
              assert.ok(['Borrador','Confirmada','Anulada'].includes(body.data.estado),'Unexpected transaction state');
              await expect(badge).toHaveText(body.data.estado);
              const {auditCssTextContrast}=await import('./css-text-contrast.ts');
              badgeAudit=await auditCssTextContrast(badge);
              assert.equal(badgeAudit.evaluados,1,'Transaction status badge must be measurable');
              assert.deepEqual(badgeAudit.fallos,[],'Transaction status badge contrast: '+route+' tenant '+tenant+' zoom '+factor);
            }
            await measurePrivateContrast(page,tenant,route,actual,'keyboard-focus');
            samples.push({zoom:actual,geometry:g,focus,screenshot,badgeAudit});
          }
          await page.keyboard.press('Enter');
          await expect(page).toHaveURL(u=>u.pathname===doc.back);
          const [{response:denied,body:deniedBody}]=await Promise.all([
            waitForJsonResponse(page,r=>isApi(r,foreignPath),foreignPath),page.goto(origin+foreignPath)
          ]);
          assert.equal(denied.status(),404,'Foreign document must be concealed: '+route);
          const headers=await denied.request().allHeaders();
          assert.ok(headers.authorization==='Bearer '+jwt && headers['x-empresa-id']===String(tenant),'Foreign request requires own JWT and tenant');
          assert.ok(deniedBody?.data==null,'Foreign document body exposed');
          await expect(page.getByText(doc.error,{exact:true})).toBeVisible();
          await expect(page.getByText(other.number,{exact:true})).toHaveCount(0);
          await expect(productLocator(foreign.productName)).toHaveCount(0);
          await expect(page.getByText(foreign.productName,{exact:true})).toHaveCount(0);
          const deniedZoom=await zoom(2);
          await page.waitForFunction(f=>Math.abs(devicePixelRatio-f)<0.1,2);
          const deniedGeometry=await geometry(page);
          assert.ok(deniedGeometry.scroll<=deniedGeometry.client+2 && Math.abs(deniedGeometry.dpr-2)<0.1,'Denied transaction must reflow: '+route+' '+JSON.stringify(deniedGeometry));
          assert.ok(Math.abs(deniedGeometry.visualScale-1)<0.01 && deniedGeometry.inner*deniedGeometry.dpr<=1600);
          assert.ok(Math.abs(deniedGeometry.inner*2-samples[0].geometry.inner)<=12);
          const deniedFocus=await tabTo(page,target);
          const deniedScreenshot=await capture(page,tenant+'-'+doc.route.slice(1)+'-detalle-200-denied');
          await measurePrivateContrast(page,tenant,route,deniedZoom,'foreign-denied');
          assert.deepEqual(writes,[],'Transaction detail must not mutate API state');
          transactionDetailEvidence.push({tenant,route,samples,keyboardReturn:true,foreignDenied:true,deniedGeometry,deniedFocus,deniedScreenshot,noMutation:true});
          await zoom(1);
        } finally {page.off('request',observe);}
      }
    }
    if (suite === 'V19') {
      // Positive acceptance of the existing read-only sector surface with native browser zoom.
      // No grants, activation, mocked requests or fabricated module data.
      const route = '/extensiones-sectoriales';
      const writes = [];
      const observe = req => {
        const u = new URL(req.url());
        if (['127.0.0.1','localhost'].includes(u.hostname) && u.port === '5005' &&
            ['POST','PUT','PATCH','DELETE'].includes(req.method())) writes.push(req.method());
      };
      page.on('request',observe);
      try {
        const [{response:verified,body}]=await Promise.all([
          waitForJsonResponse(page,r=>isApi(r,'/tenant-context/'+tenant)),page.goto(origin+route)
        ]);
        assert.equal(verified.status(),200);
        assert.ok((await verified.request().allHeaders()).authorization==='Bearer '+jwt,'Signed JWT required for sector membership');
        assert.equal(body?.data?.empresaId,tenant);
        await expect(page).toHaveURL(origin+route);
        const main = page.getByRole('main');
        await expect(main).toHaveCount(1);
        const sector = main.getByRole('region',{name:'Capacidades por rubro'});
        await expect(sector.getByRole('heading',{name:'Capacidades por rubro',level:1})).toBeVisible();
        await expect(sector.getByRole('status')).toContainText('Sin módulos conectados');
        await expect(sector.getByText('No conectado',{exact:true})).toHaveCount(4);
        await expect(sector.locator('form,button,input,select,textarea')).toHaveCount(0);
        const target = sector.getByRole('link',{name:'Volver al panel'});
        const samples = [];
        for (const factor of [1,2]) {
          const actual = await zoom(factor);
          await page.waitForFunction(f=>Math.abs(devicePixelRatio-f)<0.1,factor);
          const g = await geometry(page);
          assert.ok(Math.abs(g.visualScale-1)<0.01 && g.scroll<=g.client+2,'Sector root overflow or pinch zoom');
          assert.ok(g.inner*g.dpr<=1600,'Sector viewport exceeds X11 capture');
          if (factor===2) assert.ok(Math.abs(g.inner*2-samples[0].geometry.inner)<=12,'Sector native reflow missing');
          const focus = await tabTo(page,target);
          assert.ok(focus.focus.outline!=='none' || focus.focus.shadow!=='none','Sector focus indicator missing');
          const screenshot = await capture(page,tenant+'-extensiones-sectoriales-'+factor*100+'-focus');
          await measurePrivateContrast(page,tenant,route,actual,'keyboard-focus');
          samples.push({zoom:actual,geometry:g,focus,screenshot});
        }
        assert.deepEqual(writes,[],'Sector preview must not mutate API state');
        sectorEvidence.push({tenant,route,samples,noMutation:true});
        await zoom(1);
      } finally {page.off('request',observe);}
    }
  } finally {
    await context?.close();
    await rm(root,{recursive:true,force:true});
    await writeFile(join(out,'metrics.json'),JSON.stringify({sha:process.env.GITHUB_SHA,
      scope:'three existing private routes plus V19 provider/classification lists and create forms at native 100/200; classification color accessible name, focus and unsaved synchronization; native unobscured focus; restricted branch route; V19 provider edit with isolated API fixture and readback; classification edit guard denial and isolated API read; projected dynamic configuration; sector preview and purchase/sale paginated read/filter; roles list/create/edit with unsaved form validation; permission matrix read/filter; real product detail positive/foreign denial; two isolated JWT tenants; not complete global UX or WCAG',
      mechanism:'chrome.tabs.setZoom/getZoom and physical X11',evidence,quarantine,
      ...(suite === 'V19' ? {contrastEvidence,clientFormEvidence,providerFormEvidence,classificationFormEvidence,configurationEvidence,sectorEvidence,transactionEvidence,roleEvidence,userEvidence,permissionEvidence,productDetailEvidence,transactionDetailEvidence,routeCoverage} : {})},null,2));
  }
}
assert.equal(evidence.length,2*(3+Object.keys(listCases).length),'Every selected private route for both tenants must pass');
assert.equal(quarantine.length,2,'Branch quarantine must be proved for both tenants');
if (suite === 'V19') {
  assert.equal(clientFormEvidence.length,users.length*2,'Create and edit client forms for both tenants');
  assert.equal(providerFormEvidence.length,users.length,'Provider edit form for both tenants');
  for (const item of providerFormEvidence) {
    assert.equal(item.beforeZoom,1);
    assert.equal(item.afterZoom,2);
    assert.ok(item.keyboard.noMutation && item.persistedUnchanged && item.foreignDenied,'Provider acceptance incomplete');
  }
  assert.equal(classificationFormEvidence.length,users.length,'Classification guard denial for both tenants');
  assert.ok(classificationFormEvidence.every(x=>x.outcome==='DENIED' && x.ownAndForeign && x.detailGets===0));
  assert.equal(configurationEvidence.length,users.length*2,'Both projected configuration routes for both tenants');
  for(const [tenant] of users){
    assert.deepEqual(configurationEvidence.filter(x=>x.tenant===tenant).map(x=>x.route).sort(),['/configuracion','/configuracion/dinamica-v5']);
    assert.equal(configurationEvidence.find(x=>x.tenant===tenant && x.route==='/configuracion')?.legacyDenied,503);
  }
  for(const item of configurationEvidence){
    assert.deepEqual(item.samples.map(x=>x.zoom),[1,2]);
    assert.ok(item.refreshed && item.noMutation);
    for(const sample of item.samples){
      const reloadFocus=item.route==='/configuracion/dinamica-v5' ? sample.reloadFocus : sample.focus;
      assert.ok(reloadFocus?.natural.active && reloadFocus.natural.visiblePoints>0,
        item.route+' reload must remain visible after native Tab at zoom '+sample.zoom);
      assert.ok(item.route!=='/configuracion/dinamica-v5' || sample.reloadScreenshot,
        'Dynamic configuration reload screenshot missing');
    }
  }
  const masters = evidence.filter(item=>Object.hasOwn(listCases,item.route));
  assert.equal(masters.length,users.length*Object.keys(listCases).length,'Both master create forms per tenant');
  for (const item of masters) {
    assert.ok(item.form100 && item.formKeyboard?.noMutation,'Master form native 100/200 evidence missing');
    if (item.route === '/tipo-clientes') {
      assert.ok(item.color100?.restored && item.color100?.noMutation &&
        item.color200?.restored && item.color200?.noMutation,'Color selector evidence incomplete');
    }
  }
  assert.equal(sectorEvidence.length,users.length,'Sector acceptance for both tenants');
  assert.equal(routeCoverage.length,users.length,'Server projected patterns for both tenants');
  for (const item of sectorEvidence) {
    assert.deepEqual(item.samples.map(s=>s.zoom),[1,2]);
    assert.ok(item.noMutation,'Sector must remain read-only');
  }
  assert.equal(transactionEvidence.length,users.length*2,'Both transaction lists for both tenants');
  for (const item of transactionEvidence) {
    assert.deepEqual(item.samples.map(s=>s.zoom),[1,2]);
    assert.ok(item.noMutation && item.negativeSearch && item.restored,'Transaction acceptance incomplete');
  }
  assert.equal(roleEvidence.length,users.length*3,'Three role routes per tenant');
  for (const item of roleEvidence) {
    assert.deepEqual(item.samples.map(s=>s.zoom),[1,2]);
    assert.ok(item.noMutation,'Role acceptance changed API state');
    if(item.route!=='/roles') assert.ok(item.form?.restored && item.form?.noMutation,'Unsaved role form acceptance incomplete');
  }
  assert.equal(userEvidence.length,users.length*3,'Three user routes per tenant');
  for (const item of userEvidence) {
    assert.deepEqual(item.samples.map(s=>s.zoom),[1,2]);
    assert.ok(item.noMutation,'User acceptance changed API state');
    if(item.route==='/usuarios/:id/editar') assert.ok(item.form?.restored && item.form?.noMutation,'Unsaved user form acceptance incomplete');
  }
  for (const [tenant] of users) {
    const roleLabels=contrastEvidence.filter(s=>s.tenant===tenant && s.route==='/usuarios/:id/editar' && s.state==='keyboard-focus');
    assert.deepEqual(roleLabels.map(s=>s.zoom),[1,2],'Read-only role native zoom coverage');
    for (const sample of roleLabels) assert.ok(sample.readonlyUserRoleLabel?.evaluados>0,'Read-only role label evidence required');
  }
  assert.equal(permissionEvidence.length,users.length,'Permission matrix acceptance for both tenants');
  for (const item of permissionEvidence) {
    assert.deepEqual(item.samples.map(s=>s.zoom),[1,2]);
    assert.ok(item.noMutation && item.samples.every(s=>s.positiveFilter && s.negativeFilter && s.restored),
      'Permission matrix read/filter acceptance incomplete');
  }
  assert.equal(productDetailEvidence.length,users.length,'Product detail positive and negative for both tenants');
  for(const item of productDetailEvidence) {
    assert.deepEqual(item.samples.map(s=>s.zoom),[1,2]);
    assert.ok(item.keyboardReturn && item.foreignDenied && item.noMutation && item.deniedScreenshot,'Product detail evidence incomplete');
  }
  assert.equal(transactionDetailEvidence.length,users.length*3,'All three real transaction details per tenant');
  for(const item of transactionDetailEvidence) {
    assert.deepEqual(item.samples.map(s=>s.zoom),[1,2]);
    assert.ok(item.keyboardReturn && item.foreignDenied && item.noMutation && item.deniedScreenshot,'Transaction detail evidence incomplete');
    if(item.route!=='/facturas/:id') for(const sample of item.samples) {
      assert.equal(sample.badgeAudit?.evaluados,1,'Transaction badge evidence missing');
      assert.deepEqual(sample.badgeAudit.fallos,[],'Transaction badge contrast regression');
    }
  }
  // Two additional samples per tenant: required role name after blur at native 100/200.
  const requiredRoleNameZooms = [1,2];
  // Modelo's dependent label adds one independent surface at each native zoom.
  const requiredModelLabelSamples = [[1,'ready-modelo-label'],[2,'keyboard-focus-modelo-label']];
  const expected = users.length * (2 * (3 + Object.keys(listCases).length) + 2 * Object.keys(listCases).length + 33 + 9 + requiredRoleNameZooms.length + requiredModelLabelSamples.length);
  for (const [tenant] of users) {
    const modelLabels = contrastEvidence.filter(s=>s.tenant===tenant && s.route==='/productos' && s.state.endsWith('-modelo-label'));
    assert.deepEqual(modelLabels.map(s=>[s.zoom,s.state]),requiredModelLabelSamples,'Dependent Modelo label native zoom coverage for tenant ' + tenant);
    for (const sample of modelLabels) {
      assert.ok(sample.evaluados>0,'Dependent Modelo label must have measurable text');
      assert.deepEqual(sample.indeterminados,{},'Dependent Modelo label must have no indeterminate text');
      assert.ok(Math.abs(sample.controlPositivo - 21) < 1e-8,'Dependent Modelo label positive control');
      assert.ok(sample.controlNegativo < 4.5,'Dependent Modelo label negative control');
      assert.deepEqual(sample.fallos,[],'Dependent Modelo label contrast must pass');
    }
    const configurationLabels = contrastEvidence.filter(s=>s.tenant===tenant && ['/configuracion','/configuracion/dinamica-v5'].includes(s.route) && s.state==='keyboard-focus');
    assert.equal(configurationLabels.length,4,'Configuration label evidence in both routes and native zooms');
    for (const route of ['/configuracion','/configuracion/dinamica-v5']) {
      const samples = configurationLabels.filter(s=>s.route===route);
      assert.deepEqual(samples.map(s=>s.zoom),[1,2],'Read-only configuration native zoom coverage: '+route);
      for (const sample of samples) {
        assert.equal(sample.readonlyConfigLabels?.length,9,'Nine read-only labels must be audited: '+route);
        if (route === '/configuracion') {
          assert.deepEqual(sample.readonlyTemplateLabels?.map(x=>x.control),['tipoPlantilla','asunto','cuerpo'],'Three read-only template labels must be audited at each native zoom');
        }
      }
    }
    const roleCreate = roleEvidence.find(e=>e.tenant===tenant && e.route==='/roles/nuevo');
    const samples = roleCreate?.form?.invalidNameContrast;
    assert.ok(samples, 'Required role name field contrast missing for tenant ' + tenant);
    assert.deepEqual(samples.map(s=>s.zoom),requiredRoleNameZooms);
    for (const sample of samples) {
      assert.ok(sample.evaluados>0,'Required role name field must have measurable text');
      assert.deepEqual(sample.fallos,[],'Required role name field contrast must pass');
    }
    const required = contrastEvidence.filter(s=>s.tenant===tenant && s.route==='/roles/nuevo' && s.state==='required-name-blur');
    assert.deepEqual(required.map(s=>s.zoom),requiredRoleNameZooms,'Required role name surface contrast coverage for tenant ' + tenant);
  }
  assert.equal(contrastEvidence.length, expected, 'Contrast coverage for both tenants, lists and unsaved forms');
  const keys = new Set(contrastEvidence.map(s => [s.tenant,s.route,s.zoom,s.state].join('|')));
  assert.equal(keys.size, expected, 'No duplicate contrast evidence');
  // Emit all measured failures before the existing fail-closed assertions.
  // The contrast oracle records numeric/structural data, never field values.
  const measuredContrastFailures = contrastEvidence
    .filter(sample => sample.fallos.length > 0)
    .map(({tenant, route, zoom, state, fallos}) => ({tenant, route, zoom, state, fallos}));
  if (measuredContrastFailures.length > 0) {
    console.error('[C1504_CONTRAST_FAILURES]', JSON.stringify(measuredContrastFailures));
  }
  for (const sample of contrastEvidence) {
    const detailCounts = {};
    for (const detail of sample.detalleIndeterminado) {
      detailCounts[detail.razon] = (detailCounts[detail.razon] ?? 0) + 1;
    }
    assert.deepEqual(detailCounts, sample.indeterminados, 'Every indeterminate text must have structural evidence');
    assert.deepEqual(sample.fallos, [], 'Measurable text contrast: tenant ' + sample.tenant + ' ' + sample.route + ' zoom ' + sample.zoom + ' ' + sample.state);
  }
  // Coverage is a comparison against server projection, not a new access decision.
  // Missing patterns remain explicitly untested; denied routes never count as positive.
  // These two routes have only authGuard (verified tenant context), not
  // permisoGuard. Distinguish them without changing authorization or positives.
  const authOnly = ['/extensiones-sectoriales','/perfil'];
  const routesSource = await readFile(new URL('../src/app/app.routes.ts', import.meta.url),'utf8');
  for (const route of authOnly) {
    const declarations = routesSource.split('\n').filter(line => line.includes("path: '" + route.slice(1) + "'"));
    assert.equal(declarations.length, 1, 'Unique auth-only route declaration required');
    assert.match(declarations[0], /canActivate:\s*\[authGuard\]/, 'Recheck auth-only classification against current route contract');
  }
  const matrix = routeCoverage.map(({tenant,projected})=>{
    const passed = new Set(evidence.filter(e=>e.tenant===tenant).flatMap(e=>
      [e.route,...(e.form100 && e.formKeyboard?.noMutation ? [e.route+'/nuevo'] : [])]));
    for (const e of [...clientFormEvidence,...providerFormEvidence,...configurationEvidence,...sectorEvidence,...transactionEvidence,...roleEvidence,...userEvidence,...permissionEvidence,...productDetailEvidence,...transactionDetailEvidence].filter(e=>e.tenant===tenant)) passed.add(e.route);
    return {tenant,projected,positive:[...passed].sort(),
      projectedNotCovered:projected.filter(r=>!passed.has(r)),
      positiveOutsideProjection:[...passed].filter(r=>!projected.includes(r)).sort(),
      positiveAuthOnlyOutsideProjection:[...passed].filter(r=>!projected.includes(r)&&authOnly.includes(r)).sort(),
      unexplainedPositiveOutsideProjection:[...passed].filter(r=>!projected.includes(r)&&!authOnly.includes(r)).sort(),
      denied:[...quarantine,...classificationFormEvidence].filter(e=>e.tenant===tenant).map(e=>e.route)};
  });
  await writeFile(join(out,'route-coverage.json'),JSON.stringify({sha:process.env.GITHUB_SHA,
    scope:'V19 isolated A/B native positive acceptance versus server-projected route patterns; not complete UX certification',
    matrix},null,2));
}
