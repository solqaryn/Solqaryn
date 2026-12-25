import { MatTooltipModule } from '@angular/material/tooltip';
import { confirmarCambioIdentidadEditor } from '../../shared/modal-institucional/cambio-identidad-editor';
import { crearEditorInstitucional } from '../../shared/modal-institucional/acciones-institucionales';
import { MAT_DIALOG_DATA, MatDialogRef, MatDialogModule } from '@angular/material/dialog';
import { AppAlertService } from '../../shared/alerts/app-alert.service';
import { Component, OnInit, OnDestroy, DestroyRef, effect, inject, signal, ChangeDetectionStrategy } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ReactiveFormsModule, FormBuilder, Validators } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { catchError, forkJoin, of, switchMap, tap, throwError } from 'rxjs';
import { CategoriaService } from '../../services/categoria.service';
import type { ApiResponse } from '../../core/models/api-response.model';
import type { CategoriaGaleria } from '../../core/models/categoria.model';
import { PermisosRuntimeService } from '../../core/auth/permisos-runtime.service';
import { TenantContextService } from '../../core/auth/tenant-context.service';
import { MAX_MB_FOTO_CATEGORIA, MAX_BYTES_FOTO_OPTIMIZADA_CATEGORIA, esFotoCategoriaValida } from './categoria-galeria-limites';

interface ImagenCategoriaPreview {
  id?: string;
  url: string;
  archivo?: File;
}

@Component({
  selector: 'app-categoria-form',
  standalone: true,
  imports: [MatTooltipModule, MatDialogModule, ReactiveFormsModule, MatFormFieldModule, MatInputModule, MatButtonModule, MatIconModule],
  templateUrl: './categoria-form.component.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrl: './categoria-form.component.scss'
})
export class CategoriaFormComponent implements OnInit, OnDestroy {
  private readonly fb = inject(FormBuilder);
  private readonly permisos = inject(PermisosRuntimeService);
  private readonly tenant = inject(TenantContextService);
  readonly modalRef = inject(MatDialogRef<CategoriaFormComponent>, { optional: true });
  private readonly modalData = inject<{ id?: number }>(MAT_DIALOG_DATA, { optional: true });
  private readonly alerts = inject(AppAlertService);
  private readonly contextoModal = this.tenant.contextoVerificado();
  readonly editorDescarte = crearEditorInstitucional('Categorias');
  confirmarCambioIdentidad(): Promise<boolean> {
    return confirmarCambioIdentidadEditor(this.editorDescarte,()=>!this.saving()&&!this.preparando()&&this.isEdit(),()=>JSON.stringify([this.categoriaId,this.form.getRawValue(),this.version,this.galeriaModificada,this.imagenes().map(x=>[x.id,x.url])]),()=>this.hayCambios());
  }
  async cancelarModal(): Promise<void> {
    if (this.saving() || this.preparando() || this.editorDescarte.pendiente()) return;
    const snapshot = () => JSON.stringify([this.categoriaId,this.isEdit(),this.form.getRawValue(),this.version,this.galeriaModificada,this.imagenes().map(x=>[x.id,x.url])]);
    const previo = snapshot();
    const accion = this.isEdit() ? 'Editar' : 'Crear';
    if (!this.editorDescarte.ref && !this.editorDescarte.valido(accion)) {
      void this.router.navigate(['/categorias']); return;
    }
    await this.editorDescarte.descartar(accion,
      () => !(this.saving() || this.preparando()) && snapshot() === previo, () => this.router.navigate(['/categorias']),()=>this.hayCambios());
  }
  private readonly destroyRef = inject(DestroyRef);
  private empresaId: number | null = null;
  private destruido = false;
  readonly isEdit = signal(false);
  readonly saving = signal(false);
  readonly loading = signal(false);
  readonly preparando = signal(false);
  readonly detalleFallido = signal(false);
  readonly galeriaFallida = signal(false);
  readonly galeriaCargando = signal(false);
  readonly galeriaDisponible = signal(false);
  readonly errorMessage = signal<string | null>(null);
  readonly errorGaleria = signal<string | null>(null);
  readonly imagenes = signal<ImagenCategoriaPreview[]>([]);
  readonly maxImagenes = 5;
  readonly maxMbPorFoto = MAX_MB_FOTO_CATEGORIA;
  private categoriaId: number | null = null;
  private activa = true;
  private version = '';
  private galeriaModificada = false;

  form = this.fb.group({
    nombre: ['', [Validators.required, Validators.pattern(/\S/)]],
    descripcion: ['']
  });

