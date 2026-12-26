import {MonedaRegionalPipe} from "../../shared/localizacion/formato-regional.pipes";
import {NumeroRegionalPipe} from "../../shared/localizacion/formato-regional.pipes";
import { TelefonoReglaSelectorComponent } from '../../shared/telefonia/telefono-regla-selector.component';
import { resolverEdicionTelefono } from '../../shared/telefonia/telefono-reglas';
import { MatTooltipModule } from '@angular/material/tooltip';
import { Almacen } from '../../core/models/almacen.model';
import { UbicacionAlmacen } from '../../core/models/ubicacion-almacen.model';
import { AlmacenService } from '../../services/almacen.service';
import { UbicacionAlmacenService } from '../../services/ubicacion-almacen.service';
import { MatDialogModule } from '@angular/material/dialog';
import { crearEditorInstitucional } from '../../shared/modal-institucional/acciones-institucionales';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Component, OnInit, ViewChild, inject, signal, ChangeDetectionStrategy } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ReactiveFormsModule, AbstractControl, FormBuilder, FormArray, FormControl, Validators } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { of, Subject, Subscription, forkJoin, throwError } from 'rxjs';
import { debounceTime, distinctUntilChanged, switchMap, catchError, finalize, tap, map } from 'rxjs/operators';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { MatAutocompleteModule, MatAutocompleteSelectedEvent } from '@angular/material/autocomplete';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { CompraService } from '../../services/compra.service';
import { ProductoService } from '../../services/producto.service';
import { ProveedorService } from '../../services/proveedor.service';
import { MetodoPagoService } from '../../services/metodo-pago.service';
import { Producto, ProductoEscaneadoCompra, ProductoVariante } from '../../core/models/producto.model';
import { Proveedor } from '../../core/models/proveedor.model';
import { CompraFormValue, ResultadoCalculo } from '../../core/models/compra.model';
import { MetodoPago } from '../../core/models/metodo-pago.model';
import { ProductoImagenComponent } from '../../shared/producto-imagen/producto-imagen.component';
import { CodigoScannerInputComponent } from '../../shared/codigo-scanner-input/codigo-scanner-input.component';

@Component({
  selector: 'app-compra-form',
  standalone: true,
  imports: [MonedaRegionalPipe, TelefonoReglaSelectorComponent, MatTooltipModule, MatDialogModule,
    CommonModule, ReactiveFormsModule, MatFormFieldModule, MatInputModule,
    MatSelectModule, MatAutocompleteModule, MatButtonModule, MatIconModule,
    MatProgressSpinnerModule, ProductoImagenComponent, CodigoScannerInputComponent
  ],
  templateUrl: './compra-form.component.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrl: './compra-form.component.scss'
})
export class CompraFormComponent implements OnInit {
  @ViewChild("selectorTelefono") selectorTelefono?: TelefonoReglaSelectorComponent;
  readonly editor = crearEditorInstitucional('Compras');
  async cancelarModal(): Promise<void> {
    const disponible = () => !this.saving() && !this.procesandoEscaneo();
    if (!disponible() || this.editor.pendiente() || !this.form) return;
    const snapshot = () => JSON.stringify([this.form.getRawValue(),this.proveedorId,this.buscadorProveedor.value,this.buscadorProducto.value]);
    const borrador = snapshot();
    const accion = this.isEdit() ? 'Editar' : 'Crear';
    if (!this.editor.ref && !this.editor.valido(accion)) {
      void this.router.navigate(['/compras']); return;
    }
    await this.editor.descartar(accion,
      () => disponible() && borrador === snapshot(), () => this.router.navigate(['/compras']),()=>this.hayCambios());
  }
  /** El Router pregunta antes de reemplazar un borrador por otro ID. No
   * navega, no escribe y bloquea una confirmación desactualizada. */
  async confirmarCambioIdentidad(): Promise<boolean> {
    const disponible=()=>!this.editor.ref&&this.isEdit()&&this.identidadRutaVigente()&&!this.saving()&&!this.procesandoEscaneo();
    if(!disponible()||this.editor.pendiente())return false;
    const snapshot=()=>JSON.stringify([this.compraId,this.form.getRawValue(),this.proveedorId,this.buscadorProveedor.value,this.buscadorProducto.value]);
    const anterior=snapshot();
    const aceptado=!this.hayCambios()||await this.editor.confirmar('Editar',{titulo:'Descartar cambios',mensaje:'¿Abrir otro borrador de compra?',
      detalle:'Los cambios sin guardar se descartarán. Los borradores ya registrados se conservarán.',
      confirmarTexto:'Descartar cambios',cancelarTexto:'Continuar editando'});
    return aceptado&&disponible()&&anterior===snapshot();
  }

