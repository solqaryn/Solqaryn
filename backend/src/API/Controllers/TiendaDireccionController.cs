using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;
using Solqaryn.Application.Common;
using Solqaryn.Application.Services;
using Solqaryn.Application.DTOs;
using Solqaryn.Application.Interfaces;
using Solqaryn.Infrastructure.Persistence;

namespace Solqaryn.API.Controllers;

/// <summary>
/// Consulta pública de publicación. No modifica HttpContext ni concede acceso
/// a otros endpoints; las operaciones privadas nunca confían en esta respuesta.
/// </summary>
[ApiController]
[AllowAnonymous]
[EnableRateLimiting("AuthLogin")]
[Route("tiendas-publicadas")]
public sealed class TiendaDireccionController(TiendaDireccionResolver resolver, ITiendaBootstrapService bootstrap, AppDbContext db) : ControllerBase
{
    [HttpGet("resolver")]
    [ResponseCache(NoStore = true, Location = ResponseCacheLocation.None)]
    public async Task<IActionResult> Resolver(
        [FromQuery] string? modalidad, [FromQuery] string? direccion, CancellationToken ct)
    {
        var tipo = modalidad switch
        {
            "slug" => ModalidadDireccionTienda.Slug,
            "subdominio" => ModalidadDireccionTienda.Subdominio,
            "dominio" => ModalidadDireccionTienda.Dominio,
            _ => (ModalidadDireccionTienda?)null
        };
        if (!tipo.HasValue || Request.Query["modalidad"].Count != 1 || Request.Query["direccion"].Count != 1)
            return NotFound();

        var tienda = await resolver.ResolverAsync(tipo.Value, direccion, ct);
        if (tienda is null || db.CommercialReadEmpresaId.HasValue)
            return NotFound();

        // This marker is only read authority in AppDbContext. It is not one of
        // the markers used for writes, checkout or account/public logins.
        HttpContext.Items[AppDbContext.PublicStoreRegistryTenantItemKey] = tienda.EmpresaId;
        try
        {
            var portada = await bootstrap.ObtenerPublicacionAsync(tienda.EmpresaId, ct);
            return portada is null ? NotFound() :
                Ok(ApiResponse<TiendaDireccionPublica>.Ok(new(tienda.Slug, modalidad!, tienda.Ambito, portada)));
        }
        finally
        {
            HttpContext.Items.Remove(AppDbContext.PublicStoreRegistryTenantItemKey);
        }
    }

    public sealed record TiendaDireccionPublica(string Slug, string Modalidad, string Ambito, TiendaBootstrapDto Portada);
}
