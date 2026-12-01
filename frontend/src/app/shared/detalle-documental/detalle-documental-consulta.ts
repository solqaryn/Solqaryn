import { signal } from '@angular/core';
import type { DestroyRef } from '@angular/core';
import type { Observable, Subscription } from 'rxjs';
import type { ApiResponse } from '../../core/models/api-response.model';

export function idDetalleDocumental(raw: string | null): number | null {
  if (raw === null || !/^\d+$/.test(raw)) return null;
  const id = Number(raw);
  return Number.isSafeInteger(id) && id > 0 && id <= 2147483647 ? id : null;
}

interface MensajesDetalle {
  invalido: string;
  noDisponible: string;
  error: string;
}

/** Lectura cancelable para detalles documentales con identificador entero. */
export class DetalleDocumentalConsulta<T extends { id: number }> {
  readonly registro = signal<T | null>(null);
  readonly cargando = signal(false);
  readonly error = signal('');
  readonly reintentable = signal(false);
  readonly ocupado = signal(false);
  private consulta?: Subscription;
  private id: number | null = null;
  private version = 0;
  private destruido = false;

  constructor(
    destroyRef: DestroyRef,
    private readonly leer: (id: number) => Observable<ApiResponse<T>>,
    private readonly validar: (registro: T) => boolean,
    private readonly mensajes: MensajesDetalle
  ) {
    destroyRef.onDestroy(() => {
      this.destruido = true;
      this.version++;
      this.consulta?.unsubscribe();
    });
  }

  cargar(raw: string | null): void {
    if (this.destruido) return;
    const version = ++this.version;
    this.consulta?.unsubscribe();
    this.registro.set(null);
    this.error.set('');
    this.ocupado.set(false);
    this.cargando.set(false);
    const id = idDetalleDocumental(raw);
    this.id = id;
    this.reintentable.set(id !== null);
    if (id === null) {
      this.error.set(this.mensajes.invalido);
      return;
    }
    this.cargando.set(true);
    this.consulta = this.leer(id).subscribe({
      next: respuesta => {
        if (!this.vigente(version)) return;
        const registro = this.validarRespuesta(respuesta, id);
        if (registro) this.registro.set(registro);
        else this.error.set(this.mensajes.error);
        this.cargando.set(false);
      },
      error: (error: unknown) => {
        if (!this.vigente(version)) return;
        const status = (error as { status?: number } | null)?.status;
        this.error.set(status === 403 || status === 404 ? this.mensajes.noDisponible : this.mensajes.error);
        this.cargando.set(false);
      },
      complete: () => {
        if (this.vigente(version) && this.cargando()) {
          this.error.set(this.mensajes.error);
          this.cargando.set(false);
        }
      }
    });
  }

  iniciarAccion(): number | null {
    if (this.destruido || this.cargando() || this.error() || this.ocupado() || !this.registro()) return null;
    this.ocupado.set(true);
    return this.version;
  }

  vigente(version: number): boolean {
    return !this.destruido && version === this.version;
  }

  terminarAccion(version: number): void {
    if (this.vigente(version)) this.ocupado.set(false);
  }

  aplicarAccion(version: number, respuesta: ApiResponse<T>): boolean {
    if (!this.vigente(version) || this.id === null) return false;
    const registro = this.validarRespuesta(respuesta, this.id);
    if (!registro) {
      this.resultadoIncierto(version);
      return false;
    }
    this.registro.set(registro);
    return true;
  }

  resultadoIncierto(version: number): void {
    if (!this.vigente(version)) return;
    this.registro.set(null);
    this.error.set('No fue posible verificar el resultado de la operación. Consulta el documento antes de volver a realizarla.');
  }

  private validarRespuesta(respuesta: ApiResponse<T>, id: number): T | null {
    const registro = respuesta?.data;
    return respuesta?.success === true && registro !== null && typeof registro === 'object' &&
      registro.id === id && this.validar(registro) ? registro : null;
  }
}
