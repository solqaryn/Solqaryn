using Solqaryn.Application.Exceptions;
using Solqaryn.Application.Interfaces;
using Solqaryn.Domain.Entities;

namespace Solqaryn.Application.Services;

/// <summary>Proyecta solo el delta físico confirmado, en la misma transacción; no usa el saldo legado como fuente de costeo.</summary>
public sealed class RecepcionCompraProyeccionExistencias(
    IInventarioConcurrencyService inventario, IProductoRepository productos, IProductoVarianteRepository variantes)
{
    public Task<InventarioLockSet> BloquearAsync(RecepcionCompra recepcion, bool revertir)
    {
        var demandas = RecepcionCompraExistenciaMaterializador.ConstruirDemandas(recepcion.Detalles)
            .Select(x => new InventarioDemanda(x.ProductoId, x.ProductoVarianteId, x.Cantidad));
        return revertir ? inventario.BloquearInventarioParaReversionAsync(demandas)
            : inventario.BloquearYValidarInventarioAsync(demandas, esDeduccion: false);
    }

    public void Aplicar(InventarioLockSet stock, IReadOnlyList<RecepcionCompraExistenciaTransicion> transiciones)
    {
        foreach (var g in transiciones.GroupBy(t => t.ProductoId))
        {
            if (!stock.Productos.TryGetValue(g.Key, out var producto))
                throw new BusinessRuleException("El producto no está en la proyección bloqueada.");
            var cantidad = checked(producto.Cantidad + g.Sum(t => t.StockNuevo - t.StockAnterior));
            if (cantidad < 0) throw new BusinessRuleException("La proyección agregada no concilia con la recepción.");
            producto.Cantidad = cantidad;
            productos.Update(producto);
        }
        foreach (var g in transiciones.GroupBy(t => t.Clave.ProductoVarianteId))
        {
            if (!stock.Variantes.TryGetValue(g.Key, out var variante))
                throw new BusinessRuleException("La variante no está en la proyección bloqueada.");
            var cantidad = checked(variante.Cantidad + g.Sum(t => t.StockNuevo - t.StockAnterior));
            if (cantidad < 0) throw new BusinessRuleException("La proyección de variante no concilia con la recepción.");
            variante.Cantidad = cantidad;
            variantes.Update(variante);
        }
    }
}
