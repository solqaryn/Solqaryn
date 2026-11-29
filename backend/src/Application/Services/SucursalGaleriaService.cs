using System.Globalization;
using System.Text.Json;
using Microsoft.Extensions.Logging;
using Solqaryn.Application.DTOs;
using Solqaryn.Application.Exceptions;
using Solqaryn.Application.Interfaces;
using Solqaryn.Application.Validators;
using Solqaryn.Domain.Entities;

namespace Solqaryn.Application.Services;

/// <summary>
/// Reglas de galería privada. El repositorio es responsable de la segunda
/// validación de propiedad y de la confirmación atómica de versión y auditoría.
/// </summary>
public sealed class SucursalGaleriaService(
    ISucursalRepository sucursales,
    ISucursalGaleriaRepository galerias,
    ISucursalGaleriaStorage storage,
    ILogger<SucursalGaleriaService> logger) : ISucursalGaleriaService
{
    // Impide un crecimiento sin límite si el proveedor deja de retirar objetos.
    // No se pierden marcas de retirada por alcanzar este límite.
    private const int MaxPendientes = 50;
    private sealed record Foto(string Id, string ContentType);
    private sealed record Estado(string Version, List<Foto> Fotos, List<string> Pendientes);
    private sealed record Referencia(Foto? Existente, int? Nueva);

    public async Task<SucursalGaleriaDto?> ObtenerAsync(StorageTenantContext tenant, int sucursalId,
        CancellationToken cancellationToken)
    {
        if (!await PerteneceAsync(tenant, sucursalId, cancellationToken)) return null;
        return ToDto(Leer(await galerias.ObtenerAsync(tenant, sucursalId, cancellationToken), tenant, sucursalId));
    }

    public async Task<SucursalImagenContenido?> ObtenerImagenAsync(StorageTenantContext tenant, int sucursalId,
        string imagenId, CancellationToken cancellationToken)
    {
        if (!EsId(imagenId) || !await PerteneceAsync(tenant, sucursalId, cancellationToken)) return null;
        var estado = Leer(await galerias.ObtenerAsync(tenant, sucursalId, cancellationToken), tenant, sucursalId);
        var foto = estado.Fotos.SingleOrDefault(x => x.Id == imagenId);
        if (foto is null) return null;
        var contenido = await storage.DescargarAsync(tenant, sucursalId, foto.Id, foto.ContentType, cancellationToken);
        if (contenido is null) return null;
        if (contenido.ContentType != foto.ContentType)
        {
            await contenido.Contenido.DisposeAsync();
            throw new BusinessRuleException("No fue posible verificar el formato de la fotografía.");
        }
        return contenido;
    }

    public async Task<SucursalGaleriaDto?> GuardarAsync(StorageTenantContext tenant, int sucursalId,
        ActualizarSucursalGaleriaDto dto, CancellationToken cancellationToken)
    {
        if (!await PerteneceAsync(tenant, sucursalId, cancellationToken)) return null;
        ArgumentNullException.ThrowIfNull(dto);
        if (dto.Orden is null || dto.Archivos is null ||
            dto.Orden.Count > ActualizarSucursalGaleriaDto.MaxImagenes ||
            dto.Archivos.Count > ActualizarSucursalGaleriaDto.MaxImagenes)
            throw new BusinessRuleException("Cada sucursal permite hasta cinco fotografías.");
        if (dto.Archivos.Any(a => !ImagenValidationHelper.EsImagenGaleriaSucursalValida(a)) ||
            dto.Archivos.Sum(a => a.Length) > ActualizarSucursalGaleriaDto.MaxTotalBytes)
            throw new BusinessRuleException("Utiliza JPG, PNG o WebP válidos; el envío no puede superar 15 MB en total.");

        var anterior = Leer(await galerias.ObtenerAsync(tenant, sucursalId, cancellationToken), tenant, sucursalId);
        if (!string.Equals(dto.Version ?? string.Empty, anterior.Version, StringComparison.Ordinal))
            throw new BusinessRuleException("La galería cambió en otra sesión. Recarga la sucursal antes de guardar.");

        // Validar el lote completo antes de acceder al proveedor.
        var referencias = ValidarOrden(dto, anterior);
        var retenidas = referencias.Where(r => r.Existente is not null)
            .Select(r => r.Existente!.Id).ToHashSet(StringComparer.Ordinal);
        var pendientes = anterior.Pendientes.Concat(anterior.Fotos.Where(f => !retenidas.Contains(f.Id)).Select(f => f.Id))
            .Distinct(StringComparer.Ordinal).ToList();
        if (pendientes.Count > MaxPendientes)
            throw new BusinessRuleException("Hay fotografías pendientes de retirar del almacenamiento. Reintenta la retirada antes de agregar cambios.");

        // Guardar únicamente los cambios. Un envío sin cambios puede reintentar
        // retiradas físicas ya registradas, sin generar otra versión.
        if (dto.Archivos.Count == 0 && anterior.Fotos.Select(f => f.Id)
                .SequenceEqual(referencias.Select(r => r.Existente!.Id), StringComparer.Ordinal))
            return ToDto(await LimpiarPendientesAsync(tenant, sucursalId, anterior));

        var intentos = new List<string>();
        var resultado = new List<Foto>();
        var persistenciaIniciada = false;
        var rechazoDefinitivo = false;
        var versionNueva = Guid.NewGuid().ToString("N");
        try
        {
            foreach (var referencia in referencias)
            {
                if (referencia.Existente is not null)
                {
                    resultado.Add(referencia.Existente);
                    continue;
                }
                var id = Guid.NewGuid().ToString("N");
                intentos.Add(id);
                var contentType = await storage.SubirAsync(tenant, sucursalId, id,
                    dto.Archivos[referencia.Nueva!.Value], cancellationToken);
                if (!EsMime(contentType))
                    throw new BusinessRuleException("No fue posible verificar el formato de la fotografía almacenada.");
                resultado.Add(new Foto(id, contentType));
            }
            cancellationToken.ThrowIfCancellationRequested();
            var nueva = new SucursalGaleria
            {
                EmpresaId = tenant.EmpresaId,
                SucursalId = sucursalId,
                Version = versionNueva,
                ImagenesJson = JsonSerializer.Serialize(resultado),
                PendientesRetiroJson = JsonSerializer.Serialize(pendientes)
            };
            persistenciaIniciada = true;
            if (!await galerias.IntentarGuardarAsync(tenant, nueva, anterior.Version,
                    anterior.Fotos.Count, resultado.Count, cancellationToken))
            {
                rechazoDefinitivo = true;
                throw new BusinessRuleException("La galería cambió o la sucursal ya no está disponible. Recarga antes de guardar.");
            }
        }
        catch
        {
            if (!persistenciaIniciada || rechazoDefinitivo)
            {
                foreach (var id in intentos)
                    await RetirarConRegistroAsync(tenant, sucursalId, id);
            }
            else
            {
                // Si no sabemos si el commit ocurrió, no borrar objetos que
                // podrían estar referenciados. Conservar IDs para conciliación.
                logger.LogWarning("SUCURSAL_GALERIA_COMMIT_INCIERTO sucursal={SucursalId} empresa={EmpresaId} version={Version} fotos={Fotos}",
                    sucursalId, tenant.EmpresaId, versionNueva, string.Join(",", intentos));
            }
            throw;
        }
        // La retirada física se realiza sólo después de que la nueva versión
        // (sin las imágenes retiradas) y sus marcas estén confirmadas.
        var confirmado = new Estado(versionNueva, resultado, pendientes);
        return ToDto(await LimpiarPendientesAsync(tenant, sucursalId, confirmado));
    }

    private async Task<bool> PerteneceAsync(StorageTenantContext tenant, int sucursalId, CancellationToken ct)
    {
        ArgumentNullException.ThrowIfNull(tenant);
        ct.ThrowIfCancellationRequested();
        if (sucursalId <= 0) return false;
        var sucursal = await sucursales.GetByIdAsync(sucursalId);
        ct.ThrowIfCancellationRequested();
        return sucursal is not null && sucursal.Id == sucursalId &&
            !sucursal.Eliminado && sucursal.EmpresaId == tenant.EmpresaId;
    }

    private static Estado Leer(SucursalGaleria? galeria, StorageTenantContext tenant, int sucursalId)
    {
        if (galeria is null) return new Estado(string.Empty, new(), new());
        if (galeria.EmpresaId != tenant.EmpresaId || galeria.SucursalId != sucursalId)
            throw new ForbiddenAccessException("La galería no pertenece a la sucursal autorizada.");
        try
        {
            var fotos = JsonSerializer.Deserialize<List<Foto>>(galeria.ImagenesJson);
            var pendientes = JsonSerializer.Deserialize<List<string>>(galeria.PendientesRetiroJson);
            if (!EsId(galeria.Version) || fotos is null || pendientes is null ||
                fotos.Count > ActualizarSucursalGaleriaDto.MaxImagenes || pendientes.Count > MaxPendientes ||
                fotos.Any(f => f is null || !EsId(f.Id) || !EsMime(f.ContentType)) ||
                pendientes.Any(p => !EsId(p)) ||
                fotos.Select(f => f.Id).Distinct(StringComparer.Ordinal).Count() != fotos.Count ||
                pendientes.Distinct(StringComparer.Ordinal).Count() != pendientes.Count ||
                pendientes.Intersect(fotos.Select(f => f.Id), StringComparer.Ordinal).Any())
                throw new JsonException();
            return new Estado(galeria.Version, fotos, pendientes);
        }
        catch (JsonException)
        {
            throw new BusinessRuleException("La galería almacenada no es válida. No se modificaron sus fotografías.");
        }
    }

    private static List<Referencia> ValidarOrden(ActualizarSucursalGaleriaDto dto, Estado anterior)
    {
        var porId = anterior.Fotos.ToDictionary(f => f.Id, StringComparer.Ordinal);
        var vistas = new HashSet<string>(StringComparer.Ordinal);
        var indices = new HashSet<int>();
        var resultado = new List<Referencia>();
        foreach (var referencia in dto.Orden)
        {
            if (string.IsNullOrWhiteSpace(referencia) || !vistas.Add(referencia))
                throw new BusinessRuleException("El orden de las fotografías no es válido.");
            if (referencia.StartsWith("e:", StringComparison.Ordinal) && porId.TryGetValue(referencia[2..], out var foto))
            {
                resultado.Add(new Referencia(foto, null));
                continue;
            }
            if (referencia.StartsWith("n:", StringComparison.Ordinal) &&
                int.TryParse(referencia[2..], NumberStyles.None, CultureInfo.InvariantCulture, out var indice) &&
                indice >= 0 && indice < dto.Archivos.Count &&
                referencia == "n:" + indice.ToString(CultureInfo.InvariantCulture) && indices.Add(indice))
            {
                resultado.Add(new Referencia(null, indice));
                continue;
            }
            throw new BusinessRuleException("Una fotografía no pertenece a esta galería o su orden no es válido.");
        }
        if (indices.Count != dto.Archivos.Count)
            throw new BusinessRuleException("Todas las fotografías nuevas deben formar parte de la galería.");
        return resultado;
    }

    private async Task<Estado> LimpiarPendientesAsync(StorageTenantContext tenant, int sucursalId, Estado estado)
    {
        if (estado.Pendientes.Count == 0) return estado;
        var retiradas = new List<string>();
        foreach (var id in estado.Pendientes)
            if (await RetirarConRegistroAsync(tenant, sucursalId, id)) retiradas.Add(id);
        if (retiradas.Count == 0) return estado;
        try
        {
            if (await galerias.ConfirmarRetirosAsync(tenant, sucursalId, estado.Version, retiradas, CancellationToken.None))
                return estado with { Pendientes = estado.Pendientes.Except(retiradas, StringComparer.Ordinal).ToList() };
        }
        catch
        {
            logger.LogWarning("SUCURSAL_GALERIA_RETIRO_CONFIRMACION_PENDIENTE sucursal={SucursalId} empresa={EmpresaId}",
                sucursalId, tenant.EmpresaId);
        }
        return estado;
    }

    private async Task<bool> RetirarConRegistroAsync(StorageTenantContext tenant, int sucursalId, string id)
    {
        try
        {
            await storage.RetirarAsync(tenant, sucursalId, id, CancellationToken.None);
            return true;
        }
        catch
        {
            // No exponer locators, credenciales o detalles del proveedor.
            logger.LogWarning("SUCURSAL_GALERIA_RETIRO_PENDIENTE sucursal={SucursalId} empresa={EmpresaId} foto={FotoId}",
                sucursalId, tenant.EmpresaId, id);
            return false;
        }
    }

    private static bool EsId(string? id) => id is not null &&
        Guid.TryParseExact(id, "N", out var guid) && id == guid.ToString("N");

    private static bool EsMime(string? mime) => mime is "image/jpeg" or "image/png" or "image/webp";

    private static SucursalGaleriaDto ToDto(Estado estado) =>
        new(estado.Version, estado.Fotos.Select((f, i) => new SucursalImagenDto(f.Id, i == 0)).ToArray(),
            estado.Pendientes.Count);
}
