using Solqaryn.Application.DTOs;
using Solqaryn.Application.Interfaces;
using Solqaryn.Application.Services;
using Moq;
using Solqaryn.Domain.Entities;
using Xunit;

namespace Solqaryn.Tests;

public sealed class TiendaBootstrapServiceTests
{
    [Fact]
    public async Task ObtenerAsync_ComponeContratoPublicoMinimoEnUnSoloCasoDeUso()
    {
        var empresa = new Mock<IEmpresaConfiguracionService>(MockBehavior.Strict);
        empresa.Setup(x => x.GetActivaAsync()).ReturnsAsync(new EmpresaConfiguracionDto
        {
            NombreComercial = "Storefront",
            Eslogan = "Compra fácil",
            Correo = "ventas@example.com",
            Telefono = "+50422000000",
            WhatsApp = null,
            LogoUrl = "https://cdn.example/logo.png",
            Moneda = "HNL",
            EncabezadoActivo = true,
            EncabezadoTexto = "Bienvenido",
            PiePaginaActivo = true,
            PiePaginaTexto = "Tienda",
            Copyright = "© 2026 Storefront",
            MostrarCopyright = true,
            UsarAnioAutomaticoCopyright = true
        });

        var tema = new Mock<ITemaVisualService>(MockBehavior.Strict);
        tema.Setup(x => x.GetAsync()).ReturnsAsync(new TemaVisualDto
        {
            ColorPrimario = "#111111",
            ColorSecundario = "#222222",
            ColorAcento = "#333333",
            FondoPrincipal = "#ffffff",
            FondoTarjetas = "#ffffff",
            MenuLateral = "#111111",
            BarraSuperior = "#ffffff",
            Encabezados = "#111111",
            BotonesPrincipales = "#111111",
            TextoPrincipal = "#111111",
            TextoSecundario = "#444444",
            ColorExito = "#008000",
            ColorAdvertencia = "#ffaa00",
            ColorError = "#cc0000",
            ColorInformacion = "#0066cc"
        });

        var categorias = new Mock<ICategoriaService>(MockBehavior.Strict);
        categorias.Setup(x => x.GetActivasAsync()).ReturnsAsync(new List<CategoriaDto>
        {
            new() { Id = 2, Nombre = "Audio", Descripcion = "Sonido", Activa = true },
            new() { Id = 1, Nombre = "Accesorios", Descripcion = "Complementos", Activa = true },
            new() { Id = 3, Nombre = "Cámaras", Activa = true },
            new() { Id = 4, Nombre = "Drones", Activa = true },
            new() { Id = 5, Nombre = "Gaming", Activa = true },
            new() { Id = 6, Nombre = "Hogar", Activa = true },
            new() { Id = 7, Nombre = "Zulu", Activa = true },
            new() { Id = 9, Nombre = "Oculta", Activa = false }
        });

        var catalogo = new Mock<ICatalogoPublicoService>(MockBehavior.Strict);
        catalogo.Setup(x => x.ObtenerDestacadosAsync(4, It.IsAny<CancellationToken>()))
            .ReturnsAsync(new List<TiendaProductoResumenDto>
            {
                new() { Id = 7, Slug = "laptop-7", Nombre = "Laptop", EsDestacado = true, Precio = 100m }
            });

        var sut = new TiendaBootstrapService(
            empresa.Object,
            tema.Object,
            categorias.Object,
            catalogo.Object);

        var resultado = await sut.ObtenerAsync();

        Assert.Equal("Storefront", resultado.Identidad.NombreComercial);
        Assert.Null(resultado.Identidad.WhatsApp);
        Assert.Equal("#111111", resultado.Tema.ColorPrimario);
        Assert.Equal(6, resultado.Categorias.Count);
        Assert.Equal("Accesorios", resultado.Categorias[0].Nombre);
        Assert.DoesNotContain(resultado.Categorias, categoria => categoria.Nombre == "Zulu");
        Assert.Null(resultado.Categorias[0].TotalProductos);
        Assert.Equal("laptop-7", Assert.Single(resultado.Destacados).Slug);
        empresa.VerifyAll();
        tema.VerifyAll();
        categorias.VerifyAll();
        catalogo.VerifyAll();
    }

