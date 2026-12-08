import { DestroyRef, inject } from '@angular/core';
import { TenantContextService } from '../../core/auth/tenant-context.service';
import { PermisosRuntimeService } from '../../core/auth/permisos-runtime.service';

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
