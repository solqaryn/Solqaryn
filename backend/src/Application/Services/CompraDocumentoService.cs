using Solqaryn.Application.DTOs;
using Solqaryn.Application.Exceptions;
using Solqaryn.Application.Interfaces;
using Solqaryn.Application.Security;
using Solqaryn.Domain.Entities;
using Solqaryn.Domain.Enums;
using Microsoft.AspNetCore.Http;

namespace Solqaryn.Application.Services;

public class CompraDocumentoService : ICompraDocumentoService
{
    private const int MaxDocumentosPorCompra = CompraDocumento.MaxActivosPorCompra;
    private const long MaxBytes = 10 * 1024 * 1024;

    private static readonly HashSet<string> ContentTypesPermitidos = new(StringComparer.OrdinalIgnoreCase)
    {
        "image/jpeg",
        "image/png",
        "image/webp",
        "application/pdf"
    };

    private static readonly HashSet<string> ExtensionesPermitidas = new(StringComparer.OrdinalIgnoreCase)
    {
        ".jpg", ".jpeg", ".png", ".webp", ".pdf"
    };

    private readonly ICompraRepository _compraRepository;
    private readonly ICompraDocumentoRepository _documentoRepository;
    private readonly ICompraDocumentoStorageService _storage;
    private readonly ICurrentUserService _currentUser;
    private readonly IAuditoriaService _auditoria;
    private readonly IHttpContextAccessor? _httpContextAccessor;
    private readonly IUsuarioScopeService? _usuarioScopeService;
    private readonly IPermisoService? _permisoService;

    public CompraDocumentoService(
        ICompraRepository compraRepository,
        ICompraDocumentoRepository documentoRepository,
        ICompraDocumentoStorageService storage,
        ICurrentUserService currentUser,
        IAuditoriaService auditoria,
        IHttpContextAccessor? httpContextAccessor = null,
        IUsuarioScopeService? usuarioScopeService = null,
        IPermisoService? permisoService = null)
    {
        _compraRepository = compraRepository;
        _documentoRepository = documentoRepository;
        _storage = storage;
        _currentUser = currentUser;
        _auditoria = auditoria;
        _httpContextAccessor = httpContextAccessor;
        _usuarioScopeService = usuarioScopeService;
        _permisoService = permisoService;
    }

    private void ExigirContextoInmutable(StorageTenantContext tenant, HttpContext? http, int? empresaVerificada)
    {
        if (http is null || !ReferenceEquals(http, _httpContextAccessor?.HttpContext) ||
            VerifiedCommercialTenant.Resolve(http) != empresaVerificada ||
            (empresaVerificada is int verificada && verificada != tenant.EmpresaId) ||
            !http.Request.Headers.TryGetValue(StorageTenantContextResolver.EmpresaHeader, out var selector) ||
            selector.Count != 1 || !int.TryParse(selector[0], out var empresaActual) ||
            empresaActual != tenant.EmpresaId || _currentUser.UsuarioId != tenant.UsuarioId)
            throw new ForbiddenAccessException("El contexto de almacenamiento cambió durante la verificación.");
    }

    public async Task<List<CompraDocumentoDto>> GetByCompraAsync(int compraId)
    {
        var http = _httpContextAccessor?.HttpContext;
        var empresaVerificada = VerifiedCommercialTenant.Resolve(http);
        var ct = http?.RequestAborted ?? default;
        ct.ThrowIfCancellationRequested();
        var tenant = await ResolverStorageTenantAsync();
        ExigirContextoInmutable(tenant, http, empresaVerificada);
        var permisos = _permisoService ?? throw new ForbiddenAccessException("No se puede verificar el permiso de lectura de compras.");
        ct.ThrowIfCancellationRequested();

        async Task VerificarCompraListaAsync()
        {
            ExigirContextoInmutable(tenant, http, empresaVerificada);
            ct.ThrowIfCancellationRequested();
            var compra = await ObtenerCompraAutorizadaAsync(compraId);
            ExigirContextoInmutable(tenant, http, empresaVerificada);
            ct.ThrowIfCancellationRequested();
            if (compra.Id != compraId || compra.EmpresaId != tenant.EmpresaId || compra.Eliminado)
                throw new ForbiddenAccessException("No se confirmó la propiedad de la compra.");
        }

        await permisos.VerificarPermisoAsync(tenant.EmpresaId, ModuloSistema.Compras, AccionPermiso.Ver);
        await VerificarCompraListaAsync();
        var documentos = await _documentoRepository.GetByCompraIdAsync(compraId);

        // Filenames and creator names are private metadata. Neither a stale
        // request nor an unrelated parent may authorize the next lookup or release.
        ExigirContextoInmutable(tenant, http, empresaVerificada);
        ct.ThrowIfCancellationRequested();
        if (await ResolverStorageTenantAsync() != tenant)
            throw new ForbiddenAccessException("El contexto de almacenamiento ya no es válido.");
        await VerificarCompraListaAsync();
        if (documentos.Any(d => d.EmpresaId != tenant.EmpresaId || d.CompraId != compraId || d.Eliminado))
            throw new ForbiddenAccessException("No se confirmó la propiedad de los comprobantes.");
        await permisos.VerificarPermisoAsync(tenant.EmpresaId, ModuloSistema.Compras, AccionPermiso.Ver);
        ExigirContextoInmutable(tenant, http, empresaVerificada);
        ct.ThrowIfCancellationRequested();
        return documentos.Select(ToDto).ToList();
    }

