using System.Text.Json;
using Microsoft.AspNetCore.Http;
using Microsoft.Extensions.Logging.Abstractions;
using Moq;
using Solqaryn.Application.DTOs;
using Solqaryn.Application.Exceptions;
using Solqaryn.Application.Interfaces;
using Solqaryn.Application.Services;
using Solqaryn.Domain.Entities;
using Xunit;

namespace Solqaryn.Tests;

public sealed class RegistroGaleriaServiceTests
{
    private static readonly RegistroGaleriaClave Clave = new(TipoRegistroGaleria.Almacen, 4);
    private static readonly string Version = Guid.NewGuid().ToString("N");
    private static readonly string FotoA = Guid.NewGuid().ToString("N");
    private static readonly string FotoB = Guid.NewGuid().ToString("N");
    private readonly StorageTenantContext _tenant = StorageTenantContext.Desde(new UsuarioTenantScopeActual(2, 7, 1, "Admin", true));
    private readonly Mock<IRegistroGaleriaPropiedad> _propiedad = new();
    private readonly Mock<IRegistroGaleriaRepository> _galerias = new();
    private readonly Mock<IRegistroGaleriaStorage> _storage = new();
    private readonly RegistroGaleriaService _service;

    public RegistroGaleriaServiceTests()
    {
        _propiedad.Setup(x => x.PerteneceAsync(_tenant, Clave, It.IsAny<CancellationToken>())).ReturnsAsync(true);
        _galerias.Setup(x => x.ObtenerAsync(_tenant, Clave, It.IsAny<CancellationToken>()))
            .ReturnsAsync((RegistroGaleriaEstado?)null);
        _galerias.Setup(x => x.IntentarGuardarAsync(_tenant, It.IsAny<RegistroGaleriaEstado>(),
                It.IsAny<string>(), It.IsAny<int>(), It.IsAny<int>(), It.IsAny<CancellationToken>()))
            .ReturnsAsync(true);
        _storage.Setup(x => x.SubirAsync(_tenant, Clave, It.IsAny<string>(),
                It.IsAny<IFormFile>(), It.IsAny<CancellationToken>()))
            .ReturnsAsync("image/png");
        _storage.Setup(x => x.RetirarAsync(_tenant, Clave, It.IsAny<string>(), It.IsAny<CancellationToken>()))
            .Returns(Task.CompletedTask);
        _galerias.Setup(x => x.ConfirmarRetirosAsync(_tenant, Clave, It.IsAny<string>(),
                It.IsAny<IReadOnlyCollection<string>>(), It.IsAny<CancellationToken>()))
            .ReturnsAsync(true);
        _service = new RegistroGaleriaService(_propiedad.Object, _galerias.Object, _storage.Object,
            NullLogger<RegistroGaleriaService>.Instance);
    }

    private static IFormFile Imagen(long longitud = 3, string tipo = "image/png", string nombre = "foto.png")
    {
        var archivo = new Mock<IFormFile>();
        archivo.SetupGet(x => x.Length).Returns(longitud);
        archivo.SetupGet(x => x.ContentType).Returns(tipo);
        archivo.SetupGet(x => x.FileName).Returns(nombre);
        return archivo.Object;
    }

    private void Existente(params string[] ids)
    {
        _galerias.Setup(x => x.ObtenerAsync(_tenant, Clave, It.IsAny<CancellationToken>()))
            .ReturnsAsync(new RegistroGaleriaEstado
            {
                EmpresaId = 7, Clave = Clave, Version = Version,
                ImagenesJson = JsonSerializer.Serialize(ids.Select(id => new { Id = id, ContentType = "image/png" }))
            });
    }

    private static ActualizarRegistroGaleriaDto Nuevas(int cantidad, long longitud = 3) => new()
    {
        Orden = Enumerable.Range(0, cantidad).Select(i => $"n:{i}").ToList(),
        Archivos = Enumerable.Range(0, cantidad).Select(_ => Imagen(longitud)).ToList()
    };

