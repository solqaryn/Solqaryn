import {MonedaRegionalPipe} from "../../shared/localizacion/formato-regional.pipes";
import {FechaRegionalPipe, NumeroRegionalPipe} from "../../shared/localizacion/formato-regional.pipes";
import { MatTooltipModule } from '@angular/material/tooltip';
import { crearAperturaRutaInstitucional } from '../../shared/modal-institucional/apertura-ruta-institucional';
import { descartarRutaInstitucional, confirmarCambioIdentidadRuta } from '../../shared/modal-institucional/descarte-ruta-institucional';
import { TenantContextService } from '../../core/auth/tenant-context.service';
import { idComercial, paginaComercial } from '../../shared/detalle-documental/pagina-comercial';
import { PAGINADOR_ESPANOL_PROVIDER } from '../../shared/paginador-institucional';
import { CommonModule } from '@angular/common';
import { Component, OnDestroy, OnInit, signal, ChangeDetectionStrategy } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatPaginatorModule, PageEvent } from '@angular/material/paginator';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatSelectModule } from '@angular/material/select';
import { finalize, forkJoin, Subscription } from 'rxjs';
import { PermisosRuntimeService } from '../../core/auth/permisos-runtime.service';
import { EstadoSolicitudCompra, SolicitudCompra, SolicitudCompraDetalle, SolicitudCompraFormValue } from '../../core/models/solicitud-compra.model';
import { Producto, ProductoVariante } from '../../core/models/producto.model';
import { Proveedor } from '../../core/models/proveedor.model';
import { ProductoService } from '../../services/producto.service';
import { SolicitudCompraService } from '../../services/solicitud-compra.service';
import { ProveedorService } from '../../services/proveedor.service';
import { AppAlertService } from '../../shared/alerts/app-alert.service';

interface LineaEditorSolicitudCompra {
  productoId: number | null;
  productoVarianteId: number | null;
  cantidadSolicitada: number;
  costoEstimadoUnitario: number | null;
  observacion: string;
  variantes: ProductoVariante[];
  cargandoVariantes: boolean;
  errorVariantes: boolean;
}

@Component({
  viewProviders: [PAGINADOR_ESPANOL_PROVIDER],
  selector: 'app-solicitudes-compra-shell',
  standalone: true,
  imports: [MonedaRegionalPipe, FechaRegionalPipe, NumeroRegionalPipe, MatTooltipModule,
    CommonModule,
    FormsModule,
    MatButtonModule,
    MatFormFieldModule,
    MatIconModule,
    MatInputModule,
    MatPaginatorModule,
    MatProgressSpinnerModule,
    MatSelectModule
  ],
  templateUrl: './solicitudes-compra-shell.component.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrl: './solicitudes-compra-shell.component.scss'
})
export class SolicitudesCompraShellComponent implements OnInit, OnDestroy {
  readonly apertura = crearAperturaRutaInstitucional('Compras');
  readonly solicitudes = signal<SolicitudCompra[]>([]);
  readonly proveedores = signal<Proveedor[]>([]);
  readonly productos = signal<Producto[]>([]);
  readonly totalCount = signal(0);
  readonly loading = signal(true);
  readonly error = signal<string | null>(null);
  readonly detalleId = signal<number | null>(null);
  readonly detalle = signal<SolicitudCompra | null>(null);
  readonly detalleLoading = signal(false);
  readonly detalleError = signal<string | null>(null);
  readonly modoFormulario = signal<'nueva' | 'editar' | null>(null);
  readonly guardando = signal(false);
  readonly accionando = signal(false);
  readonly confirmando = signal(false);
  readonly formError = signal<string | null>(null);
  readonly catalogosLoading = signal(false);
  readonly catalogosError = signal<string | null>(null);

  readonly estados: EstadoSolicitudCompra[] = ['Borrador', 'Solicitada', 'Aprobada', 'Rechazada'];

  page = 1;
  pageSize = 10;
  numero = '';
  estado: EstadoSolicitudCompra | '' = '';
  proveedorId: number | null = null;
  desde = '';
  hasta = '';

