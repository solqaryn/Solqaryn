import type { AbstractControl, ValidationErrors } from '@angular/forms';

/** Un campo vacío expresa alcance global; un campo inválido nunca lo expresa. */
export function parseIdsAlcance(texto: unknown): number[] | null {
  if (texto == null) return [];
  if (typeof texto !== 'string') return null;
  if (!texto.trim()) return [];
  const ids: number[] = [];
  for (const fragmento of texto.split(',')) {
    const token = fragmento.trim();
    if (!/^\d+$/.test(token)) return null;
    const id = Number(token);
    if (!esIdAlcance(id)) return null;
    ids.push(id);
  }
  return [...new Set(ids)];
}

export function esIdAlcance(id: unknown): id is number {
  return typeof id === 'number' && Number.isSafeInteger(id) && id > 0 && id <= 2147483647;
}

export function idsRespuestaValidos(ids: unknown): ids is number[] {
  return Array.isArray(ids) && ids.every(esIdAlcance);
}

export function validarIdsAlcance(control: AbstractControl): ValidationErrors | null {
  return parseIdsAlcance(control.value) === null ? { idsInvalidos: true } : null;
}

export function guardadoComercialConfirmado(respuesta: unknown, idEsperado: number | null): boolean {
  if (!respuesta || typeof respuesta !== 'object') return false;
  const res = respuesta as { success?: unknown; data?: { id?: unknown } | null };
  return res.success === true && esIdAlcance(res.data?.id) &&
    (idEsperado === null || res.data.id === idEsperado);
}

/** Compara el contrato editable completo, no solamente el identificador. */
export function coincidenciaComercial(esperado: object, recibido: unknown): boolean {
  if (!recibido || typeof recibido !== 'object' || Array.isArray(recibido)) return false;
  const datos = recibido as Record<string, unknown>;
  return Object.entries(esperado).every(([clave, valor]) => {
    const actual = datos[clave];
    if (Array.isArray(valor)) {
      if (!Array.isArray(actual) || actual.length !== valor.length ||
          new Set(actual).size !== actual.length || new Set(valor).size !== valor.length) return false;
      return valor.every(x => actual.includes(x));
    }
    if (clave === 'fechaInicio' || clave === 'fechaFin') {
      return valor == null ? actual == null : typeof actual === 'string' && actual.slice(0, 10) === valor;
    }
    return valor == null ? actual == null : actual === valor;
  });
}
