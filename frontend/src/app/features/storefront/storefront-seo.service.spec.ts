import { DOCUMENT } from '@angular/common';
import { TestBed } from '@angular/core/testing';
import { StorefrontSeoService } from './storefront-seo.service';
import type { ProductoTienda } from './storefront.models';

const invalid = [
  'javascript:alert(1)', 'data:image/svg+xml,%3Csvg%3E', 'file:///tmp/private',
  'ftp://cdn.example.com/x.png', 'https://fixture:secret@cdn.example.com/x.png',
  '//fixture:secret@cdn.example.com/x.png', 'https://', 'https:relative.png',
  'https://cdn.example.com/a\nb.png', '\\cdn.example.com\\x.png', '?q=1', '#fragment'
];
const valid = [
  ['/assets/logo.png', 'https://solqaryn-prod.vercel.app/assets/logo.png'],
  ['assets/a.png', 'https://solqaryn-prod.vercel.app/assets/a.png'],
  ['https://cdn.example.com/a%2Fb.png?sig=a%2Bb%3D', 'https://cdn.example.com/a%2Fb.png?sig=a%2Bb%3D'],
  ['http://cdn.example.com/x.png', 'http://cdn.example.com/x.png'],
  ['//cdn.example.com/a.png', 'https://cdn.example.com/a.png'],
  ['  /assets/a.png  ', 'https://solqaryn-prod.vercel.app/assets/a.png']
];

const product: ProductoTienda = {
  id: 11, slug: 'producto-seo-11', nombre: 'Producto SEO', descripcion: 'Detalle',
  categoriaId: null, categoria: '', marca: '', sku: '', precio: 100,
  precioOferta: null, ofertaActiva: false, ofertaNombre: '', ofertaInicioUtc: null,
  ofertaFinUtc: null, ahorro: 0, porcentajeAhorro: 0, stock: 3, disponible: true,
  estadoDisponibilidad: 'available', activo: true, destacado: false, fechaCreacion: null,
  imagenes: [], modelos: []
};

describe('StorefrontSeoService public image metadata', () => {
  let service: StorefrontSeoService;
  let doc: Document;
  const meta = (selector: string) => doc.head.querySelector(selector)?.getAttribute('content');
  const jsonLd = () => JSON.parse(doc.head.querySelector('script[data-storefront-seo="jsonld"]')?.textContent ?? '{}');

  beforeEach(() => {
    doc = document.implementation.createHTMLDocument('SEO fixture');
    TestBed.configureTestingModule({ providers: [{ provide: DOCUMENT, useValue: doc }] });
    service = TestBed.inject(StorefrontSeoService);
  });

  it('omits invalid optional images and clears metadata from the preceding product', () => {
    for (const image of invalid) {
      service.aplicarProducto(product, 'Tienda', '/assets/logo.png');
      expect(meta('meta[property="og:image"]')).toBe('https://solqaryn-prod.vercel.app/assets/logo.png');
      service.aplicarProducto({ ...product, imagenes: [image] }, 'Tienda');
      expect(meta('meta[property="og:image"]')).toBeUndefined();
      expect(meta('meta[property="og:image:alt"]')).toBeUndefined();
      expect(meta('meta[name="twitter:image"]')).toBeUndefined();
      expect(meta('meta[name="twitter:image:alt"]')).toBeUndefined();
      expect(meta('meta[name="twitter:card"]')).toBe('summary');
      expect(jsonLd()).not.toHaveProperty('image');
      expect(jsonLd()['@type']).toBe('Product');
    }
  });

  it('preserves relative, HTTP(S), protocol-relative and encoded signed image URLs', () => {
    for (const [image, expected] of valid) {
      service.aplicarProducto(product, 'Tienda', image);
      expect(meta('meta[property="og:image"]')).toBe(expected);
      expect(meta('meta[name="twitter:image"]')).toBe(expected);
      expect(jsonLd().image).toBe(expected);
      expect(meta('meta[name="twitter:card"]')).toBe('summary_large_image');
    }
  });
});
