import { crearAccionesInstitucionales } from '../../shared/modal-institucional/acciones-institucionales';
import { MAT_DIALOG_DATA, MatDialogRef, MatDialogModule } from '@angular/material/dialog';
import { HistorialComercialButtonComponent } from '../../shared/historial-comercial/historial-comercial-button.component';
import { TenantContextService } from '../../core/auth/tenant-context.service';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Component, HostListener, OnInit, signal, ChangeDetectionStrategy, inject, effect, DestroyRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Subscription } from 'rxjs';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { MatIconModule } from '@angular/material/icon';
import { MatButtonModule } from '@angular/material/button';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatSnackBar } from '@angular/material/snack-bar';
import { ProductoService } from '../../services/producto.service';
import { Producto, ProductoImagen } from '../../core/models/producto.model';
import { PermisosRuntimeService } from '../../core/auth/permisos-runtime.service';
import { ProductoImagenComponent } from '../../shared/producto-imagen/producto-imagen.component';
import { descargarBlobSeguro } from '../../shared/descarga-segura';

@Component({
  selector: 'app-producto-detail',
  standalone: true,
  imports: [HistorialComercialButtonComponent, CommonModule, RouterLink, MatIconModule, MatButtonModule, MatProgressSpinnerModule, ProductoImagenComponent, MatDialogModule],
  templateUrl: './producto-detail.component.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrl: './producto-detail.component.scss'
})
export class ProductoDetailComponent implements OnInit {
  private readonly acciones = crearAccionesInstitucionales('Productos');
  readonly modalRef = inject(MatDialogRef<ProductoDetailComponent>, { optional: true });
  private readonly modalData = inject<{ id: number }>(MAT_DIALOG_DATA, { optional: true });
  private readonly destroyRef = inject(DestroyRef);
  private readonly tenant = inject(TenantContextService);
  private readonly contextoInicial = this.tenant.contextoVerificado();
  private consulta?: Subscription;
  private idActual = 0;
  readonly errorMessage = signal<string | null>(null);
  readonly producto = signal<Producto | null>(null);
  readonly loading = signal(true);
  readonly notFound = signal(false);
  readonly imagenAmpliada = signal<ProductoImagen | null>(null);
  readonly descargando = signal<number | null>(null); // id de imagen en descarga, o -1 para "todas"
  readonly puedeExportar = signal(false);
  readonly puedeEditar = signal(false);
  readonly ajustandoStock = signal(false);

  constructor(
    private productoService: ProductoService,
    private route: ActivatedRoute,
    private permisosRuntime: PermisosRuntimeService,
    private snackBar: MatSnackBar
  ) {
    effect(() => {
      if (!this.vigente()) {
        this.invalidarContexto();
        return;
      }
      this.actualizarPermisos();
    });
  }

  private vigente(accion = 'Ver'): boolean {
    return !this.destroyRef.destroyed && !!this.contextoInicial &&
      this.contextoInicial === this.tenant.contextoVerificado() &&
      this.permisosRuntime.puede('Productos', 'Ver') &&
      this.permisosRuntime.puede('Productos', accion);
  }

  private actualizarPermisos(): void {
    this.puedeExportar.set(this.vigente('Exportar'));
    this.puedeEditar.set(this.vigente('Editar'));
  }

  private limpiarDetalle(): void {
    this.producto.set(null);
    this.imagenAmpliada.set(null);
    this.descargando.set(null);
    this.ajustandoStock.set(false);
  }

  private invalidarContexto(): void {
    this.consulta?.unsubscribe();
    this.limpiarDetalle();
    this.puedeExportar.set(false);
    this.puedeEditar.set(false);
    this.loading.set(false);
    this.notFound.set(false);
    this.errorMessage.set('La sesión, empresa o autorización de Productos cambió. Vuelve al listado.');
    this.modalRef?.close();
  }

  private productoVigente(producto: Producto, accion = 'Ver'): boolean {
    return this.vigente(accion) && this.idActual === producto.id && this.producto() === producto;
  }

  ngOnInit(): void {
    if (!this.vigente()) { this.invalidarContexto(); return; }
    this.actualizarPermisos();
    if (this.modalRef) {
      this.seleccionarProducto(Number(this.modalData?.id));
    } else {
      this.route.paramMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(params => {
        const id = params.get('id');
        this.seleccionarProducto(id && /^\d+$/.test(id) ? Number(id) : 0);
      });
    }
  }

