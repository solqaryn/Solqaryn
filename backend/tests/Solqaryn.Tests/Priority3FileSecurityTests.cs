using System.Reflection;
using Solqaryn.Application.Exceptions;
using Solqaryn.Application.Interfaces;
using Solqaryn.Application.Services;
using Solqaryn.Domain.Entities;
using Solqaryn.Domain.Enums;
using Solqaryn.Infrastructure.Services;
using Microsoft.AspNetCore.Http;
using Microsoft.Extensions.Configuration;
using Moq;
using Xunit;

namespace Solqaryn.Tests;

public sealed class Priority3FileSecurityTests
{
    [Theory]
    [InlineData("stable")]
    [InlineData("legacy-stable")]
    [InlineData("duplicate-at-entry")]
    [InlineData("conflict-at-entry")]
    [InlineData("tenant-switch")]
    [InlineData("duplicate-after-read")]
    [InlineData("marker-switch")]
    [InlineData("marker-removed")]
    [InlineData("marker-added")]
    [InlineData("principal-switch")]
    [InlineData("request-switch")]
    [InlineData("cancelled-at-entry")]
    [InlineData("cancelled-after-read")]
    public async Task StorageTenantResolver_RequiresUnambiguousStableRequestAcrossScopeRead(string scenario)
    {
        using var cancellation = new CancellationTokenSource();
        var context = new DefaultHttpContext();
        var accessor = new HttpContextAccessor { HttpContext = context };
        const string header = StorageTenantContextResolver.EmpresaHeader;
        const string marker = Solqaryn.Application.Security.VerifiedCommercialTenant.AuthorizedEmpresaIdItemKey;
        context.Request.Headers[header] = "3";
        if (scenario is not ("legacy-stable" or "marker-added"))
            context.Items[marker] = 3;
        if (scenario == "duplicate-at-entry")
            context.Request.Headers[header] = new Microsoft.Extensions.Primitives.StringValues(new[] { "3", "3" });
        if (scenario == "conflict-at-entry")
            context.Request.Headers[header] = new Microsoft.Extensions.Primitives.StringValues(new[] { "3", "4" });
        if (scenario == "cancelled-at-entry")
            cancellation.Cancel();

        var scopes = new Mock<IUsuarioScopeService>(MockBehavior.Strict);
        scopes.Setup(x => x.ObtenerActualAsync(3, cancellation.Token))
            .ReturnsAsync(() =>
            {
                switch (scenario)
                {
                    case "tenant-switch": context.Request.Headers[header] = "4"; break;
                    case "duplicate-after-read":
                        context.Request.Headers[header] = new Microsoft.Extensions.Primitives.StringValues(new[] { "3", "3" }); break;
                    case "marker-switch": context.Items[marker] = 4; break;
                    case "marker-removed": context.Items.Remove(marker); break;
                    case "marker-added": context.Items[marker] = 3; break;
                    case "principal-switch": context.User = new System.Security.Claims.ClaimsPrincipal(); break;
                    case "request-switch": accessor.HttpContext = new DefaultHttpContext(); break;
                    case "cancelled-after-read": cancellation.Cancel(); break;
                }
                return new UsuarioTenantScopeActual(5, 3, 1, "CI", false);
            });

        try
        {
            if (scenario is "stable" or "legacy-stable")
            {
                var result = await StorageTenantContextResolver.ResolverRequeridoAsync(accessor, scopes.Object, cancellation.Token);
                Assert.Equal(3, result.EmpresaId);
                Assert.Equal(5, result.UsuarioId);
            }
            else if (scenario.StartsWith("cancelled-", StringComparison.Ordinal))
                await Assert.ThrowsAnyAsync<OperationCanceledException>(() =>
                    StorageTenantContextResolver.ResolverRequeridoAsync(accessor, scopes.Object, cancellation.Token));
            else
                await Assert.ThrowsAsync<ForbiddenAccessException>(() =>
                    StorageTenantContextResolver.ResolverRequeridoAsync(accessor, scopes.Object, cancellation.Token));

            scopes.Verify(x => x.ObtenerActualAsync(3, cancellation.Token),
                scenario is "duplicate-at-entry" or "conflict-at-entry" or "cancelled-at-entry" ? Times.Never() : Times.Once());
            scopes.VerifyNoOtherCalls();
        }
        finally
        {
            accessor.HttpContext = null;
        }
    }

    [Theory]
    [InlineData(false, "stable")]
    [InlineData(true, "stable")]
    [InlineData(false, "header")]
    [InlineData(false, "header-duplicate")]
    [InlineData(false, "header-conflict")]
    [InlineData(false, "marker")]
    [InlineData(false, "marker-removed")]
    [InlineData(false, "marker-removed-during-read")]
    [InlineData(false, "marker-added-during-read")]
    public async Task CompraDocumento_EvidenceReadRequiresCurrentActorAndGrant(bool revokedAfterRead, string contextChange)
    {
        const string operation = "01b34567890123456789012345678901";
        var purchase = new Mock<ICompraRepository>(MockBehavior.Strict);
        purchase.Setup(x => x.GetByIdAsync(7)).ReturnsAsync(new Compra { Id = 7, EmpresaId = 3 });
        var repository = new Mock<ICompraDocumentoRepository>(MockBehavior.Strict);
        var actor = new Mock<ICurrentUserService>();
        actor.SetupGet(x => x.UsuarioId).Returns(5);
        var http = new HttpContextAccessor { HttpContext = new DefaultHttpContext() };
        http.HttpContext.Request.Headers[StorageTenantContextResolver.EmpresaHeader] = "3";
        if (contextChange is not ("stable" or "marker-added-during-read"))
            http.HttpContext.Items[Solqaryn.Application.Security.VerifiedCommercialTenant.AuthorizedEmpresaIdItemKey] = 3;
        repository.Setup(x => x.LeerEvidenciaOperacionAsync(
            It.Is<StorageTenantContext>(t => t.EmpresaId == 3 && t.UsuarioId == 5),
            7, operation, It.IsAny<CancellationToken>()))
            .ReturnsAsync(() =>
            {
                if (contextChange == "marker-removed-during-read")
                    http.HttpContext!.Items.Remove(Solqaryn.Application.Security.VerifiedCommercialTenant.AuthorizedEmpresaIdItemKey);
                if (contextChange == "marker-added-during-read")
                    http.HttpContext!.Items[Solqaryn.Application.Security.VerifiedCommercialTenant.AuthorizedEmpresaIdItemKey] = 3;
                return CompraDocumentoEvidenciaSql.ConfirmacionProveedorRegistrada;
            });
        var scopes = new Mock<IUsuarioScopeService>();
        scopes.Setup(x => x.ObtenerActualAsync(3, It.IsAny<CancellationToken>()))
            .ReturnsAsync(new UsuarioTenantScopeActual(5, 3, 1, "CI", false));
        var permisos = new Mock<IPermisoService>(MockBehavior.Strict);
        var checks = 0;
        permisos.Setup(x => x.VerificarPermisoAsync(3, ModuloSistema.Compras, AccionPermiso.Editar))
            .Returns(() =>
            {
                if (++checks != 2) return Task.CompletedTask;
                if (revokedAfterRead) return Task.FromException(new ForbiddenAccessException("revoked"));
                if (contextChange == "header") http.HttpContext!.Request.Headers[StorageTenantContextResolver.EmpresaHeader] = "4";
                if (contextChange == "header-duplicate") http.HttpContext!.Request.Headers[StorageTenantContextResolver.EmpresaHeader] = new Microsoft.Extensions.Primitives.StringValues(new[] { "3", "3" });
                if (contextChange == "header-conflict") http.HttpContext!.Request.Headers[StorageTenantContextResolver.EmpresaHeader] = new Microsoft.Extensions.Primitives.StringValues(new[] { "3", "4" });
                if (contextChange == "marker") http.HttpContext!.Items[Solqaryn.Application.Security.VerifiedCommercialTenant.AuthorizedEmpresaIdItemKey] = 4;
                if (contextChange == "marker-removed") http.HttpContext!.Items.Remove(Solqaryn.Application.Security.VerifiedCommercialTenant.AuthorizedEmpresaIdItemKey);
                return Task.CompletedTask;
            });
        var storage = new Mock<ICompraDocumentoStorageService>(MockBehavior.Strict);
        var auditoria = new Mock<IAuditoriaService>(MockBehavior.Strict);
        var service = new CompraDocumentoService(purchase.Object, repository.Object, storage.Object,
            actor.Object, auditoria.Object, http, scopes.Object, permisos.Object);
        if (revokedAfterRead || contextChange != "stable")
            await Assert.ThrowsAsync<ForbiddenAccessException>(() => service.LeerEvidenciaOperacionAsync(7, operation));
        else
            Assert.Equal(CompraDocumentoEvidenciaSql.ConfirmacionProveedorRegistrada,
                await service.LeerEvidenciaOperacionAsync(7, operation));
        Assert.Equal(contextChange.EndsWith("-during-read", StringComparison.Ordinal) ? 1 : 2, checks);
        repository.VerifyAll();
        storage.VerifyNoOtherCalls();
        auditoria.VerifyNoOtherCalls();
    }

