import { StorefrontCatalogFooterComponent } from './storefront-catalog-footer.component';
import { monedaPublica } from './moneda-publica';
import { StorefrontCommercialPressDirective } from './storefront-commercial-press.directive';
import { StorefrontGalleryStateDirective } from './storefront-gallery-state.directive';
import { StorefrontImageRotationDirective } from './storefront-image-rotation.directive';
import { StorefrontGalleryControlsComponent } from './storefront-gallery-controls.component';

import { ChangeDetectionStrategy, Component, DestroyRef, OnInit, computed, inject, input, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router } from '@angular/router';
import { Observable, Subscription, map, of } from 'rxjs';
import { environment } from '../../../environments/environment';
import { cloudinaryResponsiveSrcset, cloudinaryResponsiveUrl } from '../../shared/cloudinary-image.util';
import { StorefrontIdentidadService } from './storefront-identidad.service';
import { StorefrontCarritoService } from './storefront-carrito.service';
import { StorefrontService } from './storefront.service';
import { ModoCarrito, STOREFRONT_CONFIG } from './storefront.config';
import {
  CategoriaTienda,
  EstadoConsultaPublica,
  ModeloTienda,
  ProductoTienda,
  crearCatalogoEjemplo,
  mapearProductoResumen,
  precioVenta,
  telefonoWhatsapp
} from './storefront.catalog';
import { crearCategoriasTiendaEjemplo, mapearCategoriaTienda } from './storefront-categorias.catalog';
import { StorefrontHeaderComponent } from './storefront-header.component';
import { StorefrontFeedbackComponent } from './storefront-feedback.component';
import { SeccionCampanaPublica, TiendaBootstrapPublico } from './storefront.models';
import { StorefrontNavigationPaths } from './storefront.paths';
import { IconoTiendaComponent, IlustracionTiendaComponent } from './storefront.visual';

