using System;
using System.Collections.Generic;
using Microsoft.Extensions.Configuration;
using Solqaryn.Domain.Entities;
using Solqaryn.Domain.Security;
using CloudinaryDotNet;
using CloudinaryDotNet.Actions;
using Solqaryn.Application.Exceptions;
using System.Threading;
using System.Threading.Tasks;
using Solqaryn.Application.Interfaces;
using Solqaryn.Infrastructure.Services;
using Xunit;

namespace Solqaryn.Tests.Application.Storage;

public class CompraDocumentoUploadCompletionTests
{
    [Theory]
    [InlineData(200, false, "exact", true)]
    [InlineData(404, true, "exact", false)]
    [InlineData(403, true, "exact", false)]
    [InlineData(200, true, "exact", false)]
    [InlineData(200, false, "different-id", false)]
    [InlineData(200, false, "different-type", false)]
    [InlineData(200, false, "different-cloud", false)]
    [InlineData(200, false, "different-delivery", false)]
    [InlineData(200, false, "missing-asset", false)]
    public void ObservationRequiresExactProviderDestination(int status, bool error, string variant, bool expected)
    {
        var (_, tenant) = CreateDeleteFixture();
        const string folder = "dev/solqaryn/compras/empresas/31";
        var target = CompraDocumentoUploadReservationPolicy.Create(
            tenant, "demo-test", folder, Guid.NewGuid().ToString("N"), "application/pdf");
        Assert.Equal(target, CompraDocumentoUploadReservationPolicy.CreateForResource(
            tenant, "demo-test", folder, target.Reserva.OperacionId, "raw"));
        var json = new Newtonsoft.Json.Linq.JObject
        {
            ["public_id"] = variant == "different-id" ? folder + "/other.pdf" : target.PublicId,
            ["resource_type"] = variant == "different-type" ? "image" : "raw",
            ["type"] = variant == "different-delivery" ? "authenticated" : "upload",
            ["secure_url"] = "https://res.cloudinary.com/" +
                (variant == "different-cloud" ? "another-cloud" : "demo-test") +
                "/raw/upload/v123/" + target.PublicId,
            ["asset_id"] = variant == "missing-asset" ? "" : "synthetic-asset"
        };
        Assert.Equal(expected, CompraDocumentoUploadReservationPolicy.IsExactObservation(
            status, error, json, "demo-test", folder, target.PublicId, "raw"));
    }

    [Theory]
    [InlineData("same")]
    [InlineData("different-version")]
    [InlineData("no-ack")]
    [InlineData("invalid-ack")]
    public void ObservationDistinguishesPresenceFromHistoricalLocator(string variant)
    {
        var (_, tenant) = CreateDeleteFixture();
        const string folder = "dev/solqaryn/compras/empresas/31";
        var target = CompraDocumentoUploadReservationPolicy.Create(
            tenant, "demo-test", folder, Guid.NewGuid().ToString("N"), "application/pdf");
        var originalUrl = "https://res.cloudinary.com/demo-test/raw/upload/v123/" + target.PublicId;
        var observedUrl = variant == "different-version"
            ? originalUrl.Replace("/v123/", "/v124/", StringComparison.Ordinal) : originalUrl;
        var digest = CompraDocumentoReservaCarga.CalcularHuellaObjeto(tenant.EmpresaId, 7,
            originalUrl, target.PublicId, "raw");
        var json = new Newtonsoft.Json.Linq.JObject
        {
            ["public_id"] = target.PublicId, ["resource_type"] = "raw", ["type"] = "upload",
            ["secure_url"] = observedUrl, ["asset_id"] = "synthetic-asset"
        };
        Assert.Equal(variant switch
        {
            "same" => CompraDocumentoObservacionProveedor.LocalizadorCoincideAck,
            "different-version" => CompraDocumentoObservacionProveedor.DestinoObservadoAckDistinto,
            "no-ack" => CompraDocumentoObservacionProveedor.DestinoObservado,
            _ => CompraDocumentoObservacionProveedor.NoConcluyente
        }, CompraDocumentoUploadReservationPolicy.ClassifyObservation(200, false, json,
            "demo-test", folder, target.PublicId, "raw", tenant.EmpresaId, 7,
            variant == "no-ack" ? null : variant == "invalid-ack" ? "invalid" : digest));
    }

