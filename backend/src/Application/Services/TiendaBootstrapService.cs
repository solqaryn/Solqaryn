using Solqaryn.Domain.Entities;
using Microsoft.Extensions.Logging;
using Solqaryn.Application.Common;
using Solqaryn.Application.DTOs;
using Solqaryn.Application.Interfaces;

namespace Solqaryn.Application.Services;

public sealed class TiendaBootstrapService : ITiendaBootstrapService
{
    private readonly IEmpresaConfiguracionService _empresaConfiguracion;
    private readonly ITemaVisualService _temaVisual;
    private readonly ICategoriaService _categorias;
    private readonly ICatalogoPublicoService _catalogo;
    private readonly IPublicStoreCache? _cache;
    private readonly IPublicStoreTenantKeyProvider? _tenantKeyProvider;
    private readonly ICategoriaGaleriaService? _galerias;
    private readonly IEmpresaConfiguracionRepository? _configuracionesTenant;
    private readonly IEmpresaRepository? _empresas;
    private readonly ILogger<TiendaBootstrapService>? _logger;
    private readonly IMonedaOperacionService? _monedaOperacion;
    private readonly ILocalizacionRegionalService? _regional;
    private readonly TemaCalendarioService? _calendario;
    private readonly CampanaPublicaService? _campanas;

    public TiendaBootstrapService(
        IEmpresaConfiguracionService empresaConfiguracion,
        ITemaVisualService temaVisual,
        ICategoriaService categorias,
        ICatalogoPublicoService catalogo,
        IPublicStoreCache? cache = null,
        IPublicStoreTenantKeyProvider? tenantKeyProvider = null,
        ICategoriaGaleriaService? galerias = null,
        IEmpresaConfiguracionRepository? configuracionesTenant = null,
        IEmpresaRepository? empresas = null,
        ILogger<TiendaBootstrapService>? logger = null, IMonedaOperacionService? monedaOperacion = null,ILocalizacionRegionalService? regional=null,TemaCalendarioService? calendario=null,CampanaPublicaService? campanas=null)
    {
        _empresaConfiguracion = empresaConfiguracion;
        _temaVisual = temaVisual;
        _categorias = categorias;
        _catalogo = catalogo;
        _cache = cache;
        _tenantKeyProvider = tenantKeyProvider;
        _galerias = galerias;
        _configuracionesTenant = configuracionesTenant;
        _empresas = empresas;
        _logger = logger;
        _monedaOperacion = monedaOperacion;_regional=regional;_calendario=calendario;_campanas=campanas;
    }

    public async Task<TiendaBootstrapDto> ObtenerAsync(CancellationToken cancellationToken = default)
    {
        cancellationToken.ThrowIfCancellationRequested();
        var tenantKey = await ResolverTenantKeyAsync(cancellationToken);

        var identidad = await CacheAsync(
            tenantKey,
            PublicStoreCacheSegments.Identity,
            "bootstrap-identity:v1",
            PublicStoreCacheDurations.Identity,
            ct => ObtenerIdentidadAsync(tenantKey, ct),
            cancellationToken);

        // Resolver por solicitud: el reloj y una nueva revisión no pueden quedar detrás de la caché de tema.
        var tema = _calendario is null ? await CacheAsync(
            tenantKey, PublicStoreCacheSegments.Theme, "bootstrap-theme:v1", PublicStoreCacheDurations.Theme,
            async ct => IdentidadVisualEmpresaCodec.CombinarTema(
                (await ObtenerIdentidadTenantAsync(tenantKey, ct))?.Tema, await _temaVisual.GetAsync()), cancellationToken) :
            await _calendario.ResolverAsync(tenantKey?.StartsWith("empresa:",StringComparison.Ordinal)==true&&
                int.TryParse(tenantKey.AsSpan("empresa:".Length),out var id)&&id>0?id:null,
                (await ObtenerIdentidadTenantAsync(tenantKey,cancellationToken))?.Tema,cancellationToken);

        var categorias = await ObtenerCategoriasCoreAsync(tenantKey, cancellationToken);
        var destacados = await _catalogo.ObtenerDestacadosAsync(4, cancellationToken);

        return new TiendaBootstrapDto
        {
            Identidad = identidad,
            Tema = tema,
            Categorias = categorias.Take(6).ToList(),
            Destacados = destacados
        };
    }