  private identidadRutaVigente(): boolean {
    if(this.editor.ref||!this.isEdit())return true;
    const id=this.route.snapshot.paramMap.get('id');
    return id!==null&&/^\d+$/.test(id)&&Number(id)===this.compraId;
  }

  private readonly fb = inject(FormBuilder);
  @ViewChild(CodigoScannerInputComponent) private scannerInput?: CodigoScannerInputComponent;

  readonly loading = signal(false);
  readonly saving = signal(false);
  readonly calculando = signal(false);
  readonly errorMessage = signal<string | null>(null);
  readonly errorCarga = signal<string | null>(null);
  readonly isEdit = signal(false);
  readonly productos = signal<Producto[]>([]);
  readonly resultado = signal<ResultadoCalculo | null>(null);
  readonly procesandoEscaneo = signal(false);
  readonly mensajeEscaneo = signal<string | null>(null);
  readonly errorEscaneo = signal(false);
  readonly metodosPago = signal<MetodoPago[]>([]);
  readonly cargandoMetodosPago = signal(false);
  readonly errorMetodosPago = signal<string | null>(null);
  private compraId: number | null = null;
  private readonly cambiosCalculo = new Subject<void>();
  private calculoEnCurso?: Subscription;
  private versionCalculo = 0;

  readonly buscadorProveedor = new FormControl<string | Proveedor>('');
  readonly opcionesProveedor = signal<Proveedor[]>([]);
  readonly buscandoProveedor = signal(false);
  readonly proveedorSeleccionado = signal<Pick<Proveedor, 'id' | 'nombre' | 'telefono' | 'documento'> | null>(null);
  readonly errorBusquedaProveedor = signal<string | null>(null);
  private proveedorId: number | null = null;

  readonly buscadorProducto = new FormControl<string | ProductoEscaneadoCompra>('');
  readonly opcionesProducto = signal<ProductoEscaneadoCompra[]>([]);
  readonly buscandoProducto = signal(false);
  readonly errorBusquedaProducto = signal<string | null>(null);
  readonly mensajeBusquedaProducto = signal<string | null>(null);

  form = this.fb.group({
    proveedorNombre: ['', Validators.required], proveedorTelefono: [''], proveedorDocumento: [''],
    documentoReferencia: [''], metodoPago: ['', Validators.required],
    estadoPago: ['Pendiente', Validators.required], notas: [''], detalles: this.fb.array([])
  });

  private borradorInicial = this.firmaBorrador();
  private firmaBorrador(): string { return JSON.stringify([this.form.getRawValue(),this.proveedorId,this.buscadorProveedor.value,this.buscadorProducto.value]); }
  hayCambios(): boolean { return this.borradorInicial !== this.firmaBorrador(); }
  private actualizarMetodoInicial(anterior: string | null): void {
    const base = JSON.parse(this.borradorInicial) as [{ metodoPago: string | null }, ...unknown[]];
    if(base[0].metodoPago===anterior){
      base[0].metodoPago=this.form.controls.metodoPago.value;
      this.borradorInicial=JSON.stringify(base);
    }
  }

  constructor(
    private compraService: CompraService,
    private productoService: ProductoService,
    private proveedorService: ProveedorService,
    private metodoPagoService: MetodoPagoService,
    private route: ActivatedRoute,
    private router: Router
  ) {}

  private readonly catalogoAlmacenes = inject(AlmacenService);
  private readonly catalogoUbicaciones = inject(UbicacionAlmacenService);
  readonly almacenesDocumento = signal<Almacen[]>([]);
  readonly ubicacionesDocumento = signal<Record<number, UbicacionAlmacen[]>>({});
  private readonly ubicacionesPendientes = new Set<number>();

  private cargarAlmacenesDocumento(): void {
    this.catalogoAlmacenes.getActivos().pipe(takeUntilDestroyed(this.editor.destroyRef)).subscribe({
      next: (respuesta) => this.almacenesDocumento.set(respuesta.success ? respuesta.data ?? [] : []),
      error: () => this.errorMessage.set('No fue posible cargar los almacenes activos.')
    });
  }

