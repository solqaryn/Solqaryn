import type { Locator } from '@playwright/test';

// WCAG text contrast for opaque CSS colours. Unsupported compositions are
// counted as indeterminate, never certified by this measurement.
export async function auditCssTextContrast(root: Locator) {
  return root.evaluate(root => {
    const rgb = (value: string): number[] | null => {
      const m = /^rgba?\(\s*(\d+(?:\.\d+)?)\s*,\s*(\d+(?:\.\d+)?)\s*,\s*(\d+(?:\.\d+)?)(?:\s*,\s*(\d+(?:\.\d+)?))?\s*\)$/.exec(value);
      if (!m) return null;
      const channels = m.slice(1, 4).map(Number);
      const alpha = m[4] === undefined ? 1 : Number(m[4]);
      return channels.every(v => v >= 0 && v <= 255) && alpha >= 0 && alpha <= 1
        ? [...channels, alpha] : null;
    };
    const luminancia = (v: number[]) => {
      const [r, g, b] = v.slice(0, 3).map(n => {
        const s = n / 255;
        return s <= .04045 ? s / 12.92 : ((s + .055) / 1.055) ** 2.4;
      });
      return .2126 * r + .7152 * g + .0722 * b;
    };
    const ratio = (a: number[], b: number[]) => {
      const x = luminancia(a), y = luminancia(b);
      return (Math.max(x, y) + .05) / (Math.min(x, y) + .05);
    };
    let evaluados = 0, ocultos = 0, deshabilitados = 0, fueraDeMuestra = 0;
    const indeterminados: Record<string, number> = {};
    const fallos: { ordinal: number; tag: string; ratio: number; minimo: number; fg: number[]; bg: number[] }[] = [];
    const noMedido = (razon: string) => { indeterminados[razon] = (indeterminados[razon] ?? 0) + 1; };
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    let node: Node | null;
    let ordinal = 0;
    while ((node = walker.nextNode())) {
      if (!node.textContent?.trim()) continue;
      const el = node.parentElement;
      if (!el) continue;
      ordinal++;
      if (!el.closest('h1,h2,h3,h4,h5,h6,p,li,button,a,td,th,dt,dd,label,strong,small,span') ||
          el.closest('script,style,svg,mat-icon,[aria-hidden="true"]')) {
        fueraDeMuestra++; continue;
      }
      const rect = document.createRange();
      rect.selectNodeContents(node);
      const style = getComputedStyle(el);
      if (style.visibility !== 'visible' ||
          !Array.from(rect.getClientRects()).some(r => r.width > 1 && r.height > 1)) {
        ocultos++; continue;
      }
      if (el.closest(':disabled,[aria-disabled="true"]')) { deshabilitados++; continue; }
      const fg = rgb(style.color);
      if (!fg || fg[3] !== 1 || style.webkitTextFillColor !== style.color ||
          style.textShadow !== 'none') { noMedido('foreground'); continue; }
      let bg: number[] | null = null;
      let motivo = '';
      for (let p: Element | null = el; p; p = p.parentElement) {
        const css = getComputedStyle(p);
        if (css.opacity !== '1' || css.filter !== 'none' ||
            css.mixBlendMode !== 'normal' || css.backdropFilter !== 'none') {
          motivo = 'composicion'; break;
        }
        if (bg) continue;
        if (css.backgroundImage !== 'none') { motivo = 'imagen_o_gradiente'; break; }
        const color = rgb(css.backgroundColor);
        if (!color) { motivo = 'fondo_no_rgb'; break; }
        if (color[3] === 1) bg = color;
        else if (color[3] !== 0) { motivo = 'fondo_translucido'; break; }
      }
      if (motivo || !bg) { noMedido(motivo || 'fondo_no_resuelto'); continue; }
      const size = parseFloat(style.fontSize);
      const weight = parseFloat(style.fontWeight);
      if (!Number.isFinite(size) || !Number.isFinite(weight)) { noMedido('fuente'); continue; }
      const minimo = size >= 24 || (weight >= 700 && size >= 18.6667) ? 3 : 4.5;
      const valor = ratio(fg, bg);
      evaluados++;
      if (valor < minimo) fallos.push({ ordinal, tag: el.tagName.toLowerCase(),
        ratio: Number(valor.toFixed(4)), minimo, fg, bg });
    }
    return { evaluados, ocultos, deshabilitados, fueraDeMuestra, indeterminados, fallos,
      controlPositivo: ratio([0,0,0], [255,255,255]),
      controlNegativo: ratio([119,119,119], [255,255,255]),
      total: ordinal };
  });
}
