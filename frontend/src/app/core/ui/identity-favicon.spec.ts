import { actualizarFaviconIdentidad, calcularEncuadreCircular } from './identity-favicon';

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


describe('encuadre de arte sin margen vacío',()=>{
  const imagen=(w:number,h:number,paint:(x:number,y:number)=>number[])=>{
    const data=new Uint8ClampedArray(w*h*4);
    for(let y=0;y<h;y++)for(let x=0;x<w;x++)data.set(paint(x,y),(y*w+x)*4);
    return data;
  };
  it('amplía un emblema circular contenido en una fotografía rectangular sin cortar el anillo',()=>{
    const w=62,h=80,cx=31,cy=41,radio=26;
    const data=imagen(w,h,(x,y)=>Math.abs(Math.hypot(x+.5-cx,y+.5-cy)-radio)<1.1?[255,80,20,255]:[0,0,0,255]);
    const f=calcularEncuadreCircular(data,w,h);
    expect(f.ajustado).toBe(true);expect(f.cx).toBeCloseTo(cx,0);expect(f.cy).toBeCloseTo(cy,0);
    expect(f.radio).toBeGreaterThan(radio);expect(f.radio).toBeLessThan(radio+3);
    expect(f.radio).toBeLessThan(Math.hypot(w,h)/2*.6);
  });
  it('retiene el arte rectangular íntegro aunque haya margen uniforme',()=>{
    const w=80,h=40,data=imagen(w,h,(x,y)=>x>=15&&x<65&&y>=5&&y<35?[240,80,10,255]:[0,0,0,255]);
    const f=calcularEncuadreCircular(data,w,h);expect(f.ajustado).toBe(true);
    expect(f.radio).toBeGreaterThan(Math.hypot(24.5,14.5));
  });
  it('no adivina márgenes en una foto con esquinas distintas',()=>{
    const w=24,h=24,data=imagen(w,h,(x,y)=>[x*10,y*10,150,255]);
    const f=calcularEncuadreCircular(data,w,h);expect(f.ajustado).toBe(false);
    expect(f.radio).toBeCloseTo(Math.hypot(w,h)/2);
  });
});
