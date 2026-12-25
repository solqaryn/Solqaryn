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
        // Sample the image corner to extend a uniform opaque background (e.g.
        // black brand artwork), without clipping meaningful image pixels.
        ctx.drawImage(img, 0, 0, 1, 1, 0, 0, 1, 1);
        const [r,g,b,a] = ctx.getImageData(0,0,1,1).data;
        ctx.clearRect(0,0,192,192);
        ctx.beginPath(); ctx.arc(96,96,95,0,Math.PI*2); ctx.clip();
        ctx.fillStyle = a === 255 ? `rgb(${r},${g},${b})` : '#020617';
        ctx.fillRect(0,0,192,192);
        const scale = 186 / Math.hypot(w,h);
        ctx.drawImage(img, 96-w*scale/2, 96-h*scale/2, w*scale, h*scale);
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