    [Theory]
    [InlineData("observed")]
    [InlineData("legacy")]
    [InlineData("wrong-operation")]
    [InlineData("revoked")]
    [InlineData("changed")]
    [InlineData("inconclusive")]
    [InlineData("ack-match")]
    [InlineData("ack-mismatch")]
    [InlineData("local-match")]
    [InlineData("invalid-ack")]
    [InlineData("tenant-switch-before-provider")]
    [InlineData("duplicate-header-before-provider")]
    [InlineData("conflicting-header-before-return")]
    [InlineData("tenant-switch-before-return")]
    [InlineData("marker-removed-during-first-read")]
    [InlineData("marker-removed-during-provider")]
    [InlineData("marker-removed-during-second-read")]
    public async Task CompraDocumento_ObservationRequiresStableDurableReservationAndCurrentGrant(string phase)
    {
        const string operation = "01b34567890123456789012345678901";
        var purchase = new Mock<ICompraRepository>(MockBehavior.Strict);
        purchase.Setup(x => x.GetByIdAsync(7)).ReturnsAsync(new Compra { Id = 7, EmpresaId = 3 });
        var reserva = new CompraDocumentoReservaCarga(
            phase == "wrong-operation" ? Guid.NewGuid().ToString("N") : operation, "raw", new string('A', 64));
        var hasAck = phase is "ack-match" or "ack-mismatch" or "local-match";
        var localMatch = phase == "local-match";
        var evidence = new CompraDocumentoEvidenciaCarga(
            localMatch ? CompraDocumentoEvidenciaSql.ConfirmacionLocalRegistrada :
                hasAck || phase == "invalid-ack" ? CompraDocumentoEvidenciaSql.ConfirmacionProveedorRegistrada :
                CompraDocumentoEvidenciaSql.IntencionRegistrada,
            phase == "legacy" ? null : reserva, hasAck ? new string('B', 64) : null,
            localMatch ? 99 : null, localMatch ? CompraDocumentoObservacionLocal.ReferenciaActivaCoincidente :
                CompraDocumentoObservacionLocal.NoConsultada);
        var repository = new Mock<ICompraDocumentoRepository>(MockBehavior.Strict);
        var reads = 0;
        var actor = new Mock<ICurrentUserService>();
        actor.SetupGet(x => x.UsuarioId).Returns(5);
        var http = new HttpContextAccessor { HttpContext = new DefaultHttpContext() };
        http.HttpContext.Request.Headers[StorageTenantContextResolver.EmpresaHeader] = "3";
        if (phase.StartsWith("tenant-switch-", StringComparison.Ordinal) ||
            phase.StartsWith("marker-removed-", StringComparison.Ordinal))
            http.HttpContext.Items[Solqaryn.Application.Security.VerifiedCommercialTenant.AuthorizedEmpresaIdItemKey] = 3;
        repository.Setup(x => x.LeerEvidenciaCargaOperacionAsync(
            It.Is<StorageTenantContext>(t => t.EmpresaId == 3 && t.UsuarioId == 5),
            7, operation, It.IsAny<CancellationToken>()))
            .ReturnsAsync(() =>
            {
                ++reads;
                if ((reads == 1 && phase == "marker-removed-during-first-read") ||
                    (reads == 2 && phase == "marker-removed-during-second-read"))
                    http.HttpContext!.Items.Remove(Solqaryn.Application.Security.VerifiedCommercialTenant.AuthorizedEmpresaIdItemKey);
                return reads == 2 && phase == "changed"
                    ? evidence with { Etapa = CompraDocumentoEvidenciaSql.ConfirmacionProveedorRegistrada,
                        HuellaObjeto = new string('B', 64) } : evidence;
            });
        var scopes = new Mock<IUsuarioScopeService>();
        scopes.Setup(x => x.ObtenerActualAsync(3, It.IsAny<CancellationToken>()))
            .ReturnsAsync(new UsuarioTenantScopeActual(5, 3, 1, "CI", false));
        var permisos = new Mock<IPermisoService>(MockBehavior.Strict);
        var checks = 0;
        permisos.Setup(x => x.VerificarPermisoAsync(3, ModuloSistema.Compras, AccionPermiso.Editar))
            .Returns(() =>
            {
                ++checks;
                if (checks == 2 && phase == "duplicate-header-before-provider")
                    http.HttpContext!.Request.Headers[StorageTenantContextResolver.EmpresaHeader] = new Microsoft.Extensions.Primitives.StringValues(new[] { "3", "3" });
                if (checks == 4 && phase == "conflicting-header-before-return")
                    http.HttpContext!.Request.Headers[StorageTenantContextResolver.EmpresaHeader] = new Microsoft.Extensions.Primitives.StringValues(new[] { "3", "4" });
                if ((checks == 2 && phase == "tenant-switch-before-provider") ||
                    (checks == 4 && phase == "tenant-switch-before-return"))
                    http.HttpContext!.Items[Solqaryn.Application.Security.VerifiedCommercialTenant.AuthorizedEmpresaIdItemKey] = 4;
                return checks == 3 && phase == "revoked"
                    ? Task.FromException(new ForbiddenAccessException("revoked")) : Task.CompletedTask;
            });
        var storage = new Mock<ICompraDocumentoStorageService>(MockBehavior.Strict);
        storage.Setup(x => x.ObservarReservaCargaAsync(
            It.Is<StorageTenantContext>(t => t.EmpresaId == 3 && t.UsuarioId == 5), 7, reserva,
            evidence.HuellaObjeto, It.IsAny<CancellationToken>()))
            .ReturnsAsync(() =>
            {
                if (phase == "marker-removed-during-provider")
                    http.HttpContext!.Items.Remove(Solqaryn.Application.Security.VerifiedCommercialTenant.AuthorizedEmpresaIdItemKey);
                return phase switch
                {
                "inconclusive" => CompraDocumentoObservacionProveedor.NoConcluyente,
                "ack-match" or "local-match" => CompraDocumentoObservacionProveedor.LocalizadorCoincideAck,
                "ack-mismatch" => CompraDocumentoObservacionProveedor.DestinoObservadoAckDistinto,
                    _ => CompraDocumentoObservacionProveedor.DestinoObservado
                };
            });
        var auditoria = new Mock<IAuditoriaService>(MockBehavior.Strict);
        var service = new CompraDocumentoService(purchase.Object, repository.Object, storage.Object,
            actor.Object, auditoria.Object, http, scopes.Object, permisos.Object);

        if (phase is "revoked" or "tenant-switch-before-provider" or "tenant-switch-before-return" or "duplicate-header-before-provider" or "conflicting-header-before-return" ||
            phase.StartsWith("marker-removed-", StringComparison.Ordinal))
            await Assert.ThrowsAsync<ForbiddenAccessException>(() => service.ObservarCargaAsync(7, operation));
        else
        {
            var result = await service.ObservarCargaAsync(7, operation);
            Assert.Equal(phase == "changed" ? CompraDocumentoEvidenciaSql.Inconsistente : evidence.Etapa, result.Etapa);
            Assert.Equal(phase switch
            {
                "legacy" or "wrong-operation" or "invalid-ack" => CompraDocumentoObservacionProveedor.NoConsultado,
                "changed" or "inconclusive" => CompraDocumentoObservacionProveedor.NoConcluyente,
                "ack-match" or "local-match" => CompraDocumentoObservacionProveedor.LocalizadorCoincideAck,
                "ack-mismatch" => CompraDocumentoObservacionProveedor.DestinoObservadoAckDistinto,
                _ => CompraDocumentoObservacionProveedor.DestinoObservado
            }, result.Proveedor);
            Assert.Equal(phase == "changed" ? CompraDocumentoObservacionLocal.NoConcluyente : evidence.Local, result.Local);
        }
        var noQuery = phase is "legacy" or "wrong-operation" or "invalid-ack" or "tenant-switch-before-provider" or "duplicate-header-before-provider";
        Assert.Equal(noQuery || phase is "revoked" or "marker-removed-during-first-read" or "marker-removed-during-provider" ? 1 : 2, reads);
        Assert.Equal(phase switch
        {
            "marker-removed-during-first-read" => 1,
            "marker-removed-during-provider" => 2,
            "marker-removed-during-second-read" => 3,
            _ => noQuery ? 2 : phase == "revoked" ? 3 : 4
        }, checks);
        storage.Verify(x => x.ObservarReservaCargaAsync(It.IsAny<StorageTenantContext>(), 7, reserva,
            evidence.HuellaObjeto, It.IsAny<CancellationToken>()),
            noQuery || phase == "marker-removed-during-first-read" ? Times.Never() : Times.Once());
        storage.VerifyNoOtherCalls();
        auditoria.VerifyNoOtherCalls();
    }

    [Theory]
    [InlineData("marker")]
    [InlineData("header")]
    [InlineData("actor")]
    [InlineData("cancel")]
    public async Task CompraDocumento_EvidenceStopsBeforePermissionWhenPurchaseLookupInvalidatesRequest(string change)
    {
        const string operation = "01b34567890123456789012345678901";
        using var cancellation = new CancellationTokenSource();
        var context = new DefaultHttpContext { RequestAborted = cancellation.Token };
        context.Request.Headers[StorageTenantContextResolver.EmpresaHeader] = "3";
        context.Items[Solqaryn.Application.Security.VerifiedCommercialTenant.AuthorizedEmpresaIdItemKey] = 3;
        var http = new HttpContextAccessor { HttpContext = context };
        var actor = new Mock<ICurrentUserService>();
        actor.SetupGet(x => x.UsuarioId).Returns(5);
        var scopes = new Mock<IUsuarioScopeService>();
        scopes.Setup(x => x.ObtenerActualAsync(3, It.IsAny<CancellationToken>()))
            .ReturnsAsync(new UsuarioTenantScopeActual(5, 3, 1, "CI", false));
        var purchase = new Mock<ICompraRepository>(MockBehavior.Strict);
        purchase.Setup(x => x.GetByIdAsync(7)).ReturnsAsync(() =>
        {
            switch (change)
            {
                case "marker":
                    context.Items.Remove(Solqaryn.Application.Security.VerifiedCommercialTenant.AuthorizedEmpresaIdItemKey);
                    break;
                case "header":
                    context.Request.Headers[StorageTenantContextResolver.EmpresaHeader] = "4";
                    break;
                case "actor":
                    actor.SetupGet(x => x.UsuarioId).Returns(6);
                    break;
                case "cancel":
                    cancellation.Cancel();
                    break;
            }
            return new Compra { Id = 7, EmpresaId = 3 };
        });
        var documents = new Mock<ICompraDocumentoRepository>(MockBehavior.Strict);
        var storage = new Mock<ICompraDocumentoStorageService>(MockBehavior.Strict);
        var audit = new Mock<IAuditoriaService>(MockBehavior.Strict);
        var permissions = new Mock<IPermisoService>(MockBehavior.Strict);
        var service = new CompraDocumentoService(purchase.Object, documents.Object, storage.Object,
            actor.Object, audit.Object, http, scopes.Object, permissions.Object);
        if (change == "cancel")
            await Assert.ThrowsAnyAsync<OperationCanceledException>(() => service.LeerEvidenciaOperacionAsync(7, operation));
        else
            await Assert.ThrowsAsync<ForbiddenAccessException>(() => service.LeerEvidenciaOperacionAsync(7, operation));
        purchase.Verify(x => x.GetByIdAsync(7), Times.Once());
        permissions.VerifyNoOtherCalls();
        documents.VerifyNoOtherCalls();
        storage.VerifyNoOtherCalls();
        audit.VerifyNoOtherCalls();
    }

    [Fact]
    public async Task CompraDocumento_RejectsSpoofedPdfBeforeStorage()
    {
        var compraRepository = new Mock<ICompraRepository>();
        compraRepository.Setup(x => x.GetByIdAsync(7))
            .ReturnsAsync(new Compra { Id = 7, EmpresaId = 3, NumeroCompra = "COM-000007" });
        var documentoRepository = new Mock<ICompraDocumentoRepository>();
        var storage = new Mock<ICompraDocumentoStorageService>();
        var currentUser = new Mock<ICurrentUserService>();
        currentUser.SetupGet(x => x.UsuarioId).Returns(5);
        var auditoria = new Mock<IAuditoriaService>();
        var httpContextAccessor = new HttpContextAccessor
        {
            HttpContext = new DefaultHttpContext()
        };
        httpContextAccessor.HttpContext.Request.Headers[StorageTenantContextResolver.EmpresaHeader] = "3";
        httpContextAccessor.HttpContext.Items[Solqaryn.Application.Security.VerifiedCommercialTenant.AuthorizedEmpresaIdItemKey] = 3;
        var usuarioScope = new Mock<IUsuarioScopeService>();
        usuarioScope
            .Setup(x => x.ObtenerActualAsync(3, It.IsAny<CancellationToken>()))
            .ReturnsAsync(new UsuarioTenantScopeActual(5, 3, 1, "Admin", true));
        var permisos = new Mock<IPermisoService>(MockBehavior.Strict);
        permisos.Setup(x => x.VerificarPermisoAsync(3, ModuloSistema.Compras, AccionPermiso.Editar))
            .Returns(Task.CompletedTask);
        var service = new CompraDocumentoService(
            compraRepository.Object,
            documentoRepository.Object,
            storage.Object,
            currentUser.Object,
            auditoria.Object,
            httpContextAccessor,
            usuarioScope.Object,
            permisos.Object);

        var bytes = "<html>not-a-pdf</html>"u8.ToArray();
        await using var stream = new MemoryStream(bytes);
        IFormFile archivo = new FormFile(stream, 0, bytes.Length, "archivo", "comprobante.pdf")
        {
            Headers = new HeaderDictionary(),
            ContentType = "application/pdf"
        };

        var error = await Assert.ThrowsAsync<BusinessRuleException>(() => service.UploadAsync(7, archivo));
        Assert.Contains("contenido real", error.Message, StringComparison.OrdinalIgnoreCase);
        storage.Verify(
            x => x.UploadReservedAsync(
                It.IsAny<StorageTenantContext>(),
                It.IsAny<IFormFile>(),
                It.IsAny<CompraDocumentoReservaCarga>(), It.IsAny<CancellationToken>()),
            Times.Never);
    }

