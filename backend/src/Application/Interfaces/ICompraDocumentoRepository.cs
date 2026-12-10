using Solqaryn.Domain.Entities;

namespace Solqaryn.Application.Interfaces;

public interface ICompraDocumentoRepository
{
    Task<List<CompraDocumento>> GetByCompraIdAsync(int compraId);
    Task<CompraDocumento?> GetByIdAsync(int compraId, int documentoId);
    Task<int> CountByCompraIdAsync(int compraId);
    Task AddAsync(CompraDocumento documento);
    // Confirma exclusivamente el retiro del mismo objeto persistido, despues del ACK remoto.
    // No debe reescribir el snapshot ni convertir una identidad cambiada en exito.
    Task<bool> ConfirmarRetiroAsync(StorageTenantContext tenant, CompraDocumento snapshot, DateTime fechaUtc) =>
        throw new NotSupportedException("El repositorio no implementa la confirmacion segura de retiro.");
    void Update(CompraDocumento documento);
    Task<bool> SaveChangesAsync();
}
