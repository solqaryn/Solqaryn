import { test, expect, request as apiRequest } from '@playwright/test';
import { ensureSeedAdminTenantMembershipForCi } from './tenant-bootstrap';

const FRONT='http://127.0.0.1:4200', API='http://127.0.0.1:5005';
if(process.env.CI!=='true'||process.env.GITHUB_REPOSITORY!=='solqaryn/Solqaryn'||
  process.env.GITHUB_REF!=='refs/heads/qa'||process.env.GITHUB_EVENT_NAME!=='push'||
  process.env.GITHUB_RUN_ATTEMPT!=='1'||process.env.E2E_TENANT_ID!=='1'||
  process.env.PLAYWRIGHT_TEST_BASE_URL!==FRONT||process.env.PHASE7_API_URL!==API||
  !/^Server=127\.0\.0\.1;Port=3306;Database=solqaryn_qa_route_audit;User=root;Password=[^;]+;SslMode=Required;$/.test(process.env.ConnectionStrings__DefaultConnection||'')||
  !process.env.PHASE7_ADMIN_USERNAME||!process.env.PHASE7_ADMIN_PASSWORD)
  throw Error('QA_SEGMENTACION_NO_GO: entorno aislado obligatorio');

type Tipo={id:number,nombre:string,activo:boolean};
type Cliente={id:number,nombre:string,tipoClienteId:number,activo:boolean,totalVentas:number,totalVendido:number};
async function data<T>(response:{ok():boolean,status():number,json():Promise<any>}):Promise<T>{
  expect(response.ok(),'HTTP '+response.status()).toBe(true);
  const body=await response.json();
  expect(body.success===true&&body.data!=null,'Envelope').toBe(true);
  return body.data as T;
}
function isApi(url:string,path:string) {
  const u=new URL(url);
  return ['127.0.0.1','localhost'].includes(u.hostname)&&u.port==='5005'&&u.pathname===path;
}
const title='QA-UI-01 lote 02: integración real de clasificaciones y segmentación';