    public async Task<TiendaBootstrapDto?> ObtenerPublicacionAsync(int empresaId, CancellationToken cancellationToken = default)
    {
        if (empresaId <= 0 || _empresas is null || _configuracionesTenant is null ||
            await ResolverTenantKeyAsync(cancellationToken) != $"empresa:{empresaId}")
            return null;

        var empresa = await _empresas.GetByIdAsync(empresaId, cancellationToken);
        if (empresa is null || !empresa.Activa)
            return null;

        var config = await _configuracionesTenant.GetTenantAsync(empresaId, cancellationToken);
        if (config is not null && config.EmpresaId != empresaId)
            return null;

        var identidad = IdentidadVisualEmpresaCodec.LeerConfig(config);
        var regional=_regional is null?null:await _regional.ResumenAsync(config,config?.ZonaHoraria,cancellationToken);
        var moneda = _monedaOperacion is null ? null : await _monedaOperacion.ResolverOperacionAsync(cancellationToken);
        // La identidad y el contexto empresarial ya se comprobaron. Las dos lecturas
        // comerciales se mantienen secuenciales (DbContext no admite concurrencia).
        // Si una falla, la otra conserva su resultado y la UI ofrece reintentar sólo esa sección.
        var (categorias, errorCategorias) = await LeerSeccionAsync("categorias",
            ct => ObtenerCategoriasCoreAsync($"empresa:{empresaId}", ct), cancellationToken);
        var (destacados, errorDestacados) = await LeerSeccionAsync("destacados",
            ct => _catalogo.ObtenerDestacadosAsync(4, ct), cancellationToken);
        var (campanas, errorCampanas) = _campanas is null
            ? (new List<SeccionCampanaPublicaDto>(), false)
            : await LeerSeccionAsync("campanas", ct => _campanas.ObtenerAsync(empresaId, ct, moneda?.Codigo ?? config?.Moneda), cancellationToken);
        return new TiendaBootstrapDto
        {
            Identidad = new()
            {
                NombreComercial = empresa.Nombre,
                Telefono = empresa.TelefonoPublico ? empresa.TelefonoE164 : null,
                LogoUrl = empresa.LogoUrl,
                Moneda = moneda?.Codigo ?? config?.Moneda ?? "",
                Locale=regional?.Locale,ZonaHoraria=regional?.ZonaHoraria??config?.ZonaHoraria,
                SimboloMoneda = moneda is {Legado:false} ? moneda.Simbolo : null,
                DecimalesMoneda = moneda is {Legado:false} ? moneda.Decimales : null,
                WhatsApp = config?.WhatsAppE164 ?? NormalizarContactoPublico(identidad?.WhatsApp),
                Facebook = identidad?.Facebook,
                Instagram = identidad?.Instagram,
                TikTok = identidad?.TikTok,
                SitioWeb = identidad?.SitioWeb
            },
            Tema = _calendario is null?(identidad?.Tema ?? new TemaVisualDto()):await _calendario.ResolverAsync(empresaId,identidad?.Tema,cancellationToken),
            Categorias = categorias.Take(6).ToList(),
            Destacados = destacados,
            ErrorCategorias = errorCategorias,
            ErrorDestacados = errorDestacados,
            Campanas = campanas,
            ErrorCampanas = errorCampanas
        };
    }

    private async Task<(List<T> Datos, bool Error)> LeerSeccionAsync<T>(
        string seccion, Func<CancellationToken, Task<List<T>>> leer, CancellationToken ct)
    {
        ct.ThrowIfCancellationRequested();
        try
        {
            var datos = await leer(ct);
            ct.ThrowIfCancellationRequested();
            if (datos is null) throw new InvalidOperationException("Respuesta pública ausente.");
            return (datos, false);
        }
        catch (Exception ex) when (!ct.IsCancellationRequested &&
            ex is not OperationCanceledException && ex is not UnauthorizedAccessException &&
            ex is not System.Security.SecurityException)
        {
            // No incluir la excepción ni valores de catálogo/credenciales en el registro.
            _logger?.LogWarning("PUBLIC_CATALOG_SECTION_FAILURE {Section} {ErrorType}", seccion, ex.GetType().Name);
            return (new List<T>(), true);
        }
    }

