import { ChangeDetectionStrategy, Component, inject, input } from '@angular/core';
import { StorefrontIdentidadService } from './storefront-identidad.service';
import { StorefrontNavigationPaths } from './storefront.paths';

@Component({
  selector: 'footer[app-storefront-catalog-footer]',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '[class.catalogo]': "variante() === 'catalogo'" },
  template: `
    <div class="container footer-grid">
      <div><strong>{{ identidad.config().nombreComercial || 'Empresa' }}</strong><p>{{ identidad.config().piePaginaTexto || identidad.config().eslogan }}</p></div>
      <div><b>Catálogo</b><a [href]="enlaces.inicio">Inicio</a><a [href]="enlaces.productos">Productos</a><a [href]="enlaces.ofertas">Ofertas</a><a [href]="enlaces.categorias">Categorías</a></div>
      <div><b>Ayuda</b><a [href]="enlaces.contacto">Contacto</a>@if (permiteWhatsapp() && identidad.config().whatsApp) { <span>{{ variante() === 'catalogo' ? 'Pedidos por WhatsApp' : 'Compra alternativa por WhatsApp' }}</span> }
        @if (identidad.config().facebook; as enlace) { <a [href]="enlace" target="_blank" rel="noopener noreferrer">Facebook</a> }
        @if (identidad.config().instagram; as enlace) { <a [href]="enlace" target="_blank" rel="noopener noreferrer">Instagram</a> }
        @if (identidad.config().tikTok; as enlace) { <a [href]="enlace" target="_blank" rel="noopener noreferrer">TikTok</a> }
        @if (identidad.config().sitioWeb; as enlace) { <a [href]="enlace" target="_blank" rel="noopener noreferrer">Sitio web</a> }
      </div>
    </div>
    <div class="container footer-bottom">@if (identidad.mostrarCopyright()) { <small>{{ identidad.copyright() }}</small> }</div>
  `,
  styleUrl: './storefront-catalog-footer.component.scss'
})
export class StorefrontCatalogFooterComponent {
  readonly paths = inject(StorefrontNavigationPaths);
  readonly variante = input<'catalogo' | 'detalle'>('catalogo');
  readonly permiteWhatsapp = input<boolean>(false);
  readonly identidad = inject(StorefrontIdentidadService);
  readonly enlaces = {
    inicio:this.paths.inicio, productos:this.paths.productos, ofertas:this.paths.ofertas, categorias:this.paths.categorias,
    contacto: `${this.paths.inicio}#contacto`
  } as const;
}
