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

    public TiendaBootstrapService(
        IEmpresaConfiguracionService empresaConfiguracion,
        ITemaVisualService temaVisual,
        ICategoriaService categorias,
        ICatalogoPublicoService catalogo,
        IPublicStoreCache? cache = null,
        IPublicStoreTenantKeyProvider? tenantKeyProvider = null,
        ICategoriaGaleriaService? galerias = null,
        IEmpresaConfiguracionRepository? configuracionesTenant = null,
        IEmpresaRepository? empresas = null)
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

        var tema = await CacheAsync(
            tenantKey,
            PublicStoreCacheSegments.Theme,
            "bootstrap-theme:v1",
            PublicStoreCacheDurations.Theme,
            async ct => IdentidadVisualEmpresaCodec.CombinarTema(
                (await ObtenerIdentidadTenantAsync(tenantKey, ct))?.Tema, await _temaVisual.GetAsync()),
            cancellationToken);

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

        var identidad = IdentidadVisualEmpresaCodec.Leer(config?.IdentidadVisualJson);
        var categorias = await ObtenerCategoriasCoreAsync($"empresa:{empresaId}", cancellationToken);
        var destacados = await _catalogo.ObtenerDestacadosAsync(4, cancellationToken);
        return new TiendaBootstrapDto
        {
            Identidad = new()
            {
                NombreComercial = empresa.Nombre,
                LogoUrl = empresa.LogoUrl,
                Moneda = config?.Moneda ?? "HNL",
                WhatsApp = identidad?.WhatsApp,
                Facebook = identidad?.Facebook,
                Instagram = identidad?.Instagram
            },
            Tema = identidad?.Tema ?? new TemaVisualDto(),
            Categorias = categorias.Take(6).ToList(),
            Destacados = destacados
        };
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

        var identidadTenant = await ObtenerIdentidadTenantAsync(tenantKey, cancellationToken);

        return new TiendaIdentidadPublicaDto
        {
            NombreComercial = configuracion.NombreComercial,
            Eslogan = configuracion.Eslogan,
            Telefono = configuracion.Telefono,
            Correo = configuracion.Correo,
            WhatsApp = identidadTenant?.WhatsApp,
            Facebook = identidadTenant?.Facebook,
            Instagram = identidadTenant?.Instagram,
            LogoUrl = configuracion.LogoUrl,
            Moneda = configuracion.Moneda,
            EncabezadoActivo = configuracion.EncabezadoActivo,
            EncabezadoTexto = configuracion.EncabezadoTexto,
            PiePaginaActivo = configuracion.PiePaginaActivo,
            PiePaginaTexto = configuracion.PiePaginaTexto,
            Copyright = configuracion.Copyright,
            MostrarCopyright = configuracion.MostrarCopyright,
            UsarAnioAutomaticoCopyright = configuracion.UsarAnioAutomaticoCopyright
        };
    }

    private async Task<IdentidadVisualEmpresaDto?> ObtenerIdentidadTenantAsync(string? tenantKey, CancellationToken cancellationToken)
    {
        if (_configuracionesTenant is null || tenantKey is null ||
            !tenantKey.StartsWith("empresa:", StringComparison.Ordinal) ||
            !int.TryParse(tenantKey["empresa:".Length..], out var empresaId) || empresaId <= 0)
            return null;

        var config = await _configuracionesTenant.GetTenantAsync(empresaId, cancellationToken);
        return config?.EmpresaId == empresaId ? IdentidadVisualEmpresaCodec.Leer(config.IdentidadVisualJson) : null;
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
