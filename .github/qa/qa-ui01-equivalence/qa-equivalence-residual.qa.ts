import { test, expect } from '@playwright/test';
import type { Page } from '@playwright/test';
import { bind, lists, listRecovery, reportRecovery } from './qa-equivalence-browser.mjs';

const apiOrigin='http://127.0.0.1:5005',frontendOrigin='http://127.0.0.1:4200';
if(process.env.CI!=='true'||process.env.GITHUB_REPOSITORY!=='solqaryn/Solqaryn'||
   process.env.GITHUB_REF!=='refs/heads/qa'||process.env.E2E_TENANT_ID!=='1'||
   process.env.PHASE7_API_URL!==apiOrigin||process.env.PLAYWRIGHT_TEST_BASE_URL!==frontendOrigin||
   !/^Server=127\.0\.0\.1;Port=3306;Database=solqaryn_qa_route_audit;User=root;Password=[^;]+;SslMode=Required;$/.test(process.env.ConnectionStrings__DefaultConnection||'')){
  throw Error('QA residual requires the isolated runner');
}
async function uiLogin(page:Page){
  const password=process.env.PHASE7_ADMIN_PASSWORD;
  if(!password)throw Error('Missing disposable password');
  await page.setViewportSize({width:1280,height:900});
  await page.goto('/login');
  await page.locator('input[formcontrolname="nombreUsuario"]').fill(process.env.PHASE7_ADMIN_USERNAME!);
  await page.locator('input[formcontrolname="password"]').fill(password);
  await page.locator('button[type="submit"]').click();
  await page.waitForURL(u=>u.pathname==='/dashboard',{timeout:30000});
  await expect(page.locator('nav[aria-label="Navegación principal"]')).toBeAttached();
}
for(const c of lists){
  test('equivalence residual '+c.tag,async({page})=>{
    test.setTimeout(180000);
    await uiLogin(page);
    await listRecovery(page,bind('local',1),c);
  });
}
test('equivalence residual reportes',async({page})=>{
  test.setTimeout(180000);
  await uiLogin(page);
  await reportRecovery(page,bind('local',1));
});
