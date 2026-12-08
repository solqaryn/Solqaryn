import type { Rol } from '../../core/models/rol.model';

export function idRolValido(id: unknown): id is number {
  return typeof id === 'number' && Number.isSafeInteger(id) && id > 0 && id <= 2147483647;
}

export function rolValido(valor: unknown): valor is Rol {
  if (!valor || typeof valor !== 'object' || Array.isArray(valor)) return false;
  const r = valor as Rol;
  return idRolValido(r.id) && typeof r.nombre === 'string' && !!r.nombre.trim() &&
    (r.descripcion == null || typeof r.descripcion === 'string') &&
    typeof r.esSistema === 'boolean' && typeof r.esAdministrador === 'boolean' && typeof r.activo === 'boolean' &&
    Number.isSafeInteger(r.cantidadUsuarios) && r.cantidadUsuarios >= 0 &&
    Number.isSafeInteger(r.cantidadPermisos) && r.cantidadPermisos >= 0;
}
