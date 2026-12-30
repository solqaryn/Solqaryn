using Microsoft.AspNetCore.Http;
using Solqaryn.Domain.Entities;

namespace Solqaryn.Application.Interfaces;

/// Reuses the existing R2 storage without creating an independent queue or provider.
/// No storage operation may run before the reservation has committed.
public sealed record CompraDocumentoPreparado(string OperacionCarga, string Sha256,
    DocumentoAlmacenado Metadata, byte[] Bytes);

public interface ICompraDocumentoReservaStorage
{
    Task<CompraDocumentoPreparado> PrepararAsync(StorageTenantContext tenant,
        int compraId, string nombreOriginal, IFormFile archivo, string? operacionCarga, CancellationToken ct);
    Task SubirReservadoAsync(StorageTenantContext tenant, CompraDocumento reserva,
        CompraDocumentoPreparado preparado, CancellationToken ct);
}

/// Implemented by the existing purchase-document repository, using its own DB transaction.
public interface ICompraDocumentoReservaRepository
{
    Task<CompraDocumento> ReservarAsync(StorageTenantContext tenant, CompraDocumento candidato,
        Func<CancellationToken,Task> autorizar, CancellationToken ct);
    Task<CompraDocumento> ConfirmarAsync(StorageTenantContext tenant, CompraDocumento reserva,
        Func<CompraDocumento,CancellationToken,Task> subir, Func<CancellationToken,Task> autorizar, CancellationToken ct);
    Task<CompraDocumento?> IniciarRetiroAsync(StorageTenantContext tenant, int compraId, int documentoId,
        Func<CancellationToken,Task> autorizar, CancellationToken ct);
    Task TerminarRetiroAsync(StorageTenantContext tenant, CompraDocumento retiro,
        Func<CancellationToken,Task> autorizar, CancellationToken ct);
}