    [Fact]
    public async Task CincoFotos_OrdenPortada_YRespuestaSinLocator()
    {
        var dto = Nuevas(5);
        dto.Orden.Reverse();
        var ids = new List<string>();
        var ordenArchivos = new List<IFormFile>();
        _storage.Setup(x => x.SubirAsync(_tenant, Clave, It.IsAny<string>(), It.IsAny<IFormFile>(), It.IsAny<CancellationToken>()))
            .Callback<StorageTenantContext, RegistroGaleriaClave, string, IFormFile, CancellationToken>((_, _, id, archivo, _) =>
            { ids.Add(id); ordenArchivos.Add(archivo); })
            .ReturnsAsync("image/png");
        var res = await _service.GuardarAsync(_tenant, Clave, dto, default);
        Assert.NotNull(res);
        Assert.Equal(5, res.Imagenes.Count);
        Assert.Equal(ids.ToArray(), res.Imagenes.Select(x => x.Id).ToArray());
        Assert.Equal(dto.Archivos.AsEnumerable().Reverse().ToArray(), ordenArchivos.ToArray());
        Assert.True(res.Imagenes[0].Portada);
        Assert.All(res.Imagenes.Skip(1), x => Assert.False(x.Portada));
        Assert.Equal(5, ids.Distinct().Count());
        Assert.DoesNotContain("Url", JsonSerializer.Serialize(res), StringComparison.OrdinalIgnoreCase);
        Assert.DoesNotContain("PublicId", JsonSerializer.Serialize(res), StringComparison.OrdinalIgnoreCase);
        _galerias.Verify(x => x.IntentarGuardarAsync(_tenant, It.Is<RegistroGaleriaEstado>(g =>
            g.EmpresaId == 7 && g.Clave == Clave && g.Version == res.Version), "", 0, 5,
            It.IsAny<CancellationToken>()), Times.Once);
    }

    [Fact]
    public async Task GaleriaOpcionalVacia_NoCreaFilaNiObjeto()
    {
        var res = await _service.GuardarAsync(_tenant, Clave, new(), default);
        Assert.NotNull(res);
        Assert.Empty(res.Imagenes);
        Assert.Equal("", res.Version);
        _storage.VerifyNoOtherCalls();
        _galerias.Verify(x => x.IntentarGuardarAsync(It.IsAny<StorageTenantContext>(), It.IsAny<RegistroGaleriaEstado>(),
            It.IsAny<string>(), It.IsAny<int>(), It.IsAny<int>(), It.IsAny<CancellationToken>()), Times.Never);
    }

    [Theory]
    [InlineData(TipoRegistroGaleria.Almacen)]
    [InlineData(TipoRegistroGaleria.UbicacionAlmacen)]
    [InlineData(TipoRegistroGaleria.Proveedor)]
    [InlineData(TipoRegistroGaleria.Caja)]
    [InlineData(TipoRegistroGaleria.ActivoFijo)]
    public async Task RegistroAjenoOInexistente_DeniegaLecturaEscrituraYDescarga(TipoRegistroGaleria tipo)
    {
        var clave = new RegistroGaleriaClave(tipo, 4);
        _propiedad.Setup(x => x.PerteneceAsync(_tenant, clave, It.IsAny<CancellationToken>())).ReturnsAsync(false);
        Assert.Null(await _service.ObtenerAsync(_tenant, clave, default));
        Assert.Null(await _service.GuardarAsync(_tenant, clave, Nuevas(1), default));
        Assert.Null(await _service.ObtenerImagenAsync(_tenant, clave, FotoA, default));
        _galerias.VerifyNoOtherCalls();
        _storage.VerifyNoOtherCalls();
    }