    [Theory]
    [InlineData("before-save")]
    [InlineData("cancel-after-stage")]
    [InlineData("stage-compensation-intent-failed")]
    [InlineData("stage-compensation-provider-failed")]
    [InlineData("stage-compensation-ack-failed")]
    [InlineData("stage-compensation-context-changed")]
    [InlineData("discard-failed")]
    [InlineData("lost-ack")]
    [InlineData("capacity-rejected")]
    [InlineData("compensation-intent-failed")]
    [InlineData("compensation-provider-failed")]
    [InlineData("compensation-ack-failed")]
    [InlineData("admission-rejected")]
    [InlineData("not-confirmed")]
    [InlineData("confirmed")]
    [InlineData("audit-failed")]
    [InlineData("intent-audit-failed")]
    [InlineData("provider-ack-failed")]
    [InlineData("provider-ack-lost")]
    [InlineData("cancel-after-provider")]
    [InlineData("context-changed-after-provider")]
    [InlineData("context-changed-before-final-audit")]
    [InlineData("context-changed-after-final-audit")]
    [InlineData("grant-revoked-before-final-audit")]
    [InlineData("grant-revoked-after-final-audit")]
    public async Task CompraDocumento_Upload_CompensatesOnlyBeforePersistenceBegins(string phase)
    {
        var stageCompensation = phase.StartsWith("stage-compensation-", StringComparison.Ordinal);
        var compraRepository = new Mock<ICompraRepository>();
        compraRepository.Setup(x => x.GetByIdAsync(7))
            .ReturnsAsync(new Compra { Id = 7, EmpresaId = 3, NumeroCompra = "COM-000007" });
        var documentoRepository = new Mock<ICompraDocumentoRepository>();
        var storage = new Mock<ICompraDocumentoStorageService>(MockBehavior.Strict);
        var http = new DefaultHttpContext();
        using var requestCancellation = new CancellationTokenSource();
        http.RequestAborted = requestCancellation.Token;
        CompraDocumento? staged = null;
        var discarded = false;
        var auditRows = new List<RegistroAuditoria>();
        var auditSaves = 0;
        var grantRevoked = false;
        documentoRepository.Setup(x => x.DescartarCargaPendiente(It.IsAny<CompraDocumento>()))
            .Callback<CompraDocumento>(document =>
            {
                if (phase == "discard-failed") throw new InvalidOperationException("discard failed");
                Assert.Same(staged, document);
                discarded = true;
            });
        http.Request.Headers[StorageTenantContextResolver.EmpresaHeader] = "3";
        http.Items[Solqaryn.Application.Security.VerifiedCommercialTenant.AuthorizedEmpresaIdItemKey] = 3;
        var usuarioScope = new Mock<IUsuarioScopeService>();
        usuarioScope.Setup(x => x.ObtenerActualAsync(3, It.IsAny<CancellationToken>()))
            .ReturnsAsync(new UsuarioTenantScopeActual(5, 3, 1, "Admin", true));
        var permisos = new Mock<IPermisoService>(MockBehavior.Strict);
        permisos.Setup(x => x.VerificarPermisoAsync(3, ModuloSistema.Compras, AccionPermiso.Editar))
            .Returns(() => grantRevoked
                ? Task.FromException(new ForbiddenAccessException("Permiso revocado durante confirmación."))
                : Task.CompletedTask);

        var bytes = "%PDF-1.7 fixture"u8.ToArray();
        await using var stream = new MemoryStream(bytes);
        IFormFile archivo = new FormFile(stream, 0, bytes.Length, "archivo", "comprobante.pdf")
        {
            Headers = new HeaderDictionary(),
            ContentType = "application/pdf"
        };
        var asset = new DocumentoAlmacenado("https://example.invalid/receipt.pdf",
            "solqaryn/compras/empresas/3/receipt.pdf", "raw", "application/pdf", bytes.Length);
        storage.Setup(x => x.PrepararCarga(It.IsAny<StorageTenantContext>(), It.IsAny<string>(), It.IsAny<string>()))
                .Returns((StorageTenantContext _, string op, string mime) =>
                    new CompraDocumentoReservaCarga(op, CompraDocumentoReservaCarga.TipoRecurso(mime), new string('A', 64)));
            storage.Setup(x => x.UploadReservedAsync(It.Is<StorageTenantContext>(t => t.EmpresaId == 3), archivo, It.IsAny<CompraDocumentoReservaCarga>(), requestCancellation.Token))
            .Returns((StorageTenantContext _, IFormFile __, CompraDocumentoReservaCarga reserva, CancellationToken ___) =>
            {
                Assert.Equal(1, auditSaves);
                using var durable = System.Text.Json.JsonDocument.Parse(auditRows[0].ValoresNuevos!);
                Assert.Equal(reserva.OperacionId, durable.RootElement.GetProperty("operacionId").GetString());
                Assert.Equal(reserva.HuellaDestino, durable.RootElement.GetProperty("huellaDestino").GetString());
                Assert.Equal(reserva.ResourceType, durable.RootElement.GetProperty("tipoRecurso").GetString());
                Assert.Single(auditRows);
                if (phase == "provider-ack-lost")
                    return Task.FromException<DocumentoAlmacenado>(new InvalidOperationException("lost provider ACK"));
                if (phase == "cancel-after-provider")
                    requestCancellation.Cancel();
                if (phase == "context-changed-after-provider")
                    http.Items[Solqaryn.Application.Security.VerifiedCommercialTenant.AuthorizedEmpresaIdItemKey] = 4;
                return Task.FromResult(asset);
            });

        if (stageCompensation || phase is "before-save" or "cancel-after-stage" or "discard-failed")
        {
            documentoRepository.Setup(x => x.AddAsync(It.IsAny<CompraDocumento>()))
                .Callback<CompraDocumento>(document =>
                {
                    staged = document;
                    if (phase != "cancel-after-stage") throw new InvalidOperationException("tracking failed");
                    requestCancellation.Cancel();
                }).Returns(Task.CompletedTask);
            storage.Setup(x => x.DeleteAsync(It.Is<StorageTenantContext>(t => t.EmpresaId == 3),
                asset.PublicId, asset.ResourceType, CancellationToken.None))
                .Callback(() =>
                {
                    Assert.True(discarded);
                    Assert.Equal(3, auditSaves);
                }).Returns(() => phase == "stage-compensation-provider-failed"
                    ? Task.FromException(new InvalidOperationException("provider cleanup ACK lost"))
                    : Task.CompletedTask);
        }
        else if (phase == "cancel-after-provider")
        {
            storage.Setup(x => x.DeleteAsync(It.Is<StorageTenantContext>(t => t.EmpresaId == 3),
                asset.PublicId, asset.ResourceType, CancellationToken.None))
                .Callback(() => Assert.Equal(3, auditSaves)).Returns(Task.CompletedTask);
        }
        else
        {
            documentoRepository.Setup(x => x.AddAsync(It.IsAny<CompraDocumento>()))
                .Callback<CompraDocumento>(document => document.Id = 99).Returns(Task.CompletedTask);
            if (phase == "lost-ack")
                documentoRepository.Setup(x => x.ConfirmarCargaAsync(It.IsAny<Func<Task>>())).ThrowsAsync(new InvalidOperationException("lost ACK"));
            else if (phase is "capacity-rejected" or "compensation-intent-failed" or
                "compensation-provider-failed" or "compensation-ack-failed")
            {
                documentoRepository.Setup(x => x.ConfirmarCargaAsync(It.IsAny<Func<Task>>())).ThrowsAsync(new CompraDocumentoCapacidadException());
                storage.Setup(x => x.DeleteAsync(It.Is<StorageTenantContext>(t => t.EmpresaId == 3),
                    asset.PublicId, asset.ResourceType, CancellationToken.None))
                    .Callback(() => Assert.Equal(3, auditSaves))
                    .Returns(() => phase == "compensation-provider-failed"
                        ? Task.FromException(new InvalidOperationException("provider cleanup ACK lost"))
                        : Task.CompletedTask);
            }
            else if (phase == "admission-rejected")
            {
                documentoRepository.Setup(x => x.ConfirmarCargaAsync(It.IsAny<Func<Task>>())).ThrowsAsync(new CompraDocumentoAdmisionException());
                storage.Setup(x => x.DeleteAsync(It.Is<StorageTenantContext>(t => t.EmpresaId == 3),
                    asset.PublicId, asset.ResourceType, CancellationToken.None)).Returns(Task.CompletedTask);
            }
            else if (phase == "not-confirmed")
                documentoRepository.Setup(x => x.ConfirmarCargaAsync(It.IsAny<Func<Task>>())).ReturnsAsync(false);
            else
                documentoRepository.Setup(x => x.ConfirmarCargaAsync(It.IsAny<Func<Task>>()))
                    .Returns(async (Func<Task> persistAudit) =>
                    {
                        if (phase == "context-changed-before-final-audit")
                            http.Items[Solqaryn.Application.Security.VerifiedCommercialTenant.AuthorizedEmpresaIdItemKey] = 4;
                        if (phase == "grant-revoked-before-final-audit")
                            grantRevoked = true;
                        await persistAudit();
                        return true;
                    });
        }

        var accessor = new HttpContextAccessor { HttpContext = http };
        var user = Mock.Of<ICurrentUserService>(u => u.UsuarioId == 5);
        var auditRepo = new Mock<IAuditoriaRepository>(MockBehavior.Strict);
        auditRepo.Setup(x => x.AddAsync(It.Is<RegistroAuditoria>(r =>
            r.Accion == AccionPermiso.Editar &&
            ((r.Entidad == "CompraDocumentoCarga" && r.ReferenciaId == 7) ||
             (r.Entidad == "CompraDocumento" && r.ReferenciaId == 99)))))
            .Callback<RegistroAuditoria>(r => auditRows.Add(r)).Returns(Task.CompletedTask);
        auditRepo.Setup(x => x.SaveChangesAsync()).ReturnsAsync(() =>
        {
            auditSaves++;
            if (phase == "grant-revoked-after-final-audit" && auditSaves == 3)
                grantRevoked = true;
            if (phase is ("stage-compensation-context-changed" or "context-changed-after-final-audit") && auditSaves == 3)
                http.Items[Solqaryn.Application.Security.VerifiedCommercialTenant.AuthorizedEmpresaIdItemKey] = 4;
            return !(phase == "intent-audit-failed" && auditSaves == 1 ||
                     phase == "provider-ack-failed" && auditSaves == 2 ||
                     phase == "audit-failed" && auditSaves == 3 ||
                     phase == "compensation-intent-failed" && auditSaves == 3 ||
                     phase == "compensation-ack-failed" && auditSaves == 4 ||
                     phase == "stage-compensation-intent-failed" && auditSaves == 3 ||
                     phase == "stage-compensation-ack-failed" && auditSaves == 4);
        });
        var audit = new AuditoriaService(auditRepo.Object, user, accessor,
            Microsoft.Extensions.Logging.Abstractions.NullLogger<AuditoriaService>.Instance);
        var service = new CompraDocumentoService(compraRepository.Object, documentoRepository.Object,
            storage.Object, user, audit, accessor, usuarioScope.Object, permisos.Object);

        if (phase == "confirmed")
            Assert.Equal(99, (await service.UploadAsync(7, archivo)).Id);
        else if (phase is "cancel-after-stage" or "cancel-after-provider")
            await Assert.ThrowsAnyAsync<OperationCanceledException>(() => service.UploadAsync(7, archivo));
        else if (phase is "stage-compensation-context-changed" or "context-changed-after-provider" or
            "context-changed-before-final-audit" or "context-changed-after-final-audit" or
            "grant-revoked-before-final-audit" or "grant-revoked-after-final-audit")
            await Assert.ThrowsAsync<ForbiddenAccessException>(() => service.UploadAsync(7, archivo));
        else if (phase == "not-confirmed")
            await Assert.ThrowsAsync<BusinessRuleException>(() => service.UploadAsync(7, archivo));
        else if (phase == "capacity-rejected")
            await Assert.ThrowsAsync<CompraDocumentoCapacidadException>(() => service.UploadAsync(7, archivo));
        else if (phase == "admission-rejected")
            await Assert.ThrowsAsync<CompraDocumentoAdmisionException>(() => service.UploadAsync(7, archivo));
        else
            await Assert.ThrowsAsync<InvalidOperationException>(() => service.UploadAsync(7, archivo));

        documentoRepository.Verify(x => x.ConfirmarCargaAsync(It.IsAny<Func<Task>>()),
            stageCompensation || phase is "before-save" or "cancel-after-stage" or "discard-failed" or "intent-audit-failed" or "provider-ack-failed" or "provider-ack-lost" or "cancel-after-provider" or "context-changed-after-provider" ? Times.Never() : Times.Once());
        if (phase is "intent-audit-failed" or "provider-ack-failed" or "provider-ack-lost" or "cancel-after-provider" or "context-changed-after-provider")
            documentoRepository.Verify(x => x.AddAsync(It.IsAny<CompraDocumento>()), Times.Never());
        storage.Verify(x => x.UploadReservedAsync(It.IsAny<StorageTenantContext>(), archivo, It.IsAny<CompraDocumentoReservaCarga>(), requestCancellation.Token),
            phase == "intent-audit-failed" ? Times.Never() : Times.Once());
        documentoRepository.Verify(x => x.DescartarCargaPendiente(It.IsAny<CompraDocumento>()),
            stageCompensation || phase is "before-save" or "cancel-after-stage" or "discard-failed" ? Times.Once() : Times.Never());
        documentoRepository.Verify(x => x.SaveChangesAsync(), Times.Never());
        var expectedAudits = phase is "intent-audit-failed" or "provider-ack-lost" or "context-changed-after-provider" ? 1
            : phase is "capacity-rejected" or "admission-rejected" or "compensation-ack-failed" or "before-save" or "cancel-after-stage" or "stage-compensation-ack-failed" or "cancel-after-provider" ? 4
            : stageCompensation || phase is "confirmed" or "audit-failed" or "context-changed-after-final-audit" or "grant-revoked-after-final-audit" or "compensation-intent-failed" or "compensation-provider-failed" ? 3 : 2;
        auditRepo.Verify(x => x.SaveChangesAsync(), Times.Exactly(expectedAudits));
        Assert.Equal(expectedAudits, auditRows.Count);
        using var intent = System.Text.Json.JsonDocument.Parse(auditRows[0].ValoresNuevos!);
        var operationId = intent.RootElement.GetProperty("operacionId").GetString();
        Assert.True(Guid.TryParseExact(operationId, "N", out _));
        Assert.Equal("INTENCION_CARGA", intent.RootElement.GetProperty("estado").GetString());
        Assert.False(intent.RootElement.TryGetProperty("huellaObjeto", out _));
        Assert.Equal(new string('A', 64), intent.RootElement.GetProperty("huellaDestino").GetString());
        Assert.Equal("raw", intent.RootElement.GetProperty("tipoRecurso").GetString());
        if (auditRows.Count >= 2)
        {
            using var ack = System.Text.Json.JsonDocument.Parse(auditRows[1].ValoresNuevos!);
            Assert.Equal(operationId, ack.RootElement.GetProperty("operacionId").GetString());
            Assert.Equal("ACK_CARGA_PROVEEDOR", ack.RootElement.GetProperty("estado").GetString());
            var digest = ack.RootElement.GetProperty("huellaObjeto").GetString();
            Assert.Equal(64, digest!.Length);
            Assert.DoesNotContain(asset.Url, auditRows[1].ValoresNuevos!);
            Assert.DoesNotContain(asset.PublicId, auditRows[1].ValoresNuevos!);
            if (phase is "confirmed" or "audit-failed" or "context-changed-after-final-audit" or "grant-revoked-after-final-audit")
            {
                using var final = System.Text.Json.JsonDocument.Parse(auditRows[2].ValoresNuevos!);
                Assert.Equal(operationId, final.RootElement.GetProperty("operacionId").GetString());
                Assert.Equal(digest, final.RootElement.GetProperty("huellaObjeto").GetString());
                Assert.Equal("CARGA_LOCAL_CONFIRMADA", final.RootElement.GetProperty("estado").GetString());
            }
            else if (auditRows.Count >= 3)
            {
                for (var i = 2; i < auditRows.Count; i++)
                {
                    using var fact = System.Text.Json.JsonDocument.Parse(auditRows[i].ValoresNuevos!);
                    Assert.Equal(i == 2 ? "INTENCION_COMPENSACION_CARGA" : "ACK_COMPENSACION_CARGA",
                        fact.RootElement.GetProperty("estado").GetString());
                    Assert.Equal(operationId, fact.RootElement.GetProperty("operacionId").GetString());
                    Assert.Equal(digest, fact.RootElement.GetProperty("huellaObjeto").GetString());
                    Assert.Equal(new string('A', 64), fact.RootElement.GetProperty("huellaDestino").GetString());
                    Assert.Equal("raw", fact.RootElement.GetProperty("tipoRecurso").GetString());
                    Assert.Equal(3, auditRows[i].EmpresaId);
                    Assert.Equal(5, auditRows[i].UsuarioId);
                    Assert.DoesNotContain(asset.Url, auditRows[i].ValoresNuevos!);
                    Assert.DoesNotContain(asset.PublicId, auditRows[i].ValoresNuevos!);
                }
            }
        }
        storage.Verify(x => x.DeleteAsync(It.IsAny<StorageTenantContext>(), asset.PublicId, asset.ResourceType,
            It.IsAny<CancellationToken>()), phase is "before-save" or "cancel-after-stage" or "capacity-rejected" or "admission-rejected" or "cancel-after-provider" or "compensation-provider-failed" or "compensation-ack-failed" or "stage-compensation-provider-failed" or "stage-compensation-ack-failed" ? Times.Once() : Times.Never());
    }

