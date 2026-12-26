import {MonedaRegionalPipe} from "../../shared/localizacion/formato-regional.pipes";
import {NumeroRegionalPipe} from "../../shared/localizacion/formato-regional.pipes";
import { TelefonoReglaSelectorComponent } from '../../shared/telefonia/telefono-regla-selector.component';
import { resolverEdicionTelefono } from '../../shared/telefonia/telefono-reglas';
import { MatTooltipModule } from '@angular/material/tooltip';
import { confirmarCambioIdentidadEditor } from '../../shared/modal-institucional/cambio-identidad-editor';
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
import { of } from 'rxjs';
import { debounceTime, distinctUntilChanged, switchMap, catchError, finalize, tap } from 'rxjs/operators';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { MatAutocompleteModule, MatAutocompleteSelectedEvent } from '@angular/material/autocomplete';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { VentaService } from '../../services/venta.service';
import { ProductoService } from '../../services/producto.service';
import { ClienteService } from '../../services/cliente.service';
import { CostoEnvioService } from '../../services/costo-envio.service';
import { Producto, ProductoEscaneadoVenta, ProductoVariante } from '../../core/models/producto.model';
import { Cliente } from '../../core/models/cliente.model';
import { CostoEnvio } from '../../core/models/costo-envio.model';
import { ResultadoCalculo } from '../../core/models/venta.model';
import { idVenta, VentaCalculoVigente, ventaGuardada } from './venta-form-contrato';
import { ProductoImagenComponent } from '../../shared/producto-imagen/producto-imagen.component';
import { CodigoScannerInputComponent } from '../../shared/codigo-scanner-input/codigo-scanner-input.component';
import { MetodoPagoSelectComponent } from '../../shared/metodo-pago-select/metodo-pago-select.component';

@Component({
  selector: 'app-venta-form',
  standalone: true,
  imports: [MonedaRegionalPipe, NumeroRegionalPipe, TelefonoReglaSelectorComponent, MatTooltipModule, MatDialogModule,
    CommonModule, ReactiveFormsModule, MatFormFieldModule, MatInputModule,
    MatSelectModule, MatAutocompleteModule, MatButtonModule, MatIconModule,
    MatProgressSpinnerModule, MatCheckboxModule, ProductoImagenComponent,
    CodigoScannerInputComponent, MetodoPagoSelectComponent
  ],
  templateUrl: './venta-form.component.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrl: './venta-form.component.scss'
})
export class VentaFormComponent implements OnInit {
  @ViewChild("selectorTelefono") selectorTelefono?: TelefonoReglaSelectorComponent;
  readonly editor = crearEditorInstitucional('Ventas');
  confirmarCambioIdentidad(): Promise<boolean> {
    return confirmarCambioIdentidadEditor(this.editor,()=>!this.saving()&&!this.procesandoEscaneo()&&this.isEdit(),()=>JSON.stringify([this.form.getRawValue(),this.clienteId,this.buscadorCliente.value,this.buscadorProducto.value]),()=>this.hayCambios());
  }
  async cancelarModal(): Promise<void> {
    const disponible = () => !this.saving() && !this.procesandoEscaneo();
    if (!disponible() || this.editor.pendiente() || !this.form) return;
    const snapshot = () => JSON.stringify([this.form.getRawValue(),this.clienteId,this.buscadorCliente.value,this.buscadorProducto.value]);
    const borrador = snapshot();
    const accion = this.isEdit() ? 'Editar' : 'Crear';
    if (!this.editor.ref && !this.editor.valido(accion)) {
      void this.router.navigate(['/ventas']); return;
    }
    await this.editor.descartar(accion,
      () => disponible() && borrador === snapshot(), () => this.router.navigate(['/ventas']),()=>this.hayCambios());
  }
  private readonly fb = inject(FormBuilder);
  @ViewChild(CodigoScannerInputComponent) private scannerInput?: CodigoScannerInputComponent;

