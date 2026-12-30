using Solqaryn.Application.DTOs;
using Solqaryn.Application.Exceptions;
using Solqaryn.Application.Interfaces;
using Solqaryn.Domain.Entities;
using Solqaryn.Domain.Enums;
using Microsoft.AspNetCore.Http;
using System.Security.Cryptography;

namespace Solqaryn.Application.Services;

public class CompraDocumentoService : ICompraDocumentoService
{
    private const int MaxDocumentosPorCompra = 10;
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
    private readonly IPermisoService? _permisos;

    public CompraDocumentoService(
        ICompraRepository compraRepository,
        ICompraDocumentoRepository documentoRepository,
        ICompraDocumentoStorageService storage,
        ICurrentUserService currentUser,
        IAuditoriaService auditoria,
        IHttpContextAccessor? httpContextAccessor = null,
        IUsuarioScopeService? usuarioScopeService = null,
        IPermisoService? permisos = null)
    {
        _compraRepository = compraRepository;
        _documentoRepository = documentoRepository;
        _storage = storage;
        _currentUser = currentUser;
        _auditoria = auditoria;
        _httpContextAccessor = httpContextAccessor;
        _usuarioScopeService = usuarioScopeService;
        _permisos = permisos;
    }

    public async Task<List<CompraDocumentoDto>> GetByCompraAsync(int compraId)
    {
        var tenant = await ResolverStorageTenantAsync();
        await ObtenerCompraAutorizadaAsync(compraId);
        var documentos = await _documentoRepository.GetByCompraIdAsync(compraId);
        var puedeRecuperar = documentos.Any(d => d.EstadoCarga == 2 ||
            (d.EstadoCarga == 0 && d.CreadoPorUsuarioId == tenant.UsuarioId)) &&
            _permisos is not null && !tenant.SoloLecturaRespaldo &&
            await _permisos.TienePermisoAsync(tenant.EmpresaId, ModuloSistema.Compras, AccionPermiso.Editar);
        return documentos.Where(d => (d.EstadoCarga == 1 && !d.Eliminado) ||
            (puedeRecuperar && ((d.EstadoCarga == 0 && d.CreadoPorUsuarioId == tenant.UsuarioId && !d.Eliminado) ||
                                 (d.EstadoCarga == 2 && d.Eliminado))))
            .Select(ToDto).ToList();
    }

    public Task<CompraDocumentoDto> UploadAsync(int compraId, IFormFile archivo) =>
        UploadAsync(compraId, archivo, null);

