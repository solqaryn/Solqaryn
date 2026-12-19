using Solqaryn.Application.Exceptions;
using Solqaryn.Application.Interfaces;
using Solqaryn.Application.Services;
using Solqaryn.Domain.Entities;
using Solqaryn.Domain.Enums;
using Xunit;

namespace Solqaryn.Tests;

public sealed class QaFn02P2StockKardexTests
{
    private static InventarioExistenciaLockSet Fila(TipoAlmacen tipo, int fisico, int reservado)
    {
        var existencia = new ExistenciaVariante { ProductoVarianteId = 11, AlmacenId = 4,
            Almacen = new Almacen { Id = 4, Tipo = tipo } };
        existencia.EstablecerStocks(fisico, reservado, 0, 0, null);
        return new(new Dictionary<InventarioExistenciaClave, ExistenciaVariante>
            { [new(11, 4, null)] = existencia });
    }

    [Fact]
    public void CuarentenaSumaSaldoFisicoSinAutorizarVenta()
    {
        var b = Fila(TipoAlmacen.Cuarentena, 2, 0);
        var plan = DevolucionClienteStockKardex.Preparar([new(7, new(10, 11, 4, null, 3), true, 90m)], b, false);
        Assert.Equal(2, plan[0].Anterior);
        Assert.Equal(5, plan[0].Nuevo);
        Assert.Throws<BusinessRuleException>(b.ExigirStockFueraDeCuarentena);
    }

    [Fact]
    public void MismoDetalleConDosDestinosTieneCorrelacionDistinta()
    {
        var apta = new ReingresoClienteSegmentoStock(7, new(11, 4, null));
        var cuarentena = new ReingresoClienteSegmentoStock(7, new(11, 8, 1));
        Assert.NotEqual(DevolucionClienteStockKardex.Correlacion(53, apta, false),
            DevolucionClienteStockKardex.Correlacion(53, cuarentena, false));
        Assert.NotEqual(DevolucionClienteStockKardex.Correlacion(53, cuarentena, false),
            DevolucionClienteStockKardex.Correlacion(53, cuarentena, true));
    }

    [Fact]
    public void NoConfundeCuarentenaConMercaderiaApta()
    {
        var b = Fila(TipoAlmacen.Bodega, 2, 0);
        Assert.Throws<BusinessRuleException>(() =>
            DevolucionClienteStockKardex.Preparar([new(7, new(10, 11, 4, null, 1), true, 30m)], b, false));
    }

    [Fact]
    public void PrevalidaTodasLasDeduccionesEnLaMismaPosicion()
    {
        var b = Fila(TipoAlmacen.Bodega, 6, 2);
        var uno = new ReingresoClienteLineaStock(7, new(10, 11, 4, null, 3), false, 90m);
        var dos = uno with { DetalleId = 8 };
        Assert.Throws<BusinessRuleException>(() => DevolucionClienteStockKardex.Preparar([uno, dos], b, true));
        Assert.Equal(6, b.Existencias[new(11, 4, null)].StockFisico);
    }
}
