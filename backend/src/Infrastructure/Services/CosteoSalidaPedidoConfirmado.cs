using Microsoft.EntityFrameworkCore;
using Solqaryn.Application.Exceptions;
using Solqaryn.Application.Interfaces;
using Solqaryn.Domain.Entities;
using Solqaryn.Domain.Enums;
using Solqaryn.Domain.ValueObjects;
using Solqaryn.Infrastructure.Persistence;
using Solqaryn.Infrastructure.Repositories;

namespace Solqaryn.Infrastructure.Services;

/// <summary>Candidato para pedidos físicos; todavía no se registra en la aplicación desplegada.</summary>
public sealed class CosteoSalidaPedidoConfirmado(AppDbContext db) : ICosteoSalidaPedidoConfirmado
{
    public async Task PrepararAsync()
    {
        var empresa = db.AuthorizedEmpresaId
            ?? throw new ForbiddenAccessException("La venta requiere una empresa autorizada.");
        if (db.Database.CurrentTransaction is null)
            throw new InvalidOperationException("La valoración de la venta debe compartir su transacción.");
        if (await new PoliticaCosteoInventarioRepository(db).GetVigenteAsync(empresa, tracking: true) is null)
            throw new BusinessRuleException("La empresa no tiene una política de costeo configurada.");
    }

    public async Task<int> ObtenerPedidoReversibleAsync(int ventaId, int facturaId)
    {
        var empresa = db.AuthorizedEmpresaId ?? throw new ForbiddenAccessException("Se requiere empresa autorizada.");
        if (db.Database.CurrentTransaction is null)
            throw new InvalidOperationException("La reversión requiere la transacción de la venta.");
        var pedido = await db.Set<ReservaInventario>().AsNoTracking()
            .Where(x => EF.Property<int?>(x, "EmpresaId") == empresa && x.VentaId == ventaId)
            .Select(x => x.PedidoVentaId).SingleOrDefaultAsync();
        if (pedido is not > 0)
            throw new BusinessRuleException("No se identificó un pedido facturado en esta empresa.");
        await ValidarDocumentosReversiblesAsync(ventaId, facturaId);
        return pedido.Value;
    }

    public async Task ValidarDocumentosReversiblesAsync(int ventaId, int facturaId)
    {
        if (db.AuthorizedEmpresaId is not > 0 || db.Database.CurrentTransaction is null)
            throw new ForbiddenAccessException("La reversión requiere empresa autorizada y una transacción.");
        var empresa = db.AuthorizedEmpresaId!.Value;
        // Conservar borradores/históricos no conciliados y devoluciones físicas.
        // Una nota emitida solo deja de bloquear si consta su anulación interna y no hay aplicaciones vigentes.
        var emisiones = db.Set<EmisionNotaCreditoCliente>().AsNoTracking().Where(x => x.EmpresaId == empresa);
        var aplicaciones = db.Set<AplicacionNotaCreditoCliente>().AsNoTracking().Where(x => x.EmpresaId == empresa);
        var notasSinConciliar = await db.Set<NotaCreditoCliente>().AsNoTracking()
            .AnyAsync(n => n.FacturaId == facturaId &&
                !emisiones.Any(e => e.NotaCreditoClienteId == n.Id && e.FacturaOrigenId == facturaId &&
                    e.VentaOrigenId == ventaId && e.AnuladaUtc != null &&
                    !aplicaciones.Any(ap => ap.EmisionId == e.Id && ap.RevertidaUtc == null)));
        if (notasSinConciliar || await db.Set<DevolucionCliente>().AsNoTracking().AnyAsync(x => x.VentaId == ventaId))
            throw new BusinessRuleException("La venta tiene devoluciones o notas de crédito sin conciliar.");
    }

    public async Task<ResultadoCosteoInventario> RevertirAsync(MovimientoInventario anulacion)
    {
        var empresa = db.AuthorizedEmpresaId ?? throw new ForbiddenAccessException("Se requiere empresa autorizada.");
        if (db.Database.CurrentTransaction is null || anulacion.VentaId is not > 0 ||
            anulacion.ProductoVarianteId is not > 0 || anulacion.AlmacenId is not > 0)
            throw new InvalidOperationException("La reversión requiere una huella física de la venta.");
        var originales = await db.MovimientosInventario.AsNoTracking()
            .Where(x => EF.Property<int?>(x, "EmpresaId") == empresa && x.VentaId == anulacion.VentaId
                && x.Tipo == TipoMovimientoInventario.Salida && x.Causa == CausaMovimientoInventario.Venta
                && x.ProductoVarianteId == anulacion.ProductoVarianteId && x.AlmacenId == anulacion.AlmacenId
                && x.UbicacionAlmacenId == anulacion.UbicacionAlmacenId)
            .Select(x => x.Id).Take(2).ToArrayAsync();
        if (originales.Length != 1)
            throw new BusinessRuleException("La reversión no identifica una salida original única.");
        await db.SaveChangesAsync();
        return await new CosteoSalidaMovimientoRepository(db).RegistrarAnulacionVentaAsync(originales[0], anulacion.Id);
    }

    public async Task<ResultadoCosteoInventario> ValorarAsync(MovimientoInventario movimiento)
    {
        ArgumentNullException.ThrowIfNull(movimiento);
        if (db.Database.CurrentTransaction is null || db.AuthorizedEmpresaId is not > 0 ||
            movimiento.Tipo != TipoMovimientoInventario.Salida || movimiento.Causa != CausaMovimientoInventario.Venta ||
            movimiento.VentaId is not > 0)
            throw new InvalidOperationException("El costo requiere una salida de venta en su transacción original.");

        await db.SaveChangesAsync();
        return await new CosteoSalidaMovimientoRepository(db).RegistrarSalidaAsync(movimiento.Id);
    }
}
