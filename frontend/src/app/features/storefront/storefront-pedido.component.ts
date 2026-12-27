import { StorefrontCatalogFooterComponent } from './storefront-catalog-footer.component';
import {monedaRegional} from "../../shared/localizacion/formato-regional";

import { ChangeDetectionStrategy, Component, DestroyRef, OnInit, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router } from '@angular/router';
import { EMPTY, Subject, catchError, combineLatest, map, of, startWith, switchMap } from 'rxjs';
import { StorefrontIdentidadService } from './storefront-identidad.service';
import { StorefrontCarritoService } from './storefront-carrito.service';
import { StorefrontHeaderComponent } from './storefront-header.component';
import { EstadoRecursoPublico, ReciboPedidoPublico, TiendaPedidoCuenta } from './storefront.models';
import { StorefrontCuentaService } from './storefront-cuenta.service';
import { StorefrontNavigationPaths } from './storefront.paths';
import { StorefrontPedidoService } from './storefront-pedido.service';
import { IconoTiendaComponent } from './storefront.visual';

type ReciboPedidoVista = ReciboPedidoPublico | {
  referencia: string; estado: 'pedido-registrado'; estadoErp: string; moneda: string;
  creadoUtc: string; total: number; costoEnvio?: number; fiscal?: TiendaPedidoCuenta['fiscal'];
  lineas: Array<{ productoId: number; productoVarianteId?: number | null; modeloId?: number | null;
    nombre: string; modelo?: string | null; unidades: number; precioUnitario: number; total: number }>;
};

@Component({
  selector: 'app-storefront-pedido',
  standalone: true,
  imports: [StorefrontCatalogFooterComponent, StorefrontHeaderComponent, IconoTiendaComponent],
  templateUrl: './storefront-pedido.component.html',
  styleUrl: './storefront-pedido.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class StorefrontPedidoComponent implements OnInit {
  readonly paths = inject(StorefrontNavigationPaths);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly pedidos = inject(StorefrontPedidoService);
  private readonly cuenta = inject(StorefrontCuentaService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly recarga$ = new Subject<void>();

  readonly identidad = inject(StorefrontIdentidadService);
  readonly carrito = inject(StorefrontCarritoService);
  readonly recibo = signal<ReciboPedidoVista | null>(null);
  readonly estado = signal<EstadoRecursoPublico>('loading');
  readonly error = signal('');
  readonly cargando = computed(() => this.estado() === 'loading');
  readonly totalUnidades = computed<number | null>(() => this.carrito.listo() ? this.carrito.totalUnidades() : null);
  readonly subtotal = computed<number | null>(() => this.carrito.listo() ? this.carrito.subtotal() : null);

  readonly enlaces = {
    inicio: this.paths.inicio,
    productos: this.paths.productos,
    carrito: this.paths.carrito
  } as const;

  ngOnInit(): void {
    combineLatest([this.route.paramMap, this.recarga$.pipe(startWith(undefined))]).pipe(
      switchMap(([params]) => {
        this.recibo.set(null);
        this.error.set('');
        this.estado.set('loading');
        const referencia = params.get('id') || '';
        return this.identidad.cargar().pipe(
          switchMap(() => {
            const real = /^(?:erp-)?([1-9][0-9]{0,9})$/.exec(referencia);
            if (!real) return of(this.pedidos.obtener(referencia));
            const id = Number(real[1]);
            if (id > 2147483647) return of(null);
            return this.cuenta.pedidoCheckout(id, this.pedidos.accesoPedido(id)).pipe(
              map(pedido => this.mapPedido(pedido))
            );
          }),
          catchError(() => {
            this.error.set('No pudimos verificar este pedido. Si lo hiciste con tu cuenta, inicia sesión; si fue como invitado, vuelve a la sesión donde lo registraste.');
            this.estado.set('error');
            return EMPTY;
          })
        );
      }),
      takeUntilDestroyed(this.destroyRef)
    ).subscribe(recibo => {
      this.recibo.set(recibo);
      this.estado.set(recibo ? 'success' : 'not-found');
    });
  }

  irAAcceso():void {
    void this.router.navigate([this.paths.cuenta],{queryParams:{retorno:this.paths.retornoSeguro(this.router.url)}});
  }

  reintentar(): void {
    if (this.estado() === 'error') this.recarga$.next();
  }

  abrirCarrito(): void {
    void this.router.navigateByUrl(this.paths.carrito);
  }

  private mapPedido(pedido: TiendaPedidoCuenta): ReciboPedidoVista {
    return {
      referencia: `erp-${pedido.id}`, estado: 'pedido-registrado', estadoErp: pedido.estado,
      moneda: pedido.moneda || '', creadoUtc: pedido.fechaUtc, total: pedido.total, fiscal: pedido.fiscal,
      ...(typeof pedido.costoEnvio === 'number' ? { costoEnvio: pedido.costoEnvio } : {}),
      lineas: pedido.lineas.map(l => ({
        productoId: l.productoId, productoVarianteId: l.productoVarianteId, nombre: l.nombre,
        modelo: l.modelo, unidades: l.cantidad, precioUnitario: l.precioUnitario, total: l.total
      }))
    };
  }

  titulo(recibo: ReciboPedidoVista): string {
    if (recibo.estado === 'pedido-registrado') return 'Tu pedido quedó registrado';
    if (recibo.estado === 'whatsapp-preparado') return 'Tu solicitud quedó preparada para WhatsApp';
    if (recibo.estado === 'tarjeta-redirigida') return 'Tu pago seguro fue iniciado';
    return 'Vista previa completada';
  }

  descripcion(recibo: ReciboPedidoVista): string {
    if (recibo.estado === 'pedido-registrado')
      return recibo.estadoErp === 'Borrador' ? 'Tu pedido está pendiente de confirmación del comercio. No representa un cobro ni una reserva de inventario.' :
        `Estado del pedido en el ERP: ${recibo.estadoErp}. Esta pantalla no acredita un pago.`;
    if (recibo.estado === 'whatsapp-preparado') {
      return 'La referencia resume lo que validamos antes de abrir WhatsApp. La compra queda sujeta a confirmación del comercio; esta pantalla no representa una factura ni una reserva de inventario.';
    }
    if (recibo.estado === 'tarjeta-redirigida') {
      return 'La referencia corresponde al inicio del flujo con el proveedor seguro. La confirmación definitiva del pago debe provenir del proveedor o del comercio.';
    }
    return 'Este recorrido fue ejecutado con datos de demostración. No se generó un cobro, reserva ni pedido real.';
  }

  moneda(valor: number, moneda: string): string {
    return monedaRegional(valor,moneda,this.identidad.config().locale)??'Importe no disponible';
  }
}
