using Solqaryn.Application.Exceptions;
using Solqaryn.Application.Interfaces;
using Solqaryn.Domain.Common;
using Solqaryn.Domain.Entities;
using Solqaryn.Domain.Enums;

namespace Solqaryn.Application.Services;

/// <summary>Escribe un movimiento por línea. La reposición sólo procede a partir
/// de una salida propia, persistida, completa e idéntica a la línea a revertir.</summary>
public sealed class DevolucionProveedorKardexRegistrar(
    IKardexMovimientoWriter writer,
    IMovimientoInventarioRepository movimientos,
    ICurrentUserService usuario)
{
    public static string Correlacion(int documento, int detalle, bool anular)
    {
        if (documento <= 0 || detalle <= 0)
            throw new ArgumentOutOfRangeException(nameof(documento));
        return $"devolucion-proveedor:{documento}:{(anular ? "anular" : "confirmar")}:{detalle}";
    }

    public async Task<IReadOnlyDictionary<int, MovimientoInventario>> ObtenerSalidasOriginalesAsync(
        DevolucionProveedor devolucion, IReadOnlyList<DevolucionProveedorLineaFisica> lineas,
        bool permitirReversos = false)
    {
        var propios = await movimientos.GetMovimientosDevolucionProveedorAsync(devolucion.Id);
        var resultado = new Dictionary<int, MovimientoInventario>(lineas.Count);
        if ((permitirReversos ? propios.Count(m => m.Causa == CausaMovimientoInventario.DevolucionProveedor) : propios.Count) != lineas.Count)
            throw new BusinessRuleException("La devolución no tiene una salida original vigente verificable; no se ajustó el inventario histórico.");
        foreach (var linea in lineas)
        {
            var id = Correlacion(devolucion.Id, linea.DetalleId, anular: false);
            var candidato = propios.SingleOrDefault(m => string.Equals(m.CorrelationId, id, StringComparison.Ordinal));
            if (candidato is null || candidato.DevolucionProveedorId != devolucion.Id || candidato.Id <= 0 ||
                candidato.Causa != CausaMovimientoInventario.DevolucionProveedor ||
                candidato.Tipo != TipoMovimientoInventario.Salida || candidato.Cantidad != linea.Demanda.Cantidad ||
                candidato.ProductoId != linea.Demanda.ProductoId ||
                candidato.ProductoVarianteId != linea.Demanda.ProductoVarianteId ||
                candidato.AlmacenId != linea.Demanda.AlmacenId ||
                candidato.UbicacionAlmacenId != linea.Demanda.UbicacionAlmacenId ||
                (long)candidato.StockAnterior - candidato.StockNuevo != candidato.Cantidad)
                throw new BusinessRuleException("La evidencia de Kardex no coincide con la salida original de la devolución.");
            resultado.Add(linea.DetalleId, candidato);
        }
        return resultado;
    }

    public async Task VerificarAnulacionAsync(DevolucionProveedor devolucion,
        IReadOnlyList<DevolucionProveedorLineaFisica> lineas)
    {
        var originales = await ObtenerSalidasOriginalesAsync(devolucion, lineas, permitirReversos: true);
        var todos = await movimientos.GetMovimientosDevolucionProveedorAsync(devolucion.Id);
        if (todos.Count != 2L * lineas.Count)
            throw new BusinessRuleException("La devolución anulada no tiene ambos movimientos físicos acreditados.");
        foreach (var linea in lineas)
        {
            var clave = Correlacion(devolucion.Id, linea.DetalleId, anular: true);
            var reverso = todos.SingleOrDefault(m => string.Equals(m.CorrelationId, clave, StringComparison.Ordinal));
            var original = originales[linea.DetalleId];
            if (reverso is null || reverso.DevolucionProveedorId != devolucion.Id ||
                reverso.Causa != CausaMovimientoInventario.AnulacionDevolucionProveedor ||
                reverso.Tipo != TipoMovimientoInventario.Entrada || reverso.Cantidad != original.Cantidad ||
                reverso.ProductoId != original.ProductoId || reverso.ProductoVarianteId != original.ProductoVarianteId ||
                reverso.AlmacenId != original.AlmacenId || reverso.UbicacionAlmacenId != original.UbicacionAlmacenId ||
                (long)reverso.StockNuevo - reverso.StockAnterior != reverso.Cantidad)
                throw new BusinessRuleException("El Kardex no acredita una restitución de la misma salida original.");
        }
    }

    public async Task<IReadOnlyList<MovimientoInventario>> RegistrarAsync(
        DevolucionProveedor devolucion, IReadOnlyList<DevolucionProveedorTransicionFisica> transiciones,
        IReadOnlyDictionary<int, decimal?>? costosSalida = null,
        IReadOnlyDictionary<int, MovimientoInventario>? salidasOriginales = null)
    {
        bool anular = salidasOriginales is not null;
        var origen = OrigenMovimientoInventario.DesdeDevolucionProveedor(devolucion.Id);
        var resultado = new List<MovimientoInventario>(transiciones.Count);
        foreach (var t in transiciones)
        {
            var d = t.Linea.Demanda;
            var costo = anular
                ? salidasOriginales![t.Linea.DetalleId].CostoUnitario
                : costosSalida?.GetValueOrDefault(t.Linea.DetalleId);
            var m = new MovimientoInventario
            {
                ProductoId = d.ProductoId,
                Tipo = anular ? TipoMovimientoInventario.Entrada : TipoMovimientoInventario.Salida,
                Causa = anular ? CausaMovimientoInventario.AnulacionDevolucionProveedor : CausaMovimientoInventario.DevolucionProveedor,
                Cantidad = d.Cantidad,
                StockAnterior = t.StockAnterior,
                StockNuevo = t.StockNuevo,
                CostoUnitario = costo,
                Fecha = DateTime.UtcNow,
                CreadoPorUsuarioId = usuario.UsuarioId,
                CreadoPorNombreUsuario = usuario.NombreUsuario,
                Descripcion = anular ? "Anulación de devolución a proveedor" : "Devolución física a proveedor"
            };
            await writer.RegistrarFisicoAsync(m, origen, ContextoFisicoMovimientoInventario.Crear(
                d.ProductoVarianteId, d.AlmacenId, d.UbicacionAlmacenId,
                Correlacion(devolucion.Id, t.Linea.DetalleId, anular)));
            resultado.Add(m);
        }
        return resultado;
    }
}