    public async Task<CompraDocumentoDto> UploadAsync(int compraId, IFormFile archivo, string? operacionCarga)
    {
        var tenant = await ResolverStorageTenantAsync();
        var cancellationToken = RequestAborted;
        var compra = await ObtenerCompraAutorizadaAsync(compraId);
        await ValidarArchivoAsync(archivo);
        var nombreOriginal = Path.GetFileName(archivo.FileName.Replace('\\', '/'));
        if (string.IsNullOrWhiteSpace(nombreOriginal) || nombreOriginal.Length > 255 || nombreOriginal.Any(char.IsControl))
            throw new BusinessRuleException("El nombre del comprobante no es válido.");

        if (_storage is ICompraDocumentoReservaStorage reservaStorage)
        {
            if (_documentoRepository is not ICompraDocumentoReservaRepository reservaRepository || _permisos is null)
                throw new InvalidOperationException("El almacenamiento R2 exige reserva documental durable.");
            await AutorizarEdicionReservaAsync(tenant,compraId);
            var preparada=await reservaStorage.PrepararAsync(tenant,compraId,nombreOriginal,archivo,operacionCarga,cancellationToken);
            var reserva=new CompraDocumento
            {
                CompraId=compraId, NombreOriginal=nombreOriginal, ContentType=preparada.Metadata.ContentType,
                SizeBytes=preparada.Metadata.SizeBytes, Url=preparada.Metadata.Url, PublicId=preparada.Metadata.PublicId,
                ResourceType=preparada.Metadata.ResourceType, CreadoPorUsuarioId=tenant.UsuarioId,
                CreadoPorNombreUsuario=_currentUser.NombreUsuario, EstadoCarga=0,
                OperacionCarga=preparada.OperacionCarga, Sha256=preparada.Sha256
            };
            var reservada=await reservaRepository.ReservarAsync(tenant,reserva,
                _=>AutorizarEdicionReservaAsync(tenant,compraId),cancellationToken);
            // Reservar completes a separate durable committed transaction BEFORE the first PUT.
            var subio=false;
            var confirmada=await reservaRepository.ConfirmarAsync(tenant,reservada,
                async(row,ct)=>{await reservaStorage.SubirReservadoAsync(tenant,row,preparada,ct);subio=true;},
                _=>AutorizarEdicionReservaAsync(tenant,compraId),cancellationToken);
            // A replay whose SQL confirmation already exists must not report success
            // if the exact private object has subsequently vanished or been corrupted.
            if(!subio)
            {
                var verificada=await _storage.DownloadAsync(tenant,confirmada.Url,cancellationToken);
                if(verificada is null)throw new ConflictException("La carga registrada requiere conciliación de integridad.");
                await using var stream=verificada.Value.Contenido;
                if(!stream.CanSeek||stream.Length!=confirmada.SizeBytes||verificada.Value.ContentType!=confirmada.ContentType)
                    throw new ConflictException("El comprobante registrado no coincide con su metadata.");
                await VerificarHuellaAsync(confirmada,stream,cancellationToken);
            }
            return ToDto(confirmada);
        }

        var cantidad = await _documentoRepository.CountByCompraIdAsync(compraId);
        if (cantidad >= MaxDocumentosPorCompra)
            throw new BusinessRuleException($"Una compra puede tener como máximo {MaxDocumentosPorCompra} comprobantes adjuntos.");

        var almacenado = await _storage.UploadAsync(tenant, archivo, cancellationToken);
        var documento = new CompraDocumento
        {
            CompraId = compraId,
            NombreOriginal = nombreOriginal,
            ContentType = almacenado.ContentType,
            SizeBytes = almacenado.SizeBytes,
            Url = almacenado.Url,
            PublicId = almacenado.PublicId,
            ResourceType = almacenado.ResourceType,
            CreadoPorUsuarioId = _currentUser.UsuarioId,
            CreadoPorNombreUsuario = _currentUser.NombreUsuario
        };

        // A lost database response may follow a committed insert. Never remove
        // the uploaded object on an uncertain result; it could already be referenced.
        await _documentoRepository.AddAsync(documento);
        if (!await _documentoRepository.SaveChangesAsync() || documento.Id <= 0)
            throw new ConflictException("No se confirmó el registro del comprobante. Consulta los documentos antes de reintentar.");

        await _auditoria.RegistrarAsync(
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
                documento.SizeBytes
            });