  private cargarUbicacionesDocumento(almacenId: number | null): void {
    if (!almacenId || this.ubicacionesDocumento()[almacenId] || this.ubicacionesPendientes.has(almacenId)) return;
    this.ubicacionesPendientes.add(almacenId);
    this.catalogoUbicaciones.getActivas(almacenId).pipe(takeUntilDestroyed(this.editor.destroyRef)).subscribe({
      next: (respuesta) => {
        this.ubicacionesPendientes.delete(almacenId);
        if (respuesta.success) this.ubicacionesDocumento.update((catalogo) => ({
          ...catalogo, [almacenId]: (respuesta.data ?? []).filter((ubicacion) => ubicacion.almacenId === almacenId)
        }));
      },
      error: () => {
        this.ubicacionesPendientes.delete(almacenId);
        this.errorMessage.set('No fue posible cargar las ubicaciones de ese almacén.');
      }
    });
  }

  onAlmacenDocumento(index: number, almacenId: number): void {
    this.detalles.at(index).patchValue({ ubicacionAlmacenId: null });
    this.cargarUbicacionesDocumento(almacenId);
  }

  get detalles(): FormArray { return this.form.get('detalles') as FormArray; }

  ngOnInit(): void {
    const idParam = this.editor.ref ? this.editor.id : this.route.snapshot.paramMap.get('id');
    if (!this.editor.valido(idParam ? 'Editar' : 'Crear') || (idParam && (!Number.isSafeInteger(Number(idParam)) || Number(idParam) <= 0))) {
      this.form.disable(); this.editor.cerrar(false); this.errorMessage.set('No tienes autorización para este borrador.'); return;
    }
    this.cargarAlmacenesDocumento();
    this.cambiosCalculo.pipe(
      debounceTime(500), takeUntilDestroyed(this.editor.destroyRef)
    ).subscribe(() => this.recalcular());
    this.form.valueChanges.pipe(
      takeUntilDestroyed(this.editor.destroyRef)
    ).subscribe(() => this.programarCalculo());

    this.form.controls.metodoPago.valueChanges.pipe(takeUntilDestroyed(this.editor.destroyRef)).subscribe(() => {
      if (this.metodoPagoVigente()) this.errorMetodosPago.set(null);
    });
    this.cargarMetodosPagoActivos();

    if (idParam) { this.isEdit.set(true); this.compraId = Number(idParam); this.cargarCompra(this.compraId); }
    else {this.agregarDetalle();this.borradorInicial=this.firmaBorrador();}

    this.buscadorProveedor.valueChanges.pipe(
      tap((valor) => {
        if ((typeof valor === 'string' || valor === null) &&
            this.proveedorSeleccionado() && valor !== this.proveedorSeleccionado()!.nombre) {
          this.proveedorSeleccionado.set(null); this.proveedorId = null;
          this.programarCalculo();
        }
      }),
      debounceTime(350), distinctUntilChanged(),
      switchMap((valor) => {
        const termino = typeof valor === 'string' ? valor.trim() : '';
        if (termino.length < 2) { this.opcionesProveedor.set([]); return of(null); }
        this.buscandoProveedor.set(true); this.errorBusquedaProveedor.set(null);
        return this.proveedorService.buscar(termino).pipe(catchError(() => {
          this.errorBusquedaProveedor.set('No se pudo buscar proveedores. Intenta de nuevo.'); return of(null);
        }));
      })
    ).pipe(takeUntilDestroyed(this.editor.destroyRef)).subscribe((res) => { this.buscandoProveedor.set(false); if (res) this.opcionesProveedor.set(res.data); });

    this.buscadorProducto.valueChanges.pipe(
      debounceTime(300),
      switchMap((valor) => {
        const termino = typeof valor === 'string' ? valor.trim() : '';
        this.mensajeBusquedaProducto.set(null);
        this.errorBusquedaProducto.set(null);
        if (termino.length < 2) {
          this.buscandoProducto.set(false);
          this.opcionesProducto.set([]);
          return of(null);
        }

        this.buscandoProducto.set(true);
        return this.compraService.buscarProductos(termino, 30).pipe(
          catchError((err) => {
            this.errorBusquedaProducto.set(err.error?.message ?? 'No se pudieron buscar productos. Intenta de nuevo.');
            return of(null);
          }),
          finalize(() => this.buscandoProducto.set(false))
        );
      })
    ).pipe(takeUntilDestroyed(this.editor.destroyRef)).subscribe((res) => this.opcionesProducto.set(res?.data ?? []));

  }

