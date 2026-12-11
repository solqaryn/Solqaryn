import { createRequire } from 'node:module';
import { resolve, join } from 'node:path';
import { readFileSync, writeFileSync } from 'node:fs';
import { bind } from '../qa-ui01-equivalence/browser.mjs';

const frontend=resolve('frontend');
const require=createRequire(resolve(frontend,'package.json'));
const {chromium}=require('playwright');
const {expect:baseExpect}=require('@playwright/test');
const expect=baseExpect.configure({timeout:30000});
const origin='https://solqarynqa-nu.vercel.app';
const routes=[
  {route:'/plan-cuentas',api:'/cuentas-contables',host:'app-plan-cuentas',region:'Tabla de cuentas contables',empty:'No hay cuentas contables registradas.',tree:true},
  {route:'/periodos-contables',api:'/api/periodos-contables',host:'app-periodos-contables',region:'Tabla de períodos contables',empty:'No se encontraron períodos',total:'totalCount'},
  {route:'/asientos-contables',api:'/asientos-contables',host:'app-asientos-contables',region:'Tabla de asientos contables',empty:'No hay asientos contables que coincidan con los filtros.',total:'total'},
  {route:'/centros-costo',api:'/centros-costo',host:'app-centros-costo',region:'Tabla de centros de costo',empty:'Sin centros de costo',total:'total'}
];
let stage='scope';
function check(ok,label){if(!ok)throw Error('QA_ASSERT:'+label);}
function views(){
  const text=readFileSync(resolve(frontend,'src/app/testing/qa-responsive-catalog.ts'),'utf8').split('export const RESPONSIVE_VIEWPORTS = [')[1].split('] as const;')[0];
  const result=[...text.matchAll(/width:[ ]*([0-9]+),[ ]*height:[ ]*([0-9]+)/g)].map(m=>({width:Number(m[1]),height:Number(m[2])}));
  check(result.map(v=>v.width).join(',')==='320,360,375,390,412,414,430,480,768,1024,1280,1440,1920,2048,2400,2560','official viewports');
  return result;
}
function match(endpoint){return u=>u.origin===origin&&u.pathname==='/api'+endpoint;}
function read(page,endpoint){const f=match(endpoint);return page.waitForResponse(r=>r.request().method()==='GET'&&f(new URL(r.url())),{timeout:45000});}
async function data(r,cfg){
  const headers=await r.request().allHeaders();
  check(r.status()===200&&headers.authorization?.startsWith('Bearer ')&&headers['x-empresa-id']===String(cfg.tenant)&&r.headers()['x-solqaryn-environment']==='QA','authorized QA response');
  const body=await r.json();check(body.success===true&&body.data!=null,'response envelope');return body.data;
}
async function go(page,route){await page.goto(origin+route,{waitUntil:'domcontentloaded'});check(new URL(page.url()).origin===origin,'QA origin');}
async function main(){
  check(process.env.GITHUB_WORKFLOW==='QA - Contabilidad V11 interfaces pobladas'&&process.env.GITHUB_EVENT_NAME==='push','exact QA caller');
  const user=process.env.QA_LIVE_USERNAME,password=process.env.QA_LIVE_PASSWORD,raw=process.env.QA_LIVE_TENANT;
  check(user&&password&&/^[1-9][0-9]{0,14}$/.test(raw??'')&&Number.isSafeInteger(Number(raw)),'configured QA account');
  const cfg=bind('live',Number(raw));
  const browser=await chromium.launch({headless:true});let ctx;
  try{
    ctx=await browser.newContext({viewport:{width:1280,height:900},acceptDownloads:false,serviceWorkers:'block'});
    let writes=0;
    await ctx.route('**/*',async r=>{
      const req=r.request(),u=new URL(req.url()),method=req.method();
      if(['GET','HEAD','OPTIONS'].includes(method)||(u.origin===origin&&method==='POST'&&['/api/auth/login','/api/auth/renovar'].includes(u.pathname)))return r.continue();
      writes++;return r.abort();
    });
    const page=await ctx.newPage();page.setDefaultTimeout(30000);page.setDefaultNavigationTimeout(45000);
    stage='anonymous';
    let anonymousReads=0;
    const observer=r=>{const u=new URL(r.url());if(r.method()==='GET'&&u.origin===origin&&routes.some(c=>u.pathname==='/api'+c.api||u.pathname.startsWith('/api'+c.api+'/')))anonymousReads++;};
    page.on('request',observer);
    for(const {route} of routes){
      await go(page,route);
      await page.waitForURL(u=>u.origin===origin&&u.pathname==='/login');
    }
    page.off('request',observer);check(anonymousReads===0,'no anonymous accounting read');
    stage='login';
    await go(page,'/login');
    const form=page.locator('app-login form[aria-labelledby="login-title"]');
    const username=form.locator('input[autocomplete="username"]');
    const passwordInput=form.locator('input[autocomplete="current-password"]');
    const submit=form.locator('button[type="submit"]');
    await expect(form).toBeVisible();
    await username.fill(user);await passwordInput.fill(password);await expect(submit).toBeEnabled();
    const authReply=page.waitForResponse(r=>r.request().method()==='POST'&&match('/auth/login')(new URL(r.url())),{timeout:90000});
    await submit.click();
    const auth=await authReply;
    check(auth.status()===200&&auth.headers()['x-solqaryn-environment']==='QA','QA login response');
    const authBody=await auth.json();
    check(authBody?.success===true&&typeof authBody.data?.token==='string'&&authBody.data.token.length>0&&
      authBody.data.nombreUsuario?.toLocaleLowerCase()===user.trim().toLocaleLowerCase(),'designated account');
    stage='membership';
    const tenantInput=page.locator('#empresa-id');
    const tenantButton=page.getByRole('button',{name:'Entrar a la empresa',exact:true});
    await expect(tenantInput).toBeVisible({timeout:45000});
    await tenantInput.fill(raw);await expect(tenantButton).toBeEnabled();
    const membershipReply=read(page,'/tenant-context/'+cfg.tenant);
    const grantsReply=read(page,'/permisos/mis-permisos/empresa/'+cfg.tenant);
    await tenantButton.click();
    const membership=await membershipReply;
    check(membership.status()===200&&membership.headers()['x-solqaryn-environment']==='QA'&&
      (await membership.request().allHeaders()).authorization?.startsWith('Bearer '),'verified membership response');
    const member=await membership.json();
    check(member?.success===true&&String(member.data?.empresaId)===raw,'verified tenant identity');
    const grants=await data(await grantsReply,cfg);
    check(typeof grants.esAdministrador==='boolean'&&Array.isArray(grants.permisos)&&(grants.esAdministrador||['Finanzas:Ver','Configuracion:Ver'].every(p=>grants.permisos.includes(p))),'accounting read grants');
    await page.waitForURL(u=>u.origin===origin&&u.pathname!=='/login');
    await expect(page.locator('nav[aria-label="Navegación principal"]')).toBeAttached();
    await expect.poll(()=>page.evaluate(({tenant,user})=>
      localStorage.getItem('solqaryn_empresa_solicitada_id')===tenant&&
      localStorage.getItem('solqaryn_user')?.toLocaleLowerCase()===user.trim().toLocaleLowerCase(),{tenant:raw,user})).toBe(true);
    const results=[];
    function normalize(c,value){
      const rows=[];
      if(c.tree){
        check(Array.isArray(value),'account tree array');
        function walk(nodes,parent){
          for(const item of nodes){
            check(item&&Array.isArray(item.subcuentas)&&(item.cuentaPadreId??null)===parent,'account hierarchy');
            rows.push(item);
            walk(item.subcuentas,item.id);
          }
        }
        walk(value,null);
      }else{
        check(Array.isArray(value?.items)&&Number.isSafeInteger(value[c.total])&&value[c.total]>=value.items.length,'paged accounting response');
        rows.push(...value.items);
      }
      check(rows.every(x=>x&&Number.isSafeInteger(x.id)&&x.id>0)&&new Set(rows.map(x=>x.id)).size===rows.length,'accounting row identities');
      return rows;
    }

    // Records are synthetic, browser-only; no fixture is sent to a server.
    // A real authenticated GET precedes each fixture and is checked independently.
    const date='2091-01-01T00:00:00Z';
    const account=(id,codigo,nombre)=>({id,codigo,nombre,descripcion:'Registro sintetico QA',tipo:1,cuentaPadreId:null,aceptaMovimientos:true,activa:true,esRaiz:true,subcuentas:[]});
    const accounts=[account(910001,'QA20-A','Cuenta sintetica QA A'),account(910002,'QA20-B','Cuenta sintetica QA B')];
    const period={id:910003,fechaInicio:date,fechaFin:'2091-01-31T23:59:59Z',estado:1,cerradoEnUtc:null};
    const entry={id:910004,numero:'QA20-AS',fecha:date,concepto:'Asiento sintetico QA',totalDebe:15.25,totalHaber:15.25,detalles:[
      {id:910005,cuentaContableId:910001,cuentaCodigo:'QA20-A',cuentaNombre:'Cuenta sintetica QA A',debe:15.25,haber:0,referencia:'QA debe'},
      {id:910006,cuentaContableId:910002,cuentaCodigo:'QA20-B',cuentaNombre:'Cuenta sintetica QA B',debe:0,haber:15.25,referencia:'QA haber'}]};
    const center={id:910007,codigo:'QA20-CC',nombre:'Centro sintetico QA',descripcion:'Registro sintetico QA',tipo:3,sucursalId:null,sucursalCodigo:null,sucursalNombre:null,activo:true,eliminado:false,fechaCreacion:date,fechaActualizacion:date};
    const fixtures={'/plan-cuentas':accounts,'/periodos-contables':[period],'/asientos-contables':[entry],'/centros-costo':[center]};
    async function geometry(){
      await expect.poll(()=>page.evaluate(()=>Math.max(document.documentElement.scrollWidth,document.body.scrollWidth)-document.documentElement.clientWidth)).toBeLessThanOrEqual(2);
    }
    async function dialogGeometry(dialog){
      await expect(dialog).toBeVisible();
      await expect.poll(async()=>dialog.evaluate(el=>{
        const r=el.getBoundingClientRect();
        return r.width>0&&r.height>0&&r.left>=-2&&r.right<=innerWidth+2&&r.top>=-2&&r.bottom<=innerHeight+2;
      })).toBe(true);
      await geometry();
    }
    async function populate(route, value){
      if(route.request().method()!=='GET')return route.fallback();
      const h=await route.request().allHeaders();
      check(h.authorization?.startsWith('Bearer ')&&h['x-empresa-id']===raw,'authenticated synthetic request');
      return route.fulfill({status:200,json:{success:true,data:value,message:'QA synthetic browser fixture',errors:[]}});
    }
    async function detailDialog(button, expectedText){
      await expect(button).toBeEnabled();
      await button.click();
      const d=page.locator('app-consulta-registro-dialog');
      await expect(d).toBeVisible();
      await expect(d).toContainText(expectedText);
      await dialogGeometry(page.locator('mat-dialog-container').filter({has:d}));
      await d.getByRole('button',{name:'Cerrar',exact:true}).click();
      await expect(d).toHaveCount(0);
      await expect(button).toBeEnabled();
      await expect(button).toBeFocused();
    }
    async function confirmCancel(button,title){
      await expect(button).toBeEnabled();
      await button.click();
      const d=page.locator('app-alert-dialog');
      await expect(d).toBeVisible();
      await expect(d.getByRole('heading',{name:title,exact:true})).toBeVisible();
      await dialogGeometry(page.locator('mat-dialog-container').filter({has:d}));
      await d.getByRole('button',{name:'Cancelar',exact:true}).click();
      await expect(d).toHaveCount(0);
      await expect(button).toBeEnabled();
    }
    async function exercise(c,host,table){
      const prefix=stage;
      const phase=name=>{stage=prefix+' '+name;};
      if(c.route==='/plan-cuentas'){
        await detailDialog(table.getByRole('button',{name:'Ver cuenta '+accounts[0].nombre,exact:true}),accounts[0].codigo);
        const edit=table.getByRole('button',{name:'Editar '+accounts[0].nombre,exact:true});
        await edit.click();
        const f=host.locator('section.form-card');
        await expect(f.getByRole('heading',{name:'Editar cuenta'})).toBeVisible();
        await expect(f.locator('input[formcontrolname="codigo"]')).toHaveValue(accounts[0].codigo);
        await expect(f.locator('input[formcontrolname="nombre"]')).toHaveValue(accounts[0].nombre);
        await f.getByRole('button',{name:'Cancelar',exact:true}).click();
        await expect(f).toHaveCount(0);
        await expect(edit).toBeEnabled();
      }else if(c.route==='/periodos-contables'){
        await detailDialog(table.getByRole('button',{name:'Ver período '+period.id,exact:true}),'Período contable #'+period.id);
        await confirmCancel(table.getByRole('button',{name:'Cerrar',exact:true}),'Cerrar período contable');
        const create=host.getByRole('button',{name:/Nuevo período/});
        await create.click();
        const f=host.getByRole('form',{name:'Crear período contable'});
        await expect(f).toBeVisible();
        await expect(f.getByRole('button',{name:'Guardar',exact:true})).toBeDisabled();
        await create.click();
        await expect(f).toHaveCount(0);
      }else if(c.route==='/asientos-contables'){
        phase('open detail');
        await table.getByTitle('Ver Detalles',{exact:true}).click();
        const detail=host.getByRole('region',{name:'Detalle de asiento contable',exact:true});
        await expect(detail).toBeVisible();
        phase('detail rows');
        await expect(detail).toContainText('QA20-A');
        await expect(detail).toContainText('QA20-B');
        await expect(detail).toContainText('QA debe');
        await expect(detail).toContainText('QA haber');
        phase('detail totals');
        const footer=detail.locator('tfoot tr td');
        await expect(footer).toHaveCount(4);
        await expect(footer.nth(0)).toContainText('Totales');
        await expect(footer.nth(2)).toHaveText(/15[.,]25/);
        await expect(footer.nth(3)).toHaveText(/15[.,]25/);
        phase('detail geometry');
        await geometry();
        phase('return from detail');
        await host.getByRole('button',{name:'Volver',exact:true}).click();
        await expect(detail).toHaveCount(0);
        await expect(table).toBeVisible();
        phase('open entry form');
        await host.getByRole('button',{name:/Nuevo Asiento/}).click();
        await expect(host.getByRole('heading',{name:'Crear Asiento Contable',exact:true})).toBeVisible();
        phase('entry form fields');
        await expect(host.locator('mat-select[formcontrolname="cuentaContableId"]')).toHaveCount(2);
        await expect(host.getByRole('button',{name:'Guardar Asiento',exact:true})).toBeDisabled();
        phase('entry form geometry');
        await geometry();
        phase('cancel entry form');
        await host.getByRole('button',{name:'Cancelar',exact:true}).click();
        await expect(host.getByRole('heading',{name:'Crear Asiento Contable',exact:true})).toHaveCount(0);
      }else{
        await detailDialog(table.getByRole('button',{name:'Ver '+center.nombre,exact:true}),center.codigo);
        const edit=table.getByRole('button',{name:'Editar '+center.nombre,exact:true});
        await edit.click();
        const f=host.getByRole('form',{name:'Formulario de centro de costo'});
        await expect(f).toBeVisible();
        await expect(f.locator('input[formcontrolname="codigo"]')).toHaveValue(center.codigo);
        await expect(f.locator('input[formcontrolname="nombre"]')).toHaveValue(center.nombre);
        await f.getByRole('button',{name:'Cancelar',exact:true}).click();
        await expect(f).toHaveCount(0);
        await expect(edit).toBeEnabled();
        await confirmCancel(table.getByRole('button',{name:'Eliminar '+center.nombre,exact:true}),'Eliminar centro de costo');
      }
      phase('restored list');
      await expect(table).toBeVisible();
      await geometry();
    }
    for(const c of routes){
      stage=c.route+' real read';
      await page.setViewportSize({width:1280,height:900});
      const host=page.locator(c.host),table=host.getByRole('region',{name:c.region,exact:true});
      const [actual]=await Promise.all([read(page,c.api),go(page,c.route)]);
      const real=await data(actual,cfg);
      const rows=normalize(c,real);
      if(rows.length)await expect(table).toBeVisible();
      else await expect(host.getByText(c.empty,{exact:true})).toBeVisible();
      const fixture=fixtures[c.route];
      let value=fixture;
      if(!c.tree){
        value={...real,items:fixture,[c.total]:fixture.length};
        if(c.route==='/periodos-contables'){value.page=1;value.totalPages=1;}
        else value.pagina=1;
      }
      const endpoint=match(c.api),accountsEndpoint=match('/cuentas-contables');
      let delivered=0;
      const handler=async route=>{if(route.request().method()!=='GET')return route.fallback();delivered++;return populate(route,value);};
      const accountsHandler=route=>populate(route,accounts);
      await page.route(endpoint,handler);
      if(c.route==='/asientos-contables')await page.route(accountsEndpoint,accountsHandler);
      try{
        stage=c.route+' synthetic populated list';
        await go(page,c.route);
        await expect(table).toBeVisible();
        await expect(table.getByRole('row')).toHaveCount(fixture.length+1);
        check(delivered>0,'fixture delivered');
        const widths=[];
        for(const v of views()){
          await page.setViewportSize(v);
          await expect(table).toBeVisible();
          await geometry();
          widths.push(v.width);
        }
        for(const width of [320,768,1280]){
          const v=views().find(x=>x.width===width);
          await page.setViewportSize(v);
          stage=c.route+' interactions '+width;
          await exercise(c,host,table);
        }
        results.push({route:c.route,realRead:'PASS',realPopulated:rows.length>0,fixture:'BROWSER_ONLY',populatedUi:'PASS',interactions:'PASS',widths,interactionWidths:[320,768,1280]});
        console.log('QA_LOTE20_UI_FIXTURE=PASS route='+c.route+' widths=16 interactions=3 realPopulated='+String(rows.length>0));
      }finally{
        await page.unroute(endpoint,handler);
        if(c.route==='/asientos-contables')await page.unroute(accountsEndpoint,accountsHandler);
      }
      stage=c.route+' real read restored';
      const [restored]=await Promise.all([read(page,c.api),go(page,c.route)]);
      const restoredRows=normalize(c,await data(restored,cfg));
      if(restoredRows.length)await expect(table).toBeVisible();
      else await expect(host.getByText(c.empty,{exact:true})).toBeVisible();
    }
    check(writes===0,'no attempted business mutations');
    writeFileSync(join(process.env.RUNNER_TEMP,'qa-lote20-interfaces.json'),JSON.stringify({sha:process.env.GITHUB_SHA,environment:'QA',anonymousRoutes:4,businessWrites:0,routes:results},null,2)+'\n',{encoding:'utf8',mode:0o600});
    console.log('QA_LOTE20_UI_FIXTURE=PASS routes=4 widths=64 interactionWidths=12 writes=0');
  }finally{if(ctx)await ctx.close();await browser.close();}
}
main().catch(error=>{console.error('QA_LOTE20_UI_FIXTURE=FAIL stage='+stage+' kind='+(error?.name==='TimeoutError'?'TIMEOUT':'ASSERTION_OR_ERROR'));process.exitCode=1;});
