using Solqaryn.Application.Exceptions;
using Solqaryn.Application.Interfaces;
using Solqaryn.Domain.Entities;
using Solqaryn.Domain.Enums;
using Xunit;

namespace Solqaryn.Tests;

public sealed class QaFn02P2CustodiaVentaTests
{
    [Fact]
    public void Bloquea_cuarentena_aunque_tenga_stock_disponible_y_no_altera_cantidades()
    {
        var fila=new ExistenciaVariante { ProductoVarianteId=1, AlmacenId=2,
            Almacen=new Almacen { Id=2, Tipo=TipoAlmacen.Cuarentena } };
        fila.EstablecerStocks(6,0,0,0,null);
        var lote=new InventarioExistenciaLockSet(new Dictionary<InventarioExistenciaClave,ExistenciaVariante>
            { [new(1,2,null)]=fila });
        Assert.Equal(6, fila.StockDisponible);
        Assert.Throws<BusinessRuleException>(lote.ExigirStockFueraDeCuarentena);
        Assert.Equal(6, fila.StockFisico);
        Assert.Equal(0, fila.StockReservado);
    }

    [Theory]
    [InlineData(TipoAlmacen.Tienda)]
    [InlineData(TipoAlmacen.Bodega)]
    public void Conserva_operacion_en_posiciones_vendibles(TipoAlmacen tipo)
    {
        var fila=new ExistenciaVariante { ProductoVarianteId=1, AlmacenId=2,
            Almacen=new Almacen { Id=2, Tipo=tipo } };
        fila.EstablecerStocks(3,0,0,0,null);
        var lote=new InventarioExistenciaLockSet(new Dictionary<InventarioExistenciaClave,ExistenciaVariante>
            { [new(1,2,null)]=fila });
        lote.ExigirStockFueraDeCuarentena();
        Assert.Equal(3, fila.StockDisponible);
    }
}
