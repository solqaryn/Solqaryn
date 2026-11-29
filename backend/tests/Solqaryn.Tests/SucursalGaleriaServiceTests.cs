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

public sealed class SucursalGaleriaServiceTests
{
    private const int SucursalId = 4;
    private static readonly string Version = Guid.NewGuid().ToString("N");
    private static readonly string FotoA = Guid.NewGuid().ToString("N");
    private static readonly string FotoB = Guid.NewGuid().ToString("N");
    private readonly StorageTenantContext _tenant = StorageTenantContext.Desde(new UsuarioTenantScopeActual(2, 7, 1, "Admin", true));
    private readonly Mock<ISucursalRepository> _sucursales = new();
    private readonly Mock<ISucursalGaleriaRepository> _galerias = new();
    private readonly Mock<ISucursalGaleriaStorage> _storage = new();
    private readonly SucursalGaleriaService _service;

    public SucursalGaleriaServiceTests()
    {
        _sucursales.Setup(x => x.GetByIdAsync(SucursalId)).ReturnsAsync(
            new Sucursal { Id = SucursalId, EmpresaId = 7, Nombre = "Sucursal A", Activa = true });
        _galerias.Setup(x => x.ObtenerAsync(_tenant, SucursalId, It.IsAny<CancellationToken>()))
            .ReturnsAsync((SucursalGaleria?)null);
        _galerias.Setup(x => x.IntentarGuardarAsync(_tenant, It.IsAny<SucursalGaleria>(),
                It.IsAny<string>(), It.IsAny<int>(), It.IsAny<int>(), It.IsAny<CancellationToken>()))
            .ReturnsAsync(true);
        _storage.Setup(x => x.SubirAsync(_tenant, SucursalId, It.IsAny<string>(),
                It.IsAny<IFormFile>(), It.IsAny<CancellationToken>()))
            .ReturnsAsync("image/png");
        _storage.Setup(x => x.RetirarAsync(_tenant, SucursalId, It.IsAny<string>(), It.IsAny<CancellationToken>()))
            .Returns(Task.CompletedTask);
        _galerias.Setup(x => x.ConfirmarRetirosAsync(_tenant, SucursalId, It.IsAny<string>(),
                It.IsAny<IReadOnlyCollection<string>>(), It.IsAny<CancellationToken>()))
            .ReturnsAsync(true);
        _service = new SucursalGaleriaService(_sucursales.Object, _galerias.Object, _storage.Object,
            NullLogger<SucursalGaleriaService>.Instance);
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
        _galerias.Setup(x => x.ObtenerAsync(_tenant, SucursalId, It.IsAny<CancellationToken>()))
            .ReturnsAsync(new SucursalGaleria
            {
                EmpresaId = 7, SucursalId = SucursalId, Version = Version,
                ImagenesJson = JsonSerializer.Serialize(ids.Select(id => new { Id = id, ContentType = "image/png" }))
            });
    }

