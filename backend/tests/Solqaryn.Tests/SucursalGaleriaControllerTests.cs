using System.Reflection;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;
using Microsoft.Extensions.Configuration;
using Moq;
using Solqaryn.API.Controllers;
using Solqaryn.API.Filters;
using Solqaryn.Application.Common;
using Solqaryn.Application.DTOs;
using Solqaryn.Application.Exceptions;
using Solqaryn.Application.Interfaces;
using Solqaryn.Domain.Enums;
using Xunit;

namespace Solqaryn.Tests;

public sealed class SucursalGaleriaControllerTests
{
    private const string FotoId = "1234567890abcdef1234567890abcdef";
    private static (SucursalGaleriaController Controller, Mock<ISucursalGaleriaService> Galerias,
        Mock<IUsuarioScopeService> Usuarios, Mock<IServiceProvider> Services, DefaultHttpContext Http)
        Crear(bool habilitada = true, string prefijo = "solqaryn_qa")
    {
        var config = new ConfigurationBuilder().AddInMemoryCollection(new Dictionary<string, string?>
        {
            ["SucursalGaleria:Enabled"] = habilitada ? "true" : "false",
            ["Cloudinary:EnvironmentPrefix"] = prefijo
        }).Build();
        var galerias = new Mock<ISucursalGaleriaService>(MockBehavior.Strict);
        var usuarios = new Mock<IUsuarioScopeService>(MockBehavior.Strict);
        usuarios.Setup(x => x.ObtenerActualAsync(7, It.IsAny<CancellationToken>()))
            .ReturnsAsync(new UsuarioTenantScopeActual(2, 7, 1, "QA", true));
        var services = new Mock<IServiceProvider>(MockBehavior.Strict);
        services.Setup(x => x.GetService(typeof(ISucursalGaleriaService))).Returns(galerias.Object);
        var http = new DefaultHttpContext();
        http.Items["SOLQARYN_AUTHORIZED_EMPRESA_ID"] = 7;
        var controller = new SucursalGaleriaController(config, usuarios.Object, services.Object)
        {
            ControllerContext = new ControllerContext { HttpContext = http }
        };
        return (controller, galerias, usuarios, services, http);
    }

    [Theory]
    [InlineData(false, "solqaryn_qa")]
    [InlineData(true, "solqaryn_prod")]
    public async Task InactivaONoQA_NoResuelveAdaptadores(bool habilitada, string prefijo)
    {
        var (controller, galerias, _, services, http) = Crear(habilitada, prefijo);
        foreach (var resultado in new[]
        {
            await controller.Obtener(4, 7, default),
            await controller.Guardar(4, 7, new ActualizarSucursalGaleriaDto(), default),
            await controller.Descargar(4, 7, FotoId, default)
        })
            Assert.Equal(503, Assert.IsType<ObjectResult>(resultado).StatusCode);
        galerias.VerifyNoOtherCalls();
        services.VerifyNoOtherCalls();
        Assert.Contains("no-store", http.Response.Headers.CacheControl.ToString());
    }

    [Fact]
    public async Task EmpresaDeRutaAjenaOSinAutoridad_DeniegaAntesDeConsultar()
    {
        var (controller, galerias, usuarios, services, http) = Crear();
        await Assert.ThrowsAsync<ForbiddenAccessException>(() => controller.Obtener(4, 8, default));
        await Assert.ThrowsAsync<ForbiddenAccessException>(() => controller.Guardar(4, 8, new(), default));
        await Assert.ThrowsAsync<ForbiddenAccessException>(() => controller.Descargar(4, 8, FotoId, default));
        http.Items.Clear();
        await Assert.ThrowsAsync<ForbiddenAccessException>(() => controller.Obtener(4, 7, default));
        galerias.VerifyNoOtherCalls();
        usuarios.VerifyNoOtherCalls();
        services.VerifyNoOtherCalls();
    }

    [Fact]
    public async Task MembresiaRevocada_NoAccedeAGaleria()
    {
        var (controller, galerias, usuarios, services, _) = Crear();
        usuarios.Setup(x => x.ObtenerActualAsync(7, It.IsAny<CancellationToken>()))
            .ReturnsAsync((UsuarioTenantScopeActual?)null);
        await Assert.ThrowsAsync<ForbiddenAccessException>(() => controller.Obtener(4, 7, default));
        galerias.VerifyNoOtherCalls();
        services.VerifyNoOtherCalls();
    }

