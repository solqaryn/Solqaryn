using System.Net;
using System.Net.Http.Headers;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.WebUtilities;
using Microsoft.Extensions.Configuration;
using SkiaSharp;
using Solqaryn.Application.Exceptions;
using Solqaryn.Application.Interfaces;
using Solqaryn.Infrastructure.Services;
using Solqaryn.Domain.Entities;
using Xunit;

namespace Solqaryn.Tests;

public sealed class RegistroGaleriaStorageTests
{
    private const string FakeSecret = "only-for-local-transport-tests";
    private static readonly string Foto = Guid.NewGuid().ToString("N");
    private static readonly StorageTenantContext Tenant = StorageTenantContext.Desde(new UsuarioTenantScopeActual(2, 7, 1, "QA", true));
    private static readonly RegistroGaleriaClave Clave = new(TipoRegistroGaleria.Almacen, 4);
    private static string Locator => $"solqaryn_qa/solqaryn/empresas/7/almacenes/4/galeria/{Foto}";
    private sealed class Transport(Func<HttpRequestMessage, CancellationToken, Task<HttpResponseMessage>> handler) : HttpMessageHandler
    {
        protected override Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken cancellationToken) =>
            handler(request, cancellationToken);
    }

    private static IConfiguration Config(string prefix = "solqaryn_qa") => new ConfigurationBuilder().AddInMemoryCollection(
        new Dictionary<string, string?>
        {
            ["Cloudinary:CloudName"] = "fake-qa",
            ["Cloudinary:ApiKey"] = "fake-key",
            ["Cloudinary:ApiSecret"] = FakeSecret,
            ["Cloudinary:EnvironmentPrefix"] = prefix
        }).Build();

    private static byte[] Png()
    {
        using var bitmap = new SKBitmap(64, 32, SKColorType.Rgba8888, SKAlphaType.Premul);
        bitmap.Erase(SKColors.CornflowerBlue);
        using var image = SKImage.FromBitmap(bitmap);
        using var data = image.Encode(SKEncodedImageFormat.Png, 100);
        return data.ToArray();
    }

    private static FormFile File(byte[] bytes) => new(new MemoryStream(bytes), 0, bytes.Length, "foto", "foto.png")
    { Headers = new HeaderDictionary(), ContentType = "image/png" };

    private static HttpResponseMessage Json(object data) => new(HttpStatusCode.OK)
    { Content = new StringContent(JsonSerializer.Serialize(data), Encoding.UTF8, "application/json") };

    private static void VerifySignature(Dictionary<string, string> campos, string? locator = null)
    {
        Assert.Equal("fake-key", campos["api_key"]);
        Assert.Equal("authenticated", campos["type"]);
        Assert.Equal(locator ?? Locator, campos["public_id"]);
        var sorted = string.Join("&", campos.Where(x => x.Key is not ("signature" or "api_key" or "file"))
            .OrderBy(x => x.Key, StringComparer.Ordinal).Select(x => x.Key + "=" + x.Value));
        Assert.Equal(Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes(sorted + FakeSecret))).ToLowerInvariant(),
            campos["signature"]);
        Assert.DoesNotContain(FakeSecret, sorted);
    }

    [Fact]
    public async Task UploadAutenticado_ValidaLocatorFirmaTipo_YRechazaRespuestaPublica()
    {
        var respuestaPublica = false;
        using var client = new HttpClient(new Transport(async (req, ct) =>
        {
            Assert.Equal(HttpMethod.Post, req.Method);
            Assert.Equal("https://api.cloudinary.com/v1_1/fake-qa/image/upload", req.RequestUri!.AbsoluteUri);
            var parts = Assert.IsType<MultipartFormDataContent>(req.Content);
            var campos = new Dictionary<string, string>();
            foreach (var part in parts)
            {
                var name = part.Headers.ContentDisposition!.Name!.Trim('"');
                if (name == "file")
                {
                    Assert.Equal("image/png", part.Headers.ContentType!.MediaType);
                    var bytes = await part.ReadAsByteArrayAsync(ct);
                    using var stream = new MemoryStream(bytes);
                    using var codec = SKCodec.Create(stream);
                    Assert.NotNull(codec);
                    Assert.Equal(64, codec.Info.Width);
                }
                else campos.Add(name, await part.ReadAsStringAsync(ct));
            }
            VerifySignature(campos);
            Assert.Equal("false", campos["overwrite"]);
            return Json(new { public_id = Locator, type = respuestaPublica ? "upload" : "authenticated", resource_type = "image", format = "png" });
        }));
        var storage = new CloudinaryRegistroGaleriaStorage(Config(), client);
        Assert.Equal("image/png", await storage.SubirAsync(Tenant, Clave, Foto, File(Png()), default));
        respuestaPublica = true;
        await Assert.ThrowsAsync<BusinessRuleException>(() => storage.SubirAsync(Tenant, Clave, Foto, File(Png()), default));
    }

    [Fact]
    public async Task DescargaPrivada_SoloFirmaServidor_YValidaBytes()
    {
        var contenidoValido = true;
        using var client = new HttpClient(new Transport((req, _) =>
        {
            Assert.Equal(HttpMethod.Get, req.Method);
            Assert.Equal("/v1_1/fake-qa/image/download", req.RequestUri!.AbsolutePath);
            var campos = QueryHelpers.ParseQuery(req.RequestUri.Query).ToDictionary(x => x.Key, x => x.Value.ToString());
            VerifySignature(campos);
            Assert.Equal("png", campos["format"]);
            Assert.True(long.Parse(campos["expires_at"]) >= long.Parse(campos["timestamp"]));
            Assert.True(req.Headers.CacheControl!.NoStore);
            var content = new ByteArrayContent(contenidoValido ? Png() : "not a png"u8.ToArray());
            content.Headers.ContentType = new MediaTypeHeaderValue("image/png");
            return Task.FromResult(new HttpResponseMessage(HttpStatusCode.OK) { Content = content });
        }));
        var storage = new CloudinaryRegistroGaleriaStorage(Config(), client);
        var foto = await storage.DescargarAsync(Tenant, Clave, Foto, "image/png", default);
        Assert.NotNull(foto);
        await using (foto.Contenido)
        {
            Assert.Equal("image/png", foto.ContentType);
            Assert.True(foto.Contenido.Length > 0);
        }
        contenidoValido = false;
        await Assert.ThrowsAsync<BusinessRuleException>(() => storage.DescargarAsync(Tenant, Clave, Foto, "image/png", default));
    }

    [Theory]
    [InlineData("ok", true)]
    [InlineData("not found", true)]
    [InlineData("denied", false)]
    public async Task RetiroSoloConfirmado_OAusente(string result, bool aceptado)
    {
        using var client = new HttpClient(new Transport(async (req, ct) =>
        {
            Assert.Equal("/v1_1/fake-qa/image/destroy", req.RequestUri!.AbsolutePath);
            var campos = QueryHelpers.ParseQuery("?" + await req.Content!.ReadAsStringAsync(ct))
                .ToDictionary(x => x.Key, x => x.Value.ToString());
            VerifySignature(campos);
            Assert.Equal("true", campos["invalidate"]);
            return Json(new { result });
        }));
        var storage = new CloudinaryRegistroGaleriaStorage(Config(), client);
        if (aceptado) await storage.RetirarAsync(Tenant, Clave, Foto, default);
        else await Assert.ThrowsAsync<BusinessRuleException>(() => storage.RetirarAsync(Tenant, Clave, Foto, default));
    }

    [Fact]
    public async Task PrefijoIncorrecto_ReferenciaExterna_MimeFalso_NoContactanProveedor()
    {
        var llamadas = 0;
        using var client = new HttpClient(new Transport((_, _) =>
        {
            llamadas++;
            return Task.FromResult(Json(new { result = "ok" }));
        }));
        Assert.Throws<BusinessRuleException>(() => new CloudinaryRegistroGaleriaStorage(Config(""), client));
        Assert.Throws<BusinessRuleException>(() => new CloudinaryRegistroGaleriaStorage(Config("solqaryn_prod"), client));
        var storage = new CloudinaryRegistroGaleriaStorage(Config(), client);
        await Assert.ThrowsAsync<ForbiddenAccessException>(() => storage.RetirarAsync(Tenant, Clave, "../otro", default));
        await Assert.ThrowsAsync<BusinessRuleException>(() => storage.SubirAsync(Tenant, Clave, Foto, File("MZ"u8.ToArray()), default));
        Assert.Equal(0, llamadas);
    }

    [Theory]
    [InlineData(TipoRegistroGaleria.Almacen, "almacenes")]
    [InlineData(TipoRegistroGaleria.UbicacionAlmacen, "ubicaciones-almacen")]
    [InlineData(TipoRegistroGaleria.Proveedor, "proveedores")]
    public async Task MismoIdEnTiposYEmpresas_UsaLocatorsAisladosEnLasTresOperaciones(TipoRegistroGaleria tipo, string segmento)
    {
        var clave = new RegistroGaleriaClave(tipo, 4);
        var otroTenant = StorageTenantContext.Desde(new UsuarioTenantScopeActual(3, 8, 1, "QA", true));
        var esperado = $"solqaryn_qa/solqaryn/empresas/7/{segmento}/4/galeria/{Foto}";
        var esperadoOtro = $"solqaryn_qa/solqaryn/empresas/8/{segmento}/4/galeria/{Foto}";
        var locators = new List<string>();
        var devolverLocatorAjeno = false;
        using var client = new HttpClient(new Transport(async (req, ct) =>
        {
            Dictionary<string, string> campos;
            if (req.Content is MultipartFormDataContent parts)
            {
                campos = new Dictionary<string, string>();
                foreach (var part in parts)
                {
                    var name = part.Headers.ContentDisposition!.Name!.Trim('"');
                    if (name != "file") campos.Add(name, await part.ReadAsStringAsync(ct));
                }
            }
            else if (req.Method == HttpMethod.Get)
                campos = QueryHelpers.ParseQuery(req.RequestUri!.Query).ToDictionary(x => x.Key, x => x.Value.ToString());
            else
                campos = QueryHelpers.ParseQuery("?" + await req.Content!.ReadAsStringAsync(ct))
                    .ToDictionary(x => x.Key, x => x.Value.ToString());
            var objetivo = locators.Count < 3 ? esperado : esperadoOtro;
            VerifySignature(campos, objetivo);
            locators.Add(campos["public_id"]);
            if (req.RequestUri!.AbsolutePath.EndsWith("/upload", StringComparison.Ordinal))
                return Json(new { public_id = devolverLocatorAjeno ? esperado : objetivo, type = "authenticated", resource_type = "image", format = "png" });
            if (req.Method == HttpMethod.Get)
            {
                var content = new ByteArrayContent(Png());
                content.Headers.ContentType = new MediaTypeHeaderValue("image/png");
                return new HttpResponseMessage(HttpStatusCode.OK) { Content = content };
            }
            return Json(new { result = "ok" });
        }));
        var storage = new CloudinaryRegistroGaleriaStorage(Config(), client);
        Assert.Equal("image/png", await storage.SubirAsync(Tenant, clave, Foto, File(Png()), default));
        var descargada = await storage.DescargarAsync(Tenant, clave, Foto, "image/png", default);
        Assert.NotNull(descargada);
        await descargada.Contenido.DisposeAsync();
        await storage.RetirarAsync(Tenant, clave, Foto, default);
        Assert.Equal("image/png", await storage.SubirAsync(otroTenant, clave, Foto, File(Png()), default));
        descargada = await storage.DescargarAsync(otroTenant, clave, Foto, "image/png", default);
        Assert.NotNull(descargada);
        await descargada.Contenido.DisposeAsync();
        await storage.RetirarAsync(otroTenant, clave, Foto, default);
        devolverLocatorAjeno = true;
        await Assert.ThrowsAsync<BusinessRuleException>(() => storage.SubirAsync(otroTenant, clave, Foto, File(Png()), default));
        Assert.Equal(new[] { esperado, esperado, esperado, esperadoOtro, esperadoOtro, esperadoOtro, esperadoOtro }, locators);
    }

    [Theory]
    [InlineData(0, 4)]
    [InlineData(99, 4)]
    [InlineData(1, 0)]
    [InlineData(2, -1)]
    public async Task ClaveInvalida_NoContactaProveedor(int tipo, int id)
    {
        var llamadas = 0;
        using var client = new HttpClient(new Transport((_, _) =>
        {
            llamadas++;
            return Task.FromResult(Json(new { result = "ok" }));
        }));
        var storage = new CloudinaryRegistroGaleriaStorage(Config(), client);
        var clave = new RegistroGaleriaClave((TipoRegistroGaleria)tipo, id);
        await Assert.ThrowsAsync<ForbiddenAccessException>(() => storage.SubirAsync(Tenant, clave, Foto, File(Png()), default));
        await Assert.ThrowsAsync<ForbiddenAccessException>(() => storage.DescargarAsync(Tenant, clave, Foto, "image/png", default));
        await Assert.ThrowsAsync<ForbiddenAccessException>(() => storage.RetirarAsync(Tenant, clave, Foto, default));
        Assert.Equal(0, llamadas);
    }

    [Fact]
    public async Task DescargaRechazaRedireccion_YRespuestaMayorAlLimite()
    {
        var redireccion = true;
        using var client = new HttpClient(new Transport((_, _) =>
        {
            if (redireccion)
            {
                var response = new HttpResponseMessage(HttpStatusCode.Redirect);
                response.Headers.Location = new Uri("https://example.invalid/otro");
                return Task.FromResult(response);
            }
            var content = new ByteArrayContent(new byte[4 * 1024 * 1024 + 1]);
            content.Headers.ContentType = new MediaTypeHeaderValue("image/png");
            return Task.FromResult(new HttpResponseMessage(HttpStatusCode.OK) { Content = content });
        }));
        var storage = new CloudinaryRegistroGaleriaStorage(Config(), client);
        await Assert.ThrowsAsync<BusinessRuleException>(() => storage.DescargarAsync(Tenant, Clave, Foto, "image/png", default));
        redireccion = false;
        await Assert.ThrowsAsync<BusinessRuleException>(() => storage.DescargarAsync(Tenant, Clave, Foto, "image/png", default));
    }
}
