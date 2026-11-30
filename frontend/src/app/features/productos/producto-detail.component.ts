import { crearAccionesInstitucionales } from '../../shared/modal-institucional/acciones-institucionales';
import { MAT_DIALOG_DATA, MatDialogRef, MatDialogModule } from '@angular/material/dialog';
import { HistorialComercialButtonComponent } from '../../shared/historial-comercial/historial-comercial-button.component';
import { TenantContextService } from '../../core/auth/tenant-context.service';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Component, HostListener, OnInit, signal, ChangeDetectionStrategy, inject, effect, DestroyRef } from '@angular/core';
import { CommonModule } from '@angular/common';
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
    if (this.modalRef) {
      const contexto = this.tenant.contextoVerificado();
      effect(() => { if (!contexto || this.tenant.contextoVerificado() !== contexto) this.modalRef?.close(); });
    }
  }

  ngOnInit(): void {
    this.puedeExportar.set(this.permisosRuntime.puede('Productos', 'Exportar'));
    this.puedeEditar.set(this.permisosRuntime.puede('Productos', 'Editar'));

    const id = Number(this.modalRef ? this.modalData?.id : this.route.snapshot.paramMap.get('id'));
    if (this.modalRef && (!Number.isInteger(id) || id <= 0 || !this.permisosRuntime.puede('Productos', 'Ver'))) { this.modalRef.close(); return; }
    this.cargarProducto(id);
  }

  private cargarProducto(id: number): void {
    this.loading.set(true);
    this.productoService.getById(id).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (res) => {
        this.producto.set(res.data);
        this.notFound.set(false);
        this.loading.set(false);
      },
      error: () => {
        this.notFound.set(true);
        this.loading.set(false);
      }
    });
  }

  async abrirMantenimiento(tipo: 'editar' | 'variantes'): Promise<void> {
    const p = this.producto();
    if (!p) return;
    const guardado = await this.acciones.abrir(tipo === 'editar'
      ? () => import('./producto-form.component').then(m => m.ProductoFormComponent)
      : () => import('./producto-variantes.component').then(m => m.ProductoVariantesComponent), 'xl', 'Editar', p.id);
    if (guardado) this.cargarProducto(p.id);
  }

  async ajustarStockProducto(): Promise<void> {
    const producto = this.producto();
    if (!producto || producto.usaVariantes || this.ajustandoStock()) return;

    const contexto = this.acciones.contexto();
    if (!this.acciones.vigente(contexto, 'Editar')) return;
    const cantidadTexto = await this.acciones.solicitarTexto('Editar', {
      titulo: 'Ajustar inventario',
      mensaje: `Stock actual: ${producto.cantidad}. Ingresa la nueva cantidad para este producto.`,
      tipo: 'advertencia',
      confirmarTexto: 'Continuar',
      entrada: { etiqueta: 'Nueva cantidad', valor: String(producto.cantidad), requerida: true }
    });
    if (cantidadTexto === null) return;

    const cantidadNueva = Number(cantidadTexto.trim());
    if (!Number.isInteger(cantidadNueva) || cantidadNueva < 0) {
      this.snackBar.open('La nueva cantidad debe ser un entero mayor o igual que cero.', 'Cerrar', { duration: 5000 });
      return;
    }

    if (!this.acciones.vigente(contexto, 'Editar')) return;
    const motivo = await this.acciones.solicitarTexto('Editar', {
      titulo: 'Motivo del ajuste',
      mensaje: 'Registra un motivo para mantener la trazabilidad del cambio de inventario.',
      tipo: 'advertencia',
      confirmarTexto: 'Aplicar ajuste',
      entrada: { etiqueta: 'Motivo obligatorio', requerida: true }
    });
    if (!this.acciones.vigente(contexto, 'Editar')) return;
    if (!motivo) {
      this.snackBar.open('El motivo del ajuste es obligatorio.', 'Cerrar', { duration: 5000 });
      return;
    }

    this.ajustandoStock.set(true);
    this.productoService.ajustarStockProducto(producto.id, {
      cantidadActualEsperada: producto.cantidad,
      cantidadNueva,
      motivo
    }).subscribe({
      next: () => {
        this.ajustandoStock.set(false);
        this.snackBar.open('Inventario ajustado correctamente.', 'Cerrar', { duration: 3500 });
        this.cargarProducto(producto.id);
      },
      error: (err) => {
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
    this.imagenAmpliada.set(imagen);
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
    if (!producto) return;

    this.descargando.set(imagen.id);
    this.productoService.descargarImagen(producto.id, imagen.id).subscribe({
      next: (blob) => {
        this.descargando.set(null);
        const extension = blob.type.includes('png') ? 'png' : blob.type.includes('webp') ? 'webp' : 'jpg';
        this.guardarBlob(blob, `${producto.nombre}-${imagen.orden + 1}.${extension}`);
      },
      error: (err) => {
        this.descargando.set(null);
        this.snackBar.open(this.mensajeErrorDescarga(err?.status, false), 'Cerrar', { duration: 5000 });
      }
    });
  }

  descargarTodas(): void {
    const producto = this.producto();
    if (!producto) return;

    this.descargando.set(-1);
    this.productoService.descargarTodasLasImagenes(producto.id).subscribe({
      next: (blob) => {
        this.descargando.set(null);
        this.guardarBlob(blob, `${producto.nombre}-imagenes.zip`);
      },
      error: (err) => {
        this.descargando.set(null);
        this.snackBar.open(this.mensajeErrorDescarga(err?.status, true), 'Cerrar', { duration: 5000 });
      }
    });
  }
}