  readonly loading = signal(false);
  readonly saving = signal(false);
  readonly calculando = signal(false);
  readonly errorMessage = signal<string | null>(null);
  readonly errorGuardado = signal<string | null>(null);
  readonly guardadoIncierto = signal(false);
  private readonly vigenciaCalculo = new VentaCalculoVigente();
  readonly isEdit = signal(false);
  readonly productos = signal<Producto[]>([]);
  readonly costosEnvio = signal<CostoEnvio[]>([]);
  readonly resultado = signal<ResultadoCalculo | null>(null);
  readonly procesandoEscaneo = signal(false);
  readonly mensajeEscaneo = signal<string | null>(null);
  readonly errorEscaneo = signal(false);
  private ventaId: number | null = null;
  private cargaRevision = 0;

  readonly buscadorCliente = new FormControl('');
  readonly opcionesCliente = signal<Cliente[]>([]);
  readonly buscandoCliente = signal(false);
  readonly clienteSeleccionado = signal<Cliente | null>(null);
  readonly errorBusquedaCliente = signal<string | null>(null);
  private clienteId: number | null = null;

  readonly buscadorProducto = new FormControl<string | ProductoEscaneadoVenta>('');
  readonly opcionesProducto = signal<ProductoEscaneadoVenta[]>([]);
  readonly buscandoProducto = signal(false);
  readonly errorBusquedaProducto = signal<string | null>(null);
  readonly mensajeBusquedaProducto = signal<string | null>(null);

  form = this.fb.group({
    clienteNombre: ['Cliente final', Validators.required],
    clienteTelefono: [''], clienteIdentidadORTN: [''], clienteCorreo: [''], clienteDireccion: [''],
    metodoPago: ['Efectivo', Validators.required],
    codigoPromocional: [''], costoEnvioId: [null as number | null], envioExonerado: [false],
    motivoExoneracionEnvio: [''], notas: [''], detalles: this.fb.array([])
  });

  private borradorInicial = this.firmaBorrador();
  private firmaBorrador(): string { return JSON.stringify([this.form.getRawValue(),this.clienteId,this.buscadorCliente.value,this.buscadorProducto.value]); }
  hayCambios(): boolean { return this.borradorInicial !== this.firmaBorrador(); }
  actualizarMetodoPagoInicial(cambio: { anterior: string | null; valor: string | null }): void {
    const base = JSON.parse(this.borradorInicial) as [{ metodoPago: string | null }, ...unknown[]];
    if (base[0].metodoPago === cambio.anterior && this.form.controls.metodoPago.value === cambio.valor) {
      base[0].metodoPago = cambio.valor;
      this.borradorInicial = JSON.stringify(base);
    }
  }

  private actualizarEnvioInicial(anterior: number | null): void {
    const base=JSON.parse(this.borradorInicial) as [{costoEnvioId:number|null},...unknown[]];
    if(base[0].costoEnvioId===anterior){base[0].costoEnvioId=this.form.controls.costoEnvioId.value;this.borradorInicial=JSON.stringify(base);}
  }