  formProveedorId: number | null = null;
  formNotas = '';
  lineas: LineaEditorSolicitudCompra[] = [];

  private listaSubscription?: Subscription;
  private detalleSubscription?: Subscription;
  private routeSubscription?: Subscription;
  private catalogosSubscription?: Subscription;
  private editarDetalleSolicitado = false;
  private readonly cargasVariantes = new Map<LineaEditorSolicitudCompra, Subscription>();
  private secuenciaLista = 0;
  private secuenciaDetalle = 0;
  private destruido = false;
  private mutacionSubscription?: Subscription;

  constructor(
    private solicitudService: SolicitudCompraService,
    private proveedorService: ProveedorService,
    private productoService: ProductoService,
    private permisosRuntime: PermisosRuntimeService,
    private route: ActivatedRoute,
    private router: Router,
    private alerts: AppAlertService,
    private tenant: TenantContextService
  ) { this.contextoInicial = tenant.contextoVerificado(); }

  private readonly contextoInicial: ReturnType<TenantContextService['contextoVerificado']>;
  contextoVigente(): boolean {
    return !this.destruido && !!this.contextoInicial && this.contextoInicial===this.tenant.contextoVerificado();
  }

  ngOnInit(): void {
    this.cargarCatalogos();

    this.routeSubscription = this.route.queryParamMap.subscribe(params => {
      const raw = Number(params.get('detalle'));
      const id = idComercial(raw) ? raw : null;
      const modoRaw = params.get('modo');
      const nueva = modoRaw === 'nueva' && this.puede('Crear');
      const editar = modoRaw === 'editar' && this.puede('Editar') && id !== null;
      this.editarDetalleSolicitado = editar;

      this.detalleId.set(nueva ? null : id);
      this.modoFormulario.set(null);
      this.formError.set(null);
      this.cancelarTodasLasVariantes();
      this.lineas = [];

      if (nueva) {
        ++this.secuenciaDetalle;
        this.detalleSubscription?.unsubscribe();
        this.detalle.set(null);
        this.detalleError.set(null);
        this.detalleLoading.set(false);
        this.prepararNueva();
        this.modoFormulario.set('nueva');
      } else if (id) {
        this.cargarDetalle(id, editar);
      } else {
        ++this.secuenciaDetalle;
        this.detalleSubscription?.unsubscribe();
        this.detalle.set(null);
        this.detalleError.set(null);
        this.detalleLoading.set(false);
      }
    });

    this.cargar();
  }

  ngOnDestroy(): void {
    this.destruido = true;
    ++this.secuenciaLista;
    ++this.secuenciaDetalle;
    this.mutacionSubscription?.unsubscribe();
    this.catalogosSubscription?.unsubscribe();
    this.cancelarTodasLasVariantes();
    this.listaSubscription?.unsubscribe();
    this.detalleSubscription?.unsubscribe();
    this.routeSubscription?.unsubscribe();
  }

  puede(accion: string): boolean {
    return this.contextoVigente() && this.permisosRuntime.puede('Compras', accion);
  }

  operacionEnCurso(): boolean {
    return !this.contextoVigente() || this.guardando() || this.accionando() || this.confirmando() || this.apertura.pendiente();
  }

  private solicitudValida(solicitud: SolicitudCompra | null | undefined): solicitud is SolicitudCompra {
    return !!solicitud && idComercial(solicitud.id) && typeof solicitud.numeroSolicitud === 'string' &&
      this.estados.includes(solicitud.estado) && Array.isArray(solicitud.detalles);
  }

  aplicarFiltros(): void {
    if (this.operacionEnCurso()) return;
    this.page = 1;
    this.cargar();
  }

  limpiarFiltros(): void {
    if (this.operacionEnCurso()) return;
    this.page = 1;
    this.pageSize = 10;
    this.numero = '';
    this.estado = '';
    this.proveedorId = null;
    this.desde = '';
    this.hasta = '';
    this.cargar();
  }