  onProveedorSeleccionado(event: MatAutocompleteSelectedEvent): void {
    if (this.saving()) return;
    const proveedor: Proveedor = event.option.value;
    if (!proveedor?.activo || !Number.isSafeInteger(proveedor.id) || proveedor.id <= 0) return;
    this.proveedorSeleccionado.set(proveedor); this.proveedorId = proveedor.id;
    this.buscadorProveedor.setValue(proveedor.nombre, { emitEvent: false });
    this.form.patchValue({ proveedorNombre: proveedor.nombre, proveedorTelefono: proveedor.telefono, proveedorDocumento: proveedor.documento });
  }

  limpiarProveedorSeleccionado(): void {
    if (this.saving()) return;
    this.proveedorSeleccionado.set(null); this.proveedorId = null; this.buscadorProveedor.setValue('');
    this.form.patchValue({ proveedorNombre: '', proveedorTelefono: '', proveedorDocumento: '' });
  }

  displayProveedor(proveedor: Pick<Proveedor, 'nombre'> | string | null): string { return typeof proveedor === 'string' ? proveedor : proveedor?.nombre ?? ''; }

  displayProductoOperacion(item: ProductoEscaneadoCompra | string | null): string {
    if (!item || typeof item === 'string') return typeof item === 'string' ? item : '';
    const variante = item.colorNombre || (item.esVarianteTecnica ? 'Predeterminada' : item.sku);
    return `${item.productoNombre}${variante ? ` · ${variante}` : ''}`;
  }

  onProductoBuscadoSeleccionado(event: MatAutocompleteSelectedEvent): void {
    if (this.saving()) return;
    const item = event.option.value as ProductoEscaneadoCompra;
    const mensaje = this.aplicarProductoOperacion(item);
    this.errorBusquedaProducto.set(null);
    this.mensajeBusquedaProducto.set(mensaje);
    this.buscadorProducto.setValue('', { emitEvent: false });
    this.opcionesProducto.set([]);
  }

  procesarCodigoEscaner(codigo: string): void {
    if (this.procesandoEscaneo() || this.saving()) return;
    this.procesandoEscaneo.set(true);
    this.mensajeEscaneo.set(null);
    this.errorEscaneo.set(false);

    this.compraService.buscarProductoPorCodigo(codigo).pipe(
      finalize(() => {
        this.procesandoEscaneo.set(false);
        this.scannerInput?.reenfocar();
      })
    ).pipe(takeUntilDestroyed(this.editor.destroyRef)).subscribe({
      next: (res) => this.mensajeEscaneo.set(this.aplicarProductoOperacion(res.data)),
      error: (err) => {
        this.errorEscaneo.set(true);
        this.mensajeEscaneo.set(err.error?.message ?? 'No se pudo resolver el SKU o código de barras.');
      }
    });
  }

  private aplicarProductoOperacion(item: ProductoEscaneadoCompra): string {
    const coincidencias = this.detalles.controls
      .map((grupo, index) => ({ grupo, index }))
      .filter(({ grupo }) =>
        Number(grupo.value.productoId) === item.productoId
        && Number(grupo.value.productoVarianteId) === item.productoVarianteId
      );

    if (coincidencias.length > 0) {
      const cantidadActual = coincidencias.reduce(
        (total, { grupo }) => total + Number(grupo.value.cantidad || 0),
        0
      );
      const nuevaCantidad = cantidadActual + 1;
      coincidencias[0].grupo.patchValue({
        cantidad: nuevaCantidad,
        costoUnitario: item.costo
      });
      coincidencias
        .slice(1)
        .map(({ index }) => index)
        .sort((a, b) => b - a)
        .forEach((index) => this.detalles.removeAt(index));

      return `${item.productoNombre}: cantidad consolidada en ${nuevaCantidad}.`;
    }

    this.incorporarProductoOperacion(item);
    const filaVacia = this.detalles.controls.find((grupo) => !grupo.value.productoId);
    const valores = {
      productoId: item.productoId,
      productoVarianteId: item.productoVarianteId,
      cantidad: 1,
      costoUnitario: item.costo
    };
    if (filaVacia) filaVacia.patchValue(valores);
    else this.agregarDetalle(item.productoId, item.productoVarianteId, 1, item.costo);

    this.errorMessage.set(null);
    return `${item.productoNombre}${item.colorNombre ? ` · ${item.colorNombre}` : ''} agregado a la compra.`;
  }

