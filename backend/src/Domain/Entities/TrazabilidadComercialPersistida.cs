using Solqaryn.Domain.Common;

namespace Solqaryn.Domain.Entities;

/// <summary>La entrada comercial que materializa un lote o una serie en una ubicación.
/// No cuenta como una apertura histórica ni reemplaza el saldo físico.</summary>
public sealed class PartidaTrazabilidadComercial : AuditableEntity
{
    private PartidaTrazabilidadComercial() { }

    public PartidaTrazabilidadComercial(IdentidadCustodiaComercial identidad, int recepcionDetalleId, int cantidad)
    {
        _ = new CustodiaTrazableComercial(identidad, recepcionDetalleId, cantidad);
        EmpresaId = identidad.EmpresaId;
        ProductoVarianteId = identidad.VarianteId;
        AlmacenId = identidad.AlmacenId;
        UbicacionAlmacenId = identidad.UbicacionId;
        LoteInventarioId = identidad.LoteId;
        SerieInventarioId = identidad.SerieId;
        RecepcionCompraDetalleId = recepcionDetalleId;
        CantidadInicial = cantidad;
    }

    public int EmpresaId { get; private set; }
    public int ProductoVarianteId { get; private set; }
    public int AlmacenId { get; private set; }
    public int? UbicacionAlmacenId { get; private set; }
    public int? LoteInventarioId { get; private set; }
    public int? SerieInventarioId { get; private set; }
    public int RecepcionCompraDetalleId { get; private set; }
    public int CantidadInicial { get; private set; }
    public IdentidadCustodiaComercial Identidad => new(EmpresaId, ProductoVarianteId, AlmacenId,
        UbicacionAlmacenId, LoteInventarioId, SerieInventarioId);
}

/// <summary>Bitácora de solo anexado con origen explícito; la partida suministra
/// la identidad inmutable del lote o serie.</summary>
public sealed class TransicionTrazabilidadComercial : AuditableEntity
{
    private TransicionTrazabilidadComercial() { }

    public TransicionTrazabilidadComercial(int empresaId, int partidaId, EventoCustodiaComercial evento, int? movimientoInventarioId)
    {
        if (empresaId <= 0 || partidaId <= 0 || !Enum.IsDefined(evento.Etapa) ||
            evento.DetalleOrigenId <= 0 || evento.Cantidad <= 0 ||
            (movimientoInventarioId.HasValue && movimientoInventarioId.Value <= 0))
            throw new ArgumentException("El origen, cantidad y ámbito de la transición son obligatorios.");
        var mueveFisico = evento.Etapa is EtapaCustodiaComercial.Entrada or EtapaCustodiaComercial.Salida or EtapaCustodiaComercial.Reversion or EtapaCustodiaComercial.AnulacionEntrada
            or EtapaCustodiaComercial.DevolucionProveedor or EtapaCustodiaComercial.AnulacionDevolucionProveedor
            or EtapaCustodiaComercial.DevolucionClienteApta or EtapaCustodiaComercial.AnulacionDevolucionClienteApta
            or EtapaCustodiaComercial.DevolucionClienteCuarentena or EtapaCustodiaComercial.AnulacionDevolucionClienteCuarentena
            or EtapaCustodiaComercial.DespachoTransferencia or EtapaCustodiaComercial.RecepcionTransferencia or EtapaCustodiaComercial.CancelacionTransferencia;
        if (mueveFisico != movimientoInventarioId.HasValue)
            throw new InvalidOperationException("Las transiciones físicas deben enlazar Kardex; las reservas no mueven inventario.");
        EmpresaId = empresaId;
        PartidaTrazabilidadComercialId = partidaId;
        Etapa = evento.Etapa;
        DetalleOrigenId = evento.DetalleOrigenId;
        Cantidad = evento.Cantidad;
        DetalleReservaId = evento.DetalleReservaId;
        DetalleSalidaOriginalId = evento.DetalleSalidaOriginalId;
        MovimientoInventarioId = movimientoInventarioId;
    }

    public int EmpresaId { get; private set; }
    public int PartidaTrazabilidadComercialId { get; private set; }
    public EtapaCustodiaComercial Etapa { get; private set; }
    public int DetalleOrigenId { get; private set; }
    public int Cantidad { get; private set; }
    public int? DetalleReservaId { get; private set; }
    public int? DetalleSalidaOriginalId { get; private set; }
    public int? MovimientoInventarioId { get; private set; }
    public EventoCustodiaComercial Evento => new(Etapa, DetalleOrigenId, Cantidad, DetalleReservaId, DetalleSalidaOriginalId);
}