    [Theory]
    [InlineData(1)]
    [InlineData(2)]
    [InlineData(3)]
    [InlineData(0)]
    public async Task CompraDocumento_Delete_RequiresConfirmedAuditAtEveryBoundary(int failedAudit)
    {
        var (service, documents, storage, auditRepo) = CreateReceiptAuditFixture();
        var saves = 0;
        auditRepo.Setup(x => x.SaveChangesAsync()).ReturnsAsync(() => ++saves != failedAudit);
        storage.Setup(x => x.DeleteConfirmedAsync(It.Is<StorageTenantContext>(t => t.EmpresaId == 3),
            It.Is<DocumentoAlmacenado>(a => a.PublicId == "receipt-99"), CancellationToken.None))
            .Returns(Task.CompletedTask);
        var localConfirmed = false;
        documents.Setup(x => x.ConfirmarRetiroAsync(It.Is<StorageTenantContext>(t => t.EmpresaId == 3),
            It.Is<CompraDocumento>(doc => doc.Id == 99 && doc.EmpresaId == 3),
            It.IsAny<DateTime>(), It.IsAny<Func<Task>>()))
            .Returns(async (StorageTenantContext _, CompraDocumento __, DateTime ___, Func<Task> audit) =>
            {
                await audit();
                localConfirmed = true;
                return true;
            });

        if (failedAudit == 0)
            Assert.True(await service.DeleteAsync(7, 99));
        else
            await Assert.ThrowsAsync<InvalidOperationException>(() => service.DeleteAsync(7, 99));

        Assert.Equal(failedAudit == 0, localConfirmed);
        Assert.Equal(failedAudit == 0 ? 3 : failedAudit, saves);
        storage.Verify(x => x.DeleteConfirmedAsync(It.IsAny<StorageTenantContext>(),
            It.IsAny<DocumentoAlmacenado>(), It.IsAny<CancellationToken>()),
            failedAudit == 1 ? Times.Never() : Times.Once());
        documents.Verify(x => x.ConfirmarRetiroAsync(It.IsAny<StorageTenantContext>(),
            It.IsAny<CompraDocumento>(), It.IsAny<DateTime>(), It.IsAny<Func<Task>>()),
            failedAudit is 1 or 2 ? Times.Never() : Times.Once());
    }

    [Theory]
    [InlineData("confirmed")]
    [InlineData("tenant-after-provider")]
    [InlineData("actor-after-provider")]
    [InlineData("tenant-after-ack")]
    [InlineData("actor-before-final")]
    [InlineData("actor-after-final")]
    public async Task CompraDocumento_Delete_CorrelatesAuditWithOriginalActorAndTenant(string phase)
    {
        DefaultHttpContext? http = null;
        Mock<ICurrentUserService>? actor = null;
        var (service, documents, storage, auditRepo) = CreateReceiptAuditFixture(
            configureContext: (context, user) => { http = context; actor = user; });
        var audits = new List<RegistroAuditoria>();
        auditRepo.Setup(x => x.AddAsync(It.IsAny<RegistroAuditoria>()))
            .Callback<RegistroAuditoria>(audits.Add).Returns(Task.CompletedTask);
        auditRepo.Setup(x => x.SaveChangesAsync()).ReturnsAsync(() =>
        {
            if (phase == "tenant-after-ack" && audits.Count == 2)
                http!.Items[Solqaryn.Application.Security.VerifiedCommercialTenant.AuthorizedEmpresaIdItemKey] = 4;
            if (phase == "actor-after-final" && audits.Count == 3)
                actor!.SetupGet(x => x.UsuarioId).Returns(6);
            return true;
        });
        storage.Setup(x => x.DeleteConfirmedAsync(It.IsAny<StorageTenantContext>(),
                It.IsAny<DocumentoAlmacenado>(), It.IsAny<CancellationToken>()))
            .Callback(() =>
            {
                Assert.Single(audits);
                if (phase == "tenant-after-provider")
                    http!.Items[Solqaryn.Application.Security.VerifiedCommercialTenant.AuthorizedEmpresaIdItemKey] = 4;
                if (phase == "actor-after-provider")
                    actor!.SetupGet(x => x.UsuarioId).Returns(6);
            }).Returns(Task.CompletedTask);
        var localConfirmed = false;
        documents.Setup(x => x.ConfirmarRetiroAsync(It.IsAny<StorageTenantContext>(),
                It.IsAny<CompraDocumento>(), It.IsAny<DateTime>(), It.IsAny<Func<Task>>()))
            .Returns(async (StorageTenantContext _, CompraDocumento __, DateTime ___, Func<Task> audit) =>
            {
                if (phase == "actor-before-final")
                    actor!.SetupGet(x => x.UsuarioId).Returns(6);
                await audit();
                localConfirmed = true;
                return true;
            });
        if (phase == "confirmed")
            Assert.True(await service.DeleteAsync(7, 99));
        else
            await Assert.ThrowsAsync<ForbiddenAccessException>(() => service.DeleteAsync(7, 99));
        Assert.Equal(phase == "confirmed", localConfirmed);
        Assert.Equal(phase switch
        {
            "tenant-after-provider" or "actor-after-provider" => 1,
            "tenant-after-ack" or "actor-before-final" => 2,
            _ => 3
        }, audits.Count);
        Assert.All(audits, fact =>
        {
            Assert.Equal(3, fact.EmpresaId);
            Assert.Equal(5, fact.UsuarioId);
        });
        storage.Verify(x => x.DeleteConfirmedAsync(It.IsAny<StorageTenantContext>(),
            It.IsAny<DocumentoAlmacenado>(), It.IsAny<CancellationToken>()), Times.Once());
        documents.Verify(x => x.ConfirmarRetiroAsync(It.IsAny<StorageTenantContext>(),
            It.IsAny<CompraDocumento>(), It.IsAny<DateTime>(), It.IsAny<Func<Task>>()),
            phase is "confirmed" or "actor-before-final" or "actor-after-final" ? Times.Once() : Times.Never());
    }

