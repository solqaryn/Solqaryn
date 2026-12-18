using Solqaryn.Application.Exceptions;
using Solqaryn.Application.Interfaces;
using Solqaryn.Domain.Entities;
using Solqaryn.Domain.Enums;
using Solqaryn.Infrastructure.Persistence;
using Solqaryn.Infrastructure.Repositories;

namespace Solqaryn.Infrastructure.Services;

public sealed class CosteoCompraConfirmada(AppDbContext db) : ICosteoCompraConfirmada
{
    public async Task PrepararAsync()
    {
        var empresa = db.AuthorizedEmpresaId ?? throw new ForbiddenAccessException("Se requiere empresa autorizada.");
        if (db.Database.CurrentTransaction is null) throw new InvalidOperationException("Se requiere la transacción de compra.");
        if (await new PoliticaCosteoInventarioRepository(db).GetVigenteAsync(empresa, tracking: true) is null)
            throw new BusinessRuleException("La compra no tiene una política de costeo vigente.");
    }

    public async Task RevertirEntradaAsync(MovimientoInventario movimiento, string correlacionOriginal)
    {
        if (db.Database.CurrentTransaction is null || db.AuthorizedEmpresaId is not > 0 ||
            movimiento.Causa != CausaMovimientoInventario.AnulacionCompra || movimiento.CompraId is not > 0)
            throw new InvalidOperationException("La reversión requiere la compra autorizada en su transacción original.");
        await db.SaveChangesAsync();
        await new CosteoSalidaMovimientoRepository(db).RegistrarAnulacionCompraAsync(movimiento.Id, correlacionOriginal);
    }

    public async Task ValorarEntradaAsync(MovimientoInventario movimiento)
    {
        if (db.Database.CurrentTransaction is null || db.AuthorizedEmpresaId is not > 0 ||
            movimiento.Causa != CausaMovimientoInventario.Compra || movimiento.CompraId is not > 0)
            throw new InvalidOperationException("La valoración requiere la compra autorizada en su transacción original.");
        var costoDocumento = movimiento.CostoUnitario
            ?? throw new BusinessRuleException("La compra requiere el costo unitario del documento original.");
        await db.SaveChangesAsync();
        await new CosteoSalidaMovimientoRepository(db).RegistrarEntradaCompraAsync(movimiento.Id, costoDocumento);
    }
}
