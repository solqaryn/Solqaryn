using Solqaryn.Application.Exceptions;

namespace Solqaryn.Application.Services;

/// <summary>
/// Concilia solamente líneas declaradas aptas con una huella de salida de la
/// misma empresa. El llamador lee huellas, custodia y devoluciones confirmadas
/// bajo el lock de la venta. No infiere destinos ni realiza escrituras.
/// </summary>
public static class DevolucionClientePlanificadorFisico
{
    public sealed record Llave(int VarianteId, int AlmacenId, int? UbicacionId);
    public sealed record Partida(int Id, int? LoteId, int? SerieId,
        int CantidadSalida, int CantidadYaDevuelta);
    public sealed record Seleccion(int PartidaId, int Cantidad);
    public sealed record Linea(int DetalleDevolucionId, int DetalleVentaId, int ProductoId, Llave Ubicacion,
        int CantidadVendida, int CantidadConfirmadaAnterior, int Cantidad, IReadOnlyList<Seleccion> Selecciones);
    public sealed record Salida(int MovimientoId, int EmpresaId, int VentaId, int ProductoId, Llave Ubicacion,
        int CantidadSalida, int CantidadYaReingresada, bool RequiereTrazabilidad,
        IReadOnlyList<Partida> Partidas, IReadOnlyList<DevolucionClientePlanificadorReingreso.Origen> Costos);
    public sealed record RetornoPartida(int PartidaId, int? LoteId, int? SerieId, int Cantidad);
    public sealed record Plan(int MovimientoSalidaId, int ProductoId, Llave Ubicacion, int Cantidad,
        IReadOnlyList<int> DetallesDevolucion, IReadOnlyList<RetornoPartida> Trazabilidad,
        IReadOnlyList<DevolucionClientePlanificadorReingreso.Tramo> Costos)
    {
        public decimal CostoTotal => Costos.Sum(x => x.CostoTotal);
    }

    public static IReadOnlyList<Plan> Planear(int empresaId, int ventaId,
        IReadOnlyList<Linea> lineas, IReadOnlyList<Salida> salidas)
    {
        if (empresaId <= 0 || ventaId <= 0)
            throw new BusinessRuleException("La devolución física requiere una venta y empresa verificadas.");
        ArgumentNullException.ThrowIfNull(lineas);
        ArgumentNullException.ThrowIfNull(salidas);
        if (lineas.Select(l => l.DetalleVentaId).Distinct().Count() != lineas.Count ||
            lineas.Select(l => l.DetalleDevolucionId).Distinct().Count() != lineas.Count)
            throw new BusinessRuleException("No se admite repetir un detalle en el reingreso.");
        if (lineas.Any(l => l.DetalleVentaId <= 0 || l.DetalleDevolucionId <= 0 || l.ProductoId <= 0 ||
            l.Ubicacion.VarianteId <= 0 || l.Ubicacion.AlmacenId <= 0 || l.Ubicacion.UbicacionId is <= 0 ||
            l.Cantidad <= 0 || l.CantidadVendida <= 0 || l.CantidadConfirmadaAnterior < 0 ||
            (long)l.CantidadConfirmadaAnterior + l.Cantidad > l.CantidadVendida))
            throw new BusinessRuleException("La línea no tiene ubicación original verificable o excede la cantidad vendida.");

        var planes = new List<Plan>();
        foreach (var grupo in lineas.GroupBy(x => x.Ubicacion)
                     .OrderBy(g => g.Key.VarianteId).ThenBy(g => g.Key.AlmacenId).ThenBy(g => g.Key.UbicacionId))
        {
            var origenes = salidas.Where(s => s.Ubicacion == grupo.Key).ToArray();
            if (origenes.Length != 1)
                throw new BusinessRuleException("No existe una salida física única para la variante y ubicación.");
            var origen = origenes[0];
            if (origen.MovimientoId <= 0 || origen.EmpresaId != empresaId || origen.VentaId != ventaId ||
                grupo.Any(x => x.ProductoId != origen.ProductoId) || origen.CantidadSalida <= 0 ||
                origen.CantidadYaReingresada < 0 || origen.CantidadYaReingresada > origen.CantidadSalida)
                throw new BusinessRuleException("La salida no corresponde a la empresa, venta o producto.");
            var cantidad = grupo.Sum(x => (long)x.Cantidad);
            if (cantidad > origen.CantidadSalida - origen.CantidadYaReingresada)
                throw new BusinessRuleException("La devolución física supera el saldo de la salida original.");
            if (origen.Costos.Sum(x => (long)x.CantidadOriginal) != origen.CantidadSalida ||
                origen.Costos.Sum(x => (long)x.CantidadYaReintegrada) != origen.CantidadYaReingresada)
                throw new BusinessRuleException("La evidencia de costos no cuadra con la salida y sus reingresos.");
            var trazabilidad = ConciliarPartidas(origen, grupo);
            var costos = DevolucionClientePlanificadorReingreso.Planear(origen.Costos, (int)cantidad);
            planes.Add(new(origen.MovimientoId, origen.ProductoId, grupo.Key, (int)cantidad,
                grupo.Select(l => l.DetalleDevolucionId).Order().ToArray(), trazabilidad, costos));
        }

        return planes.AsReadOnly();
    }

