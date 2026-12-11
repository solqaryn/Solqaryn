using System.Net;
using System.Text;
using System.Text.Json;
using Microsoft.AspNetCore.Http;
using Microsoft.Extensions.Configuration;
using Moq;
using SkiaSharp;
using Solqaryn.API.Configuration;
using Solqaryn.Application.Interfaces;
using Xunit;

namespace Solqaryn.Tests;

public sealed class QaPerfilProviderProbeTests
{
    private const string Sha = "0123456789abcdef0123456789abcdef01234567";
    private const string Locator = "solqaryn_qa/solqaryn/perfiles/synthetic-test";
    private const string Url = "https://res.cloudinary.com/riyrzmob/image/upload/v1/" + Locator + ".png";
    private static readonly DateTimeOffset Now = DateTimeOffset.FromUnixTimeSeconds(1_800_000_000);

    private static IConfiguration Config(string? activation = null, string prefix = "solqaryn_qa",
        string cloud = "riyrzmob", string host = "solqaryn.onrender.com", string migrations = "false") =>
        new ConfigurationBuilder().AddInMemoryCollection(new Dictionary<string,string?>
        {
            ["Diagnostics:CloudinaryCertificationOnStartup"] = activation,
            ["AllowedHosts"] = host,
            ["AppSettings:BackendPublicUrl"] = "https://solqaryn.onrender.com",
            ["Database:ApplyMigrationsOnStartup"] = migrations,
            ["Cloudinary:EnvironmentPrefix"] = prefix,
            ["Cloudinary:CloudName"] = cloud,
            ["Cloudinary:ApiKey"] = "fake-key",
            ["Cloudinary:ApiSecret"] = "fake-secret"
        }).Build();

    private static string Arm(string sha = Sha, long seconds = 600) =>
        $"lote23-perfil-v1:{sha}:{Now.ToUnixTimeSeconds() + seconds}";

    [Fact]
    public void Activacion_ExigeRenderQA_SHA_VentanaYConfiguracionExacta()
    {
        bool Allowed(IConfiguration c, bool render = true, string env = "Staging",
            string? contract = "Staging", string? sha = Sha) =>
            QaPerfilProviderProbe.Autorizado(render, contract, env, c, sha, Now);
        Assert.True(Allowed(Config(Arm())));
        Assert.False(Allowed(Config()));
        Assert.False(Allowed(Config("true")));
        Assert.False(Allowed(Config("lote21-private-v1:" + Sha + ":" + (Now.ToUnixTimeSeconds() + 600))));
        Assert.False(Allowed(Config(Arm(seconds: 0))));
        Assert.False(Allowed(Config(Arm(seconds: 901))));
        Assert.False(Allowed(Config(Arm(new string('a',40)))));
        Assert.False(Allowed(Config(Arm()), sha: null));
        Assert.False(Allowed(Config(Arm()), render: false));
        Assert.False(Allowed(Config(Arm()), env: "Production"));
        Assert.False(Allowed(Config(Arm()), contract: null));
        Assert.False(Allowed(Config(Arm(), prefix: "solqaryn_prod")));
        Assert.False(Allowed(Config(Arm(), cloud: "other")));
        Assert.False(Allowed(Config(Arm(), host: "wrong.invalid")));
        Assert.False(Allowed(Config(Arm(), migrations: "true")));
    }

    [Theory]
    [InlineData("solqaryn_qa/solqaryn/perfiles/abc_12-X", true)]
    [InlineData("solqaryn_prod/solqaryn/perfiles/abc", false)]
    [InlineData("solqaryn_qa/solqaryn/perfiles/../other", false)]
    [InlineData("solqaryn_qa/solqaryn/perfiles/x/y", false)]
    [InlineData("solqaryn_qa/solqaryn/perfiles/", false)]
    public void Locator_RestringidoAlRecursoSintetico(string id, bool allowed) =>
        Assert.Equal(allowed, QaPerfilProviderProbe.EsLocatorPropio(id));

