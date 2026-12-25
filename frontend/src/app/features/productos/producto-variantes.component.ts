import { MatSlideToggleModule, MatSlideToggleChange } from '@angular/material/slide-toggle';
import { MatTooltipModule } from '@angular/material/tooltip';
import { confirmarCambioIdentidadEditor } from '../../shared/modal-institucional/cambio-identidad-editor';
import { crearAperturaRutaInstitucional } from '../../shared/modal-institucional/apertura-ruta-institucional';
import { mensajeVisible } from '../../shared/textos/mensajes-visibles-qa';
import { MatDialogModule } from '@angular/material/dialog';
import { crearEditorInstitucional } from '../../shared/modal-institucional/acciones-institucionales';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ConsultaRegistroDirective } from '../../shared/consulta-registro/consulta-registro';
import { CommonModule } from '@angular/common';
import { Component, OnInit, inject, signal, effect, untracked, ChangeDetectionStrategy } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { forkJoin, Subscription } from 'rxjs';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatSelectModule } from '@angular/material/select';
import { MatTableModule } from '@angular/material/table';
import { MatSnackBar } from '@angular/material/snack-bar';
import { CatalogoProducto } from '../../core/models/catalogo-producto.model';
import { Producto, ProductoImagen, ProductoVariante, ProductoVarianteFormValue } from '../../core/models/producto.model';
import { CatalogoProductoService } from '../../services/catalogo-producto.service';
import { ProductoService } from '../../services/producto.service';
import { AlmacenService } from '../../services/almacen.service';
import { Almacen } from '../../core/models/almacen.model';
import { ProductoImagenComponent } from '../../shared/producto-imagen/producto-imagen.component';
import { PermisosRuntimeService } from '../../core/auth/permisos-runtime.service';
import { TenantContextService } from '../../core/auth/tenant-context.service';
import { descargarBlobSeguro } from '../../shared/descarga-segura';

const MAX_IMAGENES_VARIANTE = 5;

@Component({
  selector: 'app-producto-variantes',
  standalone: true,
  imports: [MatSlideToggleModule, MatTooltipModule, ConsultaRegistroDirective, MatDialogModule,
    CommonModule, ReactiveFormsModule, MatButtonModule, MatFormFieldModule,
    MatIconModule, MatInputModule, MatProgressSpinnerModule, MatSelectModule, MatTableModule,
    ProductoImagenComponent
  ],
  templateUrl: './producto-variantes.component.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrl: './producto-variantes.component.scss'
})
export class ProductoVariantesComponent implements OnInit {
  readonly editor = crearEditorInstitucional('Productos');
  private readonly aperturaInventario=crearAperturaRutaInstitucional('Inventario');
  private readonly router = inject(Router);
  readonly mutando = signal(false);
  private readonly fb = inject(FormBuilder);
  private readonly productoService = inject(ProductoService);
  private readonly catalogoService = inject(CatalogoProductoService);
  private readonly route = inject(ActivatedRoute);
  private readonly snackBar = inject(MatSnackBar);
  private readonly permisosRuntime = inject(PermisosRuntimeService);
  private readonly tenant = inject(TenantContextService);
  private readonly contextoInicial = this.tenant.contextoVerificado();
  private revalidandoPermisos = false;
  private readonly almacenService = inject(AlmacenService);
  readonly almacenesIniciales = signal<Almacen[]>([]);
  readonly mensajeAlmacen = signal('');

  readonly producto = signal<Producto | null>(null);
  readonly variantes = signal<ProductoVariante[]>([]);
  readonly marcas = signal<CatalogoProducto[]>([]);
  readonly modelos = signal<CatalogoProducto[]>([]);
  readonly colores = signal<CatalogoProducto[]>([]);
  readonly tallas = signal<CatalogoProducto[]>([]);
  readonly loading = signal(true);
  readonly saving = signal(false);
  readonly ajustandoId = signal<number | null>(null);
  readonly errorMessage = signal<string | null>(null);
  readonly editandoId = signal<number | null>(null);
  readonly imagenVariante = signal<ProductoVariante | null>(null);
  readonly imagenesVariante = signal<ProductoImagen[]>([]);
  readonly cargandoImagenes = signal(false);
  readonly subiendoImagenes = signal(false);
  readonly descargandoImagenId = signal<number | null>(null);
  readonly puedeExportar = signal(false);
  readonly displayedColumns = ['variante', 'sku', 'codigoBarras', 'stock', 'costo', 'precio', 'estado', 'acciones'];
  readonly maxImagenesVariante = MAX_IMAGENES_VARIANTE;
  productoId = 0;
  private revision = 0;
  private lectura?: Subscription;
  private lecturaGaleria?: Subscription;
  private lecturaCatalogos?: Subscription;
  private lecturaAlmacenes?: Subscription;
  private descarga?: Subscription;
  readonly catalogosListos = signal(false);
  readonly catalogosFallidos = signal(false);
  readonly contextoBloqueado = signal(false);

  readonly form = this.fb.group({
    marcaId: [null as number | null],
    modeloId: this.fb.control<number | null>({ value: null, disabled: true }),
    colorId: [null as number | null],
    tallaId: [null as number | null],
    sku: ['', Validators.maxLength(80)],
    codigoBarras: ['', Validators.maxLength(120)],
    cantidad: [0, [Validators.required, Validators.min(0)]],
    almacenInicialId: [null as number | null],
    umbralStockBajo: [5, [Validators.required, Validators.min(0)]],
    costo: [0, [Validators.required, Validators.min(0)]],
    precio: [0, [Validators.required, Validators.min(0.01)]]
  });