        return ToDto(documento);
    }

    public async Task<(Stream Contenido, string ContentType, string NombreArchivo)?> DownloadAsync(
        int compraId,
        int documentoId)
    {
        var tenant = await ResolverStorageTenantAsync();
        var compra = await ObtenerCompraAutorizadaAsync(compraId);
        var documento = await _documentoRepository.GetByIdAsync(compraId, documentoId);
        if (documento is null || documento.Eliminado || documento.EstadoCarga != 1) return null;
        if (documento.Id != documentoId || documento.CompraId != compraId)
            throw new ForbiddenAccessException("El comprobante no pertenece a la compra autorizada.");

        var descarga = await _storage.DownloadAsync(tenant, documento.Url, RequestAborted);
        if (descarga is null) return null;
        if (!ContentTypesPermitidos.Contains(documento.ContentType) ||
            !string.Equals(descarga.Value.ContentType, documento.ContentType, StringComparison.OrdinalIgnoreCase) ||
            !descarga.Value.Contenido.CanSeek || descarga.Value.Contenido.Length != documento.SizeBytes ||
            documento.SizeBytes <= 0 || documento.SizeBytes > MaxBytes)
        {
            await descarga.Value.Contenido.DisposeAsync();
            throw new ConflictException("El archivo descargado no coincide con los metadatos del comprobante.");
        }

        try { await VerificarHuellaAsync(documento,descarga.Value.Contenido,RequestAborted); }
        catch { await descarga.Value.Contenido.DisposeAsync(); throw; }

        await _auditoria.RegistrarAsync(
            ModuloSistema.Compras,
            AccionPermiso.Exportar,
            $"Comprobante descargado de la compra {compra.NumeroCompra}: {documento.NombreOriginal}.",
            documento.Id,
            entidad: "CompraDocumento",
            valoresNuevos: new { compraId, documentoId, documento.NombreOriginal });

        return (descarga.Value.Contenido, descarga.Value.ContentType, documento.NombreOriginal);
    }

    public async Task<bool> DeleteAsync(int compraId, int documentoId)
    {
        var tenant = await ResolverStorageTenantAsync();
        var compra = await ObtenerCompraAutorizadaAsync(compraId);
        var documento = await _documentoRepository.GetByIdAsync(compraId, documentoId)
            ?? await _documentoRepository.GetRetiradoParaLimpiezaAsync(compraId, documentoId);
        if (documento is null) return false;
        if (documento.Id != documentoId || documento.CompraId != compraId)
            throw new ForbiddenAccessException("El comprobante no pertenece a la compra autorizada.");

        if (documento.OperacionCarga is not null)
        {
            if (_documentoRepository is not ICompraDocumentoReservaRepository reservaRepository || _permisos is null)
                throw new InvalidOperationException("Se requiere el control de retiro de reservas.");
            var retirado=await reservaRepository.IniciarRetiroAsync(tenant,compraId,documentoId,
                _=>AutorizarEdicionReservaAsync(tenant,compraId),RequestAborted);
            if(retirado is null)return false;
            await _storage.DeleteAsync(tenant,retirado.PublicId,retirado.ResourceType,RequestAborted);
            var remanente=await _storage.DownloadAsync(tenant,retirado.Url,RequestAborted);
            if(remanente is not null)
            {
                await remanente.Value.Contenido.DisposeAsync();
                throw new ConflictException("R2 todavía conserva el comprobante retirado; reintenta el mismo retiro.");
            }
            await reservaRepository.TerminarRetiroAsync(tenant,retirado,
                _=>AutorizarEdicionReservaAsync(tenant,compraId),RequestAborted);
            return true;
        }

        if (!documento.Eliminado)
        {
            // Confirm the logical retirement first; until then the file must remain intact.
            documento.Eliminado = true;
            documento.FechaEliminacion = DateTime.UtcNow;
            documento.EliminadoPorUsuarioId = _currentUser.UsuarioId;
            _documentoRepository.Update(documento);
            if (!await _documentoRepository.SaveChangesAsync())
                throw new ConflictException("No se confirmó el retiro del comprobante. Consulta su estado antes de reintentar.");

            await _auditoria.RegistrarAsync(
                ModuloSistema.Compras,
                AccionPermiso.Editar,
                $"Comprobante retirado de la compra {compra.NumeroCompra}: {documento.NombreOriginal}.",
                documento.Id,
                entidad: "CompraDocumento",
                valoresAnteriores: new
                {
                    compraId,
                    documento.NombreOriginal,
                    documento.ContentType,
                    documento.SizeBytes
                },
                valoresNuevos: new { documento.Eliminado, documento.FechaEliminacion });
        }

        // Retain the locator in the tenant-owned tombstone. An authorized repeat
        // can finish an interrupted external cleanup without another logical write.
        await _storage.DeleteAsync(
            tenant,
            documento.PublicId,
            documento.ResourceType,
            RequestAborted);

        return true;
    }

    private static async Task VerificarHuellaAsync(CompraDocumento documento,Stream contenido,CancellationToken ct)
    {
        if(documento.Sha256 is null)return; // historical metadata was never invented
        if(!System.Text.RegularExpressions.Regex.IsMatch(documento.Sha256,@"\A[A-F0-9]{64}\z"))
            throw new ConflictException("Huella documental inválida.");
        contenido.Position=0;
        var sha=await SHA256.HashDataAsync(contenido,ct);
        if(!CryptographicOperations.FixedTimeEquals(sha,Convert.FromHexString(documento.Sha256)))
            throw new ConflictException("El archivo no coincide con la huella documental registrada.");
        contenido.Position=0;
    }

    private async Task AutorizarEdicionReservaAsync(StorageTenantContext tenant,int compraId)
    {
        tenant.ExigirEscritura();
        if (_permisos is null || tenant.UsuarioId != _currentUser.UsuarioId)
            throw new ForbiddenAccessException("No se acreditó el actor de la reserva documental.");
        await _permisos.VerificarPermisoAsync(tenant.EmpresaId,ModuloSistema.Compras,AccionPermiso.Editar);
        await ObtenerCompraAutorizadaAsync(compraId);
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
        CargaPendiente = documento.EstadoCarga == 0 && !documento.Eliminado,
        RetiroPendiente = documento.EstadoCarga == 2 && documento.Eliminado,
        OperacionCarga = documento.EstadoCarga == 0 ? documento.OperacionCarga : null,
        FechaCreacion = documento.FechaCreacion,
        CreadoPorNombreUsuario = documento.CreadoPorNombreUsuario
    };
}