    [Theory]
    [InlineData("intent")]
    [InlineData("grant")]
    [InlineData("provider")]
    [InlineData("stable")]
    public async Task CompraDocumento_Delete_PreservesOriginalIdentityAcrossMutableRepositoryResults(string phase)
    {
        var row = new CompraDocumento
        {
            Id = 99, EmpresaId = 3, CompraId = 7, NombreOriginal = "receipt.pdf",
            ContentType = "application/pdf", PublicId = "receipt-99", ResourceType = "raw",
            Url = "https://example.invalid/receipt.pdf", SizeBytes = 8
        };
        void ReplaceLocator()
        {
            row.PublicId = "replacement-99";
            row.Url = "https://example.invalid/replacement.pdf";
        }
        var grants = 0;
        var (service, documents, storage, auditRepo) = CreateReceiptAuditFixture(permissions =>
            permissions.Setup(x => x.VerificarPermisoAsync(3, ModuloSistema.Compras, AccionPermiso.Editar))
                .Returns(() =>
                {
                    if (++grants == 3 && phase == "grant") ReplaceLocator();
                    return Task.CompletedTask;
                }));
        documents.Setup(x => x.GetByIdAsync(7, 99)).ReturnsAsync(row);
        var audits = 0;
        auditRepo.Setup(x => x.SaveChangesAsync()).ReturnsAsync(() =>
        {
            if (++audits == 1 && phase == "intent") ReplaceLocator();
            return true;
        });
        storage.Setup(x => x.DeleteConfirmedAsync(It.IsAny<StorageTenantContext>(),
                It.Is<DocumentoAlmacenado>(a => a.PublicId == "receipt-99"), It.IsAny<CancellationToken>()))
            .Callback(() =>
            {
                if (phase == "provider") ReplaceLocator();
            }).Returns(Task.CompletedTask);
        documents.Setup(x => x.ConfirmarRetiroAsync(It.IsAny<StorageTenantContext>(),
                It.IsAny<CompraDocumento>(), It.IsAny<DateTime>(), It.IsAny<Func<Task>>()))
            .Returns(async (StorageTenantContext _, CompraDocumento snapshot, DateTime __, Func<Task> audit) =>
            {
                Assert.NotSame(row, snapshot);
                Assert.Equal("receipt-99", snapshot.PublicId);
                Assert.Equal("https://example.invalid/receipt.pdf", snapshot.Url);
                if (phase == "provider") return false; // Persisted replacement does not match the original.
                await audit();
                return true;
            });

        if (phase == "provider")
            await Assert.ThrowsAsync<ConflictException>(() => service.DeleteAsync(7, 99));
        else
            Assert.Equal(phase == "stable", await service.DeleteAsync(7, 99));
        var crossedProvider = phase is "provider" or "stable";
        storage.Verify(x => x.DeleteConfirmedAsync(It.IsAny<StorageTenantContext>(),
            It.IsAny<DocumentoAlmacenado>(), It.IsAny<CancellationToken>()),
            crossedProvider ? Times.Once() : Times.Never());
        documents.Verify(x => x.ConfirmarRetiroAsync(It.IsAny<StorageTenantContext>(),
            It.IsAny<CompraDocumento>(), It.IsAny<DateTime>(), It.IsAny<Func<Task>>()),
            crossedProvider ? Times.Once() : Times.Never());
        Assert.Equal(phase == "stable" ? 3 : phase == "provider" ? 2 : 1, audits);
    }

    [Theory]
    [InlineData(false)]
    [InlineData(true)]
    public async Task CompraDocumento_Download_RequiresConfirmedAuditBeforeDeliveringBytes(bool confirmed)
    {
        var (service, _, storage, auditRepo) = CreateReceiptAuditFixture();
        auditRepo.Setup(x => x.SaveChangesAsync()).ReturnsAsync(confirmed);
        await using var bytes = new MemoryStream("%PDF-1.7"u8.ToArray());
        storage.Setup(x => x.DownloadConfirmedAsync(It.Is<StorageTenantContext>(t => t.EmpresaId == 3),
            It.Is<DocumentoAlmacenado>(a => a.PublicId == "receipt-99"), CancellationToken.None))
            .ReturnsAsync(((Stream Contenido, string ContentType)?)(bytes, "application/pdf"));

        if (confirmed)
        {
            var result = await service.DownloadAsync(7, 99);
            Assert.NotNull(result);
            Assert.Same(bytes, result.Value.Contenido);
            Assert.True(bytes.CanRead);
        }
        else
        {
            await Assert.ThrowsAsync<InvalidOperationException>(() => service.DownloadAsync(7, 99));
            Assert.False(bytes.CanRead);
        }
        auditRepo.Verify(x => x.SaveChangesAsync(), Times.Once());
    }

    [Theory]
    [InlineData(1)]
    [InlineData(2)]
    [InlineData(3)]
    [InlineData(4)]
    public async Task CompraDocumento_Download_DeniesRevokedExportGrantAtEachBoundary(int denyAt)
    {
        var checks = 0;
        var (service, documents, storage, auditRepo) = CreateReceiptAuditFixture(permissions =>
            permissions.Setup(x => x.VerificarPermisoAsync(3, ModuloSistema.Compras, AccionPermiso.Exportar))
                .Returns(() => ++checks == denyAt
                    ? Task.FromException(new ForbiddenAccessException("Grant revoked"))
                    : Task.CompletedTask));
        auditRepo.Setup(x => x.SaveChangesAsync()).ReturnsAsync(true);
        await using var bytes = new MemoryStream("%PDF-1.7"u8.ToArray());
        storage.Setup(x => x.DownloadConfirmedAsync(It.Is<StorageTenantContext>(t => t.EmpresaId == 3),
                It.Is<DocumentoAlmacenado>(a => a.PublicId == "receipt-99"), CancellationToken.None))
            .ReturnsAsync(((Stream Contenido, string ContentType)?)(bytes, "application/pdf"));

        await Assert.ThrowsAsync<ForbiddenAccessException>(() => service.DownloadAsync(7, 99));
        Assert.Equal(denyAt, checks);
        if (denyAt == 1)
            documents.Verify(x => x.GetByIdAsync(7, 99), Times.Never());
        storage.Verify(x => x.DownloadConfirmedAsync(It.IsAny<StorageTenantContext>(),
            It.IsAny<DocumentoAlmacenado>(), It.IsAny<CancellationToken>()),
            Times.Exactly(denyAt <= 2 ? 0 : 1));
        auditRepo.Verify(x => x.SaveChangesAsync(), Times.Exactly(denyAt == 4 ? 1 : 0));
        Assert.Equal(denyAt <= 2, bytes.CanRead);
    }

    [Theory]
    [InlineData(100, 3, 7, false)]
    [InlineData(99, 4, 7, false)]
    [InlineData(99, 3, 8, false)]
    [InlineData(99, 3, 7, true)]
    public async Task CompraDocumento_DownloadAndDelete_RejectUnexpectedRepositoryIdentity(
        int id, int empresaId, int compraId, bool eliminado)
    {
        var (service, documents, storage, auditRepo) = CreateReceiptAuditFixture();
        documents.Setup(x => x.GetByIdAsync(7, 99)).ReturnsAsync(new CompraDocumento
        {
            Id = id, EmpresaId = empresaId, CompraId = compraId, Eliminado = eliminado,
            NombreOriginal = "receipt.pdf", ContentType = "application/pdf",
            PublicId = "receipt-99", ResourceType = "raw", Url = "https://example.invalid/receipt.pdf", SizeBytes = 8
        });

        Assert.Null(await service.DownloadAsync(7, 99));
        Assert.False(await service.DeleteAsync(7, 99));
        storage.VerifyNoOtherCalls();
        auditRepo.Verify(x => x.SaveChangesAsync(), Times.Never());
    }

    [Theory]
    [InlineData(false)]
    [InlineData(true)]
    public async Task CompraDocumento_Download_DeniesChangedDocumentIdAndDisposesStream(bool afterAudit)
    {
        var (service, documents, storage, auditRepo) = CreateReceiptAuditFixture();
        CompraDocumento Row(int id) => new()
        {
            Id = id, EmpresaId = 3, CompraId = 7, NombreOriginal = "receipt.pdf",
            ContentType = "application/pdf", PublicId = "receipt-99", ResourceType = "raw",
            Url = "https://example.invalid/receipt.pdf", SizeBytes = 8
        };
        var sequence = documents.SetupSequence(x => x.GetByIdAsync(7, 99)).ReturnsAsync(Row(99));
        if (afterAudit) sequence.ReturnsAsync(Row(99));
        sequence.ReturnsAsync(Row(100));
        auditRepo.Setup(x => x.SaveChangesAsync()).ReturnsAsync(true);
        await using var bytes = new MemoryStream("%PDF-1.7"u8.ToArray());
        storage.Setup(x => x.DownloadConfirmedAsync(It.Is<StorageTenantContext>(t => t.EmpresaId == 3),
            It.Is<DocumentoAlmacenado>(a => a.PublicId == "receipt-99"), CancellationToken.None))
            .ReturnsAsync(((Stream Contenido, string ContentType)?)(bytes, "application/pdf"));

        Assert.Null(await service.DownloadAsync(7, 99));
        Assert.False(bytes.CanRead);
        auditRepo.Verify(x => x.SaveChangesAsync(), Times.Exactly(afterAudit ? 1 : 0));
    }

    [Theory]
    [InlineData(0)]
    [InlineData(1)]
    [InlineData(2)]
    public async Task CompraDocumento_List_RequiresLiveReadGrantBeforeAndAfterRead(int denyAt)
    {
        var checks = 0;
        var (service, documents, _, _) = CreateReceiptAuditFixture(permissions =>
            permissions.Setup(x => x.VerificarPermisoAsync(3, ModuloSistema.Compras, AccionPermiso.Ver))
                .Returns(() => ++checks == denyAt
                    ? Task.FromException(new ForbiddenAccessException("Grant revoked"))
                    : Task.CompletedTask));
        documents.Setup(x => x.GetByCompraIdAsync(7)).ReturnsAsync(new List<CompraDocumento>
        {
            new() { Id = 99, EmpresaId = 3, CompraId = 7, NombreOriginal = "own.pdf",
                ContentType = "application/pdf" }
        });

        if (denyAt == 0)
            Assert.Equal(99, Assert.Single(await service.GetByCompraAsync(7)).Id);
        else
            await Assert.ThrowsAsync<ForbiddenAccessException>(() => service.GetByCompraAsync(7));
        Assert.Equal(denyAt == 0 ? 2 : denyAt, checks);
        documents.Verify(x => x.GetByCompraIdAsync(7), Times.Exactly(denyAt == 1 ? 0 : 1));
    }

    [Theory]
    [InlineData(4, 7, false)]
    [InlineData(3, 8, false)]
    [InlineData(3, 7, true)]
    public async Task CompraDocumento_List_RejectsUnexpectedOwnershipOrTombstone(int tenant, int purchase, bool deleted)
    {
        var (service, documents, _, _) = CreateReceiptAuditFixture();
        documents.Setup(x => x.GetByCompraIdAsync(7)).ReturnsAsync(new List<CompraDocumento>
        {
            new() { Id = 99, EmpresaId = tenant, CompraId = purchase,
                Eliminado = deleted, ContentType = "application/pdf" }
        });
        await Assert.ThrowsAsync<ForbiddenAccessException>(() => service.GetByCompraAsync(7));
    }

