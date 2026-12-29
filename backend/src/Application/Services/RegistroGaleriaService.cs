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
public sealed class RegistroGaleriaService(
    IRegistroGaleriaPropiedad propiedad,
    IRegistroGaleriaRepository galerias,
    IRegistroGaleriaStorage storage,
    ILogger<RegistroGaleriaService> logger) : IRegistroGaleriaService
{
    // Impide un crecimiento sin límite si el proveedor deja de retirar objetos.
    // No se pierden marcas de retirada por alcanzar este límite.
    private const int MaxPendientes = 50;
    private sealed record Foto(string Id, string ContentType);
    private sealed record Estado(string Version, List<Foto> Fotos, List<string> Pendientes);
    private sealed record Referencia(Foto? Existente, int? Nueva);

    public async Task<RegistroGaleriaDto?> ObtenerAsync(StorageTenantContext tenant, RegistroGaleriaClave clave,
        CancellationToken cancellationToken)
    {
        if (!await PerteneceAsync(tenant, clave, cancellationToken)) return null;
        return ToDto(Leer(await galerias.ObtenerAsync(tenant, clave, cancellationToken), tenant, clave));
    }

    public async Task<RegistroImagenContenido?> ObtenerImagenAsync(StorageTenantContext tenant, RegistroGaleriaClave clave,
        string imagenId, CancellationToken cancellationToken)
    {
        if (!EsId(imagenId) || !await PerteneceAsync(tenant, clave, cancellationToken)) return null;
        var estado = Leer(await galerias.ObtenerAsync(tenant, clave, cancellationToken), tenant, clave);
        var foto = estado.Fotos.SingleOrDefault(x => x.Id == imagenId);
        if (foto is null) return null;
        var contenido = await storage.DescargarAsync(tenant, clave, foto.Id, foto.ContentType, cancellationToken);
        if (contenido is null) return null;
        if (contenido.ContentType != foto.ContentType)
        {
            await contenido.Contenido.DisposeAsync();
            throw new BusinessRuleException("No fue posible verificar el formato de la fotografía.");
        }
        return contenido;
    }

    public async Task<RegistroGaleriaDto?> GuardarAsync(StorageTenantContext tenant, RegistroGaleriaClave clave,
        ActualizarRegistroGaleriaDto dto, CancellationToken cancellationToken)
    {
        if (!await PerteneceAsync(tenant, clave, cancellationToken)) return null;
        ArgumentNullException.ThrowIfNull(dto);
        if (dto.Orden is null || dto.Archivos is null ||
            dto.Orden.Count > ActualizarRegistroGaleriaDto.MaxImagenes ||
            dto.Archivos.Count > ActualizarRegistroGaleriaDto.MaxImagenes)
            throw new BusinessRuleException("Cada registro permite hasta cinco fotografías.");
        if (dto.Archivos.Any(a => !ImagenValidationHelper.EsImagenGaleriaRegistroValida(a)) ||
            dto.Archivos.Sum(a => a.Length) > ActualizarRegistroGaleriaDto.MaxTotalBytes)
            throw new BusinessRuleException("Utiliza JPG, PNG o WebP válidos; el envío no puede superar 15 MB en total.");

        var anterior = Leer(await galerias.ObtenerAsync(tenant, clave, cancellationToken), tenant, clave);
        if (!string.Equals(dto.Version ?? string.Empty, anterior.Version, StringComparison.Ordinal))
            throw new BusinessRuleException("La galería cambió en otra sesión. Recarga el registro antes de guardar.");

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
            return ToDto(await LimpiarPendientesAsync(tenant, clave, anterior));

        // No contactar al proveedor para un cambio de una Caja inactiva o sin identidad.
        // El reintento sin cambios de retiradas previas sigue permitido.
        if (clave.Tipo==TipoRegistroGaleria.Caja &&
            !await propiedad.PuedeEditarCajaAsync(tenant,clave,cancellationToken))
            throw new BusinessRuleException("La caja debe estar activa y tener identidad física para cambiar sus fotografías.");
        if(clave.Tipo==TipoRegistroGaleria.ActivoFijo && !await propiedad.PuedeEditarActivoFijoAsync(tenant,clave,cancellationToken))
            throw new BusinessRuleException("El activo debe estar habilitado para cambiar su galería.");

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
                var contentType = await storage.SubirAsync(tenant, clave, id,
                    dto.Archivos[referencia.Nueva!.Value], cancellationToken);
                if (!EsMime(contentType))
                    throw new BusinessRuleException("No fue posible verificar el formato de la fotografía almacenada.");
                resultado.Add(new Foto(id, contentType));
            }
            cancellationToken.ThrowIfCancellationRequested();
            var nueva = new RegistroGaleriaEstado
            {
                EmpresaId = tenant.EmpresaId,
                Clave = clave,
                Version = versionNueva,
                ImagenesJson = JsonSerializer.Serialize(resultado),
                PendientesRetiroJson = JsonSerializer.Serialize(pendientes)
            };
            persistenciaIniciada = true;
            if (!await galerias.IntentarGuardarAsync(tenant, nueva, anterior.Version,
                    anterior.Fotos.Count, resultado.Count, cancellationToken))
            {
                rechazoDefinitivo = true;
                throw new BusinessRuleException("La galería cambió o el registro ya no está disponible. Recarga antes de guardar.");
            }
        }
        catch
        {
            if (!persistenciaIniciada || rechazoDefinitivo)
            {
                foreach (var id in intentos)
                    await RetirarConRegistroAsync(tenant, clave, id);
            }
            else
            {
                // Si no sabemos si el commit ocurrió, no borrar objetos que
                // podrían estar referenciados. Conservar IDs para conciliación.
                logger.LogWarning("REGISTRO_GALERIA_COMMIT_INCIERTO registro={Clave} empresa={EmpresaId} version={Version} fotos={Fotos}",
                    clave, tenant.EmpresaId, versionNueva, string.Join(",", intentos));
            }
            throw;
        }
        // La retirada física se realiza sólo después de que la nueva versión
        // (sin las imágenes retiradas) y sus marcas estén confirmadas.
        var confirmado = new Estado(versionNueva, resultado, pendientes);
        return ToDto(await LimpiarPendientesAsync(tenant, clave, confirmado));
    }

    private async Task<bool> PerteneceAsync(StorageTenantContext tenant, RegistroGaleriaClave clave, CancellationToken ct)
    {
        ArgumentNullException.ThrowIfNull(tenant);
        ct.ThrowIfCancellationRequested();
        if (!clave.EsValida) return false;
        return await propiedad.PerteneceAsync(tenant, clave, ct);
    }

    private static Estado Leer(RegistroGaleriaEstado? galeria, StorageTenantContext tenant, RegistroGaleriaClave clave)
    {
        if (galeria is null) return new Estado(string.Empty, new(), new());
        if (galeria.EmpresaId != tenant.EmpresaId || galeria.Clave != clave)
            throw new ForbiddenAccessException("La galería no pertenece a el registro autorizado.");
        try
        {
            var fotos = JsonSerializer.Deserialize<List<Foto>>(galeria.ImagenesJson);
            var pendientes = JsonSerializer.Deserialize<List<string>>(galeria.PendientesRetiroJson);
            if (!EsId(galeria.Version) || fotos is null || pendientes is null ||
                fotos.Count > ActualizarRegistroGaleriaDto.MaxImagenes || pendientes.Count > MaxPendientes ||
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

    private static List<Referencia> ValidarOrden(ActualizarRegistroGaleriaDto dto, Estado anterior)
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

    private async Task<Estado> LimpiarPendientesAsync(StorageTenantContext tenant, RegistroGaleriaClave clave, Estado estado)
    {
        if (estado.Pendientes.Count == 0) return estado;
        var retiradas = new List<string>();
        foreach (var id in estado.Pendientes)
            if (await RetirarConRegistroAsync(tenant, clave, id)) retiradas.Add(id);
        if (retiradas.Count == 0) return estado;
        try
        {
            if (await galerias.ConfirmarRetirosAsync(tenant, clave, estado.Version, retiradas, CancellationToken.None))
                return estado with { Pendientes = estado.Pendientes.Except(retiradas, StringComparer.Ordinal).ToList() };
        }
        catch
        {
            logger.LogWarning("REGISTRO_GALERIA_RETIRO_CONFIRMACION_PENDIENTE registro={Clave} empresa={EmpresaId}",
                clave, tenant.EmpresaId);
        }
        return estado;
    }

    private async Task<bool> RetirarConRegistroAsync(StorageTenantContext tenant, RegistroGaleriaClave clave, string id)
    {
        try
        {
            await storage.RetirarAsync(tenant, clave, id, CancellationToken.None);
            return true;
        }
        catch
        {
            // No exponer locators, credenciales o detalles del proveedor.
            logger.LogWarning("REGISTRO_GALERIA_RETIRO_PENDIENTE registro={Clave} empresa={EmpresaId} foto={FotoId}",
                clave, tenant.EmpresaId, id);
            return false;
        }
    }

    private static bool EsId(string? id) => id is not null &&
        Guid.TryParseExact(id, "N", out var guid) && id == guid.ToString("N");

    private static bool EsMime(string? mime) => mime is "image/jpeg" or "image/png" or "image/webp";

    private static RegistroGaleriaDto ToDto(Estado estado) =>
        new(estado.Version, estado.Fotos.Select((f, i) => new RegistroImagenDto(f.Id, i == 0)).ToArray(),
            estado.Pendientes.Count);
}