  constructor() {
    effect(() => {
      const autorizado = this.editor.valido('Editar');
      const exportar = this.editor.valido('Exportar');
      const revalidando = !this.editor.ref && !!this.contextoInicial &&
        this.contextoInicial === this.tenant.contextoVerificado() && !this.permisosRuntime.cargado();
      untracked(() => {
        if (!autorizado) {
          // El guard recarga los permisos al navegar entre IDs. Durante la
          // consulta no se exponen datos ni se permiten operaciones, pero
          // no se convierte la espera de la misma empresa en revocación definitiva.
          if (revalidando && !this.contextoBloqueado()) {
            if (!this.revalidandoPermisos) {
              this.revalidandoPermisos = true;
              this.limpiarIdentidad();
              this.limpiarCatalogos();
              this.errorMessage.set(null);
              this.loading.set(true);
            }
            return;
          }
          this.revalidandoPermisos = false;
          this.contextoBloqueado.set(true);
          this.limpiarIdentidad();
          this.limpiarCatalogos();
          this.loading.set(false);
          this.errorMessage.set('La sesión, empresa o autorización de Productos cambió. Vuelve al listado.');
          this.editor.cerrar(false);
        } else if (!this.contextoBloqueado()) {
          this.puedeExportar.set(exportar);
          if (this.revalidandoPermisos) {
            this.revalidandoPermisos = false;
            this.cargarCatalogos();
            this.cargarAlmacenesIniciales();
            this.cargar();
          }
        }
      });
    });
  }

  private vigente(id: number, revision: number, accion = 'Editar'): boolean {
    return !this.contextoBloqueado() && this.editor.valido('Editar') && this.editor.valido(accion) &&
      id === this.productoId && revision === this.revision && Number.isSafeInteger(id) && id > 0 && id <= 2147483647;
  }

  puedeOperar(): boolean {
    return this.vigente(this.productoId, this.revision) && !this.loading() &&
      this.producto()?.id === this.productoId;
  }

  puedeGuardar(): boolean {
    return this.puedeOperar() && this.catalogosListos() &&
      this.editor.valido(this.editandoId() === null ? 'Crear' : 'Editar');
  }

  puedeEliminarVariante(variante: ProductoVariante): boolean {
    return this.varianteVigente(variante) && !variante.esTecnica && variante.cantidad === 0 &&
      this.editor.valido('EliminarLogico');
  }

  operando(): boolean {
    return this.saving() || this.mutando() || this.subiendoImagenes() || this.ajustandoId() !== null ||
      this.editor.pendiente();
  }

  private varianteVigente(variante: ProductoVariante): boolean {
    return this.puedeOperar() && variante.productoId === this.productoId && this.variantes().includes(variante);
  }

  private galeriaVigente(variante: ProductoVariante): boolean {
    return this.varianteVigente(variante) && this.imagenVariante() === variante;
  }

  private imagenesValidas(variante: ProductoVariante, datos: ProductoImagen[]): boolean {
    return Array.isArray(datos) && datos.every(i => i && Number.isSafeInteger(i.id) && i.id > 0 &&
      (i.productoVarianteId == null || i.productoVarianteId === variante.id)) &&
      new Set(datos.map(i => i.id)).size === datos.length &&
      (datos.every(i => i.productoVarianteId == null) || datos.every(i => i.productoVarianteId === variante.id));
  }

  private limpiarIdentidad(): void {
    this.revision++;
    this.lectura?.unsubscribe();
    this.lecturaGaleria?.unsubscribe();
    this.producto.set(null);
    this.variantes.set([]);
    this.saving.set(false);
    this.mutando.set(false);
    this.subiendoImagenes.set(false);
    this.ajustandoId.set(null);
    this.cerrarImagenesVariante();
    this.restablecerFormulario();
  }

  private limpiarCatalogos(): void {
    this.lecturaCatalogos?.unsubscribe();
    this.lecturaAlmacenes?.unsubscribe();
    this.catalogosListos.set(false);
    this.catalogosFallidos.set(false);
    this.marcas.set([]);
    this.modelos.set([]);
    this.colores.set([]);
    this.tallas.set([]);
    this.almacenesIniciales.set([]);
    this.mensajeAlmacen.set('');
    this.puedeExportar.set(false);
  }

  ngOnInit(): void {
    if (!this.editor.valido('Editar')) {
      this.contextoBloqueado.set(true);
      this.loading.set(false);
      this.errorMessage.set('Producto o autorización inválidos.');
      this.editor.cerrar(false);
      return;
    }
    this.puedeExportar.set(this.editor.valido('Exportar'));
    this.cargarCatalogos();
    this.cargarAlmacenesIniciales();
    if (this.editor.ref) {
      this.seleccionarProducto(this.editor.id ?? 0);
    } else {
      this.route.paramMap.pipe(takeUntilDestroyed(this.editor.destroyRef)).subscribe(params => {
        const raw = params.get('id');
        this.seleccionarProducto(raw && /^\d+$/.test(raw) ? Number(raw) : 0);
      });
    }
  }