    [Fact]
    public async Task LecturaYGuardado_UsanScopeVerificado_NoDevuelvenLocators()
    {
        var (controller, galerias, _, _, _) = Crear();
        var galeria = new SucursalGaleriaDto(FotoId, new[] { new SucursalImagenDto(FotoId, true) }, 0);
        var dto = new ActualizarSucursalGaleriaDto { Version = FotoId, Orden = new() { "e:" + FotoId } };
        galerias.Setup(x => x.ObtenerAsync(It.Is<StorageTenantContext>(t => t.EmpresaId == 7 && t.UsuarioId == 2), 4,
            It.IsAny<CancellationToken>())).ReturnsAsync(galeria);
        galerias.Setup(x => x.GuardarAsync(It.Is<StorageTenantContext>(t => t.EmpresaId == 7 && t.UsuarioId == 2), 4, dto,
            It.IsAny<CancellationToken>())).ReturnsAsync(galeria);
        foreach (var resultado in new[] { await controller.Obtener(4, 7, default), await controller.Guardar(4, 7, dto, default) })
        {
            var response = Assert.IsType<ApiResponse<SucursalGaleriaDto>>(Assert.IsType<OkObjectResult>(resultado).Value);
            Assert.True(response.Success);
            Assert.Same(galeria, response.Data);
            var json = System.Text.Json.JsonSerializer.Serialize(response);
            Assert.DoesNotContain("Url", json, StringComparison.OrdinalIgnoreCase);
            Assert.DoesNotContain("PublicId", json, StringComparison.OrdinalIgnoreCase);
        }
        galerias.VerifyAll();
    }

    [Fact]
    public async Task DescargaPrivada_StreamSinRedireccionYNoStore()
    {
        var (controller, galerias, _, _, http) = Crear();
        using var stream = new MemoryStream(new byte[] { 1, 2, 3 });
        galerias.Setup(x => x.ObtenerImagenAsync(It.Is<StorageTenantContext>(t => t.EmpresaId == 7), 4, FotoId,
            It.IsAny<CancellationToken>())).ReturnsAsync(new SucursalImagenContenido(stream, "image/png"));
        var file = Assert.IsType<FileStreamResult>(await controller.Descargar(4, 7, FotoId, default));
        Assert.Equal("image/png", file.ContentType);
        Assert.Same(stream, file.FileStream);
        Assert.False(file.EnableRangeProcessing);
        Assert.Contains("no-store", http.Response.Headers.CacheControl.ToString());
        Assert.Equal("nosniff", http.Response.Headers["X-Content-Type-Options"].ToString());
        Assert.False(http.Response.Headers.ContainsKey("Location"));
    }

    [Fact]
    public async Task FotoAusenteOFormatoInseguro_NoEntregaContenido()
    {
        var (controller, galerias, _, _, _) = Crear();
        galerias.Setup(x => x.ObtenerImagenAsync(It.IsAny<StorageTenantContext>(), 4, FotoId,
            It.IsAny<CancellationToken>())).ReturnsAsync((SucursalImagenContenido?)null);
        Assert.IsType<NotFoundObjectResult>(await controller.Descargar(4, 7, FotoId, default));
        using var stream = new MemoryStream(new byte[] { 1, 2, 3 });
        galerias.Setup(x => x.ObtenerImagenAsync(It.IsAny<StorageTenantContext>(), 4, FotoId,
            It.IsAny<CancellationToken>())).ReturnsAsync(new SucursalImagenContenido(stream, "text/html"));
        await Assert.ThrowsAsync<BusinessRuleException>(() => controller.Descargar(4, 7, FotoId, default));
        Assert.False(stream.CanRead);
    }