    [Theory]
    [InlineData("purchase", "header")]
    [InlineData("purchase", "marker")]
    [InlineData("purchase", "marker-removed")]
    [InlineData("purchase", "actor")]
    [InlineData("purchase", "cancel")]
    [InlineData("list", "header")]
    [InlineData("list", "marker")]
    [InlineData("list", "actor")]
    [InlineData("list", "cancel")]
    [InlineData("recheck", "header")]
    [InlineData("recheck", "cancel")]
    public async Task CompraDocumento_List_StopsAtInvalidatedReadBoundary(string boundary, string change)
    {
        using var cts = new CancellationTokenSource();
        Action invalidate = () => throw new InvalidOperationException("Missing fixture");
        var checks = 0;
        var purchaseReads = 0;
        var (service, documents, storage, auditRepo) = CreateReceiptAuditFixture(
            permissions => permissions.Setup(x => x.VerificarPermisoAsync(3, ModuloSistema.Compras, AccionPermiso.Ver))
                .Returns(() => { checks++; return Task.CompletedTask; }),
            (http, actor) =>
            {
                http.RequestAborted = cts.Token;
                invalidate = () =>
                {
                    if (change == "cancel") cts.Cancel();
                    else ChangeReceiptContext(http, actor, change);
                };
            },
            purchases => purchases.Setup(x => x.GetByIdAsync(7)).ReturnsAsync(() =>
            {
                purchaseReads++;
                if ((boundary == "purchase" && purchaseReads == 1) ||
                    (boundary == "recheck" && purchaseReads == 2)) invalidate();
                return new Compra { Id = 7, EmpresaId = 3, NumeroCompra = "COM-000007" };
            }));
        documents.Setup(x => x.GetByCompraIdAsync(7)).ReturnsAsync(() =>
        {
            if (boundary == "list") invalidate();
            return new List<CompraDocumento>
            {
                new() { Id = 99, EmpresaId = 3, CompraId = 7, NombreOriginal = "own.pdf", ContentType = "application/pdf" }
            };
        });

        if (change == "cancel")
            await Assert.ThrowsAnyAsync<OperationCanceledException>(() => service.GetByCompraAsync(7));
        else
            await Assert.ThrowsAsync<ForbiddenAccessException>(() => service.GetByCompraAsync(7));

        Assert.Equal(1, checks);
        Assert.Equal(boundary == "recheck" ? 2 : 1, purchaseReads);
        documents.Verify(x => x.GetByCompraIdAsync(7), Times.Exactly(boundary == "purchase" ? 0 : 1));
        storage.VerifyNoOtherCalls();
        auditRepo.VerifyNoOtherCalls();
    }

    [Theory]
    [InlineData(1, 4, 7, false)]
    [InlineData(1, 3, 8, false)]
    [InlineData(1, 3, 7, true)]
    [InlineData(2, 4, 7, false)]
    [InlineData(2, 3, 8, false)]
    [InlineData(2, 3, 7, true)]
    public async Task CompraDocumento_List_RejectsInvalidParentAtEachRead(int invalidAt, int empresa, int id, bool deleted)
    {
        var reads = 0;
        var checks = 0;
        var (service, documents, storage, auditRepo) = CreateReceiptAuditFixture(
            permissions => permissions.Setup(x => x.VerificarPermisoAsync(3, ModuloSistema.Compras, AccionPermiso.Ver))
                .Returns(() => { checks++; return Task.CompletedTask; }),
            configurePurchases: purchases => purchases.Setup(x => x.GetByIdAsync(7)).ReturnsAsync(() =>
            {
                if (++reads == invalidAt)
                    return new Compra { Id = id, EmpresaId = empresa, Eliminado = deleted, NumeroCompra = "COM-000007" };
                return new Compra { Id = 7, EmpresaId = 3, NumeroCompra = "COM-000007" };
            }));
        documents.Setup(x => x.GetByCompraIdAsync(7)).ReturnsAsync(new List<CompraDocumento>
        {
            new() { Id = 99, EmpresaId = 3, CompraId = 7, NombreOriginal = "own.pdf", ContentType = "application/pdf" }
        });

        await Assert.ThrowsAsync<ForbiddenAccessException>(() => service.GetByCompraAsync(7));
        Assert.Equal(invalidAt, reads);
        Assert.Equal(1, checks);
        documents.Verify(x => x.GetByCompraIdAsync(7), Times.Exactly(invalidAt == 1 ? 0 : 1));
        storage.VerifyNoOtherCalls();
        auditRepo.VerifyNoOtherCalls();
    }

    [Fact]
    public async Task CompraDocumento_Upload_RevokedDuringCountNeverCreatesRemoteObject()
    {
        var revoked = false;
        var (service, documents, storage, auditRepo) = CreateReceiptAuditFixture(permissions =>
            permissions.Setup(x => x.VerificarPermisoAsync(3, ModuloSistema.Compras, AccionPermiso.Editar))
                .Returns(() => revoked
                    ? Task.FromException(new ForbiddenAccessException("Grant revoked"))
                    : Task.CompletedTask));
        documents.Setup(x => x.CountByCompraIdAsync(7))
            .ReturnsAsync(() => { revoked = true; return 0; });
        var bytes = "%PDF-1.7 fixture"u8.ToArray();
        await using var stream = new MemoryStream(bytes);
        IFormFile archivo = new FormFile(stream, 0, bytes.Length, "archivo", "comprobante.pdf")
        {
            Headers = new HeaderDictionary(),
            ContentType = "application/pdf"
        };

        await Assert.ThrowsAsync<ForbiddenAccessException>(() => service.UploadAsync(7, archivo));
        Assert.True(revoked);
        storage.Verify(x => x.UploadReservedAsync(It.IsAny<StorageTenantContext>(),
            It.IsAny<IFormFile>(), It.IsAny<CompraDocumentoReservaCarga>(), It.IsAny<CancellationToken>()), Times.Never());
        documents.Verify(x => x.AddAsync(It.IsAny<CompraDocumento>()), Times.Never());
        documents.Verify(x => x.SaveChangesAsync(), Times.Never());
        auditRepo.Verify(x => x.SaveChangesAsync(), Times.Never());
    }

    [Theory]
    [InlineData(1, "header")]
    [InlineData(2, "header")]
    [InlineData(2, "marker")]
    [InlineData(2, "marker-removed")]
    [InlineData(2, "actor")]
    public async Task CompraDocumento_List_DeniesChangedContextDuringSuccessfulGrant(int changeAt, string change)
    {
        var checks = 0;
        Action changeContext = () => throw new InvalidOperationException("Missing fixture");
        var (service, documents, storage, auditRepo) = CreateReceiptAuditFixture(permissions =>
            permissions.Setup(x => x.VerificarPermisoAsync(3, ModuloSistema.Compras, AccionPermiso.Ver))
                .Returns(() =>
                {
                    if (++checks == changeAt) changeContext();
                    return Task.CompletedTask;
                }), (http, actor) => changeContext = () => ChangeReceiptContext(http, actor, change));
        documents.Setup(x => x.GetByCompraIdAsync(7)).ReturnsAsync(new List<CompraDocumento>
        {
            new() { Id = 99, EmpresaId = 3, CompraId = 7, NombreOriginal = "own.pdf", ContentType = "application/pdf" }
        });

        await Assert.ThrowsAsync<ForbiddenAccessException>(() => service.GetByCompraAsync(7));
        Assert.Equal(changeAt, checks);
        documents.Verify(x => x.GetByCompraIdAsync(7), Times.Exactly(changeAt == 1 ? 0 : 1));
        storage.VerifyNoOtherCalls();
        auditRepo.Verify(x => x.SaveChangesAsync(), Times.Never());
    }

    [Theory]
    [InlineData("purchase", 1, "header")]
    [InlineData("purchase", 2, "marker")]
    [InlineData("purchase", 3, "actor")]
    [InlineData("purchase", 4, "cancel")]
    [InlineData("document", 1, "marker-removed")]
    [InlineData("document", 1, "cancel")]
    [InlineData("document", 2, "header")]
    [InlineData("document", 2, "cancel")]
    [InlineData("document", 3, "actor")]
    [InlineData("document", 3, "cancel")]
    public async Task CompraDocumento_Download_StopsAtInvalidatedReadBoundary(string boundary, int at, string change)
    {
        using var cts = new CancellationTokenSource();
        Action invalidate = () => throw new InvalidOperationException("Missing fixture");
        var purchaseReads = 0;
        var documentReads = 0;
        var (service, documents, storage, auditRepo) = CreateReceiptAuditFixture(
            configureContext: (http, actor) =>
            {
                http.RequestAborted = cts.Token;
                invalidate = () =>
                {
                    if (change == "cancel") cts.Cancel();
                    else ChangeReceiptContext(http, actor, change);
                };
            },
            configurePurchases: purchases => purchases.Setup(x => x.GetByIdAsync(7)).ReturnsAsync(() =>
            {
                if (++purchaseReads == at && boundary == "purchase") invalidate();
                return new Compra { Id = 7, EmpresaId = 3, NumeroCompra = "COM-000007" };
            }));
        documents.Setup(x => x.GetByIdAsync(7, 99)).ReturnsAsync(() =>
        {
            if (++documentReads == at && boundary == "document") invalidate();
            return new CompraDocumento
            {
                Id = 99, EmpresaId = 3, CompraId = 7, NombreOriginal = "receipt.pdf",
                ContentType = "application/pdf", PublicId = "receipt-99", ResourceType = "raw",
                Url = "https://example.invalid/receipt.pdf", SizeBytes = 8
            };
        });
        auditRepo.Setup(x => x.SaveChangesAsync()).ReturnsAsync(true);
        await using var bytes = new MemoryStream("%PDF-1.7"u8.ToArray());
        storage.Setup(x => x.DownloadConfirmedAsync(It.IsAny<StorageTenantContext>(),
            It.IsAny<DocumentoAlmacenado>(), cts.Token))
            .ReturnsAsync(((Stream Contenido, string ContentType)?)(bytes, "application/pdf"));

        if (change == "cancel")
            await Assert.ThrowsAnyAsync<OperationCanceledException>(() => service.DownloadAsync(7, 99));
        else
            await Assert.ThrowsAsync<ForbiddenAccessException>(() => service.DownloadAsync(7, 99));

        var afterProvider = boundary == "purchase" ? at >= 3 : at >= 2;
        var afterAudit = boundary == "purchase" ? at == 4 : at == 3;
        Assert.Equal(boundary == "purchase" ? at : (at == 1 ? 1 : at + 1), purchaseReads);
        Assert.Equal(boundary == "purchase" ? (at <= 2 ? at - 1 : at - 2) : at, documentReads);
        storage.Verify(x => x.DownloadConfirmedAsync(It.IsAny<StorageTenantContext>(),
            It.IsAny<DocumentoAlmacenado>(), It.IsAny<CancellationToken>()),
            Times.Exactly(afterProvider ? 1 : 0));
        auditRepo.Verify(x => x.SaveChangesAsync(), Times.Exactly(afterAudit ? 1 : 0));
        Assert.Equal(!afterProvider, bytes.CanRead);
    }

    [Theory]
    [InlineData(1, 8, 3, false)]
    [InlineData(2, 7, 4, false)]
    [InlineData(3, 7, 3, true)]
    [InlineData(4, 8, 3, false)]
    public async Task CompraDocumento_Download_RejectsUnexpectedParentAtEachRead(
        int invalidAt, int id, int empresaId, bool eliminado)
    {
        var reads = 0;
        var (service, documents, storage, auditRepo) = CreateReceiptAuditFixture(
            configurePurchases: purchases => purchases.Setup(x => x.GetByIdAsync(7)).ReturnsAsync(() =>
                ++reads == invalidAt
                    ? new Compra { Id = id, EmpresaId = empresaId, Eliminado = eliminado, NumeroCompra = "invalid" }
                    : new Compra { Id = 7, EmpresaId = 3, NumeroCompra = "COM-000007" }));
        auditRepo.Setup(x => x.SaveChangesAsync()).ReturnsAsync(true);
        await using var bytes = new MemoryStream("%PDF-1.7"u8.ToArray());
        storage.Setup(x => x.DownloadConfirmedAsync(It.IsAny<StorageTenantContext>(),
            It.IsAny<DocumentoAlmacenado>(), It.IsAny<CancellationToken>()))
            .ReturnsAsync(((Stream Contenido, string ContentType)?)(bytes, "application/pdf"));

        await Assert.ThrowsAsync<ForbiddenAccessException>(() => service.DownloadAsync(7, 99));
        Assert.Equal(invalidAt, reads);
        documents.Verify(x => x.GetByIdAsync(7, 99),
            Times.Exactly(invalidAt <= 2 ? invalidAt - 1 : invalidAt - 2));
        storage.Verify(x => x.DownloadConfirmedAsync(It.IsAny<StorageTenantContext>(),
            It.IsAny<DocumentoAlmacenado>(), It.IsAny<CancellationToken>()),
            Times.Exactly(invalidAt >= 3 ? 1 : 0));
        auditRepo.Verify(x => x.SaveChangesAsync(), Times.Exactly(invalidAt == 4 ? 1 : 0));
        Assert.Equal(invalidAt <= 2, bytes.CanRead);
    }

