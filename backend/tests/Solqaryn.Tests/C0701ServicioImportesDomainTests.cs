using Solqaryn.Domain.Entities;
using Solqaryn.Domain.Enums;
using Xunit;

namespace Solqaryn.Tests;

public sealed class C0701ServicioImportesDomainTests
{
    [Theory]
    [InlineData(TipoInventario.MercaderiaVenta)]
    [InlineData(TipoInventario.InsumoAdministrativo)]
    public void InventarioFisicoNoPuedeUsarAutoridadDeImportesDeServicio(TipoInventario tipo)
    {
        var producto = new Producto { TipoInventario = tipo, Costo = 10m, Precio = 20m };
        Assert.Throws<InvalidOperationException>(() => producto.EstablecerImportesServicio(1m, 2m));
        Assert.Equal(10m, producto.Costo);
        Assert.Equal(20m, producto.Precio);
    }

    [Fact]
    public void ServicioValidoConservaImportesPropiosYNoAdmiteStockNiVariantes()
    {
        var servicio = new Producto { TipoInventario = TipoInventario.ServicioNoInventariable };
        servicio.EstablecerImportesServicio(12.34m, 56.78m);
        Assert.Equal(12.34m, servicio.Costo);
        Assert.Equal(56.78m, servicio.Precio);
        Assert.Equal(0, servicio.UmbralStockBajo);
        Assert.Throws<ArgumentException>(() => servicio.EstablecerImportesServicio(1m, 0m));
        Assert.Throws<ArgumentException>(() => servicio.EstablecerImportesServicio(0.001m, 10m));
        servicio.Cantidad = 1;
        Assert.Throws<InvalidOperationException>(() => servicio.EstablecerImportesServicio(1m, 2m));
        servicio.Cantidad = 0;
        servicio.Variantes.Add(new ProductoVariante { Activo = false });
        Assert.Throws<InvalidOperationException>(() => servicio.EstablecerImportesServicio(1m, 2m));
        Assert.Equal(12.34m, servicio.Costo);
        Assert.Equal(56.78m, servicio.Precio);
    }
}
