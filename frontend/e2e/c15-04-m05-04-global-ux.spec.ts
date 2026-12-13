import { expect, test, type Page } from '@playwright/test';
import { writeFile } from 'node:fs/promises';
import { auditCssTextContrast } from './css-text-contrast';
// C15-04.M05.04: A1 R2 INCREMENTAL en navegador real, sesión HTTP simulada.
// No certifica WCAG global ni JWT/RBAC/tenant backend.
const widths=[320,375,768,1280];
const headers={'Access-Control-Allow-Origin':'http://127.0.0.1:4200','Access-Control-Allow-Headers':'Authorization, Content-Type, X-Empresa-Id','Access-Control-Allow-Methods':'GET, OPTIONS'};
async function auth(page:Page,status=200){
  await page.addInitScript(()=>{
    localStorage.setItem('solqaryn_token','c1504m0504-no-jwt');
    localStorage.setItem('solqaryn_expira_en','2099-01-01T00:00:00Z');
  });
  await page.route(/\/plataforma\/sesion(?:\?|$)/,async r=>{
    if(r.request().method()==='OPTIONS'){await r.fulfill({status:204,headers});return;}
    await r.fulfill({status,headers,contentType:'application/json',body:JSON.stringify({
      success:status===200,
      data:status===200?{nombreUsuario:'QA simulado',rolNombre:'Plataforma',ambito:'Plataforma',esAdministrador:true}:null,
      message:status===200?'':'PRIVATE_ERROR_DO_NOT_RENDER'
    })});
  });
}
async function noOverflow(page:Page){
  const x=await page.evaluate(()=>({a:document.documentElement.scrollWidth,b:window.innerWidth}));
  if(x.a>x.b+1){
    // Diagnostico causal sin texto, credenciales ni atributos de usuarios.
    const offenders=await page.evaluate(()=>Array.from(document.querySelectorAll<HTMLElement>('body *'))
      .map(el=>{
        const rect=el.getBoundingClientRect();
        return {tag:el.tagName.toLowerCase(),css:typeof el.className==='string'?el.className.slice(0,96):'',
          left:Math.round(rect.left),right:Math.round(rect.right),
          scrollWidth:el.scrollWidth,clientWidth:el.clientWidth,
          whiteSpace:getComputedStyle(el).whiteSpace};
      })
      .filter(el=>el.right>window.innerWidth+1||el.left< -1)
      .sort((a,b)=>b.right-a.right).slice(0,14));
    console.log('[C15-04.M05.04 A095_OVERFLOW_CAUSAL_DIAGNOSTIC]',JSON.stringify({viewport:x.b,scrollWidth:x.a,offenders}));
  }
  expect(x.a).toBeLessThanOrEqual(x.b+1);
}
test.describe('C15-04.M05.04 UX real, incremento no global',()=>{
  test.describe.configure({retries:0});

  // Local receipts are UX snapshots, not payment/order authority or a backend fixture.
  test('pedido publico: historial entre referencias y ausencia de recibo obsoleto', async ({page}) => {
    const refs = ['CIREF_A_123', 'CIREF_B_456', 'CIREF_MISSING_789'] as const;
    await page.addInitScript(([a,b]) => {
      for (const [referencia,nombre] of [[a,'Articulo CI A'],[b,'Articulo CI B']]) {
        sessionStorage.setItem('storefront:pedido:v1:' + referencia, JSON.stringify({
          referencia, estado:'demo', creadoUtc:new Date().toISOString(),
          expiraUtc:new Date(Date.now()+600000).toISOString(), total:25, moneda:'HNL',
          lineas:[{productoId:1,modeloId:null,nombre,unidades:1,stockDisponible:1,precioUnitario:25,total:25}]
        }));
      }
    }, refs);
    const writes:string[]=[];
    page.on('request',r=>{if(!['GET','HEAD','OPTIONS'].includes(r.method()))writes.push(r.method());});
    await page.setViewportSize({width:320,height:800});
    await page.goto('/tienda/pedido/'+refs[0],{waitUntil:'domcontentloaded'});
    const pedido=page.locator('#pedido-principal');
    await expect(pedido.getByText(refs[0],{exact:true})).toBeVisible();
    await expect(pedido.getByText('Articulo CI A',{exact:true})).toBeVisible();
    await noOverflow(page);

    // Popstate reuses the Angular route instance without reloading sessionStorage.
    for(const ref of refs.slice(1)){
      await page.evaluate(ref=>{
        const original=location.pathname+location.search+location.hash;
        const state=history.state;
        history.replaceState({...state,navigationId:0},'', '/tienda/pedido/'+ref);
        history.pushState(state,'',original);
      },ref);
      await page.goBack();
      await expect(page).toHaveURL(new RegExp('/tienda/pedido/'+ref+'$'));
      await expect(pedido.getByText(refs[0],{exact:true})).toHaveCount(0);
      await expect(pedido.getByText('Articulo CI A',{exact:true})).toHaveCount(0);
      if(ref===refs[1]){
        await expect(pedido.getByText(ref,{exact:true})).toBeVisible();
        await expect(pedido.getByText('Articulo CI B',{exact:true})).toBeVisible();
      } else {
        await expect(pedido.getByRole('heading',{name:'No encontramos una confirmación vigente en esta sesión'})).toBeVisible();
        await expect(pedido.getByText('Articulo CI B',{exact:true})).toHaveCount(0);
      }
      await noOverflow(page);
      await page.goForward();
      await expect(page).toHaveURL(new RegExp('/tienda/pedido/'+refs[0]+'$'));
      await expect(pedido.getByText(refs[0],{exact:true})).toBeVisible();
      await expect(pedido.getByText('Articulo CI A',{exact:true})).toBeVisible();
      await expect(pedido.getByText('Articulo CI B',{exact:true})).toHaveCount(0);
    }
    expect(writes).toEqual([]);
  });

  // Router reuse: same route configuration, different public store key.
  // Synthetic HTTP responses exercise Angular/browser state only, not server HMAC or grants.
  test('vinculacion publica: historial A/B denegada y vuelta a A sin identidad obsoleta', async ({page}) => {
    const requests: string[] = [];
    let releaseB!: () => void;
    const pendingB = new Promise<void>(resolve => { releaseB = resolve; });
    const cors = {'Access-Control-Allow-Origin':'http://127.0.0.1:4200',
      'Access-Control-Allow-Headers':'Cache-Control, Authorization, Content-Type, X-Empresa-Id',
      'Access-Control-Allow-Methods':'GET, OPTIONS'};
    await page.route(/\/tiendas\/(ci-tienda-a|ci-tienda-b)\/tienda\/(binding|configuracion)(?:\?|$)/, async route => {
      if (route.request().method() === 'OPTIONS') {
        await route.fulfill({status:204,headers:cors});
        return;
      }
      const match = new URL(route.request().url()).pathname.match(/\/tiendas\/(ci-tienda-a|ci-tienda-b)\/tienda\/(binding|configuracion)$/)!;
      const [,key,operation] = match;
      expect(route.request().method()).toBe('GET');
      requests.push(key+'/'+operation);
      if (key === 'ci-tienda-b' && operation === 'binding') {
        await pendingB;
        await route.fulfill({status:403,headers:cors,contentType:'application/json',body:JSON.stringify({success:false,data:null})});
        return;
      }
      const data = operation === 'binding' ? {empresaId:901,verificada:true}
        : {nombreComercial:key === 'ci-tienda-a' ? 'Tienda A CI' : 'Tienda B CI',moneda:'HNL'};
      await route.fulfill({status:200,headers:cors,contentType:'application/json',body:JSON.stringify({success:true,data})});
    });
    await page.setViewportSize({width:320,height:800});
    await page.goto('/tiendas/ci-tienda-a',{waitUntil:'domcontentloaded'});
    const entry=page.locator('app-tienda-vinculacion');
    await expect(entry.getByRole('heading',{level:1,name:'Tienda A CI'})).toBeVisible();
    await expect(entry.getByRole('status')).toContainText('Identidad de empresa verificada');
    await noOverflow(page);

    // Prepare two history entries in the same document; Back emits a real popstate,
    // and Angular must react to the changed parameter without a page reload.
    await page.evaluate(() => {
      const original = location.pathname + location.search + location.hash;
      const state = history.state;
      history.replaceState({...state,navigationId:0},'', '/tiendas/ci-tienda-b');
      history.pushState(state,'',original);
    });
    try {
      await page.goBack();
      await expect(page).toHaveURL(/\/tiendas\/ci-tienda-b$/);
      await expect(entry.getByRole('status')).toContainText('Verificando');
      await expect(entry.getByText('Tienda A CI',{exact:true})).toHaveCount(0);
    } finally {
      releaseB();
    }
    await expect(entry.getByRole('alert')).toContainText('no está disponible o no está autorizada');
    await expect(entry.getByRole('heading',{level:1,name:'Tienda independiente'})).toBeVisible();
    expect(requests).not.toContain('ci-tienda-b/configuracion');
    await noOverflow(page);
    await page.goForward();
    await expect(page).toHaveURL(/\/tiendas\/ci-tienda-a$/);
    await expect(entry.getByRole('heading',{level:1,name:'Tienda A CI'})).toBeVisible();
    await expect(entry.getByRole('status')).toContainText('Identidad de empresa verificada');
    expect(requests).toEqual(['ci-tienda-a/binding','ci-tienda-a/configuracion','ci-tienda-b/binding','ci-tienda-a/binding','ci-tienda-a/configuracion']);
  });


  // C15-04.M05.04: el skip-link publico es hermano, no descendiente, del tema.
  // Comprueba teclado y estilo efectivo en los dos temas, sin simular zoom nativo.
  test('landing SaaS: foco visible autonomo del skip-link y acceso al contenido',async({page})=>{
    for(const width of [320,1280]){
      await page.setViewportSize({width,height:800});
      await page.goto('/conoce-solqaryn',{waitUntil:'domcontentloaded'});
      const landing=page.locator('app-c0601-public-saas-landing');
      const skip=landing.getByRole('link',{name:'Ir al contenido',exact:true});
      const toggle=landing.getByRole('button',{name:'Contraste alto',exact:true});
      const main=landing.locator('main#c0601-content');
      await expect(toggle).toHaveAttribute('aria-pressed','false');
      const verifyFocus=async()=>{
        await expect(skip).toBeFocused();
        const style=await skip.evaluate(el=>{
          const css=getComputedStyle(el);
          const rect=el.getBoundingClientRect();
          return {outline:css.outlineStyle,width:parseFloat(css.outlineWidth),
            color:css.outlineColor,background:css.backgroundColor,
            top:rect.top,left:rect.left,right:rect.right,viewport:window.innerWidth,
            keyboard:el.matches(':focus-visible')};
        });
        expect(style.keyboard).toBe(true);
        expect(style.outline).toBe('solid');
        expect(style.width).toBeGreaterThanOrEqual(3);
        expect(style.color).toBe('rgb(17, 41, 47)');
        expect(style.background).toBe('rgb(255, 255, 255)');
        expect(style.top).toBeGreaterThanOrEqual(5);
        expect(style.left).toBeGreaterThanOrEqual(5);
        expect(style.right+5).toBeLessThanOrEqual(style.viewport);
        await noOverflow(page);
      };
      await page.keyboard.press('Tab');
      await verifyFocus();
      await page.keyboard.press('Enter');
      await expect(main).toBeFocused();
      await expect.poll(()=>page.evaluate(()=>location.pathname)).toBe('/conoce-solqaryn');
      await toggle.click();
      await expect(toggle).toHaveAttribute('aria-pressed','true');
      await expect(toggle).toBeFocused();
      for(let i=0;i<5;i++) await page.keyboard.press('Shift+Tab');
      await verifyFocus();
      await page.keyboard.press('Enter');
      await expect(main).toBeFocused();
      await expect.poll(()=>page.evaluate(()=>location.pathname)).toBe('/conoce-solqaryn');
    }
  });

  // The local focus rule intentionally yields to OS-managed forced colors.
  // Exercise that media branch, not just the application's contrast toggle.
  test('landing SaaS: skip-link visible y operable con colores forzados del sistema',async({page})=>{
    await page.emulateMedia({forcedColors: 'active'});
    for(const width of [320,1280]){
      await page.setViewportSize({width,height:800});
      await page.goto('/conoce-solqaryn',{waitUntil:'domcontentloaded'});
      const landing=page.locator('app-c0601-public-saas-landing');
      const skip=landing.getByRole('link',{name:'Ir al contenido',exact:true});
      const main=landing.locator('main#c0601-content');
      expect(await page.evaluate(()=>matchMedia('(forced-colors: active)').matches)).toBe(true);
      await page.keyboard.press('Tab');
      await expect(skip).toBeFocused();
      const style=await skip.evaluate(el=>{
        const css=getComputedStyle(el), rect=el.getBoundingClientRect();
        return {adjust:css.forcedColorAdjust,outline:css.outlineStyle,
          width:parseFloat(css.outlineWidth),outlineColor:css.outlineColor,
          color:css.color,background:css.backgroundColor,keyboard:el.matches(':focus-visible'),
          top:rect.top,left:rect.left,right:rect.right,bottom:rect.bottom,
          viewport:innerWidth,height:innerHeight};
      });
      expect(style.adjust).toBe('auto');
      expect(style.keyboard).toBe(true);
      expect(style.outline).not.toBe('none');
      expect(style.width).toBeGreaterThanOrEqual(2);
      expect(style.outlineColor).not.toBe(style.background);
      expect(style.color).not.toBe(style.background);
      expect(style.top).toBeGreaterThanOrEqual(0);
      expect(style.left).toBeGreaterThanOrEqual(0);
      expect(style.right).toBeLessThanOrEqual(style.viewport);
      expect(style.bottom).toBeLessThanOrEqual(style.height);
      await noOverflow(page);
      await page.screenshot({path:'test-results/c1504-landing-forced-colors-'+width+'.png'});
      await page.keyboard.press('Enter');
      await expect(main).toBeFocused();
      await expect.poll(()=>page.evaluate(()=>location.pathname)).toBe('/conoce-solqaryn');
    }
  });

  test('login: labels, campos y ancho 320/375/768/1280',async({page})=>{
    for(const width of [320,375,390,768,1280,1440]){
      await page.setViewportSize({width,height:800}); await page.goto('/login');
      await expect(page.locator('#login-title')).toHaveText('Iniciar sesión');
      // Login inicia con marca neutra sin URL configurada. No se inyecta identidad.
      await expect(page.locator('.intro-logo, .brand-logo')).toHaveCount(0);
      const marca = page.locator(width <= 820 ? '.mobile-brand .brand-name' : '.intro-brand span');
      await expect(marca).toHaveText('SOLQARYN');
      await expect(marca).toBeVisible();
      await expect(page.locator('input[formcontrolname="nombreUsuario"]')).toBeVisible();
      await expect(page.locator('input[formcontrolname="password"]')).toBeVisible();
      await expect(page.locator('mat-label').filter({hasText:'Nombre de usuario'})).toBeVisible();
      await noOverflow(page);
      await page.screenshot({path:'test-results/c1504-login-brand-after-'+width+'.png',fullPage:true});
    }
  });
  test('superficies privadas: responsive, 5 NO_MEDIDO, cero mutaciones',async({page})=>{
    await auth(page);const writes:string[]=[];
    page.on('request',r=>{if(!['GET','HEAD','OPTIONS'].includes(r.method()))writes.push(r.method());});
    for(const width of widths){
      await page.setViewportSize({width,height:800});await page.goto('/plataforma/auditoria-ux-v5');
      await expect(page.locator('[data-testid="ux-audit-v19"]')).toBeVisible();
      await expect(page.locator('[data-testid="ux-surface"][data-state="NO_MEDIDO"]')).toHaveCount(5);
      await expect(page.getByRole('heading',{level:1})).toHaveCount(1);
      await noOverflow(page);
    }
    expect(writes).toEqual([]);
  });
  test('Tab real, foco visible y contraste puntual del h3 >=4.5',async({page})=>{
    await auth(page);await page.goto('/plataforma/auditoria-ux-v5');
    const link=page.getByRole('link',{name:'Volver a administración global'});
    await expect(link).toBeVisible();
    let focused=false;
    for(let i=0;i<24;i++){await page.keyboard.press('Tab');focused=await link.evaluate(el=>el===document.activeElement);if(focused)break;}
    expect(focused).toBe(true);
    const outline=await link.evaluate(el=>getComputedStyle(el).outlineWidth);
    expect(parseFloat(outline)).toBeGreaterThan(0);
    const c=await page.locator('.ux-surface').first().evaluate(el=>({
      fg:getComputedStyle(el.querySelector('h3')!).color,bg:getComputedStyle(el).backgroundColor
    }));
    const lum=(str:string)=>{
      const m=str.match(/^rgba?\(\s*(\d+),\s*(\d+),\s*(\d+)/);
      if(!m)throw Error('computed color not rgb: '+str);
      const a=m.slice(1,4).map(Number).map(v=>{let x=v/255;return x<=0.04045?x/12.92:((x+0.055)/1.055)**2.4;});
      return .2126*a[0]+.7152*a[1]+.0722*a[2];
    };
    const a=lum(c.fg),b=lum(c.bg);
    expect((Math.max(a,b)+.05)/(Math.min(a,b)+.05)).toBeGreaterThanOrEqual(4.5);
  });
  test('403 y ERP anónimo no muestran contenido privado',async({page})=>{
    await auth(page,403);
    await page.goto('/plataforma/auditoria-ux-v5');
    await expect(page).toHaveURL(/\/login/);
    await expect(page.locator('[data-testid="ux-surface"]')).toHaveCount(0);
    await expect(page.getByText('PRIVATE_ERROR_DO_NOT_RENDER')).toHaveCount(0);
  });
  test('ERP dashboard sin autenticacion usa contexto limpio separado',async({page})=>{
    await page.goto('/dashboard');
    await expect(page).toHaveURL(/\/login/);
    await expect(page.locator('app-dashboard')).toHaveCount(0);
  });
  // A0.2: 20 rutas declaradas; solo guardas anonimas Angular, no pruebas API/tenant.
  test('40 navegaciones privadas anonimas en 20 rutas y dos viewports',async({page})=>{
    test.setTimeout(240_000);
    const rutas=["/plataforma/auditoria-ux-v5","/plataforma/inventario-rutas-v19","/plataforma/mensajeria-multicanal-v19","/plataforma/observabilidad-v5","/plataforma/consola-global-v5","/dashboard","/productos","/productos/1/editar","/clientes/nuevo","/usuarios/1","/roles/1/editar","/inventario/ajustes/1","/inventario/transferencias/1/editar","/inventario/conteos/1","/compras/1/three-way-match","/facturas-proveedor/1/editar","/pedidos-venta/1/editar","/cuentas-por-cobrar","/cuentas-por-pagar","/configuracion"];
    const mutaciones:string[]=[];
    page.on('request',r=>{if(!['GET','HEAD','OPTIONS'].includes(r.method()))mutaciones.push(r.method()+' '+r.url());});
    for(const width of [375,1280]){
      await page.setViewportSize({width,height:840});
      for(const ruta of rutas){
        await test.step(width+'px '+ruta,async()=>{
          await page.goto(ruta,{waitUntil:'domcontentloaded'});
          await expect(page).toHaveURL(/\/login(?:[?#]|$)/);
          await expect(page.locator('#login-title')).toBeVisible();
          await noOverflow(page);
        });
      }
    }
    expect(mutaciones).toEqual([]);
  });
  test('login: mostrar y ocultar contrasena no genera escrituras',async({page})=>{
    const mutaciones:string[]=[];
    page.on('request',r=>{if(!['GET','HEAD','OPTIONS'].includes(r.method()))mutaciones.push(r.method());});
    await page.goto('/login');
    const entrada=page.locator('input[formcontrolname="password"]');
    await expect(entrada).toHaveAttribute('type','password');
    await page.getByRole('button',{name:'Mostrar contraseña'}).click();
    await expect(entrada).toHaveAttribute('type','text');
    await page.getByRole('button',{name:'Ocultar contraseña'}).click();
    await expect(entrada).toHaveAttribute('type','password');
    expect(mutaciones).toEqual([]);
  });

  // A0.3: regresion UX de frontera y teclado en login real, sin submit.
  // No prueba servidor, JWT, RBAC ni tenant A/B.
  test('login: limites 50/128 caracteres y bloqueo sin solicitudes POST',async({page})=>{
    await page.goto('/login');
    const usuario=page.locator('input[formcontrolname="nombreUsuario"]');
    const clave=page.locator('input[formcontrolname="password"]');
    const enviar=page.getByRole('button',{name:'Ingresar al sistema'});
    const escrituras:string[]=[];
    page.on('request',r=>{if(!['GET','HEAD','OPTIONS'].includes(r.method()))escrituras.push(r.method());});
    await expect(enviar).toBeDisabled();
    await usuario.fill('u'.repeat(51));
    await clave.fill('p'.repeat(128));
    await expect(enviar).toBeDisabled();
    await usuario.fill('u'.repeat(50));
    await expect(enviar).toBeEnabled();
    await clave.fill('p'.repeat(129));
    await expect(enviar).toBeDisabled();
    await clave.fill('p'.repeat(128));
    await expect(enviar).toBeEnabled();
    await clave.fill('');
    await expect(enviar).toBeDisabled();
    expect(escrituras).toEqual([]);
  });
  test('login: Tab real desde inicio y mostrar contrasena con Espacio',async({page})=>{
    await page.goto('/login');
    const recorrido:string[]=[];
    for(let i=0;i<16;i++){
      await page.keyboard.press('Tab');
      const actual=await page.evaluate(()=>{
        const el=document.activeElement;
        return el?.getAttribute('formcontrolname')??el?.getAttribute('aria-label')??el?.tagName??'SIN_FOCO';
      });
      recorrido.push(actual);
      if(actual==='Mostrar contraseña')break;
    }
    expect(recorrido).toContain('nombreUsuario');
    expect(recorrido).toContain('password');
    expect(recorrido).toContain('Mostrar contraseña');
    expect(recorrido.indexOf('nombreUsuario')).toBeLessThan(recorrido.indexOf('password'));
    expect(recorrido.indexOf('password')).toBeLessThan(recorrido.indexOf('Mostrar contraseña'));
    await expect(page.getByRole('button',{name:'Mostrar contraseña'})).toHaveAttribute('aria-pressed','false');
    await page.keyboard.press('Space');
    await expect(page.locator('input[formcontrolname="password"]')).toHaveAttribute('type','text');
    await expect(page.getByRole('button',{name:'Ocultar contraseña'})).toHaveAttribute('aria-pressed','true');
  });

  // A0.4: tres rutas publicas reales; no confundir con autorizacion backend ni compras.
  test('storefront publico V23: 15 capturas y foco real en cinco anchos',async({page},testInfo)=>{
    test.setTimeout(180_000);
    const rutas:[string,string][]=[
      ['/tienda','#contenido-principal'],
      ['/tienda/productos','#catalogo-productos'],
      ['/tienda/categorias','#contenido-categorias']
    ];
    const escrituras:string[]=[];
    page.on('request',r=>{if(!['GET','HEAD','OPTIONS'].includes(r.method()))escrituras.push(r.method()+' '+r.url());});
    for(const width of [320,390,768,1280,1440]){
      await page.setViewportSize({width,height:840});
      for(const [ruta,principal] of rutas){
        await test.step(width+'px '+ruta,async()=>{
          await page.goto(ruta,{waitUntil:'domcontentloaded'});
          await expect(page.locator(principal)).toBeVisible();
          await expect(page.locator('a.skip-link').first()).toHaveAttribute('href',ruta+principal);
          await expect(page.getByRole('heading',{level:1})).toHaveCount(1);
          await page.keyboard.press('Tab');
          await expect(page.locator('a.skip-link').first()).toBeFocused();
          await noOverflow(page);
          // Captura real de ruta publica sin credenciales: evidencia A0.91,
          // nunca reemplazo de pruebas JWT, role matrix o WCAG global.
          const slug = ruta.replaceAll('/', '_').replace(/^_/, '');
          const screenshot = await page.screenshot({
            path: testInfo.outputPath(`v23-a091-${slug}-${width}.png`),
            fullPage: true,
            animations: 'disabled'
          });
          expect(screenshot.length).toBeGreaterThan(1_200);
        });
      }
    }
    expect(escrituras).toEqual([]);
  });

  // A0.5: pruebas de teclado real para tienda publica y dialog movil.
  // Contrato regresivo fase2: skip-link conserva pathname real, no solo hash.
  // No son evidencia de JWT, RBAC, MySQL, WCAG global o autorizacion backend.
  test('storefront: Tab y Enter sobre skip-link de tres rutas publicas',async({context})=>{
    const routes:[string,string][]=[
      ['/tienda','#contenido-principal'],
      ['/tienda/productos','#catalogo-productos'],
      ['/tienda/categorias','#contenido-categorias']
    ];
    for(const [url,target] of routes){
      const page=await context.newPage(); // Fresh tab preserves the initial keyboard sequence.
      try {
      await page.bringToFront();
      await page.goto(url,{waitUntil:'domcontentloaded'});
      const skip=page.locator('a.skip-link').first();
      // DOMContentLoaded can precede Angular lazy route rendering. Wait for the
      // actual route and bound link, without moving focus or retrying Tab.
      await expect(page.locator(target)).toBeVisible();
      await expect(skip).toHaveAttribute('href',url+target);
      await expect(page.getByRole('heading',{level:1})).toHaveCount(1);
      await page.keyboard.press('Tab');
      await expect(skip).toBeFocused();
      expect(await skip.evaluate(el=>el.getBoundingClientRect().top)).toBeGreaterThanOrEqual(0);
      await page.keyboard.press('Enter');
      await expect(page.locator(target)).toBeVisible();
      await expect.poll(()=>page.evaluate(()=>location.hash)).toBe(target);
      expect(await page.evaluate(()=>location.pathname)).toBe(url);
      } finally { await page.close(); }
    }
  });

  test('storefront: menu modal movil con Escape y retorno de foco',async({page})=>{
    await page.setViewportSize({width:375,height:840});
    const writes:string[]=[];
    page.on('request',r=>{if(!['GET','HEAD','OPTIONS'].includes(r.method()))writes.push(r.method()+' '+r.url());});
    await page.goto('/tienda',{waitUntil:'domcontentloaded'});
    const opener=page.getByRole('button',{name:'Abrir navegación'});
    await expect(opener).toBeVisible();
    await opener.click();
    const menu=page.locator('#storefront-menu-movil');
    await expect(menu).toBeVisible();
    await expect(opener).toHaveAttribute('aria-expanded','true');
    await expect(menu.getByRole('link',{name:'Inicio'})).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(menu).toBeHidden();
    await expect(opener).toHaveAttribute('aria-expanded','false');
    await expect(opener).toBeFocused();
    await noOverflow(page);
    expect(writes).toEqual([]);
  });

  // A0.11: seis navegaciones en otras tres rutas publicas reales. Sin JWT,
  // cliente autenticado, pedidos ni efectos externos; no equivale a WCAG global.
  test('storefront publico: ofertas, carrito y cuenta sin escrituras en dos viewports', async ({context}) => {
    test.setTimeout(150_000);
    const rutas: [string, string][] = [
      ['/tienda/ofertas', 'Ofertas'],
      ['/tienda/carrito', 'Mi carrito'],
      ['/tienda/cuenta', 'Compra como invitado o guarda tus preferencias']
    ];
    const mutaciones: string[] = [];
    for (const width of [375, 1280]) {
      for (const [ruta, titulo] of rutas) {
        const page = await context.newPage();
        try {
          await page.setViewportSize({width, height: 840});
          page.on('request', request => {
            if (!['GET', 'HEAD', 'OPTIONS'].includes(request.method())) {
              mutaciones.push(request.method() + ' ' + request.url());
            }
          });
          await test.step(width + 'px ' + ruta, async () => {
            await page.goto(ruta, {waitUntil: 'domcontentloaded'});
            await expect(page.getByRole('heading', {level: 1, name: titulo, exact: true})).toBeVisible();
            await noOverflow(page);
            if (ruta === '/tienda/cuenta') {
              await expect(page.getByRole('tab', {name: 'Iniciar sesión'})).toHaveAttribute('aria-selected', 'true');
              await expect(page.getByRole('button', {name: 'Iniciar sesión'})).toBeDisabled();
              await page.getByRole('tab', {name: 'Crear cuenta'}).click();
              await expect(page.getByRole('tab', {name: 'Crear cuenta'})).toHaveAttribute('aria-selected', 'true');
              await expect(page.getByRole('button', {name: 'Crear cuenta'})).toBeDisabled();
            }
          });
        } finally {
          await page.close();
        }
      }
    }
    expect(mutaciones).toEqual([]);
  });

  // A0.12: accesibilidad ARIA tablist en cuenta; keyboard real, no .focus() en test.
  test('cuenta: ArrowRight/Left Home/End, foco, panel y cero escrituras',async({context})=>{
    test.setTimeout(150_000);
    for(const width of [375,1280]){
      const page=await context.newPage();
      const writes:string[]=[];
      try{
        await page.setViewportSize({width,height:840});
        page.on('request',r=>{if(!['GET','HEAD','OPTIONS'].includes(r.method()))writes.push(r.method()+' '+r.url());});
        await page.goto('/tienda/cuenta',{waitUntil:'domcontentloaded'});
        const login=page.getByRole('tab',{name:'Iniciar sesión'});
        const registro=page.getByRole('tab',{name:'Crear cuenta'});
        await expect(login).toBeVisible();
        await expect(login).toHaveAttribute('tabindex','0');
        await expect(registro).toHaveAttribute('tabindex','-1');
        let focused=false;
        for(let i=0;i<48;i++){
          await page.keyboard.press('Tab');
          focused=await login.evaluate(el=>el===document.activeElement);
          if(focused)break;
        }
        expect(focused).toBe(true);
        await page.keyboard.press('ArrowRight');
        await expect(registro).toBeFocused();
        await expect(registro).toHaveAttribute('aria-selected','true');
        await expect(registro).toHaveAttribute('tabindex','0');
        await expect(login).toHaveAttribute('tabindex','-1');
        await expect(page.getByRole('tabpanel',{name:'Crear cuenta'})).toBeVisible();
        const outline=await registro.evaluate(el=>parseFloat(getComputedStyle(el).outlineWidth));
        expect(outline).toBeGreaterThan(0);
        await page.keyboard.press('ArrowLeft');
        await expect(login).toBeFocused();
        await expect(page.getByRole('tabpanel',{name:'Iniciar sesión'})).toBeVisible();
        await page.keyboard.press('End');
        await expect(registro).toBeFocused();
        await page.keyboard.press('Home');
        await expect(login).toBeFocused();
        await noOverflow(page);
      }finally{await page.close();}
      expect(writes).toEqual([]);
    }
  });

  // A0.13: defecto real P2: la cuenta usaba el skip-link heredado #catalogo
  // sin destino. El navegador real debe conservar pathname y llegar al main.
  test('cuenta: skip-link real con Tab/Enter, hash valido y cero mutaciones',async({context})=>{
    test.setTimeout(120_000);
    for(const width of [375,1280]){
      const page=await context.newPage();
      const writes:string[]=[];
      try{
        await page.setViewportSize({width,height:840});
        page.on('request',r=>{
          if(!['GET','HEAD','OPTIONS'].includes(r.method()))writes.push(r.method()+' '+r.url());
        });
        await page.goto('/tienda/cuenta',{waitUntil:'domcontentloaded'});
        const skip=page.locator('a.skip-link').first();
        await expect(skip).toHaveAttribute('href','/tienda/cuenta#cuenta-principal');
        await page.keyboard.press('Tab');
        await expect(skip).toBeFocused();
        await page.keyboard.press('Enter');
        await expect.poll(()=>page.evaluate(()=>location.pathname)).toBe('/tienda/cuenta');
        await expect.poll(()=>page.evaluate(()=>location.hash)).toBe('#cuenta-principal');
        await expect(page.locator('main#cuenta-principal')).toBeVisible();
        await expect(page.locator('main#cuenta-principal')).toHaveAttribute('tabindex','-1');
        await noOverflow(page);
      }finally{await page.close();}
      expect(writes).toEqual([]);
    }
  });


  // A0.14: cobertura keyboard real de rutas compartidas, no WCAG total.
  // Ninguna navegacion realiza un pedido ni solicita mutaciones.
  test('storefront: skip-link ofertas/carrito con Tab Enter en dos viewports', async ({context}) => {
    test.setTimeout(150_000);
    const rutas: [string, string][] = [
      ['/tienda/ofertas', '#catalogo-productos'],
      ['/tienda/carrito', '#carrito-principal']
    ];
    for (const width of [375, 1280]) {
      for (const [ruta, destino] of rutas) {
        const page = await context.newPage();
        const mutaciones: string[] = [];
        try {
          await page.setViewportSize({width, height: 840});
          page.on('request', request => {
            if (!['GET', 'HEAD', 'OPTIONS'].includes(request.method())) {
              mutaciones.push(request.method() + ' ' + request.url());
            }
          });
          await page.goto(ruta, {waitUntil: 'domcontentloaded'});
          const salto = page.locator('a.skip-link').first();
          await expect(salto).toHaveAttribute('href', ruta + destino);
          await page.keyboard.press('Tab');
          await expect(salto).toBeFocused();
          await page.keyboard.press('Enter');
          await expect.poll(() => page.evaluate(() => location.pathname)).toBe(ruta);
          await expect.poll(() => page.evaluate(() => location.hash)).toBe(destino);
          const principal = page.locator('main' + destino);
          await expect(principal).toBeVisible();
          await expect(principal).toHaveAttribute('tabindex', '-1');
          await noOverflow(page);
        } finally {
          await page.close();
        }
        expect(mutaciones).toEqual([]);
      }
    }
  });


  // A0.15: linea base Web Vitals en Chromium REAL, muestra publica sin SLA.
  // NO_MEDIDO explicito cuando el navegador no reporta LCP/FCP; no es WCAG global.
  test('muestra Web Vitals real: tienda y login en 375/1280', async ({context}) => {
    test.setTimeout(150_000);
    for (const width of [375, 1280]) {
      for (const ruta of ['/tienda', '/login']) {
        const page = await context.newPage();
        try {
          await page.setViewportSize({width, height: 840});
          await page.addInitScript(() => {
            const muestra = {lcp: null as number | null, cls: 0};
            (window as typeof window & {__sqUxMuestra?: typeof muestra}).__sqUxMuestra = muestra;
            try {
              new PerformanceObserver(items => {
                const ultimo = items.getEntries().at(-1);
                if (ultimo) muestra.lcp = ultimo.startTime;
              }).observe({type: 'largest-contentful-paint', buffered: true});
            } catch { /* NO_MEDIDO: no se inventa LCP */ }
            try {
              new PerformanceObserver(items => {
                for (const item of items.getEntries()) {
                  const movimiento = item as PerformanceEntry & {value?: number; hadRecentInput?: boolean};
                  if (!movimiento.hadRecentInput && typeof movimiento.value === 'number') {
                    muestra.cls += movimiento.value;
                  }
                }
              }).observe({type: 'layout-shift', buffered: true});
            } catch { /* CLS no certificado en navegador sin soporte */ }
          });
          await page.goto(ruta, {waitUntil: 'domcontentloaded'});
          if (ruta === '/login') {
            await expect(page.locator('#login-title')).toBeVisible();
          } else {
            await expect(page.getByRole('heading', {level: 1}).first()).toBeVisible();
          }
          await page.waitForTimeout(250);
          const muestra = await page.evaluate(() => {
            const nav = performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming | undefined;
            const fcp = performance.getEntriesByType('paint').find(e => e.name === 'first-contentful-paint');
            const vitals = (window as typeof window & {__sqUxMuestra?: {lcp:number|null;cls:number}}).__sqUxMuestra;
            return {
              ttfbMs: nav ? nav.responseStart - nav.requestStart : null,
              fcpMs: fcp?.startTime ?? null,
              lcpMs: vitals?.lcp ?? null,
              cls: vitals?.cls ?? null
            };
          });
          expect(muestra.ttfbMs, 'Navigation Timing real').not.toBeNull();
          expect(Number.isFinite(muestra.ttfbMs)).toBe(true);
          expect(muestra.ttfbMs!).toBeGreaterThanOrEqual(0);
          console.log('[C15-04.M05.04 PERF_SAMPLE]', JSON.stringify({ruta, width, ...muestra}));
          await noOverflow(page);
        } finally {
          await page.close();
        }
      }
    }
  });


  // A0.17: landmarks, skip-link y responsividad de seis superficies publicas
  // en cuatro viewports reales (24 navegaciones). No sustituye WCAG global,
  // JWT firmado, RBAC ni aislamiento A/B del backend.
  test('24 navegaciones storefront: landmark y skip-link en 320/375/768/1280',async({context},testInfo)=>{
    test.setTimeout(240_000);
    const rutas: [string,string][] = [
      ['/tienda','#contenido-principal'],
      ['/tienda/productos','#catalogo-productos'],
      ['/tienda/categorias','#contenido-categorias'],
      ['/tienda/ofertas','#catalogo-productos'],
      ['/tienda/carrito','#carrito-principal'],
      ['/tienda/cuenta','#cuenta-principal']
    ];
    const escrituras:string[]=[];
    for(const width of [320,375,768,1280]){
      for(const [ruta,destino] of rutas){
        const page=await context.newPage();
        try{
          await page.setViewportSize({width,height:840});
          page.on('request',request=>{
            if(!['GET','HEAD','OPTIONS'].includes(request.method())){
              escrituras.push(request.method()+' '+request.url());
            }
          });
          await test.step(width+'px '+ruta,async()=>{
            await page.goto(ruta,{waitUntil:'domcontentloaded'});
            const principal=page.locator('main'+destino);
            await expect(principal).toBeVisible();
            await expect(page.getByRole('heading',{level:1})).toHaveCount(1);
            const salto=page.locator('a.skip-link').first();
            await expect(salto).toHaveAttribute('href',ruta+destino);
            await noOverflow(page);
            if (ruta === '/tienda') {
              await expect(principal.locator('.hero-copy')).toBeVisible();
              await expect(principal.locator('.purchase-path')).toBeVisible();
            }
            // CSS text contrast on the actual rendered public route (local demo may be active).
            // No network interception, artificial background, or claim of full WCAG coverage.
            await page.evaluate(async () => {
              await document.fonts.ready;
              await new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
            });
            const contraste = await auditCssTextContrast(principal);
            const evidencia = { sha: process.env['GITHUB_SHA'] ?? null, ruta, width,
              scope: 'public localhost UI, flat CSS text contrast only', ...contraste };
            await writeFile(testInfo.outputPath('storefront-contrast-' + ruta.slice(1).replaceAll('/', '-') +
              '-' + width + '.json'), JSON.stringify(evidencia, null, 2), 'utf8');
            expect.soft(contraste.controlPositivo, ruta + ': control blanco/negro').toBeCloseTo(21, 8);
            expect.soft(contraste.controlNegativo, ruta + ': control insuficiente').toBeLessThan(4.5);
            expect.soft(contraste.evaluados, ruta + ': muestra evaluable no vacia').toBeGreaterThan(0);
            expect.soft(contraste.fallos, ruta + ' ' + width + ': contraste CSS medible').toEqual([]);
            if (ruta === '/tienda') {
              for (const selector of ['.hero-copy', '.purchase-path']) {
                const region = principal.locator(selector);
                const sample = await auditCssTextContrast(region);
                expect.soft(sample.evaluados, ruta + ': ' + selector + ' texto medible').toBeGreaterThan(0);
                expect.soft(sample.indeterminados, ruta + ': ' + selector + ' sin incertidumbre').toEqual({});
                expect.soft(sample.fallos, ruta + ': ' + selector + ' contraste').toEqual([]);
              }
              expect.soft(contraste.indeterminados['imagen_o_gradiente'] ?? 0, ruta + ': contraste sobre fondo').toBe(0);
            }
            if (ruta === '/tienda/productos' || ruta === '/tienda/ofertas') {
              const badges = principal.locator('.availability:visible');
              const count = await badges.count();
              expect(count, ruta + ': badges reales presentes').toBeGreaterThan(0);
              for (let i = 0; i < count; i++) {
                const badge = await auditCssTextContrast(badges.nth(i));
                expect.soft(badge.evaluados, ruta + ': badge evaluable').toBeGreaterThan(0);
                expect.soft(badge.indeterminados, ruta + ': badge sin incertidumbre').toEqual({});
                expect.soft(badge.fallos, ruta + ': contraste de disponibilidad').toEqual([]);
              }
            }
            if(width===320||width===768){
              await page.keyboard.press('Tab');
              await expect(salto).toBeFocused();
              await page.keyboard.press('Enter');
              await expect.poll(()=>page.evaluate(()=>location.pathname)).toBe(ruta);
              await expect.poll(()=>page.evaluate(()=>location.hash)).toBe(destino);
              await expect(principal).toBeVisible();
            }
          });
        }finally{await page.close();}
      }
    }
    expect(escrituras).toEqual([]);
  });


  // A0.18: fronteras de formularios PUBLICOS de cliente con teclado y DOM real.
  // Valida bloqueo de envio pero nunca ejecuta login/registro ni crea datos.
  test('cuenta: validacion negativa y frontera de formularios sin POST',async({context})=>{
    test.setTimeout(150_000);
    for(const width of [375,1280]){
      const page=await context.newPage();
      const writes:string[]=[];
      try{
        await page.setViewportSize({width,height:840});
        page.on('request',r=>{
          if(!['GET','HEAD','OPTIONS'].includes(r.method()))writes.push(r.method()+' '+r.url());
        });
        await page.goto('/tienda/cuenta',{waitUntil:'domcontentloaded'});
        const login=page.locator('#cuenta-panel-login');
        await expect(login).toBeVisible();
        const correo=login.locator('input[formcontrolname="correo"]');
        const clave=login.locator('input[formcontrolname="clave"]');
        const enviar=login.locator('button[type="submit"]');
        await expect(correo).toHaveAttribute('autocomplete','email');
        await expect(clave).toHaveAttribute('autocomplete','current-password');
        await expect(enviar).toBeDisabled();
        await correo.fill('correo-invalido');
        await expect(login.locator('#cuenta-login-correo-error')).toBeVisible();
        await expect(correo).toHaveAttribute('aria-invalid','true');
        await expect(correo).toHaveAttribute('aria-describedby','cuenta-login-correo-error');
        await clave.fill('p'.repeat(10));
        await expect(enviar).toBeDisabled();
        await correo.fill('cliente@example.test');
        await expect(login.locator('#cuenta-login-correo-error')).toHaveCount(0);
        await clave.fill('p'.repeat(9));
        await expect(login.locator('#cuenta-login-clave-error')).toBeVisible();
        await expect(clave).toHaveAttribute('aria-invalid','true');
        await expect(enviar).toBeDisabled();
        await clave.fill('p'.repeat(10));
        await expect(login.locator('#cuenta-login-clave-error')).toHaveCount(0);
        await expect(enviar).toBeEnabled();

        await page.getByRole('tab',{name:'Crear cuenta'}).click();
        const registro=page.locator('#cuenta-panel-registro');
        await expect(registro).toBeVisible();
        const nombre=registro.locator('input[formcontrolname="nombre"]');
        const correoNuevo=registro.locator('input[formcontrolname="correo"]');
        const claveNueva=registro.locator('input[formcontrolname="clave"]');
        const crear=registro.locator('button[type="submit"]');
        await expect(claveNueva).toHaveAttribute('autocomplete','new-password');
        await expect(claveNueva).toHaveAttribute('aria-describedby','clave-ayuda');
        await expect(registro.locator('#clave-ayuda')).toBeVisible();
        await correoNuevo.fill('cliente@example.test');
        await claveNueva.fill('p'.repeat(10));
        await expect(crear).toBeDisabled(); // nombre ausente
        await nombre.click();
        await page.keyboard.press('Tab');
        await expect(registro.locator('#cuenta-registro-nombre-error')).toBeVisible();
        await nombre.fill('Cliente de prueba');
        await expect(registro.locator('#cuenta-registro-nombre-error')).toHaveCount(0);
        await claveNueva.fill('p'.repeat(9));
        await expect(registro.locator('#cuenta-registro-clave-error')).toBeVisible();
        await expect(claveNueva).toHaveAttribute('aria-describedby','clave-ayuda cuenta-registro-clave-error');
        await expect(crear).toBeDisabled(); // contrasena bajo minimo
        await claveNueva.fill('p'.repeat(10));
        await expect(registro.locator('#cuenta-registro-clave-error')).toHaveCount(0);
        await expect(crear).toBeEnabled();
        await noOverflow(page);
      }finally{await page.close();}
      expect(writes).toEqual([]);
    }
  });


  // A0.20: contraste legible de error de cliente en Chromium, sin proveedor.
  // Se mide contra el fondo realmente computado del panel. No certifica JWT ni WCAG global.
  test('cuenta: error de correo y contraste real de texto a 375/1280',async({context})=>{
    test.setTimeout(150_000);
    for(const width of [375,1280]){
      const page=await context.newPage();
      const writes:string[]=[];
      try{
        await page.setViewportSize({width,height:840});
        page.on('request',r=>{
          if(!['GET','HEAD','OPTIONS'].includes(r.method()))writes.push(r.method()+' '+r.url());
        });
        await page.goto('/tienda/cuenta',{waitUntil:'domcontentloaded'});
        const correo=page.locator('#cuenta-panel-login input[formcontrolname="correo"]');
        await correo.fill('invalido');
        const error=page.locator('#cuenta-login-correo-error');
        await expect(error).toBeVisible();
        await expect(correo).toHaveAttribute('aria-describedby','cuenta-login-correo-error');
        const sample=await error.evaluate(el=>{
          const panel=el.closest('.panel');
          if(!panel)throw new Error('No existe panel de error');
          const foreground=getComputedStyle(el).color;
          const background=getComputedStyle(panel).backgroundColor;
          const luminance=(css:string)=>{
            const match=css.match(/^rgba?\(\s*(\d+(?:\.\d+)?)[,\s]+(\d+(?:\.\d+)?)[,\s]+(\d+(?:\.\d+)?)/);
            if(!match)throw new Error('Color CSS no medible: '+css);
            const channels=match.slice(1,4).map(Number).map(v=>{
              const c=v/255;return c<=0.04045?c/12.92:((c+0.055)/1.055)**2.4;
            });
            return channels[0]*.2126+channels[1]*.7152+channels[2]*.0722;
          };
          const a=luminance(foreground),b=luminance(background);
          return {ratio:(Math.max(a,b)+.05)/(Math.min(a,b)+.05),foreground,background};
        });
        console.log('[C15-04.M05.04 CONTRASTE_PUNTUAL]',JSON.stringify({width,...sample}));
        expect(sample.ratio,'Texto de error WCAG AA 4.5:1 contra panel').toBeGreaterThanOrEqual(4.5);
        for(const name of ['Iniciar sesión','Crear cuenta']){
          const tab=page.getByRole('tab',{name});
          const height=await tab.evaluate(el=>el.getBoundingClientRect().height);
          expect(height,'Tab de al menos 44px').toBeGreaterThanOrEqual(44);
        }
        await noOverflow(page);
      }finally{await page.close();}
      expect(writes).toEqual([]);
    }
  });


  // A0.21: auditoria NEGATIVA en rutas privadas directas del router real del SHA.
  // No sustituye autorizacion backend/JWT/RBAC ni prueba rutas hijas importadas.
  test('router: todas las rutas directas protegidas deniegan acceso anonimo en 375/1280',async({context})=>{
    test.setTimeout(600_000);
    const {readFileSync}=await import('node:fs');
    const fuente=readFileSync('src/app/app.routes.ts','utf8');
    const declaradas=[...fuente.matchAll(/\{\s*path:\s*'([^']+)',\s*canActivate:\s*\[(?:authGuard|plataformaGuard)/g)]
      .map(match=>match[1]);
    expect(declaradas.length,'Cantidad minima de rutas declaradas con guard directo').toBeGreaterThanOrEqual(88);
    expect(new Set(declaradas).size,'No duplicar paths con guarda').toBe(declaradas.length);
    for(const clave of ['plataforma/auditoria-ux-v5','dashboard','productos/:id/editar','perfil']){
      expect(declaradas,'Falta ruta critica '+clave).toContain(clave);
    }
    const pagina=await context.newPage();
    const mutaciones:string[]=[];
    pagina.on('request',solicitud=>{
      if(!['GET','HEAD','OPTIONS'].includes(solicitud.method())){
        mutaciones.push(solicitud.method()+' '+solicitud.url());
      }
    });
    try{
      for(const width of [375,1280]){
        await pagina.setViewportSize({width,height:840});
        for(const declarada of declaradas){
          const ruta='/'+declarada.split('/').map(segmento=>segmento.startsWith(':')?'999999':segmento).join('/');
          await test.step(width+'px '+ruta,async()=>{
            const respuesta=await pagina.goto(ruta,{waitUntil:'domcontentloaded'});
            expect(respuesta?.status(),'HTML local SPA no autoriza el destino').toBe(200);
            await expect.poll(()=>new URL(pagina.url()).pathname).toBe('/login');
            await expect(pagina.locator('#login-title')).toBeVisible();
            await noOverflow(pagina);
          });
        }
      }
    }finally{
      await pagina.close();
    }
    expect(mutaciones,'Anonimato: cero peticiones HTTP mutantes').toEqual([]);
    console.log('[C15-04.M05.04 RUTAS_DIRECTAS_NEGATIVAS]',JSON.stringify({
      declaraciones:declaradas.length, dinamicas:declaradas.filter(r=>r.includes(':')).length,
      anchos:[375,1280], navegaciones:declaradas.length*2,
      alcance:'guarda Angular anonima; JWT/tenant A-B/backend NO_MEDIDO'
    }));
  });


  // A0.22: ocho archivos de rutas importadas; la prueba usa guardas reales de Angular.
  // No representa JWT firmado ni aislamiento autenticado en APIs MySQL.
  test('router: 51 rutas importadas exigen login anonimo en 375/1280',async({context})=>{
    test.setTimeout(480_000);
    const {readFileSync}=await import('node:fs');
    const archivos=[
      'src/app/features/inventario/ajustes.routes.ts',
      'src/app/features/compras/facturas-proveedor/facturas-proveedor.routes.ts',
      'src/app/features/pedidos-venta/pedidos-venta.routes.ts',
      'src/app/features/inventario/transferencias.routes.ts',
      'src/app/features/inventario/conteos.routes.ts',
      'src/app/features/inventario/reservas.routes.ts',
      'src/app/features/finanzas/cuentas-por-cobrar/cuentas-por-cobrar.routes.ts',
      'src/app/features/finanzas/cuentas-por-pagar/cuentas-por-pagar.routes.ts'
    ];
    const declaradas:string[]=[];
    for(const archivo of archivos){
      const fuente=readFileSync(archivo,'utf8');
      const rutas=[...fuente.matchAll(/\bpath\s*:\s*'([^']+)'/g)].map(m=>m[1]);
      const protegidas=[...fuente.matchAll(/\bpath\s*:\s*'([^']+)'[,\s]*canActivate\s*:\s*\[\s*authGuard\b/g)].map(m=>m[1]);
      expect(protegidas,'Todas las rutas importadas requieren authGuard: '+archivo).toEqual(rutas);
      declaradas.push(...protegidas);
    }
    expect(declaradas.length,'Inventario de ocho archivos importados').toBeGreaterThanOrEqual(51);
    expect(new Set(declaradas).size,'Rutas importadas duplicadas').toBe(declaradas.length);
    const pagina=await context.newPage();
    const mutaciones:string[]=[];
    pagina.on('request',r=>{
      if(!['GET','HEAD','OPTIONS'].includes(r.method()))mutaciones.push(r.method()+' '+r.url());
    });
    try{
      for(const width of [375,1280]){
        await pagina.setViewportSize({width,height:840});
        for(const declarada of declaradas){
          const ruta='/'+declarada.split('/').map(segmento=>segmento.startsWith(':')?'999999':segmento).join('/');
          await test.step(width+'px '+ruta,async()=>{
            const respuesta=await pagina.goto(ruta,{waitUntil:'domcontentloaded'});
            expect(respuesta?.status(),'HTML SPA no acredita permiso').toBe(200);
            await expect.poll(()=>new URL(pagina.url()).pathname).toBe('/login');
            await expect(pagina.locator('#login-title')).toBeVisible();
            await noOverflow(pagina);
          });
        }
      }
    }finally{await pagina.close();}
    expect(mutaciones,'Anonimato: cero escrituras HTTP').toEqual([]);
    console.log('[C15-04.M05.04 RUTAS_IMPORTADAS_NEGATIVAS]',JSON.stringify({
      archivos:archivos.length,rutas:declaradas.length,viewports:[375,1280],
      navegaciones:declaradas.length*2,
      alcance:'guard Angular anonima; JWT firmado, RBAC backend y tenant A/B NO_MEDIDO'
    }));
  });


  // A0.23: una redireccion a /login tambien ocurre para una ruta NO registrada.
  // Comprobar en AST de TypeScript que los ocho arrays importados son alcanzables
  // por spreads reales desde el router raiz antes de atribuir la navegacion A0.22.
  test('router: ocho modulos importados conectados por spreads AST al router raiz',async()=>{
    const {readFileSync}=await import('node:fs');
    const ts=await import('typescript');
    const modules=[
      ['AJUSTES_INVENTARIO_ROUTES','src/app/features/inventario/ajustes.routes.ts'],
      ['FACTURAS_PROVEEDOR_ROUTES','src/app/features/compras/facturas-proveedor/facturas-proveedor.routes.ts'],
      ['PEDIDOS_VENTA_ROUTES','src/app/features/pedidos-venta/pedidos-venta.routes.ts'],
      ['TRANSFERENCIAS_INVENTARIO_ROUTES','src/app/features/inventario/transferencias.routes.ts'],
      ['CONTEOS_INVENTARIO_ROUTES','src/app/features/inventario/conteos.routes.ts'],
      ['RESERVAS_INVENTARIO_ROUTES','src/app/features/inventario/reservas.routes.ts'],
      ['CUENTAS_POR_COBRAR_ROUTES','src/app/features/finanzas/cuentas-por-cobrar/cuentas-por-cobrar.routes.ts'],
      ['CUENTAS_POR_PAGAR_ROUTES','src/app/features/finanzas/cuentas-por-pagar/cuentas-por-pagar.routes.ts']
    ] as const;
    function actualSpreads(path:string,variable:string):string[]{
      const source=ts.createSourceFile(path,readFileSync(path,'utf8'),ts.ScriptTarget.Latest,true,ts.ScriptKind.TS);
      const declaration=source.statements
        .filter(ts.isVariableStatement)
        .flatMap(stmt=>[...stmt.declarationList.declarations])
        .find(decl=>ts.isIdentifier(decl.name)&&decl.name.text===variable);
      expect(declaration,variable+' debe existir en '+path).toBeDefined();
      const init=declaration?.initializer;
      expect(init && ts.isArrayLiteralExpression(init),variable+' debe ser array literal').toBeTruthy();
      if(!init || !ts.isArrayLiteralExpression(init))throw new Error('Router AST no verificable: '+variable);
      return init.elements.filter(ts.isSpreadElement)
        .map(element=>{
          expect(ts.isIdentifier(element.expression),'Spread no identificable en '+variable).toBe(true);
          return element.expression.getText(source);
        });
    }
    const reachable=new Set(actualSpreads('src/app/app.routes.ts','routes'));
    for(let step=0;step<modules.length;step++){
      for(const [name,path] of modules){
        if(!reachable.has(name))continue;
        for(const nested of actualSpreads(path,name))reachable.add(nested);
      }
    }
    const missing=modules.filter(([name])=>!reachable.has(name)).map(([name])=>name);
    expect(missing,'Arrays importados muertos: login por wildcard no demuestra authGuard').toEqual([]);
    expect(modules.length).toBe(8);
    console.log('[C15-04.M05.04 ROUTER_REACHABILITY_AST]',JSON.stringify({
      source:'app.routes.ts + 8 modulos',reachable:modules.length,
      scope:'composicion estatica + negativas anonimas A0.22; JWT/RBAC tenant A/B NO_MEDIDO'
    }));
  });


  // A0.87 — fallos de sesion API simulados; Chromium real, NO prueba JWT firmado.
  // El texto de error privado y las cinco superficies no deben filtrarse tras HTTP 500/503.
  test('sesion 500/503: sin fuga privada ni mutaciones en 375/1280',async({context})=>{
    test.setTimeout(120_000);
    for(const status of [500,503]){
      for(const width of [375,1280]){
        const page=await context.newPage();
        const writes:string[]=[];
        try{
          await page.setViewportSize({width,height:800});
          await auth(page,status);
          page.on('request',req=>{
            if(!['GET','HEAD','OPTIONS'].includes(req.method()))writes.push(req.method());
          });
          await page.goto('/plataforma/auditoria-ux-v5');
          await expect(page.locator('[data-testid="ux-surface"]')).toHaveCount(0);
          await expect(page.getByText('PRIVATE_ERROR_DO_NOT_RENDER')).toHaveCount(0);
          await noOverflow(page);
          expect(writes,'sesion fallida: cero escrituras').toEqual([]);
        }finally{
          await page.close();
        }
      }
    }
  });


  // A0.88 — sesion 401/429 simulada; las aserciones corren en Chromium real.
  // No es prueba de JWT firmado, roles del backend ni persistencia MySQL.
  test('sesion 401/429: sin render privado ni mutaciones 375/1280',async({context})=>{
    test.setTimeout(120_000);
    for(const status of [401,429]){
      for(const width of [375,1280]){
        const page=await context.newPage();
        const writes:string[]=[];
        try{
          await page.setViewportSize({width,height:800});
          await auth(page,status);
          page.on('request',req=>{
            if(!['GET','HEAD','OPTIONS'].includes(req.method()))writes.push(req.method()+' '+req.url());
          });
          await page.goto('/plataforma/auditoria-ux-v5');
          await expect(page.locator('[data-testid="ux-surface"]')).toHaveCount(0);
          await expect(page.getByText('PRIVATE_ERROR_DO_NOT_RENDER')).toHaveCount(0);
          await noOverflow(page);
          expect(writes,'HTTP '+status+' no autoriza mutaciones').toEqual([]);
        }finally{
          await page.close();
        }
      }
    }
  });


  // A0.89: regresion adversarial de contratos de sesion HTTP 200.
  // Browser real + respuestas simuladas; NO acredita JWT firmado ni MySQL.
  test('sesion 200 malformada y data nula: sin UI privada ni mutaciones',async({context})=>{
    test.setTimeout(120_000);
    const escenarios=[
      {nombre:'json-roto',body:'{"success":true,"data":'},
      {nombre:'exito-sin-identidad',body:JSON.stringify({success:true,data:null,message:'PRIVATE_ERROR_DO_NOT_RENDER'})}
    ];
    for(const escenario of escenarios){
      for(const width of [375,1280]){
        const page=await context.newPage();
        const writes:string[]=[];
        let intercepted=0;
        try{
          await page.setViewportSize({width,height:800});
          await page.addInitScript(()=>{
            localStorage.setItem('solqaryn_token','c1504m0504-no-jwt');
            localStorage.setItem('solqaryn_expira_en','2099-01-01T00:00:00Z');
          });
          await page.route(/\/plataforma\/sesion(?:\?|$)/,async route=>{
            if(route.request().method()==='OPTIONS'){
              await route.fulfill({status:204,headers});return;
            }
            intercepted++;
            await route.fulfill({status:200,headers,contentType:'application/json',body:escenario.body});
          });
          page.on('request',request=>{
            if(!['GET','HEAD','OPTIONS'].includes(request.method())){
              writes.push(request.method()+' '+request.url());
            }
          });
          await page.goto('/plataforma/auditoria-ux-v5',{waitUntil:'domcontentloaded'});
          await expect.poll(()=>intercepted,{timeout:10000}).toBeGreaterThan(0);
          await expect(page.locator('[data-testid="ux-surface"]')).toHaveCount(0);
          await expect(page.getByText('PRIVATE_ERROR_DO_NOT_RENDER')).toHaveCount(0);
          await noOverflow(page);
          expect(writes,'HTTP 200 sin identidad valida no permite mutaciones').toEqual([]);
        }finally{
          await page.close();
        }
      }
    }
  });


  // V23 A0.92: complementar evidencia A091 con tres rutas publicas distintas.
  // Test-only: Chromium autentico, sin JWT simulado, sin HTTP mutante y sin certificacion WCAG global.
  test('storefront V23 A092: 15 capturas ofertas carrito cuenta en cinco anchos',async({page},testInfo)=>{
    test.setTimeout(240_000);
    const rutas:[string,string][]=[
      ['/tienda/ofertas','#catalogo-productos'],
      ['/tienda/carrito','#carrito-principal'],
      ['/tienda/cuenta','#cuenta-principal']
    ];
    const escrituras:string[]=[];
    page.on('request',req=>{
      if(!['GET','HEAD','OPTIONS'].includes(req.method()))escrituras.push(req.method()+' '+req.url());
    });
    for(const width of [320,390,768,1280,1440]){
      await page.setViewportSize({width,height:840});
      for(const [ruta,destino] of rutas){
        await test.step('A092 '+width+'px '+ruta,async()=>{
          await page.goto(ruta,{waitUntil:'domcontentloaded'});
          await expect(page.locator('main'+destino)).toBeVisible();
          await expect(page.getByRole('heading',{level:1})).toHaveCount(1);
          const salto=page.locator('a.skip-link').first();
          await expect(salto).toHaveAttribute('href',ruta+destino);
          await page.keyboard.press('Tab');
          await expect(salto).toBeFocused();
          await noOverflow(page);
          const slug=ruta.replaceAll('/','_').replace(/^_/,'');
          const captura=await page.screenshot({
            path:testInfo.outputPath('v23-a092-'+slug+'-'+width+'.png'),
            fullPage:true
          });
          expect(captura.byteLength,'PNG real no trivial').toBeGreaterThan(2000);
        });
      }
    }
    expect(escrituras,'storefront de lectura sin POST/PUT/PATCH/DELETE').toEqual([]);
  });



  // V23 A0.93: real Chromium text-resize probe, not a claim of native browser zoom or WCAG audit.
  // The test enlarges root text to 200% without mutating Angular runtime or backend.
  test('V23 A093: texto raiz 200% login tienda 5 anchos y sin overflow',async({context},testInfo)=>{
    test.setTimeout(300_000);
    const rutas:[string,string][]=[['/login','#login-title'],['/tienda','#contenido-principal']];
    for(const width of [320,390,768,1280,1440]){
      for(const [ruta,selector] of rutas){
        const current=await context.newPage();
        const writes:string[]=[];
        try{
          await current.setViewportSize({width,height:840});
          current.on('request',r=>{
            if(!['GET','HEAD','OPTIONS'].includes(r.method()))writes.push(r.method()+' '+r.url());
          });
          await current.goto(ruta,{waitUntil:'domcontentloaded'});
          const original=await current.locator('html').evaluate(el=>parseFloat(getComputedStyle(el).fontSize));
          expect(original,'tamano de raiz CSS real').toBeGreaterThan(0);
          await current.addStyleTag({content:'html { font-size: 200% !important; }'});
          const resized=await current.locator('html').evaluate(el=>parseFloat(getComputedStyle(el).fontSize));
          expect(resized,'200% CSS text resize efectivamente aplicado').toBeGreaterThanOrEqual(original*1.9);
          await expect(current.locator(selector)).toBeVisible();
          // /login expone h2#login-title por contrato; la tienda publica expone h1.
          // Conservar la verificacion de heading real por ruta, sin fabricar un h1 para login.
          const heading = ruta==='/login' ? current.locator('h2#login-title') : current.locator('h1');
          await expect(heading,'jerarquia de heading correspondiente a ruta').toHaveCount(1);
          if(ruta==='/tienda'){
            await current.keyboard.press('Tab');
            await expect(current.locator('a.skip-link').first()).toBeFocused();
          }
          // A0.96: comprobacion causal del reflow de enlaces /tienda
          // a raiz CSS 200% (no equivale a zoom nativo).
          if (ruta === '/tienda' && width <= 390) {
            const sections = current.locator('.section-head');
            await expect(sections).toHaveCount(2);
            for (const section of await sections.all()) {
              const link = section.locator(':scope > a.text-link');
              await expect(link).toBeVisible();
              const linkBox = await link.boundingBox();
              const titleBox = await section.locator('h2').boundingBox();
              expect(linkBox, 'enlace con caja real').not.toBeNull();
              expect(titleBox, 'titulo con caja real').not.toBeNull();
              expect(linkBox!.x, 'enlace empieza en viewport').toBeGreaterThanOrEqual(-1);
              expect(linkBox!.x + linkBox!.width, 'enlace termina en viewport').toBeLessThanOrEqual(width + 1);
              expect(linkBox!.y, 'enlace debajo del titulo, sin superposicion').toBeGreaterThanOrEqual(titleBox!.y + titleBox!.height - 1);
            }
          }
          await noOverflow(current);
          if (ruta === '/login') {
            // El scrollWidth por sí solo no garantiza que el formulario quede usable.
            // Los campos reales de usuario y clave deben caber sin recorte horizontal.
            for (const campo of ['nombreUsuario', 'password']) {
              const input = current.locator('input[formcontrolname="' + campo + '"]');
              await expect(input).toBeVisible();
              const box = await input.boundingBox();
              expect(box, campo + ' debe tener caja visible').not.toBeNull();
              expect(box!.x, campo + ' comienza dentro del viewport').toBeGreaterThanOrEqual(-1);
              expect(box!.x + box!.width, campo + ' termina dentro del viewport').toBeLessThanOrEqual(width + 1);
            }
          }
          const slug=ruta.replaceAll('/','_').replace(/^_/,'');
          const capture=await current.screenshot({
            path:testInfo.outputPath('v23-a093-'+slug+'-text200-'+width+'.png'),
            fullPage:true,animations:'disabled'
          });
          expect(capture.byteLength,'PNG real de texto ampliado').toBeGreaterThan(2000);
          expect(writes,'lectura sin requests mutantes').toEqual([]);
        }finally{
          await current.close();
        }
      }
    }
  });

  // V23 A0.97: extension de A0.92 (cinco viewports) a texto CSS raiz 200%.
  // Esta prueba usa Chromium real; no representa browser zoom nativo ni auditoria WCAG global.
  test('V23 A097: oferta carrito y cuenta reflow a texto CSS 200% en cinco viewports',async({context},testInfo)=>{
    test.setTimeout(300_000);
    const rutas:[string,string][]=[
      ['/tienda/ofertas','#catalogo-productos'],
      ['/tienda/carrito','#carrito-principal'],
      ['/tienda/cuenta','#cuenta-principal']
    ];
    for(const width of [320,390,768,1280,1440]){
      for(const [ruta,selector] of rutas){
        const current=await context.newPage();
        const escrituras:string[]=[];
        try{
          await current.setViewportSize({width,height:840});
          current.on('request',r=>{
            if(!['GET','HEAD','OPTIONS'].includes(r.method()))escrituras.push(r.method()+' '+r.url());
          });
          await current.goto(ruta,{waitUntil:'domcontentloaded'});
          await expect(current.locator('main'+selector)).toBeVisible();
          const original=await current.locator('html').evaluate(el=>parseFloat(getComputedStyle(el).fontSize));
          expect(original,'fuente raiz inicial verificable').toBeGreaterThan(0);
          await current.addStyleTag({content:'html { font-size: 200% !important; }'});
          const resized=await current.locator('html').evaluate(el=>parseFloat(getComputedStyle(el).fontSize));
          expect(resized,'la fuente raiz debe ampliarse realmente al doble').toBeGreaterThanOrEqual(original*1.9);
          await expect(current.getByRole('heading',{level:1})).toHaveCount(1);
          const salto=current.locator('a.skip-link').first();
          await expect(salto).toHaveAttribute('href',ruta+selector);
          await current.keyboard.press('Tab');
          await expect(salto,'skip-link accesible por teclado sin .focus()').toBeFocused();
          // A0.98: no basta el foco; activar con Enter y comprobar destino real bajo CSS 200%.
          await current.keyboard.press('Enter');
          await expect.poll(()=>current.evaluate(()=>location.pathname)).toBe(ruta);
          await expect.poll(()=>current.evaluate(()=>location.hash)).toBe(selector);
          await expect(current.locator('main'+selector)).toHaveAttribute('tabindex','-1');
          await expect(current.locator('main'+selector)).toBeVisible();
          // A0.99: el hash correcto no basta; Enter debe transferir el foco al main real.
          await expect(current.locator('main'+selector),'foco de salto real tras Enter, sin trampa en enlace').toBeFocused();
          const mainBox=await current.locator('main'+selector).boundingBox();
          expect(mainBox,'main principal tangible').not.toBeNull();
          expect(mainBox!.x,'main empieza en viewport').toBeGreaterThanOrEqual(-1);
          expect(mainBox!.x+mainBox!.width,'main termina en viewport').toBeLessThanOrEqual(width+1);
          await noOverflow(current);
          const captura=await current.screenshot({
            path:testInfo.outputPath('v23-a097-'+ruta.replaceAll('/','_').replace(/^_/,'')+'-text200-'+width+'.png'),
            fullPage:true,animations:'disabled'
          });
          expect(captura.byteLength,'captura PNG real').toBeGreaterThan(2000);
          expect(escrituras,'cero HTTP mutante en lectura publica').toEqual([]);
        }finally{await current.close();}
      }
    }
  });

});