    [Fact]
    public async Task CompraDocumento_Download_RejectsMutatedTrackedDocumentAndDisposesStream()
    {
        var (service, documents, storage, auditRepo) = CreateReceiptAuditFixture();
        var row = new CompraDocumento
        {
            Id = 99, EmpresaId = 3, CompraId = 7, NombreOriginal = "receipt.pdf",
            ContentType = "application/pdf", PublicId = "receipt-99", ResourceType = "raw",
            Url = "https://example.invalid/receipt.pdf", SizeBytes = 8
        };
        documents.Setup(x => x.GetByIdAsync(7, 99)).ReturnsAsync(row);
        await using var bytes = new MemoryStream("%PDF-1.7"u8.ToArray());
        storage.Setup(x => x.DownloadConfirmedAsync(It.IsAny<StorageTenantContext>(),
            It.IsAny<DocumentoAlmacenado>(), It.IsAny<CancellationToken>()))
            .ReturnsAsync(() =>
            {
                row.NombreOriginal = "changed.pdf";
                return ((Stream Contenido, string ContentType)?)(bytes, "application/pdf");
            });

        Assert.Null(await service.DownloadAsync(7, 99));
        Assert.False(bytes.CanRead);
        auditRepo.Verify(x => x.SaveChangesAsync(), Times.Never());
    }

    [Theory]
    [InlineData(1, "header")]
    [InlineData(2, "marker")]
    [InlineData(3, "marker-removed")]
    [InlineData(4, "header")]
    [InlineData(4, "marker")]
    [InlineData(4, "actor")]
    public async Task CompraDocumento_Download_DeniesChangedContextDuringSuccessfulGrant(int changeAt, string change)
    {
        var checks = 0;
        Action changeContext = () => throw new InvalidOperationException("Missing fixture");
        var (service, documents, storage, auditRepo) = CreateReceiptAuditFixture(permissions =>
            permissions.Setup(x => x.VerificarPermisoAsync(3, ModuloSistema.Compras, AccionPermiso.Exportar))
                .Returns(() =>
                {
                    if (++checks == changeAt) changeContext();
                    return Task.CompletedTask;
                }), (http, actor) => changeContext = () => ChangeReceiptContext(http, actor, change));
        auditRepo.Setup(x => x.SaveChangesAsync()).ReturnsAsync(true);
        await using var bytes = new MemoryStream("%PDF-1.7"u8.ToArray());
        storage.Setup(x => x.DownloadConfirmedAsync(It.Is<StorageTenantContext>(t => t.EmpresaId == 3),
            It.Is<DocumentoAlmacenado>(a => a.PublicId == "receipt-99"), CancellationToken.None))
            .ReturnsAsync(((Stream Contenido, string ContentType)?)(bytes, "application/pdf"));

        await Assert.ThrowsAsync<ForbiddenAccessException>(() => service.DownloadAsync(7, 99));
        Assert.Equal(changeAt, checks);
        if (changeAt == 1) documents.Verify(x => x.GetByIdAsync(7, 99), Times.Never());
        storage.Verify(x => x.DownloadConfirmedAsync(It.IsAny<StorageTenantContext>(),
            It.IsAny<DocumentoAlmacenado>(), It.IsAny<CancellationToken>()),
            Times.Exactly(changeAt <= 2 ? 0 : 1));
        auditRepo.Verify(x => x.SaveChangesAsync(), Times.Exactly(changeAt == 4 ? 1 : 0));
        Assert.Equal(changeAt <= 2, bytes.CanRead);
    }

    [Theory]
    [InlineData(1, "header")]
    [InlineData(2, "header")]
    [InlineData(3, "header")]
    [InlineData(3, "marker")]
    [InlineData(3, "marker-removed")]
    [InlineData(3, "actor")]
    [InlineData(4, "header")]
    public async Task CompraDocumento_Upload_DeniesChangedContextDuringSuccessfulEditGrant(int changeAt, string change)
    {
        var checks = 0;
        Action changeContext = () => throw new InvalidOperationException("Missing fixture");
        var (service, documents, storage, auditRepo) = CreateReceiptAuditFixture(permissions =>
            permissions.Setup(x => x.VerificarPermisoAsync(3, ModuloSistema.Compras, AccionPermiso.Editar))
                .Returns(() =>
                {
                    if (++checks == changeAt) changeContext();
                    return Task.CompletedTask;
                }), (http, actor) => changeContext = () => ChangeReceiptContext(http, actor, change));
        documents.Setup(x => x.CountByCompraIdAsync(7)).ReturnsAsync(0);
        auditRepo.Setup(x => x.SaveChangesAsync()).ReturnsAsync(true);
        storage.Setup(x => x.PrepararCarga(It.IsAny<StorageTenantContext>(), It.IsAny<string>(), It.IsAny<string>()))
            .Returns((StorageTenantContext _, string op, string mime) =>
                new CompraDocumentoReservaCarga(op, CompraDocumentoReservaCarga.TipoRecurso(mime), new string('A', 64)));
        var bytes = "%PDF-1.7 fixture"u8.ToArray();
        await using var stream = new MemoryStream(bytes);
        IFormFile archivo = new FormFile(stream, 0, bytes.Length, "archivo", "comprobante.pdf")
        {
            Headers = new HeaderDictionary(),
            ContentType = "application/pdf"
        };
        storage.Setup(x => x.UploadReservedAsync(It.IsAny<StorageTenantContext>(), archivo,
            It.IsAny<CompraDocumentoReservaCarga>(), CancellationToken.None))
            .ReturnsAsync(new DocumentoAlmacenado("https://example.invalid/receipt.pdf",
                "receipt-99", "raw", "application/pdf", bytes.Length));

        await Assert.ThrowsAsync<ForbiddenAccessException>(() => service.UploadAsync(7, archivo));
        Assert.Equal(changeAt, checks);
        storage.Verify(x => x.PrepararCarga(It.IsAny<StorageTenantContext>(), It.IsAny<string>(), It.IsAny<string>()),
            Times.Exactly(changeAt >= 3 ? 1 : 0));
        storage.Verify(x => x.UploadReservedAsync(It.IsAny<StorageTenantContext>(), archivo,
            It.IsAny<CompraDocumentoReservaCarga>(), CancellationToken.None), Times.Exactly(changeAt == 4 ? 1 : 0));
        storage.Verify(x => x.DeleteAsync(It.IsAny<StorageTenantContext>(), It.IsAny<string>(),
            It.IsAny<string>(), It.IsAny<CancellationToken>()), Times.Never());
        documents.Verify(x => x.AddAsync(It.IsAny<CompraDocumento>()), Times.Never());
        auditRepo.Verify(x => x.SaveChangesAsync(), Times.Exactly(changeAt < 3 ? 0 : changeAt == 3 ? 1 : 2));
    }

    [Theory]
    [InlineData(1, "header")]
    [InlineData(2, "header")]
    [InlineData(3, "header")]
    [InlineData(3, "marker")]
    [InlineData(3, "marker-removed")]
    [InlineData(3, "actor")]
    public async Task CompraDocumento_Delete_DeniesChangedContextDuringSuccessfulEditGrant(int changeAt, string change)
    {
        var checks = 0;
        Action changeContext = () => throw new InvalidOperationException("Missing fixture");
        var (service, documents, storage, auditRepo) = CreateReceiptAuditFixture(permissions =>
            permissions.Setup(x => x.VerificarPermisoAsync(3, ModuloSistema.Compras, AccionPermiso.Editar))
                .Returns(() =>
                {
                    if (++checks == changeAt) changeContext();
                    return Task.CompletedTask;
                }), (http, actor) => changeContext = () => ChangeReceiptContext(http, actor, change));
        auditRepo.Setup(x => x.SaveChangesAsync()).ReturnsAsync(true);

        await Assert.ThrowsAsync<ForbiddenAccessException>(() => service.DeleteAsync(7, 99));
        Assert.Equal(changeAt, checks);
        documents.Verify(x => x.GetByIdAsync(7, 99), Times.Exactly(changeAt == 1 ? 0 : changeAt == 2 ? 1 : 2));
        storage.VerifyNoOtherCalls();
        auditRepo.Verify(x => x.SaveChangesAsync(), Times.Exactly(changeAt == 3 ? 1 : 0));
    }

    [Theory]
    [InlineData("intent", "header")]
    [InlineData("intent", "marker")]
    [InlineData("intent", "marker-removed")]
    [InlineData("intent", "actor")]
    [InlineData("reread", "header")]
    [InlineData("reread", "marker")]
    [InlineData("reread", "marker-removed")]
    [InlineData("reread", "actor")]
    public async Task CompraDocumento_Delete_StopsBeforeNextDependencyAfterIntentOrReread(string boundary, string change)
    {
        Action invalidate = () => throw new InvalidOperationException("Missing fixture");
        var checks = 0;
        var reads = 0;
        var (service, documents, storage, auditRepo) = CreateReceiptAuditFixture(permissions =>
            permissions.Setup(x => x.VerificarPermisoAsync(3, ModuloSistema.Compras, AccionPermiso.Editar))
                .Returns(() => { checks++; return Task.CompletedTask; }),
            (http, actor) => invalidate = () => ChangeReceiptContext(http, actor, change));
        documents.Setup(x => x.GetByIdAsync(7, 99)).ReturnsAsync(() =>
        {
            if (++reads == 2 && boundary == "reread") invalidate();
            return new CompraDocumento
            {
                Id = 99, CompraId = 7, EmpresaId = 3, NombreOriginal = "receipt.pdf",
                Url = "https://example.invalid/receipt.pdf", PublicId = "receipt-99",
                ResourceType = "raw", ContentType = "application/pdf", SizeBytes = 8
            };
        });
        auditRepo.Setup(x => x.SaveChangesAsync()).ReturnsAsync(() =>
        {
            if (boundary == "intent") invalidate();
            return true;
        });

        await Assert.ThrowsAsync<ForbiddenAccessException>(() => service.DeleteAsync(7, 99));
        Assert.Equal(2, checks);
        Assert.Equal(boundary == "intent" ? 1 : 2, reads);
        auditRepo.Verify(x => x.SaveChangesAsync(), Times.Once());
        storage.VerifyNoOtherCalls();
        documents.Verify(x => x.ConfirmarRetiroAsync(It.IsAny<StorageTenantContext>(),
            It.IsAny<CompraDocumento>(), It.IsAny<DateTime>(), It.IsAny<Func<Task>>()), Times.Never());
    }

