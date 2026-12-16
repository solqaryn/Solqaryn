export function idVenta(texto: string): number | null {
  const n = Number(texto);
  return /^[1-9]\d{0,9}$/.test(texto) && Number.isSafeInteger(n) && n <= 2147483647 ? n : null;
}

export function ventaGuardada(
  r: { success: boolean; data?: { id: number; estado: string } | null } | null | undefined,
  esperada: number | null
): number | null {
  const id = r?.data?.id;
  return r?.success === true && typeof id === 'number' && idVenta(String(id)) === id &&
    r.data?.estado === 'Borrador' && (esperada === null || id === esperada) ? id : null;
}

export class VentaCalculoVigente {
  private version = 0;
  private firma: string | null = null;

  iniciar(): number { this.invalidar(); return this.version; }
  invalidar(): void { this.version++; this.firma = null; }
  esActual(turno: number, solicitada: string, actual: string): boolean {
    return turno === this.version && solicitada === actual;
  }
  resolver(turno: number, solicitada: string, actual: string): boolean {
    if (!this.esActual(turno, solicitada, actual)) return false;
    this.firma = actual;
    return true;
  }
  coincide(actual: string): boolean { return this.firma === actual; }
}
