using Solqaryn.Application.Exceptions;

namespace Solqaryn.Application.Services;

public enum ModalidadDireccionTienda { Slug, Subdominio, Dominio }

public sealed record DireccionTiendaResuelta(int EmpresaId, string Slug, ModalidadDireccionTienda Modalidad);

public interface ITiendaDireccionLectura
{
    Task<DireccionTiendaResuelta?> BuscarPublicadaAsync(
        ModalidadDireccionTienda modalidad, string clave, DateTime ahoraUtc, CancellationToken ct);
}

/// <summary>
/// Resuelve solo direcciones remitidas por la frontera HTTP del entorno verificada.
/// No recibe un ID de empresa ni consulta la configuración pública heredada.
/// </summary>
public sealed class TiendaDireccionResolver(ITiendaDireccionLectura lectura, TimeProvider reloj)
{
    public Task<DireccionTiendaResuelta?> ResolverAsync(
        ModalidadDireccionTienda modalidad, string? clave, CancellationToken ct)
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
            ? lectura.BuscarPublicadaAsync(modalidad, normalizada, reloj.GetUtcNow().UtcDateTime, ct)
            : Task.FromResult<DireccionTiendaResuelta?>(null);
    }
}
