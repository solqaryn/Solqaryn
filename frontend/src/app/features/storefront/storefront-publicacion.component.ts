import { DOCUMENT } from '@angular/common';
import { HttpBackend, HttpClient, HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute } from '@angular/router';
import { distinctUntilChanged, map, of, switchMap, tap, catchError } from 'rxjs';
import { ThemeApplierService } from '../../services/theme-applier.service';
import { TiendaBootstrapPublico } from './storefront.models';
import { StorefrontComponent } from './storefront.component';
import { StorefrontIdentidadService } from './storefront-identidad.service';
import { StorefrontCarritoService } from './storefront-carrito.service';

interface PortadaPublicada {
  readonly slug: string;
  readonly basePath: string;
  readonly portada: TiendaBootstrapPublico;
}

@Component({
  selector: 'app-storefront-publicacion',
  standalone: true,
  imports: [StorefrontComponent],
  providers: [StorefrontIdentidadService, StorefrontCarritoService],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (publicacion(); as tienda) {
      <app-storefront [portadaPublicada]="tienda.portada" />
    } @else {
      <main id="contenido-principal" aria-live="polite">
        @switch (estado()) {
          @case ('cargando') { <div class="solqaryn-loading" role="status" aria-live="polite" aria-busy="true"><span class="solqaryn-loading__copy">Cargando catálogo…</span><span class="solqaryn-loading__bar" aria-hidden="true"></span><span class="solqaryn-loading__row" aria-hidden="true"></span><span class="solqaryn-loading__row" aria-hidden="true"></span></div> }
          @case ('no-encontrada') { <h1>Dirección no disponible</h1> }
          @case ('error') { <h1>No pudimos cargar esta dirección</h1> }
        }
      </main>
    }
  `
})
export class StorefrontPublicacionComponent {
  private readonly http = new HttpClient(inject(HttpBackend));
  private readonly ruta = inject(ActivatedRoute);
  private readonly document = inject(DOCUMENT);
  private readonly destroy = inject(DestroyRef);
  private readonly tema = inject(ThemeApplierService);
  readonly publicacion = signal<PortadaPublicada | null>(null);
  readonly estado = signal<'cargando' | 'no-encontrada' | 'error'>('cargando');

  constructor() {
    const tituloInicial = this.document.title;
    this.destroy.onDestroy(() => { this.document.title = tituloInicial; });
    this.ruta.url.pipe(
      map(() => this.document.location.pathname),
      distinctUntilChanged(),
      tap(() => {
        this.publicacion.set(null);
        this.estado.set('cargando');
        // Preserve the verified server title while publication is resolved.
      }),
      switchMap(ruta => this.http.get<PortadaPublicada>('/servicio-publicacion-direccion', { params: { ruta } }).pipe(
        catchError((err: HttpErrorResponse) => {
          this.estado.set(err.status === 404 ? 'no-encontrada' : 'error');
          this.document.title = 'Dirección no disponible';
          return of(null);
        })
      )),
      takeUntilDestroyed(this.destroy)
    ).subscribe(tienda => {
      if (!tienda) return;
      this.tema.aplicar(tienda.portada.tema);
      this.publicacion.set(tienda);
      this.document.title = tienda.portada.identidad.nombreComercial.trim() || 'Dirección no disponible';
    });
  }
}