    public async Task<CompraDocumentoDto> UploadAsync(int compraId, IFormFile archivo)
    {
        var tenant = await ResolverStorageTenantAsync();
        var http = _httpContextAccessor?.HttpContext;
        var empresaVerificada = VerifiedCommercialTenant.Resolve(http);
        ExigirContextoInmutable(tenant, http, empresaVerificada);
        var cancellationToken = RequestAborted;
        var compra = await ObtenerCompraAutorizadaAsync(compraId);
        var permisos = _permisoService ?? throw new ForbiddenAccessException("No se puede verificar el permiso de edición de compras.");
        await permisos.VerificarPermisoAsync(tenant.EmpresaId, ModuloSistema.Compras, AccionPermiso.Editar);
        ExigirContextoInmutable(tenant, http, empresaVerificada);
        cancellationToken.ThrowIfCancellationRequested();
        await ValidarArchivoAsync(archivo);

        var cantidad = await _documentoRepository.CountByCompraIdAsync(compraId);
        // Validation and counting can outlive the initial grant. Recheck before
        // exposing the count or creating a remote object that would need cleanup.
        cancellationToken.ThrowIfCancellationRequested();
        if (await ResolverStorageTenantAsync() != tenant)
            throw new ForbiddenAccessException("El contexto de almacenamiento ya no es válido.");
        await ObtenerCompraAutorizadaAsync(compraId);
        await permisos.VerificarPermisoAsync(tenant.EmpresaId, ModuloSistema.Compras, AccionPermiso.Editar);
        ExigirContextoInmutable(tenant, http, empresaVerificada);
        cancellationToken.ThrowIfCancellationRequested();
        if (cantidad >= MaxDocumentosPorCompra)
            throw new BusinessRuleException($"Una compra puede tener como máximo {MaxDocumentosPorCompra} comprobantes adjuntos.");

        // Durable correlation starts before provider I/O. An intent does not
        // prove that the provider created an object.
        var operacionId = Guid.NewGuid().ToString("N");
        var reserva = _storage.PrepararCarga(tenant, operacionId, archivo.ContentType)
            ?? throw new BusinessRuleException("No se pudo reservar el destino del comprobante.");
        reserva.Exigir(operacionId, archivo.ContentType);
        await _auditoria.RegistrarEstrictoAsync(
            ModuloSistema.Compras, AccionPermiso.Editar,
            "Solicitud de carga de comprobante; carga no confirmada.",
            compraId, entidad: "CompraDocumentoCarga",
            valoresNuevos: new { compraId, operacionId, tipoRecurso = reserva.ResourceType, huellaDestino = reserva.HuellaDestino, estado = "INTENCION_CARGA" });

        // The intent itself crosses an asynchronous boundary. Do not upload
        // under a grant or purchase authorization that changed during the audit.
        cancellationToken.ThrowIfCancellationRequested();
        if (await ResolverStorageTenantAsync() != tenant)
            throw new ForbiddenAccessException("El contexto de almacenamiento ya no es válido.");
        await ObtenerCompraAutorizadaAsync(compraId);
        await permisos.VerificarPermisoAsync(tenant.EmpresaId, ModuloSistema.Compras, AccionPermiso.Editar);
        ExigirContextoInmutable(tenant, http, empresaVerificada);
        cancellationToken.ThrowIfCancellationRequested();

        var almacenado = await _storage.UploadReservedAsync(tenant, archivo, reserva, cancellationToken);
        if (almacenado.ResourceType != reserva.ResourceType)
            throw new BusinessRuleException("El proveedor no confirmó el tipo de recurso reservado.");
        var huellaObjeto = CompraDocumentoReservaCarga.CalcularHuellaObjeto(tenant.EmpresaId, compraId,
            almacenado.Url, almacenado.PublicId, almacenado.ResourceType);
        var documento = new CompraDocumento
        {
            EmpresaId = tenant.EmpresaId,
            CompraId = compraId,
            NombreOriginal = Path.GetFileName(archivo.FileName),
            ContentType = almacenado.ContentType,
            SizeBytes = almacenado.SizeBytes,
            Url = almacenado.Url,
            PublicId = almacenado.PublicId,
            ResourceType = almacenado.ResourceType,
            CreadoPorUsuarioId = _currentUser.UsuarioId,
            CreadoPorNombreUsuario = _currentUser.NombreUsuario
        };

        // Only a confirmed upload, before any possible INSERT, can use this
        // compensation. The staged row must already be detached. Audit the
        // exact attempt without reauthorizing access to a removed purchase.
        void ExigirContextoCarga()
        {
            ExigirContextoInmutable(tenant, http, empresaVerificada);
            if (empresaVerificada != tenant.EmpresaId)
                throw new ForbiddenAccessException("El contexto de carga cambió.");
        }

        async Task CompensarCargaConfirmadaAsync()
        {
            ExigirContextoCarga();
            await _auditoria.RegistrarEstrictoAsync(
                ModuloSistema.Compras, AccionPermiso.Editar,
                "Compensación de carga rechazada; retiro no confirmado.",
                compraId, entidad: "CompraDocumentoCarga",
                valoresNuevos: new { compraId, operacionId, huellaObjeto, tipoRecurso = reserva.ResourceType, huellaDestino = reserva.HuellaDestino, estado = "INTENCION_COMPENSACION_CARGA" });
            ExigirContextoCarga();
            await _storage.DeleteAsync(tenant, almacenado.PublicId,
                almacenado.ResourceType, CancellationToken.None);
            ExigirContextoCarga();
            await _auditoria.RegistrarEstrictoAsync(
                ModuloSistema.Compras, AccionPermiso.Editar,
                "Proveedor confirmó la compensación de la carga rechazada.",
                compraId, entidad: "CompraDocumentoCarga",
                valoresNuevos: new { compraId, operacionId, huellaObjeto, tipoRecurso = reserva.ResourceType, huellaDestino = reserva.HuellaDestino, estado = "ACK_COMPENSACION_CARGA" });
        }

        var ackRegistrado = false;
        var stagingIniciado = false;
        try
        {
            // The reserved upload returned a confirmed locator. Record that historical
            // fact under the original verified actor/tenant even if the request was
            // cancelled or the grant revoked during I/O. This is not authorization
            // to stage metadata. An uncertain audit must not trigger remote deletion.
            ExigirContextoCarga();
            await _auditoria.RegistrarEstrictoAsync(
                ModuloSistema.Compras, AccionPermiso.Editar,
                "Proveedor confirmó la carga del objeto; persistencia local no confirmada.",
                compraId, entidad: "CompraDocumentoCarga",
                valoresNuevos: new { compraId, operacionId, huellaObjeto, tipoRecurso = reserva.ResourceType, huellaDestino = reserva.HuellaDestino, estado = "ACK_CARGA_PROVEEDOR" });
            ackRegistrado = true;

            cancellationToken.ThrowIfCancellationRequested();
            if (await ResolverStorageTenantAsync() != tenant)
                throw new ForbiddenAccessException("El contexto de almacenamiento ya no es válido.");
            await ObtenerCompraAutorizadaAsync(compraId);
            await permisos.VerificarPermisoAsync(tenant.EmpresaId, ModuloSistema.Compras, AccionPermiso.Editar);
            ExigirContextoInmutable(tenant, http, empresaVerificada);
            cancellationToken.ThrowIfCancellationRequested();

            stagingIniciado = true;
            await _documentoRepository.AddAsync(documento);
            ExigirContextoCarga();
            cancellationToken.ThrowIfCancellationRequested();
        }
        catch
        {
            // Ningún INSERT ha comenzado. Desvincular primero la entidad exacta
            // para impedir que otro SaveChanges del mismo contexto persista
            // metadatos de un objeto que se va a retirar. Si el descarte falla,
            // conservar el objeto remoto: la reconciliación debe ser segura.
            if (stagingIniciado)
                _documentoRepository.DescartarCargaPendiente(documento);
            // The original durable reservation remains available for read-only
            // reconciliation when the ACK was not confirmed. Never delete from an
            // uncertain audit or changed actor/tenant context.
            if (ackRegistrado)
                await CompensarCargaConfirmadaAsync();
            throw;
        }

        // Desde el comienzo de SaveChanges su resultado puede ser ambiguo (ACK
        // perdido después del commit). No eliminar un objeto que ya podría tener
        // referencia durable. La reconciliación posterior debe comprobar SQL y
        // proveedor; no devolver éxito si no se confirmó la escritura.
        try
        {
            if (!await _documentoRepository.ConfirmarCargaAsync(
                async () =>
                {
                    // The final SQL audit must belong to the same verified actor and tenant.
                    // A changed context rolls back INSERT and audit together; never compensate here.
                    ExigirContextoCarga();
                    await VerificarEvidenciaAsync(tenant, compraId, http, empresaVerificada, cancellationToken);
                    ExigirContextoCarga();
                    await _auditoria.RegistrarEstrictoAsync(
                    ModuloSistema.Compras,
                    AccionPermiso.Editar,
                    $"Comprobante adjuntado a la compra {compra.NumeroCompra}: {documento.NombreOriginal}.",
                    documento.Id,
                    entidad: "CompraDocumento",
                    valoresNuevos: new
                    {
                        compraId,
                        documento.NombreOriginal,
                        documento.ContentType,
                        documento.SizeBytes,
                        operacionId,
                        huellaObjeto,
                        tipoRecurso = reserva.ResourceType,
                        huellaDestino = reserva.HuellaDestino,
                        estado = "CARGA_LOCAL_CONFIRMADA"
                    });
                    ExigirContextoCarga();
                    await VerificarEvidenciaAsync(tenant, compraId, http, empresaVerificada, cancellationToken);
                    ExigirContextoCarga();
                }))
                throw new BusinessRuleException("No se confirmó la persistencia del comprobante.");
        }
        catch (Exception ex) when (ex is CompraDocumentoCapacidadException or CompraDocumentoAdmisionException)
        {
            // These typed rejections are reserved for the locked parent/capacity
            // admission checks before any INSERT. Only then is compensation safe.
            await CompensarCargaConfirmadaAsync();
            throw;
        }

        ExigirContextoCarga();
        return ToDto(documento);
    }

