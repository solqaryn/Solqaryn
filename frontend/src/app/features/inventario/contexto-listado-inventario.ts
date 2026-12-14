import { DestroyRef, inject } from '@angular/core';
import { TenantContextService } from '../../core/auth/tenant-context.service';
import { PermisosRuntimeService } from '../../core/auth/permisos-runtime.service';
import { defaultIfEmpty, defer, EMPTY, expand, map, reduce, type Observable } from 'rxjs';
import type { ApiResponse, PagedResult } from '../../core/models/api-response.model';
import { paginaCoherente } from '../../shared/validacion/pagina-coherente';
import type { AjusteInventario, EstadoAjusteInventario } from '../../core/models/ajuste-inventario.model';
import type { ExistenciaVariante } from '../../core/models/existencia-variante.model';

export function crearContextoListadoInventario(modulo: 'Inventario' | 'MovimientosInventario' | 'Ventas' | 'Compras', requiereLectura = true) {
  const tenant = inject(TenantContextService);
  const permisos = inject(PermisosRuntimeService);
  const destroyRef = inject(DestroyRef);
  const inicial = tenant.contextoVerificado();
  const vigente = (accion = 'Ver') => !destroyRef.destroyed && !!inicial &&
    inicial === tenant.contextoVerificado() && (!requiereLectura || permisos.puede(modulo, 'Ver')) &&
    permisos.puede(modulo, accion);
  return { vigente };
}

export function catalogoInventarioValido<T extends { id: number }>(
  items: T[] | null | undefined, validar: (item: T) => boolean
): items is T[] {
  return Array.isArray(items) && items.every(item => item && Number.isSafeInteger(item.id) && item.id > 0 && validar(item)) &&
    new Set(items.map(item => item.id)).size === items.length;
}

/** Una respuesta no puede sustituir la identidad ni el estado de un documento. */
export function documentoInventarioValido<T extends { id: number; numero: string; estado: string | number; detalles: { id: number }[] }>(
  documento: T | null | undefined, id: number, estados: readonly (string | number)[]
): documento is T {
  return !!documento && Number.isSafeInteger(id) && id > 0 && documento.id === id &&
    typeof documento.numero === 'string' && documento.numero.trim().length > 0 &&
    estados.includes(documento.estado) && catalogoInventarioValido(documento.detalles, () => true);
}

/** Carga secuencial y cancelable: no presenta un catálogo truncado o incoherente. */
export function catalogoPaginadoInventario<T extends { id: number }>(
  solicitar: (pagina: number) => Observable<ApiResponse<PagedResult<T>>>,
  tamano: number, vigente: () => boolean
): Observable<T[]> {
  return defer(() => {
    let total: number | undefined;
    const ids = new Set<number>();
    const cargar = (numero: number) => defer(() => {
      if (!vigente()) throw new Error('El contexto del catálogo cambió.');
      return solicitar(numero).pipe(defaultIfEmpty(null), map(respuesta => {
        if (!vigente() || respuesta?.success !== true || !paginaCoherente(respuesta.data, numero, tamano) ||
            (total !== undefined && respuesta.data.totalCount !== total)) throw new Error('Catálogo paginado incoherente.');
        total = respuesta.data.totalCount;
        for (const item of respuesta.data.items) {
          if (ids.has(item.id)) throw new Error('Registro duplicado entre páginas del catálogo.');
          ids.add(item.id);
        }
        return respuesta.data;
      }));
    });
    return cargar(1).pipe(
      expand(pagina => pagina.page < pagina.totalPages ? cargar(pagina.page + 1) : EMPTY, 1),
      reduce((items, pagina) => { items.push(...pagina.items); return items; }, [] as T[])
    );
  });
}

export function ajusteInventarioValido(ajuste: AjusteInventario | null | undefined, id: number,
  estados: readonly EstadoAjusteInventario[]): ajuste is AjusteInventario {
  return !!ajuste && Number.isSafeInteger(id) && id > 0 && ajuste.id === id &&
    typeof ajuste.numeroAjuste === 'string' && !!ajuste.numeroAjuste.trim() &&
    typeof ajuste.motivo === 'string' && Number.isFinite(Date.parse(ajuste.fechaAjuste)) &&
    estados.includes(ajuste.estado) && catalogoInventarioValido(ajuste.detalles, d =>
      Number.isSafeInteger(d.productoId) && d.productoId > 0 &&
      Number.isSafeInteger(d.cantidadObjetivo) && d.cantidadObjetivo >= 0);
}

export function existenciaInventarioValida(e: ExistenciaVariante | null | undefined, id: number): e is ExistenciaVariante {
  return !!e && Number.isSafeInteger(id) && id > 0 && e.id === id &&
    Number.isSafeInteger(e.productoVarianteId) && e.productoVarianteId > 0 &&
    Number.isSafeInteger(e.almacenId) && e.almacenId > 0 &&
    (e.ubicacionAlmacenId == null || (Number.isSafeInteger(e.ubicacionAlmacenId) && e.ubicacionAlmacenId > 0)) &&
    [e.stockFisico, e.stockReservado, e.stockTransito, e.stockMinimo, e.stockDisponible].every(x => Number.isSafeInteger(x) && x >= 0) &&
    e.stockReservado <= e.stockFisico && e.stockDisponible === e.stockFisico - e.stockReservado &&
    (e.stockMaximo == null || (Number.isSafeInteger(e.stockMaximo) && e.stockMaximo >= e.stockMinimo));
}
