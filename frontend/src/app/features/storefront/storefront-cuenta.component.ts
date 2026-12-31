import { mensajePublico } from '../../shared/textos/mensajes-visibles-qa';
import { StorefrontCatalogFooterComponent } from './storefront-catalog-footer.component';
import { RecuperarPasswordComponent } from '../../shared/recuperacion/recuperar-password.component';
import { tomarFragmentoRecuperacion } from '../../shared/recuperacion/recuperacion-fragmento';
import { ContactosRecuperacionComponent } from '../../shared/recuperacion/contactos-recuperacion.component';
import {FechaRegionalPipe} from "../../shared/localizacion/formato-regional.pipes";
import { FormControl as DireccionFormControl } from "@angular/forms";
import { DireccionSelectorComponent, DireccionGeograficaEntrada } from "../../shared/direcciones/direccion-selector.component";
import { monedaPublica } from './moneda-publica';
import { TelefonoReglaSelectorComponent } from '../../shared/telefonia/telefono-regla-selector.component';
import { resolverEdicionTelefono } from '../../shared/telefonia/telefono-reglas';
import { CommonModule } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, ElementRef, OnInit, ViewChild, computed, inject, signal } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { Subject, concatMap, forkJoin, from, map, switchMap, takeUntil, toArray } from 'rxjs';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { StorefrontIdentidadService } from './storefront-identidad.service';
import { publicGalleryImages } from './storefront-gallery-state.directive';
import { mapearProducto } from './storefront.catalog';
import { StorefrontCarritoService } from './storefront-carrito.service';
import { StorefrontCuentaService } from './storefront-cuenta.service';
import { StorefrontHeaderComponent } from './storefront-header.component';
import { EstadoConsultaPublica, TiendaDireccionCliente, TiendaNotificacionPedido, TiendaPedidoCuenta, ProductoTienda } from './storefront.models';
import { StorefrontNavigationPaths } from './storefront.paths';
import { StorefrontService } from './storefront.service';
import { StorefrontVerifiedScope } from './storefront-verified-scope';

