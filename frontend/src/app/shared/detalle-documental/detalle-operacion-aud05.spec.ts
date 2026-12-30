import { documentoCompraValido, documentosCompraValidos } from './detalle-operacion';
import { CompraDocumento } from '../../core/models/compra.model';

describe('AUD05: estado durable de comprobante de proveedor', () => {
  const base: CompraDocumento = {
    id: 1, compraId: 3, nombreOriginal: 'qa.pdf', contentType: 'application/pdf',
    sizeBytes: 12, esImagen: false, fechaCreacion: '2026-12-29T20:00:00Z'
  };
  const token='cf2071d220de489b9a9b239d7e816d02';
  it('preserva respuesta histórica y confirma nueva carga sin token', () => {
    expect(documentoCompraValido(base,3)).toBe(true);
    expect(documentoCompraValido({...base,cargaPendiente:false, retiroPendiente:false,operacionCarga:null},3)).toBe(true);
    expect(documentoCompraValido({...base,operacionCarga:token},3)).toBe(false);
  });
  it('exige operación válida sólo para carga recuperable', () => {
    expect(documentoCompraValido({...base,cargaPendiente:true,operacionCarga:token},3)).toBe(true);
    expect(documentoCompraValido({...base,cargaPendiente:true},3)).toBe(false);
    expect(documentoCompraValido({...base,cargaPendiente:true,operacionCarga:'otro'},3)).toBe(false);
    expect(documentoCompraValido({...base,cargaPendiente:true,operacionCarga:token,retiroPendiente:true},3)).toBe(false);
  });
  it('retiro pendiente no es carga ni acepta operación y nunca cruza compra', () => {
    expect(documentoCompraValido({...base,retiroPendiente:true},3)).toBe(true);
    expect(documentoCompraValido({...base,retiroPendiente:true,operacionCarga:token},3)).toBe(false);
    expect(documentoCompraValido({...base,retiroPendiente:true},4)).toBe(false);
    expect(documentosCompraValidos([base,{...base,retiroPendiente:true}],3)).toBe(false);
  });
});