    public async Task<(Stream Contenido, string ContentType, string NombreArchivo)?> DownloadAsync(
        int compraId,
        int documentoId)
    {
        var http = _httpContextAccessor?.HttpContext;
        var empresaVerificada = VerifiedCommercialTenant.Resolve(http);
        var ct = http?.RequestAborted ?? default;
        ct.ThrowIfCancellationRequested();
        var tenant = await ResolverStorageTenantAsync();
        ExigirContextoInmutable(tenant, http, empresaVerificada);
        var permisos = _permisoService ?? throw new ForbiddenAccessException("No se puede verificar el permiso de exportación de compras.");

        void VerificarSolicitud()
        {
            ExigirContextoInmutable(tenant, http, empresaVerificada);
            ct.ThrowIfCancellationRequested();
        }

        async Task VerificarTenantDescargaAsync()
        {
            VerificarSolicitud();
            if (await ResolverStorageTenantAsync() != tenant)
                throw new ForbiddenAccessException("El contexto de almacenamiento ya no es válido.");
            VerificarSolicitud();
        }

        async Task<Compra> VerificarCompraDescargaAsync()
        {
            VerificarSolicitud();
            var compraActual = await ObtenerCompraAutorizadaAsync(compraId);
            VerificarSolicitud();
            if (compraActual.Id != compraId || compraActual.EmpresaId != tenant.EmpresaId || compraActual.Eliminado)
                throw new ForbiddenAccessException("No se confirmó la propiedad de la compra.");
            return compraActual;
        }

        async Task VerificarExportacionAsync()
        {
            VerificarSolicitud();
            await permisos.VerificarPermisoAsync(tenant.EmpresaId, ModuloSistema.Compras, AccionPermiso.Exportar);
            VerificarSolicitud();
        }

        await VerificarExportacionAsync();
        var compra = await VerificarCompraDescargaAsync();
        var numeroCompra = compra.NumeroCompra;
        var documento = await _documentoRepository.GetByIdAsync(compraId, documentoId);
        VerificarSolicitud();
        if (documento is null || documento.Id != documentoId ||
            documento.EmpresaId != tenant.EmpresaId || documento.CompraId != compraId || documento.Eliminado)
            return null;

        // Snapshot values, not a mutable tracked entity, before provider I/O.
        var nombreOriginal = documento.NombreOriginal;
        var asset = new DocumentoAlmacenado(documento.Url, documento.PublicId,
            documento.ResourceType, documento.ContentType, documento.SizeBytes);
        await VerificarTenantDescargaAsync();
        await VerificarCompraDescargaAsync();
        await VerificarExportacionAsync();
        var descarga = await _storage.DownloadConfirmedAsync(tenant, asset, ct);
        if (descarga is null)
        {
            VerificarSolicitud();
            return null;
        }

        async Task<bool> DocumentoVigenteAsync()
        {
            VerificarSolicitud();
            var vigente = await _documentoRepository.GetByIdAsync(compraId, documentoId);
            VerificarSolicitud();
            return vigente is not null && vigente.Id == documentoId && vigente.EmpresaId == tenant.EmpresaId
                && vigente.CompraId == compraId && !vigente.Eliminado
                && vigente.Url == asset.Url && vigente.PublicId == asset.PublicId
                && vigente.ResourceType == asset.ResourceType
                && vigente.NombreOriginal == nombreOriginal
                && vigente.ContentType == asset.ContentType && vigente.SizeBytes == asset.SizeBytes;
        }

        var entregar = false;
        try
        {
            // Stop before another dependency if any preceding await invalidates authorization.
            await VerificarTenantDescargaAsync();
            await VerificarCompraDescargaAsync();
            if (!await DocumentoVigenteAsync())
                return null;

            await VerificarExportacionAsync();
            await _auditoria.RegistrarEstrictoAsync(
                ModuloSistema.Compras,
                AccionPermiso.Exportar,
                $"Solicitud de descarga de comprobante de la compra {numeroCompra}: {nombreOriginal}; entrega no confirmada.",
                documentoId,
                entidad: "CompraDocumento",
                valoresNuevos: new { compraId, documentoId, NombreOriginal = nombreOriginal });

            await VerificarTenantDescargaAsync();
            await VerificarCompraDescargaAsync();
            if (!await DocumentoVigenteAsync())
                return null;
            await VerificarExportacionAsync();
            entregar = true;
            return (descarga.Value.Contenido, descarga.Value.ContentType, nombreOriginal);
        }
        finally
        {
            if (!entregar)
                await descarga.Value.Contenido.DisposeAsync();
        }
    }

