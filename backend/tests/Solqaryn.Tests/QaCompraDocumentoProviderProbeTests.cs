using System.Net;
using System.Net.Http.Headers;
using System.Text;
using System.Text.Json;
using Microsoft.AspNetCore.WebUtilities;
using Microsoft.Extensions.Configuration;
using Solqaryn.API.Configuration;
using Solqaryn.Application.Interfaces;
using Solqaryn.Application.Exceptions;
using Solqaryn.Infrastructure.Services;
using Microsoft.AspNetCore.Http;
using Xunit;

namespace Solqaryn.Tests;

public sealed class QaCompraDocumentoProviderProbeTests
{
    private const string Sha = "0123456789abcdef0123456789abcdef01234567";
    private static readonly DateTimeOffset Now = DateTimeOffset.FromUnixTimeSeconds(1_800_000_000);
    private static IConfiguration Config(string? activation = null, string prefix = "solqaryn_qa",
        string cloud = "riyrzmob", string host = "solqaryn.onrender.com", string migrations = "false")
        => new ConfigurationBuilder().AddInMemoryCollection(new Dictionary<string, string?>
        {
            ["Diagnostics:CloudinaryCertificationOnStartup"] = activation,
            ["AllowedHosts"] = host,
            ["AppSettings:BackendPublicUrl"] = "https://solqaryn.onrender.com",
            ["Database:ApplyMigrationsOnStartup"] = migrations,
            ["Cloudinary:CloudName"] = cloud,
            ["Cloudinary:EnvironmentPrefix"] = prefix,
            ["Cloudinary:ApiKey"] = "fake-key",
            ["Cloudinary:ApiSecret"] = "fake-secret"
        }).Build();

    private static string Arm(string sha = Sha, long seconds = 600) =>
        $"lote21-private-v1:{sha}:{Now.ToUnixTimeSeconds() + seconds}";

    [Fact]
    public void Activacion_ExigeRenderQA_SHA_VentanaYConfiguracionExacta()
    {
        bool Allowed(IConfiguration c, bool render = true, string env = "Staging",
            string? contract = "Staging", string? sha = Sha) =>
            QaCompraDocumentoProviderProbe.Autorizado(render, contract, env, c, sha, Now);
        Assert.True(Allowed(Config(Arm())));
        Assert.False(Allowed(Config()));
        Assert.False(Allowed(Config("true")));
        Assert.False(Allowed(Config(Arm(seconds: 0))));
        Assert.False(Allowed(Config(Arm(seconds: 901))));
        Assert.False(Allowed(Config(Arm(new string('a', 40)))));
        Assert.False(Allowed(Config(Arm()), sha: null));
        Assert.False(Allowed(Config(Arm()), render: false));
        Assert.False(Allowed(Config(Arm()), env: "Production"));
        Assert.False(Allowed(Config(Arm()), contract: null));
        Assert.False(Allowed(Config(Arm(), prefix: "solqaryn_prod")));
        Assert.False(Allowed(Config(Arm(), cloud: "other")));
        Assert.False(Allowed(Config(Arm(), host: "wrong.invalid")));
        Assert.False(Allowed(Config(Arm(), migrations: "true")));
    }

    private sealed class Provider(bool exposeAnonymous = false) : HttpMessageHandler
    {
        internal Dictionary<string, byte[]> Assets { get; } = new();
        internal int Uploads { get; private set; }
        internal int Downloads { get; private set; }
        internal int Deletes { get; private set; }
        internal int Anonymous { get; private set; }
        internal int Pings { get; private set; }

        private static HttpResponseMessage Json(object body) => new(HttpStatusCode.OK)
        { Content = new StringContent(JsonSerializer.Serialize(body), Encoding.UTF8, "application/json") };

        protected override async Task<HttpResponseMessage> SendAsync(HttpRequestMessage r, CancellationToken ct)
        {
            var u = r.RequestUri!;
            if (u.Host == "res.cloudinary.com")
            {
                Anonymous++;
                Assert.Null(r.Headers.Authorization);
                Assert.Empty(u.Query);
                return new HttpResponseMessage(exposeAnonymous ? HttpStatusCode.OK : HttpStatusCode.Forbidden);
            }
            Assert.Equal("api.cloudinary.com", u.Host);
            var action = u.Segments.Last();
            if (action == "ping")
            {
                Pings++;
                Assert.Equal("Basic", r.Headers.Authorization!.Scheme);
                return Json(new { status = "ok" });
            }
            if (action == "upload")
            {
                Uploads++;
                var fields = new Dictionary<string, string>();
                byte[]? bytes = null;
                foreach (var part in Assert.IsType<MultipartFormDataContent>(r.Content))
                {
                    var name = part.Headers.ContentDisposition!.Name!.Trim('"');
                    if (name == "file") bytes = await part.ReadAsByteArrayAsync(ct);
                    else fields.Add(name, await part.ReadAsStringAsync(ct));
                }
                Assert.NotNull(bytes);
                Assert.Equal("authenticated", fields["type"]);
                Assert.Equal("false", fields["overwrite"]);
                Assert.StartsWith("solqaryn_qa/solqaryn/compras/empresas/2147483647/privados/", fields["public_id"]);
                Assert.True(Assets.TryAdd(fields["public_id"], bytes!));
                return Json(new { public_id = fields["public_id"], type = "authenticated", resource_type = "raw", bytes = bytes!.Length });
            }
            var q = QueryHelpers.ParseQuery(r.Method == HttpMethod.Get ? u.Query : "?" + await r.Content!.ReadAsStringAsync(ct));
            var id = q["public_id"].ToString();
            Assert.Equal("authenticated", q["type"].ToString());
            Assert.StartsWith("solqaryn_qa/solqaryn/compras/empresas/2147483647/privados/", id);
            if (action == "destroy")
            {
                Deletes++;
                return Json(new { result = Assets.Remove(id) ? "ok" : "not found" });
            }
            Assert.Equal("download", action);
            Downloads++;
            if (!Assets.TryGetValue(id, out var data)) return new HttpResponseMessage(HttpStatusCode.NotFound);
            var content = new ByteArrayContent(data);
            content.Headers.ContentType = new MediaTypeHeaderValue("application/octet-stream");
            return new HttpResponseMessage(HttpStatusCode.OK) { Content = content };
        }
    }

