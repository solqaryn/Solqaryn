import type { Page } from '@playwright/test';

export interface AuditEvidence {
  icons: { material: number; institucional: number; otherSvg: number; controls: number };
  focusSteps: number;
  namedControls: number;
  findings: { rule: string; count: number }[];
}

export async function auditQaUi02(page: Page): Promise<AuditEvidence> {
  const root = page.locator('body');
  const tree = await root.ariaSnapshot();
  const entries = tree.split('\n');
  const actionable = /^\s*- (?:button|link|checkbox|radio|switch|combobox|textbox|spinbutton|slider|searchbox)(?=\s|:|$)/;
  const named = /^\s*- (?:button|link|checkbox|radio|switch|combobox|textbox|spinbutton|slider|searchbox) "(?:[^"\\]|\\.)+"/;
  const controls = entries.filter(line => actionable.test(line));
  const unnamed = controls.filter(line => !named.test(line) || /^\s*- \w+ "\s*"/.test(line)).length;
  const visual = await page.evaluate(() => {
    const visible = (el: Element) => {
      const box = el.getBoundingClientRect(), style = getComputedStyle(el);
      return box.width > 0 && box.height > 0 && style.visibility === 'visible' && style.display !== 'none';
    };
    const icons = { material: 0, institucional: 0, otherSvg: 0, controls: 0 };
    let clipping = 0, center = 0;
    const visited = new Set<Element>();
    for (const icon of Array.from(document.querySelectorAll('mat-icon, svg:not(mat-icon svg)')).filter(visible)) {
      if (icon.matches('mat-icon')) icons.material++;
      else if (icon.matches('svg.shell-icon')) icons.institucional++;
      else icons.otherSvg++;
      const control = icon.closest('button, a[href], [role="button"], [role="link"]');
      if (!control || !visible(control)) continue;
      visited.add(control);
      const a = icon.getBoundingClientRect(), b = control.getBoundingClientRect();
      if (a.left < b.left - 2 || a.top < b.top - 2 || a.right > b.right + 2 || a.bottom > b.bottom + 2) clipping++;
      if (control.matches('.shell-icon-button, .mat-mdc-icon-button') &&
          Math.abs((a.top + a.bottom - b.top - b.bottom) / 2) > 3) center++;
    }
    icons.controls = visited.size;
    return { icons, clipping, center, lang: (document.documentElement.lang || '').toLowerCase() };
  });
  const findings: AuditEvidence['findings'] = [];
  const add = (rule: string, count: number) => { if (count > 0) findings.push({ rule, count }); };
  add('nombre-accesible-de-control', unnamed);
  add('icono-recortado-o-fuera-del-control', visual.clipping);
  add('icono-institucional-descentrado-vertical', visual.center);
  add('idioma-documento-ausente', visual.lang ? 0 : 1);
  const isLogin = new URL(page.url()).pathname === '/login';
  const mains = entries.filter(line => /^\s*- main(?=\s|:|$)/.test(line)).length;
  add('landmark-principal', !isLogin && mains !== 1 ? 1 : 0);
  let focusSteps = 0, hiddenStops = 0, bodyStops = 0;
  for (let i = 0; i < Math.min(8, Math.max(1, controls.length)); i++) {
    await page.keyboard.press('Tab');
    const state = await page.evaluate(() => {
      const node = document.activeElement;
      if (!node || node === document.body || node === document.documentElement) return 'body';
      const style = getComputedStyle(node), rect = node.getBoundingClientRect();
      return node.closest('[inert], [aria-hidden="true"]') || style.visibility !== 'visible' ||
        rect.width <= 0 || rect.height <= 0 ? 'hidden' : 'visible';
    });
    if (state === 'visible') focusSteps++;
    else if (state === 'hidden') hiddenStops++;
    else bodyStops++;
  }
  add('foco-en-elemento-oculto', hiddenStops);
  add('sin-parada-visible-de-teclado', controls.length && !focusSteps && bodyStops ? 1 : 0);
  return { icons: visual.icons, focusSteps, namedControls: controls.length - unnamed, findings };
}