    public async Task<bool> DeleteAsync(int compraId, int documentoId)
    {
        var tenant = await ResolverStorageTenantAsync();
        var http = _httpContextAccessor?.HttpContext;
        var empresaVerificada = VerifiedCommercialTenant.Resolve(http);
        ExigirContextoInmutable(tenant, http, empresaVerificada);
        var cancellationToken = RequestAborted;
        var permisos = _permisoService ?? throw new ForbiddenAccessException("No se puede verificar el permiso de edición de compras.");
        await permisos.VerificarPermisoAsync(tenant.EmpresaId, ModuloSistema.Compras, AccionPermiso.Editar);
        ExigirContextoInmutable(tenant, http, empresaVerificada);
        cancellationToken.ThrowIfCancellationRequested();
        var compra = await ObtenerCompraAutorizadaAsync(compraId);
        ExigirContextoInmutable(tenant, http, empresaVerificada);
        cancellationToken.ThrowIfCancellationRequested();
        var documento = await _documentoRepository.GetByIdAsync(compraId, documentoId);
        ExigirContextoInmutable(tenant, http, empresaVerificada);
        cancellationToken.ThrowIfCancellationRequested();
        if (documento is null || documento.Id != documentoId || documento.EmpresaId != tenant.EmpresaId ||
            documento.CompraId != compraId || documento.Eliminado)
            return false;

        // Capture the original persisted identity before any further await.
        // Repository results can alias mutable objects; comparing two references
        // to the same changed object does not protect an irreversible operation.
        var snapshot = new CompraDocumento
        {
            Id = documento.Id, CompraId = documento.CompraId, EmpresaId = documento.EmpresaId,
            NombreOriginal = documento.NombreOriginal, ContentType = documento.ContentType,
            SizeBytes = documento.SizeBytes, Url = documento.Url, PublicId = documento.PublicId,
            ResourceType = documento.ResourceType, Eliminado = documento.Eliminado,
            FechaCreacion = documento.FechaCreacion, CreadoPorUsuarioId = documento.CreadoPorUsuarioId,
            CreadoPorNombreUsuario = documento.CreadoPorNombreUsuario,
            FechaEliminacion = documento.FechaEliminacion,
            EliminadoPorUsuarioId = documento.EliminadoPorUsuarioId
        };
        bool Coincide(CompraDocumento? row) => row is not null && !row.Eliminado &&
            row.Id == snapshot.Id && row.EmpresaId == snapshot.EmpresaId &&
            row.CompraId == snapshot.CompraId && row.PublicId == snapshot.PublicId &&
            row.ResourceType == snapshot.ResourceType && row.Url == snapshot.Url &&
            row.ContentType == snapshot.ContentType && row.SizeBytes == snapshot.SizeBytes &&
            row.NombreOriginal == snapshot.NombreOriginal &&
            row.FechaCreacion == snapshot.FechaCreacion &&
            row.CreadoPorUsuarioId == snapshot.CreadoPorUsuarioId &&
            row.CreadoPorNombreUsuario == snapshot.CreadoPorNombreUsuario &&
            row.FechaEliminacion == snapshot.FechaEliminacion &&
            row.EliminadoPorUsuarioId == snapshot.EliminadoPorUsuarioId;

        // The controller's grant can be revoked during the repository reads.
        // Recheck tenant membership and the live grant before the irreversible call.
        cancellationToken.ThrowIfCancellationRequested();
        if (await ResolverStorageTenantAsync() != tenant)
            throw new ForbiddenAccessException("El contexto de almacenamiento cambió durante el borrado.");
        ExigirContextoInmutable(tenant, http, empresaVerificada);
        cancellationToken.ThrowIfCancellationRequested();
        await permisos.VerificarPermisoAsync(tenant.EmpresaId, ModuloSistema.Compras, AccionPermiso.Editar);
        ExigirContextoInmutable(tenant, http, empresaVerificada);
        cancellationToken.ThrowIfCancellationRequested();

        // Persist an attempt identity and a digest of the exact provider locator,
        // never its raw URL or provider credentials. A request/retry cannot forge
        // this server-generated attempt id or reuse an ACK for a replacement.
        var operacionId = Guid.NewGuid().ToString("N");
        var huellaObjeto = Convert.ToHexString(System.Security.Cryptography.SHA256.HashData(
            System.Text.Json.JsonSerializer.SerializeToUtf8Bytes(new
            {
                empresaId = tenant.EmpresaId, compraId, documentoId,
                snapshot.Url, snapshot.PublicId, snapshot.ResourceType
            })));

        // Correlate each durable fact with the original verified actor and tenant.
        // A provider ACK is not a new grant and must never be attributed to a
        // different request context, even if the external operation has finished.
        void ExigirContextoRetiro()
        {
            ExigirContextoInmutable(tenant, http, empresaVerificada);
            if (empresaVerificada != tenant.EmpresaId)
                throw new ForbiddenAccessException("El contexto de retiro cambió.");
        }

        // Persist the intent before crossing the irreversible provider boundary.
        // A failed audit must not allow the remote deletion to proceed.
        ExigirContextoRetiro();
        await _auditoria.RegistrarEstrictoAsync(
            ModuloSistema.Compras,
            AccionPermiso.Editar,
            "Solicitud de retiro de comprobante; retiro no confirmado.",
            snapshot.Id,
            entidad: "CompraDocumento",
            valoresNuevos: new { compraId, documentoId, operacionId, huellaObjeto, estado = "INTENCION" });

        // The audit is an asynchronous boundary too. Re-read the document and
        // revalidate live authority before acting on its persisted locator.
        ExigirContextoRetiro();
        cancellationToken.ThrowIfCancellationRequested();
        await ObtenerCompraAutorizadaAsync(compraId);
        ExigirContextoRetiro();
        cancellationToken.ThrowIfCancellationRequested();
        var vigente = await _documentoRepository.GetByIdAsync(compraId, documentoId);
        ExigirContextoRetiro();
        cancellationToken.ThrowIfCancellationRequested();
        if (!Coincide(vigente))
            return false;
        if (await ResolverStorageTenantAsync() != tenant)
            throw new ForbiddenAccessException("El contexto de almacenamiento cambió durante el borrado.");
        ExigirContextoRetiro();
        cancellationToken.ThrowIfCancellationRequested();
        await permisos.VerificarPermisoAsync(tenant.EmpresaId, ModuloSistema.Compras, AccionPermiso.Editar);
        ExigirContextoInmutable(tenant, http, empresaVerificada);
        cancellationToken.ThrowIfCancellationRequested();
        if (!Coincide(vigente))
            return false;
        ExigirContextoRetiro();
        await _storage.DeleteConfirmedAsync(
            tenant,
            new DocumentoAlmacenado(snapshot.Url, snapshot.PublicId, snapshot.ResourceType,
                snapshot.ContentType, snapshot.SizeBytes),
            cancellationToken);

        // An actual provider ACK is a separate durable fact, not proof of a
        // committed tombstone. If this write fails, the prior intent remains
        // uncertain and the caller receives an error, never a false success.
        ExigirContextoRetiro();
        await _auditoria.RegistrarEstrictoAsync(
            ModuloSistema.Compras,
            AccionPermiso.Editar,
            "Proveedor confirmó el retiro del objeto; persistencia local no confirmada.",
            snapshot.Id,
            entidad: "CompraDocumento",
            valoresNuevos: new { compraId, documentoId, operacionId, huellaObjeto, estado = "ACK_PROVEEDOR" });

        // A remote ACK is not permission to overwrite a newer local object.
        // Both the final audit and the tombstone commit in the same scoped SQL
        // transaction. No provider I/O or request cancellation inside that lock.
        ExigirContextoRetiro();
        var fechaRetiro = DateTime.UtcNow;
        if (!await _documentoRepository.ConfirmarRetiroAsync(tenant, snapshot, fechaRetiro,
            async () =>
            {
                // The callback is inside the local SQL transaction. A changed
                // context must roll back the tombstone instead of auditing it
                // under another actor or tenant.
                ExigirContextoRetiro();
                await _auditoria.RegistrarEstrictoAsync(
                    ModuloSistema.Compras,
                    AccionPermiso.Editar,
                    $"Comprobante retirado de la compra {compra.NumeroCompra}: {snapshot.NombreOriginal}.",
                    snapshot.Id,
                    entidad: "CompraDocumento",
                    valoresAnteriores: new
                    {
                        compraId,
                        snapshot.NombreOriginal,
                        snapshot.ContentType,
                        snapshot.SizeBytes
                    },
                    valoresNuevos: new
                    {
                        Eliminado = true, FechaEliminacion = fechaRetiro,
                        compraId, documentoId, operacionId, huellaObjeto, estado = "RETIRO_LOCAL_CONFIRMADO"
                    });
                ExigirContextoRetiro();
            }))
            throw new ConflictException("El comprobante cambió durante el retiro; requiere reconciliación.");

        ExigirContextoRetiro();
        return true;
    }