    [Fact]
    public async Task Contacto_exige_propietario_y_respeta_borrado_en_la_misma_empresa()
    {
        var empresa = new Mock<IEmpresaConfiguracionService>(MockBehavior.Strict);
        empresa.Setup(x => x.GetActivaAsync()).ReturnsAsync(new EmpresaConfiguracionDto
        {
            NombreComercial = "QA",
            WhatsApp = "+50400000090"
        });
        var tema = new Mock<ITemaVisualService>();
        tema.Setup(x => x.GetAsync()).ReturnsAsync(new TemaVisualDto());
        var categorias = new Mock<ICategoriaService>();
        categorias.Setup(x => x.GetActivasAsync()).ReturnsAsync(new List<CategoriaDto>());
        var catalogo = new Mock<ICatalogoPublicoService>();
        catalogo.Setup(x => x.ObtenerDestacadosAsync(4, It.IsAny<CancellationToken>()))
            .ReturnsAsync(new List<TiendaProductoResumenDto>());
        var key = "empresa:11";
        var resolver = new Mock<IPublicStoreTenantKeyProvider>();
        resolver.Setup(x => x.GetTenantKeyAsync(It.IsAny<CancellationToken>())).ReturnsAsync(() => key);
        var fila = new ConfigEmpresa(11){Moneda="JPY",ZonaHoraria="Asia/Tokyo"};
        var regional = new Mock<ILocalizacionRegionalService>(MockBehavior.Strict);
        regional.Setup(x=>x.ResumenAsync(It.IsAny<ILocalizacionRegionalPropietario?>(),It.IsAny<string?>(),It.IsAny<CancellationToken>()))
            .ReturnsAsync((ILocalizacionRegionalPropietario? propietario,string? zona,CancellationToken _)=>
                propietario is ConfigEmpresa c && c.EmpresaId==11
                    ? new LocalizacionRegionalResumen(1,2,3,"ja-JP",zona,"QA","QA",false)
                    : new LocalizacionRegionalResumen(null,null,null,null,null,null,null,true));
        IdentidadVisualEmpresaCodec.AplicarConfig(fila,IdentidadVisualEmpresaCodec.Guardar(new IdentidadVisualEmpresaDto
        {
            WhatsApp = "+50400000011", Instagram = "https://www.instagram.com/qa-a", TikTok="https://www.tiktok.com/@qa-a"
        }));
        var configs = new Mock<IEmpresaConfiguracionRepository>();
        configs.Setup(x => x.GetTenantAsync(It.IsAny<int>(), It.IsAny<CancellationToken>())).ReturnsAsync(fila);
        var sut = new TiendaBootstrapService(empresa.Object, tema.Object, categorias.Object, catalogo.Object,
            tenantKeyProvider: resolver.Object, configuracionesTenant: configs.Object,regional:regional.Object);
        var a = (await sut.ObtenerAsync()).Identidad;
        Assert.Equal("JPY",a.Moneda);
        Assert.Equal("ja-JP",a.Locale);
        Assert.Equal("Asia/Tokyo",a.ZonaHoraria);
        Assert.Equal("+50400000011", a.WhatsApp);
        Assert.NotNull(a.Instagram);
        Assert.Equal("https://www.tiktok.com/@qa-a",a.TikTok);
        key = "empresa:12";
        var b = (await sut.ObtenerAsync()).Identidad;
        Assert.Equal("",b.Moneda);
        Assert.Null(b.Locale);
        Assert.Null(b.ZonaHoraria);
        Assert.Null(b.WhatsApp);
        Assert.Null(b.Instagram);
        Assert.Null(b.TikTok);
        key = "empresa:11";
        fila.IdentidadVisualJson = null; fila.WhatsApp=null; fila.Instagram=null; fila.TikTok=null;
        Assert.Null((await sut.ObtenerAsync()).Identidad.WhatsApp);
        key = "public-config:1";
        Assert.Null((await sut.ObtenerAsync()).Identidad.WhatsApp);
        configs.Verify(x => x.GetTenantAsync(11, It.IsAny<CancellationToken>()), Times.Exactly(4));
        configs.Verify(x => x.GetTenantAsync(12, It.IsAny<CancellationToken>()), Times.Exactly(2));
    }

