using Microsoft.EntityFrameworkCore;
using Solqaryn.Application.Exceptions;
using Solqaryn.Application.Interfaces;
using Solqaryn.Domain.Entities;
using Solqaryn.Domain.Enums;
using Solqaryn.Infrastructure.Persistence;

namespace Solqaryn.Infrastructure.Services;

public sealed class DependenciasAnulacionCompra(AppDbContext db) : IDependenciasAnulacionCompra
{
    public async Task ValidarOrdenAsync(int ordenId)
    {
        AcreditarTransaccion();
        if (await db.Set<RecepcionCompra>().AnyAsync(x => x.OrdenCompraId == ordenId && x.Estado == EstadoRecepcionCompra.Recibida) ||
            await db.Set<FacturaProveedor>().AnyAsync(x => x.OrdenCompraId == ordenId && x.Estado == EstadoFacturaProveedor.Registrada))
            throw new BusinessRuleException("Anula primero las recepciones o facturas activas de la orden de compra.");
    }

    public async Task ValidarFacturaAsync(int facturaId)
    {
        AcreditarTransaccion();
        if (await db.Set<CuentaPorPagar>().AnyAsync(x => x.FacturaProveedorId == facturaId && x.Estado != EstadoCuentaPorPagar.Anulada))
            throw new BusinessRuleException("Anula primero la cuenta por pagar de la factura, después de revertir sus aplicaciones activas.");
        if (await db.Set<NotaCreditoProveedor>().AnyAsync(x => x.FacturaProveedorId == facturaId && x.Estado == EstadoNotaCreditoProveedor.Registrada) ||
            await db.Set<DevolucionProveedor>().AnyAsync(x => x.FacturaProveedorId == facturaId && x.Estado == EstadoDevolucionProveedor.Confirmada))
            throw new BusinessRuleException("Anula primero las notas de crédito o devoluciones activas vinculadas a la factura.");
    }

    public async Task ValidarRecepcionAsync(RecepcionCompra recepcion)
    {
        AcreditarTransaccion();
        foreach (var linea in recepcion.Detalles.Where(x => x.CantidadAceptada > 0m).Select(x => x.OrdenCompraDetalleId).Distinct())
        {
            var facturada = await db.Set<FacturaProveedorDetalle>()
                .Where(x => x.OrdenCompraDetalleId == linea && x.FacturaProveedor.Estado == EstadoFacturaProveedor.Registrada)
                .SumAsync(x => x.CantidadFacturada);
            if (facturada == 0m) continue;
            var vigenteSinRecepcion = await db.Set<RecepcionCompraDetalle>()
                .Where(x => x.OrdenCompraDetalleId == linea && x.RecepcionCompraId != recepcion.Id &&
                    x.RecepcionCompra.Estado == EstadoRecepcionCompra.Recibida)
                .SumAsync(x => x.CantidadRecibida - x.CantidadDanada - x.CantidadSobrante);
            if (vigenteSinRecepcion < facturada)
                throw new BusinessRuleException("Anula primero la factura activa que quedaría sin cantidad recibida suficiente.");
        }
    }

    public async Task ValidarDevolucionAsync(int devolucionId)
    {
        AcreditarTransaccion();
        if (await db.Set<NotaCreditoProveedor>().AnyAsync(x => x.DevolucionProveedorId == devolucionId && x.Estado == EstadoNotaCreditoProveedor.Registrada))
            throw new BusinessRuleException("Anula primero las notas de crédito registradas vinculadas a la devolución.");
    }

    private void AcreditarTransaccion()
    {
        if (db.AuthorizedEmpresaId is not > 0 || db.Database.CurrentTransaction is null)
            throw new InvalidOperationException("Se requiere empresa autorizada y transacción para validar dependencias de anulación.");
    }
}
