import { MatTooltipModule } from '@angular/material/tooltip';
import { ChangeDetectionStrategy, Component, DestroyRef, OnDestroy, OnInit, computed, effect, inject, input, signal, untracked } from '@angular/core';
import { GaleriaLecturaComponent } from '../../shared/galeria-lectura/galeria-lectura.component';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { firstValueFrom, forkJoin, Subject, takeUntil } from 'rxjs';
import { PermisosRuntimeService } from '../../core/auth/permisos-runtime.service';
import { TenantContextService } from '../../core/auth/tenant-context.service';
import { ApiResponse } from '../../core/models/api-response.model';
import { RegistroGaleria, RegistroGaleriaService, TipoRegistroGaleria, MODULOS_REGISTRO_GALERIA, tipoRegistroGaleriaValido } from '../../services/registro-galeria.service';
import { crearAccionesInstitucionales } from '../../shared/modal-institucional/acciones-institucionales';

export const MAX_FOTOS_REGISTRO = 5;
export const MAX_ORIGINAL_REGISTRO = 15 * 1024 * 1024;
export const MAX_OPTIMIZADA_REGISTRO = 750 * 1024;
const MAX_DESCARGA = 4 * 1024 * 1024;
const ID = /^[a-f0-9]{32}$/;
const MIME = new Set(['image/jpeg', 'image/png', 'image/webp']);

interface Foto {
  id?: string;
  url: string;
  archivo?: File;
}

export function fotoRegistroValida(archivo: File): boolean {
  const extensiones: Record<string, RegExp> = {
    'image/jpeg': /\.jpe?g$/i, 'image/png': /\.png$/i, 'image/webp': /\.webp$/i
  };
  return archivo.size > 0 && archivo.size <= MAX_ORIGINAL_REGISTRO &&
    MIME.has(archivo.type) && !!extensiones[archivo.type]?.test(archivo.name);
}

export function estadoRegistroValido(res: ApiResponse<RegistroGaleria>): boolean {
  const g = res?.data;
  return !!res?.success && !!g && typeof g.version === 'string' &&
    (g.version === '' || ID.test(g.version)) &&
    Array.isArray(g.imagenes) && g.imagenes.length <= MAX_FOTOS_REGISTRO &&
    Number.isInteger(g.retirosPendientes) && g.retirosPendientes >= 0 && g.retirosPendientes <= 50 &&
    (!!g.version || (g.imagenes.length === 0 && g.retirosPendientes === 0)) &&
    g.imagenes.every((f, i) => !!f && typeof f.id === 'string' && ID.test(f.id) && f.portada === (i === 0)) &&
    new Set(g.imagenes.map(f => f.id)).size === g.imagenes.length;
}

