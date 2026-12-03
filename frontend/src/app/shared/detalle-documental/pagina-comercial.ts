import type { ApiResponse, PagedResult } from '../../core/models/api-response.model';

export function idComercial(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value > 0 && value <= 2147483647;
}

/** Validate the exact requested page, not merely a successful HTTP envelope. */
export function paginaComercial<T extends { id: number }>(
  response: ApiResponse<PagedResult<T>> | null | undefined,
  page: number,
  pageSize: number,
  rowMatches: (row: T) => boolean
): PagedResult<T> | null {
  const value = response?.data;
  if (response?.success !== true || !value || !Array.isArray(value.items) ||
      value.page !== page || value.pageSize !== pageSize ||
      !Number.isSafeInteger(value.totalCount) || value.totalCount < 0 ||
      value.totalPages !== Math.ceil(value.totalCount / pageSize) ||
      value.items.length !== Math.max(0, Math.min(pageSize, value.totalCount - (page - 1) * pageSize)) ||
      !value.items.every(row => !!row && idComercial(row.id) && rowMatches(row)) ||
      new Set(value.items.map(row => row.id)).size !== value.items.length) return null;
  return value;
}

export function puedeCambiarPagina(page: number, size: number, total: number): boolean {
  return Number.isSafeInteger(page) && page >= 1 && page <= Math.ceil(total / size);
}