    [Fact]
    public async Task ObservationRejectsUnboundDestinationBeforeProviderIo()
    {
        var (storage, tenant) = CreateDeleteFixture();
        var reserva = storage.PrepararCarga(tenant, Guid.NewGuid().ToString("N"), "application/pdf");
        await Assert.ThrowsAsync<BusinessRuleException>(() => storage.ObservarReservaCargaAsync(
            tenant, 7, reserva with { HuellaDestino = new string('0', 64) }, null, CancellationToken.None));
    }

    [Theory]
    [InlineData("application/pdf", "raw", ".pdf")]
    [InlineData("image/jpeg", "image", "")]
    [InlineData("image/png", "image", "")]
    [InlineData("image/webp", "image", "")]
    public void ReservationIdentifiesExactDestinationAndPreventsOverwrite(
        string mime, string type, string extension)
    {
        var (storage, tenant) = CreateDeleteFixture();
        var op = Guid.NewGuid().ToString("N");
        const string folder = "dev/solqaryn/compras/empresas/31";
        var target = CompraDocumentoUploadReservationPolicy.Create(tenant, "demo-test", folder, op, mime);
        Assert.Equal(folder + "/comprobante-" + op + extension, target.PublicId);
        Assert.Equal(target.Reserva, storage.PrepararCarga(tenant, op, mime));
        Assert.Equal(type, target.Reserva.ResourceType);
        Assert.Matches("^[A-F0-9]{64}$", target.Reserva.HuellaDestino);
        Assert.NotEqual(target.Reserva.HuellaDestino, storage.PrepararCarga(tenant, Guid.NewGuid().ToString("N"), mime).HuellaDestino);
        Assert.NotEqual(target.Reserva.HuellaDestino, CompraDocumentoUploadReservationPolicy.Create(
            tenant, "another-cloud", folder, op, mime).Reserva.HuellaDestino);
        using var stream = new System.IO.MemoryStream(new byte[] { 1, 2, 3 });
        var parameters = CompraDocumentoUploadReservationPolicy.CreateUploadParameters(
            target.PublicId, mime, "receipt", stream);
        Assert.Equal(target.PublicId, parameters.PublicId);
        Assert.Equal(false, parameters.Overwrite);
        Assert.Equal(false, parameters.UseFilename);
        Assert.Equal(false, parameters.UniqueFilename);
        Assert.Equal(type == "image", parameters is ImageUploadParams);
    }

    [Theory]
    [InlineData("{}")]
    [InlineData("{\"existing\":false}")]
    public void NewResponseDoesNotClaimExistingObject(string json) =>
        CompraDocumentoUploadReservationPolicy.RequireNewResponseJson(Newtonsoft.Json.Linq.JToken.Parse(json));

    [Theory]
    [InlineData("{\"existing\":true}")]
    [InlineData("{\"existing\":\"false\"}")]
    [InlineData("{\"existing\":null}")]
    [InlineData("[]")]
    public void AmbiguousOrExistingResponseCannotAuthorizeCompensation(string json) =>
        Assert.Throws<BusinessRuleException>(() =>
            CompraDocumentoUploadReservationPolicy.RequireNewResponseJson(Newtonsoft.Json.Linq.JToken.Parse(json)));

    [Fact]
    public void ReservedLocatorRejectsAnotherObjectEvenInsideTheSameTenant()
    {
        const string folder = "dev/solqaryn/compras/empresas/31";
        var asset = new DocumentoAlmacenado(
            "https://res.cloudinary.com/demo-test/raw/upload/v123/" + folder + "/other.pdf",
            folder + "/other.pdf", "raw", "application/pdf", 9);
        CompraDocumentoUploadReservationPolicy.RequireReservedLocator(
            asset, "demo-test", folder, asset.PublicId, "raw");
        Assert.Throws<BusinessRuleException>(() => CompraDocumentoUploadReservationPolicy.RequireReservedLocator(
            asset, "demo-test", folder, folder + "/reserved.pdf", "raw"));
    }

