using Solqaryn.Domain.Entities;

namespace Solqaryn.Application.Interfaces;

// Historical SQL evidence only; never an authorization or a current provider status.
public enum CompraDocumentoEvidenciaSql
{
    SinEvidencia,
    IntencionRegistrada,
    ConfirmacionProveedorRegistrada,
    ConfirmacionLocalRegistrada,
    Inconsistente,
    CompensacionIntencionRegistrada,
    CompensacionProveedorConfirmada
}

public enum CompraDocumentoObservacionLocal
{
    NoConsultada,
    NoConcluyente,
    ReferenciaActivaCoincidente
}

// Historical SQL stage and separate point-in-time local observation.
// Neither exposes a locator or establishes authorization to mutate.
public sealed record CompraDocumentoEvidenciaCarga(
    CompraDocumentoEvidenciaSql Etapa, CompraDocumentoReservaCarga? Reserva,
    string? HuellaObjeto, int? DocumentoId,
    CompraDocumentoObservacionLocal Local = CompraDocumentoObservacionLocal.NoConsultada);

public interface ICompraDocumentoRepository
{
    Task<List<CompraDocumento>> GetByCompraIdAsync(int compraId);
    Task<CompraDocumento?> GetByIdAsync(int compraId, int documentoId);
    Task<int> CountByCompraIdAsync(int compraId);
    Task AddAsync(CompraDocumento documento);
    // Descarta exclusivamente la entidad nueva de esta carga antes de intentar INSERT.
    // Si no se puede acreditar el descarte, no se debe borrar el objeto remoto.
    void DescartarCargaPendiente(CompraDocumento documento) =>
        throw new NotSupportedException("El repositorio no implementa el descarte seguro de carga.");
    // Confirma exclusivamente el retiro del mismo objeto persistido, despues del ACK remoto.
    // No debe reescribir el snapshot ni convertir una identidad cambiada en exito.
    // registrarResultadoSql debe usar la misma unidad de escritura scoped y solo
    // persistir auditoria local, sin I/O externo; si falla, revertir el tombstone.
    Task<bool> ConfirmarRetiroAsync(StorageTenantContext tenant, CompraDocumento snapshot,
        DateTime fechaUtc, Func<Task> registrarResultadoSql) =>
        throw new NotSupportedException("El repositorio no implementa la confirmacion segura de retiro.");
    // Inserta el comprobante y confirma su auditoría estricta en la misma
    // transacción SQL scoped; no ejecutar I/O remoto dentro del callback.
    // Los rechazos tipados de capacidad/admisión sólo se emiten antes de INSERT;
    // nunca permitir que un fallo del callback autorice compensación remota.
    Task<bool> ConfirmarCargaAsync(Func<Task> registrarResultadoSql) =>
        throw new NotSupportedException("El repositorio no implementa la confirmacion atomica de carga.");
    // Read only, for the same authenticated actor and authorized purchase.
    // Absence of evidence cannot establish absence of the provider object.
    Task<CompraDocumentoEvidenciaSql> LeerEvidenciaOperacionAsync(
        StorageTenantContext tenant, int compraId, string operacionId, CancellationToken cancellationToken = default) =>
        throw new NotSupportedException("El repositorio no implementa la lectura segura de evidencia.");
    Task<CompraDocumentoEvidenciaCarga> LeerEvidenciaCargaOperacionAsync(
        StorageTenantContext tenant, int compraId, string operacionId, CancellationToken cancellationToken = default) =>
        throw new NotSupportedException("El repositorio no implementa la lectura de reserva durable.");
    void Update(CompraDocumento documento);
    Task<bool> SaveChangesAsync();
}
