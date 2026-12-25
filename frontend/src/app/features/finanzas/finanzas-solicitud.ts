import type { TenantContextoVerificado } from '../../core/auth/tenant-context.service';

export type TipoSolicitudFinanciera = 'movimiento' | 'revision';

/** Conserva exclusivamente el UUID pendiente, nunca importes ni credenciales. */
export class FinanzasSolicitud {
  private static slot(ctx: TenantContextoVerificado, tipo: TipoSolicitudFinanciera): string {
    if (!Number.isSafeInteger(ctx.empresaId) || ctx.empresaId <= 0 ||
        !Number.isSafeInteger(ctx.usuarioId) || ctx.usuarioId <= 0)
      throw new Error('Contexto financiero inválido');
    return 'solqaryn_finanzas_solicitud:' + ctx.empresaId + ':' + ctx.usuarioId + ':' + tipo;
  }

  static existe(ctx: TenantContextoVerificado, tipo: TipoSolicitudFinanciera): boolean {
    return sessionStorage.getItem(this.slot(ctx,tipo)) !== null;
  }

  static obtener(ctx: TenantContextoVerificado, tipo: TipoSolicitudFinanciera): string {
    const slot = this.slot(ctx, tipo);
    const anterior = sessionStorage.getItem(slot);
    if (anterior !== null) {
      if (!/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(anterior))
        throw new Error('Clave pendiente inválida');
      return anterior;
    }
    const clave = globalThis.crypto.randomUUID();
    sessionStorage.setItem(slot, clave);
    if (sessionStorage.getItem(slot) !== clave) throw new Error('No se conservó la clave');
    return clave;
  }

  static confirmar(ctx: TenantContextoVerificado, tipo: TipoSolicitudFinanciera, clave: string): void {
    const slot = this.slot(ctx, tipo);
    if (sessionStorage.getItem(slot) !== clave) throw new Error('La clave pendiente cambió');
    sessionStorage.removeItem(slot);
    if (sessionStorage.getItem(slot) !== null) throw new Error('No se cerró la clave');
  }
}
