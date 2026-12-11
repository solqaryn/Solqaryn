using System.Net;
using System.Net.Http.Headers;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.WebUtilities;
using Microsoft.Extensions.Configuration;
using Solqaryn.Application.Exceptions;
using Solqaryn.Application.Interfaces;
using Solqaryn.Infrastructure.Services;
using Xunit;

namespace Solqaryn.Tests;

public sealed class QaCompraDocumentoPrivadoTests
{
    private const string FakeSecret = "local-transport-test-only";
    private const string Folder = "solqaryn_qa/solqaryn/compras/empresas/7/privados/";
    private static readonly StorageTenantContext Tenant = StorageTenantContext.Desde(new UsuarioTenantScopeActual(2, 7, 1, "QA", true));
    private static readonly StorageTenantContext Other = StorageTenantContext.Desde(new UsuarioTenantScopeActual(3, 8, 1, "QA", true));
    private static readonly byte[] Pdf = "%PDF-1.7 prueba descartable"u8.ToArray();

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

    private static FormFile File(byte[] bytes) => new(new MemoryStream(bytes), 0, bytes.Length, "archivo", "proveedor.pdf")
    { Headers = new HeaderDictionary(), ContentType = "application/pdf" };

    private static HttpResponseMessage Json(object data) => new(HttpStatusCode.OK)
    { Content = new StringContent(JsonSerializer.Serialize(data), Encoding.UTF8, "application/json") };

