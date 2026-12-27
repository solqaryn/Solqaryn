import { ChangeDetectionStrategy, Component, ViewEncapsulation } from '@angular/core';

/** Carga reglas compartidas sólo cuando una vista comercial monta su encabezado. */
@Component({
  selector: 'app-storefront-commercial-styles',
  standalone: true,
  template: '',
  host: { style: 'display:none' },
  styleUrl: './storefront-commercial-shared.scss',
  encapsulation: ViewEncapsulation.None,
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class StorefrontCommercialStylesComponent {}