  async abrirNueva(): Promise<void> {
    await this.apertura.abrir('Crear',()=>!this.guardando()&&!this.accionando()&&!this.confirmando()&&this.puede('Crear')&&!this.modoFormulario(),
      ()=>this.router.navigate([], { relativeTo:this.route,queryParams:{modo:'nueva',detalle:null} }));
  }

  abrirDetalle(id: number): void {
    if (this.operacionEnCurso() || !idComercial(id)) return;
    void this.router.navigate([], { relativeTo: this.route, queryParams: { detalle: id, modo: null } });
  }

  async abrirEdicion(id: number): Promise<void> {
    const actual=this.detalle()?.id===id?this.detalle():this.solicitudes().find(s=>s.id===id);
    await this.apertura.abrir('Editar',()=>!this.guardando()&&!this.accionando()&&!this.confirmando()&&this.puede('Editar')&&!this.modoFormulario()&&idComercial(id)&&!!actual&&actual.estado==='Borrador'&&(this.detalle()===actual||this.solicitudes().includes(actual)),
      ()=>this.router.navigate([], { relativeTo:this.route,queryParams:{detalle:id,modo:'editar'} }));
  }

  private firmaBorrador():string{return JSON.stringify([this.formProveedorId,this.formNotas,this.lineas.map(l=>[l.productoId,l.productoVarianteId,l.cantidadSolicitada,l.costoEstimadoUnitario,l.observacion])]);}
  private borradorInicial='';
  hayCambios():boolean{return this.borradorInicial!==this.firmaBorrador();}
  confirmarCambioIdentidad(): Promise<boolean> {
    const modo=this.modoFormulario(), secuencia=this.secuenciaDetalle;
    if(!modo)return Promise.resolve(this.contextoVigente()&&!this.operacionEnCurso());
    if(this.guardando()||this.accionando())return Promise.resolve(false);
    return confirmarCambioIdentidadRuta(this.confirmando,()=>this.contextoVigente()&&!this.guardando()&&!this.accionando()&&
      modo===this.modoFormulario()&&secuencia===this.secuenciaDetalle&&this.puede(modo==='editar'?'Editar':'Crear'),
      ()=>JSON.stringify([this.detalleId(),modo,this.formProveedorId,this.formNotas,this.lineas.map(l=>
        [l.productoId,l.productoVarianteId,l.cantidadSolicitada,l.costoEstimadoUnitario,l.observacion])]),this.alerts,()=>this.hayCambios());
  }

  async volverListado(): Promise<void> {
    if (this.operacionEnCurso()) return;
    const salir=()=>this.router.navigate([], { relativeTo: this.route, queryParams: { detalle: null, modo: null } });
    const modo=this.modoFormulario();
    if (!modo) { await salir(); return; }
    const secuencia=this.secuenciaDetalle;
    await descartarRutaInstitucional(this.confirmando,()=>this.contextoVigente()&&
      modo===this.modoFormulario()&&secuencia===this.secuenciaDetalle&&this.puede(modo==='editar'?'Editar':'Crear'),
      ()=>JSON.stringify([this.detalleId(),modo,this.formProveedorId,this.formNotas,this.lineas.map(l=>
        [l.productoId,l.productoVarianteId,l.cantidadSolicitada,l.costoEstimadoUnitario,l.observacion])]),
      this.alerts,salir,()=>this.hayCambios());
  }