    [Theory]
    [InlineData("purchase", "header")]
    [InlineData("purchase", "marker")]
    [InlineData("purchase", "marker-removed")]
    [InlineData("purchase", "actor")]
    [InlineData("purchase", "cancel")]
    [InlineData("document", "header")]
    [InlineData("document", "marker")]
    [InlineData("document", "marker-removed")]
    [InlineData("document", "actor")]
    [InlineData("document", "cancel")]
    public async Task CompraDocumento_Delete_StopsBeforeNextDependencyAfterInitialReads(string boundary, string change)
    {
        using var cts = new CancellationTokenSource();
        Action invalidate = () => throw new InvalidOperationException("Missing fixture");
        var checks = 0;
        var (service, documents, storage, auditRepo) = CreateReceiptAuditFixture(
            permissions => permissions.Setup(x => x.VerificarPermisoAsync(3, ModuloSistema.Compras, AccionPermiso.Editar))
                .Returns(() => { checks++; return Task.CompletedTask; }),
            (http, actor) =>
            {
                http.RequestAborted = cts.Token;
                invalidate = () =>
                {
                    if (change == "cancel") cts.Cancel();
                    else ChangeReceiptContext(http, actor, change);
                };
            },
            purchases => purchases.Setup(x => x.GetByIdAsync(7)).ReturnsAsync(() =>
            {
                if (boundary == "purchase") invalidate();
                return new Compra { Id = 7, EmpresaId = 3, NumeroCompra = "COM-000007" };
            }));
        documents.Setup(x => x.GetByIdAsync(7, 99)).ReturnsAsync(() =>
        {
            if (boundary == "document") invalidate();
            return new CompraDocumento
            {
                Id = 99, CompraId = 7, EmpresaId = 3, NombreOriginal = "receipt.pdf",
                Url = "https://example.invalid/receipt.pdf", PublicId = "receipt-99",
                ResourceType = "raw", ContentType = "application/pdf", SizeBytes = 8
            };
        });

        if (change == "cancel")
            await Assert.ThrowsAnyAsync<OperationCanceledException>(() => service.DeleteAsync(7, 99));
        else
            await Assert.ThrowsAsync<ForbiddenAccessException>(() => service.DeleteAsync(7, 99));

        Assert.Equal(1, checks);
        documents.Verify(x => x.GetByIdAsync(7, 99), Times.Exactly(boundary == "purchase" ? 0 : 1));
        storage.VerifyNoOtherCalls();
        auditRepo.VerifyNoOtherCalls();
        documents.Verify(x => x.ConfirmarRetiroAsync(It.IsAny<StorageTenantContext>(),
            It.IsAny<CompraDocumento>(), It.IsAny<DateTime>(), It.IsAny<Func<Task>>()), Times.Never());
    }

    private static void ChangeReceiptContext(DefaultHttpContext http, Mock<ICurrentUserService> actor, string change)
    {
        switch (change)
        {
            case "header":
                http.Request.Headers[StorageTenantContextResolver.EmpresaHeader] = "4";
                break;
            case "marker":
                http.Items[Solqaryn.Application.Security.VerifiedCommercialTenant.AuthorizedEmpresaIdItemKey] = 4;
                break;
            case "marker-removed":
                http.Items.Remove(Solqaryn.Application.Security.VerifiedCommercialTenant.AuthorizedEmpresaIdItemKey);
                break;
            case "actor":
                actor.SetupGet(x => x.UsuarioId).Returns(6);
                break;
            default:
                throw new ArgumentOutOfRangeException(nameof(change));
        }
    }

    private static (CompraDocumentoService Service, Mock<ICompraDocumentoRepository> Documents,
        Mock<ICompraDocumentoStorageService> Storage, Mock<IAuditoriaRepository> AuditRepo) CreateReceiptAuditFixture(
        Action<Mock<IPermisoService>>? configurePermissions = null,
        Action<DefaultHttpContext, Mock<ICurrentUserService>>? configureContext = null,
        Action<Mock<ICompraRepository>>? configurePurchases = null)
    {
        var purchases = new Mock<ICompraRepository>();
        purchases.Setup(x => x.GetByIdAsync(7))
            .ReturnsAsync(new Compra { Id = 7, EmpresaId = 3, NumeroCompra = "COM-000007" });
        configurePurchases?.Invoke(purchases);
        var documents = new Mock<ICompraDocumentoRepository>();
        documents.Setup(x => x.GetByIdAsync(7, 99)).ReturnsAsync(new CompraDocumento
        {
            Id = 99, CompraId = 7, EmpresaId = 3, NombreOriginal = "receipt.pdf",
            Url = "https://example.invalid/receipt.pdf", PublicId = "receipt-99",
            ResourceType = "raw", ContentType = "application/pdf", SizeBytes = 8
        });
        var storage = new Mock<ICompraDocumentoStorageService>(MockBehavior.Strict);
        var http = new DefaultHttpContext();
        http.Request.Headers[StorageTenantContextResolver.EmpresaHeader] = "3";
        http.Items[Solqaryn.Application.Security.VerifiedCommercialTenant.AuthorizedEmpresaIdItemKey] = 3;
        var accessor = new HttpContextAccessor { HttpContext = http };
        var userScope = new Mock<IUsuarioScopeService>();
        userScope.Setup(x => x.ObtenerActualAsync(3, It.IsAny<CancellationToken>()))
            .ReturnsAsync(new UsuarioTenantScopeActual(5, 3, 1, "Admin", true));
        var permissions = new Mock<IPermisoService>(MockBehavior.Strict);
        permissions.Setup(x => x.VerificarPermisoAsync(3, ModuloSistema.Compras, AccionPermiso.Editar))
            .Returns(Task.CompletedTask);
        permissions.Setup(x => x.VerificarPermisoAsync(3, ModuloSistema.Compras, AccionPermiso.Exportar))
            .Returns(Task.CompletedTask);
        permissions.Setup(x => x.VerificarPermisoAsync(3, ModuloSistema.Compras, AccionPermiso.Ver))
            .Returns(Task.CompletedTask);
        configurePermissions?.Invoke(permissions);
        var actor = new Mock<ICurrentUserService>();
        actor.SetupGet(x => x.UsuarioId).Returns(5);
        configureContext?.Invoke(http, actor);
        var user = actor.Object;
        var auditRepo = new Mock<IAuditoriaRepository>(MockBehavior.Strict);
        auditRepo.Setup(x => x.AddAsync(It.IsAny<RegistroAuditoria>())).Returns(Task.CompletedTask);
        var audit = new AuditoriaService(auditRepo.Object, user, accessor,
            Microsoft.Extensions.Logging.Abstractions.NullLogger<AuditoriaService>.Instance);
        return (new CompraDocumentoService(purchases.Object, documents.Object, storage.Object,
            user, audit, accessor, userScope.Object, permissions.Object), documents, storage, auditRepo);
    }

    [Theory]
    [InlineData("application/pdf", "raw", "application/pdf", "255044462D312E37", 8, true)]
    [InlineData("application/pdf", "raw", "application/octet-stream", "255044462D312E37", 8, true)]
    [InlineData("application/pdf", "raw", "text/html", "255044462D312E37", 8, false)]
    [InlineData("application/pdf", "raw", "application/pdf", "3C68746D6C3E2121", 8, false)]
    [InlineData("application/pdf", "raw", "application/pdf", "255044462D312E37", 9, false)]
    [InlineData("application/pdf", "raw", "application/pdf", "255044462D312E37", 7, false)]
    [InlineData("image/jpeg", "image", "image/jpeg", "FFD8FF0001", 30, true)]
    [InlineData("image/png", "image", "image/png", "89504E470D0A1A0A00", 30, true)]
    [InlineData("image/webp", "image", "application/octet-stream", "524946460000000057454250", 30, true)]
    [InlineData("image/jpeg", "image", "image/png", "FFD8FF0001", 30, false)]
    [InlineData("image/webp", "image", "image/webp", "524946460000000058585858", 30, false)]
    [InlineData("image/png", "image", "image/png", "89504E47", 30, false)]
    [InlineData("image/svg+xml", "image", "image/svg+xml", "3C7376673E", 5, false)]
    [InlineData("application/pdf", "image", "application/pdf", "255044462D312E37", 8, false)]
    [InlineData("application/pdf", "raw", "application/pdf", "255044462D312E37", 0, false)]
    public async Task CompraDocumentoStorage_ValidatesPersistedReceiptAgainstProviderBody(
        string storedType, string resourceType, string returnedType, string hex, long storedSize, bool accepted)
    {
        var bytes = Convert.FromHexString(hex);
        using var content = new ByteArrayContent(bytes);
        content.Headers.ContentType = new System.Net.Http.Headers.MediaTypeHeaderValue(returnedType);
        using var handler = new ReceiptResponseHandler(content);
        using var client = new HttpClient(handler);
        var asset = new DocumentoAlmacenado("https://example.invalid/receipt",
            "receipt", resourceType, storedType, storedSize);

        var result = await CompraDocumentoDownloadPolicy.DownloadAsync(
            client, asset, 10 * 1024 * 1024, CancellationToken.None);
        if (accepted)
        {
            Assert.NotNull(result);
            await using var body = result.Value.Contenido;
            Assert.Equal(storedType, result.Value.ContentType);
            Assert.Equal(0L, body.Position);
            using var actual = new MemoryStream();
            await body.CopyToAsync(actual);
            Assert.Equal(bytes, actual.ToArray());
        }
        else
            Assert.Null(result);

        var invalidMetadata = storedType == "image/svg+xml" ||
            resourceType == "image" && storedType == "application/pdf" || storedSize <= 0;
        Assert.Equal(invalidMetadata ? 0 : 1, handler.Requests);
    }

    [Fact]
    public async Task CompraDocumentoStorage_CancelledReceiptNeverRequestsProvider()
    {
        using var content = new ByteArrayContent("%PDF-1.7"u8.ToArray());
        using var handler = new ReceiptResponseHandler(content);
        using var client = new HttpClient(handler);
        var asset = new DocumentoAlmacenado("https://example.invalid/receipt",
            "receipt", "raw", "application/pdf", 8);
        await Assert.ThrowsAnyAsync<OperationCanceledException>(() =>
            CompraDocumentoDownloadPolicy.DownloadAsync(client, asset, 10 * 1024 * 1024,
                new CancellationToken(true)));
        Assert.Equal(0, handler.Requests);
    }

    private sealed class ReceiptResponseHandler(HttpContent content) : HttpMessageHandler
    {
        public int Requests { get; private set; }
        protected override Task<HttpResponseMessage> SendAsync(
            HttpRequestMessage request, CancellationToken cancellationToken)
        {
            cancellationToken.ThrowIfCancellationRequested();
            Requests++;
            return Task.FromResult(new HttpResponseMessage(System.Net.HttpStatusCode.OK) { Content = content });
        }
    }

    [Theory]
    [InlineData("http://127.0.0.1/internal", false)]
    [InlineData("https://169.254.169.254/latest/meta-data/", false)]
    [InlineData("https://res.cloudinary.com.evil.example/demo/image/upload/file.pdf", false)]
    [InlineData("https://res.cloudinary.com/other-cloud/raw/upload/file.pdf", false)]
    [InlineData("https://user@res.cloudinary.com/demo/raw/upload/file.pdf", false)]
    [InlineData("https://res.cloudinary.com/demo/raw/upload/v1/compras/file.pdf", true)]
    [InlineData("https://res.cloudinary.com/demo/image/upload/v1/compras/file.png", true)]
    public void CompraDocumentoStorage_CloudinaryUrlAllowlistIsFailClosed(string url, bool expected)
    {
        var configuration = new ConfigurationBuilder()
            .AddInMemoryCollection(new Dictionary<string, string?>
            {
                ["Cloudinary:CloudName"] = "demo",
                ["Cloudinary:ApiKey"] = "test-key",
                ["Cloudinary:ApiSecret"] = "test-secret",
                ["Cloudinary:EnvironmentPrefix"] = "dev"
            })
            .Build();
        var service = new CloudinaryCompraDocumentoStorageService(configuration);
        var method = typeof(CloudinaryCompraDocumentoStorageService)
            .GetMethod("EsUrlCloudinaryPermitida", BindingFlags.Instance | BindingFlags.NonPublic);

        Assert.NotNull(method);
        var actual = (bool)method!.Invoke(service, new object[] { url })!;
        Assert.Equal(expected, actual);
    }
}