    private sealed class Provider : HttpMessageHandler
    {
        internal byte[] Image { get; set; } = [];
        internal bool Present { get; set; }
        internal bool InvalidDelivery { get; set; }
        internal int Admin { get; private set; }
        internal int Delivery { get; private set; }

        protected override Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken ct)
        {
            var uri = request.RequestUri!;
            HttpResponseMessage response;
            if (uri.Host == "api.cloudinary.com")
            {
                Admin++;
                Assert.Equal("Basic", request.Headers.Authorization?.Scheme);
                Assert.Equal("/v1_1/riyrzmob/resources/image/upload/" + Locator,
                    Uri.UnescapeDataString(uri.AbsolutePath));
                response = new HttpResponseMessage(Present ? HttpStatusCode.OK : HttpStatusCode.NotFound);
                if (Present)
                    response.Content = new StringContent(JsonSerializer.Serialize(new
                    { public_id = Locator, resource_type = "image", type = "upload" }), Encoding.UTF8, "application/json");
            }
            else
            {
                Delivery++;
                Assert.Equal(Url, uri.AbsoluteUri);
                Assert.Null(request.Headers.Authorization);
                response = new HttpResponseMessage(InvalidDelivery ? HttpStatusCode.BadGateway : HttpStatusCode.OK)
                { Content = new ByteArrayContent(Image) };
                response.Content.Headers.ContentType = new System.Net.Http.Headers.MediaTypeHeaderValue("image/png");
            }
            response.RequestMessage = request;
            return Task.FromResult(response);
        }
    }

    private static Mock<IPerfilImagenStorageService> Storage(Provider provider, bool cleanup = true)
    {
        var storage = new Mock<IPerfilImagenStorageService>(MockBehavior.Strict);
        storage.Setup(s => s.UploadAsync(It.IsAny<IFormFile>())).Returns(async (IFormFile photo) =>
        {
            using var bytes = new MemoryStream();
            await photo.CopyToAsync(bytes);
            provider.Image = bytes.ToArray();
            provider.Present = true;
            return (Url, Locator);
        });
        storage.Setup(s => s.DeleteAsync(Locator)).Returns(() =>
        {
            if (cleanup) provider.Present = false;
            return Task.CompletedTask;
        });
        return storage;
    }

    [Theory]
    [InlineData(false, true, true)]
    [InlineData(true, true, false)]
    [InlineData(false, false, false)]
    public async Task Recorrido_ExigeEntregaRealYAusenciaConfirmada(bool badDelivery, bool cleanup, bool success)
    {
        using var provider = new Provider { InvalidDelivery = badDelivery };
        using var client = new HttpClient(provider);
        var storage = Storage(provider, cleanup);
        if (success)
            await QaPerfilProviderProbe.VerificarAsync(Config(), storage.Object, client);
        else
            await Assert.ThrowsAsync<InvalidOperationException>(() =>
                QaPerfilProviderProbe.VerificarAsync(Config(), storage.Object, client));
        storage.Verify(s => s.UploadAsync(It.IsAny<IFormFile>()), Times.Once);
        storage.Verify(s => s.DeleteAsync(Locator), Times.Once);
        Assert.Equal(!cleanup, provider.Present);
        Assert.Equal(2, provider.Admin);
        Assert.Equal(1, provider.Delivery);
    }

    [Fact]
    public async Task BindingAjeno_NoTocaProveedor()
    {
        using var provider = new Provider();
        using var client = new HttpClient(provider);
        var storage = Storage(provider);
        await Assert.ThrowsAsync<InvalidOperationException>(() =>
            QaPerfilProviderProbe.VerificarAsync(Config(cloud: "other"), storage.Object, client));
        storage.VerifyNoOtherCalls();
        Assert.Equal(0, provider.Admin + provider.Delivery);
    }
}