@Component({
  selector: 'app-registro-galeria',
  standalone: true,
  imports: [MatTooltipModule, MatButtonModule, MatIconModule, GaleriaLecturaComponent],
  templateUrl: './registro-galeria.component.html',
  styleUrl: './registro-galeria.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class RegistroGaleriaComponent implements OnInit, OnDestroy {
  readonly tipo = input.required<TipoRegistroGaleria>();
  readonly registroId = input.required<number>();
  private readonly identidad = signal<{ tipo: TipoRegistroGaleria; id: number; empresa: number } | null>(null);
  readonly empresaId = input.required<number>();
  readonly bloqueada = input(false);
  readonly soloLectura = input(false);
  private readonly api = inject(RegistroGaleriaService);
  private readonly tenant = inject(TenantContextService);
  private readonly permisos = inject(PermisosRuntimeService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly acciones = {
    almacenes: crearAccionesInstitucionales('Almacenes'),
    'ubicaciones-almacen': crearAccionesInstitucionales('UbicacionesAlmacen'),
    proveedores: crearAccionesInstitucionales('Proveedores'),
    cajas: crearAccionesInstitucionales('Caja'),
    'activos-fijos': crearAccionesInstitucionales('ActivosFijos')
  };
  private readonly contexto = this.tenant.contextoVerificado();
  private readonly cancelar = new Subject<void>();
  private generacion = 0;
  private version = '';
  private reintentandoRetirada = false;
  private destruida = false;
  readonly fotos = signal<Foto[]>([]);
  readonly disponible = signal(false);
  readonly cargando = signal(false);
  readonly preparando = signal(false);
  readonly guardando = signal(false);
  readonly modificada = signal(false);
  readonly retiros = signal(0);
  readonly error = signal<string | null>(null);
  readonly mensaje = signal<string | null>(null);
  readonly maxFotos = MAX_FOTOS_REGISTRO;
  readonly ocupada = computed(() => this.cargando() || this.preparando() || this.guardando());
  readonly titulo = computed(() => ({
    almacenes: 'Galería de almacén',
    'ubicaciones-almacen': 'Galería de ubicación',
    proveedores: 'Galería de proveedor',
    cajas: 'Galería de caja y terminal',
    'activos-fijos': 'Galería privada del activo'
  } as const)[this.tipo()] ?? 'Galería privada');
  readonly puedeVer = computed(() => {
    const clave = this.identidad();
    return !!clave && !!this.contexto && !this.destroyRef.destroyed &&
      clave.tipo === this.tipo() && clave.id === this.registroId() && clave.empresa === this.empresaId() &&
      this.contexto === this.tenant.contextoVerificado() && this.contexto.empresaId === clave.empresa &&
      this.permisos.puede(MODULOS_REGISTRO_GALERIA[clave.tipo], 'Ver');
  });
  readonly accionEdicion = computed(() => this.tipo() === 'cajas' ? 'Actualizar' as const : 'Editar' as const);
  readonly permisoEdicion = computed(() => this.puedeVer() && this.permisos.puede(MODULOS_REGISTRO_GALERIA[this.tipo()], this.accionEdicion()));
  readonly puedeEditar = computed(() => !this.soloLectura() && this.permisoEdicion());
  readonly puedeReintentarRetirada = computed(() => (this.tipo() === 'cajas' || this.tipo() === 'activos-fijos') && this.soloLectura() && this.permisoEdicion() && !this.modificada() && this.retiros() > 0 && this.disponible() && !this.ocupada() && !this.bloqueada());
  readonly editable = computed(() => this.puedeEditar() && this.disponible() && !this.ocupada() && !this.bloqueada());

  constructor() {
    effect(() => {
      if (!this.puedeVer() || !this.permisoEdicion() || !this.puedeEditar()) {
        untracked(() => {
          if (!this.puedeVer()) this.invalidar();
          else if (this.modificada() || this.preparando() || (this.guardando() && (!this.reintentandoRetirada || !this.permisoEdicion()))) this.invalidar();
        });
      }
    });
  }

  ngOnInit(): void {
    if (tipoRegistroGaleriaValido(this.tipo()) && [this.registroId(), this.empresaId()].every(n => Number.isSafeInteger(n) && n > 0))
      this.identidad.set({ tipo: this.tipo(), id: this.registroId(), empresa: this.empresaId() });
    if (this.puedeVer()) void this.cargar();
  }
  ngOnDestroy(): void {
    this.destruida = true;
    this.invalidar();
    this.cancelar.complete();
  }

  private limpiarFotos(): void {
    for (const foto of this.fotos()) URL.revokeObjectURL(foto.url);
    this.fotos.set([]);
  }

  private invalidar(): void {
    this.generacion++;
    this.cancelar.next();
    this.limpiarFotos();
    this.version = '';
    this.disponible.set(false);
    this.modificada.set(false);
    this.retiros.set(0);
    this.cargando.set(false);
    this.preparando.set(false);
    this.guardando.set(false);
    this.error.set(null);
    this.mensaje.set(null);
  }

  private vigente(g: number): boolean {
    return !this.destruida && this.generacion === g && this.puedeVer();
  }

  private async hidratar(estado: RegistroGaleria, g: number): Promise<void> {
    const blobs = estado.imagenes.length ? await firstValueFrom(forkJoin(estado.imagenes.map(f =>
      this.api.imagen(this.tipo(), this.registroId(), this.empresaId(), f.id))).pipe(takeUntil(this.cancelar))) : [];
    if (!this.vigente(g)) return;
    if (blobs.some(b => !MIME.has(b.type) || b.size <= 0 || b.size > MAX_DESCARGA))
      throw new Error('No se pudieron verificar las fotografías.');
    const nuevas: Foto[] = [];
    try {
      for (let i = 0; i < blobs.length; i++) nuevas.push({ id: estado.imagenes[i].id, url: URL.createObjectURL(blobs[i]) });
    } catch (e) {
      for (const foto of nuevas) URL.revokeObjectURL(foto.url);
      throw e;
    }
    this.limpiarFotos();
    this.fotos.set(nuevas);
    this.version = estado.version;
    this.retiros.set(estado.retirosPendientes);
    this.modificada.set(false);
    this.disponible.set(true);
  }

  async cargar(): Promise<void> {
    if (!this.puedeVer() || this.ocupada() || this.bloqueada()) return;
    this.invalidar();
    const g = this.generacion;
    this.cargando.set(true);
    try {
      const res = await firstValueFrom(this.api.obtener(this.tipo(), this.registroId(), this.empresaId()).pipe(takeUntil(this.cancelar)));
      if (!this.vigente(g)) return;
      if (!estadoRegistroValido(res)) throw new Error('Estado de galería inválido.');
      await this.hidratar(res.data, g);
    } catch {
      if (this.vigente(g)) this.error.set(this.soloLectura()
        ? 'No se pudo cargar la galería. Puedes recargar las fotografías.'
        : 'No se pudo cargar la galería. Puedes guardar los datos del registro y reintentar las fotos después.');
    } finally {
      if (this.vigente(g)) this.cargando.set(false);
    }
  }

  async seleccionar(event: Event): Promise<void> {
    const entrada = event.target as HTMLInputElement;
    const archivos = Array.from(entrada.files ?? []);
    entrada.value = '';
    if (!this.editable() || archivos.length === 0) return;
    this.error.set(null);
    this.mensaje.set(null);
    if (this.fotos().length + archivos.length > MAX_FOTOS_REGISTRO) {
      this.error.set('Puedes guardar hasta cinco fotografías por registro.');
      return;
    }
    if (archivos.some(a => !fotoRegistroValida(a))) {
      this.error.set('Selecciona archivos JPG, PNG o WebP de hasta 15 MB por fotografía.');
      return;
    }
    const g = this.generacion;
    this.preparando.set(true);
    const nuevas: Foto[] = [];
    let transferidas = false;
    try {
      for (const archivo of archivos) {
        const optimizada = await this.optimizar(archivo);
        if (!this.vigente(g) || !this.puedeEditar() || this.bloqueada()) return;
        nuevas.push({ archivo: optimizada, url: URL.createObjectURL(optimizada) });
      }
      this.fotos.update(f => [...f, ...nuevas]);
      this.modificada.set(true);
      transferidas = true;
    } catch {
      if (this.vigente(g)) this.error.set('No se pudo preparar el lote. Selecciona fotografías válidas o de menor tamaño.');
    } finally {
      if (!transferidas) for (const foto of nuevas) URL.revokeObjectURL(foto.url);
      if (this.vigente(g)) this.preparando.set(false);
    }
  }

  private async optimizar(archivo: File): Promise<File> {
    const bitmap = await createImageBitmap(archivo);
    try {
      if (!bitmap.width || !bitmap.height || bitmap.width * bitmap.height > 40_000_000)
        throw new Error('Dimensiones fuera del límite.');
      const escala = Math.min(1, 800 / Math.max(bitmap.width, bitmap.height));
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(bitmap.width * escala));
      canvas.height = Math.max(1, Math.round(bitmap.height * escala));
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('No se pudo preparar la fotografía.');
      ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      for (const calidad of [.82, .65, .45]) {
        const blob = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, 'image/webp', calidad));
        if (blob?.type === 'image/webp' && blob.size > 0 && blob.size <= MAX_OPTIMIZADA_REGISTRO)
          return new File([blob], 'registro.webp', { type: 'image/webp' });
      }
      throw new Error('La fotografía optimizada supera el límite.');
    } finally { bitmap.close(); }
  }

  mover(desde: number, hasta: number): void {
    if (!this.editable() || desde === hasta || desde < 0 || hasta < 0 ||
        desde >= this.fotos().length || hasta >= this.fotos().length) return;
    const fotos = [...this.fotos()];
    fotos.splice(hasta, 0, fotos.splice(desde, 1)[0]);
    this.fotos.set(fotos);
    this.modificada.set(true);
    this.mensaje.set(null);
  }

  quitar(i: number): void {
    if (!this.editable() || i < 0 || i >= this.fotos().length) return;
    const fotos = [...this.fotos()];
    URL.revokeObjectURL(fotos.splice(i, 1)[0].url);
    this.fotos.set(fotos);
    this.modificada.set(true);
    this.mensaje.set(null);
  }

  async guardar(): Promise<void> {
    const reintento = this.puedeReintentarRetirada();
    if ((!this.editable() && !reintento) || (!this.modificada() && !this.retiros())) return;
    const g = this.generacion;
    this.reintentandoRetirada = reintento;
    this.guardando.set(true);
    this.error.set(null);
    this.mensaje.set(null);
    try {
      const confirmado = await this.acciones[this.tipo()].confirmar(this.accionEdicion(), {
        titulo: reintento ? 'Reintentar retirada' : 'Guardar fotografías', mensaje: reintento ? 'Se reintentará únicamente el retiro pendiente, sin cambiar la galería.' : 'Se guardará el orden y se retirarán las fotografías que hayas quitado.',
        confirmarTexto: 'Confirmar fotos'
      });
      if (!confirmado || !this.vigente(g) || (!this.puedeEditar() && !(reintento && this.permisoEdicion() && !this.modificada())) || this.bloqueada()) return;
      const fotos = [...this.fotos()];
      const archivos: File[] = [];
      const orden = fotos.map(f => f.id ? 'e:' + f.id : 'n:' + (archivos.push(f.archivo!) - 1));
      const res = await firstValueFrom(this.api.guardar(this.tipo(), this.registroId(), this.empresaId(),
        this.version, orden, archivos).pipe(takeUntil(this.cancelar)));
      if (!this.vigente(g)) return;
      if (!estadoRegistroValido(res) || res.data.imagenes.length !== fotos.length ||
          fotos.some((foto, i) => foto.id && foto.id !== res.data.imagenes[i].id))
        throw new Error('No se confirmó la galería completa.');
      await this.hidratar(res.data, g);
      if (this.vigente(g)) this.mensaje.set(this.retiros()
        ? 'Galería guardada. Hay retiradas físicas pendientes; puedes reintentarlas.'
        : 'Galería guardada.');
    } catch {
      if (this.vigente(g)) {
        // Un resultado de escritura incierto exige una nueva lectura antes
        // de reintentar: nunca repetir automáticamente una carga.
        this.limpiarFotos();
        this.disponible.set(false);
        this.modificada.set(false);
        this.error.set('No se pudo confirmar la galería. Recarga las fotografías antes de volver a guardar.');
      }
    } finally { this.reintentandoRetirada = false; if (this.vigente(g)) this.guardando.set(false); }
  }
}