  private seleccionarProducto(id: number): void {
    this.limpiarIdentidad();
    this.errorMessage.set(null);
    this.productoId = Number.isSafeInteger(id) && id > 0 && id <= 2147483647 ? id : 0;
    if (this.revalidandoPermisos && this.editor.valido('Editar')) {
      this.revalidandoPermisos = false;
      this.puedeExportar.set(this.editor.valido('Exportar'));
      this.cargarCatalogos();
      this.cargarAlmacenesIniciales();
    }
    this.cargar();
  }

  private cargarCatalogos(): void {
    if (!this.editor.valido('Editar') || this.contextoBloqueado()) return;
    this.lecturaCatalogos?.unsubscribe();
    this.catalogosListos.set(false);
    this.catalogosFallidos.set(false);
    this.lecturaCatalogos = forkJoin({
      marcas: this.catalogoService.getActivos('Marca'),
      modelos: this.catalogoService.getAll('Modelo'),
      colores: this.catalogoService.getActivos('Color'),
      tallas: this.catalogoService.getActivos('Talla')
    }).pipe(takeUntilDestroyed(this.editor.destroyRef)).subscribe({
      next: (res) => {
        if (!this.editor.valido('Editar') || this.contextoBloqueado()) return;
        if (![res.marcas, res.modelos, res.colores, res.tallas].every(r => r?.success === true &&
          Array.isArray(r.data) && r.data.every(c => c && Number.isSafeInteger(c.id) && c.id > 0) &&
          new Set(r.data.map(c => c.id)).size === r.data.length)) {
          this.catalogosFallidos.set(true);
          return;
        }
        this.marcas.set(res.marcas.data);
        this.modelos.set(res.modelos.data.filter(modelo => modelo.activo));
        this.colores.set(res.colores.data);
        this.tallas.set(res.tallas.data);
        this.catalogosListos.set(true);
      },
      error: () => {
        if (this.editor.valido('Editar') && !this.contextoBloqueado())
          this.catalogosFallidos.set(true);
      }
    });
  }

  reintentar(): void {
    if (!this.vigente(this.productoId, this.revision) || this.operando()) return;
    this.errorMessage.set(null);
    if (!this.catalogosListos()) this.cargarCatalogos();
    this.cargarAlmacenesIniciales();
    this.cargar();
  }

  cargar(): void {
    const id = this.productoId;
    const revision = this.revision;
    if (!this.vigente(id, revision)) {
      this.loading.set(false);
      this.errorMessage.set('Producto o autorización inválidos.');
      this.editor.cerrar(false);
      return;
    }
    this.lectura?.unsubscribe();
    const galeriaId = this.imagenVariante()?.id;
    this.cerrarImagenesVariante();
    this.producto.set(null);
    this.variantes.set([]);
    this.loading.set(true);
    this.lectura = this.productoService.getById(id).pipe(takeUntilDestroyed(this.editor.destroyRef)).subscribe({
      next: (res) => {
        if (!this.vigente(id, revision)) return;
        const p = res?.success === true ? res.data : null;
        if (!p || p.id !== id || !Array.isArray(p.variantes) ||
          !p.variantes.every(v => v && v.productoId === id && Number.isSafeInteger(v.id) && v.id > 0) ||
          new Set(p.variantes.map(v => v.id)).size !== p.variantes.length) {
          this.errorMessage.set('El servidor no devolvió el producto y sus variantes de forma consistente.');
          this.loading.set(false);
          return;
        }
        this.producto.set(p);
        this.variantes.set(p.variantes);
        this.loading.set(false);
        const refrescada = p.variantes.find(v => v.id === galeriaId);
        if (refrescada) {
          this.imagenVariante.set(refrescada);
          this.cargarImagenesVariante(refrescada, false);
        }
      },
      error: () => {
        if (!this.vigente(id, revision)) return;
        this.errorMessage.set('No se pudo cargar el producto. Reintenta la consulta.');
        this.loading.set(false);
      }
    });
  }

  modelosDeMarca(marcaId: number | null | undefined): CatalogoProducto[] {
    if (!marcaId) return [];
    return this.modelos().filter(modelo => modelo.catalogoPadreId === Number(marcaId));
  }

  onMarcaChange(): void {
    const marcaId = this.form.controls.marcaId.value;
    const modelo = this.form.controls.modeloId;
    if (!marcaId || (modelo.value && !this.modelosDeMarca(marcaId).some(item => item.id === modelo.value))) {
      modelo.setValue(null);
    }
    this.sincronizarEstadoModelo();
  }

  private sincronizarEstadoModelo(): void {
    const modelo = this.form.controls.modeloId;
    const marca = this.form.controls.marcaId.value;
    if (marca && modelo.disabled) modelo.enable({ emitEvent: false });
    if (!marca && modelo.enabled) modelo.disable({ emitEvent: false });
  }

  private varianteInicial = JSON.stringify(this.form.getRawValue());
  private hayCambiosVariante(): boolean {
    return this.varianteInicial !== JSON.stringify(this.form.getRawValue());
  }

