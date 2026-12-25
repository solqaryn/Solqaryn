export interface CreateNotaCreditoCliente {
  facturaId: number;
  montoCredito: number;
  motivo: string;
  observaciones?: string | null;
}

export interface NotaCreditoCliente {
  id: number;
  estado?: 'Borrador' | 'Emitida' | 'Anulada';
  devolucionClienteId?: number | null;
  importeEmitido?: number | null;
  importeAplicado?: number;
  saldoAFavor?: number;
  emitidaUtc?: string | null;
  anuladaUtc?: string | null;
  aplicaciones?: readonly AplicacionNotaCreditoCliente[];
  facturaId: number;
  ventaId: number;
  moneda: string;
  montoCredito: number;
  motivo: string;
  observaciones?: string | null;
  fechaCreacion: string;
  fechaActualizacion: string;
  creadoPorUsuarioId?: number | null;
  creadoPorNombreUsuario?: string | null;
}

export interface AplicacionNotaCreditoCliente {
  id: number;
  facturaId: number;
  importe: number;
  aplicadaUtc: string;
  revertidaUtc?: string | null;
  motivoReversion?: string | null;
  claveOperacion?: string | null;
}
