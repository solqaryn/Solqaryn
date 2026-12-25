import { actualizarFaviconIdentidad } from './identity-favicon';

describe('favicon por identidad de ámbito verificado', () => {
  let doc: Document;
  const a = 'https://images.example.com/v1/empresa-a.png';
  const b = 'https://images.example.com/v2/empresa-b.png';
  const pngA = 'data:image/png;base64,AAAA';
  const pngB = 'data:image/png;base64,BBBB';
  const render = vi.fn(async (_doc:Document, source:string) => source===a ? pngA : pngB);
  const icono = () => doc.head.querySelector<HTMLLinkElement>('link[rel~="icon"]')!;
  const tick = () => Promise.resolve();
  beforeEach(() => { doc = document.implementation.createHTMLDocument('QA'); render.mockClear(); });

  it('reemplaza la marca previa por un PNG circular renderizado de la identidad', async () => {
    const previo = doc.createElement('link'); previo.rel = 'shortcut icon'; previo.href = a; doc.head.appendChild(previo);
    actualizarFaviconIdentidad(doc, a, render);
    expect(icono().getAttribute('href')).toMatch(/^data:image\/svg\+xml,/);
    await tick();
    expect(render).toHaveBeenCalledWith(doc,a);
    expect(icono().getAttribute('href')).toBe(pngA);
    expect(icono().getAttribute('referrerpolicy')).toBe('no-referrer');
    expect(doc.head.querySelectorAll('link[rel~="icon"]')).toHaveLength(1);
  });
  it('actualiza y no duplica el mismo logo, descarta una respuesta tardía de otra marca', async () => {
    let terminarA!: (value:string) => void;
    const pendiente = new Promise<string>(resolve => terminarA=resolve);
    const renderer = vi.fn((_doc:Document, source:string)=>source===a?pendiente:Promise.resolve(pngB));
    actualizarFaviconIdentidad(doc,a,renderer);
    const original=icono();
    actualizarFaviconIdentidad(doc,a,renderer);
    expect(icono()).toBe(original);
    actualizarFaviconIdentidad(doc,b,renderer);
    await tick(); terminarA(pngA); await tick();
    expect(icono().getAttribute('href')).toBe(pngB);
    expect(doc.head.querySelectorAll('link[rel~="icon"]')).toHaveLength(1);
  });
  it('revocación o URL inválida nunca conserva otra marca ni intenta cargarla', async () => {
    for (const value of [undefined,null,'','javascript:alert(1)','//otra.example/logo.png','http://images.example.com/logo.png','data:text/html;base64,aaaa','https://usuario:clave@images.example.com/a.png']) {
      actualizarFaviconIdentidad(doc,a,render);
      await tick(); render.mockClear();
      actualizarFaviconIdentidad(doc,value,render);
      expect(render).not.toHaveBeenCalled();
      expect(icono().getAttribute('href')).toMatch(/^data:image\/svg\+xml,/);
    }
  });
  it('si la carga falla conserva sólo el icono neutral', async () => {
    const failing=vi.fn(async()=>null);
    actualizarFaviconIdentidad(doc,a,failing);
    await tick(); expect(icono().getAttribute('href')).toMatch(/^data:image\/svg\+xml,/);
  });
});