    [Theory]
    [InlineData(TipoRegistroGaleria.Almacen, "almacenes/4/galeria")]
    [InlineData(TipoRegistroGaleria.UbicacionAlmacen, "ubicaciones-almacen/4/galeria")]
    [InlineData(TipoRegistroGaleria.Proveedor, "proveedores/4/galeria")]
    [InlineData(TipoRegistroGaleria.Caja, "cajas/4/galeria")]
    [InlineData(TipoRegistroGaleria.ActivoFijo, "activos-fijos/4/galeria")]
    public async Task CadaTipo_ConservaClaveYNamespace(TipoRegistroGaleria tipo, string segmento)
    {
        var clave = new RegistroGaleriaClave(tipo, 4);
        Assert.True(clave.EsValida);
        Assert.Equal("empresas/7/" + segmento, _tenant.ConstruirPrefijo(clave.SegmentoPrivado));
        _propiedad.Setup(x => x.PuedeEditarCajaAsync(_tenant, clave, It.IsAny<CancellationToken>())).ReturnsAsync(true);
        _propiedad.Setup(x => x.PuedeEditarActivoFijoAsync(_tenant, clave, It.IsAny<CancellationToken>())).ReturnsAsync(true);
        _propiedad.Setup(x => x.PerteneceAsync(_tenant, clave, It.IsAny<CancellationToken>())).ReturnsAsync(true);
        _galerias.Setup(x => x.ObtenerAsync(_tenant, clave, It.IsAny<CancellationToken>())).ReturnsAsync((RegistroGaleriaEstado?)null);
        _galerias.Setup(x => x.IntentarGuardarAsync(_tenant, It.Is<RegistroGaleriaEstado>(g => g.EmpresaId == 7 && g.Clave == clave),
            "", 0, 1, It.IsAny<CancellationToken>())).ReturnsAsync(true);
        _storage.Setup(x => x.SubirAsync(_tenant, clave, It.IsAny<string>(), It.IsAny<IFormFile>(), It.IsAny<CancellationToken>()))
            .ReturnsAsync("image/png");
        var res = await _service.GuardarAsync(_tenant, clave, Nuevas(1), default);
        Assert.NotNull(res);
        Assert.True(Assert.Single(res.Imagenes).Portada);
        _storage.Verify(x => x.SubirAsync(_tenant, clave, It.IsAny<string>(), It.IsAny<IFormFile>(), It.IsAny<CancellationToken>()), Times.Once);
    }

    [Theory]
    [InlineData(0, 4)]
    [InlineData(99, 4)]
    [InlineData(1, 0)]
    [InlineData(2, -1)]
    public async Task ClaveInvalida_NoConsultaAutoridadNiStorage(int tipo, int id)
    {
        var clave = new RegistroGaleriaClave((TipoRegistroGaleria)tipo, id);
        Assert.False(clave.EsValida);
        Assert.Throws<InvalidOperationException>(() => { _ = clave.SegmentoPrivado; });
        Assert.Null(await _service.ObtenerAsync(_tenant, clave, default));
        Assert.Null(await _service.GuardarAsync(_tenant, clave, Nuevas(1), default));
        Assert.Null(await _service.ObtenerImagenAsync(_tenant, clave, FotoA, default));
        _propiedad.VerifyNoOtherCalls();
        _galerias.VerifyNoOtherCalls();
        _storage.VerifyNoOtherCalls();
    }

    [Fact]
    public async Task IdNumericoCoincidente_DeOtroTipo_NoAutorizaFoto()
    {
        _galerias.Setup(x => x.ObtenerAsync(_tenant, Clave, It.IsAny<CancellationToken>()))
            .ReturnsAsync(new RegistroGaleriaEstado
            {
                EmpresaId = 7, Clave = new(TipoRegistroGaleria.Proveedor, Clave.RegistroId),
                Version = Version,
                ImagenesJson = JsonSerializer.Serialize(new[] { new { Id = FotoA, ContentType = "image/png" } })
            });
        await Assert.ThrowsAsync<ForbiddenAccessException>(() => _service.ObtenerImagenAsync(_tenant, Clave, FotoA, default));
        _storage.VerifyNoOtherCalls();
    }

    [Fact]
    public async Task RechazaFilaDeOtraEmpresaAunqueRepositorioLaDevuelva()
    {
        _galerias.Setup(x => x.ObtenerAsync(_tenant, Clave, It.IsAny<CancellationToken>()))
            .ReturnsAsync(new RegistroGaleriaEstado { EmpresaId = 8, Clave = Clave, Version = Version });
        await Assert.ThrowsAsync<ForbiddenAccessException>(() => _service.ObtenerAsync(_tenant, Clave, default));
        _storage.VerifyNoOtherCalls();
    }

    [Theory]
    [InlineData(6, 3L)]
    [InlineData(1, 15L * 1024 * 1024 + 1)]
    [InlineData(2, 8L * 1024 * 1024)]
    [InlineData(1, 0L)]
    public async Task LimitesInvalidos_AntesDeProveedor(int cantidad, long longitud)
    {
        await Assert.ThrowsAsync<BusinessRuleException>(() => _service.GuardarAsync(_tenant, Clave,
            Nuevas(cantidad, longitud), default));
        _storage.VerifyNoOtherCalls();
    }

