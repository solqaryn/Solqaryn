namespace Solqaryn.Application.Interfaces;

/// <summary>Serializa devoluciones diferentes que comparten un documento de origen.
/// Se invoca al inicio de la transacción, antes de hidratar documentos o leer acumulados.</summary>
public interface IDevolucionProveedorBloqueoOrigen
{
    Task BloquearAsync(int empresaId, int facturaId, int recepcionId, int ordenId, int proveedorId);
}
