import { DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { defaultIfEmpty, defer, finalize, type Observable, type Subscription } from 'rxjs';
import type { ApiResponse, PagedResult } from '../../core/models/api-response.model';
import { crearContextoListadoInventario } from '../inventario/contexto-listado-inventario';

/** Un único resultado vigente por vista, sin reutilizar respuestas de otro contexto. */
export function crearConsultaReporte<T>(
  modulo: 'Inventario' | 'MovimientosInventario' | 'Ventas' | 'Compras', accion: 'Ver' | 'ConsultarHistorial'
) {
  const contexto = crearContextoListadoInventario(modulo, accion === 'Ver');
  const destroy = inject(DestroyRef);
  const data = signal<T | null>(null);
  const loading = signal(false);
  const error = signal('');
  let pendiente: Subscription | null = null;
  const vigente = () => contexto.vigente(accion);
  function limpiar(): void {
    pendiente?.unsubscribe();
    pendiente = null;
    data.set(null);
    loading.set(false);
    error.set('');
  }
  function consultar(
    solicitar: () => Observable<ApiResponse<T>>, validar: (valor: T) => boolean, mensaje: string
  ): void {
    limpiar();
    if (!vigente()) return;
    loading.set(true);
    pendiente = defer(solicitar).pipe(
      defaultIfEmpty(null), takeUntilDestroyed(destroy), finalize(() => loading.set(false))
    ).subscribe({
      next: respuesta => {
        if (!vigente()) return;
        if (respuesta?.success !== true || respuesta.data == null || !validar(respuesta.data)) {
          error.set(mensaje); return;
        }
        data.set(respuesta.data);
      },
      error: () => { if (vigente()) error.set(mensaje); }
    });
  }
  return { vigente, data, loading, error, limpiar, consultar };
}

export const idReporteValido = (id: unknown): id is number =>
  typeof id === 'number' && Number.isSafeInteger(id) && id > 0 && id <= 2147483647;
export const idReporteOpcional = (id: unknown): boolean => id == null || idReporteValido(id);
export const numeroReporteValido = (valor: unknown): valor is number =>
  typeof valor === 'number' && Number.isFinite(valor);
export const fechaReporteValida = (valor: unknown): boolean =>
  typeof valor === 'string' && valor.trim().length > 0 && Number.isFinite(Date.parse(valor));

/** Respeta las páginas sin ID del contrato actual. La clave sólo se exige si es estable. */
export function paginaReporteValida<T>(
  pagina: PagedResult<T> | null | undefined, numero: number, tamano: number,
  validar: (fila: T) => boolean, clave?: (fila: T) => string | number
): boolean {
  if (!pagina || !Array.isArray(pagina.items) || !Number.isSafeInteger(numero) || numero < 1 ||
      !Number.isSafeInteger(tamano) || tamano < 1 || pagina.page !== numero ||
      pagina.pageSize !== tamano || !Number.isSafeInteger(pagina.totalCount) ||
      pagina.totalCount < 0 || pagina.totalPages !== Math.ceil(pagina.totalCount/tamano)) return false;
  const esperados = Math.max(0,Math.min(tamano,pagina.totalCount-(numero-1)*tamano));
  return pagina.items.length === esperados && pagina.items.every(fila => !!fila && validar(fila)) &&
    (!clave || new Set(pagina.items.map(clave)).size === pagina.items.length);
}