    [Fact]
    public async Task AdmiteQuinceMiBExactosEnUnaFoto()
    {
        var res = await _service.GuardarAsync(_tenant, Clave, Nuevas(1, 15L * 1024 * 1024), default);
        Assert.NotNull(res);
        Assert.Single(res.Imagenes);
        _storage.Verify(x => x.SubirAsync(_tenant, Clave, It.IsAny<string>(), It.IsAny<IFormFile>(),
            It.IsAny<CancellationToken>()), Times.Once);
    }

    [Fact]
    public async Task RechazaMimeYExtensionNoPermitidos()
    {
        var dto = Nuevas(1);
        dto.Archivos[0] = Imagen(3, "image/svg+xml", "foto.svg");
        await Assert.ThrowsAsync<BusinessRuleException>(() => _service.GuardarAsync(_tenant, Clave, dto, default));
        _storage.VerifyNoOtherCalls();
    }

    [Fact]
    public async Task VersionObsoletaOrdenAjenoRepetidoOArchivoOmitido_NoTocanStorage()
    {
        Existente(FotoA);
        await Assert.ThrowsAsync<BusinessRuleException>(() => _service.GuardarAsync(_tenant, Clave,
            new() { Version = "anterior", Orden = new() { "e:" + FotoA } }, default));
        await Assert.ThrowsAsync<BusinessRuleException>(() => _service.GuardarAsync(_tenant, Clave,
            new() { Version = Version, Orden = new() { "e:" + FotoB } }, default));
        await Assert.ThrowsAsync<BusinessRuleException>(() => _service.GuardarAsync(_tenant, Clave,
            new() { Version = Version, Orden = new() { "e:" + FotoA, "e:" + FotoA } }, default));
        await Assert.ThrowsAsync<BusinessRuleException>(() => _service.GuardarAsync(_tenant, Clave,
            new() { Version = Version, Orden = new() { "n:00" }, Archivos = new() { Imagen() } }, default));
        await Assert.ThrowsAsync<BusinessRuleException>(() => _service.GuardarAsync(_tenant, Clave,
            new() { Version = Version, Archivos = new() { Imagen() } }, default));
        _storage.VerifyNoOtherCalls();
    }

    [Fact]
    public async Task ReordenarYRetirar_ConfirmaVersionAntesDeBorradoFisico()
    {
        Existente(FotoA, FotoB);
        var confirmado = false;
        _galerias.Setup(x => x.IntentarGuardarAsync(_tenant, It.IsAny<RegistroGaleriaEstado>(), Version, 2, 1, It.IsAny<CancellationToken>()))
            .Callback<StorageTenantContext, RegistroGaleriaEstado, string, int, int, CancellationToken>((_, g, _, _, _, _) =>
            {
                Assert.Contains(FotoB, g.ImagenesJson);
                Assert.DoesNotContain(FotoA, g.ImagenesJson);
                Assert.Contains(FotoA, g.PendientesRetiroJson);
                confirmado = true;
            }).ReturnsAsync(true);
        _storage.Setup(x => x.RetirarAsync(_tenant, Clave, FotoA, It.IsAny<CancellationToken>()))
            .Callback(() => Assert.True(confirmado)).Returns(Task.CompletedTask);
        var res = await _service.GuardarAsync(_tenant, Clave,
            new() { Version = Version, Orden = new() { "e:" + FotoB } }, default);
        Assert.NotNull(res);
        Assert.Equal(FotoB, Assert.Single(res.Imagenes).Id);
        Assert.True(res.Imagenes[0].Portada);
        Assert.NotEqual(Version, res.Version);
        Assert.Equal(0, res.RetirosPendientes);
        _storage.Verify(x => x.RetirarAsync(_tenant, Clave, FotoA, It.IsAny<CancellationToken>()), Times.Once);
        _storage.Verify(x => x.RetirarAsync(_tenant, Clave, FotoB, It.IsAny<CancellationToken>()), Times.Never);
        _galerias.Verify(x => x.ConfirmarRetirosAsync(_tenant, Clave, res.Version,
            It.Is<IReadOnlyCollection<string>>(ids => ids.Count == 1 && ids.Contains(FotoA)), It.IsAny<CancellationToken>()), Times.Once);
    }

