using Solqaryn.Application.DTOs;
using Solqaryn.Application.Interfaces;
using Solqaryn.Application.Services;
using Solqaryn.Domain.Entities;
using Solqaryn.Domain.Enums;
using Moq;
using Xunit;

namespace Solqaryn.Tests;

public class PromocionPublicaServiceTests
{
    [Fact]
    public async Task GEO05_precio_promocional_respeta_unidad_sin_redondear_porcentaje_a_entero()
    {
        var ahora=new DateTime(2026,12,26,0,0,0,DateTimeKind.Utc);
        var repo=new Mock<IDescuentoRepository>();
        repo.Setup(x=>x.GetVigentesConRelacionesAsync(ahora)).ReturnsAsync(new List<Descuento>{
            new(){Id=1,Nombre="QA",Activo=true,Tipo=TipoDescuento.Porcentaje,Valor=15,Prioridad=1}
        });
        var moneda=new Mock<IMonedaOperacionService>();
        moneda.Setup(x=>x.ResolverOperacionAsync(It.IsAny<CancellationToken>()))
            .ReturnsAsync(new MonedaBaseResumenDto(1,1,"JPY","¥",0,false,1));
        var oferta=await new PromocionPublicaService(repo.Object,moneda.Object).ResolverAsync(1,null,101,ahora);
        Assert.NotNull(oferta);Assert.Equal(86m,oferta!.PrecioOferta);
        Assert.Equal(15m,oferta.Ahorro);Assert.Equal(14.85m,oferta.PorcentajeAhorro);
    }

    [Fact]
    public async Task ResolverAsync_PorcentajeVigenteDeProducto_CalculaPrecioYAhorro()
    {
        var ahora = new DateTime(2026, 9, 18, 12, 0, 0, DateTimeKind.Utc);
        var repo = new Mock<IDescuentoRepository>();
        repo.Setup(x => x.GetVigentesConRelacionesAsync(ahora)).ReturnsAsync(new List<Descuento>
        {
            new()
            {
                Id = 1, Nombre = "20% web", Activo = true, Tipo = TipoDescuento.Porcentaje,
                Valor = 20, Prioridad = 1, FechaInicio = ahora.AddDays(-1), FechaFin = ahora.AddDays(1),
                Productos = new List<DescuentoProducto> { new() { ProductoId = 10 } }
            }
        });

        var oferta = await new PromocionPublicaService(repo.Object).ResolverAsync(10, 2, 1000m, ahora);

        Assert.NotNull(oferta);
        Assert.Equal(1000m, oferta!.PrecioNormal);
        Assert.Equal(800m, oferta.PrecioOferta);
        Assert.Equal(200m, oferta.Ahorro);
        Assert.Equal(20m, oferta.PorcentajeAhorro);
        Assert.Equal("20% web", oferta.Nombre);
    }

    [Fact]
    public async Task ResolverAsync_DescuentoVencidoAunqueRepositorioLoDevuelva_NoSePublica()
    {
        var ahora = new DateTime(2026, 9, 18, 12, 0, 0, DateTimeKind.Utc);
        var repo = new Mock<IDescuentoRepository>();
        repo.Setup(x => x.GetVigentesConRelacionesAsync(ahora)).ReturnsAsync(new List<Descuento>
        {
            new()
            {
                Id = 2, Nombre = "Vencida", Activo = true, Tipo = TipoDescuento.Porcentaje,
                Valor = 50, FechaFin = ahora.AddSeconds(-1)
            }
        });

        var oferta = await new PromocionPublicaService(repo.Object).ResolverAsync(10, null, 1000m, ahora);

        Assert.Null(oferta);
    }

    [Fact]
    public async Task ResolverAsync_ReglasCondicionadas_NoSeConviertenEnPrecioPublico()
    {
        var ahora = new DateTime(2026, 9, 18, 12, 0, 0, DateTimeKind.Utc);
        var repo = new Mock<IDescuentoRepository>();
        repo.Setup(x => x.GetVigentesConRelacionesAsync(ahora)).ReturnsAsync(new List<Descuento>
        {
            new() { Id = 3, Nombre = "Codigo", Activo = true, Tipo = TipoDescuento.Porcentaje, Valor = 10, CodigoPromocionalNormalizado = "WEB10" },
            new() { Id = 4, Nombre = "Dos unidades", Activo = true, Tipo = TipoDescuento.Porcentaje, Valor = 10, CantidadMinima = 2 },
            new() { Id = 5, Nombre = "Monto fijo", Activo = true, Tipo = TipoDescuento.MontoFijo, Valor = 100 }
        });

        var oferta = await new PromocionPublicaService(repo.Object).ResolverAsync(10, null, 1000m, ahora);

        Assert.Null(oferta);
    }