  private incorporarProductoOperacion(item: ProductoEscaneadoCompra): void {
    const variante: ProductoVariante = {
      id: item.productoVarianteId,
      productoId: item.productoId,
      productoNombre: item.productoNombre,
      colorId: item.colorId ?? 0,
      colorNombre: item.colorNombre ?? (item.esVarianteTecnica ? 'Predeterminada' : 'Sin color'),
      sku: item.sku,
      codigoBarras: item.codigoBarras ?? undefined,
      cantidad: item.cantidadDisponible,
      umbralStockBajo: 0,
      costo: item.costo,
      precio: item.precio,
      activo: true,
      tieneStockBajo: false,
      estaAgotada: item.cantidadDisponible <= 0,
      estadoInventario: item.cantidadDisponible > 0 ? 'Disponible' : 'Agotado',
      fechaCreacion: '',
      fechaActualizacion: ''
    };

    const actuales = [...this.productos()];
    const indice = actuales.findIndex((producto) => producto.id === item.productoId);
    if (indice >= 0) {
      const producto = actuales[indice];
      const variantes = [...(producto.variantes ?? [])];
      const indiceVariante = variantes.findIndex((actual) => actual.id === item.productoVarianteId);
      if (indiceVariante >= 0) variantes[indiceVariante] = { ...variantes[indiceVariante], ...variante };
      else variantes.push(variante);
      actuales[indice] = {
        ...producto,
        cantidad: variantes.reduce((total, actual) => total + actual.cantidad, 0),
        costo: item.costo,
        precio: item.precio,
        imagenPrincipalUrl: item.imagenMiniaturaUrl ?? producto.imagenPrincipalUrl,
        variantes,
        totalVariantes: variantes.length
      };
    } else {
      actuales.push({
        id: item.productoId,
        nombre: item.productoNombre,
        marca: item.marca,
        modelo: item.modelo,
        cantidad: item.cantidadDisponible,
        costo: item.costo,
        precio: item.precio,
        precioMinimo: item.precio,
        precioMaximo: item.precio,
        umbralStockBajo: 0,
        tieneStockBajo: false,
        estaAgotado: item.cantidadDisponible <= 0,
        estadoInventario: item.cantidadDisponible > 0 ? 'Disponible' : 'Agotado',
        activo: true,
        imagenPrincipalUrl: item.imagenMiniaturaUrl ?? undefined,
        imagenes: [],
        totalImagenes: 0,
        variantes: [variante],
        totalVariantes: 1,
        usaVariantes: true,
        fechaCreacion: '',
        fechaActualizacion: ''
      });
    }
    this.productos.set(actuales.sort((a, b) => a.nombre.localeCompare(b.nombre)));
  }

  cargarMetodosPagoActivos(): void {
    if (this.cargandoMetodosPago() || this.saving()) return;
    this.cargandoMetodosPago.set(true);
    this.errorMetodosPago.set(null);

    this.metodoPagoService.getActivos().pipe(
      finalize(() => this.cargandoMetodosPago.set(false))
    ).pipe(takeUntilDestroyed(this.editor.destroyRef)).subscribe({
      next: (res) => {
        if (!res?.success || !Array.isArray(res.data) || res.data.some(m => !m.activo || !m.codigo?.trim() || !m.nombre?.trim())) {
          this.metodosPago.set([]);
          this.form.controls.metodoPago.setValue('', { emitEvent: false });
          this.errorMetodosPago.set('No se pudieron cargar los métodos de pago activos.');
          return;
        }
        this.metodosPago.set([...res.data].sort((a, b) => a.orden - b.orden || a.nombre.localeCompare(b.nombre)));
        const anterior=this.form.controls.metodoPago.value;
        this.reconciliarMetodoPagoActivo();
        this.actualizarMetodoInicial(anterior);
      },
      error: () => {
        this.metodosPago.set([]);
        const control = this.form.controls.metodoPago;
        control.setValue('', { emitEvent: false });
        control.markAsTouched();
        this.errorMetodosPago.set('No se pudieron cargar los métodos de pago activos.');
      }
    });
  }

  metodoPagoVigente(): boolean {
    return this.metodosPago().some(m => m.activo && m.codigo === this.form.controls.metodoPago.value);
  }