    [Theory]
    [InlineData("../other")]
    [InlineData("00000000000000000000000000000000")]
    [InlineData("INVALID")]
    public void InvalidOperationCannotReserveDestination(string op)
    {
        var (storage, tenant) = CreateDeleteFixture();
        Assert.Throws<BusinessRuleException>(() => storage.PrepararCarga(tenant, op, "application/pdf"));
    }

    [Fact]
    public void ReservationRejectsForeignTenantFolder()
    {
        var (_, tenant) = CreateDeleteFixture();
        Assert.Throws<BusinessRuleException>(() => CompraDocumentoUploadReservationPolicy.Create(
            tenant, "demo-test", "dev/solqaryn/compras/empresas/32",
            Guid.NewGuid().ToString("N"), "application/pdf"));
    }

    [Theory]
    [InlineData("raw")]
    [InlineData("image")]
    public async Task ConfirmedUploadCancelledDuringProviderIo_IsCompensatedBeforeCancellation(string type)
    {
        using var cancel = new CancellationTokenSource();
        var asset = new DocumentoAlmacenado("https://example.invalid/new", "dev/solqaryn/compras/tenant-1/new", type, "application/octet-stream", 9);
        var calls = 0;
        var cleanup = new TaskCompletionSource(TaskCreationOptions.RunContinuationsAsynchronously);
        cancel.Cancel();
        var completion = CompraDocumentoUploadCompletion.CompleteAsync(asset, candidate =>
        {
            Assert.Same(asset, candidate);
            calls++;
            return cleanup.Task;
        }, cancel.Token);
        Assert.Equal(1, calls);
        Assert.False(completion.IsCompleted);
        cleanup.SetResult();
        await Assert.ThrowsAnyAsync<OperationCanceledException>(() => completion);
        Assert.Equal(1, calls);
    }

    [Fact]
    public async Task UncancelledUpload_PreservesConfirmedAssetWithoutCleanup()
    {
        var asset = new DocumentoAlmacenado("https://example.invalid/new", "tenant-1/new", "raw", "application/pdf", 9);
        var result = await CompraDocumentoUploadCompletion.CompleteAsync(
            asset, _ => throw new InvalidOperationException("Unexpected cleanup"), CancellationToken.None);
        Assert.Same(asset, result);
    }

    [Fact]
    public async Task FailedCompensation_IsNotReportedAsCompletedCancellation()
    {
        using var cancel = new CancellationTokenSource();
        cancel.Cancel();
        var asset = new DocumentoAlmacenado("https://example.invalid/new", "tenant-1/new", "raw", "application/pdf", 9);
        var expected = new InvalidOperationException("Synthetic cleanup failure");
        var actual = await Assert.ThrowsAsync<InvalidOperationException>(() =>
            CompraDocumentoUploadCompletion.CompleteAsync(asset, _ => Task.FromException(expected), cancel.Token));
        Assert.Same(expected, actual);
    }

    [Theory]
    [InlineData("raw", ResourceType.Raw)]
    [InlineData("image", ResourceType.Image)]
    [InlineData("RAW", ResourceType.Raw)]
    public void DeletionUsesOnlyExplicitPurchaseDocumentResourceTypes(string input, ResourceType expected)
    {
        Assert.Equal(expected, CompraDocumentoDeletionPolicy.ResolveResourceType(input));
    }

    [Theory]
    [InlineData("video")]
    [InlineData("unknown")]
    [InlineData(" image ")]
    [InlineData("")]
    [InlineData(null)]
    public void InvalidResourceTypeCannotFallBackToImage(string? input)
    {
        Assert.Throws<BusinessRuleException>(() => CompraDocumentoDeletionPolicy.ResolveResourceType(input));
    }

