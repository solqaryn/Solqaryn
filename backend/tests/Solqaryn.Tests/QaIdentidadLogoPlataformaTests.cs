using System.Security.Claims;
using Microsoft.AspNetCore.Http;
using Microsoft.Extensions.Configuration;
using Moq;
using Solqaryn.Application.Exceptions;
using Solqaryn.Application.Interfaces;
using Solqaryn.Application.Services;
using Solqaryn.Domain.Entities;
using Solqaryn.Domain.Enums;
using Solqaryn.Infrastructure.Services;
using Xunit;

namespace Solqaryn.Tests;

public sealed class QaIdentidadLogoPlataformaTests
{
    private static CloudinaryImageStorageService Storage(bool plataforma, bool permitido)
    {
        var claims = new List<Claim> { new("sub", "1") };
        if (plataforma) claims.Add(new("sesionPlataforma", "true"));
        else claims.Add(new("empresaEntrada", "9"));
        var context = new DefaultHttpContext { User = new ClaimsPrincipal(new ClaimsIdentity(claims, "qa")) };
        var scope = new Mock<IUsuarioScopeService>();
        scope.Setup(s => s.TienePermisoPlataformaAsync(ModuloSistema.ConfiguracionPlataforma,
            AccionPermiso.Editar, It.IsAny<CancellationToken>())).ReturnsAsync(permitido);
        var configuracion = new ConfigurationBuilder().AddInMemoryCollection(new Dictionary<string,string?>
        {
            ["Cloudinary:CloudName"] = "qa_fixture",
            ["Cloudinary:ApiKey"] = "isolated-key",
            ["Cloudinary:ApiSecret"] = "isolated-secret",
            ["Cloudinary:EnvironmentPrefix"] = "qa_fixture"
        }).Build();
        return new CloudinaryImageStorageService(configuracion,
            new HttpContextAccessor { HttpContext = context }, scope.Object);
    }

    [Theory]
    [InlineData("qa_fixture/solqaryn/productos/plataforma/logo/real_1", true)]
    [InlineData("qa_fixture/solqaryn/productos/empresas/9/real_1", false)]
    [InlineData("solqaryn/productos/plataforma/logo/real_1", false)]
    [InlineData("qa_fixture/solqaryn/productos/plataforma/logo/../otro", false)]
    [InlineData("qa_fixture/solqaryn/productos/plataforma/logo/real%2f1", false)]
    public void Ownership_Requires_Exact_Platform_And_Environment(string publicId, bool expected)
        => Assert.Equal(expected, Storage(true,true).EsLogoPlataformaAdministrado(publicId));

    [Theory]
    [InlineData(false, true)]
    [InlineData(true, false)]
    public async Task Upload_Rejects_NonPlatform_Or_NoGrant_Before_Provider(bool plataforma, bool permitido)
    {
        await Assert.ThrowsAsync<ForbiddenAccessException>(() =>
            Storage(plataforma, permitido).UploadPlataformaLogoAsync(Logo()));
    }

    [Fact]
    public async Task Platform_Cannot_Delete_Tenant_Logo()
    {
        await Assert.ThrowsAsync<ForbiddenAccessException>(() =>
            Storage(true,true).DeletePlataformaLogoAsync("qa_fixture/solqaryn/productos/empresas/9/real_1"));
    }

    [Fact]
    public async Task Global_Save_Uses_Only_Platform_Storage_And_Preserves_Legacy_Locator()
    {
        var config = new EmpresaConfiguracion { Activa = true, LogoUrl = "https://example.test/legacy.png", LogoPublicId = "legacy/empresa/logo" };
        var repo = new Mock<IEmpresaConfiguracionRepository>();
        repo.Setup(r => r.GetActivaAsync()).ReturnsAsync(config);
        repo.Setup(r => r.SaveChangesAsync()).ReturnsAsync(true);
        var storage = new Mock<IImageStorageService>(MockBehavior.Strict);
        storage.Setup(r => r.UploadPlataformaLogoAsync(It.IsAny<IFormFile>()))
            .ReturnsAsync(("https://example.test/platform.png", "qa/plataforma/logo/nuevo"));
        storage.Setup(r => r.EsLogoPlataformaAdministrado("legacy/empresa/logo")).Returns(false);
        var service = new EmpresaConfiguracionService(repo.Object, storage.Object, Mock.Of<IAuditoriaService>());
        var dto = await service.UpdateLogoAsync(Logo());
        Assert.Equal("https://example.test/platform.png", dto.LogoUrl);
        Assert.Equal("qa/plataforma/logo/nuevo", config.LogoPublicId);
        storage.Verify(r => r.UploadPlataformaLogoAsync(It.IsAny<IFormFile>()), Times.Once);
        storage.Verify(r => r.EsLogoPlataformaAdministrado("legacy/empresa/logo"), Times.Once);
        storage.VerifyNoOtherCalls();
        repo.Verify(r => r.SaveChangesAsync(), Times.Once);
    }

    private static IFormFile Logo() => new FormFile(new MemoryStream(new byte[]{1,2,3}), 0, 3, "logo", "logo.png")
    { Headers = new HeaderDictionary(), ContentType = "image/png" };
}