    [Theory]
    [InlineData(5, true)]
    [InlineData(6, false)]
    public async Task MultipartReal_AdmiteCincoFotosYRechazaExceso(int cantidad, bool valido)
    {
        var limites = typeof(SucursalGaleriaController).GetMethod(nameof(SucursalGaleriaController.Guardar))!
            .GetCustomAttribute<RequestFormLimitsAttribute>()!;
        using var multipart = new MultipartFormDataContent("solqaryn-qa-regresion-multipart");
        multipart.Add(new StringContent(FotoId), "Version");
        for (var i = 0; i < cantidad; i++)
            multipart.Add(new StringContent($"n:{i}"), "Orden");
        for (var i = 0; i < cantidad; i++)
        {
            var archivo = new ByteArrayContent(new byte[] { 137, 80, 78, 71, 13, 10, 26, 10 });
            archivo.Headers.ContentType = new System.Net.Http.Headers.MediaTypeHeaderValue("image/png");
            multipart.Add(archivo, "Archivos", $"foto-{i}.png");
        }
        // Ejercita el parser HTTP real, no un DTO construido a mano.
        var bytes = await multipart.ReadAsByteArrayAsync();
        using var body = new MemoryStream(bytes);
        var http = new DefaultHttpContext();
        http.Request.ContentType = multipart.Headers.ContentType!.ToString();
        http.Request.ContentLength = bytes.Length;
        http.Request.Body = body;
        var parser = new Microsoft.AspNetCore.Http.Features.FormFeature(http.Request,
            new Microsoft.AspNetCore.Http.Features.FormOptions
            {
                ValueCountLimit = limites.ValueCountLimit,
                MultipartBodyLengthLimit = limites.MultipartBodyLengthLimit
            });
        if (!valido)
        {
            await Assert.ThrowsAsync<InvalidDataException>(() => parser.ReadFormAsync(CancellationToken.None));
            return;
        }
        var form = await parser.ReadFormAsync(CancellationToken.None);
        Assert.Equal(FotoId, form["Version"].ToString());
        Assert.Equal(cantidad, form["Orden"].Count);
        Assert.Equal(cantidad, form.Files.Count);
        Assert.All(form.Files, archivo => Assert.Equal("Archivos", archivo.Name));
        Assert.Equal(Enumerable.Range(0, cantidad).Select(i => $"n:{i}").ToArray(),
            form["Orden"].ToArray());
    }

    [Fact]
    public void ContratoHttp_AutenticacionRbacEmpresaYLimiteMultipart()
    {
        var tipo = typeof(SucursalGaleriaController);
        Assert.NotNull(tipo.GetCustomAttribute<AuthorizeAttribute>());
        Assert.Null(tipo.GetCustomAttribute<AllowAnonymousAttribute>());
        Assert.True(tipo.GetCustomAttribute<ResponseCacheAttribute>()!.NoStore);
        Assert.Equal("sucursales/{sucursalId:int}/galeria/empresas/{empresaId:int}", tipo.GetCustomAttribute<RouteAttribute>()!.Template);
        foreach (var (nombre, accion) in new[]
        {
            (nameof(SucursalGaleriaController.Obtener), AccionPermiso.Ver),
            (nameof(SucursalGaleriaController.Guardar), AccionPermiso.Editar),
            (nameof(SucursalGaleriaController.Descargar), AccionPermiso.Ver)
        })
        {
            var method = tipo.GetMethod(nombre)!;
            Assert.True(method.GetCustomAttribute<RequierePermisoAttribute>()!.VincularEmpresaRuta);
            var metadata = method.CustomAttributes.Single(x => x.AttributeType == typeof(RequierePermisoAttribute));
            Assert.Equal((int)ModuloSistema.Sucursales, Convert.ToInt32(metadata.ConstructorArguments[0].Value));
            Assert.Equal((int)accion, Convert.ToInt32(metadata.ConstructorArguments[1].Value));
            Assert.Null(method.GetCustomAttribute<AllowAnonymousAttribute>());
        }
        var guardar = tipo.GetMethod(nameof(SucursalGaleriaController.Guardar))!;
        Assert.Contains("multipart/form-data", guardar.GetCustomAttribute<ConsumesAttribute>()!.ContentTypes);
        Assert.Equal(ActualizarSucursalGaleriaDto.MaxRequestBytes,
            guardar.GetCustomAttribute<RequestFormLimitsAttribute>()!.MultipartBodyLengthLimit);
        Assert.Equal(11, guardar.GetCustomAttribute<RequestFormLimitsAttribute>()!.ValueCountLimit);
        Assert.Equal(ActualizarSucursalGaleriaDto.MaxRequestBytes,
            Convert.ToInt64(guardar.CustomAttributes.Single(x => x.AttributeType == typeof(RequestSizeLimitAttribute)).ConstructorArguments[0].Value));
    }
}