    [Fact]
    public void ConfirmedProviderDeletionAcceptsExactOk()
    {
        CompraDocumentoDeletionPolicy.RequireConfirmedDeletion(new DeletionResult { Result = "ok" });
    }

    [Theory]
    [InlineData("not found")]
    [InlineData("unexpected")]
    [InlineData("")]
    [InlineData(null)]
    public async Task UnconfirmedProviderDeletionCannotCompleteCancellation(string? result)
    {
        using var cancel = new CancellationTokenSource();
        cancel.Cancel();
        var asset = new DocumentoAlmacenado("https://example.invalid/new", "tenant-1/new", "raw", "application/pdf", 9);
        await Assert.ThrowsAsync<BusinessRuleException>(() =>
            CompraDocumentoUploadCompletion.CompleteAsync(asset, _ =>
            {
                CompraDocumentoDeletionPolicy.RequireConfirmedDeletion(new DeletionResult { Result = result! });
                return Task.CompletedTask;
            }, cancel.Token));
    }

    [Theory]
    [InlineData("raw", "file.pdf", "raw/upload/v123/dev/solqaryn/compras/empresas/31/other.pdf")]
    [InlineData("image", "file", "image/upload/v123/dev/solqaryn/compras/empresas/31/other.jpg")]
    [InlineData("raw", "file.pdf", "raw/upload/v123/dev/solqaryn/compras/empresas/32/file.pdf")]
    [InlineData("raw", "file.pdf", "image/upload/v123/dev/solqaryn/compras/empresas/31/file.pdf")]
    [InlineData("raw", "file.pdf", "raw/upload/v123/dev/solqaryn/compras/empresas/31/file.pdf?token=x")]
    public async Task PersistedDeleteRejectsMismatchedLocatorBeforeProviderBoundary(string type, string id, string path)
    {
        var (storage, tenant) = CreateDeleteFixture();
        var asset = new DocumentoAlmacenado("https://res.cloudinary.com/demo-test/" + path,
            "dev/solqaryn/compras/empresas/31/" + id, type, "application/octet-stream", 9);
        using var cancelled = new CancellationTokenSource();
        cancelled.Cancel();
        await Assert.ThrowsAsync<BusinessRuleException>(
            () => storage.DeleteConfirmedAsync(tenant, asset, cancelled.Token));
    }

    [Theory]
    [InlineData("raw", "file.pdf", "raw/upload/v123/dev/solqaryn/compras/empresas/31/file.pdf")]
    [InlineData("image", "file.name", "image/upload/v123/dev/solqaryn/compras/empresas/31/file.name.jpg")]
    public async Task PersistedDeleteCanonicalLocatorReachesCancellationGateWithoutProviderIo(string type, string id, string path)
    {
        var (storage, tenant) = CreateDeleteFixture();
        var asset = new DocumentoAlmacenado("https://res.cloudinary.com/demo-test/" + path,
            "dev/solqaryn/compras/empresas/31/" + id, type, "application/octet-stream", 9);
        using var cancelled = new CancellationTokenSource();
        cancelled.Cancel();
        await Assert.ThrowsAnyAsync<OperationCanceledException>(
            () => storage.DeleteConfirmedAsync(tenant, asset, cancelled.Token));
    }

    private static (ICompraDocumentoStorageService Storage, StorageTenantContext Tenant) CreateDeleteFixture()
    {
        var config = new ConfigurationBuilder().AddInMemoryCollection(new Dictionary<string, string?>
        {
            ["Cloudinary:CloudName"] = "demo-test",
            ["Cloudinary:ApiKey"] = "123456789",
            ["Cloudinary:ApiSecret"] = "test-only-no-provider-io",
            ["Cloudinary:EnvironmentPrefix"] = "dev"
        }).Build();
        var membership = new UsuarioEmpresa(7, 31, 4);
        var tenant = StorageTenantContext.Desde(ContextoTenantActual.DesdeMembresia(membership, 7, 31));
        return (new CloudinaryCompraDocumentoStorageService(config), tenant);
    }

