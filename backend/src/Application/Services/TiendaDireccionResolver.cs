using Solqaryn.Application.Exceptions;
using System.Globalization;
using System.Security.Cryptography;
using System.Text;

namespace Solqaryn.Application.Services;

public enum ModalidadDireccionTienda { Slug, Subdominio, Dominio }

public sealed record DireccionTiendaResuelta(int EmpresaId, string Slug, ModalidadDireccionTienda Modalidad,
    string NombreComercial = "", string Principal = "slug", string? DominioPrincipal = null)
{
    // Partition identifier, not an access token. A mutable address cannot serve
    // as browser storage identity; the server always resolves the actual tenant.
    public string Ambito => Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes(
        "solqaryn-public-scope-v1:" + EmpresaId.ToString(CultureInfo.InvariantCulture)))).ToLowerInvariant();
}

public sealed record EmpresaDirectorioPublica(string Slug, string NombreComercial, string Principal, string? DominioPrincipal);
public sealed record DirectorioPublicoPagina(IReadOnlyList<EmpresaDirectorioPublica> Empresas, bool HayMas);
public interface ITiendaDirectorioLectura
{
    Task<DirectorioPublicoPagina> BuscarAsync(string? consulta, int pagina, DateTime ahoraUtc, CancellationToken ct);
}

public interface ITiendaDireccionLectura
{
    Task<DireccionTiendaResuelta?> BuscarPublicadaAsync(
        ModalidadDireccionTienda modalidad, string clave, DateTime ahoraUtc, CancellationToken ct);
    Task<DireccionTiendaResuelta?> BuscarPrivadaAsync(ModalidadDireccionTienda modalidad,string clave,DateTime ahoraUtc,CancellationToken ct) => Task.FromResult<DireccionTiendaResuelta?>(null);
}

/// <summary>
/// Resuelve solo direcciones remitidas por la frontera HTTP del entorno verificada.
/// No recibe un ID de empresa ni consulta la configuración pública heredada.
/// </summary>
public sealed class TiendaDireccionResolver(ITiendaDireccionLectura lectura, TimeProvider reloj)
{
    public Task<DireccionTiendaResuelta?> ResolverAsync(ModalidadDireccionTienda modalidad,string? clave,CancellationToken ct) => ResolverInternoAsync(modalidad,clave,false,ct);
    public Task<DireccionTiendaResuelta?> ResolverPrivadaAsync(ModalidadDireccionTienda modalidad,string? clave,CancellationToken ct) => ResolverInternoAsync(modalidad,clave,true,ct);
    private Task<DireccionTiendaResuelta?> ResolverInternoAsync(ModalidadDireccionTienda modalidad,string? clave,bool privada,CancellationToken ct)
    {
        if (string.IsNullOrEmpty(clave) || clave.Length > 253)
            return Task.FromResult<DireccionTiendaResuelta?>(null);

        string? normalizada;
        try
        {
            normalizada = modalidad switch
            {
                ModalidadDireccionTienda.Slug or ModalidadDireccionTienda.Subdominio =>
                    TiendaPublicacionService.NormalizarSlug(clave),
                ModalidadDireccionTienda.Dominio => TiendaPublicacionService.NormalizarDominio(clave),
                _ => null
            };
        }
        catch (BusinessRuleException)
        {
            return Task.FromResult<DireccionTiendaResuelta?>(null);
        }

        // La entrada ya debe venir canónica del borde. No aceptamos formas
        // ambiguas que el propio host/plataforma nunca debería generar.
        return normalizada is not null && string.Equals(normalizada, clave, StringComparison.Ordinal)
            ? (privada ? lectura.BuscarPrivadaAsync(modalidad,normalizada,reloj.GetUtcNow().UtcDateTime,ct) : lectura.BuscarPublicadaAsync(modalidad, normalizada, reloj.GetUtcNow().UtcDateTime, ct))
            : Task.FromResult<DireccionTiendaResuelta?>(null);
    }
}
