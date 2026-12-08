import type { PagedResult } from '../../core/models/api-response.model';

/** A page cannot silently replace a different request or contain duplicated records. */
export function paginaCoherente<T extends { id: number }>(
  pagina: PagedResult<T> | null | undefined, numero: number, tamano: number
): pagina is PagedResult<T> {
  if (!pagina || !Array.isArray(pagina.items) || !Number.isSafeInteger(numero) || numero < 1 ||
      !Number.isSafeInteger(tamano) || tamano < 1 || pagina.page !== numero || pagina.pageSize !== tamano ||
      !Number.isSafeInteger(pagina.totalCount) || pagina.totalCount < 0 ||
      pagina.totalPages !== Math.ceil(pagina.totalCount / tamano)) return false;
  const esperados = Math.max(0, Math.min(tamano, pagina.totalCount - (numero - 1) * tamano));
  return pagina.items.length === esperados &&
    pagina.items.every(item => item && Number.isSafeInteger(item.id) && item.id > 0) &&
    new Set(pagina.items.map(item => item.id)).size === pagina.items.length;
}
