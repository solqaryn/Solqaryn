import { DestroyRef, inject } from '@angular/core';
import { TenantContextService } from '../../core/auth/tenant-context.service';
import { PermisosRuntimeService } from '../../core/auth/permisos-runtime.service';
import { defer, EMPTY, expand, map, reduce, type Observable } from 'rxjs';
import type { ApiResponse, PagedResult } from '../../core/models/api-response.model';
import { paginaCoherente } from '../../shared/validacion/pagina-coherente';

export function crearContextoListadoInventario(modulo: 'Inventario' | 'MovimientosInventario') {
  const tenant = inject(TenantContextService);
  const permisos = inject(PermisosRuntimeService);
  const destroyRef = inject(DestroyRef);
  const inicial = tenant.contextoVerificado();
  const vigente = (accion = 'Ver') => !destroyRef.destroyed && !!inicial &&
    inicial === tenant.contextoVerificado() && permisos.puede(modulo, 'Ver') &&
    (accion === 'Ver' || permisos.puede(modulo, accion));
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
      return solicitar(numero).pipe(map(respuesta => {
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