  cargar(): void {
    if (this.destruido) return;
    const secuencia = ++this.secuenciaLista;
    this.listaSubscription?.unsubscribe();
    this.solicitudes.set([]);
    this.totalCount.set(0);
    if (this.desde && this.hasta && this.desde > this.hasta) {
      this.loading.set(false);
      this.error.set('La fecha inicial no puede ser posterior a la fecha final.');
      return;
    }

    this.loading.set(true);
    this.error.set(null);

    const pagina = this.page;
    const tamano = this.pageSize;
    this.listaSubscription = this.solicitudService.getPaged({
      page: pagina,
      pageSize: tamano,
      numero: this.numero,
      estado: this.estado || null,
      proveedorId: this.proveedorId,
      desde: this.normalizarFecha(this.desde, false),
      hasta: this.normalizarFecha(this.hasta, true)
    }).subscribe({
      next: res => {
        if (secuencia !== this.secuenciaLista) return;
        const datos = paginaComercial(res, pagina, tamano, solicitud => this.solicitudValida(solicitud));
        if (!datos) {
          this.solicitudes.set([]);
          this.totalCount.set(0);
          this.error.set(res?.message || 'No fue posible cargar las solicitudes de compra.');
          this.loading.set(false);
          return;
        }
        if (pagina > 1 && pagina > datos.totalPages) {
          this.page = 1;
          this.cargar();
          return;
        }
        this.solicitudes.set(datos.items);
        this.totalCount.set(datos.totalCount);
        this.loading.set(false);
      },
      error: () => {
        if (secuencia !== this.secuenciaLista) return;
        this.error.set('No fue posible cargar las solicitudes de compra.');
        this.solicitudes.set([]);
        this.totalCount.set(0);
        this.loading.set(false);
      }
    });
  }

  onPageChange(event: PageEvent): void {
    if (this.operacionEnCurso() || this.loading() || this.error() ||
        !Number.isSafeInteger(event.pageIndex) || event.pageIndex < 0 || ![10, 25, 50].includes(event.pageSize)) return;
    this.page = event.pageIndex + 1;
    this.pageSize = event.pageSize;
    this.cargar();
  }

  recargarDetalle(): void {
    if (this.operacionEnCurso()) return;
    const id = this.detalleId();
    if (id) this.cargarDetalle(id, this.editarDetalleSolicitado && this.puede('Editar'));
  }

  agregarLinea(): void {
    this.lineas = [...this.lineas, this.crearLinea()];
  }

  quitarLinea(index: number): void {
    if (this.lineas.length <= 1) {
      this.formError.set('La solicitud debe conservar al menos una línea.');
      return;
    }
    const linea = this.lineas[index];
    if (linea) this.cancelarVariantes(linea);
    this.lineas = this.lineas.filter((_, i) => i !== index);
    this.formError.set(null);
  }

  productoCambiado(linea: LineaEditorSolicitudCompra): void {
    linea.productoVarianteId = null;
    this.formError.set(null);
    this.cargarVariantesLinea(linea, false);
  }

  cargandoVariantes(): boolean { return this.lineas.some(linea => linea.cargandoVariantes); }

  variantesFallidas(): boolean { return this.lineas.some(linea => linea.errorVariantes); }

  reintentarVariantes(linea: LineaEditorSolicitudCompra): void {
    if (!this.lineas.includes(linea) || !linea.errorVariantes) return;
    this.formError.set(null);
    this.cargarVariantesLinea(linea, this.modoFormulario() === 'editar' && linea.productoVarianteId != null);
  }

  private cancelarVariantes(linea: LineaEditorSolicitudCompra): void {
    const carga = this.cargasVariantes.get(linea);
    this.cargasVariantes.delete(linea);
    carga?.unsubscribe();
    linea.cargandoVariantes = false;
    linea.errorVariantes = false;
  }

  private cancelarTodasLasVariantes(): void {
    for (const linea of [...this.cargasVariantes.keys()]) this.cancelarVariantes(linea);
  }

  private cargarVariantesLinea(linea: LineaEditorSolicitudCompra, incluirInactivas: boolean): void {
    this.cancelarVariantes(linea);
    linea.variantes = [];
    const productoId = linea.productoId;
    if (!productoId || !this.lineas.includes(linea)) return;
    const carga = new Subscription();
    this.cargasVariantes.set(linea, carga);
    linea.cargandoVariantes = true;
    const vigente = () => this.cargasVariantes.get(linea) === carga &&
      this.lineas.includes(linea) && linea.productoId === productoId;
    const fallo = () => {
      if (!vigente()) return;
      linea.variantes = [];
      linea.errorVariantes = true;
      this.formError.set('No fue posible cargar las variantes del producto seleccionado. Reintenta la consulta.');
    };
    carga.add(this.productoService.getVariantes(productoId, incluirInactivas).pipe(
      finalize(() => {
        if (this.cargasVariantes.get(linea) !== carga) return;
        this.cargasVariantes.delete(linea);
        linea.cargandoVariantes = false;
      })
    ).subscribe({
      next: res => {
        if (!vigente()) return;
        if (!res.success || !Array.isArray(res.data)) { fallo(); return; }
        linea.variantes = res.data.filter(v => v.productoId === productoId && !v.eliminado &&
          (v.activo || (incluirInactivas && v.id === linea.productoVarianteId)));
      },
      error: fallo
    }));
  }

