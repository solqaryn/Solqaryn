import { actualizarFaviconIdentidad } from './identity-favicon';

describe('favicon por identidad de ámbito verificado', () => {
  let doc: Document;
  const a = 'https://images.example.com/v1/empresa-a.png';
  const b = 'https://images.example.com/v2/empresa-b.png';
  const icono = () => doc.head.querySelector<HTMLLinkElement>('link[rel~="icon"]')!;
  beforeEach(() => { doc = document.implementation.createHTMLDocument('QA'); });

  it('sustituye cualquier logo previo por el de la empresa desde su identidad', () => {
    const previo = doc.createElement('link');
    previo.rel = 'shortcut icon';
    previo.href = 'https://images.example.com/plataforma.png';
    doc.head.appendChild(previo);
    actualizarFaviconIdentidad(doc, a);
    expect(icono().getAttribute('href')).toBe(a);
    expect(icono().getAttribute('referrerpolicy')).toBe('no-referrer');
    expect(doc.head.querySelectorAll('link[rel~="icon"]')).toHaveLength(1);
  });

  it('actualiza la imagen al cambiar el logo y no duplica el mismo icono', () => {
    actualizarFaviconIdentidad(doc, a);
    const original = icono();
    actualizarFaviconIdentidad(doc, a);
    expect(icono()).toBe(original);
    actualizarFaviconIdentidad(doc, b);
    expect(icono()).not.toBe(original);
    expect(icono().getAttribute('href')).toBe(b);
  });

  it('una entrada sin identidad, inválida o revocada nunca conserva otra marca', () => {
    for (const valor of [undefined, null, '', 'javascript:alert(1)', '//otra.example/logo.png', 'http://images.example.com/logo.png', 'data:text/html;base64,aaaa', 'https://usuario:clave@images.example.com/a.png']) {
      actualizarFaviconIdentidad(doc, a);
      actualizarFaviconIdentidad(doc, valor);
      expect(icono().getAttribute('href')).toMatch(/^data:image\/svg\+xml,/);
      expect(icono().getAttribute('href')).not.toContain('empresa-a');
      expect(doc.head.querySelectorAll('link[rel~="icon"]')).toHaveLength(1);
    }
  });

  it('acepta el mismo logo raster válido que utiliza la cabecera pública', () => {
    const raster = 'data:image/png;base64,AAAA';
    actualizarFaviconIdentidad(doc, raster);
    expect(icono().getAttribute('href')).toBe(raster);
  });
});