    [Fact]
    public async Task FalloDeRetiro_ConservaMarcaYNoPrometeEliminacion()
    {
        Existente(FotoA);
        _storage.Setup(x => x.RetirarAsync(_tenant, Clave, FotoA, It.IsAny<CancellationToken>()))
            .ThrowsAsync(new InvalidOperationException("fallo simulado"));
        var res = await _service.GuardarAsync(_tenant, Clave, new() { Version = Version }, default);
        Assert.NotNull(res);
        Assert.Empty(res.Imagenes);
        Assert.Equal(1, res.RetirosPendientes);
        _galerias.Verify(x => x.IntentarGuardarAsync(_tenant,
            It.Is<RegistroGaleriaEstado>(g => g.PendientesRetiroJson.Contains(FotoA)), Version, 1, 0, It.IsAny<CancellationToken>()), Times.Once);
        _galerias.Verify(x => x.ConfirmarRetirosAsync(It.IsAny<StorageTenantContext>(), It.IsAny<RegistroGaleriaClave>(), It.IsAny<string>(),
            It.IsAny<IReadOnlyCollection<string>>(), It.IsAny<CancellationToken>()), Times.Never);
    }

    [Fact]
    public async Task ReintentoSinCambios_ConfirmaRetirosPreviosSinNuevaVersion()
    {
        _galerias.Setup(x => x.ObtenerAsync(_tenant, Clave, It.IsAny<CancellationToken>()))
            .ReturnsAsync(new RegistroGaleriaEstado { EmpresaId = 7, Clave = Clave, Version = Version,
                PendientesRetiroJson = JsonSerializer.Serialize(new[] { FotoA }) });
        var res = await _service.GuardarAsync(_tenant, Clave, new() { Version = Version }, default);
        Assert.NotNull(res);
        Assert.Equal(Version, res.Version);
        Assert.Equal(0, res.RetirosPendientes);
        _storage.Verify(x => x.RetirarAsync(_tenant, Clave, FotoA, It.IsAny<CancellationToken>()), Times.Once);
        _galerias.Verify(x => x.IntentarGuardarAsync(It.IsAny<StorageTenantContext>(), It.IsAny<RegistroGaleriaEstado>(),
            It.IsAny<string>(), It.IsAny<int>(), It.IsAny<int>(), It.IsAny<CancellationToken>()), Times.Never);
    }

    [Fact]
    public async Task FalloCarga_CompensaSoloLosIdsNuevosIncluidoIntentoIncierto()
    {
        var ids = new List<string>();
        _storage.Setup(x => x.SubirAsync(_tenant, Clave, It.IsAny<string>(), It.IsAny<IFormFile>(), It.IsAny<CancellationToken>()))
            .Returns((StorageTenantContext _, RegistroGaleriaClave _, string id, IFormFile _, CancellationToken _) =>
            {
                ids.Add(id);
                return ids.Count == 1 ? Task.FromResult("image/png") :
                    Task.FromException<string>(new InvalidOperationException("fallo simulado"));
            });
        await Assert.ThrowsAsync<InvalidOperationException>(() => _service.GuardarAsync(_tenant, Clave, Nuevas(2), default));
        Assert.Equal(2, ids.Count);
        foreach (var id in ids)
            _storage.Verify(x => x.RetirarAsync(_tenant, Clave, id, It.IsAny<CancellationToken>()), Times.Once);
        _galerias.Verify(x => x.IntentarGuardarAsync(It.IsAny<StorageTenantContext>(), It.IsAny<RegistroGaleriaEstado>(),
            It.IsAny<string>(), It.IsAny<int>(), It.IsAny<int>(), It.IsAny<CancellationToken>()), Times.Never);
    }

    [Fact]
    public async Task ConflictoDefinitivo_CompensaNuevosSinBorrarVigentes()
    {
        Existente(FotoA);
        _galerias.Setup(x => x.IntentarGuardarAsync(_tenant, It.IsAny<RegistroGaleriaEstado>(), Version, 1, 1,
            It.IsAny<CancellationToken>())).ReturnsAsync(false);
        var dto = Nuevas(1);
        dto.Version = Version;
        await Assert.ThrowsAsync<BusinessRuleException>(() => _service.GuardarAsync(_tenant, Clave, dto, default));
        _storage.Verify(x => x.RetirarAsync(_tenant, Clave, It.Is<string>(id => id != FotoA),
            It.IsAny<CancellationToken>()), Times.Once);
        _storage.Verify(x => x.RetirarAsync(_tenant, Clave, FotoA, It.IsAny<CancellationToken>()), Times.Never);
    }