  private reconciliarMetodoPagoActivo(): void {
    const control = this.form.controls.metodoPago;
    const metodos = this.metodosPago();
    if (metodos.length === 0) {
      control.setValue('', { emitEvent: false });
      this.errorMetodosPago.set('No hay métodos de pago activos disponibles.');
      return;
    }

    const valor = (control.value ?? '').trim();
    if (!valor) {
      control.setValue(metodos[0].codigo, { emitEvent: false });
      this.errorMetodosPago.set(null);
      return;
    }

    const coincidente = metodos.find((metodo) => metodo.codigo === valor || metodo.nombre === valor);
    if (coincidente) {
      if (control.value !== coincidente.codigo) control.setValue(coincidente.codigo, { emitEvent: false });
      this.errorMetodosPago.set(null);
      return;
    }

    if (this.isEdit()) {
      control.setValue('', { emitEvent: false });
      control.markAsTouched();
      this.errorMetodosPago.set('El método de pago del borrador ya no está activo. Selecciona uno vigente.');
      return;
    }

    control.setValue(metodos[0].codigo, { emitEvent: false });
    this.errorMetodosPago.set(null);
  }

  reintentarCarga(): void {
    if (this.compraId && this.editor.valido('Editar') && !this.loading() && !this.saving()) this.cargarCompra(this.compraId);
  }

  private cargarCompra(id: number): void {
    if (this.loading() || !this.editor.valido('Editar')) return;
    this.loading.set(true);
    this.errorCarga.set(null);
    this.errorMessage.set(null);
    this.invalidarCalculo();
    this.form.disable({ emitEvent: false });
    this.compraService.getById(id).pipe(
      switchMap(res => {
        const compra = res?.data;
        if (!res?.success || !compra || compra.id !== id || !Array.isArray(compra.detalles) || !compra.detalles.length)
          return throwError(() => new Error('No se pudo consultar el borrador de compra.'));
        if (compra.estado !== 'Borrador') return throwError(() => new Error('Solo se pueden editar borradores.'));
        const ids = [...new Set(compra.detalles.map(d => d.productoId))];
        if (ids.some(p => !Number.isSafeInteger(p) || p <= 0))
          return throwError(() => new Error('El borrador contiene productos inválidos.'));
        return forkJoin(ids.map(productoId => this.productoService.getById(productoId).pipe(
          map(p => {
            if (!p?.success || p.data?.id !== productoId)
              throw new Error('No se pudo cargar la información actual de los productos del borrador.');
            return p.data;
          })
        ))).pipe(map(productos => ({ compra, productos })));
      }),
      takeUntilDestroyed(this.editor.destroyRef),
      finalize(() => this.loading.set(false))
    ).subscribe({
      next: ({ compra: c, productos }) => {
        if (!this.editor.valido('Editar')) return;
        this.detalles.clear({ emitEvent: false });
        this.productos.set([...productos].sort((a, b) => a.nombre.localeCompare(b.nombre)));
        this.proveedorId = c.proveedorId ?? null;
        this.proveedorSeleccionado.set(this.proveedorId ? {
          id: this.proveedorId, nombre: c.proveedorNombre, telefono: c.proveedorTelefono, documento: c.proveedorDocumento
        } : null);
        this.buscadorProveedor.setValue(c.proveedorNombre, { emitEvent: false });
        this.form.enable({ emitEvent: false });
        this.form.patchValue({
          proveedorNombre: c.proveedorNombre, proveedorTelefono: c.proveedorTelefono,
          proveedorDocumento: c.proveedorDocumento, documentoReferencia: c.documentoReferencia,
          metodoPago: c.metodoPago, estadoPago: c.estadoPago, notas: c.notas
        }, { emitEvent: false });
        if (!this.cargandoMetodosPago()) this.reconciliarMetodoPagoActivo();
        c.detalles.forEach(d => this.agregarDetalle(d.productoId, d.productoVarianteId ?? null, d.cantidad, d.costoUnitario, d.almacenId ?? null, d.ubicacionAlmacenId ?? null));
        this.borradorInicial=this.firmaBorrador();
        this.programarCalculo();
      },
      error: err => {
        this.errorCarga.set(err instanceof Error && [
          'No se pudo consultar el borrador de compra.', 'Solo se pueden editar borradores.',
          'El borrador contiene productos inválidos.',
          'No se pudo cargar la información actual de los productos del borrador.'
        ].includes(err.message) ? err.message : 'No se pudo cargar el borrador.');
      }
    });
  }

