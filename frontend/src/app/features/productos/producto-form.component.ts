import { MatTooltipModule } from '@angular/material/tooltip';
import { confirmarCambioIdentidadEditor } from '../../shared/modal-institucional/cambio-identidad-editor';
import { crearEditorInstitucional } from '../../shared/modal-institucional/acciones-institucionales';
import { mensajeVisible } from '../../shared/textos/mensajes-visibles-qa';
import { MAT_DIALOG_DATA, MatDialogRef, MatDialogModule } from '@angular/material/dialog';
import { AppAlertService } from '../../shared/alerts/app-alert.service';
import { TenantContextService } from '../../core/auth/tenant-context.service';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Component, OnInit, OnDestroy, DestroyRef, effect, inject, signal, ChangeDetectionStrategy } from '@angular/core';

import { AbstractControl, ReactiveFormsModule, FormArray, FormBuilder, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { forkJoin } from 'rxjs';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { MatButtonModule } from '@angular/material/button';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { ProductoService } from '../../services/producto.service';
import { AlmacenService } from '../../services/almacen.service';
import { Almacen } from '../../core/models/almacen.model';
import { PermisosRuntimeService } from '../../core/auth/permisos-runtime.service';
import { CategoriaService } from '../../services/categoria.service';
import { CatalogoProductoService } from '../../services/catalogo-producto.service';
import { Categoria } from '../../core/models/categoria.model';
import { CatalogoProducto } from '../../core/models/catalogo-producto.model';
import { ProductoImagen, ProductoVariante, ProductoVarianteFormValue, TipoInventario } from '../../core/models/producto.model';
import { ProductoImagenComponent } from '../../shared/producto-imagen/producto-imagen.component';
import { ProductoCombinationGeneratorComponent } from './producto-combination-generator.component';

interface ImagenPreview {
  id?: number;
  url: string;
  esPrincipal: boolean;
  archivo?: File;
}

const MAX_IMAGENES = 5;

@Component({
  selector: 'app-producto-form',
  standalone: true,
  imports: [MatTooltipModule, MatDialogModule,
    ReactiveFormsModule,
    RouterLink,
    MatFormFieldModule,
    MatInputModule,
    MatSelectModule,
    MatButtonModule,
    MatCheckboxModule,
    MatIconModule,
    MatProgressSpinnerModule,
    ProductoImagenComponent,
    ProductoCombinationGeneratorComponent
],
  templateUrl: './producto-form.component.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrls: ['./producto-form.component.scss', './producto-form-variants.component.scss']
})
export class ProductoFormComponent implements OnInit, OnDestroy {
  readonly modalRef = inject(MatDialogRef<ProductoFormComponent>, { optional: true });
  private readonly modalData = inject<{ id?: number }>(MAT_DIALOG_DATA, { optional: true });
  private readonly alerts = inject(AppAlertService);
  private readonly tenant = inject(TenantContextService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly contextoModal = this.tenant.contextoVerificado();
  readonly editorDescarte = crearEditorInstitucional('Productos');
  confirmarCambioIdentidad(): Promise<boolean> {
    return confirmarCambioIdentidadEditor(this.editorDescarte,()=>!this.saving()&&this.isEdit(),()=>JSON.stringify([this.productoId,this.form.getRawValue(),this.imagenes().map(x=>[x.id,x.url,x.esPrincipal]),this.imagenesAEliminarIds]),()=>this.hayCambios());
  }
  async administrarVariantes(): Promise<void> {
    const id=this.productoId;
    const vigente=()=>!this.modalRef&&this.isEdit()&&id!==null&&id===this.productoId&&
      !this.saving()&&!this.loading()&&!this.cargaFallida()&&!this.resultadoIncierto()&&this.contextoVigente('Editar');
    if(!vigente()||this.editorDescarte.pendiente())return;
    const snapshot=()=>JSON.stringify([this.productoId,this.form.getRawValue(),
      this.imagenes().map(x=>[x.id,x.url,x.esPrincipal]),this.imagenesAEliminarIds]);
    const anterior=snapshot();
    const aceptado=!this.hayCambios()||await this.editorDescarte.confirmar('Editar',{titulo:'Descartar cambios',mensaje:'¿Administrar variantes?',
      detalle:'Se descartarán solo los cambios sin guardar; los datos registrados se conservan.',
      confirmarTexto:'Descartar cambios',cancelarTexto:'Continuar editando'});
    if(aceptado&&vigente()&&snapshot()===anterior)await this.router.navigate(['/productos',id,'variantes']);
  }
  async cancelarModal(): Promise<void> {
    if (this.saving() || this.editorDescarte.pendiente()) return;
    const snapshot = () => JSON.stringify([this.productoId,this.isEdit(),this.form.getRawValue(),this.imagenes().map(x=>[x.id,x.url,x.esPrincipal]),this.imagenesAEliminarIds]);
    const previo = snapshot();
    const accion = this.isEdit() ? 'Editar' : 'Crear';
    if (!this.editorDescarte.ref && !this.editorDescarte.valido(accion)) {
      void this.router.navigate(['/productos']); return;
    }
    await this.editorDescarte.descartar(accion,
      () => !(this.saving()) && snapshot() === previo, () => this.router.navigate(['/productos']),()=>this.hayCambios());
  }

  private readonly fb = inject(FormBuilder);
  private readonly almacenService = inject(AlmacenService);
  private readonly permisosRuntime = inject(PermisosRuntimeService);
  readonly almacenesIniciales = signal<Almacen[]>([]);
  readonly mensajeAlmacen = signal('');
  readonly loading = signal(false);
  readonly cargaFallida = signal(false);
  readonly saving = signal(false);
  readonly resultadoIncierto = signal(false);
  readonly errorMessage = signal<string | null>(null);
  readonly isEdit = signal(false);
  readonly categorias = signal<Categoria[]>([]);
  readonly colores = signal<CatalogoProducto[]>([]);
  readonly tallas = signal<CatalogoProducto[]>([]);
  readonly marcas = signal<CatalogoProducto[]>([]);
  readonly modelos = signal<CatalogoProducto[]>([]);
  readonly modelosTodos = signal<CatalogoProducto[]>([]);
  readonly imagenes = signal<ImagenPreview[]>([]);
  readonly maxImagenes = MAX_IMAGENES;
  readonly auditoria = signal<{ creadoPor?: string; actualizadoPor?: string } | null>(null);
  readonly TipoInventario = TipoInventario;
  readonly tiposInventario = [
    { value: TipoInventario.MercaderiaVenta, label: 'Mercadería para venta' },
    { value: TipoInventario.InsumoAdministrativo, label: 'Insumo administrativo' }
  ];

  productoId: number | null = null;
  private imagenesAEliminarIds: number[] = [];

  form = this.fb.group({
    nombre: ['', [Validators.required, Validators.pattern(/\S/)]],
    tipoInventario: [TipoInventario.MercaderiaVenta, Validators.required],
    marcaId: [null as number | null],
    modeloId: this.fb.control<number | null>({ value: null, disabled: true }),
    descripcion: [''],
    categoriaId: [null as number | null],
    esDestacado: [false],
    almacenInicialId: [null as number | null],
    variantes: this.fb.array<any>([])
  });

  private borradorInicial = this.firmaBorrador();
  private firmaBorrador(): string { return JSON.stringify([this.form.getRawValue(),this.imagenes().map(x=>[x.id,x.url,x.esPrincipal]),this.imagenesAEliminarIds]); }
  hayCambios(): boolean { return this.borradorInicial !== this.firmaBorrador(); }

  constructor(
    private productoService: ProductoService,
    private categoriaService: CategoriaService,
    private catalogoService: CatalogoProductoService,
    private route: ActivatedRoute,
    private router: Router
  ) {
    effect(() => {
      if (!this.contextoModal || this.tenant.contextoVerificado() !== this.contextoModal)
        this.bloquearContexto();
    });
  }

  private contextoVigente(accion: 'Crear' | 'Editar'): boolean {
    return !!this.contextoModal && this.tenant.contextoVerificado() === this.contextoModal &&
      this.permisosRuntime.puede('Productos', accion);
  }

  private bloquearCarga(mensaje: string): void {
    this.cargaFallida.set(true);
    this.loading.set(false);
    this.saving.set(false);
    this.form.disable({ emitEvent: false });
    this.errorMessage.set(mensaje);
  }

  private bloquearContexto(): void {
    this.bloquearCarga('La sesión, empresa o autorización de Productos cambió. Vuelve al listado y abre el formulario de nuevo.');
    this.modalRef?.close(false);
  }

  private catalogoValido(res: { success: boolean; data: { id: number }[] }): boolean {
    return res?.success === true && Array.isArray(res.data) &&
      res.data.every(item => item && Number.isSafeInteger(item.id) && item.id > 0) &&
      new Set(res.data.map(item => item.id)).size === res.data.length;
  }

  private bloquearReenvioIncierto(): void {
    this.saving.set(false);
    this.resultadoIncierto.set(true);
    this.errorMessage.set('No se pudo confirmar si el producto se guardó. No vuelvas a enviarlo: abre el listado de Productos y verifica el registro antes de crear o editar otro.');
  }

  get variantes(): FormArray { return this.form.controls.variantes; }
  get stockTotal(): number { return this.variantes.getRawValue().reduce((total, variante) => total + Number(variante.cantidad ?? 0), 0); }
  get umbralTotal(): number { return this.variantes.getRawValue().reduce((total, variante) => total + Number(variante.umbralStockBajo ?? 0), 0); }

  ngOnInit(): void {
    const idParam = this.modalRef ? this.modalData?.id : this.route.snapshot.paramMap.get('id');
    const accion = idParam != null ? 'Editar' : 'Crear';
    if (!this.contextoVigente(accion)) { this.bloquearContexto(); return; }
    if (idParam != null) {
      const id = Number(idParam);
      if (!Number.isSafeInteger(id) || id <= 0) {
        this.bloquearCarga('El identificador del producto es inválido.');
        return;
      }
      this.isEdit.set(true);
      this.productoId = id;
    }
    this.loading.set(true);
    forkJoin({
      categorias: this.categoriaService.getActivas(),
      colores: this.catalogoService.getActivos('Color'),
      tallas: this.catalogoService.getActivos('Talla'),
      marcas: this.catalogoService.getActivos('Marca'),
      modelos: this.catalogoService.getAll('Modelo')
    }).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (res) => {
        if (!this.contextoVigente(accion)) { this.bloquearContexto(); return; }
        if (![res.categorias, res.colores, res.tallas, res.marcas, res.modelos].every(r => this.catalogoValido(r))) {
          this.bloquearCarga('No se pudieron verificar los catálogos necesarios. Vuelve al listado y abre el formulario de nuevo.');
          return;
        }
        this.categorias.set(res.categorias.data);
        this.colores.set(res.colores.data);
        this.tallas.set(res.tallas.data);
        this.marcas.set(res.marcas.data);
        this.modelosTodos.set(res.modelos.data.filter(modelo => modelo.activo));
        if (this.productoId != null) {
          this.cargarProducto(this.productoId);
        } else {
          this.agregarVariante();
          this.borradorInicial = this.firmaBorrador();
          this.cargarAlmacenesIniciales();
          this.loading.set(false);
        }
      },
      error: () => {
        if (!this.contextoVigente(accion)) { this.bloquearContexto(); return; }
        this.bloquearCarga('No se pudieron cargar los catálogos necesarios para el producto. Vuelve al listado y abre el formulario de nuevo.');
      }
    });

    this.form.controls.marcaId.valueChanges.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((marcaId) => {
      this.form.controls.modeloId.setValue(null, { emitEvent: false });
      this.actualizarModelosCabecera(marcaId);

      if (!this.isEdit() && marcaId) {
        for (const control of this.variantes.controls) {
          if (!this.normalizarId(control.get('marcaId')?.value)) {
            control.get('marcaId')?.setValue(marcaId);
            control.get('modeloId')?.setValue(null);
            this.sincronizarModeloVariante(control);
          }
        }
      }
    });

    this.form.controls.modeloId.valueChanges.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((modeloId) => {
      if (this.isEdit() || !modeloId) return;
      const marcaId = this.normalizarId(this.form.controls.marcaId.value);
      if (!marcaId) return;

      for (const control of this.variantes.controls) {
        const marcaVarianteId = this.normalizarId(control.get('marcaId')?.value);
        const modeloVarianteId = this.normalizarId(control.get('modeloId')?.value);
        if (marcaVarianteId === marcaId && !modeloVarianteId)
          control.get('modeloId')?.setValue(modeloId);
      }
    });
  }

  private crearVarianteGroup(variante?: Partial<ProductoVarianteFormValue>) {
    const grupo = this.fb.group({
      id: [variante?.id ?? null as number | null],
      marcaId: [variante?.marcaId ?? null as number | null],
      modeloId: this.fb.control<number | null>({
        value: variante?.modeloId ?? null,
        disabled: !this.normalizarId(variante?.marcaId)
      }),
      colorId: [variante?.colorId ?? null as number | null],
      tallaId: [variante?.tallaId ?? null as number | null],
      sku: [variante?.sku ?? '', Validators.maxLength(80)],
      codigoBarras: [variante?.codigoBarras ?? '', Validators.maxLength(120)],
      cantidad: [variante?.cantidad ?? 0, [Validators.required, Validators.min(0), Validators.max(2147483647), Validators.pattern(/^\d+$/)]],
      umbralStockBajo: [variante?.umbralStockBajo ?? 5, [Validators.required, Validators.min(0), Validators.max(2147483647), Validators.pattern(/^\d+$/)]],
      costo: [variante?.costo ?? 0, [Validators.required, Validators.min(0)]],
      precio: [variante?.precio ?? 0, [Validators.required, Validators.min(0.01)]],
      activo: [variante?.activo ?? true]
    });
    // También cubre filas nuevas y generadas sin heredar un modelo de otra marca.
    this.sincronizarModeloVariante(grupo);
    return grupo;
  }

  agregarVariante(): void {
    const primera = this.variantes.length > 0 ? this.variantes.at(0).getRawValue() : null;
    const marcaPredeterminada = this.form.controls.marcaId.value ?? primera?.marcaId ?? null;
    const modeloPredeterminado = this.form.controls.modeloId.value ?? primera?.modeloId ?? null;
    this.variantes.push(this.crearVarianteGroup({
      marcaId: marcaPredeterminada,
      modeloId: modeloPredeterminado,
      cantidad: 0,
      umbralStockBajo: primera?.umbralStockBajo ?? 5,
      costo: primera?.costo ?? 0,
      precio: primera?.precio ?? 0,
      activo: true
    }));
    this.errorMessage.set(null);
  }

  get combinacionesActuales(): string[] {
    return this.variantes.getRawValue().map(variante => this.claveCombinacion({
      marcaId: this.normalizarId(variante.marcaId),
      modeloId: this.normalizarId(variante.modeloId),
      colorId: this.normalizarId(variante.colorId),
      tallaId: this.normalizarId(variante.tallaId)
    }));
  }

  agregarCombinacionesGeneradas(generadas: ProductoVarianteFormValue[]): void {
    if (generadas.length === 0) return;

    const inicial = this.variantes.length === 1 ? this.variantes.at(0).getRawValue() : null;
    const esFilaInicialVacia = inicial && !inicial.id &&
      !this.normalizarId(inicial.marcaId) && !this.normalizarId(inicial.modeloId) &&
      !this.normalizarId(inicial.colorId) && !this.normalizarId(inicial.tallaId) &&
      !String(inicial.sku ?? '').trim() && !String(inicial.codigoBarras ?? '').trim() &&
      Number(inicial.cantidad ?? 0) === 0 && Number(inicial.costo ?? 0) === 0 && Number(inicial.precio ?? 0) === 0;
    if (esFilaInicialVacia) this.variantes.clear();

    const existentes = new Set(this.combinacionesActuales);
    let agregadas = 0;
    let omitidas = 0;
    for (const variante of generadas) {
      const clave = this.claveCombinacion(variante);
      if (existentes.has(clave)) {
        omitidas++;
        continue;
      }
      this.variantes.push(this.crearVarianteGroup(variante));
      existentes.add(clave);
      agregadas++;
    }

    this.errorMessage.set(omitidas > 0
      ? `${agregadas} combinación(es) agregada(s); ${omitidas} duplicada(s) fueron omitidas.`
      : null);
  }

  private claveCombinacion(variante: Pick<ProductoVarianteFormValue, 'marcaId' | 'modeloId' | 'colorId' | 'tallaId'>): string {
    return `${variante.marcaId ?? 0}:${variante.modeloId ?? 0}:${variante.colorId ?? 0}:${variante.tallaId ?? 0}`;
  }

  quitarVariante(index: number): void {
    if (this.variantes.length === 1) {
      this.errorMessage.set('El producto debe conservar al menos una variante física con su existencia.');
      return;
    }
    const variante = this.variantes.at(index).getRawValue();
    if (variante.id && Number(variante.cantidad) > 0) {
      this.errorMessage.set('No puedes quitar una variante que todavía tiene unidades. Primero ajusta sus existencias a cero.');
      return;
    }
    this.variantes.removeAt(index);
    this.errorMessage.set(null);
  }

  modelosDeMarca(marcaId: number | null | undefined): CatalogoProducto[] {
    if (!marcaId) return [];
    return this.modelosTodos().filter(modelo => modelo.catalogoPadreId === Number(marcaId));
  }

  onMarcaVarianteChange(index: number): void {
    this.sincronizarModeloVariante(this.variantes.at(index));
  }

  private sincronizarModeloVariante(grupo: AbstractControl): void {
    // Las variantes históricas de edición son de solo lectura.
    if (this.isEdit() || grupo.disabled) return;
    const marcaId = this.normalizarId(grupo.get('marcaId')?.value);
    const modeloControl = grupo.get('modeloId');
    if (!modeloControl) return;
    const modeloId = this.normalizarId(modeloControl.value);
    if (!marcaId || (modeloId && !this.modelosDeMarca(marcaId).some(modelo => modelo.id === modeloId))) {
      modeloControl.setValue(null, { emitEvent: false });
    }
    if (marcaId && modeloControl.disabled) modeloControl.enable({ emitEvent: false });
    if (!marcaId && modeloControl.enabled) modeloControl.disable({ emitEvent: false });
  }

  etiquetaVariante(index: number): string {
    const raw = this.variantes.at(index).getRawValue();
    const partes = [
      this.marcas().find(x => x.id === this.normalizarId(raw.marcaId))?.nombre,
      this.modelosTodos().find(x => x.id === this.normalizarId(raw.modeloId))?.nombre,
      this.colores().find(x => x.id === this.normalizarId(raw.colorId))?.nombre,
      this.tallas().find(x => x.id === this.normalizarId(raw.tallaId))?.nombre,
      raw.sku?.trim()?.toUpperCase()
    ].filter(Boolean);
    return partes.length > 0 ? partes.join(' · ') : 'Define al menos una dimensión';
  }

  private cargarProducto(id: number): void {
    this.productoService.getById(id).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (res) => {
        if (!this.contextoVigente('Editar')) { this.bloquearContexto(); return; }
        const p = res?.success ? res.data : null;
        if (!p || p.id !== id || !Array.isArray(p.variantes) || !Array.isArray(p.imagenes)) {
          this.bloquearCarga('El servidor no devolvió el producto solicitado de forma completa. Vuelve al listado.');
          return;
        }
        const marcaId = p.marcaId ?? null;
        this.actualizarModelosCabecera(marcaId);
        const modeloId = p.modeloId && this.modelos().some(m => m.id === p.modeloId) ? p.modeloId : null;
        this.form.patchValue({
          nombre: p.nombre,
          tipoInventario: p.tipoInventario ?? TipoInventario.MercaderiaVenta,
          marcaId,
          modeloId,
          descripcion: p.descripcion,
          categoriaId: p.categoriaId ?? null,
          esDestacado: p.esDestacado === true
        }, { emitEvent: false });

        this.variantes.clear();
        if ((p.variantes ?? []).some(variante => !variante.esTecnica)) {
          p.variantes
            .filter(variante => !variante.esTecnica)
            .forEach((variante: ProductoVariante) => this.variantes.push(this.crearVarianteGroup({
              id: variante.id,
              marcaId: variante.marcaId,
              modeloId: variante.modeloId,
              colorId: variante.colorId,
              tallaId: variante.tallaId,
              sku: variante.sku,
              codigoBarras: variante.codigoBarras ?? undefined,
              cantidad: variante.cantidad,
              umbralStockBajo: variante.umbralStockBajo,
              costo: variante.costo,
              precio: variante.precio,
              activo: variante.activo
            })));
        } else {
          this.variantes.push(this.crearVarianteGroup({
            marcaId: p.marcaId,
            modeloId: p.modeloId,
            colorId: p.colorId,
            tallaId: p.tallaId,
            cantidad: p.cantidad,
            umbralStockBajo: p.umbralStockBajo,
            costo: p.costo,
            precio: p.precio,
            activo: true
          }));
        }

        if (this.isEdit()) this.variantes.controls.forEach((control) => control.disable({ emitEvent: false }));
        this.imagenes.set((p.imagenes ?? []).filter(img => img.productoVarianteId == null).map((img: ProductoImagen) => ({ id: img.id, url: img.url, esPrincipal: img.esPrincipal })));
        this.auditoria.set({ creadoPor: p.creadoPorNombreUsuario, actualizadoPor: p.actualizadoPorNombreUsuario });
        this.borradorInicial = this.firmaBorrador();
        this.loading.set(false);
      },
      error: () => {
        if (!this.contextoVigente('Editar')) { this.bloquearContexto(); return; }
        this.bloquearCarga('No se pudo cargar el producto. Vuelve al listado y abre el formulario de nuevo.');
      }
    });
  }

  private actualizarModelosCabecera(marcaId: number | null): void {
    const marca = this.normalizarId(marcaId);
    this.modelos.set(this.modelosDeMarca(marca));
    // El FormControl es la única autoridad del estado disabled de mat-select.
    const control = this.form.controls.modeloId;
    if (marca && control.disabled) control.enable({ emitEvent: false });
    if (!marca && control.enabled) control.disable({ emitEvent: false });
  }

  get espaciosDisponibles(): number { return this.maxImagenes - this.imagenes().length; }

  onFilesSelected(event: Event): void {
    const input = event.target as HTMLInputElement;
    const files = Array.from(input.files ?? []);
    if (files.length === 0) return;
    const disponibles = this.espaciosDisponibles;
    if (files.length > disponibles) this.errorMessage.set(`Solo puedes agregar ${disponibles} foto(s) más (máximo ${this.maxImagenes}).`);
    const nuevas: ImagenPreview[] = files.slice(0, disponibles).map((archivo, index) => ({
      url: URL.createObjectURL(archivo),
      esPrincipal: this.imagenes().length === 0 && index === 0,
      archivo
    }));
    this.imagenes.set([...this.imagenes(), ...nuevas]);
    input.value = '';
  }

  quitarImagen(index: number): void {
    const actuales = [...this.imagenes()];
    const [quitada] = actuales.splice(index, 1);
    if (quitada.id) this.imagenesAEliminarIds.push(quitada.id);
    if (quitada.archivo) URL.revokeObjectURL(quitada.url);
    if (quitada.esPrincipal && actuales.length > 0) actuales[0].esPrincipal = true;
    this.imagenes.set(actuales);
  }

  marcarComoPrincipal(index: number): void {
    this.imagenes.set(this.imagenes().map((img, i) => ({ ...img, esPrincipal: i === index })));
  }

  private cargarAlmacenesIniciales(): void {
    if (!this.permisosRuntime.puede('Inventario', 'Crear') || !this.permisosRuntime.puede('Almacenes', 'Ver')) {
      this.mensajeAlmacen.set('Para registrar existencias iniciales necesitas permisos de Inventario y Almacenes.');
      return;
    }
    this.mensajeAlmacen.set('Cargando almacenes activos…');
    this.almacenService.getActivos().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: res => {
        if (!this.contextoVigente('Crear')) { this.bloquearContexto(); return; }
        if (!this.catalogoValido(res)) {
          this.almacenesIniciales.set([]);
          this.mensajeAlmacen.set('No se pudo verificar el catálogo de almacenes. Vuelve a abrir el formulario.');
          return;
        }
        const almacenes = res.data.filter(a => a.activo && (a.tipo === 'Tienda' || a.tipo === 'Bodega'));
        this.almacenesIniciales.set(almacenes);
        this.mensajeAlmacen.set(almacenes.length ? '' : 'No hay tiendas o bodegas activas. Registra una antes de agregar existencias.');
      },
      error: () => {
        if (!this.contextoVigente('Crear')) { this.bloquearContexto(); return; }
        this.mensajeAlmacen.set('No se pudieron cargar los almacenes. Vuelve a abrir el formulario.');
      }
    });
  }

  async submit(): Promise<void> {
    if(this.isEdit()&&!this.hayCambios())return;
    if (this.editorDescarte.pendiente()) return;
    if (this.saving() || this.loading() || this.resultadoIncierto() || this.cargaFallida()) return;
    const accion = this.isEdit() ? 'Editar' : 'Crear';
    if (!this.contextoVigente(accion)) { this.bloquearContexto(); return; }
    if (this.form.invalid || this.form.disabled || this.variantes.length === 0) {
      this.form.markAllAsTouched();
      this.errorMessage.set('Completa los datos obligatorios y agrega al menos una variante física.');
      return;
    }

    const variantes: ProductoVarianteFormValue[] = this.variantes.getRawValue().map((variante) => ({
      id: variante.id ?? undefined,
      marcaId: this.normalizarId(variante.marcaId),
      modeloId: this.normalizarId(variante.modeloId),
      colorId: this.normalizarId(variante.colorId),
      tallaId: this.normalizarId(variante.tallaId),
      sku: variante.sku?.trim()?.toUpperCase() || undefined,
      codigoBarras: variante.codigoBarras?.trim() || undefined,
      cantidad: Number(variante.cantidad),
      umbralStockBajo: Number(variante.umbralStockBajo),
      costo: Number(variante.costo),
      precio: Number(variante.precio),
      activo: variante.activo !== false
    }));

    if (variantes.some(v => !v.marcaId && !v.modeloId && !v.colorId && !v.tallaId)) {
      this.errorMessage.set('Cada variante debe definir al menos Marca, Modelo, Color o Talla.');
      return;
    }

    if (variantes.some(v => v.modeloId && !v.marcaId)) {
      this.errorMessage.set('Toda variante con Modelo debe indicar también su Marca.');
      return;
    }
    if (variantes.some(v => v.modeloId && !this.modelosTodos().some(m => m.id === v.modeloId && m.catalogoPadreId === v.marcaId && m.activo))) {
      this.errorMessage.set('El modelo seleccionado no pertenece a la marca de su variante.');
      return;
    }
    if (variantes.some(v => !Number.isSafeInteger(v.cantidad) || v.cantidad < 0 || v.cantidad > 2147483647 ||
      !Number.isSafeInteger(v.umbralStockBajo) || v.umbralStockBajo < 0 || v.umbralStockBajo > 2147483647)) {
      this.errorMessage.set('Las cantidades y umbrales deben ser enteros válidos de 0 a 2147483647.');
      return;
    }

    const combinaciones = variantes.map(v => `${v.marcaId ?? 0}:${v.modeloId ?? 0}:${v.colorId ?? 0}:${v.tallaId ?? 0}`);
    if (new Set(combinaciones).size !== combinaciones.length) {
      this.errorMessage.set('No puedes registrar dos veces la misma combinación de Marca, Modelo, Color y Talla.');
      return;
    }

    const skus = variantes.map(v => v.sku).filter((sku): sku is string => !!sku);
    if (new Set(skus).size !== skus.length) {
      this.errorMessage.set('No puedes repetir un SKU entre las variantes del producto.');
      return;
    }

    const codigos = variantes.map(v => v.codigoBarras).filter((codigo): codigo is string => !!codigo);
    if (new Set(codigos).size !== codigos.length) {
      this.errorMessage.set('No puedes repetir un código de barras entre las variantes del producto.');
      return;
    }

    const marcaComunId = this.valorComun(variantes.map(v => v.marcaId ?? null));
    const modeloComunId = this.valorComun(variantes.map(v => v.modeloId ?? null));
    const colorComunId = this.valorComun(variantes.map(v => v.colorId ?? null));
    const tallaComunId = this.valorComun(variantes.map(v => v.tallaId ?? null));
    const marca = this.marcas().find(item => item.id === marcaComunId);
    const modelo = this.modelosTodos().find(item => item.id === modeloComunId);
    const total = variantes.reduce((suma, variante) => suma + variante.cantidad, 0);
    if (!Number.isSafeInteger(total) || total > 2147483647) {
      this.errorMessage.set('El total de unidades excede el máximo permitido por el inventario.');
      return;
    }
    const umbralTotal = variantes.reduce((suma, variante) => suma + variante.umbralStockBajo, 0);
    if (!Number.isSafeInteger(umbralTotal) || umbralTotal > 2147483647) {
      this.errorMessage.set('El umbral consolidado excede el máximo permitido por el inventario.');
      return;
    }
    const almacenInicialId = !this.isEdit() && total > 0 ? this.form.controls.almacenInicialId.value : null;
    const puedeRegistrarExistencias = () => this.permisosRuntime.puede('Inventario', 'Crear') && this.permisosRuntime.puede('Almacenes', 'Ver');
    if (!this.isEdit() && total > 0 && !puedeRegistrarExistencias()) {
      this.errorMessage.set('No tienes autorización para registrar existencias iniciales.');
      return;
    }
    if (!this.isEdit() && total > 0 && !this.almacenesIniciales().some(a => a.id === almacenInicialId)) {
      this.errorMessage.set(this.mensajeAlmacen() || 'Selecciona el almacén donde se encuentran físicamente las unidades iniciales.');
      return;
    }
    const costo = total > 0
      ? variantes.reduce((suma, variante) => suma + variante.costo * variante.cantidad, 0) / total
      : variantes[0].costo;
    const preciosActivos = variantes.filter(variante => variante.activo).map(variante => variante.precio);
    const precio = preciosActivos.length > 0 ? Math.min(...preciosActivos) : variantes[0].precio;
    const imagenPrincipal = this.imagenes().find(img => img.esPrincipal);

    this.saving.set(true);
    this.errorMessage.set(null);
    const value = {
      nombre: this.form.value.nombre!.trim(),
      tipoInventario: Number(this.form.value.tipoInventario) as TipoInventario,
      marca: marca?.nombre ?? '',
      modelo: modelo?.nombre ?? '',
      marcaId: marcaComunId,
      modeloId: modeloComunId,
      colorId: colorComunId,
      tallaId: tallaComunId,
      descripcion: this.form.value.descripcion || undefined,
      esDestacado: this.form.value.esDestacado === true,
      cantidad: total,
      almacenInicialId,
      costo: Math.round(costo * 100) / 100,
      precio,
      umbralStockBajo: umbralTotal,
      categoriaId: this.form.value.categoriaId,
      variantes,
      // The create API uses the first uploaded file as the primary photo.
      imagenesNuevas: this.imagenes().filter(img => img.archivo)
        .sort((a, b) => Number(b.esPrincipal) - Number(a.esPrincipal)).map(img => img.archivo!),
      imagenesAEliminarIds: [...this.imagenesAEliminarIds],
      imagenPrincipalId: imagenPrincipal?.id ?? null
    };

    const confirmado = await this.alerts.confirmar({ titulo: this.isEdit() ? 'Confirmar actualización' : 'Confirmar creación', mensaje: '¿Deseas guardar el producto y sus variantes?', confirmarTexto: 'Guardar' }).catch(() => false);
    if (!confirmado || this.destroyRef.destroyed) { this.saving.set(false); return; }
    if (!this.contextoVigente(accion)) { this.bloquearContexto(); return; }
    if (!this.isEdit() && total > 0 && !puedeRegistrarExistencias()) {
      this.saving.set(false);
      this.errorMessage.set('La autorización para registrar existencias iniciales cambió. No se guardó el producto.');
      return;
    }
    const request$ = this.isEdit() ? this.productoService.update(this.productoId!, value) : this.productoService.create(value);
    request$.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (res) => {
        if (!this.contextoVigente(accion)) { this.bloquearContexto(); return; }
        if (res?.success !== true || !Number.isSafeInteger(res.data?.id) || res.data.id <= 0 ||
            (this.isEdit() && res.data.id !== this.productoId)) {
          this.bloquearReenvioIncierto();
          return;
        }
        this.saving.set(false);
        if (this.modalRef) this.modalRef.close(true);
        else void this.router.navigate(['/productos']);
      },
      error: (err) => {
        if (!this.contextoVigente(accion)) { this.bloquearContexto(); return; }
        const status = Number(err?.status ?? 0);
        if (status === 0 || status === 408 || status === 429 || status >= 500) {
          this.bloquearReenvioIncierto();
          return;
        }
        this.saving.set(false);
        this.errorMessage.set(status === 401 || status === 403
          ? 'No tienes autorización vigente para guardar este producto.'
          : mensajeVisible('variantes', err?.error?.message ?? 'No se pudo guardar el producto y sus variantes.'));
      }
    });
  }

  ngOnDestroy(): void {
    this.imagenes().forEach(img => { if (img.archivo) URL.revokeObjectURL(img.url); });
  }

  private normalizarId(valor: unknown): number | null {
    const numero = Number(valor);
    return Number.isInteger(numero) && numero > 0 ? numero : null;
  }

  private valorComun(valores: Array<number | null>): number | null {
    const unicos = [...new Set(valores)];
    return unicos.length === 1 ? unicos[0] : null;
  }
}