  constructor(
    private ventaService: VentaService,
    private productoService: ProductoService,
    private clienteService: ClienteService,
    private costoEnvioService: CostoEnvioService,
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
    const enEdicion = idParam !== null && idParam !== undefined;
    if (!this.editor.valido(enEdicion ? 'Editar' : 'Crear') || (enEdicion && idVenta(String(idParam)) === null)) {
      this.form.disable(); this.editor.cerrar(false); this.errorMessage.set('No tienes autorización para este borrador.'); return;
    }
    this.cargarAlmacenesDocumento();
    this.costoEnvioService.getAll().pipe(takeUntilDestroyed(this.editor.destroyRef)).subscribe({
      next: (res) => {
        const activos = res.data.filter((x) => x.activo && x.estaVigente);
        this.costosEnvio.set(activos);
        if (!this.form.value.costoEnvioId) {
          const predeterminado = activos.find((x) => x.esPredeterminado);
          if (predeterminado) {
            const anterior=this.form.controls.costoEnvioId.value;
            this.form.patchValue({ costoEnvioId: predeterminado.id });
            this.actualizarEnvioInicial(anterior);
          }
        }
      },
      error: () => this.errorMessage.set('No se pudieron cargar los costos de envío vigentes.')
    });

    if (enEdicion) {
      const id = idVenta(String(idParam))!;
      this.isEdit.set(true); this.ventaId = id; this.cargarVenta(id);
      if (!this.editor.ref) {
        this.route.paramMap.pipe(takeUntilDestroyed(this.editor.destroyRef)).subscribe(params => {
          const actual = idVenta(params.get('id') ?? '');
          if (actual !== this.ventaId) this.cambiarBorrador(actual);
        });
      }
    } else {this.agregarDetalle();this.borradorInicial=this.firmaBorrador();}

    this.buscadorCliente.valueChanges.pipe(
      debounceTime(350), distinctUntilChanged(),
      switchMap((termino) => {
        if (this.clienteSeleccionado() && termino !== this.clienteSeleccionado()!.nombre) {
          this.clienteSeleccionado.set(null); this.clienteId = null;
        }
        if (!termino || termino.trim().length < 2) { this.opcionesCliente.set([]); return of(null); }
        this.buscandoCliente.set(true); this.errorBusquedaCliente.set(null);
        return this.clienteService.buscar(termino).pipe(catchError(() => {
          this.errorBusquedaCliente.set('No se pudo buscar clientes. Intenta de nuevo.'); return of(null);
        }));
      })
    ).pipe(takeUntilDestroyed(this.editor.destroyRef)).subscribe((res) => { this.buscandoCliente.set(false); if (res) this.opcionesCliente.set(res.data); });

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
        return this.ventaService.buscarProductos(termino, 30).pipe(
          catchError((err) => {
            this.errorBusquedaProducto.set(err.error?.message ?? 'No se pudieron buscar productos. Intenta de nuevo.');
            return of(null);
          }),
          finalize(() => this.buscandoProducto.set(false))
        );
      })
    ).pipe(takeUntilDestroyed(this.editor.destroyRef)).subscribe((res) => this.opcionesProducto.set(res?.data ?? []));

    this.form.get('envioExonerado')!.valueChanges.pipe(takeUntilDestroyed(this.editor.destroyRef)).subscribe((exonerado) => {
      const motivo = this.form.get('motivoExoneracionEnvio')!;
      if (exonerado) motivo.addValidators([Validators.required, Validators.maxLength(500)]);
      else { motivo.clearValidators(); motivo.setValue('', { emitEvent: false }); }
      motivo.updateValueAndValidity({ emitEvent: false });
    });

    this.form.valueChanges.pipe(
      tap(() => { this.vigenciaCalculo.invalidar(); this.calculando.set(true); }),
      debounceTime(500)
    ).pipe(takeUntilDestroyed(this.editor.destroyRef)).subscribe(() => this.recalcular());
  }

  onClienteSeleccionado(event: MatAutocompleteSelectedEvent): void {
    const cliente: Cliente = event.option.value;
    this.clienteSeleccionado.set(cliente); this.clienteId = cliente.id;
    this.buscadorCliente.setValue(cliente.nombre, { emitEvent: false });
    this.form.patchValue({
      clienteNombre: cliente.nombre, clienteTelefono: cliente.telefono,
      clienteIdentidadORTN: cliente.identidadORTN, clienteCorreo: cliente.correo,
      clienteDireccion: cliente.direccion
    });
  }

  limpiarClienteSeleccionado(): void {
    this.clienteSeleccionado.set(null); this.clienteId = null; this.buscadorCliente.setValue('');
    this.form.patchValue({ clienteNombre: 'Cliente final', clienteTelefono: '', clienteIdentidadORTN: '', clienteCorreo: '', clienteDireccion: '' });
  }

  displayCliente(cliente: Cliente): string { return cliente?.nombre ?? ''; }

  displayProductoOperacion(item: ProductoEscaneadoVenta | string | null): string {
    if (!item || typeof item === 'string') return typeof item === 'string' ? item : '';
    const variante = item.colorNombre || (item.esVarianteTecnica ? 'Predeterminada' : item.sku);
    return `${item.productoNombre}${variante ? ` · ${variante}` : ''}`;
  }

  onProductoBuscadoSeleccionado(event: MatAutocompleteSelectedEvent): void {
    const item = event.option.value as ProductoEscaneadoVenta;
    const resultado = this.aplicarProductoOperacion(item);
    this.errorBusquedaProducto.set(resultado.ok ? null : resultado.mensaje);
    this.mensajeBusquedaProducto.set(resultado.ok ? resultado.mensaje : null);
    this.buscadorProducto.setValue('', { emitEvent: false });
    this.opcionesProducto.set([]);
  }

  procesarCodigoEscaner(codigo: string): void {
    if (this.procesandoEscaneo()) return;
    this.procesandoEscaneo.set(true);
    this.mensajeEscaneo.set(null);
    this.errorEscaneo.set(false);

    this.ventaService.buscarProductoPorCodigo(codigo).pipe(
      finalize(() => {
        this.procesandoEscaneo.set(false);
        this.scannerInput?.reenfocar();
      })
    ).pipe(takeUntilDestroyed(this.editor.destroyRef)).subscribe({
      next: (res) => {
        const resultado = this.aplicarProductoOperacion(res.data);
        this.errorEscaneo.set(!resultado.ok);
        this.mensajeEscaneo.set(resultado.mensaje);
      },
      error: (err) => {
        this.errorEscaneo.set(true);
        this.mensajeEscaneo.set(err.error?.message ?? 'No se pudo resolver el SKU o código de barras.');
      }
    });
  }

  private aplicarProductoOperacion(item: ProductoEscaneadoVenta): { ok: boolean; mensaje: string } {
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
      if (nuevaCantidad > item.cantidadDisponible) {
        return {
          ok: false,
          mensaje: `Stock insuficiente para ${item.productoNombre}. Disponible: ${item.cantidadDisponible}.`
        };
      }

      coincidencias[0].grupo.patchValue({
        cantidad: nuevaCantidad,
        precioUnitario: item.precio
      });
      coincidencias
        .slice(1)
        .map(({ index }) => index)
        .sort((a, b) => b - a)
        .forEach((index) => this.detalles.removeAt(index));

      return { ok: true, mensaje: `${item.productoNombre}: cantidad consolidada en ${nuevaCantidad}.` };
    }

    this.incorporarProductoOperacion(item);
    const filaVacia = this.detalles.controls.find((grupo) => !grupo.value.productoId);
    const valores = {
      productoId: item.productoId,
      productoVarianteId: item.productoVarianteId,
      cantidad: 1,
      precioUnitario: item.precio
    };
    if (filaVacia) filaVacia.patchValue(valores);
    else this.agregarDetalle(item.productoId, item.productoVarianteId, 1, item.precio);

    this.errorMessage.set(null);
    return {
      ok: true,
      mensaje: `${item.productoNombre}${item.colorNombre ? ` · ${item.colorNombre}` : ''} agregado a la venta.`
    };
  }

  private incorporarProductoOperacion(item: ProductoEscaneadoVenta): void {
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
      costo: 0,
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
        costo: 0,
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

  private cambiarBorrador(id: number | null): void {
    ++this.cargaRevision;
    this.ventaId = id;
    this.vigenciaCalculo.invalidar();
    this.resultado.set(null);
    this.calculando.set(false);
    this.saving.set(false);
    this.loading.set(false);
    this.guardadoIncierto.set(false);
    this.errorGuardado.set(null);
    this.errorMessage.set(null);
    this.detalles.clear({emitEvent:false});
    this.form.reset({}, {emitEvent:false});
    this.buscadorCliente.reset('', {emitEvent:false});
    this.clienteSeleccionado.set(null);
    this.clienteId = null;
    this.borradorInicial=this.firmaBorrador();
    if (id === null || !this.editor.valido('Editar')) {
      this.form.disable({emitEvent:false});
      this.errorMessage.set('No se pudo verificar el borrador solicitado.');
      return;
    }
    this.form.enable({emitEvent:false});
    this.cargarVenta(id);
  }

  private cargarVenta(id: number): void {
    const revision = ++this.cargaRevision;
    this.loading.set(true);
    this.ventaService.getById(id).pipe(takeUntilDestroyed(this.editor.destroyRef)).subscribe({
      next: (res) => {
        if (revision !== this.cargaRevision || !this.editor.valido('Editar')) return;
        const v = res?.data;
        if (res?.success !== true || v?.id !== id || !Array.isArray(v.detalles) || !Array.isArray(v.impuestosAplicados)) {
          this.loading.set(false); this.form.disable(); this.errorMessage.set('No se pudo verificar el borrador solicitado.'); return;
        }
        if (v.estado !== 'Borrador') { this.form.disable(); this.loading.set(false); this.errorMessage.set('Solo se pueden editar borradores.'); return; }
        this.form.patchValue({
          clienteNombre: v.clienteNombre, clienteTelefono: v.clienteTelefono,
          clienteIdentidadORTN: v.clienteIdentidadORTN, clienteCorreo: v.clienteCorreo,
          clienteDireccion: v.clienteDireccion, metodoPago: v.metodoPago,
          costoEnvioId: v.costoEnvioId ?? null, envioExonerado: v.envioExonerado,
          motivoExoneracionEnvio: v.motivoExoneracionEnvio ?? '', notas: v.notas
        });
        this.buscadorCliente.setValue(v.clienteNombre, { emitEvent: false });
        v.detalles.forEach((d) => this.agregarDetalle(d.productoId, d.productoVarianteId ?? null, d.cantidad, d.precioUnitario, d.almacenId ?? null, d.ubicacionAlmacenId ?? null));
        this.hidratarProductosReferenciados(v.detalles.map((detalle) => detalle.productoId), revision);
        this.resultado.set({
          importeBruto: v.importeBruto, importeProductos: v.importeProductos, subtotal: v.subtotal,
          descuentosAplicados: v.descuentosAplicados, totalDescuento: v.descuento,
          impuestosAplicados: v.impuestosAplicados, totalImpuesto: v.impuesto,
          impuestoIncluido: v.impuestosAplicados.filter((i) => i.incluidoEnPrecio).reduce((a, i) => a + i.monto, 0),
          impuestoAdicional: v.impuestosAplicados.filter((i) => !i.incluidoEnPrecio).reduce((a, i) => a + i.monto, 0),
          costoEnvioId: v.costoEnvioId, costoEnvioNombre: v.costoEnvioNombre, costoEnvio: v.costoEnvio,
          envioExonerado: v.envioExonerado, motivoExoneracionEnvio: v.motivoExoneracionEnvio, total: v.total
        });
        this.borradorInicial=this.firmaBorrador();
        const firma = this.firmaCalculo();
        this.vigenciaCalculo.resolver(this.vigenciaCalculo.iniciar(), firma, firma);
        this.loading.set(false);
      },
      error: () => {
        if (revision !== this.cargaRevision || !this.editor.valido('Editar')) return;
        this.loading.set(false); this.form.disable(); this.errorMessage.set('No se pudo cargar el borrador.');
      }
    });
  }

  private hidratarProductosReferenciados(productoIds: number[], revision: number): void {
    [...new Set(productoIds)].forEach((productoId) => {
      this.productoService.getById(productoId).pipe(takeUntilDestroyed(this.editor.destroyRef)).subscribe({
        next: (res) => {
          if (revision !== this.cargaRevision || !this.editor.valido('Editar')) return;
          const actuales = this.productos().filter((producto) => producto.id !== productoId);
          this.productos.set([...actuales, res.data].sort((a, b) => a.nombre.localeCompare(b.nombre)));
        },
        error: () => {
          if (revision === this.cargaRevision && this.editor.valido('Editar'))
            this.errorMessage.set('No se pudo cargar la información actual de uno de los productos del borrador.');
        }
      });
    });
  }

  agregarDetalle(productoId: number | null = null, productoVarianteId: number | null = null, cantidad = 1, precioUnitario = 0,
    almacenId: number | null = null, ubicacionAlmacenId: number | null = null): void {
    this.detalles.push(this.fb.group({
      productoId: [productoId, Validators.required],
      productoVarianteId: [productoVarianteId],
      almacenId: [almacenId, [Validators.min(1)]],
      ubicacionAlmacenId: [ubicacionAlmacenId],
      cantidad: [cantidad, [Validators.required, Validators.min(1)]],
      precioUnitario: [precioUnitario, [Validators.required, Validators.min(0.01)]]
    }));
    this.cargarUbicacionesDocumento(almacenId);
  }

  onProductoSeleccionado(index: number, productoId: number): void {
    const producto = this.productos().find((p) => p.id === productoId);
    if (!producto) return;
    const activas = (producto.variantes ?? []).filter((v) => v.activo);
    if (activas.length === 1) {
      this.detalles.at(index).patchValue({ productoVarianteId: activas[0].id, precioUnitario: activas[0].precio });
      this.errorMessage.set(null);
    } else {
      this.detalles.at(index).patchValue({ productoVarianteId: null, precioUnitario: producto.precio });
      if (producto.usaVariantes && activas.length === 0) {
        this.errorMessage.set(`El producto '${producto.nombre}' no tiene variantes activas disponibles.`);
      }
    }
  }

  onVarianteSeleccionada(index: number, varianteId: number): void {
    const grupo = this.detalles.at(index);
    const variante = this.variantesDisponibles(grupo).find((v) => v.id === varianteId);
    if (variante) {
      grupo.patchValue({ precioUnitario: variante.precio });
      this.errorMessage.set(null);
    }
  }

  requiereVariante(group: AbstractControl): boolean {
    return (this.productoSeleccionado(group)?.variantes ?? []).length > 0;
  }

  variantesDisponibles(group: AbstractControl): ProductoVariante[] {
    return (this.productoSeleccionado(group)?.variantes ?? []).filter((v) => v.activo);
  }

  productoSeleccionado(group: AbstractControl): Producto | undefined {
    const productoId = Number(group.value.productoId);
    return this.productos().find((producto) => producto.id === productoId);
  }

  quitarDetalle(index: number): void { this.detalles.removeAt(index); }
  subtotalDetalle(group: AbstractControl): number { return (group.value.cantidad || 0) * (group.value.precioUnitario || 0); }

  private firmaCalculo(): string {
    const raw = this.form.getRawValue();
    return JSON.stringify([this.clienteId, raw.codigoPromocional, raw.costoEnvioId, raw.envioExonerado, raw.motivoExoneracionEnvio, this.detalles.getRawValue()]);
  }

  recalcular(): void {
    const turno = this.vigenciaCalculo.iniciar();
    const firma = this.firmaCalculo();
    const detallesValidos = this.detalles.controls.map((g) => g.value)
      .filter((d) => d.productoId && d.cantidad > 0 && d.precioUnitario >= 0);
    const exonerado = this.form.value.envioExonerado === true;
    const motivo = this.form.value.motivoExoneracionEnvio || null;
    if (this.form.disabled || !detallesValidos.length ||
        this.detalles.controls.some((g) => this.requiereVariante(g) && !g.value.productoVarianteId) ||
        (exonerado && !motivo?.trim())) {
      this.resultado.set(null); this.calculando.set(false); return;
    }
    this.calculando.set(true);
    this.ventaService.calcular(
      this.clienteId, this.form.value.codigoPromocional || null, detallesValidos,
      this.form.value.costoEnvioId, exonerado, motivo, this.ventaId
    ).pipe(takeUntilDestroyed(this.editor.destroyRef)).subscribe({
      next: (res) => {
        if (!this.vigenciaCalculo.esActual(turno, firma, this.firmaCalculo())) return;
        this.calculando.set(false);
        if (res?.success !== true || !res.data || !Number.isFinite(res.data.total)) {
          this.resultado.set(null); this.errorMessage.set('No se pudo verificar el total de la venta.'); return;
        }
        this.vigenciaCalculo.resolver(turno, firma, this.firmaCalculo());
        this.resultado.set(res.data); this.errorMessage.set(null);
      },
      error: () => {
        if (!this.vigenciaCalculo.esActual(turno, firma, this.firmaCalculo())) return;
        this.calculando.set(false); this.resultado.set(null); this.errorMessage.set('No se pudo calcular el total de la venta.');
      }
    });
  }

  async submit(): Promise<void> {
    if(this.isEdit()&&!this.hayCambios())return;
    if (this.form.invalid || this.form.disabled || this.loading() || this.saving() || this.guardadoIncierto() ||
        this.calculando() || this.detalles.length === 0 || !this.resultado() || !this.vigenciaCalculo.coincide(this.firmaCalculo())) return;
    this.saving.set(true); this.errorGuardado.set(null);
    const raw = this.form.getRawValue();
    const telefonoActual=()=>this.clienteSeleccionado()?{valido:true,entrada:undefined}:(this.selectorTelefono?.resultado(raw.clienteTelefono,'')??resolverEdicionTelefono(raw.clienteTelefono,'',undefined));
    const tel=telefonoActual();
    if(!tel.valido){this.saving.set(false);this.errorGuardado.set('Selecciona un país y prefijo válidos para el teléfono.');return;}
    const firmaCompleta = JSON.stringify(raw);
    const detalles = this.detalles.getRawValue().map(({ almacenId, ubicacionAlmacenId, ...detalle }) => almacenId
      ? { ...detalle, almacenId, ubicacionAlmacenId: ubicacionAlmacenId ?? null }
      : detalle);
    const value = { ...raw, ...(tel.entrada?{clienteTelefonoEntrada:tel.entrada}:{}), estadoPago: 'Pendiente', detalles, descuento: 0, impuesto: 0 } as any;
    const id = this.ventaId, accion = id === null ? 'Crear' : 'Editar', revision = this.cargaRevision;
    const confirmado = await this.editor.confirmar(accion, { titulo: 'Guardar borrador de venta', mensaje: '¿Deseas guardar los datos y las líneas de este borrador?', confirmarTexto: 'Guardar' });
    if (revision !== this.cargaRevision) return;
    if (!confirmado) { this.saving.set(false); return; }
    if (!this.editor.valido(accion) || firmaCompleta !== JSON.stringify(this.form.getRawValue()) || JSON.stringify(tel)!==JSON.stringify(telefonoActual()) ||
        !this.vigenciaCalculo.coincide(this.firmaCalculo()) || this.calculando()) {
      this.saving.set(false); this.errorGuardado.set('Los datos del borrador cambiaron. Revisá el total antes de guardar.'); return;
    }
    const request$ = id === null ? this.ventaService.create(value) : this.ventaService.update(id, value);
    request$.pipe(takeUntilDestroyed(this.editor.destroyRef)).subscribe({
      next: (res) => {
        if (revision !== this.cargaRevision) return;
        this.saving.set(false);
        if (!this.editor.valido(accion)) return;
        if (res?.success === false) {
          this.errorGuardado.set(res.message || 'El servidor rechazó el guardado de la venta.'); return;
        }
        const guardada = ventaGuardada(res, id);
        if (guardada === null) { this.marcarGuardadoIncierto(); return; }
        if (this.editor.ref) this.editor.cerrar(true);
        else void this.router.navigate(['/ventas', guardada]);
      },
      error: (err) => {
        if (revision !== this.cargaRevision) return;
        this.saving.set(false);
        if (!this.editor.valido(accion)) return;
        if ([400, 401, 403, 404, 409, 422, 429].includes(err?.status ?? 0)) {
          this.errorGuardado.set('El servidor rechazó el guardado de la venta.');
        } else this.marcarGuardadoIncierto();
      }
    });
  }

  private marcarGuardadoIncierto(): void {
    this.guardadoIncierto.set(true);
    this.errorGuardado.set('No se pudo confirmar el guardado. Revisá el listado o volvé a abrir el borrador antes de volver a guardar.');
  }
}