    [Fact]
    public async Task CommitIncierto_NoBorraObjetosPosiblementeReferenciados()
    {
        _galerias.Setup(x => x.IntentarGuardarAsync(_tenant, It.IsAny<RegistroGaleriaEstado>(), "", 0, 1,
            It.IsAny<CancellationToken>())).ThrowsAsync(new InvalidOperationException("commit incierto"));
        await Assert.ThrowsAsync<InvalidOperationException>(() => _service.GuardarAsync(_tenant, Clave, Nuevas(1), default));
        _storage.Verify(x => x.RetirarAsync(It.IsAny<StorageTenantContext>(), It.IsAny<RegistroGaleriaClave>(), It.IsAny<string>(),
            It.IsAny<CancellationToken>()), Times.Never);
    }

    [Fact]
    public async Task DescargaSoloIdVigente_ConFormatoValidado()
    {
        Existente(FotoA);
        using var stream = new MemoryStream(new byte[] { 1, 2, 3 });
        _storage.Setup(x => x.DescargarAsync(_tenant, Clave, FotoA, "image/png", It.IsAny<CancellationToken>()))
            .ReturnsAsync(new RegistroImagenContenido(stream, "image/png"));
        Assert.Null(await _service.ObtenerImagenAsync(_tenant, Clave, FotoB, default));
        Assert.Null(await _service.ObtenerImagenAsync(_tenant, Clave, "https://example.test/a", default));
        var res = await _service.ObtenerImagenAsync(_tenant, Clave, FotoA, default);
        Assert.NotNull(res);
        Assert.Same(stream, res.Contenido);
        _storage.Verify(x => x.DescargarAsync(It.IsAny<StorageTenantContext>(), It.IsAny<RegistroGaleriaClave>(), It.IsAny<string>(),
            It.IsAny<string>(), It.IsAny<CancellationToken>()), Times.Once);
    }

    [Fact]
    public async Task DescargaMimeDistinto_RechazaYLiberaStream()
    {
        Existente(FotoA);
        using var stream = new MemoryStream(new byte[] { 1, 2, 3 });
        _storage.Setup(x => x.DescargarAsync(_tenant, Clave, FotoA, "image/png", It.IsAny<CancellationToken>()))
            .ReturnsAsync(new RegistroImagenContenido(stream, "text/html"));
        await Assert.ThrowsAsync<BusinessRuleException>(() => _service.ObtenerImagenAsync(_tenant, Clave, FotoA, default));
        Assert.False(stream.CanRead);
    }

    [Fact]
    public async Task EstadoCorruptoOIdVigenteMarcadoParaRetiro_FallaCerrado()
    {
        _galerias.Setup(x => x.ObtenerAsync(_tenant, Clave, It.IsAny<CancellationToken>()))
            .ReturnsAsync(new RegistroGaleriaEstado
            {
                EmpresaId = 7, Clave = Clave, Version = Version,
                ImagenesJson = JsonSerializer.Serialize(new[] { new { Id = FotoA, ContentType = "image/png" } }),
                PendientesRetiroJson = JsonSerializer.Serialize(new[] { FotoA })
            });
        await Assert.ThrowsAsync<BusinessRuleException>(() => _service.ObtenerAsync(_tenant, Clave, default));
        await Assert.ThrowsAsync<BusinessRuleException>(() => _service.GuardarAsync(_tenant, Clave,
            new() { Version = Version }, default));
        _storage.VerifyNoOtherCalls();
    }

