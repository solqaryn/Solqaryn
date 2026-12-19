using Solqaryn.Application.Exceptions;
using Solqaryn.Application.Interfaces;

namespace Solqaryn.Application.Services;

/// <summary>Actualiza solo el delta vendible; Cuarentena no aumenta la copia
/// heredada de stock. ExistenciaVariante sigue siendo la autoridad física.</summary>
public sealed class DevolucionClienteProyeccionVendible(IInventarioConcurrencyService inventario,
    IProductoRepository productos, IProductoVarianteRepository variantes)
{
    public Task<InventarioLockSet> BloquearAsync(IEnumerable<InventarioDemandaExistencia> demandas, bool revertir) =>
        inventario.BloquearYValidarInventarioAsync(demandas.Select(d =>
            new InventarioDemanda(d.ProductoId,d.ProductoVarianteId,d.Cantidad)), esDeduccion: revertir);

    public void Aplicar(InventarioLockSet bloqueos, IEnumerable<InventarioDemandaExistencia> demandas, bool revertir)
    {
        var lineas = demandas.ToArray();
        foreach (var g in lineas.GroupBy(x => x.ProductoId))
        {
            if (!bloqueos.Productos.TryGetValue(g.Key, out var p))
                throw new BusinessRuleException("No existe la proyección vendible bloqueada del producto.");
            p.Cantidad = Cambiar(p.Cantidad, g.Sum(d => (long)d.Cantidad), revertir);
            productos.Update(p);
        }
        foreach (var g in lineas.GroupBy(x => x.ProductoVarianteId))
        {
            if (!bloqueos.Variantes.TryGetValue(g.Key, out var v))
                throw new BusinessRuleException("No existe la proyección vendible bloqueada de la variante.");
            v.Cantidad = Cambiar(v.Cantidad, g.Sum(d => (long)d.Cantidad), revertir);
            variantes.Update(v);
        }
    }

    private static int Cambiar(int anterior, long cantidad, bool revertir)
    {
        var siguiente = anterior + (revertir ? -cantidad : cantidad);
        return siguiente >= 0 && siguiente <= int.MaxValue ? (int)siguiente :
            throw new BusinessRuleException("El saldo vendible no concilia con el reingreso de devolución.");
    }
}