    private static IReadOnlyList<RetornoPartida> ConciliarPartidas(Salida salida, IEnumerable<Linea> lineas)
    {
        if (!salida.RequiereTrazabilidad && salida.Partidas.Count == 0)
        {
            if (lineas.Any(l => l.Selecciones.Count != 0))
                throw new BusinessRuleException("Esta salida no admite selección de lote o serie.");
            return [];
        }

        if (salida.Partidas.Select(p => p.Id).Distinct().Count() != salida.Partidas.Count ||
            salida.Partidas.Any(p => p.Id <= 0 || p.CantidadSalida <= 0 ||
                p.CantidadYaDevuelta < 0 || p.CantidadYaDevuelta > p.CantidadSalida ||
                p.LoteId is <= 0 || p.SerieId is <= 0 ||
                (!p.LoteId.HasValue && !p.SerieId.HasValue) ||
                (p.SerieId.HasValue && p.CantidadSalida != 1)) ||
            salida.Partidas.Where(p => p.SerieId.HasValue).Select(p => p.SerieId).Distinct().Count() !=
                salida.Partidas.Count(p => p.SerieId.HasValue) ||
            salida.Partidas.Sum(p => (long)p.CantidadSalida) != salida.CantidadSalida ||
            salida.Partidas.Sum(p => (long)p.CantidadYaDevuelta) != salida.CantidadYaReingresada)
            throw new BusinessRuleException("La custodia de lotes o series no cuadra con la salida original.");

        foreach (var l in lineas)
        {
            if (l.Selecciones.Any(s => s.PartidaId <= 0 || s.Cantidad <= 0) ||
                l.Selecciones.Select(s => s.PartidaId).Distinct().Count() != l.Selecciones.Count ||
                l.Selecciones.Sum(s => (long)s.Cantidad) != l.Cantidad)
                throw new BusinessRuleException("Selecciona los lotes o las series originales por la cantidad de cada línea.");
        }

        var resultado = new List<RetornoPartida>();
        var porId = salida.Partidas.ToDictionary(p => p.Id);
        foreach (var grupo in lineas.SelectMany(l => l.Selecciones).GroupBy(x => x.PartidaId).OrderBy(x => x.Key))
        {
            var cantidad = grupo.Sum(x => (long)x.Cantidad);
            if (!porId.TryGetValue(grupo.Key, out var partida) ||
                cantidad > partida.CantidadSalida - partida.CantidadYaDevuelta)
                throw new BusinessRuleException("El lote o la serie no pertenece a la salida o ya se devolvió.");
            resultado.Add(new(partida.Id, partida.LoteId, partida.SerieId, (int)cantidad));
        }
        return resultado.AsReadOnly();
    }
}