    public async Task<CompraDocumentoEvidenciaSql> LeerEvidenciaOperacionAsync(
        int compraId, string operacionId)
    {
        var http = _httpContextAccessor?.HttpContext;
        var empresaVerificada = VerifiedCommercialTenant.Resolve(http);
        var tenant = await ResolverStorageTenantAsync();
        var ct = RequestAborted;
        await VerificarEvidenciaAsync(tenant, compraId, http, empresaVerificada, ct);
        var evidencia = await _documentoRepository.LeerEvidenciaOperacionAsync(tenant, compraId, operacionId, ct);
        await VerificarEvidenciaAsync(tenant, compraId, http, empresaVerificada, ct);
        return evidencia;
    }

    public async Task<CompraDocumentoObservacionCarga> ObservarCargaAsync(
        int compraId, string operacionId)
    {
        var http = _httpContextAccessor?.HttpContext;
        var empresaVerificada = VerifiedCommercialTenant.Resolve(http);
        var tenant = await ResolverStorageTenantAsync();
        var ct = RequestAborted;
        await VerificarEvidenciaAsync(tenant, compraId, http, empresaVerificada, ct);
        var evidencia = await _documentoRepository.LeerEvidenciaCargaOperacionAsync(tenant, compraId, operacionId, ct);
        await VerificarEvidenciaAsync(tenant, compraId, http, empresaVerificada, ct);
        var reserva = evidencia.Reserva;
        var formaValida = evidencia.Etapa switch
        {
            CompraDocumentoEvidenciaSql.IntencionRegistrada =>
                evidencia.HuellaObjeto is null && evidencia.DocumentoId is null &&
                evidencia.Local == CompraDocumentoObservacionLocal.NoConsultada,
            CompraDocumentoEvidenciaSql.ConfirmacionProveedorRegistrada or
                CompraDocumentoEvidenciaSql.CompensacionIntencionRegistrada or
                CompraDocumentoEvidenciaSql.CompensacionProveedorConfirmada =>
                CompraDocumentoReservaCarga.EsHuella(evidencia.HuellaObjeto) && evidencia.DocumentoId is null &&
                evidencia.Local == CompraDocumentoObservacionLocal.NoConsultada,
            CompraDocumentoEvidenciaSql.ConfirmacionLocalRegistrada =>
                CompraDocumentoReservaCarga.EsHuella(evidencia.HuellaObjeto) && evidencia.DocumentoId is > 0 &&
                evidencia.Local is CompraDocumentoObservacionLocal.ReferenciaActivaCoincidente or
                    CompraDocumentoObservacionLocal.NoConcluyente,
            _ => false
        };
        if (!formaValida || reserva is null || !CompraDocumentoReservaCarga.EsOperacionCanonica(operacionId) ||
            reserva.OperacionId != operacionId || reserva.ResourceType is not ("raw" or "image") ||
            !CompraDocumentoReservaCarga.EsHuella(reserva.HuellaDestino))
            return new(evidencia.Etapa, CompraDocumentoObservacionProveedor.NoConsultado);

        // No remote I/O without a committed reservation and current authorization.
        var observado = await _storage.ObservarReservaCargaAsync(tenant, compraId, reserva, evidencia.HuellaObjeto, ct);
        await VerificarEvidenciaAsync(tenant, compraId, http, empresaVerificada, ct);
        var vigente = await _documentoRepository.LeerEvidenciaCargaOperacionAsync(tenant, compraId, operacionId, ct);
        await VerificarEvidenciaAsync(tenant, compraId, http, empresaVerificada, ct);
        if (vigente != evidencia)
            return new(CompraDocumentoEvidenciaSql.Inconsistente, CompraDocumentoObservacionProveedor.NoConcluyente,
                CompraDocumentoObservacionLocal.NoConcluyente);

        // Never equate mere presence with the historical ACK locator.
        var proveedor = observado switch
        {
            CompraDocumentoObservacionProveedor.DestinoObservado when evidencia.HuellaObjeto is null => observado,
            CompraDocumentoObservacionProveedor.LocalizadorCoincideAck or
                CompraDocumentoObservacionProveedor.DestinoObservadoAckDistinto when evidencia.HuellaObjeto is not null => observado,
            _ => CompraDocumentoObservacionProveedor.NoConcluyente
        };
        return new(evidencia.Etapa, proveedor, evidencia.Local);
    }