    [Fact]
    public async Task ActivoInactivo_NoEnvioProveedor_NiEscritura()
    {
        var clave=new RegistroGaleriaClave(TipoRegistroGaleria.ActivoFijo,4);
        _propiedad.Setup(x=>x.PerteneceAsync(_tenant,clave,It.IsAny<CancellationToken>())).ReturnsAsync(true);
        _propiedad.Setup(x=>x.PuedeEditarActivoFijoAsync(_tenant,clave,It.IsAny<CancellationToken>())).ReturnsAsync(false);
        await Assert.ThrowsAsync<BusinessRuleException>(()=>_service.GuardarAsync(_tenant,clave,Nuevas(1),default));
        _storage.VerifyNoOtherCalls();
    }
    [Fact]
    public async Task CajaInactiva_NoEnvioProveedor_NiEscritura()
    {
        var clave=new RegistroGaleriaClave(TipoRegistroGaleria.Caja,4);
        _propiedad.Setup(x=>x.PerteneceAsync(_tenant,clave,It.IsAny<CancellationToken>())).ReturnsAsync(true);
        _propiedad.Setup(x=>x.PuedeEditarCajaAsync(_tenant,clave,It.IsAny<CancellationToken>())).ReturnsAsync(false);
        await Assert.ThrowsAsync<BusinessRuleException>(()=>_service.GuardarAsync(_tenant,clave,Nuevas(1),default));
        _storage.VerifyNoOtherCalls();
        _galerias.Verify(x=>x.IntentarGuardarAsync(It.IsAny<StorageTenantContext>(),It.IsAny<RegistroGaleriaEstado>(),It.IsAny<string>(),It.IsAny<int>(),It.IsAny<int>(),It.IsAny<CancellationToken>()),Times.Never);
    }
    [Fact]
    public async Task CajaInactiva_GaleriaVaciaOpcional_SinEscritura()
    {
        var clave=new RegistroGaleriaClave(TipoRegistroGaleria.Caja,4);
        _propiedad.Setup(x=>x.PerteneceAsync(_tenant,clave,It.IsAny<CancellationToken>())).ReturnsAsync(true);
        var res=await _service.GuardarAsync(_tenant,clave,new(),default);
        Assert.NotNull(res);
        Assert.Empty(res.Imagenes);
        _storage.VerifyNoOtherCalls();
        _propiedad.Verify(x=>x.PuedeEditarCajaAsync(_tenant,clave,It.IsAny<CancellationToken>()),Times.Never);
    }

    [Fact]
    public async Task CajaInactiva_ReintentaRetiradaPrevia_SinCambiarVersionNiFotos()
    {
        var clave=new RegistroGaleriaClave(TipoRegistroGaleria.Caja,4);
        _propiedad.Setup(x=>x.PerteneceAsync(_tenant,clave,It.IsAny<CancellationToken>())).ReturnsAsync(true);
        _propiedad.Setup(x=>x.PuedeEditarCajaAsync(_tenant,clave,It.IsAny<CancellationToken>())).ReturnsAsync(false);
        _galerias.Setup(x=>x.ObtenerAsync(_tenant,clave,It.IsAny<CancellationToken>())).ReturnsAsync(new RegistroGaleriaEstado
            {EmpresaId=7,Clave=clave,Version=Version,ImagenesJson=JsonSerializer.Serialize(new[]{new{Id=FotoB,ContentType="image/png"}}),PendientesRetiroJson=JsonSerializer.Serialize(new[]{FotoA})});
        _storage.Setup(x=>x.RetirarAsync(_tenant,clave,FotoA,It.IsAny<CancellationToken>())).Returns(Task.CompletedTask);
        _galerias.Setup(x=>x.ConfirmarRetirosAsync(_tenant,clave,Version,It.Is<IReadOnlyCollection<string>>(ids=>ids.Count==1&&ids.Contains(FotoA)),It.IsAny<CancellationToken>())).ReturnsAsync(true);
        var res=await _service.GuardarAsync(_tenant,clave,new(){Version=Version,Orden=new(){"e:"+FotoB}},default);
        Assert.NotNull(res);Assert.Equal(Version,res.Version);Assert.Equal(FotoB,Assert.Single(res.Imagenes).Id);Assert.Equal(0,res.RetirosPendientes);
        _storage.Verify(x=>x.RetirarAsync(_tenant,clave,FotoA,It.IsAny<CancellationToken>()),Times.Once);
        _storage.VerifyNoOtherCalls();
        _propiedad.Verify(x=>x.PuedeEditarCajaAsync(_tenant,clave,It.IsAny<CancellationToken>()),Times.Never);
        _galerias.Verify(x=>x.IntentarGuardarAsync(It.IsAny<StorageTenantContext>(),It.IsAny<RegistroGaleriaEstado>(),It.IsAny<string>(),It.IsAny<int>(),It.IsAny<int>(),It.IsAny<CancellationToken>()),Times.Never);
    }
}