@Component({
  selector: 'app-storefront',
  standalone: true,
  imports: [StorefrontCatalogFooterComponent, StorefrontCommercialPressDirective, StorefrontGalleryStateDirective, StorefrontImageRotationDirective, StorefrontGalleryControlsComponent, StorefrontHeaderComponent, StorefrontFeedbackComponent, IconoTiendaComponent, IlustracionTiendaComponent],
  templateUrl: './storefront.component.html',
  styleUrls: ['./storefront.component.scss', './storefront.responsive.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class StorefrontComponent implements OnInit {
  readonly paths = inject(StorefrontNavigationPaths);
  imagenCloudinary(url: string | null | undefined, width = 800): string {
    return cloudinaryResponsiveUrl(url, width);
  }
  srcsetCloudinary(url: string | null | undefined): string | null {
    return cloudinaryResponsiveSrcset(url);
  }

  private readonly servicio = inject(StorefrontService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);

  readonly identidad = inject(StorefrontIdentidadService);
  readonly config = inject(STOREFRONT_CONFIG);
  readonly carritoStore = inject(StorefrontCarritoService);

  readonly portadaPublicada = input<TiendaBootstrapPublico | null>(null);
  get controlesVistaPrevia(): boolean {
    return !this.portadaPublicada() && !environment.production && this.config.mostrarControlesVistaPrevia;
  }
  readonly utilizarDatosBaseDatos = signal(this.config.utilizarDatosBaseDatos);
  readonly modoCarrito = signal<ModoCarrito>(this.config.modoCarrito);
  readonly permiteWhatsapp = computed(() => this.modoCarrito() !== 'tarjeta');
  readonly permiteTarjeta = computed(() => this.modoCarrito() !== 'whatsapp');
  readonly telefono = computed(() => telefonoWhatsapp(this.identidad.config().whatsApp));
  readonly tarjetaConfigurada = Boolean(this.config.endpointCheckoutTarjeta && this.config.origenesCheckoutPermitidos.length);

  readonly busqueda = signal('');
  readonly aviso = signal('');
  readonly imagenesFallidas = signal<Set<string>>(new Set());

  readonly categoriasTienda = signal<CategoriaTienda[]>([]);
  readonly cargandoCategorias = signal(true);
  readonly errorCategorias = signal('');
  readonly estadoCategorias = computed<EstadoConsultaPublica>(() => {
    if (this.cargandoCategorias()) return 'loading';
    if (this.errorCategorias()) return 'error';
    return this.categoriasTienda().length ? 'success' : 'empty';
  });
  readonly categoriasPortada = computed(() => this.categoriasTienda().slice(0, 6));
  readonly categoriasNavegacion = computed(() => this.categoriasTienda().map(categoria => categoria.nombre));

  readonly campanas = signal<Array<{id:number; titulo:string; tipo:SeccionCampanaPublica['tipo']; productos:ProductoTienda[]}>>([]);
  readonly campanasNavegacion = computed(() => this.campanas().map(({id,titulo}) => ({id,titulo})));
  readonly errorCampanas = signal(false);
  readonly destacados = signal<ProductoTienda[]>([]);
  readonly cargandoDestacados = signal(true);
  readonly errorDestacados = signal('');
  readonly estadoDestacados = computed<EstadoConsultaPublica>(() => {
    if (this.cargandoDestacados()) return 'loading';
    if (this.errorDestacados()) return 'error';
    return this.destacados().length ? 'success' : 'empty';
  });
  readonly destacadoPrincipal = computed(() => this.destacados()[0] || null);
  readonly fotoDestacada = computed(() => {
    const producto = this.destacadoPrincipal();
    return producto ? this.fotos(producto).find(url => this.imagenValida(url)) || '' : '';
  });

  readonly totalUnidades = computed<number | null>(() =>
    !this.portadaPublicada() && this.carritoStore.listo() ? this.carritoStore.totalUnidades() : null
  );
  readonly totalCarrito = computed<number | null>(() =>
    !this.portadaPublicada() && this.carritoStore.listo() ? this.carritoStore.subtotal() : null
  );

  get enlaces() {
    return this.portadaPublicada() ? {
      productos: '#catalogo', categorias: '#categorias', carrito: '#catalogo', contacto: '#contacto'
    } : {
    productos: this.paths.productos,
    categorias: this.paths.categorias,
    carrito: this.paths.carrito,
    contacto: `${this.paths.inicio}#contacto`
    };
  }

  private cargaCategoriasActual?: Subscription;
  private cargaDestacadosActual?: Subscription;
  private revisionFuente = 0;

  ngOnInit(): void {
    const portada = this.portadaPublicada();
    if (portada) {
      this.identidad.usarPublicacion(portada);
      this.mostrarBootstrap(portada);
      return;
    }
    const query = this.route.snapshot.queryParamMap;
    if (query.get('carrito') === '1') {
      void this.router.navigateByUrl(this.paths.carrito, { replaceUrl: true });
      return;
    }

    const busquedaLegada = (query.get('q') || '').trim().slice(0, 180);
    const categoriaLegada = (query.get('categoria') || '').trim().slice(0, 180);
    if (busquedaLegada || categoriaLegada) {
      void this.router.navigate([this.paths.productos], {
        queryParams: {
          ...(busquedaLegada ? { q: busquedaLegada } : {}),
          ...(categoriaLegada ? { categoria: categoriaLegada } : {})
        },
        replaceUrl: true
      });
      return;
    }

    const revisionFuente = this.revisionFuente;
    this.identidad.cargar().pipe(takeUntilDestroyed(this.destroyRef)).subscribe((bootstrap) => {
      // Una respuesta tardía no reemplaza la fuente seleccionada por el usuario.
      if (revisionFuente !== this.revisionFuente) return;
      if (!this.utilizarDatosBaseDatos()) {
        this.categoriasTienda.set(crearCategoriasTiendaEjemplo());
        this.destacados.set(
          crearCatalogoEjemplo()
            .filter(producto => producto.activo && producto.destacado && Boolean(producto.slug))
            .slice(0, 1)
        );
        this.cargandoCategorias.set(false);
        this.cargandoDestacados.set(false);
        return;
      }

      if (!bootstrap) {
        this.cargarCategorias();
        this.cargarDestacados();
        return;
      }

      this.mostrarBootstrap(bootstrap);
    });
  }

  private mostrarBootstrap(bootstrap: TiendaBootstrapPublico): void {
    this.errorCategorias.set('');
    this.errorDestacados.set('');
    this.errorCampanas.set(bootstrap.errorCampanas === true);
    try {
      this.campanas.set((bootstrap.campanas || []).filter(c => ['Oferta','Descuento','Promocion','Temporada','Liquidacion','MasVendido'].includes(c.tipo))
        .map(c => ({id:c.id,titulo:c.titulo,tipo:c.tipo,productos:c.productos.map(mapearProductoResumen)
          .filter(p => p.activo && !!p.slug && (!['Temporada','Liquidacion','MasVendido'].includes(c.tipo) || (p.disponible && p.stock > 0)))})).filter(c => c.productos.length > 0));
    } catch {
      this.campanas.set([]);
      this.errorCampanas.set(true);
    }
    try {
      if (bootstrap.errorCategorias === true) throw new Error('Categorías no disponibles');
      this.categoriasTienda.set(bootstrap.categorias.map(mapearCategoriaTienda));
    } catch {
      this.categoriasTienda.set([]);
      this.errorCategorias.set('Reintenta. No se sustituyeron los datos reales por ejemplos.');
    } finally {
      this.cargandoCategorias.set(false);
    }
    try {
      if (bootstrap.errorDestacados === true) throw new Error('Destacados no disponibles');
      this.destacados.set(bootstrap.destacados
        .map(mapearProductoResumen)
        .filter(producto => producto.activo && producto.destacado && Boolean(producto.slug))
        .slice(0, 1));
    } catch {
      this.destacados.set([]);
      this.errorDestacados.set('Revisa la conexión e intenta de nuevo.');
    } finally {
      this.cargandoDestacados.set(false);
    }
  }

  cargarCategorias(): void {
    if (this.portadaPublicada()) return;
    this.cargaCategoriasActual?.unsubscribe();
    this.cargandoCategorias.set(true);
    this.errorCategorias.set('');
    this.categoriasTienda.set([]);

    const fuente: Observable<CategoriaTienda[]> = this.utilizarDatosBaseDatos()
      ? this.servicio.obtenerCategorias(true).pipe(map(categorias => categorias.map(mapearCategoriaTienda)))
      : of(crearCategoriasTiendaEjemplo());

    this.cargaCategoriasActual = fuente.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: categorias => {
        this.categoriasTienda.set(categorias);
        this.cargandoCategorias.set(false);
      },
      error: () => {
        this.errorCategorias.set('Reintenta. No se sustituyeron los datos reales por ejemplos.');
        this.cargandoCategorias.set(false);
      }
    });
  }

  cargarDestacados(): void {
    if (this.portadaPublicada()) return;
    this.cargaDestacadosActual?.unsubscribe();
    this.cargandoDestacados.set(true);
    this.errorDestacados.set('');
    this.destacados.set([]);

    const fuente: Observable<ProductoTienda[]> = this.utilizarDatosBaseDatos()
      ? this.servicio.obtenerDestacados(1).pipe(map(productos => productos.map(mapearProductoResumen)))
      : of(
          crearCatalogoEjemplo()
            .filter(producto => producto.activo && producto.destacado && Boolean(producto.slug))
            .slice(0, 1)
        );

    this.cargaDestacadosActual = fuente.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: productos => {
        this.destacados.set(productos.filter(producto => producto.activo && producto.destacado && Boolean(producto.slug)).slice(0, 1));
        this.cargandoDestacados.set(false);
      },
      error: () => {
        this.errorDestacados.set('Revisa la conexión e intenta de nuevo.');
        this.cargandoDestacados.set(false);
      }
    });
  }

  cambiarFuente(baseDatos: boolean): void {
    if (!this.controlesVistaPrevia || baseDatos === this.utilizarDatosBaseDatos()) return;
    this.revisionFuente += 1;
    this.utilizarDatosBaseDatos.set(baseDatos);
    this.campanas.set([]);
    this.errorCampanas.set(false);
    this.busqueda.set('');
    this.aviso.set('');
    this.cargarCategorias();
    this.cargarDestacados();
  }

  cambiarModo(modo: string): void {
    if (!this.controlesVistaPrevia || !['whatsapp', 'tarjeta', 'ambos'].includes(modo)) return;
    this.modoCarrito.set(modo as ModoCarrito);
  }

  actualizarBusqueda(texto: string): void {
    this.busqueda.set(texto.slice(0, 180));
  }

  buscarCatalogo(): void {
    if (this.portadaPublicada()) return;
    const texto = this.busqueda().trim();
    void this.router.navigate([this.paths.productos], {
      queryParams: texto ? { q: texto } : undefined
    });
  }

  seleccionarCategoria(nombre: string): void {
    if (this.portadaPublicada()) return;
    const categoria = this.categoriasTienda().find(item => item.nombre === nombre);
    if (!categoria) {
      this.aviso.set('La categoría seleccionada ya no está disponible.');
      return;
    }
    void this.router.navigateByUrl(this.paths.categoria(categoria.slug));
  }

  abrirCategoria(categoria: CategoriaTienda): void {
    if (this.portadaPublicada()) return;
    if (!categoria.slug) return;
    void this.router.navigateByUrl(this.paths.categoria(categoria.slug));
  }

  abrirDetalle(producto: ProductoTienda): void {
    if (this.portadaPublicada()) return;
    if (!producto.slug) {
      this.aviso.set('Este producto todavía no tiene una URL pública disponible.');
      return;
    }
    void this.router.navigateByUrl(this.paths.producto(producto.slug));
  }

  abrirProductos(): void {
    if (this.portadaPublicada()) return;
    void this.router.navigateByUrl(this.paths.productos);
  }

  abrirCarrito(): void {
    if (this.portadaPublicada()) return;
    void this.router.navigateByUrl(this.paths.carrito);
  }

  textoCantidadCategoria(categoria: CategoriaTienda): string {
    const cantidad = categoria.cantidadProductos;
    if (cantidad === null) return 'Explorar categoría';
    return `${cantidad} ${cantidad === 1 ? 'producto' : 'productos'}`;
  }

  modeloSeleccionado(producto: ProductoTienda): ModeloTienda {
    return producto.modelos.find(modelo => modelo.disponible) || producto.modelos[0];
  }

  fotos(producto: ProductoTienda): string[] {
    return [...new Set([...(this.modeloSeleccionado(producto)?.imagenes || []), ...producto.imagenes])];
  }

  precioDestacado(producto: ProductoTienda): number {
    const modelo = this.modeloSeleccionado(producto);
    return modelo ? precioVenta(producto, modelo) : producto.precio;
  }

  imagenValida(url?: string): boolean {
    return Boolean(url && !this.imagenesFallidas().has(url));
  }

  errorImagen(url: string): void {
    if (!url) return;
    this.imagenesFallidas.update(actual => new Set([...actual, url]));
  }

  moneda(valor: number): string {
    return monedaPublica(valor,this.identidad.config());
  }

  enlaceWhatsapp(): string {
    return this.telefono() ? `https://wa.me/${this.telefono().slice(1)}` : '';
  }
}