    private static ActualizarSucursalGaleriaDto Nuevas(int cantidad, long longitud = 3) => new()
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
        _storage.Setup(x => x.SubirAsync(_tenant, SucursalId, It.IsAny<string>(), It.IsAny<IFormFile>(), It.IsAny<CancellationToken>()))
            .Callback<StorageTenantContext, int, string, IFormFile, CancellationToken>((_, _, id, archivo, _) =>
            { ids.Add(id); ordenArchivos.Add(archivo); })
            .ReturnsAsync("image/png");
        var res = await _service.GuardarAsync(_tenant, SucursalId, dto, default);
        Assert.NotNull(res);
        Assert.Equal(5, res.Imagenes.Count);
        Assert.Equal(ids.ToArray(), res.Imagenes.Select(x => x.Id).ToArray());
        Assert.Equal(dto.Archivos.AsEnumerable().Reverse().ToArray(), ordenArchivos.ToArray());
        Assert.True(res.Imagenes[0].Portada);
        Assert.All(res.Imagenes.Skip(1), x => Assert.False(x.Portada));
        Assert.Equal(5, ids.Distinct().Count());
        Assert.DoesNotContain("Url", JsonSerializer.Serialize(res), StringComparison.OrdinalIgnoreCase);
        Assert.DoesNotContain("PublicId", JsonSerializer.Serialize(res), StringComparison.OrdinalIgnoreCase);
        _galerias.Verify(x => x.IntentarGuardarAsync(_tenant, It.Is<SucursalGaleria>(g =>
            g.EmpresaId == 7 && g.SucursalId == SucursalId && g.Version == res.Version), "", 0, 5,
            It.IsAny<CancellationToken>()), Times.Once);
    }

    [Fact]
    public async Task GaleriaOpcionalVacia_NoCreaFilaNiObjeto()
    {
        var res = await _service.GuardarAsync(_tenant, SucursalId, new(), default);
        Assert.NotNull(res);
        Assert.Empty(res.Imagenes);
        Assert.Equal("", res.Version);
        _storage.VerifyNoOtherCalls();
        _galerias.Verify(x => x.IntentarGuardarAsync(It.IsAny<StorageTenantContext>(), It.IsAny<SucursalGaleria>(),
            It.IsAny<string>(), It.IsAny<int>(), It.IsAny<int>(), It.IsAny<CancellationToken>()), Times.Never);
    }

    [Theory]
    [InlineData(8, false)]
    [InlineData(null, false)]
    [InlineData(7, true)]
    public async Task SucursalAjenaSinOwnerOEliminada_DeniegaLecturaEscrituraYDescarga(int? owner, bool eliminada)
    {
        _sucursales.Setup(x => x.GetByIdAsync(SucursalId)).ReturnsAsync(
            new Sucursal { Id = SucursalId, EmpresaId = owner, Eliminado = eliminada });
        Assert.Null(await _service.ObtenerAsync(_tenant, SucursalId, default));
        Assert.Null(await _service.GuardarAsync(_tenant, SucursalId, Nuevas(1), default));
        Assert.Null(await _service.ObtenerImagenAsync(_tenant, SucursalId, FotoA, default));
        _galerias.VerifyNoOtherCalls();
        _storage.VerifyNoOtherCalls();
    }

    [Fact]
    public async Task RechazaFilaDeOtraEmpresaAunqueRepositorioLaDevuelva()
    {
        _galerias.Setup(x => x.ObtenerAsync(_tenant, SucursalId, It.IsAny<CancellationToken>()))
            .ReturnsAsync(new SucursalGaleria { EmpresaId = 8, SucursalId = SucursalId, Version = Version });
        await Assert.ThrowsAsync<ForbiddenAccessException>(() => _service.ObtenerAsync(_tenant, SucursalId, default));
        _storage.VerifyNoOtherCalls();
    }

    [Theory]
    [InlineData(6, 3L)]
    [InlineData(1, 15L * 1024 * 1024 + 1)]
    [InlineData(2, 8L * 1024 * 1024)]
    [InlineData(1, 0L)]
    public async Task LimitesInvalidos_AntesDeProveedor(int cantidad, long longitud)
    {
        await Assert.ThrowsAsync<BusinessRuleException>(() => _service.GuardarAsync(_tenant, SucursalId,
            Nuevas(cantidad, longitud), default));
        _storage.VerifyNoOtherCalls();
    }

    [Fact]
    public async Task AdmiteQuinceMiBExactosEnUnaFoto()
    {
        var res = await _service.GuardarAsync(_tenant, SucursalId, Nuevas(1, 15L * 1024 * 1024), default);
        Assert.NotNull(res);
        Assert.Single(res.Imagenes);
        _storage.Verify(x => x.SubirAsync(_tenant, SucursalId, It.IsAny<string>(), It.IsAny<IFormFile>(),
            It.IsAny<CancellationToken>()), Times.Once);
    }

    [Fact]
    public async Task RechazaMimeYExtensionNoPermitidos()
    {
        var dto = Nuevas(1);
        dto.Archivos[0] = Imagen(3, "image/svg+xml", "foto.svg");
        await Assert.ThrowsAsync<BusinessRuleException>(() => _service.GuardarAsync(_tenant, SucursalId, dto, default));
        _storage.VerifyNoOtherCalls();
    }

    [Fact]
    public async Task VersionObsoletaOrdenAjenoRepetidoOArchivoOmitido_NoTocanStorage()
    {
        Existente(FotoA);
        await Assert.ThrowsAsync<BusinessRuleException>(() => _service.GuardarAsync(_tenant, SucursalId,
            new() { Version = "anterior", Orden = new() { "e:" + FotoA } }, default));
        await Assert.ThrowsAsync<BusinessRuleException>(() => _service.GuardarAsync(_tenant, SucursalId,
            new() { Version = Version, Orden = new() { "e:" + FotoB } }, default));
        await Assert.ThrowsAsync<BusinessRuleException>(() => _service.GuardarAsync(_tenant, SucursalId,
            new() { Version = Version, Orden = new() { "e:" + FotoA, "e:" + FotoA } }, default));
        await Assert.ThrowsAsync<BusinessRuleException>(() => _service.GuardarAsync(_tenant, SucursalId,
            new() { Version = Version, Orden = new() { "n:00" }, Archivos = new() { Imagen() } }, default));
        await Assert.ThrowsAsync<BusinessRuleException>(() => _service.GuardarAsync(_tenant, SucursalId,
            new() { Version = Version, Archivos = new() { Imagen() } }, default));
        _storage.VerifyNoOtherCalls();
    }

    [Fact]
    public async Task ReordenarYRetirar_ConfirmaVersionAntesDeBorradoFisico()
    {
        Existente(FotoA, FotoB);
        var confirmado = false;
        _galerias.Setup(x => x.IntentarGuardarAsync(_tenant, It.IsAny<SucursalGaleria>(), Version, 2, 1, It.IsAny<CancellationToken>()))
            .Callback<StorageTenantContext, SucursalGaleria, string, int, int, CancellationToken>((_, g, _, _, _, _) =>
            {
                Assert.Contains(FotoB, g.ImagenesJson);
                Assert.DoesNotContain(FotoA, g.ImagenesJson);
                Assert.Contains(FotoA, g.PendientesRetiroJson);
                confirmado = true;
            }).ReturnsAsync(true);
        _storage.Setup(x => x.RetirarAsync(_tenant, SucursalId, FotoA, It.IsAny<CancellationToken>()))
            .Callback(() => Assert.True(confirmado)).Returns(Task.CompletedTask);
        var res = await _service.GuardarAsync(_tenant, SucursalId,
            new() { Version = Version, Orden = new() { "e:" + FotoB } }, default);
        Assert.NotNull(res);
        Assert.Equal(FotoB, Assert.Single(res.Imagenes).Id);
        Assert.True(res.Imagenes[0].Portada);
        Assert.NotEqual(Version, res.Version);
        Assert.Equal(0, res.RetirosPendientes);
        _storage.Verify(x => x.RetirarAsync(_tenant, SucursalId, FotoA, It.IsAny<CancellationToken>()), Times.Once);
        _storage.Verify(x => x.RetirarAsync(_tenant, SucursalId, FotoB, It.IsAny<CancellationToken>()), Times.Never);
        _galerias.Verify(x => x.ConfirmarRetirosAsync(_tenant, SucursalId, res.Version,
            It.Is<IReadOnlyCollection<string>>(ids => ids.Count == 1 && ids.Contains(FotoA)), It.IsAny<CancellationToken>()), Times.Once);
    }

    [Fact]
    public async Task FalloDeRetiro_ConservaMarcaYNoPrometeEliminacion()
    {
        Existente(FotoA);
        _storage.Setup(x => x.RetirarAsync(_tenant, SucursalId, FotoA, It.IsAny<CancellationToken>()))
            .ThrowsAsync(new InvalidOperationException("fallo simulado"));
        var res = await _service.GuardarAsync(_tenant, SucursalId, new() { Version = Version }, default);
        Assert.NotNull(res);
        Assert.Empty(res.Imagenes);
        Assert.Equal(1, res.RetirosPendientes);
        _galerias.Verify(x => x.IntentarGuardarAsync(_tenant,
            It.Is<SucursalGaleria>(g => g.PendientesRetiroJson.Contains(FotoA)), Version, 1, 0, It.IsAny<CancellationToken>()), Times.Once);
        _galerias.Verify(x => x.ConfirmarRetirosAsync(It.IsAny<StorageTenantContext>(), It.IsAny<int>(), It.IsAny<string>(),
            It.IsAny<IReadOnlyCollection<string>>(), It.IsAny<CancellationToken>()), Times.Never);
    }

    [Fact]
    public async Task ReintentoSinCambios_ConfirmaRetirosPreviosSinNuevaVersion()
    {
        _galerias.Setup(x => x.ObtenerAsync(_tenant, SucursalId, It.IsAny<CancellationToken>()))
            .ReturnsAsync(new SucursalGaleria { EmpresaId = 7, SucursalId = SucursalId, Version = Version,
                PendientesRetiroJson = JsonSerializer.Serialize(new[] { FotoA }) });
        var res = await _service.GuardarAsync(_tenant, SucursalId, new() { Version = Version }, default);
        Assert.NotNull(res);
        Assert.Equal(Version, res.Version);
        Assert.Equal(0, res.RetirosPendientes);
        _storage.Verify(x => x.RetirarAsync(_tenant, SucursalId, FotoA, It.IsAny<CancellationToken>()), Times.Once);
        _galerias.Verify(x => x.IntentarGuardarAsync(It.IsAny<StorageTenantContext>(), It.IsAny<SucursalGaleria>(),
            It.IsAny<string>(), It.IsAny<int>(), It.IsAny<int>(), It.IsAny<CancellationToken>()), Times.Never);
    }

    [Fact]
    public async Task FalloCarga_CompensaSoloLosIdsNuevosIncluidoIntentoIncierto()
    {
        var ids = new List<string>();
        _storage.Setup(x => x.SubirAsync(_tenant, SucursalId, It.IsAny<string>(), It.IsAny<IFormFile>(), It.IsAny<CancellationToken>()))
            .Returns((StorageTenantContext _, int _, string id, IFormFile _, CancellationToken _) =>
            {
                ids.Add(id);
                return ids.Count == 1 ? Task.FromResult("image/png") :
                    Task.FromException<string>(new InvalidOperationException("fallo simulado"));
            });
        await Assert.ThrowsAsync<InvalidOperationException>(() => _service.GuardarAsync(_tenant, SucursalId, Nuevas(2), default));
        Assert.Equal(2, ids.Count);
        foreach (var id in ids)
            _storage.Verify(x => x.RetirarAsync(_tenant, SucursalId, id, It.IsAny<CancellationToken>()), Times.Once);
        _galerias.Verify(x => x.IntentarGuardarAsync(It.IsAny<StorageTenantContext>(), It.IsAny<SucursalGaleria>(),
            It.IsAny<string>(), It.IsAny<int>(), It.IsAny<int>(), It.IsAny<CancellationToken>()), Times.Never);
    }

    [Fact]
    public async Task ConflictoDefinitivo_CompensaNuevosSinBorrarVigentes()
    {
        Existente(FotoA);
        _galerias.Setup(x => x.IntentarGuardarAsync(_tenant, It.IsAny<SucursalGaleria>(), Version, 1, 1,
            It.IsAny<CancellationToken>())).ReturnsAsync(false);
        var dto = Nuevas(1);
        dto.Version = Version;
        await Assert.ThrowsAsync<BusinessRuleException>(() => _service.GuardarAsync(_tenant, SucursalId, dto, default));
        _storage.Verify(x => x.RetirarAsync(_tenant, SucursalId, It.Is<string>(id => id != FotoA),
            It.IsAny<CancellationToken>()), Times.Once);
        _storage.Verify(x => x.RetirarAsync(_tenant, SucursalId, FotoA, It.IsAny<CancellationToken>()), Times.Never);
    }

    [Fact]
    public async Task CommitIncierto_NoBorraObjetosPosiblementeReferenciados()
    {
        _galerias.Setup(x => x.IntentarGuardarAsync(_tenant, It.IsAny<SucursalGaleria>(), "", 0, 1,
            It.IsAny<CancellationToken>())).ThrowsAsync(new InvalidOperationException("commit incierto"));
        await Assert.ThrowsAsync<InvalidOperationException>(() => _service.GuardarAsync(_tenant, SucursalId, Nuevas(1), default));
        _storage.Verify(x => x.RetirarAsync(It.IsAny<StorageTenantContext>(), It.IsAny<int>(), It.IsAny<string>(),
            It.IsAny<CancellationToken>()), Times.Never);
    }

    [Fact]
    public async Task DescargaSoloIdVigente_ConFormatoValidado()
    {
        Existente(FotoA);
        using var stream = new MemoryStream(new byte[] { 1, 2, 3 });
        _storage.Setup(x => x.DescargarAsync(_tenant, SucursalId, FotoA, "image/png", It.IsAny<CancellationToken>()))
            .ReturnsAsync(new SucursalImagenContenido(stream, "image/png"));
        Assert.Null(await _service.ObtenerImagenAsync(_tenant, SucursalId, FotoB, default));
        Assert.Null(await _service.ObtenerImagenAsync(_tenant, SucursalId, "https://example.test/a", default));
        var res = await _service.ObtenerImagenAsync(_tenant, SucursalId, FotoA, default);
        Assert.NotNull(res);
        Assert.Same(stream, res.Contenido);
        _storage.Verify(x => x.DescargarAsync(It.IsAny<StorageTenantContext>(), It.IsAny<int>(), It.IsAny<string>(),
            It.IsAny<string>(), It.IsAny<CancellationToken>()), Times.Once);
    }

    [Fact]
    public async Task DescargaMimeDistinto_RechazaYLiberaStream()
    {
        Existente(FotoA);
        using var stream = new MemoryStream(new byte[] { 1, 2, 3 });
        _storage.Setup(x => x.DescargarAsync(_tenant, SucursalId, FotoA, "image/png", It.IsAny<CancellationToken>()))
            .ReturnsAsync(new SucursalImagenContenido(stream, "text/html"));
        await Assert.ThrowsAsync<BusinessRuleException>(() => _service.ObtenerImagenAsync(_tenant, SucursalId, FotoA, default));
        Assert.False(stream.CanRead);
    }

    [Fact]
    public async Task EstadoCorruptoOIdVigenteMarcadoParaRetiro_FallaCerrado()
    {
        _galerias.Setup(x => x.ObtenerAsync(_tenant, SucursalId, It.IsAny<CancellationToken>()))
            .ReturnsAsync(new SucursalGaleria
            {
                EmpresaId = 7, SucursalId = SucursalId, Version = Version,
                ImagenesJson = JsonSerializer.Serialize(new[] { new { Id = FotoA, ContentType = "image/png" } }),
                PendientesRetiroJson = JsonSerializer.Serialize(new[] { FotoA })
            });
        await Assert.ThrowsAsync<BusinessRuleException>(() => _service.ObtenerAsync(_tenant, SucursalId, default));
        await Assert.ThrowsAsync<BusinessRuleException>(() => _service.GuardarAsync(_tenant, SucursalId,
            new() { Version = Version }, default));
        _storage.VerifyNoOtherCalls();
    }
}