  private seleccionarProducto(id: number): void {
    this.idActual = Number.isSafeInteger(id) && id > 0 && id <= 2147483647 ? id : 0;
    this.cargarProducto(this.idActual);
  }

  puedeReintentar(): boolean {
    return this.vigente() && Number.isSafeInteger(this.idActual) && this.idActual > 0 && this.idActual <= 2147483647;
  }

  reintentar(): void {
    if (this.puedeReintentar()) this.cargarProducto(this.idActual);
  }

  private cargarProducto(id: number): void {
    if (id !== this.idActual) return;
    if (!this.vigente()) { this.invalidarContexto(); return; }
    this.consulta?.unsubscribe();
    this.limpiarDetalle();
    this.notFound.set(false);
    this.errorMessage.set(null);
    if (!this.puedeReintentar()) {
      this.loading.set(false);
      this.notFound.set(true);
      this.modalRef?.close();
      return;
    }
    this.loading.set(true);
    this.consulta = this.productoService.getById(id).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (res) => {
        if (id !== this.idActual) return;
        if (!this.vigente()) { this.invalidarContexto(); return; }
        const producto = res?.success === true ? res.data : null;
        if (!producto || producto.id !== id || !Array.isArray(producto.variantes) || !Array.isArray(producto.imagenes)) {
          this.errorMessage.set('El servidor no devolvió el detalle completo del producto solicitado.');
        } else {
          this.producto.set(producto);
        }
        this.loading.set(false);
      },
      error: (err) => {
        if (id !== this.idActual) return;
        if (!this.vigente()) { this.invalidarContexto(); return; }
        this.notFound.set(err?.status === 404);
        if (err?.status !== 404) this.errorMessage.set('No se pudo cargar el producto. Intenta nuevamente.');
        this.loading.set(false);
      }
    });
  }

  async abrirMantenimiento(tipo: 'editar' | 'variantes'): Promise<void> {
    const p = this.producto();
    if (!p || !this.productoVigente(p, 'Editar')) return;
    const guardado = await this.acciones.abrir(tipo === 'editar'
      ? () => import('./producto-form.component').then(m => m.ProductoFormComponent)
      : () => import('./producto-variantes.component').then(m => m.ProductoVariantesComponent), 'xl', 'Editar', p.id);
    if (guardado && this.productoVigente(p, 'Editar')) this.cargarProducto(p.id);
  }

  async ajustarStockProducto(): Promise<void> {
    const producto = this.producto();
    if (!producto || !this.productoVigente(producto, 'Editar') || producto.usaVariantes || this.ajustandoStock()) return;

    const contexto = this.acciones.contexto();
    if (!this.acciones.vigente(contexto, 'Editar')) return;
    const cantidadTexto = await this.acciones.solicitarTexto('Editar', {
      titulo: 'Ajustar inventario',
      mensaje: `Stock actual: ${producto.cantidad}. Ingresa la nueva cantidad para este producto.`,
      tipo: 'advertencia',
      confirmarTexto: 'Continuar',
      entrada: { etiqueta: 'Nueva cantidad', valor: String(producto.cantidad), requerida: true }
    });
    if (cantidadTexto === null || !this.productoVigente(producto, 'Editar')) return;

    const cantidadNueva = Number(cantidadTexto.trim());
    if (!/^\d+$/.test(cantidadTexto.trim()) || !Number.isSafeInteger(cantidadNueva) || cantidadNueva < 0 || cantidadNueva > 2147483647) {
      this.snackBar.open('La nueva cantidad debe ser un entero entre 0 y 2147483647.', 'Cerrar', { duration: 5000 });
      return;
    }

    if (!this.acciones.vigente(contexto, 'Editar') || !this.productoVigente(producto, 'Editar')) return;
    const motivo = await this.acciones.solicitarTexto('Editar', {
      titulo: 'Motivo del ajuste',
      mensaje: 'Registra un motivo para mantener la trazabilidad del cambio de inventario.',
      tipo: 'advertencia',
      confirmarTexto: 'Aplicar ajuste',
      entrada: { etiqueta: 'Motivo obligatorio', requerida: true }
    });
    if (!this.acciones.vigente(contexto, 'Editar') || !this.productoVigente(producto, 'Editar')) return;
    if (!motivo) {
      this.snackBar.open('El motivo del ajuste es obligatorio.', 'Cerrar', { duration: 5000 });
      return;
    }

    this.ajustandoStock.set(true);
    this.productoService.ajustarStockProducto(producto.id, {
      cantidadActualEsperada: producto.cantidad,
      cantidadNueva,
      motivo
    }).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (res) => {
        if (!this.productoVigente(producto)) return;
        this.ajustandoStock.set(false);
        this.snackBar.open(res?.success === true ? 'Inventario ajustado correctamente.' : 'No se pudo confirmar el ajuste. Se consultará el saldo actual.', 'Cerrar', { duration: 3500 });
        this.cargarProducto(producto.id);
      },
      error: (err) => {
        if (!this.productoVigente(producto)) return;
        this.ajustandoStock.set(false);
        this.snackBar.open(
          err.error?.message ?? 'No se pudo ajustar el inventario.',
          'Cerrar',
          { duration: 6000 }
        );
        this.cargarProducto(producto.id);
      }
    });
  }

  ampliar(imagen: ProductoImagen): void {
    const producto = this.producto();
    if (producto && this.productoVigente(producto) && producto.imagenes.includes(imagen)) this.imagenAmpliada.set(imagen);
  }

  @HostListener('document:keydown.escape')
  cerrarAmpliada(): void {
    this.imagenAmpliada.set(null);
  }

  private guardarBlob(blob: Blob, nombreSugerido: string): void {
    if (!descargarBlobSeguro(blob, nombreSugerido, 'imagen-producto')) {
      this.snackBar.open('El archivo descargado está vacío.', 'Cerrar', { duration: 5000 });
    }
  }

  private mensajeErrorDescarga(estado: number, masiva: boolean): string {
    if (estado === 401) return 'Tu sesión ha expirado. Inicia sesión nuevamente.';
    if (estado === 403) return 'No tienes permiso para exportar imágenes de esta empresa.';
    if (estado === 400) return 'No se pudo validar la ubicación de una imagen de este producto.';
    if (estado === 404) return 'Una imagen solicitada ya no está disponible.';
    if (estado === 502 || estado === 503 || estado === 504) {
      return 'El servidor de imágenes no está disponible temporalmente. Intenta nuevamente.';
    }
    return masiva ? 'No se pudo descargar la galería completa.' : 'No se pudo descargar la imagen.';
  }

  descargarImagen(imagen: ProductoImagen): void {
    const producto = this.producto();
    if (!producto || !this.productoVigente(producto, 'Exportar') || !producto.imagenes.includes(imagen) || this.descargando() !== null) return;

    this.descargando.set(imagen.id);
    this.productoService.descargarImagen(producto.id, imagen.id).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (blob) => {
        if (!this.productoVigente(producto)) return;
        this.descargando.set(null);
        if (!this.vigente('Exportar')) return;
        const extension = blob.type.includes('png') ? 'png' : blob.type.includes('webp') ? 'webp' : 'jpg';
        this.guardarBlob(blob, `${producto.nombre}-${imagen.orden + 1}.${extension}`);
      },
      error: (err) => {
        if (!this.productoVigente(producto)) return;
        this.descargando.set(null);
        if (!this.vigente('Exportar')) return;
        this.snackBar.open(this.mensajeErrorDescarga(err?.status, false), 'Cerrar', { duration: 5000 });
      }
    });
  }

  descargarTodas(): void {
    const producto = this.producto();
    if (!producto || !this.productoVigente(producto, 'Exportar') || producto.imagenes.length === 0 || this.descargando() !== null) return;

    this.descargando.set(-1);
    this.productoService.descargarTodasLasImagenes(producto.id).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (blob) => {
        if (!this.productoVigente(producto)) return;
        this.descargando.set(null);
        if (!this.vigente('Exportar')) return;
        this.guardarBlob(blob, `${producto.nombre}-imagenes.zip`);
      },
      error: (err) => {
        if (!this.productoVigente(producto)) return;
        this.descargando.set(null);
        if (!this.vigente('Exportar')) return;
        this.snackBar.open(this.mensajeErrorDescarga(err?.status, true), 'Cerrar', { duration: 5000 });
      }
    });
  }
}