    private static void Verify(Dictionary<string, string> campos)
    {
        Assert.Equal("authenticated", campos["type"]);
        Assert.Equal("fake-key", campos["api_key"]);
        Assert.StartsWith(Folder, campos["public_id"]);
        var canonical = string.Join("&", campos.Where(p => p.Key is not ("signature" or "api_key"))
            .OrderBy(p => p.Key, StringComparer.Ordinal).Select(p => p.Key + "=" + p.Value));
        Assert.Equal(Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes(canonical + FakeSecret))).ToLowerInvariant(), campos["signature"]);
        Assert.DoesNotContain("proveedor", campos["public_id"]);
    }

    [Theory]
    [InlineData("authenticated", true)]
    [InlineData("upload", false)]
    public async Task AltaRawPrivada_ExigeAcuseDeEntregaYBytes(string tipo, bool valido)
    {
        string? locator = null;
        var downloads = 0;
        using var client = new HttpClient(new Transport(async (req, ct) =>
        {
            if (req.Method == HttpMethod.Get)
            {
                downloads++;
                Assert.Equal("/v1_1/fake-qa/raw/download", req.RequestUri!.AbsolutePath);
                var signed = QueryHelpers.ParseQuery(req.RequestUri.Query).ToDictionary(x => x.Key, x => x.Value.ToString());
                Verify(signed);
                Assert.Equal(locator, signed["public_id"]);
                var content = new ByteArrayContent(Pdf);
                content.Headers.ContentType = new MediaTypeHeaderValue("application/octet-stream");
                return new HttpResponseMessage(HttpStatusCode.OK) { Content = content };
            }
            Assert.Equal("/v1_1/fake-qa/raw/upload", req.RequestUri!.AbsolutePath);
            var campos = new Dictionary<string, string>();
            foreach (var part in Assert.IsType<MultipartFormDataContent>(req.Content))
            {
                var name = part.Headers.ContentDisposition!.Name!.Trim('"');
                if (name == "file")
                {
                    Assert.Equal(Pdf, await part.ReadAsByteArrayAsync(ct));
                    Assert.Equal("comprobante.pdf", part.Headers.ContentDisposition.FileName!.Trim('"'));
                }
                else campos.Add(name, await part.ReadAsStringAsync(ct));
            }
            Verify(campos);
            Assert.EndsWith(".pdf", campos["public_id"]);
            Assert.Equal("false", campos["overwrite"]);
            locator = campos["public_id"];
            return Json(new { public_id = locator, type = tipo, resource_type = "raw", bytes = Pdf.Length });
        }));
        var svc = new CloudinaryCompraDocumentoPrivado(Config(), client);
        if (!valido)
        {
            await Assert.ThrowsAsync<BusinessRuleException>(() => svc.SubirAsync(Tenant, File(Pdf), default));
            Assert.Equal(0, downloads);
            return;
        }
        var stored = await svc.SubirAsync(Tenant, File(Pdf), default);
        Assert.Equal(1, downloads);
        Assert.Equal("raw-authenticated", stored.ResourceType);
        Assert.Equal("private:v1:" + stored.PublicId, stored.Url);
        Assert.DoesNotContain("https://", stored.Url);
        Assert.Equal(Pdf.Length, stored.SizeBytes);
    }

    [Theory]
    [InlineData("missing", true)]
    [InlineData("altered", true)]
    [InlineData("wrong-mime", true)]
    [InlineData("altered", false)]
    public async Task AltaNoVerificable_CompensaSoloRecursoNuevo(string failure, bool cleanupConfirmed)
    {
        string? locator = null;
        var steps = new List<string>();
        using var client = new HttpClient(new Transport(async (req, ct) =>
        {
            var action = req.RequestUri!.Segments.Last();
            steps.Add(action);
            if (action == "upload")
            {
                var campos = new Dictionary<string, string>();
                foreach (var part in Assert.IsType<MultipartFormDataContent>(req.Content))
                {
                    var name = part.Headers.ContentDisposition!.Name!.Trim('"');
                    if (name != "file") campos.Add(name, await part.ReadAsStringAsync(ct));
                }
                Verify(campos);
                locator = campos["public_id"];
                return Json(new { public_id = locator, type = "authenticated", resource_type = "raw", bytes = Pdf.Length });
            }
            if (action == "download")
            {
                var signed = QueryHelpers.ParseQuery(req.RequestUri.Query).ToDictionary(x => x.Key, x => x.Value.ToString());
                Verify(signed);
                Assert.Equal(locator, signed["public_id"]);
                if (failure == "missing") return new HttpResponseMessage(HttpStatusCode.NotFound);
                var altered = Pdf.ToArray();
                if (failure == "altered") altered[^1] ^= 1;
                var content = new ByteArrayContent(altered);
                content.Headers.ContentType = new MediaTypeHeaderValue(failure == "wrong-mime" ? "text/html" : "application/pdf");
                return new HttpResponseMessage(HttpStatusCode.OK) { Content = content };
            }
            Assert.Equal("destroy", action);
            var fields = QueryHelpers.ParseQuery("?" + await req.Content!.ReadAsStringAsync(ct))
                .ToDictionary(x => x.Key, x => x.Value.ToString());
            Verify(fields);
            Assert.Equal(locator, fields["public_id"]);
            Assert.Equal("true", fields["invalidate"]);
            return Json(new { result = cleanupConfirmed ? "ok" : "denied" });
        }));
        var svc = new CloudinaryCompraDocumentoPrivado(Config(), client);
        var error = await Assert.ThrowsAsync<BusinessRuleException>(() => svc.SubirAsync(Tenant, File(Pdf), default));
        Assert.Equal(new[] { "upload", "download", "destroy" }, steps);
        if (!cleanupConfirmed) Assert.Contains("conciliación", error.Message);
    }

    [Fact]
    public async Task DescargaYRetiro_Privados_FirmaServidorYSeparaEmpresas()
    {
        var locator = Folder + Guid.NewGuid().ToString("N") + ".pdf";
        var calls = 0;
        using var client = new HttpClient(new Transport(async (req, ct) =>
        {
            calls++;
            var campos = req.Method == HttpMethod.Get
                ? QueryHelpers.ParseQuery(req.RequestUri!.Query).ToDictionary(x => x.Key, x => x.Value.ToString())
                : QueryHelpers.ParseQuery("?" + await req.Content!.ReadAsStringAsync(ct)).ToDictionary(x => x.Key, x => x.Value.ToString());
            Verify(campos);
            Assert.Equal(locator, campos["public_id"]);
            if (req.Method == HttpMethod.Get)
            {
                Assert.Equal("/v1_1/fake-qa/raw/download", req.RequestUri!.AbsolutePath);
                Assert.True(req.Headers.CacheControl!.NoStore);
                Assert.InRange(long.Parse(campos["expires_at"]) - long.Parse(campos["timestamp"]), 0, 60);
                var data = new ByteArrayContent(Pdf);
                data.Headers.ContentType = new MediaTypeHeaderValue("application/octet-stream");
                return new HttpResponseMessage(HttpStatusCode.OK) { Content = data };
            }
            Assert.Equal("/v1_1/fake-qa/raw/destroy", req.RequestUri!.AbsolutePath);
            return Json(new { result = "ok" });
        }));
        var svc = new CloudinaryCompraDocumentoPrivado(Config(), client);
        await Assert.ThrowsAsync<ForbiddenAccessException>(() => svc.DescargarAsync(Other, "private:v1:" + locator, default));
        await Assert.ThrowsAsync<ForbiddenAccessException>(() => svc.RetirarAsync(Other, locator, default));
        await Assert.ThrowsAsync<ForbiddenAccessException>(() => svc.RetirarAsync(Tenant, Folder + "../otro.pdf", default));
        Assert.Equal(0, calls);
        var result = await svc.DescargarAsync(Tenant, "private:v1:" + locator, default);
        Assert.NotNull(result);
        await using var contenido = result.Value.Contenido;
        Assert.Equal("application/pdf", result.Value.ContentType);
        Assert.Equal(Pdf.Length, contenido.Length);
        await svc.RetirarAsync(Tenant, locator, default);
        Assert.Equal(2, calls);
    }

    [Fact]
    public async Task RechazaRedireccionFirmaDeArchivoInvalidaYPrefijoAjeno()
    {
        var locator = Folder + Guid.NewGuid().ToString("N") + ".pdf";
        var calls = 0;
        using var client = new HttpClient(new Transport((_, _) =>
        {
            calls++;
            return Task.FromResult(new HttpResponseMessage(HttpStatusCode.Redirect)
            { Headers = { Location = new Uri("https://example.invalid/externo") } });
        }));
        Assert.Throws<BusinessRuleException>(() => new CloudinaryCompraDocumentoPrivado(Config("solqaryn_prod"), client));
        var svc = new CloudinaryCompraDocumentoPrivado(Config(), client);
        await Assert.ThrowsAsync<BusinessRuleException>(() => svc.SubirAsync(Tenant, File("no es pdf"u8.ToArray()), default));
        Assert.Equal(0, calls);
        await Assert.ThrowsAsync<BusinessRuleException>(() => svc.DescargarAsync(Tenant, "private:v1:" + locator, default));
        Assert.Equal(1, calls);
    }
}