    private async Task VerificarEvidenciaAsync(StorageTenantContext tenant, int compraId,
        HttpContext? http, int? empresaVerificada, CancellationToken ct)
    {
        var permisos = _permisoService ?? throw new ForbiddenAccessException("No se puede verificar el permiso de compras.");
        ct.ThrowIfCancellationRequested();
        // Compare with the operation's original request, not a snapshot refreshed after I/O.
        ExigirContextoInmutable(tenant, http, empresaVerificada);
        if (await ResolverStorageTenantAsync() != tenant || _currentUser.UsuarioId != tenant.UsuarioId)
            throw new ForbiddenAccessException("El contexto de almacenamiento ya no es válido.");
        // Never enter the next dependency with a request invalidated during a previous await.
        ExigirContextoInmutable(tenant, http, empresaVerificada);
        ct.ThrowIfCancellationRequested();
        var compra = await ObtenerCompraAutorizadaAsync(compraId);
        if (compra.Id != compraId || compra.EmpresaId != tenant.EmpresaId || compra.Eliminado)
            throw new ForbiddenAccessException("No se confirmó la propiedad de la compra.");
        ExigirContextoInmutable(tenant, http, empresaVerificada);
        ct.ThrowIfCancellationRequested();
        await permisos.VerificarPermisoAsync(tenant.EmpresaId, ModuloSistema.Compras, AccionPermiso.Editar);
        // A successful grant for A is not evidence of a still-current request for A.
        // Check both the selected tenant and the server-verified marker after the await.
        ExigirContextoInmutable(tenant, http, empresaVerificada);
        ct.ThrowIfCancellationRequested();
    }