test(title,async({page,context})=>{
  test.setTimeout(150000);
  ensureSeedAdminTenantMembershipForCi('1');
  const credentials={nombreUsuario:process.env.PHASE7_ADMIN_USERNAME!,password:process.env.PHASE7_ADMIN_PASSWORD!};
  const loginApi=await apiRequest.newContext({baseURL:API});
  let token:string;
  try { token=(await data<{token:string}>(await loginApi.post('/auth/login',{data:credentials}))).token; }
  finally {await loginApi.dispose();}
  expect(typeof token==='string'&&token.length>0,'token real').toBe(true);
  const api=await apiRequest.newContext({baseURL:API,extraHTTPHeaders:{Authorization:'Bearer '+token,'X-Empresa-Id':'1'}});
  try {
    const membership=await data<{empresaId:number}>(await api.get('/tenant-context/1'));
    expect(membership.empresaId).toBe(1);
    const prefix='QA2SEG-'+process.env.GITHUB_RUN_ID;
    const createType=(suffix:string,orden:number)=>api.post('/tipo-clientes',{data:{nombre:prefix+' '+suffix,colorHex:'#355C7D',activo:true,orden,esPredeterminado:false}}).then(data<Tipo>);
    const a=await createType('Tipo A',501), b=await createType('Tipo B',502);
    expect(a.id).not.toBe(b.id);
    const createClient=(suffix:string,tipoClienteId:number)=>api.post('/clientes',{data:{nombre:prefix+' '+suffix,tipoClienteId}}).then(data<Cliente>);
    const a1=await createClient('A1',a.id), a2=await createClient('A2',a.id), b1=await createClient('B1',b.id);
    await data<Cliente>(await api.patch('/clientes/'+a2.id+'/desactivar',{data:{}}));
    const expected=[{...a1,activo:true},{...a2,activo:false},{...b1,activo:true}];
    const persisted=async()=>{
      const all=await data<Cliente[]>(await api.get('/clientes'));
      const rows=all.filter(c=>expected.some(x=>x.id===c.id));
      expect(rows.map(c=>c.id).sort()).toEqual(expected.map(c=>c.id).sort());
      for(const client of expected){
        const found=rows.find(c=>c.id===client.id)!;
        expect(found).toMatchObject({id:client.id,nombre:client.nombre,tipoClienteId:client.tipoClienteId,activo:client.activo,totalVentas:0,totalVendido:0});
      }
    };
    await persisted();
    const types=await data<Tipo[]>(await api.get('/tipo-clientes'));
    expect(types.filter(t=>[a.id,b.id].includes(t.id))).toEqual(expect.arrayContaining([expect.objectContaining({id:a.id,nombre:a.nombre,activo:true}),expect.objectContaining({id:b.id,nombre:b.nombre,activo:true})]));

    let writes=0;
    await context.route('**/*',async route=>{
      const r=route.request(),u=new URL(r.url()),method=r.method();
      if(!['localhost','127.0.0.1'].includes(u.hostname)||!['4200','5005'].includes(u.port)){await route.abort();return;}
      if(!['GET','HEAD','OPTIONS'].includes(method)&&!(method==='POST'&&u.port==='5005'&&['/auth/login','/auth/renovar'].includes(u.pathname))){writes++;await route.abort();return;}
      await route.continue();
    });
    await page.goto('/login',{waitUntil:'domcontentloaded'});
    await page.locator('input[autocomplete="username"]').fill(credentials.nombreUsuario);
    await page.locator('input[autocomplete="current-password"]').fill(credentials.password);
    const [response]=await Promise.all([
      page.waitForResponse(r=>isApi(r.url(),'/auth/login')&&r.request().method()==='POST'),
      page.locator('button[type="submit"]').click()
    ]);
    expect(response.status()).toBe(200);
    const tenant=page.locator('#empresa-id');
    await expect(tenant).toBeVisible();
    await tenant.fill('1');
    const [tenantResponse]=await Promise.all([
      page.waitForResponse(r=>isApi(r.url(),'/tenant-context/1')&&r.request().method()==='GET'),
      page.getByRole('button',{name:'Entrar a la empresa',exact:true}).click()
    ]);
    expect((await data<{empresaId:number}>(tenantResponse)).empresaId).toBe(1);
    await page.waitForURL(u=>u.pathname!=='/login');
    await expect(page.locator('nav[aria-label="Navegación principal"]')).toBeAttached();

    async function openClients(){
      const [r]=await Promise.all([page.waitForResponse(r=>isApi(r.url(),'/clientes')&&r.request().method()==='GET'),page.goto('/clientes',{waitUntil:'domcontentloaded'})]);
      expect((await r.request().allHeaders())['x-empresa-id']).toBe('1');
      await data<Cliente[]>(r);
      await expect(page.getByRole('heading',{name:'Segmentación',exact:true})).toBeVisible();
    }
    await openClients();
    const host=page.locator('app-clientes-list'),search=host.getByRole('textbox',{name:'Buscar clientes',exact:true});
    const rows=host.locator('table.app-data-table tbody tr:has(td.actions)');
    const card=(t:Tipo)=>host.getByRole('button',{name:'Filtrar por '+t.nombre,exact:true});
    async function names(expectedNames:string[]){
      await expect(rows).toHaveCount(expectedNames.length);
      await expect.poll(async()=>(await rows.locator('td:first-child').allTextContents()).map(t=>t.trim()).sort()).toEqual([...expectedNames].sort());
    }
    async function metrics(t:Tipo,count:number,active:number){
      await expect(card(t)).toBeVisible();
      await expect(card(t).locator('.segment-value')).toHaveText(count+' cliente'+(count===1?'':'s'));
      await expect(card(t).locator('.segment-meta')).toHaveText(active+' activo'+(active===1?'':'s')+' · 0 ventas');
      await expect(card(t).locator('.segment-sales')).toHaveText(/(?:^|\D)0[.,]00\s*$/);
    }
    async function select(label:string,value:string){
      const control=host.getByRole('combobox',{name:label,exact:true});
      await control.click();
      await page.getByRole('option',{name:value,exact:true}).click();
      await expect(control).toHaveAttribute('aria-expanded','false');
    }
    async function selection(t:Tipo){
      await expect(card(t)).toHaveAttribute('aria-pressed','true');
      await page.waitForURL(u=>u.pathname==='/clientes'&&u.searchParams.get('tipoClienteId')===String(t.id));
    }
    await search.fill(prefix);
    await names([a1.nombre,a2.nombre,b1.nombre]);
    await metrics(a,2,1);await metrics(b,1,1);
    await card(a).click();await selection(a);await names([a1.nombre,a2.nombre]);
    await metrics(a,2,1);await metrics(b,1,1);
    const [download]=await Promise.all([page.waitForEvent('download'),host.getByRole('button',{name:'Exportar CSV',exact:true}).click()]);
    const stream=await download.createReadStream();
    if(!stream)throw Error('CSV no disponible');
    const chunks:Buffer[]=[];for await(const chunk of stream)chunks.push(Buffer.isBuffer(chunk)?chunk:Buffer.from(chunk));
    const csv=Buffer.concat(chunks).toString('utf8').replace(/^\uFEFF/,'');
    const lines=csv.split('\r\n').filter(Boolean);
    expect(lines.length).toBe(3);
    expect(csv).toContain(a1.nombre);expect(csv).toContain(a2.nombre);expect(csv).toContain(a.nombre);expect(csv).not.toContain(b1.nombre);
    await select('Clasificación',b.nombre);await selection(b);await names([b1.nombre]);
    await select('Estado','Inactivos');await names([]);await expect(host.locator('td.empty')).toBeVisible();
    await metrics(a,1,0);await metrics(b,0,0);
    await card(a).click();await selection(a);await names([a2.nombre]);
    await page.waitForURL(u=>u.searchParams.get('search')===prefix&&u.searchParams.get('estado')==='inactivos'&&u.searchParams.get('tipoClienteId')===String(a.id));
    await page.goto('/dashboard',{waitUntil:'domcontentloaded'});
    await openClients();
    await selection(a);await expect(search).toHaveValue(prefix);await names([a2.nombre]);
    await metrics(a,1,0);await metrics(b,0,0);
    await host.getByRole('button',{name:'Quitar segmento',exact:true}).click();
    await page.waitForURL(u=>!u.searchParams.has('tipoClienteId'));
    await names([a2.nombre]);
    await host.getByRole('button',{name:'Limpiar filtros',exact:true}).click();
    await expect(search).toHaveValue('');
    await search.fill(prefix);
    await names([a1.nombre,a2.nombre,b1.nombre]);
    await metrics(a,2,1);await metrics(b,1,1);
    console.log('QA_LOTE02_SEGMENTACION_FUNCTIONAL=PASS tipos=2 clientes=3 filtros=PASS metricas=PASS navegacion=PASS csv=PASS');
    await expect(page.locator('.cdk-overlay-pane .mat-mdc-select-panel')).toHaveCount(0);
    await page.evaluate(async()=>{await document.fonts.ready;});
    // This scenario blocks external resources. The three shell icons must
    // render as SVG without fallback ligature text or a font dependency.
    const logout=page.getByRole('button',{name:'Cerrar sesión',exact:true});
    await expect(logout).toBeVisible();
    await expect(logout.locator('svg.shell-icon')).toHaveCount(1);
    await expect(logout).toHaveText('');
    await expect(page.locator('#menu-toggle svg.shell-icon')).toHaveCount(1);
    await expect(page.locator('#main-sidebar .cerrar-sidebar svg.shell-icon')).toHaveCount(1);
    await expect(page.locator('.shell-icon-button .material-icons')).toHaveCount(0);
    const widths=[390,1280,320,360,375,412,414,430,480,768,1024,1440,1920,2048,2400,2560];
    async function diagnostics(){
      return page.evaluate(()=>{
        const viewport=document.documentElement.clientWidth;
        const scroll=Math.max(document.documentElement.scrollWidth,document.body.scrollWidth);
        // Exclude descendants of the intentional table scroll, not its shell.
        // No names, labels, values, IDs or other business data in diagnostics.
        const categories=['segmentacion-section','segmentacion-heading','segment-grid','segment-card','segment-title','segment-value','segment-meta','segment-sales','header-row','header-actions','product-toolbar','card','table-scroll','mat-mdc-text-field-wrapper','mat-mdc-form-field-flex','mat-mdc-form-field-infix','mat-mdc-select-trigger','mat-mdc-select-value','mat-mdc-paginator-container','mat-mdc-paginator-range-actions','mat-mdc-paginator-page-size','mat-mdc-paginator-range-label','mat-mdc-paginator-touch-target','cdk-overlay-pane','cdk-overlay-connected-position-bounding-box','content','topbar','sidebar'];
        const candidates=Array.from(document.querySelectorAll('body *')).filter(el=>{
          if(el.closest('.table-scroll')&&!el.classList.contains('table-scroll'))return false;
          const s=getComputedStyle(el);
          return s.visibility==='visible'&&s.display!=='none';
        }).map(el=>{
          const rect=el.getBoundingClientRect();
          return {kind:categories.find(c=>el.classList.contains(c))||el.tagName.toLowerCase(),
            right:Math.round(rect.right+window.scrollX),left:Math.round(rect.left+window.scrollX),
            width:Math.round(rect.width),scroll:el.scrollWidth,client:el.clientWidth};
        }).filter(el=>el.right>viewport+2||el.left < -2).sort((a,b)=>b.right-a.right).slice(0,12);
        return {viewport,scroll,overflow:scroll-viewport,candidates};
      });
    }
    for(const width of widths){
      await page.setViewportSize({width,height:900});
      await expect.poll(()=>page.evaluate(()=>window.innerWidth)).toBe(width);
      await page.evaluate(()=>new Promise<void>(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve()))));
      await expect(card(a)).toBeVisible();await expect(card(b)).toBeVisible();
      try {
        await expect.poll(()=>page.evaluate(()=>Math.max(document.documentElement.scrollWidth,document.body.scrollWidth)-document.documentElement.clientWidth)).toBeLessThanOrEqual(2);
        await expect(logout.locator('svg.shell-icon')).toBeVisible();
        await expect(logout.locator('svg.shell-icon')).toHaveCSS('width','24px');
        await expect(logout.locator('svg.shell-icon')).toHaveCSS('height','24px');
        if(width<=900){
          const menu=page.locator('#menu-toggle');
          await expect(menu).toBeVisible();
          await expect(menu.locator('svg.shell-icon')).toHaveCSS('width','24px');
          await expect(menu).toHaveText('');
        }
        await expect.poll(()=>host.locator('.segment-card').evaluateAll(cards=>Math.max(0,...cards.map(el=>el.scrollWidth-el.clientWidth)))).toBeLessThanOrEqual(2);
        await expect.poll(()=>host.locator('.table-scroll').evaluate(el=>{
          const r=el.getBoundingClientRect();
          return r.left+window.scrollX>=-2&&r.right+window.scrollX<=document.documentElement.clientWidth+2;
        })).toBe(true);
        await expect.poll(()=>host.locator('mat-paginator .mat-mdc-paginator-range-actions button').evaluateAll(buttons=>
          buttons.length>0&&buttons.every(el=>{const r=el.getBoundingClientRect();return r.width>=44&&r.height>=44;}))).toBe(true);
      } catch(error){
        console.log('QA_LOTE02_SEGMENTACION_GEOMETRY_FAIL width='+width+' '+JSON.stringify(await diagnostics()));
        throw error;
      }
      console.log('QA_LOTE02_SEGMENTACION_WIDTH=PASS width='+width);
    }
    await persisted();
    expect(writes).toBe(0);
    console.log('QA_LOTE02_SHELL_ICONS=PASS widths=16 no_font_dependency=YES');
    console.log('QA_LOTE02_SEGMENTACION=PASS tipos=2 clientes=3 filtros=PASS metricas=PASS navegacion=PASS csv=PASS widths=16 browser_writes=0');
  } finally {await api.dispose();}
});