    [Fact]
    public async Task RecorridoSintetico_ExigePrivacidadBytesYRetiroDeAmbosArchivos()
    {
        using var provider = new Provider();
        using var http = new HttpClient(provider);
        string? stage = null;
        await QaCompraDocumentoProviderProbe.VerificarAsync(Config(), http, default, s => stage = s);
        Assert.Equal("complete", stage);
        Assert.Equal(1, provider.Pings);
        Assert.Equal(2, provider.Uploads);
        Assert.Equal(6, provider.Downloads);
        Assert.Equal(4, provider.Anonymous);
        Assert.Equal(2, provider.Deletes);
        Assert.Empty(provider.Assets);
    }

    [Fact]
    public async Task EntregaAnonimaInvalida_ImpideCertificacionYRetiraRecursoNuevo()
    {
        using var provider = new Provider(exposeAnonymous: true);
        using var http = new HttpClient(provider);
        string? stage = null;
        await Assert.ThrowsAsync<InvalidOperationException>(() =>
            QaCompraDocumentoProviderProbe.VerificarAsync(Config(), http, default, s => stage = s));
        Assert.Equal("pdf_anonymous", stage);
        Assert.Equal(1, provider.Uploads);
        Assert.Equal(1, provider.Deletes);
        Assert.Empty(provider.Assets);
    }

    [Fact]
    public async Task BindingAjeno_NoEjecutaNingunaOperacion()
    {
        using var provider = new Provider();
        using var http = new HttpClient(provider);
        await Assert.ThrowsAsync<InvalidOperationException>(() =>
            QaCompraDocumentoProviderProbe.VerificarAsync(Config(cloud: "other"), http, default));
        Assert.Equal(0, provider.Pings);
        Assert.Equal(0, provider.Uploads);
        Assert.Empty(provider.Assets);
    }

    [Fact]
    public async Task AdaptadorDeNegocio_AltaLecturaRetiroPrivados_SinFallbackPublico()
    {
        using var provider = new Provider();
        using var http = new HttpClient(provider);
        ICompraDocumentoStorageService storage = new CloudinaryCompraDocumentoStorageService(
            Config(), null, null, null, http);
        var owner = StorageTenantContext.Desde(new UsuarioTenantScopeActual(int.MaxValue, int.MaxValue, 1, "QA", true));
        var foreign = StorageTenantContext.Desde(new UsuarioTenantScopeActual(int.MaxValue - 1, int.MaxValue - 1, 1, "QA", true));
        var payload = "%PDF-1.4 synthetic routing"u8.ToArray();
        using var source = new MemoryStream(payload);
        var file = new FormFile(source, 0, source.Length, "archivo", "qa.pdf")
        { Headers = new HeaderDictionary(), ContentType = "application/pdf" };
        var stored = await storage.UploadAsync(owner, file, default);
        Assert.Equal("raw-authenticated", stored.ResourceType);
        Assert.Equal("private:v1:" + stored.PublicId, stored.Url);
        Assert.Equal(payload.Length, stored.SizeBytes);
        Assert.Equal(1, provider.Uploads);
        await Assert.ThrowsAsync<ForbiddenAccessException>(() => storage.DownloadAsync(foreign, stored.Url, default));
        await Assert.ThrowsAsync<ForbiddenAccessException>(() => storage.DeleteAsync(foreign, stored.PublicId, stored.ResourceType, default));
        Assert.Equal(1, provider.Downloads);
        Assert.Equal(0, provider.Deletes);
        var retrieved = await storage.DownloadAsync(owner, stored.Url, default);
        Assert.NotNull(retrieved);
        await using (var contents = retrieved.Value.Contenido)
        {
            using var copy = new MemoryStream();
            await contents.CopyToAsync(copy);
            Assert.Equal(payload, copy.ToArray());
        }
        Assert.Equal("application/pdf", retrieved.Value.ContentType);
        await storage.DeleteAsync(owner, stored.PublicId, stored.ResourceType, default);
        Assert.Null(await storage.DownloadAsync(owner, stored.Url, default));
        Assert.Empty(provider.Assets);
        Assert.Equal(3, provider.Downloads);
        Assert.Equal(1, provider.Deletes);
    }

}