@Component({
  selector: 'app-storefront-cuenta',
  standalone: true,
  imports: [StorefrontCatalogFooterComponent, RecuperarPasswordComponent, ContactosRecuperacionComponent, FechaRegionalPipe, DireccionSelectorComponent, TelefonoReglaSelectorComponent, CommonModule, ReactiveFormsModule, RouterLink, StorefrontHeaderComponent],
  templateUrl: './storefront-cuenta.component.html',
  styleUrl: './storefront-cuenta.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class StorefrontCuentaComponent implements OnInit {
  @ViewChild("selectorTelefono") selectorTelefono?: TelefonoReglaSelectorComponent;
  readonly paths = inject(StorefrontNavigationPaths);
  private readonly destroyRef = inject(DestroyRef);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private regresarTrasAcceso(): boolean {
    const retorno=this.paths.retornoSeguro(this.route.snapshot.queryParamMap.get('retorno'));
    if (!retorno) return false;
    void this.router.navigateByUrl(retorno,{replaceUrl:true});
    return true;
  }
  private readonly tienda = inject(StorefrontService);
  private readonly carrito = inject(StorefrontCarritoService);
  private readonly finSesion$ = new Subject<void>();
  private readonly scope = inject(StorefrontVerifiedScope, { optional: true });

  private ambitoDireccion(): string | null {
    // El contrato público no expone el ID interno de la empresa.
    if (this.scope) return this.scope.current()?.ambito ?? null;
    const id = this.identidad.config().id;
    return Number.isSafeInteger(id) && id > 0 ? String(id) : null;
  }

  readonly identidad = inject(StorefrontIdentidadService);
  readonly cuenta = inject(StorefrontCuentaService);

  enlaceRecuperacion=tomarFragmentoRecuperacion(window.location,window.history);
  readonly recuperar=signal(!!this.enlaceRecuperacion);
  cerrarRecuperacion(restablecida:boolean):void {
    this.enlaceRecuperacion=null;this.recuperar.set(false);this.loginForm.controls.clave.reset();this.modo.set('login');
    if(restablecida){this.cuenta.olvidarSesionLocal();this.aviso.set('Contraseña actualizada. Inicia sesión nuevamente.');}
  }
  readonly modo = signal<'login' | 'registro'>('login');
  readonly claveVisible = signal(false);
  private readonly logoAccesoFallido = signal('');
  readonly logoAcceso = computed(() => {
    const url = publicGalleryImages([this.identidad.logoUrl()])[0] || '';
    return url !== this.logoAccesoFallido() ? url : '';
  });
  reportarErrorLogoAcceso(url:string):void { this.logoAccesoFallido.set(url); }
  abrirRecuperacion():void {
    this.claveVisible.set(false);
    this.recuperar.set(true);
    this.loginForm.controls.clave.reset();
  }
  navegarTabsAcceso(event:KeyboardEvent):void {
    if (!['ArrowLeft','ArrowRight','Home','End'].includes(event.key) || this.procesando()) return;
    event.preventDefault();
    const siguiente=event.key==='Home'?'login':event.key==='End'?'registro':this.modo()==='login'?'registro':'login';
    this.cambiarModo(siguiente);
    (event.currentTarget as HTMLElement).querySelector<HTMLElement>(siguiente==='login'?'#access-login-tab':'#access-register-tab')?.focus();
  }
  readonly cargando = signal(true);
  readonly procesando = signal(false);
  readonly error = signal('');
  readonly aviso = signal('');
  readonly direcciones = signal<TiendaDireccionCliente[]>([]);
  readonly direccionPendiente = signal<{id:number; ambito:string; perfilId:number} | null>(null);
  @ViewChild('confirmarDireccion') private confirmarDireccion?: ElementRef<HTMLDialogElement>;
  readonly favoritos = signal<number[]>([]);
  readonly pedidos = signal<TiendaPedidoCuenta[]>([]);
  readonly notificaciones = signal<TiendaNotificacionPedido[]>([]);
  readonly catalogo = signal<ProductoTienda[]>([]);
  readonly estado = computed<EstadoConsultaPublica>(() => {
    if (this.cargando()) return 'loading';
    if (this.error()) return 'error';
    return this.cuenta.autenticado() ? 'success' : 'empty';
  });

  readonly productosFavoritos = computed(() => {
    const ids = new Set(this.favoritos());
    return this.catalogo().filter(producto => ids.has(producto.id));
  });

  readonly loginForm = new FormGroup({
    correo: new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.maxLength(150)] }),
    clave: new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.maxLength(128)] })
  });

  readonly registroForm = new FormGroup({
    nombre: new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.maxLength(120)] }),
    correo: new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.email, Validators.maxLength(150)] }),
    clave: new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.minLength(10), Validators.maxLength(128)] })
  });

  readonly direccionForm = new FormGroup({
    alias: new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.maxLength(60)] }),
    recibe: new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.maxLength(120)] }),
    telefono: new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.maxLength(30)] }),
    direccionEntrada: new DireccionFormControl<DireccionGeograficaEntrada|null>(null),
    direccion: new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.maxLength(300)] }),
    predeterminada: new FormControl(false, { nonNullable: true })
  });

  readonly enlaces = {
    inicio: this.paths.inicio,
    productos: this.paths.productos,
    carrito: this.paths.carrito
  } as const;

  ngOnInit(): void {
    this.identidad.cargar().pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => {
      if(this.recuperar()){this.cargando.set(false);return;}
      this.cuenta.restaurar().pipe(takeUntilDestroyed(this.destroyRef)).subscribe(perfil => {
        this.cargando.set(false);
        if (perfil) this.cargarPanel();
      });
    });
  }

  cambiarModo(modo: 'login' | 'registro'): void {
    if(this.procesando()) return;
    this.modo.set(modo);
    this.claveVisible.set(false);
    this.error.set('');
    this.aviso.set('');
  }

  login(): void {
    this.loginForm.markAllAsTouched();
    if (this.loginForm.invalid || this.procesando()) return;
    this.procesando.set(true);
    this.claveVisible.set(false);
    this.error.set('');
    const { correo, clave } = this.loginForm.getRawValue();
    this.cuenta.acceso(correo, clave).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: tipo => {
        this.loginForm.controls.clave.reset();
        if (tipo === 'personal') return;
        this.procesando.set(false);
        this.aviso.set('Iniciaste sesión. Puedes seguir comprando.');
        if (!this.regresarTrasAcceso()) this.cargarPanel();
      },
      error: error => this.fallar(error)
    });
  }

  registrar(): void {
    this.registroForm.markAllAsTouched();
    if (this.registroForm.invalid || this.procesando()) return;
    this.procesando.set(true);
    this.claveVisible.set(false);
    this.error.set('');
    const { nombre, correo, clave } = this.registroForm.getRawValue();
    this.cuenta.registrar(nombre, correo, clave).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => {
        this.procesando.set(false);
        this.registroForm.controls.clave.reset();
        this.aviso.set('Cuenta creada. Puedes seguir comprando como invitado si lo prefieres.');
        if (!this.regresarTrasAcceso()) this.cargarPanel();
      },
      error: error => this.fallar(error)
    });
  }

  cerrarSesion(): void {
    if (!this.cuenta.autenticado()) return;
    this.finSesion$.next();
    this.cancelarEliminarDireccion();
    this.direcciones.set([]);
    this.favoritos.set([]);
    this.pedidos.set([]);
    this.notificaciones.set([]);
    this.catalogo.set([]);
    this.claveVisible.set(false);
    this.loginForm.reset();
    this.registroForm.reset();
    this.direccionForm.reset();this.selectorTelefono?.reset();
    this.procesando.set(false);
    this.cargando.set(false);
    this.error.set('');
    this.aviso.set('Sesión cerrada.');
    this.cuenta.logout().pipe(takeUntilDestroyed(this.destroyRef)).subscribe();
  }

  guardarDireccion(): void {
    this.direccionForm.markAllAsTouched();
    if (!this.cuenta.autenticado() || this.direccionForm.invalid || this.procesando()) return;
    const raw=this.direccionForm.getRawValue();
    const tel=this.selectorTelefono?.resultado(raw.telefono,'',true)??resolverEdicionTelefono(raw.telefono,'',undefined,true);
    if(!tel.valido){this.error.set('Selecciona un país y verifica el prefijo y teléfono.');return;}
    this.procesando.set(true);
    this.cuenta.guardarDireccion({...raw,telefono:tel.e164!,telefonoEntrada:tel.entrada}).pipe(takeUntil(this.finSesion$), takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => {
        this.procesando.set(false);
        this.direccionForm.reset({ alias: '', recibe: '', telefono: '', direccion: '', predeterminada: false });
        this.selectorTelefono?.reset();
        this.aviso.set('Dirección guardada.');
        this.recargarDirecciones();
      },
      error: error => this.fallar(error)
    });
  }

  eliminarDireccion(id: number): void {
    const perfil=this.cuenta.perfil(), ambito=this.ambitoDireccion();
    if (!perfil?.id || !ambito || !this.cuenta.autenticado() || this.procesando() || this.direccionPendiente() ||
        !this.direcciones().some(d=>d.id===id)) return;
    this.direccionPendiente.set({id,ambito,perfilId:perfil.id});
    try { this.confirmarDireccion?.nativeElement.showModal(); }
    catch { this.direccionPendiente.set(null); }
  }

  cancelarEliminarDireccion(evento?: Event): void {
    evento?.preventDefault();
    this.direccionPendiente.set(null);
    const dialogo=this.confirmarDireccion?.nativeElement;
    if (dialogo?.open) dialogo.close();
  }

  alCerrarConfirmacionDireccion(): void { if (!this.confirmarDireccion?.nativeElement.open) this.direccionPendiente.set(null); }

  confirmarEliminarDireccion(): void {
    const pendiente=this.direccionPendiente();
    if (!pendiente) return;
    this.cancelarEliminarDireccion();
    if (this.destroyRef.destroyed || this.procesando() || !this.cuenta.autenticado() ||
        this.cuenta.perfil()?.id!==pendiente.perfilId || this.ambitoDireccion()!==pendiente.ambito ||
        !this.direcciones().some(d=>d.id===pendiente.id)) return;
    this.procesando.set(true);
    this.cuenta.eliminarDireccion(pendiente.id).pipe(takeUntil(this.finSesion$), takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => {
        if (this.cuenta.perfil()?.id!==pendiente.perfilId || this.ambitoDireccion()!==pendiente.ambito) return;
        this.procesando.set(false);
        this.recargarDirecciones();
      },
      error: error => { if (this.cuenta.perfil()?.id===pendiente.perfilId && this.ambitoDireccion()===pendiente.ambito) this.fallar(error); }
    });
  }

  quitarFavorito(productoId: number): void {
    if (!this.cuenta.autenticado() || this.procesando()) return;
    this.procesando.set(true);
    this.cuenta.quitarFavorito(productoId).pipe(takeUntil(this.finSesion$), takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => {
        this.favoritos.update(ids => ids.filter(id => id !== productoId));
        this.procesando.set(false);
      },
      error: error => this.fallar(error)
    });
  }

  recompra(pedido: TiendaPedidoCuenta): void {
    const perfil = this.cuenta.perfil();
    if (!perfil?.id || this.procesando()) return;
    const empresaId = this.identidad.config().id;
    const ids = [...new Set([
      ...this.carrito.productoIdsPersistidos(empresaId, true),
      ...pedido.lineas.map(linea => linea.productoId)
    ])];
    const consultados = new Set(ids);
    this.procesando.set(true);
    this.error.set('');
    this.aviso.set('');
    // El historial no es el catálogo del carrito: consultar la unión vigente antes de hidratar.
    this.obtenerContextoCuenta(ids).pipe(takeUntil(this.finSesion$), takeUntilDestroyed(this.destroyRef)).subscribe({
      next: catalogo => {
        this.procesando.set(false);
        if (this.cuenta.perfil() !== perfil || this.identidad.config().id !== empresaId) return;
        if (this.carrito.productoIdsPersistidos(empresaId, true).some(id => !consultados.has(id))) {
          this.error.set('Tu carrito cambió durante la consulta. Vuelve a intentar la recompra.');
          return;
        }
        this.agregarRecompra(pedido, catalogo.map(mapearProducto), empresaId);
      },
      error: error => {
        this.procesando.set(false);
        if (this.cuenta.perfil() === perfil && this.identidad.config().id === empresaId) this.fallar(error);
      }
    });
  }

  private obtenerContextoCuenta(productoIds: number[]) {
    const ids = [...new Set(productoIds.filter(id => Number.isSafeInteger(id) && id > 0))];
    const grupos: number[][] = [];
    for (let i = 0; i < ids.length; i += 500) grupos.push(ids.slice(i, i + 500));
    return from(grupos).pipe(
      concatMap(grupo => this.tienda.obtenerProductosContexto(grupo)),
      toArray(),
      map(resultados => resultados.flat())
    );
  }

  private agregarRecompra(pedido: TiendaPedidoCuenta, productos: ProductoTienda[], empresaId: number): void {
    if (!productos.length) {
      this.error.set('No pudimos cargar el catálogo vigente para la recompra.');
      return;
    }
    const seleccion = pedido.lineas.map(linea => {
      const producto = productos.find(item => item.id === linea.productoId);
      if (!producto) return null;
      // Prioridad de identidad: variante exacta, snapshot inequívoco o única opción sin snapshot.
      const modelos = linea.productoVarianteId != null
        ? producto.modelos.filter(item => item.productoVarianteId === linea.productoVarianteId)
        : linea.modelo?.trim()
          ? producto.modelos.filter(item => item.nombre.trim() === linea.modelo!.trim())
          : producto.modelos.length === 1 ? producto.modelos : [];
      const modelo = modelos.length === 1 ? modelos[0] : undefined;
      const unidades = linea.cantidad;
      return modelo?.disponible && Number.isSafeInteger(unidades) && unidades > 0
        ? { producto, modelo, unidades } : null;
    });
    if (!seleccion.some(item => item !== null)) {
      this.error.set('Los productos de ese pedido ya no están disponibles para recompra.');
      return;
    }
    this.carrito.hidratar(productos, empresaId, true);
    let agregadas = 0;
    let omitidas = 0;
    let limite = false;
    for (const item of seleccion) {
      if (!item) { omitidas += 1; continue; }
      const actuales = this.carrito.unidadesDe(item.producto.id, item.modelo.clave);
      if (actuales === 0 && this.carrito.items().length >= 500) { omitidas += 1; limite = true; continue; }
      const disponibles = Math.max(0, 999 - actuales);
      if (item.unidades > disponibles) limite = true;
      const agregadasLinea = disponibles > 0
        ? this.carrito.agregar(item.producto, item.modelo, Math.min(item.unidades, disponibles)) : 0;
      agregadas += agregadasLinea;
      if (agregadasLinea < item.unidades) omitidas += 1;
    }
    if (agregadas === 0) {
      this.error.set(limite ? 'Tu carrito alcanzó el límite de referencias o unidades. Revisa tu selección antes de recomprar.'
        : 'Los productos de ese pedido ya no están disponibles para recompra.');
      return;
    }
    this.aviso.set(omitidas > 0
      ? 'Agregamos lo disponible al carrito. Algunos productos o cantidades cambiaron.'
      : 'Pedido agregado al carrito con precios y existencias vigentes.');
    void this.router.navigateByUrl(this.paths.carrito);
  }

  moneda(valor: number): string {
    return monedaPublica(valor,this.identidad.config());
  }

  private cargarPanel(): void {
    if (!this.cuenta.autenticado()) return;
    this.cargando.set(true);
    forkJoin({
      direcciones: this.cuenta.direcciones(),
      favoritos: this.cuenta.favoritos(),
      pedidos: this.cuenta.pedidos(),
      notificaciones: this.cuenta.notificaciones()
    }).pipe(
      switchMap(data => {
        // El historial usa sus snapshots; solo favoritos requiere catálogo vigente.
        return this.obtenerContextoCuenta(data.favoritos).pipe(
          map(catalogo => ({ ...data, catalogo }))
        );
      }),
      takeUntil(this.finSesion$),
      takeUntilDestroyed(this.destroyRef)
    ).subscribe({
      next: data => {
        this.direcciones.set(data.direcciones);
        this.favoritos.set(data.favoritos);
        this.pedidos.set(data.pedidos);
        this.notificaciones.set(data.notificaciones);
        this.catalogo.set(data.catalogo.map(mapearProducto));
        this.cargando.set(false);
      },
      error: error => {
        this.cargando.set(false);
        this.fallar(error);
      }
    });
  }

  private recargarDirecciones(): void {
    this.cuenta.direcciones().pipe(takeUntil(this.finSesion$), takeUntilDestroyed(this.destroyRef)).subscribe({
      next: items => {
        this.direcciones.set(items);
        this.procesando.set(false);
      },
      error: error => this.fallar(error)
    });
  }

  private fallar(error: unknown): void {
    this.procesando.set(false);
    this.cargando.set(false);
    this.error.set(mensajePublico(error, 'No pudimos completar la acción.'));
  }
}
