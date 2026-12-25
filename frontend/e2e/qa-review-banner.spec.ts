import { expect, test } from '@playwright/test';
import { RESPONSIVE_VIEWPORTS } from '../src/app/testing/qa-responsive-catalog';

// UI fixture only. All auth/API replies are intercepted on the isolated local server.
test('QA revisión temporal: aviso y regreso sin desbordes a 16 anchos', async ({page}) => {
  const nombre = 'Empresa QA con nombre institucional deliberadamente largo para comprobar el ajuste del aviso y su botón';
  const api = 'http://localhost:5005';
  const ok = (data: unknown) => ({success:true,message:'OK',errors:[],data});
  await page.addInitScript(() => {
    const jwt = 'fixture.' + btoa(JSON.stringify({id:1,empresaEntrada:9,revisionPlataforma:'0123456789abcdef0123456789abcdef'})) + '.fixture';
    localStorage.setItem('solqaryn_token',jwt);
    localStorage.setItem('solqaryn_user','qa_visual_revision');
    localStorage.setItem('solqaryn_nombre_completo','QA Visual');
    localStorage.setItem('solqaryn_rol','Revisión');
    localStorage.setItem('solqaryn_expira_en','2099-12-31T23:59:59Z');
    localStorage.setItem('solqaryn_empresa_solicitada_id','9');
  });
  await page.route(url => url.origin === api, async route => {
    const path = new URL(route.request().url()).pathname;
    if (path === '/tenant-context/9')
      return route.fulfill({json:ok({usuarioId:1,empresaId:9,rolId:1,rolNombre:'Revisión',esAdministrador:false,esRevisionPlataforma:true})});
    if (path === '/tenant-context/9/identidad')
      return route.fulfill({json:ok({empresaId:9,nombre,logoUrl:null})});
    if (path === '/permisos/mis-permisos/empresa/9')
      return route.fulfill({json:ok({rol:'Revisión',esAdministrador:false,permisos:['Dashboard:Ver']})});
    return route.fulfill({json:ok({})});
  });
  await page.goto('/perfil');
  const banner=page.getByRole('region',{name:'Revisión temporal de plataforma'});
  const button=banner.getByRole('button',{name:'Volver a plataforma'});
  await expect(banner).toBeVisible();
  await expect(button).toHaveAttribute('title','Volver a plataforma');
  await expect(button.locator('svg[aria-hidden=true]')).toHaveCount(1);
  await expect(button).toHaveText('');
  await expect(banner.getByRole('status')).toContainText(nombre);
  for (const viewport of RESPONSIVE_VIEWPORTS) {
    await page.setViewportSize({width:viewport.width,height:viewport.height});
    await expect(button).toBeVisible();
    const bounds = await banner.evaluate(el => {
      const b=el.getBoundingClientRect();
      const btn=el.querySelector('button')!;
      const rect=btn.getBoundingClientRect();
      return {left:b.left,right:b.right,buttonLeft:rect.left,buttonRight:rect.right, buttonWidth:rect.width,buttonHeight:rect.height, scrollWidth:btn.scrollWidth,clientWidth:btn.clientWidth};
    });
    expect(bounds.left).toBeGreaterThanOrEqual(-1);
    expect(bounds.right).toBeLessThanOrEqual(viewport.width+1);
    expect(bounds.buttonLeft).toBeGreaterThanOrEqual(bounds.left-1);
    expect(bounds.buttonRight).toBeLessThanOrEqual(bounds.right+1);
    expect(bounds.scrollWidth).toBeLessThanOrEqual(bounds.clientWidth+1);
    expect(bounds.buttonHeight).toBeGreaterThanOrEqual(40);
    expect(bounds.buttonWidth).toBeGreaterThanOrEqual(40);
    expect(Math.abs(bounds.buttonWidth-bounds.buttonHeight)).toBeLessThanOrEqual(1);
  }
  await button.focus();
  await expect(button).toBeFocused();
});
