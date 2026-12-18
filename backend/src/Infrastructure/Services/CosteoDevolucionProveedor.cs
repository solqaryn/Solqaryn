using Solqaryn.Application.Exceptions;
using Solqaryn.Application.Interfaces;
using Solqaryn.Domain.Entities;
using Solqaryn.Domain.Enums;
using Solqaryn.Infrastructure.Persistence;
using Solqaryn.Infrastructure.Repositories;

namespace Solqaryn.Infrastructure.Services;

public sealed class CosteoDevolucionProveedor(AppDbContext db) : ICosteoDevolucionProveedor
{
    public async Task PrepararAsync()
    {
        if (db.Database.CurrentTransaction is null || db.AuthorizedEmpresaId is not int empresa || empresa <= 0)
            throw new ForbiddenAccessException("La devolución costeada requiere una empresa autorizada y su transacción.");
        if (await new PoliticaCosteoInventarioRepository(db).GetVigenteAsync(empresa, tracking: true) is null)
            throw new BusinessRuleException("La empresa no tiene política de costeo vigente.");
    }

    public async Task ValorarAsync(MovimientoInventario movimiento)
    {
        if (movimiento.Id <= 0 || movimiento.Causa != CausaMovimientoInventario.DevolucionProveedor ||
            movimiento.DevolucionProveedorId is not > 0)
            throw new InvalidOperationException("No es una salida persistida por devolución a proveedor.");
        await new CosteoSalidaMovimientoRepository(db).RegistrarSalidaAsync(movimiento.Id);
    }

    public async Task RevertirAsync(MovimientoInventario original, MovimientoInventario reversion) =>
        _ = await new CosteoSalidaMovimientoRepository(db)
            .RegistrarAnulacionDevolucionProveedorAsync(original.Id, reversion.Id);
}