  agregarDetalle(productoId: number | null = null, productoVarianteId: number | null = null, cantidad = 1, costoUnitario = 0,
    almacenId: number | null = null, ubicacionAlmacenId: number | null = null): void {
    if (this.saving()) return;
    this.detalles.push(this.fb.group({
      productoId: [productoId, Validators.required],
      productoVarianteId: [productoVarianteId],
      almacenId: [almacenId, [Validators.min(1)]],
      ubicacionAlmacenId: [ubicacionAlmacenId],
      cantidad: [cantidad, [Validators.required, Validators.min(1)]],
      costoUnitario: [costoUnitario, [Validators.required, Validators.min(0.01)]]
    }));
    this.cargarUbicacionesDocumento(almacenId);
  }

  onProductoSeleccionado(index: number, productoId: number): void {
    if (this.saving()) return;
    const producto = this.productos().find((p) => p.id === productoId);
    if (!producto) return;
    const activas = (producto.variantes ?? []).filter((v) => v.activo);
    if (activas.length === 1) {
      this.detalles.at(index).patchValue({ productoVarianteId: activas[0].id, costoUnitario: activas[0].costo });
      this.errorMessage.set(null);
    } else {
      this.detalles.at(index).patchValue({ productoVarianteId: null, costoUnitario: producto.costo });
      if (producto.usaVariantes && activas.length === 0) {
        this.errorMessage.set(`El producto '${producto.nombre}' no tiene variantes activas disponibles.`);
      }
    }
  }

  onVarianteSeleccionada(index: number, varianteId: number): void {
    if (this.saving()) return;
    const grupo = this.detalles.at(index);
    const variante = this.variantesDisponibles(grupo).find((v) => v.id === varianteId);
    if (variante) {
      grupo.patchValue({ costoUnitario: variante.costo });
      this.errorMessage.set(null);
    }
  }

  requiereVariante(group: AbstractControl): boolean {
    return (this.productoSeleccionado(group)?.variantes ?? []).length > 0;
  }

  variantesDisponibles(group: AbstractControl): ProductoVariante[] {
    return (this.productoSeleccionado(group)?.variantes ?? []).filter(v => v.activo && !v.eliminado);
  }

  productoSeleccionado(group: AbstractControl): Producto | undefined {
    return this.productos().find((producto) => producto.id === Number(group.value.productoId));
  }

  quitarDetalle(index: number): void { if (!this.saving()) this.detalles.removeAt(index); }
  subtotalDetalle(group: AbstractControl): number { return (group.value.cantidad || 0) * (group.value.costoUnitario || 0); }

  private invalidarCalculo(): number {
    const version = ++this.versionCalculo;
    this.calculoEnCurso?.unsubscribe();
    this.calculoEnCurso = undefined;
    this.resultado.set(null);
    this.calculando.set(false);
    return version;
  }

  private programarCalculo(): void {
    this.invalidarCalculo();
    this.cambiosCalculo.next();
  }

  recalcular(): void {
    const version = this.invalidarCalculo();
    if (this.loading() || this.form.disabled || this.detalles.invalid) return;
    const detallesValidos = this.detalles.controls.map((g) => g.value)
      .filter(d => Number.isSafeInteger(d.productoId) && d.productoId > 0 && Number.isSafeInteger(d.cantidad) && d.cantidad > 0 && Number.isFinite(d.costoUnitario) && d.costoUnitario > 0)
      .map((d) => ({
        productoId: d.productoId,
        productoVarianteId: d.productoVarianteId,
        cantidad: d.cantidad,
        precioUnitario: d.costoUnitario
      }));

    if (detallesValidos.length === 0 || detallesValidos.length !== this.detalles.length) return;
    if (this.detalles.controls.some(g => {
      const p = this.productoSeleccionado(g);
      if (!p || !p.activo) return true;
      const id = g.value.productoVarianteId;
      return id == null ? p.usaVariantes || this.requiereVariante(g) :
        !this.variantesDisponibles(g).some(v => v.id === id && v.productoId === p.id);
    })) {
      this.errorMessage.set('Revisa los productos activos y las variantes seleccionadas.');
      return;
    }

    this.calculando.set(true);
    this.calculoEnCurso = this.compraService.calcular(this.proveedorId, detallesValidos).pipe(
      takeUntilDestroyed(this.editor.destroyRef),
      finalize(() => { if (version === this.versionCalculo) this.calculando.set(false); })
    ).subscribe({
      next: (res) => {
        if (version !== this.versionCalculo) return;
        if (!res?.success || !res.data || !Number.isFinite(res.data.total) || !Array.isArray(res.data.impuestosAplicados)) {
          this.resultado.set(null);
          this.errorMessage.set(res?.message || 'No se pudo calcular la compra.');
          return;
        }
        this.resultado.set(res.data);
        this.errorMessage.set(null);
      },
      error: (err) => {
        if (version !== this.versionCalculo) return;
        this.resultado.set(null);
        this.errorMessage.set(err.error?.message ?? 'No se pudo calcular la compra.');
      }
    });
  }