    [Fact]
    public void MissingProviderResponseCannotConfirmDeletion()
    {
        Assert.Throws<BusinessRuleException>(() => CompraDocumentoDeletionPolicy.RequireConfirmedDeletion(null));
    }
    [Theory]
    [InlineData("raw", "file.pdf", "raw/upload/v123/dev/solqaryn/compras/tenant-1/file.pdf")]
    [InlineData("image", "file", "image/upload/v123/dev/solqaryn/compras/tenant-1/file.jpg")]
    [InlineData("image", "file.name", "image/upload/dev/solqaryn/compras/tenant-1/file.name.png")]
    [InlineData("raw", "nested/file.pdf", "raw/upload/dev/solqaryn/compras/tenant-1/nested/file.pdf")]
    public void UploadLocatorAcceptsSameCanonicalAsset(string type, string id, string path)
    {
        var asset = new DocumentoAlmacenado(
            "https://res.cloudinary.com/demo-test/" + path,
            "dev/solqaryn/compras/tenant-1/" + id, type, "application/octet-stream", 9);
        CompraDocumentoUploadLocatorPolicy.RequireConfirmedLocator(
            asset, "demo-test", "dev/solqaryn/compras/tenant-1");
    }

    [Theory]
    [InlineData("raw", "dev/solqaryn/compras/tenant-1/file.pdf", "https://res.cloudinary.com/demo-test/raw/upload/v1/dev/solqaryn/compras/tenant-1/other.pdf")]
    [InlineData("image", "dev/solqaryn/compras/tenant-1/file", "https://res.cloudinary.com/demo-test/image/upload/v1/dev/solqaryn/compras/tenant-1/other.jpg")]
    [InlineData("raw", "dev/solqaryn/compras/tenant-2/file.pdf", "https://res.cloudinary.com/demo-test/raw/upload/v1/dev/solqaryn/compras/tenant-1/file.pdf")]
    [InlineData("raw", "dev/solqaryn/compras/tenant-1/file.pdf", "https://res.cloudinary.com/demo-test/raw/upload/v1/dev/solqaryn/compras/tenant-2/file.pdf")]
    [InlineData("raw", "dev/solqaryn/compras/tenant-1/file.pdf", "https://res.cloudinary.com/foreign/raw/upload/v1/dev/solqaryn/compras/tenant-1/file.pdf")]
    [InlineData("raw", "dev/solqaryn/compras/tenant-1/file.pdf", "https://res.cloudinary.com/demo-test/image/upload/v1/dev/solqaryn/compras/tenant-1/file.pdf")]
    [InlineData("image", "dev/solqaryn/compras/tenant-1/file", "https://res.cloudinary.com/demo-test/image/upload/v1/dev/solqaryn/compras/tenant-1/file")]
    [InlineData("raw", "dev/solqaryn/compras/tenant-1/file.pdf", "https://res.cloudinary.com/demo-test/raw/upload/v1/dev/solqaryn/compras/tenant-1/file.pdf?token=x")]
    [InlineData("raw", "dev/solqaryn/compras/tenant-1/file.pdf", "https://res.cloudinary.com/demo-test/raw/upload/v1/dev/solqaryn/compras/tenant-1/file%2F.pdf")]
    [InlineData("raw", "dev/solqaryn/compras/tenant-1/file.pdf", "http://res.cloudinary.com/demo-test/raw/upload/v1/dev/solqaryn/compras/tenant-1/file.pdf")]
    public void UploadLocatorRejectsUnboundOrForeignProviderResponse(string type, string id, string url)
    {
        var asset = new DocumentoAlmacenado(url, id, type, "application/octet-stream", 9);
        Assert.Throws<BusinessRuleException>(() => CompraDocumentoUploadLocatorPolicy.RequireConfirmedLocator(
            asset, "demo-test", "dev/solqaryn/compras/tenant-1"));
    }
}
