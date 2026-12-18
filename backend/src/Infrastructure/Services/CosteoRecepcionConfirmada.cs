using Solqaryn.Application.Exceptions;
using Solqaryn.Application.Interfaces;
using Solqaryn.Domain.Entities;
using Solqaryn.Domain.Enums;
using Solqaryn.Infrastructure.Persistence;
using Solqaryn.Infrastructure.Repositories;

namespace Solqaryn.Infrastructure.Services;

/// <summary>
/// Adaptador de confirmación; no registrar en el host antes de cubrir anulación,
/// el corte de política y todos los puntos de entrada del alcance.
/// </summary>
public sealed class CosteoRecepcionConfirmada(AppDbContext db) : ICosteoRecepcionConfirmada
{
    public async Task PrepararAsync()
    {
        var empresa = db.AuthorizedEmpresaId
            ?? throw new ForbiddenAccessException("La recepción requiere una empresa autorizada.");
        if (db.Database.CurrentTransaction is null)
            throw new InvalidOperationException("La valoración de la recepción requiere su transacción original.");
        if (await new PoliticaCosteoInventarioRepository(db).GetVigenteAsync(empresa, tracking: true) is null)
            throw new BusinessRuleException("La empresa no tiene una política de costeo configurada.");
    }

    public async Task RevertirEntradaAsync(MovimientoInventario movimiento, string correlacionOriginal)
    {
        ArgumentNullException.ThrowIfNull(movimiento);
        if (db.Database.CurrentTransaction is null || db.AuthorizedEmpresaId is not > 0 ||
            movimiento.Causa != CausaMovimientoInventario.AnulacionRecepcionCompra || movimiento.RecepcionCompraId is not > 0)
            throw new InvalidOperationException("La reversión exige la recepción autorizada y su transacción.");
        await db.SaveChangesAsync();
        await new CosteoSalidaMovimientoRepository(db).RegistrarAnulacionRecepcionAsync(movimiento.Id, correlacionOriginal);
    }

    public async Task ValorarEntradaAsync(MovimientoInventario movimiento, decimal costoRealDocumento)
    {
        ArgumentNullException.ThrowIfNull(movimiento);
        if (db.Database.CurrentTransaction is null || db.AuthorizedEmpresaId is not > 0 ||
            movimiento.Causa != CausaMovimientoInventario.RecepcionCompra || movimiento.RecepcionCompraId is not > 0)
            throw new InvalidOperationException("El costo sólo se registra para la recepción autorizada dentro de su transacción.");
        await db.SaveChangesAsync();
        await new CosteoSalidaMovimientoRepository(db).RegistrarEntradaRecepcionAsync(movimiento.Id, costoRealDocumento);
    }
}
