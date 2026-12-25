// Neutral, static fallback: never inherit the platform or another tenant's icon.
const NEUTRO = 'data:image/svg+xml,%3Csvg xmlns=%22http://www.w3.org/2000/svg%22 viewBox=%220 0 32 32%22%3E%3Ccircle cx=%2216%22 cy=%2216%22 r=%2211%22 fill=%22none%22 stroke=%22%23838e99%22 stroke-width=%223%22/%3E%3Cpath d=%22M5 16h22M16 5c-6 6-6 16 0 22M16 5c6 6 6 16 0 22%22 fill=%22none%22 stroke=%22%23838e99%22 stroke-width=%222%22/%3E%3C/svg%3E';

function urlLogoSeguro(logo?: string | null): string | null {
  const valor = typeof logo === 'string' ? logo.trim() : '';
  if (!valor || /[\x00-\x20\x7f\\]/.test(valor)) return null;
  if (/^data:image\/(png|jpeg|webp|gif);base64,[A-Za-z0-9+/=]+$/i.test(valor)) return valor;
  if (/^\/(?!\/)[^\\]*$/.test(valor)) return valor;
  try {
    const url = new URL(valor);
    return url.protocol === 'https:' && !url.username && !url.password ? valor : null;
  } catch { return null; }
}

type FaviconRenderer = (doc: Document, source: string) => Promise<string | null>;
const estados = new WeakMap<Document, { source: string | null; link: HTMLLinkElement }>();

export interface EncuadreCircular { cx:number; cy:number; radio:number; fondo:string; ajustado:boolean; }

/** Determine occupied artwork, never the outer empty margin. A nonuniform
 * background fails closed to a fit of the entire original raster. */
export function calcularEncuadreCircular(data: Uint8ClampedArray, w:number, h:number): EncuadreCircular {
  const fallback: EncuadreCircular={cx:w/2,cy:h/2,radio:Math.hypot(w,h)/2,fondo:'#020617',ajustado:false};
  if(w<2||h<2||data.length!==w*h*4) return fallback;
  const corners=[0, (w-1)*4, (h-1)*w*4, (w*h-1)*4];
  const first=corners[0], r=data[first], g=data[first+1], b=data[first+2];
  const transparent=corners.every(i=>data[i+3]<8);
  const uniform=corners.every(i=>data[i+3]>=248 &&
    Math.max(Math.abs(data[i]-r),Math.abs(data[i+1]-g),Math.abs(data[i+2]-b))<=12);
  if(!transparent&&!uniform)return fallback;
  if(uniform)fallback.fondo=`rgb(${r},${g},${b})`;
  const foreground=(i:number)=> data[i+3]>=8&&(transparent||
    data[i+3]<240||Math.max(Math.abs(data[i]-r),Math.abs(data[i+1]-g),Math.abs(data[i+2]-b))>12);
  let left=w,top=h,right=-1,bottom=-1,count=0;
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){if(!foreground((y*w+x)*4))continue;
    left=Math.min(left,x);right=Math.max(right,x);top=Math.min(top,y);bottom=Math.max(bottom,y);count++;}
  if(count<Math.max(16,w*h*0.005))return fallback;
  const cx=(left+right+1)/2,cy=(top+bottom+1)/2;
  let radio=0;
  for(let y=top;y<=bottom;y++)for(let x=left;x<=right;x++)if(foreground((y*w+x)*4))
    radio=Math.max(radio,Math.hypot(x+.5-cx,y+.5-cy));
  // Leave a small antialiasing allowance. Ignore tiny/noisy regions and keep
  // the complete raster if there is no useful empty border to remove.
  radio=Math.max(radio+1,fallback.radio/4);
  return radio<fallback.radio*.95?{cx,cy,radio,fondo:fallback.fondo,ajustado:true}:fallback;
}

/** Fit the complete raster inside a circle; transparent corners survive in PNG. */
export function crearFaviconCircular(doc: Document, source: string): Promise<string | null> {
  return new Promise(resolve => {
    const img = doc.createElement('img');
    if (!source.startsWith('data:')) img.crossOrigin = 'anonymous';
    img.referrerPolicy = 'no-referrer';
    img.onerror = () => resolve(null);
    img.onload = () => {
      try {
        const w = img.naturalWidth, h = img.naturalHeight;
        if (!w || !h) return resolve(null);
        const canvas = doc.createElement('canvas');
        canvas.width = canvas.height = 192;
        const ctx = canvas.getContext('2d');
        if (!ctx) return resolve(null);
        // Use a bounded analysis raster to distinguish actual artwork from
        // transparent or uniform coloured margins. Only the empty border may
        // extend outside the circular mask; all detected artwork stays inside.
        const probe=doc.createElement('canvas');
        const factor=Math.min(1,512/Math.max(w,h));
        probe.width=Math.max(2,Math.round(w*factor)); probe.height=Math.max(2,Math.round(h*factor));
        const pc=probe.getContext('2d',{willReadFrequently:true});
        if(!pc)return resolve(null);
        pc.drawImage(img,0,0,probe.width,probe.height);
        const fit=calcularEncuadreCircular(pc.getImageData(0,0,probe.width,probe.height).data,probe.width,probe.height);
        ctx.beginPath(); ctx.arc(96,96,95,0,Math.PI*2); ctx.clip();
        ctx.fillStyle=fit.fondo; ctx.fillRect(0,0,192,192);
        const scale=93/fit.radio*Math.min(probe.width/w,probe.height/h);
        ctx.drawImage(img,96-fit.cx/probe.width*w*scale,96-fit.cy/probe.height*h*scale,w*scale,h*scale);
        resolve(canvas.toDataURL('image/png'));
      } catch { resolve(null); } // CORS/invalid image: neutral; never another tenant.
    };
    img.src = source;
  });
}

/** Use only the verified active identity. Never retain a stale asynchronous result. */
export function actualizarFaviconIdentidad(doc: Document, logo?: string | null,
  render: FaviconRenderer = crearFaviconCircular): void {
  const source = urlLogoSeguro(logo);
  const anterior = estados.get(doc);
  if (anterior?.source === source && anterior.link.isConnected &&
      doc.head.querySelectorAll('link[rel~="icon"]').length === 1) return;

  doc.head.querySelectorAll('link[rel~="icon"]').forEach(link => link.remove());
  const link = doc.createElement('link');
  link.rel = 'icon';
  link.setAttribute('href', NEUTRO);
  link.setAttribute('referrerpolicy', 'no-referrer');
  link.setAttribute('data-solqaryn-favicon', '');
  doc.head.appendChild(link);
  const state = {source, link};
  estados.set(doc,state);
  if (!source) return;
  void render(doc,source).then(png => {
    if (estados.get(doc) !== state || !link.isConnected ||
        !png || !/^data:image\/png;base64,[A-Za-z0-9+/=]+$/.test(png)) return;
    link.setAttribute('href', png);
  }).catch(() => { /* No brand may leak through an unavailable renderer. */ });
}