  async editar(variante: ProductoVariante): Promise<void> {
    if (!this.varianteVigente(variante) || this.operando() || !this.catalogosListos()) return;
    if (variante.esTecnica) {
      this.errorMessage.set('La variante técnica representa un producto simple. Convierte el producto a variantes desde Editar producto.');
      return;
    }
    const id = this.productoId, revision = this.revision, anterior = this.editandoId();
    const datos = JSON.stringify(this.form.getRawValue());
    const aceptado = !this.hayCambiosVariante() || await this.editor.confirmar('Editar', {
      titulo: 'Descartar cambios', mensaje: '¿Editar esta variante?',
      detalle: 'Se descartarán solo los cambios sin guardar del formulario anterior.',
      confirmarTexto: 'Descartar cambios', cancelarTexto: 'Continuar editando'
    });
    if (!aceptado || !this.vigente(id, revision) || !this.varianteVigente(variante) || !this.catalogosListos() ||
        anterior !== this.editandoId() || datos !== JSON.stringify(this.form.getRawValue())) return;
    this.editandoId.set(variante.id);
    this.form.controls.cantidad.enable({ emitEvent: false });
    this.form.setValue({
      marcaId: variante.marcaId ?? null,
      modeloId: variante.modeloId ?? null,
      colorId: variante.colorId ?? null,
      tallaId: variante.tallaId ?? null,
      sku: variante.sku,
      codigoBarras: variante.codigoBarras ?? '',
      cantidad: variante.cantidad,
      almacenInicialId: null,
      umbralStockBajo: variante.umbralStockBajo,
      costo: variante.costo,
      precio: variante.precio
    });
    // Al cargar una variante histórica, conservar sus valores y sincronizar sólo la disponibilidad.
    this.sincronizarEstadoModelo();
    this.form.controls.cantidad.disable({ emitEvent: false });
    this.varianteInicial = JSON.stringify(this.form.getRawValue());
    if (this.editor.ref) document.getElementById('editor-variante')?.scrollIntoView({ block: 'start' });
    else window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  async cerrarModal(): Promise<void> {
    if (this.operando()) return;
    const id = this.productoId, revision = this.revision, editando = this.editandoId();
    const datos = JSON.stringify(this.form.getRawValue());
    const aceptado = !this.hayCambiosVariante() || await this.editor.confirmar('Editar', {
      titulo: 'Descartar cambios', mensaje: '¿Cerrar las variantes de este producto?',
      detalle: 'Se descartarán los cambios sin guardar. Los cambios ya guardados se conservan.',
      confirmarTexto: 'Descartar cambios', cancelarTexto: 'Continuar editando'
    });
    if (aceptado && this.vigente(id, revision) && editando === this.editandoId() &&
        datos === JSON.stringify(this.form.getRawValue())) this.editor.cerrar(true);
  }

  async cancelar(): Promise<void> {
    if (this.operando() || !this.puedeOperar()) return;
    const id = this.productoId, revision = this.revision, editando = this.editandoId();
    const datos = JSON.stringify(this.form.getRawValue());
    const aceptado = !this.hayCambiosVariante() || await this.editor.confirmar('Editar', {
      titulo: 'Descartar cambios', mensaje: '¿Descartar los cambios de esta variante?',
      detalle: 'Se conservan los datos ya guardados; no se modificará el registro.',
      confirmarTexto: 'Descartar cambios', cancelarTexto: 'Continuar editando'
    });
    if (aceptado && this.vigente(id, revision) && editando === this.editandoId() &&
        datos === JSON.stringify(this.form.getRawValue())) this.restablecerFormulario();
  }

  private restablecerFormulario(): void {
    this.editandoId.set(null);
    this.form.controls.cantidad.enable({ emitEvent: false });
    this.form.reset({
      marcaId: null,
      modeloId: null,
      colorId: null,
      tallaId: null,
      sku: '',
      codigoBarras: '',
      cantidad: 0,
      almacenInicialId: null,
      umbralStockBajo: 5,
      costo: 0,
      precio: 0
    });
    this.sincronizarEstadoModelo();
    this.varianteInicial = JSON.stringify(this.form.getRawValue());
  }

  puedeAjustarVariante(variante: ProductoVariante): boolean {
    return this.varianteVigente(variante) && variante.activo && !variante.eliminado &&
      this.permisosRuntime.puede('Inventario', 'Crear');
  }

  async ajustarStock(variante: ProductoVariante): Promise<void> {
    await this.abrirEditorInventario(variante,'/inventario/ajustes/nuevo');
  }

  async configurarExistencia(variante: ProductoVariante): Promise<void> {
    await this.abrirEditorInventario(variante,'/inventario/existencias/nueva');
  }

  private async abrirEditorInventario(variante: ProductoVariante, ruta: string): Promise<void> {
    if (!this.puedeAjustarVariante(variante) || this.operando()) return;
    const id=this.productoId, revision=this.revision, edicion=this.editandoId(), datos=JSON.stringify(this.form.getRawValue()), galeria=this.imagenVariante();
    this.ajustandoId.set(variante.id);
    try {
      if(this.hayCambiosVariante()){
        const aceptar=await this.editor.confirmar('Editar',{titulo:'Descartar cambios',mensaje:'¿Abrir el ajuste de inventario?',detalle:'Se descartarán solo los cambios sin guardar de la variante.',confirmarTexto:'Descartar cambios',cancelarTexto:'Continuar editando'});
        if(!aceptar||!this.vigente(id,revision)||edicion!==this.editandoId()||datos!==JSON.stringify(this.form.getRawValue())||galeria!==this.imagenVariante())return;
      }
      const resultado=await this.aperturaInventario.abrir('Crear',()=>this.vigente(id,revision)&&
        this.puedeAjustarVariante(variante)&&edicion===this.editandoId()&&datos===JSON.stringify(this.form.getRawValue())&&galeria===this.imagenVariante(),
        ()=>this.router.navigate([ruta],{queryParams:{productoId:id,productoVarianteId:variante.id}}),
        'Se abrirá el editor de inventario de esta variante. Los datos sin guardar del formulario actual se descartarán; los registrados se conservan.');
      if(resultado.estado==='ejecutada'&&resultado.resultado===true)this.editor.cerrar(false);
      else if(resultado.estado==='resultado-incierto'||(resultado.estado==='ejecutada'&&resultado.resultado!==true)){
        if(this.vigente(id,revision))this.errorMessage.set('No se pudo abrir el editor de inventario.');
      }
    } finally {
      if(this.vigente(id,revision))this.ajustandoId.set(null);
    }
  }

  confirmarCambioIdentidad(): Promise<boolean> {
    return confirmarCambioIdentidadEditor(this.editor,()=>this.puedeOperar()&&!this.operando(),
      ()=>JSON.stringify([this.productoId,this.revision,this.editandoId(),this.form.getRawValue(),
        this.imagenVariante()?.id,this.imagenesVariante().map(x=>[x.id,x.url,x.esPrincipal])]),()=>this.hayCambiosVariante());
  }

  async volverProducto(): Promise<void> {
    if(this.operando())return;
    const id=this.productoId, revision=this.revision, datos=JSON.stringify(this.form.getRawValue()), editando=this.editandoId();
    if(!this.vigente(id,revision)){await this.router.navigate(['/productos']);return;}
    const aceptado=!this.hayCambiosVariante()||await this.editor.confirmar('Editar',{titulo:'Descartar cambios',mensaje:'¿Volver al producto?',
      detalle:'Se descartarán los datos sin guardar. Las variantes ya registradas se conservan.',confirmarTexto:'Descartar cambios',cancelarTexto:'Continuar editando'});
    if(aceptado&&this.vigente(id,revision)&&datos===JSON.stringify(this.form.getRawValue())&&editando===this.editandoId())await this.router.navigate(['/productos',id]);
  }

  private cargarAlmacenesIniciales(): void {
    this.lecturaAlmacenes?.unsubscribe();
    this.almacenesIniciales.set([]);
    if (!this.editor.valido('Editar') || this.contextoBloqueado()) return;
    if (!this.permisosRuntime.puede('Inventario', 'Crear') || !this.permisosRuntime.puede('Almacenes', 'Ver')) {
      this.mensajeAlmacen.set('Para registrar existencias iniciales necesitas permisos de Inventario y Almacenes.');
      return;
    }
    this.mensajeAlmacen.set('Cargando almacenes activos…');
    this.lecturaAlmacenes = this.almacenService.getActivos().pipe(takeUntilDestroyed(this.editor.destroyRef)).subscribe({
      next: res => {
        if (!this.editor.valido('Editar') || this.contextoBloqueado() ||
            !this.permisosRuntime.puede('Inventario', 'Crear') || !this.permisosRuntime.puede('Almacenes', 'Ver')) return;
        if (res?.success !== true || !Array.isArray(res.data)) {
          this.mensajeAlmacen.set('No se pudieron verificar los almacenes activos.');
          return;
        }
        const almacenes = res.data.filter(a => a.activo && (a.tipo === 'Tienda' || a.tipo === 'Bodega'));
        this.almacenesIniciales.set(almacenes);
        this.mensajeAlmacen.set(almacenes.length ? '' : 'No hay almacenes activos de tipo Tienda o Bodega. Registra uno antes de agregar existencias.');
      },
      error: () => this.mensajeAlmacen.set('No se pudieron cargar los almacenes. Vuelve a abrir el formulario.')
    });
  }

  async guardar(): Promise<void> {
    if(this.editandoId()!==null&&!this.hayCambiosVariante())return;
    if (this.operando() || !this.puedeGuardar()) return;
    const id = this.productoId, revision = this.revision;
    const vigente = () => this.vigente(id, revision) && this.puedeOperar();
    if (this.form.invalid || this.form.disabled) {
      this.form.markAllAsTouched();
      return;
    }

    const raw = this.form.getRawValue();
    const almacenInicialId = !this.editandoId() && Number(raw.cantidad) > 0 ? raw.almacenInicialId : null;
    const stockInicial = !this.editandoId() && Number(raw.cantidad) > 0;
    const autorizadoStock = () => this.permisosRuntime.puede('Inventario', 'Crear') && this.permisosRuntime.puede('Almacenes', 'Ver');
    if (stockInicial && (!autorizadoStock() || !this.almacenesIniciales().some(a => a.id === almacenInicialId))) {
      this.errorMessage.set(this.mensajeAlmacen() || 'Selecciona el almacén donde se registrarán las existencias iniciales.');
      return;
    }
    const value: ProductoVarianteFormValue = {
      almacenInicialId,
      marcaId: raw.marcaId || null,
      modeloId: raw.modeloId || null,
      colorId: raw.colorId || null,
      tallaId: raw.tallaId || null,
      sku: raw.sku?.trim()?.toUpperCase() || undefined,
      codigoBarras: raw.codigoBarras?.trim() || undefined,
      cantidad: Number(raw.cantidad),
      umbralStockBajo: Number(raw.umbralStockBajo),
      costo: Number(raw.costo),
      precio: Number(raw.precio)
    };

    if (![value.cantidad, value.umbralStockBajo].every(n => Number.isSafeInteger(n) && n >= 0 && n <= 2147483647) ||
        !Number.isFinite(value.costo) || value.costo < 0 || !Number.isFinite(value.precio) || value.precio <= 0) {
      this.errorMessage.set('Revisa las cantidades, el umbral, el costo y el precio de la variante.');
      return;
    }
    if (!value.marcaId && !value.modeloId && !value.colorId && !value.tallaId) {
      this.errorMessage.set('Define al menos una dimensión: Marca, Modelo, Color o Talla.');
      return;
    }
    if (value.modeloId && !value.marcaId) {
      this.errorMessage.set('Para utilizar Modelo debes seleccionar su Marca.');
      return;
    }

    const duplicada = this.variantes().some(v =>
      !v.esTecnica &&
      v.id !== this.editandoId() &&
      (v.marcaId ?? null) === value.marcaId &&
      (v.modeloId ?? null) === value.modeloId &&
      (v.colorId ?? null) === value.colorId &&
      (v.tallaId ?? null) === value.tallaId);
    if (duplicada) {
      this.errorMessage.set('Ya existe una variante con la misma combinación de Marca, Modelo, Color y Talla.');
      return;
    }

    this.saving.set(true);
    const editando = this.editandoId();
    const varianteOriginal = editando === null ? null : this.variantes().find(v => v.id === editando);
    if (editando !== null && (!varianteOriginal || varianteOriginal.esTecnica || varianteOriginal.cantidad !== value.cantidad)) {
      this.saving.set(false);
      this.errorMessage.set('La variante cambió. Vuelve a consultar sus datos antes de editar.');
      return;
    }
    const accion = editando === null ? 'Crear' : 'Editar';
    const aceptado = await this.editor.confirmar(accion, { titulo: editando ? 'Guardar cambios de variante' : 'Crear variante', mensaje: '¿Confirma guardar esta combinación de producto?', confirmarTexto: 'Guardar' });
    if (!vigente()) return;
    if (!aceptado || !this.editor.valido(accion) || editando !== this.editandoId() ||
        JSON.stringify(raw) !== JSON.stringify(this.form.getRawValue()) ||
        (stockInicial && (!autorizadoStock() || !this.almacenesIniciales().some(a => a.id === almacenInicialId)))) {
      this.saving.set(false);
      return;
    }
    this.errorMessage.set(null);
    const request$ = editando
      ? this.productoService.actualizarVariante(id, editando, value)
      : this.productoService.crearVariante(id, value);

    request$.pipe(takeUntilDestroyed(this.editor.destroyRef)).subscribe({
      next: res => {
        if (!vigente()) return;
        this.saving.set(false);
        if (res?.success === true && res.data?.productoId === id &&
            Number.isSafeInteger(res.data.id) && res.data.id > 0 && (!editando || res.data.id === editando)) {
          this.restablecerFormulario();
          this.snackBar.open('Variante multidimensional guardada correctamente.', 'Cerrar', { duration: 3000 });
        } else {
          this.errorMessage.set('No se pudo confirmar la variante guardada. Se consultará el producto.');
        }
        this.cargar();
      },
      error: (err) => {
        if (!vigente()) return;
        this.saving.set(false);
        this.errorMessage.set(mensajeVisible('variantes', err.error?.message ?? 'No se pudo guardar la variante.'));
      }
    });
  }

  cambiarEstadoSwitch(variante:ProductoVariante, evento:MatSlideToggleChange):void { evento.source.checked=variante.activo; void this.cambiarEstado(variante); }
  async cambiarEstado(variante: ProductoVariante): Promise<void> {
    if (!this.varianteVigente(variante) || variante.esTecnica || this.operando()) return;
    const id = this.productoId, revision = this.revision;
    const vigente = () => this.vigente(id, revision) && this.varianteVigente(variante);
    this.mutando.set(true);
    const accion = variante.activo ? 'Desactivar' : 'Activar';
    const aceptado = await this.editor.confirmar('Editar', { titulo: accion + ' variante', mensaje: '¿Confirma cambiar el estado de ' + variante.sku + '?', confirmarTexto: accion });
    if (!vigente()) return;
    if (!aceptado) { this.mutando.set(false); return; }
    this.productoService.cambiarEstadoVariante(id, variante.id, !variante.activo).pipe(takeUntilDestroyed(this.editor.destroyRef)).subscribe({
      next: res => {
        if (!vigente()) return;
        this.mutando.set(false);
        if (res?.success !== true) this.errorMessage.set('No se pudo confirmar el estado de la variante.');
        this.restablecerFormulario();
        this.cargar();
      },
      error: err => {
        if (!vigente()) return;
        this.mutando.set(false);
        this.errorMessage.set(mensajeVisible('variantes', err.error?.message ?? 'No se pudo cambiar el estado.'));
      }
    });
  }

  async eliminar(variante: ProductoVariante): Promise<void> {
    if (!this.puedeEliminarVariante(variante) || this.operando()) return;
    const id = this.productoId, revision = this.revision;
    const vigente = () => this.vigente(id, revision) && this.varianteVigente(variante);
    this.mutando.set(true);
    const confirmado = await this.editor.confirmar('EliminarLogico', {
      titulo: 'Eliminar variante',
      mensaje: `¿Eliminar lógicamente la variante ${variante.etiqueta || variante.sku}? Solo es posible con stock cero.`,
      tipo: 'peligro', confirmarTexto: 'Eliminar variante'
    });
    if (!vigente()) return;
    if (!confirmado || !this.puedeEliminarVariante(variante)) { this.mutando.set(false); return; }
    this.productoService.eliminarVariante(id, variante.id).pipe(takeUntilDestroyed(this.editor.destroyRef)).subscribe({
      next: res => {
        if (!vigente()) return;
        this.mutando.set(false);
        if (res?.success === true) {
          if (this.imagenVariante()?.id === variante.id) this.cerrarImagenesVariante();
          this.snackBar.open('Variante eliminada lógicamente.', 'Cerrar', { duration: 3000 });
        } else this.errorMessage.set('No se pudo confirmar la eliminación.');
        this.restablecerFormulario();
        this.cargar();
      },
      error: err => {
        if (!vigente()) return;
        this.mutando.set(false);
        this.errorMessage.set(mensajeVisible('variantes', err.error?.message ?? 'No se pudo eliminar la variante.'));
      }
    });
  }

  gestionarImagenes(variante: ProductoVariante): void {
    if (!this.varianteVigente(variante) || this.operando()) return;
    this.cerrarImagenesVariante();
    this.imagenVariante.set(variante);
    this.cargarImagenesVariante(variante, true);
  }

  cerrarImagenesVariante(): void {
    this.lecturaGaleria?.unsubscribe();
    this.descarga?.unsubscribe();
    this.imagenVariante.set(null);
    this.imagenesVariante.set([]);
    this.cargandoImagenes.set(false);
    this.descargandoImagenId.set(null);
  }

  cargarImagenesVariante(variante: ProductoVariante, desplazar: boolean): void {
    if (!this.galeriaVigente(variante)) return;
    const id = this.productoId, revision = this.revision;
    const vigente = () => this.vigente(id, revision) && this.galeriaVigente(variante);
    this.lecturaGaleria?.unsubscribe();
    this.descarga?.unsubscribe();
    this.descargandoImagenId.set(null);
    this.imagenesVariante.set([]);
    this.cargandoImagenes.set(true);
    this.lecturaGaleria = this.productoService.getImagenesVariante(id, variante.id).pipe(takeUntilDestroyed(this.editor.destroyRef)).subscribe({
      next: res => {
        if (!vigente()) return;
        this.cargandoImagenes.set(false);
        if (res?.success !== true || !this.imagenesValidas(variante, res.data)) {
          this.errorMessage.set('No se pudo verificar la galería de la variante seleccionada.');
          return;
        }
        this.imagenesVariante.set(res.data);
        if (desplazar) setTimeout(() => {
          if (vigente()) document.getElementById('galeria-variante')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
        });
      },
      error: err => {
        if (!vigente()) return;
        this.cargandoImagenes.set(false);
        this.errorMessage.set(mensajeVisible('variantes', err.error?.message ?? 'No se pudieron cargar las imágenes de la variante.'));
      }
    });
  }

  get imagenesSonFallback(): boolean {
    const imagenes = this.imagenesVariante();
    return imagenes.length > 0 && imagenes.every(imagen => imagen.productoVarianteId == null);
  }

  get imagenesEspecificasCount(): number {
    return this.imagenesVariante().filter(imagen => imagen.productoVarianteId != null).length;
  }

  get espaciosImagenesVariante(): number {
    return Math.max(0, this.maxImagenesVariante - this.imagenesEspecificasCount);
  }

  async onImagenesVarianteSelected(event: Event): Promise<void> {
    const variante = this.imagenVariante();
    const input = event.target as HTMLInputElement;
    const archivos = Array.from(input.files ?? []);
    input.value = '';
    if (!variante || !this.galeriaVigente(variante) || this.operando() || this.cargandoImagenes() || archivos.length === 0) return;
    const id = this.productoId, revision = this.revision;
    const vigente = () => this.vigente(id, revision) && this.galeriaVigente(variante);
    if (variante.esTecnica) {
      this.errorMessage.set('La variante técnica usa la galería general del producto.');
      return;
    }

    const seleccion = archivos.slice(0, this.espaciosImagenesVariante);
    if (seleccion.length === 0) {
      this.errorMessage.set(`La variante ya alcanzó el máximo de ${this.maxImagenesVariante} imágenes.`);
      return;
    }
    if (archivos.length > seleccion.length) {
      this.errorMessage.set(`Solo se cargarán ${seleccion.length} imagen(es); el máximo por variante es ${this.maxImagenesVariante}.`);
    }

    this.subiendoImagenes.set(true);
    const aceptado = await this.editor.confirmar('Editar', { titulo: 'Agregar imágenes', mensaje: '¿Confirma guardar las imágenes seleccionadas?', confirmarTexto: 'Guardar' });
    if (!vigente()) {
      if (this.vigente(id, revision)) this.subiendoImagenes.set(false);
      return;
    }
    if (!aceptado) { this.subiendoImagenes.set(false); return; }
    this.productoService.agregarImagenesVariante(id, variante.id, seleccion).pipe(takeUntilDestroyed(this.editor.destroyRef)).subscribe({
      next: res => {
        if (!this.vigente(id, revision)) return;
        this.subiendoImagenes.set(false);
        if (!vigente()) return;
        if (res?.success !== true || !this.imagenesValidas(variante, res.data)) {
          this.errorMessage.set('No se pudo confirmar la galería guardada. Se consultará nuevamente.');
          this.cargarImagenesVariante(variante, false);
          return;
        }
        this.imagenesVariante.set(res.data);
        this.errorMessage.set(null);
        this.snackBar.open('Galería específica de la variante actualizada.', 'Cerrar', { duration: 3000 });
      },
      error: (err) => {
        if (!this.vigente(id, revision)) return;
        this.subiendoImagenes.set(false);
        if (!vigente()) return;
        this.errorMessage.set(mensajeVisible('variantes', err.error?.message ?? 'No se pudieron subir las imágenes de la variante.'));
      }
    });
  }

  descargarImagenVariante(imagen: ProductoImagen): void {
    const producto = this.producto();
    const variante = this.imagenVariante();
    if (!producto || !variante || !this.galeriaVigente(variante) || !this.editor.valido('Exportar') ||
        !this.imagenesVariante().includes(imagen) || this.descargandoImagenId() !== null) return;
    const id = this.productoId, revision = this.revision;
    const vigente = () => this.vigente(id, revision, 'Exportar') && this.galeriaVigente(variante) &&
      this.imagenesVariante().includes(imagen);
    this.descargandoImagenId.set(imagen.id);
    this.descarga = this.productoService.descargarImagenVariante(id, variante.id, imagen.id).pipe(takeUntilDestroyed(this.editor.destroyRef)).subscribe({
      next: (blob) => {
        if (!this.vigente(id, revision) || !this.galeriaVigente(variante)) return;
        this.descargandoImagenId.set(null);
        if (!vigente()) return;
        const etiqueta = (variante.etiqueta || variante.sku || 'variante')
          .replace(/[^a-zA-Z0-9_-]+/g, '_');
        const extension = blob.type.includes('png') ? 'png' : blob.type.includes('webp') ? 'webp' : 'jpg';
        const nombre = `${producto.nombre}-${etiqueta}-${imagen.orden + 1}.${extension}`;
        if (!descargarBlobSeguro(blob, nombre, 'imagen-variante')) {
          this.snackBar.open('El archivo descargado está vacío.', 'Cerrar', { duration: 5000 });
        }
      },
      error: () => {
        if (!this.vigente(id, revision) || !this.galeriaVigente(variante)) return;
        this.descargandoImagenId.set(null);
        if (!vigente()) return;
        this.snackBar.open('No se pudo descargar la imagen de la variante.', 'Cerrar', { duration: 5000 });
      }
    });
  }

  async marcarPrincipalVariante(imagen: ProductoImagen): Promise<void> {
    const variante = this.imagenVariante();
    if (!variante || !this.galeriaVigente(variante) || this.operando() || this.cargandoImagenes() ||
        !this.imagenesVariante().includes(imagen) || imagen.productoVarianteId !== variante.id || imagen.esPrincipal) return;
    const id = this.productoId, revision = this.revision;
    const vigente = () => this.vigente(id, revision) && this.galeriaVigente(variante);
    this.mutando.set(true);
    const confirmado = await this.editor.confirmar('Editar', { titulo: 'Cambiar imagen principal', mensaje: '¿Confirma usar esta imagen como principal?', confirmarTexto: 'Guardar' });
    if (!this.vigente(id, revision)) return;
    if (!confirmado || !vigente() || !this.imagenesVariante().includes(imagen)) { this.mutando.set(false); return; }
    this.productoService.marcarImagenPrincipalVariante(id, variante.id, imagen.id).pipe(takeUntilDestroyed(this.editor.destroyRef)).subscribe({
      next: res => {
        if (!this.vigente(id, revision)) return;
        this.mutando.set(false);
        if (!vigente()) return;
        if (res?.success !== true) this.errorMessage.set('No se pudo confirmar la imagen principal.');
        this.cargarImagenesVariante(variante, false);
      },
      error: err => {
        if (!this.vigente(id, revision)) return;
        this.mutando.set(false);
        if (vigente()) this.errorMessage.set(mensajeVisible('variantes', err.error?.message ?? 'No se pudo cambiar la imagen principal de la variante.'));
      }
    });
  }

  async eliminarImagenVariante(imagen: ProductoImagen): Promise<void> {
    const variante = this.imagenVariante();
    if (!variante || !this.galeriaVigente(variante) || this.operando() || this.cargandoImagenes() ||
        !this.imagenesVariante().includes(imagen) || imagen.productoVarianteId !== variante.id) return;
    const id = this.productoId, revision = this.revision;
    const vigente = () => this.vigente(id, revision) && this.galeriaVigente(variante);
    this.mutando.set(true);
    const confirmado = await this.editor.confirmar('Editar', {
      titulo: 'Eliminar imagen de variante',
      mensaje: '¿Eliminar esta imagen de la variante? La imagen general del producto seguirá disponible como respaldo.',
      tipo: 'peligro', confirmarTexto: 'Eliminar imagen'
    });
    if (!this.vigente(id, revision)) return;
    if (!confirmado || !vigente() || !this.imagenesVariante().includes(imagen)) { this.mutando.set(false); return; }
    this.productoService.eliminarImagenVariante(id, variante.id, imagen.id).pipe(takeUntilDestroyed(this.editor.destroyRef)).subscribe({
      next: res => {
        if (!this.vigente(id, revision)) return;
        this.mutando.set(false);
        if (!vigente()) return;
        if (res?.success === true) this.snackBar.open('Imagen de variante eliminada.', 'Cerrar', { duration: 2500 });
        else this.errorMessage.set('No se pudo confirmar la eliminación de la imagen.');
        this.cargarImagenesVariante(variante, false);
      },
      error: err => {
        if (!this.vigente(id, revision)) return;
        this.mutando.set(false);
        if (vigente()) this.errorMessage.set(mensajeVisible('variantes', err.error?.message ?? 'No se pudo eliminar la imagen de la variante.'));
      }
    });
  }
}