    [Fact]
    public async Task ResolverAsync_LimiteTotalAgotado_NoSePublica()
    {
        var ahora = new DateTime(2026, 9, 18, 12, 0, 0, DateTimeKind.Utc);
        var repo = new Mock<IDescuentoRepository>();
        repo.Setup(x => x.GetVigentesConRelacionesAsync(ahora)).ReturnsAsync(new List<Descuento>
        {
            new() { Id = 6, Nombre = "Cupo", Activo = true, Tipo = TipoDescuento.Porcentaje, Valor = 15, LimiteTotalUsos = 3 }
        });
        repo.Setup(x => x.ContarUsosAsync(6)).ReturnsAsync(3);

        var oferta = await new PromocionPublicaService(repo.Object).ResolverAsync(10, null, 1000m, ahora);

        Assert.Null(oferta);
    }

    [Fact]
    public async Task COM03_OrdenAcumulacionAlcanceYCondicionesPrivadas()
    {
        var utc = DateTime.UtcNow;
        Descuento Regla(int id, int prioridad, decimal valor, bool acum = true) =>
            new() { Id=id, Nombre=$"R{id}", Activo=true, Tipo=TipoDescuento.Porcentaje,
                Valor=valor, Prioridad=prioridad, Acumulable=acum };
        var cupo=Regla(1,1,90); cupo.LimiteTotalUsos=5;
        var cliente=Regla(2,2,90); cliente.Clientes.Add(new(){ClienteId=44});
        var rol=Regla(3,3,90); rol.Roles.Add(new(){RolId=12});
        var codigo=Regla(4,4,90); codigo.CodigoPromocionalNormalizado="QA";
        var vencida=Regla(5,5,90); vencida.FechaFin=utc.AddTicks(-1);
        var futura=Regla(6,6,90); futura.FechaInicio=utc.AddMinutes(1);
        var primera=Regla(7,10,10); primera.Productos.Add(new(){ProductoId=10});
        var segunda=Regla(8,10,15,false); segunda.Categorias.Add(new(){CategoriaId=20});
        var tercera=Regla(9,11,10);
        var repo=new Mock<IDescuentoRepository>(MockBehavior.Strict);
        repo.Setup(x=>x.GetVigentesConRelacionesAsync(utc)).ReturnsAsync(
            new List<Descuento>{tercera,segunda,primera,futura,vencida,codigo,rol,cliente,cupo});
        var sut=new PromocionPublicaService(repo.Object);
        var resultado=await sut.ResolverAsync(10,20,100,utc);
        Assert.NotNull(resultado);Assert.Equal(75m,resultado!.PrecioOferta);
        Assert.Equal("R7 + R8",resultado.Nombre);
        var otro=await sut.ResolverAsync(11,21,100,utc);
        Assert.Equal(90m,otro!.PrecioOferta);Assert.Equal("R9",otro.Nombre);
        repo.Verify(x=>x.GetVigentesConRelacionesAsync(utc),Times.Once);
        repo.VerifyNoOtherCalls();
    }

    [Fact]
    public async Task COM03_SiguienteSolicitudNoConservaUnaOfertaModificada()
    {
        var utc=DateTime.UtcNow;
        var repo=new Mock<IDescuentoRepository>();
        var regla=new Descuento{Id=1,Nombre="QA",Tipo=TipoDescuento.Porcentaje,Valor=20,Activo=true};
        repo.Setup(x=>x.GetVigentesConRelacionesAsync(It.IsAny<DateTime>()))
            .ReturnsAsync(()=>new List<Descuento>{regla});
        Assert.Equal(80m,(await new PromocionPublicaService(repo.Object).ResolverAsync(1,null,100,utc))!.PrecioOferta);
        regla.Activo=false;
        Assert.Null(await new PromocionPublicaService(repo.Object).ResolverAsync(1,null,100,utc.AddSeconds(1)));
    }
}