  private datosIniciales = JSON.stringify(this.form.getRawValue());
  private fotosIniciales = '[]';
  hayCambios(): boolean {
    return this.datosIniciales !== JSON.stringify(this.form.getRawValue()) ||
      this.fotosIniciales !== JSON.stringify(this.imagenes().map(x=>[x.id,x.url]));
  }

  constructor(
    private categoriaService: CategoriaService,
    private route: ActivatedRoute,
    private router: Router
  ) {
    if (this.modalRef) effect(() => { if (!this.contextoModal || this.tenant.contextoVerificado() !== this.contextoModal) this.modalRef?.close(false); });
  }

  ngOnInit(): void {
    if (this.modalRef && (!this.contextoModal || !this.permisos.puede('Categorias', this.modalData?.id ? 'Editar' : 'Crear'))) { this.modalRef.close(false); return; }
    this.empresaId = this.tenant.empresaIdVerificada();
    const idParam = this.modalRef ? this.modalData?.id : this.route.snapshot.paramMap.get('id');
    if (!idParam) {
      this.galeriaDisponible.set(this.permisos.puede('Categorias', 'Editar'));
      return;
    }
    this.isEdit.set(true);
    this.categoriaId = Number(idParam);
    this.recargarDetalle();
  }

  recargarDetalle(): void {
    if (!this.isEdit() || this.loading() || this.saving() || this.destruido ||
        !this.contextoValido() || !this.permisos.puede('Categorias', 'Editar')) return;
    this.form.disable();
    this.detalleFallido.set(false);
    this.galeriaDisponible.set(false);
    this.galeriaFallida.set(false);
    this.errorMessage.set(null);
    this.errorGaleria.set(null);
    const id = this.categoriaId;
    if (id === null || !Number.isSafeInteger(id) || id <= 0) {
      this.errorMessage.set('No pudimos cargar la categoría. La identidad del registro no es válida.');
      return;
    }
    this.loading.set(true);
    const permiteGaleria = this.permisos.puede('Categorias', 'Editar');
    const galeria$ = permiteGaleria
      ? this.categoriaService.obtenerGaleria(id).pipe(catchError(() => of(null)))
      : of(null);
    const fail = () => {
      this.loading.set(false);
      this.galeriaDisponible.set(false);
      this.detalleFallido.set(true);
      this.errorMessage.set('No pudimos cargar la categoría. Reintenta la carga del registro.');
      this.form.disable();
    };
    forkJoin({ categoria: this.categoriaService.getById(id), galeria: galeria$ })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: ({ categoria, galeria }) => {
          if (!this.contextoValido() || this.categoriaId !== id || !this.permisos.puede('Categorias', 'Editar')) {
            this.loading.set(false);
            return;
          }
          if (categoria?.success !== true || categoria.data?.id !== id || typeof categoria.data?.nombre !== 'string' ||
              !categoria.data.nombre.trim() || typeof categoria.data.activa !== 'boolean' ||
              (categoria.data.descripcion != null && typeof categoria.data.descripcion !== 'string')) {
            fail();
            return;
          }
          this.activa = categoria.data.activa;
          this.form.patchValue({ nombre: categoria.data.nombre, descripcion: categoria.data.descripcion ?? '' });
          this.datosIniciales = JSON.stringify(this.form.getRawValue());
          this.form.enable();
          if (permiteGaleria) this.aplicarGaleria(galeria);
          this.loading.set(false);
        },
        error: fail
      });
  }

  private aplicarGaleria(res: ApiResponse<CategoriaGaleria> | null): void {
    const datos = res?.data;
    const imagenes = datos?.imagenes;
    if (res?.success !== true || typeof datos?.version !== 'string' || !Array.isArray(imagenes) ||
        imagenes.length > this.maxImagenes || (imagenes.length > 0 && !datos.version.trim()) ||
        imagenes.some(imagen => !imagen || typeof imagen.id !== 'string' || !imagen.id.trim() ||
          typeof imagen.url !== 'string' || !imagen.url.trim()) ||
        new Set(imagenes.map(imagen => imagen.id)).size !== imagenes.length) {
      this.galeriaDisponible.set(false);
      this.galeriaFallida.set(true);
      this.errorGaleria.set('No pudimos cargar la galería. Puedes reintentar o guardar los datos sin modificar las fotografías.');
      return;
    }
    this.version = datos.version;
    this.imagenes.set(imagenes.map(imagen => ({ id: imagen.id, url: imagen.url })));
    this.fotosIniciales = JSON.stringify(this.imagenes().map(x=>[x.id,x.url]));
    this.galeriaDisponible.set(true);
    this.galeriaFallida.set(false);
    this.errorGaleria.set(null);
  }

  recargarGaleria(): void {
    const id = this.categoriaId;
    if (id === null || !this.galeriaFallida() || this.galeriaCargando() || this.loading() ||
        this.saving() || this.preparando() || this.galeriaModificada || this.form.disabled ||
        this.destruido || !this.contextoValido() || !this.permisos.puede('Categorias', 'Editar')) return;
    this.galeriaCargando.set(true);
    this.errorGaleria.set(null);
    this.categoriaService.obtenerGaleria(id).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: res => {
        this.galeriaCargando.set(false);
        if (this.contextoValido() && this.categoriaId === id && this.permisos.puede('Categorias', 'Editar')) this.aplicarGaleria(res);
      },
      error: () => {
        this.galeriaCargando.set(false);
        if (this.contextoValido()) this.aplicarGaleria(null);
      }
    });
  }

  private contextoValido(): boolean {
    if (!this.empresaId || !this.contextoModal || this.tenant.contextoVerificado() !== this.contextoModal ||
        this.tenant.empresaIdVerificada() !== this.empresaId) {
      this.errorMessage.set('La empresa activa cambió. Vuelve a abrir el formulario.');
      return false;
    }
    return true;
  }

  async seleccionarImagenes(event: Event): Promise<void> {
    const input = event.target as HTMLInputElement;
    const archivos = Array.from(input.files ?? []);
    input.value = '';
    if (!archivos.length || this.destruido || this.loading() || this.saving() || this.preparando() || !this.galeriaDisponible() || !this.contextoValido()) return;
    if (this.imagenes().length + archivos.length > this.maxImagenes) {
      this.errorGaleria.set('Puedes guardar hasta cinco imágenes por categoría.');
      return;
    }
    this.errorGaleria.set(null);
    this.preparando.set(true);
    const nuevas: ImagenCategoriaPreview[] = [];
    try {
      for (const archivo of archivos) {
        if (!esFotoCategoriaValida(archivo)) {
          throw new Error(`Selecciona imágenes JPG, PNG o WebP de hasta ${this.maxMbPorFoto} MB cada una.`);
        }
        const optimizada = await this.optimizar(archivo);
        if (this.destruido) return;
        nuevas.push({ archivo: optimizada, url: URL.createObjectURL(optimizada) });
      }
      if (this.destruido || this.loading() || !this.galeriaDisponible() || !this.contextoValido()) return;
      this.imagenes.update(actuales => [...actuales, ...nuevas]);
      this.galeriaModificada = true;
      nuevas.length = 0;
    } catch (error) {
      this.errorGaleria.set(error instanceof Error ? error.message : 'No pudimos preparar las imágenes.');
    } finally {
      nuevas.forEach(imagen => URL.revokeObjectURL(imagen.url));
      this.preparando.set(false);
    }
  }

  private async optimizar(archivo: File): Promise<File> {
    const limite = MAX_BYTES_FOTO_OPTIMIZADA_CATEGORIA;
    if (archivo.size <= limite) return archivo;
    const bitmap = await createImageBitmap(archivo);
    try {
      const escala = Math.min(1, 800 / Math.max(bitmap.width, bitmap.height));
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(bitmap.width * escala));
      canvas.height = Math.max(1, Math.round(bitmap.height * escala));
      const contexto = canvas.getContext('2d');
      if (!contexto) throw new Error('No pudimos preparar la imagen.');
      contexto.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      const blob = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, 'image/webp', .82));
      if (!blob || blob.type !== 'image/webp' || blob.size > limite) {
        throw new Error('No pudimos optimizar la imagen. Selecciona una fotografía más pequeña.');
      }
      return new File([blob], archivo.name.replace(/\.[^.]+$/, '') + '.webp', { type: 'image/webp' });
    } finally {
      bitmap.close();
    }
  }

  portada(indice: number): void {
    if (this.saving() || this.preparando() || indice <= 0 || indice >= this.imagenes().length) return;
    const imagenes = [...this.imagenes()];
    imagenes.unshift(imagenes.splice(indice, 1)[0]);
    this.imagenes.set(imagenes);
    this.galeriaModificada = true;
    this.errorGaleria.set(null);
  }

  quitar(indice: number): void {
    if (this.saving() || this.preparando() || indice < 0 || indice >= this.imagenes().length) return;
    const imagenes = [...this.imagenes()];
    const imagen = imagenes.splice(indice, 1)[0];
    if (imagen.archivo) URL.revokeObjectURL(imagen.url);
    this.imagenes.set(imagenes);
    this.galeriaModificada = true;
    this.errorGaleria.set(null);
  }

  async submit(): Promise<void> {
    if(this.isEdit()&&!this.hayCambios())return;
    if (this.editorDescarte.pendiente()) return;
    if (this.form.invalid || this.form.disabled || this.loading() || this.galeriaCargando() || this.saving() || this.preparando() || !this.contextoValido()) return;
    this.saving.set(true);
    const contexto = this.tenant.contextoVerificado();
    // Capturar la selección ya hidratada antes de la confirmación y conservarla
    // durante la escritura de la categoría y de sus imágenes.
    const seleccion = [...this.imagenes()];
    const galeriaModificada = this.galeriaModificada;
    const version = this.version;
    const expectedId = this.isEdit() ? this.categoriaId : null;
    const value = { nombre: this.form.value.nombre!, descripcion: this.form.value.descripcion || undefined, activa: this.activa };
    const confirmado = await this.alerts.confirmar({ titulo: this.isEdit() ? 'Confirmar actualización' : 'Confirmar creación', mensaje: '¿Deseas guardar los datos y fotografías de la categoría?', confirmarTexto: 'Guardar' }).catch(() => false);
    if (!confirmado || this.destruido || !contexto || contexto !== this.tenant.contextoVerificado() || !this.contextoValido() || !this.permisos.puede('Categorias', this.isEdit() ? 'Editar' : 'Crear')) { this.saving.set(false); return; }
    this.errorMessage.set(null);
    this.errorGaleria.set(null);
    if (value.nombre !== this.form.value.nombre || value.descripcion !== (this.form.value.descripcion || undefined) ||
        value.activa !== this.activa || expectedId !== (this.isEdit() ? this.categoriaId : null)) {
      this.saving.set(false);
      this.errorMessage.set('Los datos cambiaron durante la confirmación. Confirma nuevamente.');
      return;
    }
    const request$ = expectedId !== null
      ? this.categoriaService.update(expectedId, value)
      : this.categoriaService.create(value);
    let datosGuardados = false;
    request$.pipe(
      tap(res => {
        const saved = res?.data;
        if (res?.success !== true || !saved || !Number.isSafeInteger(saved.id) || saved.id <= 0 ||
            (expectedId !== null && saved.id !== expectedId)) {
          throw new Error('No se confirmó el guardado del registro. Verifica los datos antes de reintentar.');
        }
        if (!this.contextoValido()) throw new Error('La empresa activa cambió.');
        this.categoriaId = saved.id;
        this.isEdit.set(true);
        datosGuardados = true;
      }),
      switchMap(() => {
        if (!this.contextoValido()) return throwError(() => new Error('La empresa activa cambió.'));
        if (!galeriaModificada) return of(null);
        if (!this.galeriaDisponible() || !this.permisos.puede('Categorias', 'Editar') || this.version !== version ||
            this.imagenes().length !== seleccion.length || this.imagenes().some((imagen, i) => imagen !== seleccion[i])) {
          return throwError(() => new Error('La galería cambió. Vuelve a abrir la categoría antes de guardar.'));
        }
        const archivos: File[] = [];
        const orden = seleccion.map(imagen => imagen.archivo
          ? 'n:' + (archivos.push(imagen.archivo) - 1)
          : 'e:' + imagen.id);
        return this.categoriaService.guardarGaleria(this.categoriaId!, version, orden, archivos).pipe(
          tap(res => {
            const guardadas = res.data?.imagenes;
            if (!res.success || !res.data?.version || !Array.isArray(guardadas) || guardadas.length !== seleccion.length ||
                guardadas.some((imagen, i) => !imagen.id || !imagen.url || (seleccion[i].id && imagen.id !== seleccion[i].id))) {
              throw new Error('No se confirmó la galería completa. Recarga la categoría para verificar las fotografías.');
            }
          })
        );
      }),
      takeUntilDestroyed(this.destroyRef)
    ).subscribe({
      next: () => {
        this.saving.set(false);
        if (this.modalRef) this.modalRef.close(true);
        else void this.router.navigate(['/categorias']);
      },
      error: err => {
        this.saving.set(false);
        const mensaje = err.error?.message ?? err.message ?? 'Intenta nuevamente.';
        this.errorMessage.set(datosGuardados
          ? 'Los datos de la categoría se guardaron; las imágenes siguen pendientes. ' + mensaje
          : 'No se pudo guardar la categoría. ' + mensaje);
      }
    });
  }

  ngOnDestroy(): void {
    this.destruido = true;
    this.imagenes().forEach(imagen => { if (imagen.archivo) URL.revokeObjectURL(imagen.url); });
  }
}