  private payloadCompra(): CompraFormValue {
    const raw = this.form.getRawValue();
    return {
      proveedorId: this.proveedorId,
      proveedorNombre: raw.proveedorNombre ?? '',
      proveedorTelefono: raw.proveedorTelefono ?? undefined,
      proveedorDocumento: raw.proveedorDocumento ?? undefined,
      documentoReferencia: raw.documentoReferencia ?? undefined,
      metodoPago: raw.metodoPago ?? '',
      estadoPago: raw.estadoPago ?? '',
      notas: raw.notas ?? undefined,
      descuento: 0,
      impuesto: 0,
      detalles: this.detalles.controls.map(g => ({
        productoId: g.value.productoId,
        productoVarianteId: g.value.productoVarianteId,
        ...(g.value.almacenId ? { almacenId: g.value.almacenId, ubicacionAlmacenId: g.value.ubicacionAlmacenId ?? null } : {}),
        cantidad: g.value.cantidad,
        costoUnitario: g.value.costoUnitario
      }))
    };
  }

  async submit(): Promise<void> {
    if(this.isEdit()&&!this.hayCambios())return;
    if (
      !this.identidadRutaVigente() || this.form.invalid || this.form.disabled || this.loading() || this.calculando() ||
      this.detalles.length === 0 ||
      !this.resultado() ||
      this.saving() || this.procesandoEscaneo() ||
      this.cargandoMetodosPago() ||
      !this.metodoPagoVigente() ||
      !!this.errorMetodosPago()
    ) return;

    this.saving.set(true); this.errorMessage.set(null);
    const versionCalculo = this.versionCalculo;
    const telefonoActual=()=>this.proveedorSeleccionado()?{valido:true,entrada:undefined}:(this.selectorTelefono?.resultado(this.form.controls.proveedorTelefono.value,'')??resolverEdicionTelefono(this.form.controls.proveedorTelefono.value,'',undefined));
    const tel=telefonoActual();
    if(!tel.valido){this.saving.set(false);this.errorMessage.set('Selecciona un país y prefijo válidos para el teléfono.');return;}
    const value = this.payloadCompra();
    const accion = this.isEdit() ? 'Editar' : 'Crear';
    if (!await this.editor.confirmar(accion, { titulo: 'Guardar borrador de compra', mensaje: '¿Deseas guardar los datos y las líneas de este borrador?', confirmarTexto: 'Guardar' })) {
      this.saving.set(false); return;
    }
    if (!this.identidadRutaVigente() || versionCalculo !== this.versionCalculo || !this.resultado() || this.calculando() ||
        this.form.invalid || this.form.disabled || this.cargandoMetodosPago() || !this.metodoPagoVigente() || !!this.errorMetodosPago() ||
        JSON.stringify(value) !== JSON.stringify(this.payloadCompra()) || JSON.stringify(tel)!==JSON.stringify(telefonoActual())) {
      this.saving.set(false);
      this.errorMessage.set('Los datos cambiaron durante la confirmación. Revisa el cálculo y vuelve a guardar.');
      return;
    }
    const request$ = this.isEdit() ? this.compraService.update(this.compraId!, {...value,...(tel.entrada?{proveedorTelefonoEntrada:tel.entrada}:{})}) : this.compraService.create({...value,...(tel.entrada?{proveedorTelefonoEntrada:tel.entrada}:{})});
    request$.pipe(takeUntilDestroyed(this.editor.destroyRef), finalize(() => this.saving.set(false))).subscribe({
      next: res => {
        if (!this.editor.valido(accion)) return;
        if (!res?.success || !Number.isSafeInteger(res.data?.id) || res.data.id <= 0 ||
            (this.isEdit() && res.data.id !== this.compraId)) {
          this.errorMessage.set(res?.message || 'No se pudo guardar la compra.');
          return;
        }
        if (this.editor.ref) this.editor.cerrar(true);
        else void this.router.navigate(['/compras', res.data.id]);
      },
      error: err => this.errorMessage.set(err.error?.message ?? 'No se pudo guardar la compra.')
    });
  }
}
