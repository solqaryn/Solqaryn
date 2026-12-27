using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;
using Solqaryn.API.Filters;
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
public sealed class TiendaDireccionController(TiendaDireccionResolver resolver, ITiendaBootstrapService bootstrap, AppDbContext db, ITiendaDirectorioLectura directorio, TimeProvider reloj) : ControllerBase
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
            if (portada is null) return NotFound();
            // El filtro visual se ejecuta después de retirar el permiso de lectura.
            // Preservar exclusivamente el resultado público ya resuelto, no permisos ERP.
            HttpContext.Items[typeof(R2PublicVisualContext)] = new R2PublicVisualContext(tienda.EmpresaId, tipo.Value, direccion!);
            return Ok(ApiResponse<TiendaDireccionPublica>.Ok(new(tienda.Slug, modalidad!, tienda.Ambito, portada, tienda.Principal, tienda.DominioPrincipal)));
        }
        finally
        {
            HttpContext.Items.Remove(AppDbContext.PublicStoreRegistryTenantItemKey);
        }
    }

    [HttpGet("entrada-privada")]
    [ResponseCache(NoStore=true,Location=ResponseCacheLocation.None)]
    public async Task<IActionResult> EntradaPrivada([FromQuery]string? modalidad,[FromQuery]string? direccion,CancellationToken ct)
    {
        var tipo=modalidad switch {"slug"=>ModalidadDireccionTienda.Slug,"subdominio"=>ModalidadDireccionTienda.Subdominio,"dominio"=>ModalidadDireccionTienda.Dominio,_=>(ModalidadDireccionTienda?)null};
        if(!tipo.HasValue||Request.Query.Keys.Any(k=>k!="modalidad"&&k!="direccion")||Request.Query["modalidad"].Count!=1||Request.Query["direccion"].Count!=1||db.CommercialReadEmpresaId.HasValue)return NotFound();
        return await resolver.ResolverPrivadaAsync(tipo.Value,direccion,ct) is null?NotFound():NoContent();
    }

    [HttpGet("directorio")]
    [ResponseCache(NoStore = true, Location = ResponseCacheLocation.None)]
    public async Task<IActionResult> Directorio([FromQuery] string? q, [FromQuery] int pagina=1, CancellationToken ct=default)
    {
        if(Request.Query.Keys.Any(k=>k!="q"&&k!="pagina") || Request.Query["q"].Count>1 || Request.Query["pagina"].Count>1 ||
            (q?.Length??0)>80 || q?.Any(char.IsControl)==true || pagina is <1 or >50 || db.CommercialReadEmpresaId.HasValue)
            return BadRequest();
        return Ok(ApiResponse<DirectorioPublicoPagina>.Ok(await directorio.BuscarAsync(q,pagina,reloj.GetUtcNow().UtcDateTime,ct)));
    }

    [HttpGet("direccion")]
    [ResponseCache(NoStore = true, Location = ResponseCacheLocation.None)]
    public async Task<IActionResult> Direccion([FromQuery]string? modalidad,[FromQuery]string? direccion,CancellationToken ct)
    {
        var tipo=modalidad switch {"slug"=>ModalidadDireccionTienda.Slug,"subdominio"=>ModalidadDireccionTienda.Subdominio,"dominio"=>ModalidadDireccionTienda.Dominio,_=>(ModalidadDireccionTienda?)null};
        if(!tipo.HasValue || Request.Query.Keys.Any(k=>k!="modalidad"&&k!="direccion") || Request.Query["modalidad"].Count!=1 || Request.Query["direccion"].Count!=1 || db.CommercialReadEmpresaId.HasValue)return NotFound();
        var t=await resolver.ResolverAsync(tipo.Value,direccion,ct);
        return t is null?NotFound():Ok(ApiResponse<EmpresaDirectorioPublica>.Ok(new(t.Slug,t.NombreComercial,t.Principal,t.DominioPrincipal)));
    }

    public sealed record TiendaDireccionPublica(string Slug, string Modalidad, string Ambito, TiendaBootstrapDto Portada, string Principal, string? DominioPrincipal);
}
