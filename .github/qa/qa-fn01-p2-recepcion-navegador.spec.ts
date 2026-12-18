import { expect, test, request, type APIResponse, type Locator, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';

type Ident = { id: number; codigo: string };
type Caso = { recepcion: number; detalle: number; producto: number; variante: number; almacen: number;
  tipo: 'serie' | 'lote' | 'ordinaria'; cantidad: number; lotes: Ident[]; series: Ident[] };
type Fixtures = { empresa: number; ajena: Caso; casos: [Caso, Caso, Caso] };
const e = process.env;
if (e.CI !== 'true' || e.GITHUB_REPOSITORY !== 'solqaryn/Solqaryn' || e.GITHUB_REF !== 'refs/heads/qa' ||
    e.PHASE7_API_URL !== 'http://127.0.0.1:5005' || !e.FN01_P2_FIXTURES?.startsWith(e.RUNNER_TEMP + '/'))
  throw new Error('Se exige navegador y API locales de QA.');
const datos = JSON.parse(readFileSync(e.FN01_P2_FIXTURES!, 'utf8')) as Fixtures;
const password = e.PHASE7_ADMIN_PASSWORD;
if (!password || !Number.isSafeInteger(datos.empresa) || datos.empresa <= 0) throw new Error('Fixture incompleto.');

async function login(page: Page) {
  await page.addInitScript(tenant => localStorage.setItem('solqaryn_empresa_solicitada_id', String(tenant)), datos.empresa);
  await page.goto('/login');
  await page.locator('input[formcontrolname="nombreUsuario"]').fill('e2e_admin');
  await page.locator('input[formcontrolname="password"]').fill(password!);
  await page.locator('button[type="submit"]').click();
  await expect(page).toHaveURL(/\/dashboard(?:\?|$)/, { timeout: 30000 });
}
async function ok<T>(r: APIResponse): Promise<T> {
  expect(r.ok()).toBe(true);
  const envelope = await r.json() as { success: boolean; data: T };
  expect(envelope.success).toBe(true);
  return envelope.data;
}
async function readback(c: Caso) {
  const login = await request.newContext({baseURL: 'http://127.0.0.1:5005'});
  try {
    const auth = await ok<{token: string}>(await login.post('/auth/login',
      {data: {nombreUsuario:'e2e_admin',password},maxRedirects:0}));
    const headers = { Authorization: 'Bearer '+auth.token, 'X-Empresa-Id':String(datos.empresa) };
    const kardex = await ok<Array<{ cantidad:number; stockAnterior:number; stockNuevo:number; referenciaId:number;
      causa:string; productoVarianteId:number; almacenId:number }>>(await login.get(
      '/inventario/movimientos?productoId='+c.producto,{headers,maxRedirects:0}));
    expect(kardex.filter(m=>m.referenciaId===c.recepcion && m.causa==='RecepcionCompra')).toEqual([
      expect.objectContaining({ cantidad:c.cantidad, stockAnterior:0, stockNuevo:c.cantidad,
        productoVarianteId:c.variante, almacenId:c.almacen })
    ]);
    if (c.tipo !== 'ordinaria') {
      const partidas=await ok<Array<{recepcionCompraDetalleId:number;fisico:number;reservado:number;disponible:number}>>(
        await login.get(`/trazabilidad-inventario/partidas?productoVarianteId=${c.variante}&almacenId=${c.almacen}`,{headers,maxRedirects:0}));
      const propias=partidas.filter(p=>p.recepcionCompraDetalleId===c.detalle);
      expect(propias.reduce((n,p)=>n+p.fisico,0)).toBe(c.cantidad);
      expect(propias.reduce((n,p)=>n+p.disponible,0)).toBe(c.cantidad);
      expect(propias.every(p=>p.reservado===0)).toBe(true);
    }
  } finally { await login.dispose(); }
}
async function buscar(dialog: Locator, indice:number, label:string, codigo:string) {
  await dialog.getByLabel(label,{exact:true}).nth(indice).fill(codigo);
  await dialog.getByRole('button',{name:'Buscar',exact:true}).nth(indice).click();
}
async function abrir(page:Page, c:Caso) {
  await page.goto('/recepciones-compra/'+c.recepcion);
  await page.getByTestId('confirmar-recepcion').click();
  const dialog=page.getByRole('dialog');
  await expect(dialog).toBeVisible();
  return dialog;
}
function confirmar(dialog:Locator) {return dialog.getByRole('button',{name:'Confirmar',exact:true});}
async function enviar(page:Page, dialog:Locator, c:Caso) {
  const pet=page.waitForRequest(r=>r.method()==='POST' && new URL(r.url()).port==='5005' && r.url().endsWith(`/${c.recepcion}/confirmar`));
  const res=page.waitForResponse(r=>r.request().method()==='POST' && r.url().endsWith(`/${c.recepcion}/confirmar`));
  await confirmar(dialog).click();
  const solicitud=(await pet).postDataJSON();
  expect((await res).ok()).toBe(true);
  await expect(page.getByTestId('anular-recepcion')).toBeVisible();
  return solicitud;
}
test('recepción seriada móvil: identidad obligatoria, ajena rechazada, persistencia real', async ({page})=>{
  const c=datos.casos[0];
  await page.setViewportSize({width:390,height:844});
  await login(page);
  let dialog=await abrir(page,c);
  await expect(confirmar(dialog)).toBeDisabled();
  await buscar(dialog,0,'Número de serie',datos.ajena.series[0].codigo);
  await expect(dialog.getByRole('alert')).toContainText('no está disponible');
  await expect(confirmar(dialog)).toBeDisabled();
  await dialog.getByRole('button',{name:'Cancelar',exact:true}).click();
  await expect(page.getByTestId('confirmar-recepcion')).toBeVisible();

  dialog=await abrir(page,c);
  await buscar(dialog,0,'Número de serie',c.series[0].codigo);
  await expect(dialog.getByRole('status').filter({hasText:c.series[0].codigo})).toBeVisible();
  await dialog.getByRole('button',{name:'Agregar serie'}).click();
  await buscar(dialog,1,'Número de serie',c.series[0].codigo);
  await expect(dialog.getByRole('status').filter({hasText:c.series[0].codigo})).toHaveCount(2);
  await expect(confirmar(dialog)).toBeDisabled();
  await buscar(dialog,1,'Número de serie',c.series[1].codigo);
  await expect(confirmar(dialog)).toBeEnabled();
  expect(await enviar(page,dialog,c)).toEqual({detalles:[{recepcionCompraDetalleId:c.detalle,partidas:
    c.series.map(s=>({loteId:c.lotes[0].id,serieId:s.id,cantidad:1}))}]});
  await page.reload();
  for (const s of c.series) await expect(page.getByRole('list',{name:'Lotes y series de la recepción'})).toContainText(s.codigo);
  await readback(c);
});
test('recepción por lotes escritorio: reparte cantidades y verifica el saldo real', async ({page})=>{
  const c=datos.casos[1];
  await page.setViewportSize({width:1280,height:900});
  await login(page);
  const dialog=await abrir(page,c);
  await dialog.getByRole('button',{name:'Agregar lote'}).click();
  for(let pos=0;pos<2;pos++) {
    await buscar(dialog,pos,'Código de lote',c.lotes[pos].codigo);
    await expect(dialog.getByRole('status').filter({hasText:c.lotes[pos].codigo})).toBeVisible();
    await dialog.getByLabel('Cantidad del lote').nth(pos).fill('2');
  }
  await expect(confirmar(dialog)).toBeEnabled();
  expect(await enviar(page,dialog,c)).toEqual({detalles:[{recepcionCompraDetalleId:c.detalle,
    partidas:c.lotes.map(l=>({loteId:l.id,serieId:null,cantidad:2}))}]});
  await page.reload();
  for (const l of c.lotes) await expect(page.getByRole('list',{name:'Lotes y series de la recepción'})).toContainText(l.codigo);
  await readback(c);
});
test('recepción ordinaria conserva el cuerpo vacío y el movimiento real', async ({page})=>{
  const c=datos.casos[2];
  await login(page);
  const dialog=await abrir(page,c);
  await expect(dialog.getByLabel('Número de serie')).toHaveCount(0);
  await expect(dialog.getByLabel('Código de lote')).toHaveCount(0);
  expect(await enviar(page,dialog,c)).toEqual({});
  await page.reload();
  await expect(page.getByRole('list',{name:'Lotes y series de la recepción'})).toHaveCount(0);
  await readback(c);
});