    private CancellationToken RequestAborted =>
        _httpContextAccessor?.HttpContext?.RequestAborted ?? default;

    private Task<StorageTenantContext> ResolverStorageTenantAsync() =>
        StorageTenantContextResolver.ResolverRequeridoAsync(
            _httpContextAccessor,
            _usuarioScopeService,
            RequestAborted);

    private async Task<Compra> ObtenerCompraAutorizadaAsync(int compraId)
    {
        return await _compraRepository.GetByIdAsync(compraId)
            ?? throw new BusinessRuleException("La compra no existe o no pertenece al usuario autenticado.");
    }

    private static async Task ValidarArchivoAsync(IFormFile archivo)
    {
        if (archivo is null || archivo.Length <= 0)
            throw new BusinessRuleException("Selecciona un archivo válido.");
        if (archivo.Length > MaxBytes)
            throw new BusinessRuleException("El comprobante no puede superar 10 MB.");

        var extension = Path.GetExtension(archivo.FileName);
        if (!ExtensionesPermitidas.Contains(extension) || !ContentTypesPermitidos.Contains(archivo.ContentType))
            throw new BusinessRuleException("Solo se permiten archivos JPG, PNG, WebP o PDF.");

        var tipoCoincide = extension.ToLowerInvariant() switch
        {
            ".jpg" or ".jpeg" => string.Equals(archivo.ContentType, "image/jpeg", StringComparison.OrdinalIgnoreCase),
            ".png" => string.Equals(archivo.ContentType, "image/png", StringComparison.OrdinalIgnoreCase),
            ".webp" => string.Equals(archivo.ContentType, "image/webp", StringComparison.OrdinalIgnoreCase),
            ".pdf" => string.Equals(archivo.ContentType, "application/pdf", StringComparison.OrdinalIgnoreCase),
            _ => false
        };
        if (!tipoCoincide)
            throw new BusinessRuleException("La extensión del archivo no coincide con su tipo de contenido declarado.");

        await using var stream = archivo.OpenReadStream();
        var header = new byte[12];
        var total = 0;
        while (total < header.Length)
        {
            var leidos = await stream.ReadAsync(header.AsMemory(total, header.Length - total));
            if (leidos == 0) break;
            total += leidos;
        }

        var firmaValida = extension.ToLowerInvariant() switch
        {
            ".pdf" => total >= 5 && header[0] == 0x25 && header[1] == 0x50 && header[2] == 0x44 && header[3] == 0x46 && header[4] == 0x2D,
            ".jpg" or ".jpeg" => total >= 3 && header[0] == 0xFF && header[1] == 0xD8 && header[2] == 0xFF,
            ".png" => total >= 8 && header[0] == 0x89 && header[1] == 0x50 && header[2] == 0x4E && header[3] == 0x47 && header[4] == 0x0D && header[5] == 0x0A && header[6] == 0x1A && header[7] == 0x0A,
            ".webp" => total >= 12 && header[0] == 0x52 && header[1] == 0x49 && header[2] == 0x46 && header[3] == 0x46 && header[8] == 0x57 && header[9] == 0x45 && header[10] == 0x42 && header[11] == 0x50,
            _ => false
        };
        if (!firmaValida)
            throw new BusinessRuleException("El contenido real del archivo no corresponde a un JPG, PNG, WebP o PDF válido.");
    }

    private static CompraDocumentoDto ToDto(CompraDocumento documento) => new()
    {
        Id = documento.Id,
        CompraId = documento.CompraId,
        NombreOriginal = documento.NombreOriginal,
        ContentType = documento.ContentType,
        SizeBytes = documento.SizeBytes,
        EsImagen = documento.ContentType.StartsWith("image/", StringComparison.OrdinalIgnoreCase),
        FechaCreacion = documento.FechaCreacion,
        CreadoPorNombreUsuario = documento.CreadoPorNombreUsuario
    };
}
