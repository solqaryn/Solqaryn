
import { ChangeDetectionStrategy, Component, DestroyRef, OnInit, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router } from '@angular/router';
import { catchError, distinctUntilChanged, map, of, switchMap } from 'rxjs';
import { StorefrontIdentidadService } from './storefront-identidad.service';
import { StorefrontCarritoService } from './storefront-carrito.service';
import { StorefrontHeaderComponent } from './storefront-header.component';
import { EstadoRecursoPublico, ReciboPedidoPublico } from './storefront.models';
import { STOREFRONT_PATHS } from './storefront.paths';
import { StorefrontPedidoService } from './storefront-pedido.service';
import { IconoTiendaComponent } from './storefront.visual';

@Component({
  selector: 'app-storefront-pedido',
  standalone: true,
  imports: [StorefrontHeaderComponent, IconoTiendaComponent],
  templateUrl: './storefront-pedido.component.html',
  styleUrl: './storefront-pedido.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class StorefrontPedidoComponent implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly pedidos = inject(StorefrontPedidoService);
  private readonly destroyRef = inject(DestroyRef);

  readonly identidad = inject(StorefrontIdentidadService);
  readonly carrito = inject(StorefrontCarritoService);
  readonly recibo = signal<ReciboPedidoPublico | null>(null);
  readonly estado = signal<EstadoRecursoPublico>('loading');
  readonly error = signal('');
  readonly cargando = computed(() => this.estado() === 'loading');
  readonly totalUnidades = computed<number | null>(() => this.carrito.listo() ? this.carrito.totalUnidades() : null);
  readonly subtotal = computed<number | null>(() => this.carrito.listo() ? this.carrito.subtotal() : null);

  readonly enlaces = {
    inicio: STOREFRONT_PATHS.inicio,
    productos: STOREFRONT_PATHS.productos,
    carrito: STOREFRONT_PATHS.carrito
  } as const;

  ngOnInit(): void {
    // The router reuses this component when only the receipt reference changes.
    // Never display the previous local receipt under a different URL.
    this.route.paramMap.pipe(
      map(params => params.get('id') || ''),
      distinctUntilChanged(),
      switchMap(referencia => {
        this.recibo.set(null);
        this.error.set('');
        this.estado.set('loading');
        return this.identidad.cargar().pipe(
          map(() => this.pedidos.obtener(referencia)),
          catchError(() => {
            this.error.set('No pudimos cargar la confirmación en este momento. Intenta nuevamente.');
            return of(null);
          })
        );
      }),
      takeUntilDestroyed(this.destroyRef)
    ).subscribe(recibo => {
      this.recibo.set(recibo);
      this.estado.set(this.error() ? 'error' : recibo ? 'success' : 'not-found');
    });
  }

  abrirCarrito(): void {
    void this.router.navigateByUrl(STOREFRONT_PATHS.carrito);
  }

  titulo(recibo: ReciboPedidoPublico): string {
    if (recibo.estado === 'whatsapp-preparado') return 'Tu solicitud quedó preparada para WhatsApp';
    if (recibo.estado === 'tarjeta-redirigida') return 'Tu pago seguro fue iniciado';
    return 'Vista previa completada';
  }

  descripcion(recibo: ReciboPedidoPublico): string {
    if (recibo.estado === 'whatsapp-preparado') {
      return 'La referencia resume lo que validamos antes de abrir WhatsApp. La compra queda sujeta a confirmación del comercio; esta pantalla no representa una factura ni una reserva de inventario.';
    }
    if (recibo.estado === 'tarjeta-redirigida') {
      return 'La referencia corresponde al inicio del flujo con el proveedor seguro. La confirmación definitiva del pago debe provenir del proveedor o del comercio.';
    }
    return 'Este recorrido fue ejecutado con datos de demostración. No se generó un cobro, reserva ni pedido real.';
  }

  moneda(valor: number, moneda: string): string {
    try {
      return new Intl.NumberFormat('es-HN', { style: 'currency', currency: moneda || 'HNL' }).format(valor);
    } catch {
      return new Intl.NumberFormat('es-HN', { style: 'currency', currency: 'HNL' }).format(valor);
    }
  }
}
