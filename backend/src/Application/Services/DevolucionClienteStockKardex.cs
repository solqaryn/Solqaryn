using Solqaryn.Application.Exceptions;
using Solqaryn.Application.Interfaces;
using Solqaryn.Domain.Common;
using Solqaryn.Domain.Entities;
using Solqaryn.Domain.Enums;

namespace Solqaryn.Application.Services;

public readonly record struct ReingresoClienteSegmentoStock(int DetalleId, InventarioExistenciaClave Posicion);

public sealed record ReingresoClienteLineaStock(
    int DetalleId, InventarioDemandaExistencia Destino, bool EnCuarentena, decimal CostoTotalOriginal)
{
    public ReingresoClienteSegmentoStock Segmento => new(DetalleId, Destino.Clave);
}

public sealed record ReingresoClienteTransicionStock(
    ReingresoClienteLineaStock Linea, int Anterior, int Nuevo);

/// <summary>
/// Aplica saldos y Kardex con una sola autoridad de existencias. El coordinador
/// debe haber acreditado origen, costo/custodia y, al anular, que las unidades
/// reingresadas permanecen libres. El escritor de Kardex y el bloqueo de
/// existencias exigen la misma transacción activa; aquí no se abre ni confirma.
/// </summary>
public sealed class DevolucionClienteStockKardex(
    IExistenciaVarianteConcurrencyService existencias,
    IKardexMovimientoWriter kardex,
    ICurrentUserService usuario)
{
    public async Task<IReadOnlyDictionary<ReingresoClienteSegmentoStock, MovimientoInventario>> RegistrarAsync(
        int documentoId, IReadOnlyList<ReingresoClienteLineaStock> lineas, bool anular)
    {
        if (documentoId <= 0)
            throw new BusinessRuleException("La devolución física requiere un documento persistido.");

        ValidarLineas(lineas);
        var bloqueos = await existencias.BloquearYValidarExistenciasAsync(
            lineas.Select(l => l.Destino), esDeduccion: anular);
        var plan = Preparar(lineas, bloqueos, anular);
        var resultado = new Dictionary<ReingresoClienteSegmentoStock, MovimientoInventario>();
        var origen = OrigenMovimientoInventario.DesdeDevolucionCliente(documentoId);
        foreach (var t in plan)
        {
            var d = t.Linea.Destino;
            await existencias.AjustarStockFisicoPesimistaAsync(d.Clave, t.Anterior, t.Nuevo);
            var m = new MovimientoInventario
            {
                ProductoId = d.ProductoId,
                Tipo = anular ? TipoMovimientoInventario.Salida : TipoMovimientoInventario.Entrada,
                Causa = anular ? CausaMovimientoInventario.AnulacionDevolucionCliente : CausaMovimientoInventario.DevolucionCliente,
                Cantidad = d.Cantidad,
                StockAnterior = t.Anterior,
                StockNuevo = t.Nuevo,
                // Kardex muestra un promedio unitario; las asignaciones
                // persistidas conservan el costo exacto de cada tramo.
                CostoUnitario = decimal.Round(t.Linea.CostoTotalOriginal / d.Cantidad, 2, MidpointRounding.AwayFromZero),
                Fecha = DateTime.UtcNow,
                CreadoPorUsuarioId = usuario.UsuarioId,
                CreadoPorNombreUsuario = usuario.NombreUsuario,
                Descripcion = anular ? "Anulación de devolución de cliente" :
                    t.Linea.EnCuarentena ? "Devolución de cliente a Cuarentena" : "Devolución física de cliente"
            };
            await kardex.RegistrarFisicoAsync(m, origen, ContextoFisicoMovimientoInventario.Crear(
                d.ProductoVarianteId, d.AlmacenId, d.UbicacionAlmacenId,
                Correlacion(documentoId, t.Linea.Segmento, anular)));
            resultado.Add(t.Linea.Segmento, m);
        }
        return resultado;
    }

    public static string Correlacion(int documentoId, ReingresoClienteSegmentoStock segmento, bool anular) =>
        documentoId > 0 && segmento.DetalleId > 0
            ? $"devolucion-cliente:{documentoId}:{(anular ? "anular" : "confirmar")}:{segmento.DetalleId}:{segmento.Posicion.AlmacenId}:{segmento.Posicion.UbicacionAlmacenId ?? 0}"
            : throw new ArgumentOutOfRangeException(nameof(documentoId));

    public static IReadOnlyList<ReingresoClienteTransicionStock> Preparar(
        IReadOnlyList<ReingresoClienteLineaStock> lineas, InventarioExistenciaLockSet bloqueos, bool anular)
    {
        ValidarLineas(lineas);
        var saldos = bloqueos.Existencias.ToDictionary(x => x.Key, x => x.Value.StockFisico);
        var plan = new List<ReingresoClienteTransicionStock>(lineas.Count);
        foreach (var linea in lineas.OrderBy(l => l.Destino.ProductoVarianteId)
                     .ThenBy(l => l.Destino.AlmacenId).ThenBy(l => l.Destino.UbicacionAlmacenId)
                     .ThenBy(l => l.DetalleId))
        {
            var d = linea.Destino;
            if (!bloqueos.Existencias.TryGetValue(d.Clave, out var e) || e.Almacen is null ||
                !saldos.TryGetValue(d.Clave, out var anterior))
                throw new BusinessRuleException("No existe la posición de stock bloqueada para el reingreso.");
            var tipo = e.Almacen.Tipo;
            if (linea.EnCuarentena ? tipo != TipoAlmacen.Cuarentena : tipo is not (TipoAlmacen.Tienda or TipoAlmacen.Bodega))
                throw new BusinessRuleException("La posición bloqueada no corresponde a la disposición de inventario.");
            var nuevo = (long)anterior + (anular ? -d.Cantidad : d.Cantidad);
            if (nuevo < e.StockReservado || nuevo > int.MaxValue)
                throw new BusinessRuleException("No se puede aplicar la devolución sin afectar existencias reservadas.");
            saldos[d.Clave] = (int)nuevo;
            plan.Add(new(linea, anterior, (int)nuevo));
        }
        return plan.AsReadOnly();
    }

    private static void ValidarLineas(IReadOnlyList<ReingresoClienteLineaStock> lineas)
    {
        if (lineas.Count == 0 || lineas.Select(l => l.Segmento).Distinct().Count() != lineas.Count ||
            lineas.Any(l => l.DetalleId <= 0 || l.Destino.ProductoId <= 0 ||
                l.Destino.ProductoVarianteId <= 0 || l.Destino.AlmacenId <= 0 ||
                l.Destino.UbicacionAlmacenId is <= 0 || l.Destino.Cantidad <= 0 || l.CostoTotalOriginal < 0))
            throw new BusinessRuleException("El plan físico no tiene detalles, ubicaciones y costos completos y únicos.");
    }
}
