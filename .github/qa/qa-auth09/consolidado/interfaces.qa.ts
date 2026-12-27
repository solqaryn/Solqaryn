import {test,expect,Page} from '@playwright/test';
import {mkdirSync} from 'node:fs';
const front='http://127.0.0.1:4200',api='http://127.0.0.1:5005';
if(process.env.CI!=='true'||process.env.GITHUB_REPOSITORY!=='solqaryn/Solqaryn'||process.env.GITHUB_REF!=='refs/heads/qa'||process.env.PHASE7_API_URL!==api||process.env.PLAYWRIGHT_TEST_BASE_URL!==front||!/^Server=127\.0\.0\.1;Port=3306;Database=solqaryn_qa_route_audit;User=root;Password=[^;]+;SslMode=Required;$/.test(process.env.ConnectionStrings__DefaultConnection||''))throw Error('QA isolated only');
const out='test-results/qa-auth09-consolidado';
mkdirSync(out,{recursive:true});
async function login(page:Page,scope:'plataforma'|'empresa'){
 const user=(scope==='plataforma'?process.env.SeedAdmin__Username:process.env.PHASE7_BROWSER_ADMIN_USERNAME)!;
 const password=process.env.PHASE7_ADMIN_PASSWORD!;
 expect(user&&password&&process.env.SeedAdmin__Username!==process.env.PHASE7_BROWSER_ADMIN_USERNAME).toBeTruthy();
 const active=page.context();
 // No external network, no modifications outside the runner. Authentication and readback are real.
 await active.route('**/*',async route=>{
  const u=new URL(route.request().url()),m=route.request().method();
  if(![front,api,'http://localhost:5005'].includes(u.origin))return route.abort();
  if(['GET','HEAD','OPTIONS'].includes(m)||(m==='POST'&&['/auth/login','/auth/renovar','/auth/seleccionar-empresa','/auth/actividad'].includes(u.pathname)))return route.continue();
  return route.abort();
 });
 await page.goto('/login');
 await page.locator('input[formcontrolname="nombreUsuario"]').fill(user);
 await page.locator('input[formcontrolname="password"]').fill(password);
 const response=page.waitForResponse(r=>['127.0.0.1','localhost'].includes(new URL(r.url()).hostname)&&new URL(r.url()).pathname==='/auth/login'&&r.request().method()==='POST',{timeout:45000});
 await page.locator('button[type=submit]').click();
 const r=await response;
 expect(r.ok()).toBe(true);const login=await r.json();
 expect(login.success).toBe(true);expect(!!login.data?.token).toBe(true);
 expect(login.data?.sesionPlataforma===true).toBe(scope==='plataforma');
 if(scope==='empresa')expect(login.data?.empresaEntradaId).toBe(1);
 await page.waitForURL(u=>u.pathname!=='/login',{timeout:45000});
 await expect(page.locator('.brand:not(:has(.brand-status))')).toBeVisible();
}
async function capture(page:Page,scope:string,label:string){
 for(const width of [390,768,1280,1920,2560]){
  await page.setViewportSize({width,height:900});
  await expect.poll(()=>page.evaluate(()=>document.documentElement.scrollWidth-innerWidth)).toBeLessThanOrEqual(2);
  const sections=page.locator('.settings-section:visible,.tenant-settings-section:visible,.perfil-layout:visible');
  for(const s of await sections.all()) expect(await s.evaluate(el=>el.scrollWidth<=el.clientWidth+2)).toBe(true);
  if([390,1280,1920].includes(width))await page.screenshot({path:out+'/'+scope+'-'+label+'-'+width+'.png',fullPage:true,mask:[page.locator('input,textarea,tbody,.user-copy,.user-avatar,.identidad-resumen,.mat-mdc-select-value')]});
 }
}
test('Empresa: sesión auténtica, marca, navegación, usuarios, roles, configuración y perfil',async({page})=>{
 test.setTimeout(180000);
 await login(page,'empresa');
 const name=(await page.locator('.user-company').innerText()).trim();
 expect(name.length).toBeGreaterThan(0);
 await expect(page.locator('.brand')).toContainText(name);
 await expect.poll(()=>page.title()).toContain(name);
 for(const [route,label,selector] of [['/dashboard','dashboard','app-root main'],['/usuarios','usuarios','app-root main'],['/roles','roles','app-root main'],['/configuracion','configuracion','app-empresa-configuracion-tenant-card'],['/perfil','perfil','.perfil-layout']]){
  await page.goto(route);
  await expect(page.locator(selector).first()).toBeVisible({timeout:30000});
  await expect(page.locator('.user-company')).toHaveText(name);
  await expect(page.locator('app-alert-dialog')).toHaveCount(0);
  await capture(page,'empresa',label);
 }
});
test('Plataforma: sesión auténtica, identidad global y configuración sin alerta inicial',async({page})=>{
 test.setTimeout(180000);
 await login(page,'plataforma');
 await expect(page.locator('.user-company')).toHaveCount(0);
 await page.goto('/plataforma');
 await expect(page.getByRole('heading',{name:'Administración de plataforma',exact:true})).toBeVisible();
 await expect(page.getByRole('button',{name:'Usuarios',exact:true})).toBeEnabled();
 await expect(page.locator('app-alert-dialog')).toHaveCount(0);
 for(const [route,label,selector] of [['/plataforma','dashboard','.platform-hub'],['/plataforma/configuracion','configuracion','.identity-settings-grid'],['/perfil','perfil','.perfil-layout']]){
  await page.goto(route);await expect(page.locator(selector).first()).toBeVisible({timeout:30000});
  await expect(page.locator('app-alert-dialog')).toHaveCount(0);
  await capture(page,'plataforma',label);
 }
});