    [Theory]
    [InlineData(false, false, false)]
    [InlineData(false, false, true)]
    [InlineData(true, false, false)]
    [InlineData(false, true, false)]
    [InlineData(true, true, false)]
    public async Task Publicacion_SeparaFalloDeCadaSeccionSinDarDatosDeOtraEmpresa(bool fallaCategorias, bool fallaDestacados, bool vacioLegitimo)
    {
        var categorias = new Mock<ICategoriaService>(MockBehavior.Strict);
        var cat = categorias.Setup(x => x.GetActivasAsync());
        if (fallaCategorias) cat.ThrowsAsync(new InvalidOperationException("lectura interrumpida"));
        else cat.ReturnsAsync(vacioLegitimo ? new List<CategoriaDto>() : new List<CategoriaDto> { new() { Id=12, Nombre="Categoría QA", Activa=true } });
        var catalogo = new Mock<ICatalogoPublicoService>(MockBehavior.Strict);
        var dest = catalogo.Setup(x => x.ObtenerDestacadosAsync(4, It.IsAny<CancellationToken>()));
        if (fallaDestacados) dest.ThrowsAsync(new InvalidOperationException("lectura interrumpida"));
        else dest.ReturnsAsync(vacioLegitimo ? new List<TiendaProductoResumenDto>() : new List<TiendaProductoResumenDto> { new() { Id=21, Slug="articulo-21", Nombre="Producto QA", EsDestacado=true } });
        var resolver = new Mock<IPublicStoreTenantKeyProvider>();
        resolver.Setup(x => x.GetTenantKeyAsync(It.IsAny<CancellationToken>())).ReturnsAsync("empresa:11");
        var empresas = new Mock<IEmpresaRepository>(MockBehavior.Strict);
        empresas.Setup(x => x.GetByIdAsync(11, It.IsAny<CancellationToken>())).ReturnsAsync(new Empresa("Empresa QA"));
        var configs = new Mock<IEmpresaConfiguracionRepository>(MockBehavior.Strict);
        configs.Setup(x => x.GetTenantAsync(11, It.IsAny<CancellationToken>())).ReturnsAsync(new ConfigEmpresa(11));
        var sut = new TiendaBootstrapService(Mock.Of<IEmpresaConfiguracionService>(MockBehavior.Strict),
            Mock.Of<ITemaVisualService>(MockBehavior.Strict), categorias.Object, catalogo.Object,
            tenantKeyProvider: resolver.Object, configuracionesTenant: configs.Object, empresas: empresas.Object);
        Assert.Null(await sut.ObtenerPublicacionAsync(12));
        var result = Assert.IsType<TiendaBootstrapDto>(await sut.ObtenerPublicacionAsync(11));
        Assert.Equal("Empresa QA", result.Identidad.NombreComercial);
        Assert.Equal(fallaCategorias, result.ErrorCategorias);
        Assert.Equal(fallaDestacados, result.ErrorDestacados);
        Assert.Equal(fallaCategorias || vacioLegitimo ? 0 : 1, result.Categorias.Count);
        Assert.Equal(fallaDestacados || vacioLegitimo ? 0 : 1, result.Destacados.Count);
        categorias.Verify(x => x.GetActivasAsync(), Times.Once);
        catalogo.Verify(x => x.ObtenerDestacadosAsync(4, It.IsAny<CancellationToken>()), Times.Once);
    }

    [Fact]
    public async Task Publicacion_NoConvierteCancelacionOAccesoDenegadoEnSeccionVacia()
    {
        var categorias = new Mock<ICategoriaService>(MockBehavior.Strict);
        var catalogo = new Mock<ICatalogoPublicoService>(MockBehavior.Strict);
        var resolver = new Mock<IPublicStoreTenantKeyProvider>();
        resolver.Setup(x => x.GetTenantKeyAsync(It.IsAny<CancellationToken>())).ReturnsAsync("empresa:11");
        var empresas = new Mock<IEmpresaRepository>();
        empresas.Setup(x => x.GetByIdAsync(11, It.IsAny<CancellationToken>())).ReturnsAsync(new Empresa("Empresa QA"));
        var configs = new Mock<IEmpresaConfiguracionRepository>();
        configs.Setup(x => x.GetTenantAsync(11, It.IsAny<CancellationToken>())).ReturnsAsync(new ConfigEmpresa(11));
        var sut = new TiendaBootstrapService(Mock.Of<IEmpresaConfiguracionService>(),
            Mock.Of<ITemaVisualService>(), categorias.Object, catalogo.Object,
            tenantKeyProvider: resolver.Object, configuracionesTenant: configs.Object, empresas: empresas.Object);
        categorias.Setup(x => x.GetActivasAsync()).ThrowsAsync(new OperationCanceledException());
        await Assert.ThrowsAnyAsync<OperationCanceledException>(() => sut.ObtenerPublicacionAsync(11));
        categorias.Setup(x => x.GetActivasAsync()).ThrowsAsync(new UnauthorizedAccessException());
        await Assert.ThrowsAsync<UnauthorizedAccessException>(() => sut.ObtenerPublicacionAsync(11));
        catalogo.VerifyNoOtherCalls();
    }
}