  async guardar(): Promise<void> {
    if(this.modoFormulario()==='editar'&&!this.hayCambios())return;
    if (this.operacionEnCurso()) return;
    const modo = this.modoFormulario();
    const id = this.detalleId();
    const detalle = this.detalle();
    if (modo === 'nueva') {
      if (!this.puede('Crear')) return;
    } else if (modo === 'editar') {
      if (!this.puede('Editar') || !id || detalle?.id !== id || detalle.estado !== 'Borrador' || this.detalleLoading()) return;
    } else {
      return;
    }
    if (this.catalogosLoading() || this.catalogosError()) {
      this.formError.set('Los catálogos no están disponibles. Reintenta la consulta antes de guardar.');
      return;
    }
    const payload = this.construirPayload();
    if (!payload) return;
    const secuencia = this.secuenciaDetalle, previo=JSON.stringify(payload);
    this.guardando.set(true);
    const confirmado=await this.alerts.confirmar({titulo:modo==='editar'?'Confirmar actualización':'Confirmar creación',
      mensaje:'¿Deseas guardar el borrador de solicitud de compra?',detalle:'No se enviará ni se aprobará la solicitud ni se registrarán movimientos.',confirmarTexto:'Guardar'}).catch(()=>false);
    const vigente=()=>this.contextoVigente()&&secuencia===this.secuenciaDetalle&&modo===this.modoFormulario()&&
      id===this.detalleId()&&this.puede(modo==='editar'?'Editar':'Crear')&&!this.catalogosLoading()&&!this.catalogosError()&&
      (modo!=='editar'||(detalle===this.detalle()&&detalle?.estado==='Borrador'&&!this.detalleLoading()));
    if(confirmado!==true||!vigente()||previo!==JSON.stringify(this.construirPayload())){
      this.guardando.set(false);return;
    }
    this.formError.set(null);

    const request = modo === 'editar' && id
      ? this.solicitudService.update(id, payload)
      : this.solicitudService.create(payload);

    this.mutacionSubscription = request.pipe(finalize(() => this.guardando.set(false))).subscribe({
      next: res => {
        if (!this.contextoVigente()) return;
        if (secuencia !== this.secuenciaDetalle) {
          if (!this.destruido) this.cargar();
          return;
        }
        if (!res?.success || !this.solicitudValida(res.data) ||
            (modo === 'editar' && res.data.id !== id)) {
          this.formError.set(res?.message || 'No fue posible guardar la solicitud de compra.');
          return;
        }
        this.detalle.set(res.data);
        this.detalleId.set(res.data.id);
        this.modoFormulario.set(null);
        this.cargar();
        void this.router.navigate([], { relativeTo: this.route, queryParams: { detalle: res.data.id, modo: null } });
      },
      error: err => {
        if (this.contextoVigente() && secuencia === this.secuenciaDetalle) this.formError.set(this.extraerMensaje(err, 'No fue posible guardar la solicitud de compra.'));
      }
    });
  }