    public async Task<List<CategoriaCatalogoPublicoDto>> ObtenerCategoriasAsync(
        CancellationToken cancellationToken = default)
    {
        cancellationToken.ThrowIfCancellationRequested();
        var tenantKey = await ResolverTenantKeyAsync(cancellationToken);
        return await ObtenerCategoriasCoreAsync(tenantKey, cancellationToken);
    }

    private async Task<TiendaIdentidadPublicaDto> ObtenerIdentidadAsync(string? tenantKey, CancellationToken cancellationToken)
    {
        var configuracion = await _empresaConfiguracion.GetActivaAsync();
        cancellationToken.ThrowIfCancellationRequested();

        // Una sola lectura de configuración para identidad, moneda legada y región.
        // Nunca reutilizar una fila cuyo propietario no coincide con la clave resuelta.
        var configRegional=await ObtenerConfigTenantAsync(tenantKey,cancellationToken);
        var identidadTenant=configRegional is null?null:IdentidadVisualEmpresaCodec.LeerConfig(configRegional);
        var moneda = _monedaOperacion is not null && tenantKey?.StartsWith("empresa:", StringComparison.Ordinal)==true
            ? await _monedaOperacion.ResolverOperacionAsync(cancellationToken) : null;

        var esTenant=tenantKey?.StartsWith("empresa:",StringComparison.Ordinal)==true;
        var region=esTenant?(_regional is null?null:await _regional.ResumenAsync(configRegional,configRegional?.ZonaHoraria,cancellationToken)):configuracion.Localizacion;
        // La ruta heredada no puede publicar el contacto global dentro de una empresa.
        string? telefonoPublico=null;
        if(tenantKey?.StartsWith("empresa:",StringComparison.Ordinal)==true &&
            int.TryParse(tenantKey["empresa:".Length..],out var empresaId) && _empresas is not null)
        {
            var empresa=await _empresas.GetByIdAsync(empresaId,cancellationToken);
            if(empresa?.Id==empresaId&&empresa.Activa&&empresa.TelefonoPublico)telefonoPublico=empresa.TelefonoE164;
        }
        else if(tenantKey?.StartsWith("empresa:",StringComparison.Ordinal)!=true)
            telefonoPublico=configuracion.TelefonoE164??NormalizarContactoPublico(configuracion.Telefono);
        return new TiendaIdentidadPublicaDto
        {
            NombreComercial = configuracion.NombreComercial,
            Eslogan = configuracion.Eslogan,
            Telefono = telefonoPublico,
            Correo = configuracion.Correo,
            WhatsApp = NormalizarContactoPublico(identidadTenant?.WhatsApp),
            Facebook = identidadTenant?.Facebook,
            Instagram = identidadTenant?.Instagram,
            TikTok = identidadTenant?.TikTok,
            SitioWeb = identidadTenant?.SitioWeb,
            LogoUrl = configuracion.LogoUrl,
            Moneda = moneda?.Codigo ?? (esTenant ? configRegional?.Moneda??"" : configuracion.Moneda),
            Locale=region?.Locale,ZonaHoraria=region?.ZonaHoraria??(esTenant?configRegional?.ZonaHoraria:configuracion.ZonaHoraria),
            SimboloMoneda = moneda is {Legado:false} ? moneda.Simbolo : null,
            DecimalesMoneda = moneda is {Legado:false} ? moneda.Decimales : null,
            EncabezadoActivo = configuracion.EncabezadoActivo,
            EncabezadoTexto = configuracion.EncabezadoTexto,
            PiePaginaActivo = esTenant ? identidadTenant?.PiePaginaActivo ?? true : configuracion.PiePaginaActivo,
            PiePaginaTexto = esTenant ? identidadTenant?.PiePaginaTexto : configuracion.PiePaginaTexto,
            Copyright = esTenant ? (string.IsNullOrWhiteSpace(identidadTenant?.Copyright) ? $"© {DateTime.UtcNow.Year} {configuracion.NombreComercial}" : identidadTenant!.Copyright!) : configuracion.Copyright,
            MostrarCopyright = esTenant ? identidadTenant?.MostrarCopyright ?? true : configuracion.MostrarCopyright,
            UsarAnioAutomaticoCopyright = esTenant ? identidadTenant?.UsarAnioAutomaticoCopyright ?? true : configuracion.UsarAnioAutomaticoCopyright
        };
    }

