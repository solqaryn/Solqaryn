import { monedaPublica } from './moneda-publica';
import { DOCUMENT } from '@angular/common';

import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  EventEmitter,
  Input,
  Output,
  ViewChild,
  computed,
  effect,
  inject,
  signal
} from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { StorefrontIdentidadService } from './storefront-identidad.service';
import { telefonoWhatsapp } from './storefront.catalog';
import { StorefrontNavigationPaths } from './storefront.paths';
import { IconoTiendaComponent } from './storefront.visual';
import { StorefrontCommercialStylesComponent } from './storefront-commercial-styles.component';
import { crearFaviconCircular } from '../../core/ui/identity-favicon';
import { publicGalleryImages } from './storefront-gallery-state.directive';

@Component({
  selector: 'app-storefront-header',
  standalone: true,
  imports: [RouterLink, IconoTiendaComponent, StorefrontCommercialStylesComponent],
  templateUrl: './storefront-header.component.html',
  styleUrl: './storefront-header.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class StorefrontHeaderComponent {
  readonly paths = inject(StorefrontNavigationPaths);
  private readonly router = inject(Router);
  private readonly document = inject(DOCUMENT);
  urlLocal(fragmento: string): string {
    // El <base href="/"> no debe resolver un fragmento contra la raíz del dominio.
    const {pathname, search} = this.document.location;
    return pathname + search + fragmento;
  }
  saltarContenido(evento: MouseEvent): void {
    if (evento.ctrlKey || evento.metaKey || evento.shiftKey || evento.altKey) return;
    const destino = this.document.getElementById(this.destinoSaltar.slice(1));
    if (!destino) return;
    evento.preventDefault();
    destino.focus();
    destino.scrollIntoView({block:'start',behavior:'auto'});
  }
  irCampana(evento: MouseEvent, id: number): void {
    if (evento.ctrlKey || evento.metaKey || evento.shiftKey || evento.altKey) return;
    const destino = this.document.getElementById('campana-' + id);
    if (!destino) return;
    if (this.menuAbierto()) this.cerrarMenuMovil(false);
    destino.focus({preventScroll:true});
  }
  get retornoCuenta(){return this.paths.retornoSeguro(this.router.url);}
  readonly avisoCompartir=signal('');
  get enlaceCompartir():string|null {return this.paths.compartible(this.router.url)||this.paths.compartible(this.paths.inicio);}
  async copiarEnlace():Promise<void>{const url=this.enlaceCompartir;if(!url)return;try{await navigator.clipboard.writeText(url);this.avisoCompartir.set('Enlace copiado.');}catch{this.avisoCompartir.set('Enlace: '+url);}}

  readonly identidad = inject(StorefrontIdentidadService);

  @Input() soloPortada = false;
  @Input() busqueda = '';
  @Input() categorias: readonly string[] = [];
  @Input() campanas: readonly {id:number; titulo:string}[] = [];
  @Input() categoriaActiva = '';
  @Input() totalUnidades: number | null = 0;
  @Input() subtotal: number | null = 0;
  @Input() permiteWhatsapp = true;
  @Input() destinoSaltar = '#catalogo';
  @Input() etiquetaSaltar = 'Saltar al catálogo';

  @Output() readonly busquedaActualizada = new EventEmitter<string>();
  @Output() readonly buscarSolicitado = new EventEmitter<void>();
  @Output() readonly categoriaSeleccionada = new EventEmitter<string>();
  @Output() readonly carritoSolicitado = new EventEmitter<void>();

  @ViewChild('menuMovil') private menuMovil?: ElementRef<HTMLDialogElement>;
  @ViewChild('botonMenu') private botonMenu?: ElementRef<HTMLButtonElement>;
  @ViewChild('primerEnlaceMovil') private primerEnlaceMovil?: ElementRef<HTMLAnchorElement>;

  readonly menuAbierto = signal(false);
  private readonly logoFallido = signal<string | null>(null);
  private restaurarFocoAlCerrar = true;
  private readonly logoRenderizado = signal<{source:string; url:string} | null>(null);
  readonly logoCircular = computed(() => { const r=this.logoRenderizado(); return r?.source===this.identidad.logoUrl() ? r.url : null; });
  readonly logoVisible = computed(() => this.logoCircular() || this.identidad.logoUrl());
  constructor() {
    effect(onCleanup => {
      const source = this.identidad.logoUrl();
      this.logoRenderizado.set(null);
      if (!publicGalleryImages([source]).length) return;
      let vigente = true;
      onCleanup(() => { vigente = false; });
      void crearFaviconCircular(this.document, source).then(circular => {
        if (vigente && circular && this.identidad.logoUrl() === source) this.logoRenderizado.set({source,url:circular});
      });
    });
  }
  readonly telefono = computed(() => telefonoWhatsapp(this.identidad.config().whatsApp));
  readonly mostrarLogo = computed(() => {
    const logo = this.identidad.logoUrl();
    return Boolean(publicGalleryImages([logo]).length && this.logoFallido() !== logo);
  });
  readonly enlaceWhatsapp = computed(() => this.telefono() ? `https://wa.me/${this.telefono().slice(1)}` : '');

  readonly enlaces = {
    inicio: this.paths.inicio,
    productos: this.paths.productos,
    ofertas: this.paths.ofertas,
    categorias: this.paths.categorias,
    contacto: `${this.paths.inicio}#contacto`
  } as const;

  actualizarBusqueda(texto: string): void {
    this.busquedaActualizada.emit(texto);
  }

  enviarBusqueda(evento: Event): void {
    evento.preventDefault();
    this.buscarSolicitado.emit();
  }

  seleccionarCategoria(nombre: string): void {
    if (this.menuAbierto()) this.cerrarMenuMovil(false);
    this.categoriaSeleccionada.emit(nombre);
  }

  solicitarCarrito(): void {
    if (this.menuAbierto()) this.cerrarMenuMovil(false);
    this.carritoSolicitado.emit();
  }

  abrirMenuMovil(): void {
    const dialogo = this.menuMovil?.nativeElement;
    if (!dialogo || dialogo.open) return;

    this.restaurarFocoAlCerrar = true;
    dialogo.showModal();
    this.menuAbierto.set(true);
    queueMicrotask(() => this.primerEnlaceMovil?.nativeElement.focus());
  }

  cerrarMenuMovil(devolverFoco = true): void {
    const dialogo = this.menuMovil?.nativeElement;
    const estabaAbierto = Boolean(dialogo?.open || this.menuAbierto());
    if (!estabaAbierto) return;

    this.restaurarFocoAlCerrar = devolverFoco;
    if (dialogo?.open) dialogo.close();
    else this.menuAbierto.set(false);
  }

  cerrarDesdeFondo(evento: MouseEvent): void {
    if (evento.target === this.menuMovil?.nativeElement) this.cerrarMenuMovil(true);
  }

  alCerrarDialogo(): void {
    const restaurarFoco = this.restaurarFocoAlCerrar;
    this.restaurarFocoAlCerrar = true;
    this.menuAbierto.set(false);
    if (restaurarFoco) queueMicrotask(() => this.botonMenu?.nativeElement.focus());
  }

  reportarErrorLogo(url: string): void {
    this.logoFallido.set(url);
  }

  etiquetaCarrito(): string {
    return this.totalUnidades === null ? 'Abrir carrito' : `Abrir carrito con ${this.totalUnidades} unidades`;
  }

  textoSubtotalCarrito(): string {
    return this.subtotal === null ? 'Ver carrito' : this.moneda(this.subtotal);
  }

  moneda(valor: number): string {
    return monedaPublica(valor,this.identidad.config());
  }
}