  async enviar(solicitud: SolicitudCompra): Promise<void> {
    if (!this.puedeActuar(solicitud, 'Borrador', 'Confirmar')) return;
    const secuencia = this.secuenciaDetalle;
    this.confirmando.set(true);
    let confirmado = false;
    try {
      confirmado = await this.alerts.confirmar({
        titulo: 'Enviar solicitud de compra',
        mensaje: `¿Enviar la solicitud ${solicitud.numeroSolicitud} para revisión?`,
        detalle: 'La solicitud dejará de ser un borrador y pasará a estado solicitada.',
        confirmarTexto: 'Enviar solicitud', cancelarTexto: 'Cancelar'
      });
    } catch {
      return;
    } finally {
      if (!this.destruido) this.confirmando.set(false);
    }
    if (!confirmado || secuencia !== this.secuenciaDetalle || !this.puedeActuar(solicitud, 'Borrador', 'Confirmar')) return;
    this.ejecutarAccion(solicitud.id, 'Solicitada', () => this.solicitudService.enviar(solicitud.id), 'No fue posible enviar la solicitud.');
  }

  async aprobar(solicitud: SolicitudCompra): Promise<void> {
    if (!this.puedeActuar(solicitud, 'Solicitada', 'Aprobar')) return;
    const secuencia = this.secuenciaDetalle;
    this.confirmando.set(true);
    let confirmado: boolean;
    try {
      confirmado = await this.alerts.confirmar({
        titulo: 'Aprobar solicitud de compra',
        mensaje: `¿Aprobar la solicitud ${solicitud.numeroSolicitud}?`,
        detalle: 'La solicitud podrá continuar al flujo de orden de compra con sus líneas y costos trazables.',
        confirmarTexto: 'Aprobar solicitud'
      });
    } finally {
      this.confirmando.set(false);
    }
    if (!confirmado || secuencia !== this.secuenciaDetalle || !this.puedeActuar(solicitud, 'Solicitada', 'Aprobar')) return;
    this.ejecutarAccion(solicitud.id, 'Aprobada', () => this.solicitudService.aprobar(solicitud.id), 'No fue posible aprobar la solicitud.');
  }

  async rechazar(solicitud: SolicitudCompra): Promise<void> {
    if (!this.puedeActuar(solicitud, 'Solicitada', 'Rechazar')) return;
    const secuencia = this.secuenciaDetalle;
    this.confirmando.set(true);
    let motivo: string | null;
    try {
      motivo = await this.alerts.solicitarTexto({
        titulo: 'Rechazar solicitud de compra',
        mensaje: `La solicitud ${solicitud.numeroSolicitud} se marcará como rechazada.`,
        detalle: 'Indica el motivo para conservar la trazabilidad de la decisión.',
        tipo: 'peligro',
        entrada: { etiqueta: 'Motivo de rechazo', requerida: true },
        confirmarTexto: 'Rechazar solicitud'
      });
    } finally {
      this.confirmando.set(false);
    }
    if (!motivo?.trim() || secuencia !== this.secuenciaDetalle || !this.puedeActuar(solicitud, 'Solicitada', 'Rechazar')) return;
    this.ejecutarAccion(solicitud.id, 'Rechazada', () => this.solicitudService.rechazar(solicitud.id, motivo), 'No fue posible rechazar la solicitud.');
  }

  private puedeActuar(solicitud: SolicitudCompra, estado: EstadoSolicitudCompra, permiso: string): boolean {
    const actual = this.detalle();
    return !this.operacionEnCurso() && !this.modoFormulario() &&
      !this.detalleLoading() && this.detalleId() === solicitud.id &&
      actual?.id === solicitud.id && actual.estado === estado && solicitud.estado === estado && this.puede(permiso);
  }

  costoEstimadoTotal(solicitud: SolicitudCompra): number {
    return solicitud.detalles.reduce(
      (total, detalle) => total + (detalle.costoEstimadoUnitario ?? 0) * detalle.cantidadSolicitada,
      0
    );
  }

  costoEstimadoFormulario(): number {
    return this.lineas.reduce((total, linea) => total + (linea.costoEstimadoUnitario ?? 0) * (linea.cantidadSolicitada || 0), 0);
  }

  referenciaProducto(detalle: SolicitudCompraDetalle): string {
    return detalle.productoNombreSnapshot?.trim() || `Producto #${detalle.productoId}`;
  }