    private static string? NormalizarContactoPublico(string? valor)
    {
        var normalizado=WhatsAppSharePolicy.NormalizePhone(valor);
        return normalizado.Length==0?null:normalizado;
    }

    private async Task<IdentidadVisualEmpresaDto?> ObtenerIdentidadTenantAsync(string? tenantKey, CancellationToken cancellationToken)
    {
        var config=await ObtenerConfigTenantAsync(tenantKey,cancellationToken);
        return config is null?null:IdentidadVisualEmpresaCodec.LeerConfig(config);
    }

    private async Task<ConfigEmpresa?> ObtenerConfigTenantAsync(string? tenantKey,CancellationToken cancellationToken)
    {
        if (_configuracionesTenant is null || tenantKey is null ||
            !tenantKey.StartsWith("empresa:", StringComparison.Ordinal) ||
            !int.TryParse(tenantKey["empresa:".Length..], out var empresaId) || empresaId <= 0)
            return null;

        var config = await _configuracionesTenant.GetTenantAsync(empresaId, cancellationToken);
        return config?.EmpresaId == empresaId ? config : null;
    }

    private async Task<List<CategoriaCatalogoPublicoDto>> ObtenerCategoriasCoreAsync(
        string? tenantKey,
        CancellationToken cancellationToken)
    {
        return await CacheAsync(
            tenantKey,
            PublicStoreCacheSegments.Categories,
            "public-categories:v2",
            PublicStoreCacheDurations.Categories,
            async ct =>
            {
                ct.ThrowIfCancellationRequested();
                var categorias = (await _categorias.GetActivasAsync())
                    .Where(categoria => categoria.Activa).OrderBy(categoria => categoria.Nombre).ToList();
                var imagenes = new Dictionary<int, string[]>();
                // La identidad pública ambigua nunca obtiene imágenes de otro tenant.
                if (_galerias is not null && tenantKey is not null
                    && tenantKey.StartsWith("empresa:", StringComparison.Ordinal)
                    && int.TryParse(tenantKey["empresa:".Length..], out var empresaId) && empresaId > 0)
                    imagenes = await _galerias.ObtenerPublicasAsync(empresaId, categorias.Select(c => c.Id).ToArray(), ct);
                return categorias.Select(categoria => new CategoriaCatalogoPublicoDto
                    {
                        Id = categoria.Id,
                        Slug = PublicSlug.Create(categoria.Nombre, categoria.Id),
                        Nombre = categoria.Nombre,
                        Descripcion = categoria.Descripcion,
                        Imagenes = imagenes.GetValueOrDefault(categoria.Id) ?? Array.Empty<string>(),
                        TotalProductos = null
                    })
                    .ToList();
            },
            cancellationToken);
    }

    private async Task<string?> ResolverTenantKeyAsync(CancellationToken cancellationToken)
    {
        if (_tenantKeyProvider is null)
            return null;

        return await _tenantKeyProvider.GetTenantKeyAsync(cancellationToken);
    }

    private async Task<T> CacheAsync<T>(
        string? tenantKey,
        string segment,
        string parameters,
        TimeSpan ttl,
        Func<CancellationToken, Task<T>> factory,
        CancellationToken cancellationToken)
    {
        if (_cache is null || string.IsNullOrWhiteSpace(tenantKey))
            return await factory(cancellationToken);

        return await _cache.GetOrCreateAsync(
            tenantKey,
            segment,
            parameters,
            ttl,
            factory,
            cancellationToken);
    }
}