  atributosVariante(detalle: SolicitudCompraDetalle): string {
    return [
      detalle.productoMarcaSnapshot,
      detalle.productoModeloSnapshot,
      detalle.productoColorSnapshot,
      detalle.productoTallaSnapshot
    ].filter((valor): valor is string => Boolean(valor?.trim())).join(' · ');
  }

  etiquetaProducto(producto: Producto): string {
    return producto.nombre + (producto.marcaNombre ? ` · ${producto.marcaNombre}` : '');
  }

  etiquetaVariante(variante: ProductoVariante): string {
    return variante.etiqueta?.trim() || [variante.sku, variante.colorNombre, variante.tallaNombre].filter(Boolean).join(' · ');
  }

  cargarCatalogos(): void {
    if (this.guardando()) return;
    this.catalogosSubscription?.unsubscribe();
    this.catalogosLoading.set(true);
    this.catalogosError.set(null);
    this.proveedores.set([]);
    this.productos.set([]);
    const fallo = () => this.catalogosError.set('No fue posible cargar los catálogos de la solicitud. Reintenta la consulta.');
    this.catalogosSubscription = forkJoin({
      proveedores: this.proveedorService.getActivos(),
      productos: this.productoService.getPaged({ page: 1, pageSize: 100, activo: true, tipoInventario: 1 })
    }).pipe(finalize(() => this.catalogosLoading.set(false))).subscribe({
      next: ({ proveedores, productos }) => {
        if (!proveedores?.success || !Array.isArray(proveedores.data) ||
            !productos?.success || !Array.isArray(productos.data?.items)) {
          fallo();
          return;
        }
        this.proveedores.set(proveedores.data);
        this.productos.set(productos.data.items);
      },
      error: fallo
    });
  }

  private prepararNueva(): void {
    this.formProveedorId = null;
    this.formNotas = '';
    this.lineas = [this.crearLinea()];
    this.borradorInicial=this.firmaBorrador();
  }

  private cargarDetalle(id: number, prepararEdicion: boolean): void {
    const secuencia = ++this.secuenciaDetalle;
    this.detalleSubscription?.unsubscribe();
    this.detalleLoading.set(true);
    this.detalleError.set(null);
    this.detalle.set(null);

    this.detalleSubscription = this.solicitudService.getById(id).subscribe({
      next: res => {
        if (secuencia !== this.secuenciaDetalle) return;
        this.detalleLoading.set(false);
        if (!res?.success || !this.solicitudValida(res.data) || res.data.id !== id) {
          this.detalleError.set(res?.message || 'No fue posible consultar la solicitud de compra.');
          return;
        }
        this.detalle.set(res.data);
        if (prepararEdicion) {
          if (res.data.estado !== 'Borrador' || !this.puede('Editar')) {
            this.modoFormulario.set(null);
            this.detalleError.set(res.data.estado !== 'Borrador'
              ? 'Solo las solicitudes en borrador pueden editarse.'
              : 'Tu perfil no tiene permiso para editar solicitudes.');
            return;
          }
          this.prepararEdicion(res.data);
          this.modoFormulario.set('editar');
        }
      },
      error: () => {
        if (secuencia !== this.secuenciaDetalle) return;
        this.detalleError.set('No fue posible cargar el detalle de la solicitud.');
        this.detalleLoading.set(false);
      }
    });
  }

  private prepararEdicion(solicitud: SolicitudCompra): void {
    this.formProveedorId = solicitud.proveedorId ?? null;
    this.formNotas = solicitud.notas ?? '';
    this.cancelarTodasLasVariantes();
    this.lineas = solicitud.detalles.map(detalle => ({
      productoId: detalle.productoId,
      productoVarianteId: detalle.productoVarianteId ?? null,
      cantidadSolicitada: detalle.cantidadSolicitada,
      costoEstimadoUnitario: detalle.costoEstimadoUnitario ?? null,
      observacion: detalle.observacion ?? '',
      variantes: [],
      cargandoVariantes: true,
      errorVariantes: false
    }));

    this.borradorInicial=this.firmaBorrador();
    this.lineas.forEach(linea => this.cargarVariantesLinea(linea, true));
  }

  private construirPayload(): SolicitudCompraFormValue | null {
    if (this.lineas.length === 0) {
      this.formError.set('Agrega al menos una línea a la solicitud.');
      return null;
    }

    try {
      const detalles = this.lineas.map((linea, index) => {
        if (linea.cargandoVariantes) throw new Error(`Espera a que terminen de cargar las variantes de la línea ${index + 1}.`);
        if (linea.errorVariantes) throw new Error(`No fue posible cargar las variantes de la línea ${index + 1}. Reintenta la consulta.`);
        if (linea.productoVarianteId != null && !linea.variantes.some(v => v.id === linea.productoVarianteId && v.productoId === linea.productoId && !v.eliminado)) {
          throw new Error(`Selecciona una variante del producto de la línea ${index + 1}.`);
        }
        if (!linea.productoId) throw new Error(`Selecciona el producto de la línea ${index + 1}.`);
        if (!Number.isFinite(linea.cantidadSolicitada) || linea.cantidadSolicitada <= 0) throw new Error(`La cantidad de la línea ${index + 1} debe ser mayor que cero.`);
        if (linea.costoEstimadoUnitario != null && (!Number.isFinite(linea.costoEstimadoUnitario) || linea.costoEstimadoUnitario < 0)) throw new Error(`El costo estimado de la línea ${index + 1} no puede ser negativo.`);
        return {
          productoId: linea.productoId,
          productoVarianteId: linea.productoVarianteId,
          cantidadSolicitada: linea.cantidadSolicitada,
          costoEstimadoUnitario: linea.costoEstimadoUnitario,
          observacion: linea.observacion.trim() || null
        };
      });

      return {
        proveedorId: this.formProveedorId,
        notas: this.formNotas.trim() || null,
        detalles
      };
    } catch (error) {
      this.formError.set(error instanceof Error ? error.message : 'La solicitud contiene datos inválidos.');
      return null;
    }
  }

  private crearLinea(): LineaEditorSolicitudCompra {
    return {
      productoId: null,
      productoVarianteId: null,
      cantidadSolicitada: 1,
      costoEstimadoUnitario: null,
      observacion: '',
      variantes: [],
      cargandoVariantes: false,
      errorVariantes: false
    };
  }

  private ejecutarAccion(id: number, estadoEsperado: EstadoSolicitudCompra,
    requestFactory: () => ReturnType<SolicitudCompraService['enviar']>, fallback: string): void {
    if (this.operacionEnCurso()) return;
    const secuencia = this.secuenciaDetalle;
    this.accionando.set(true);
    this.detalleError.set(null);
    const reconciliar = () => {
      if (secuencia === this.secuenciaDetalle) {
        this.detalle.set(null);
        this.detalleError.set('No se pudo verificar el resultado de la operación. Consulta nuevamente el detalle antes de repetirla.');
      }
      if (!this.destruido) { this.page = 1; this.cargar(); }
    };
    this.mutacionSubscription = requestFactory().pipe(finalize(() => this.accionando.set(false))).subscribe({
      next: res => {
        if (secuencia !== this.secuenciaDetalle) {
          if (!this.destruido) this.cargar();
          return;
        }
        if (res?.success === false) {
          this.detalleError.set(res.message || fallback);
          return;
        }
        if (res?.success !== true || !this.solicitudValida(res.data) || res.data.id !== id || res.data.estado !== estadoEsperado) {
          reconciliar();
          return;
        }
        this.detalle.set(res.data);
        this.page = 1;
        this.cargar();
      },
      error: reconciliar
    });
  }

  private extraerMensaje(error: unknown, fallback: string): string {
    const err = error as { error?: { message?: string; detail?: string; errors?: string[] } };
    return err?.error?.message || err?.error?.detail || err?.error?.errors?.[0] || fallback;
  }

  private normalizarFecha(valor: string, finDelDia: boolean): string | null {
    if (!valor) return null;
    return `${valor}T${finDelDia ? '23:59:59.999' : '00:00:00.000'}Z`;
  }
}
