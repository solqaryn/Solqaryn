using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Solqaryn.API.Filters;
using Solqaryn.Application.Common;
using Solqaryn.Application.DTOs;
using Solqaryn.Application.Interfaces;
using Solqaryn.Domain.Enums;
using Solqaryn.Infrastructure.Persistence;

namespace Solqaryn.API.Controllers;

[ApiController]
[Authorize]
[Route("geografia")]
[ResponseCache(NoStore=true,Location=ResponseCacheLocation.None)]
public sealed class CatalogoDireccionesController(IDireccionCatalogoLectura catalogo,IDireccionGeograficaService geografia):ControllerBase
{
    [HttpGet("direcciones/{tipo}")]
    [RequiereMembresiaEmpresaLectura(ModuloSistema.Configuracion,ModuloSistema.Clientes,ModuloSistema.Proveedores,
        ModuloSistema.Sucursales,ModuloSistema.Facturacion,ModuloSistema.Compras,ModuloSistema.Ventas)]
    public Task<IActionResult> Empresa(string tipo,[FromQuery]int? paisId,[FromQuery]int? padreId,[FromQuery]int? divisionId,[FromQuery]int? localidadId,
        [FromQuery]string? buscar,[FromQuery]int pagina=1,[FromQuery]int tamano=25,CancellationToken ct=default)
        =>Consultar(tipo,paisId,padreId,divisionId,localidadId,buscar,pagina,tamano,ct);

    [HttpGet("plataforma/direcciones/{tipo}")]
    [RequierePermiso(ModuloSistema.ConfiguracionPlataforma,AccionPermiso.Ver,Plataforma=true)]
    public Task<IActionResult> Plataforma(string tipo,[FromQuery]int? paisId,[FromQuery]int? padreId,[FromQuery]int? divisionId,[FromQuery]int? localidadId,
        [FromQuery]string? buscar,[FromQuery]int pagina=1,[FromQuery]int tamano=25,CancellationToken ct=default)
        =>Consultar(tipo,paisId,padreId,divisionId,localidadId,buscar,pagina,tamano,ct);

    [AllowAnonymous]
    [HttpGet("/tienda/geografia/{tipo}")]
    [Microsoft.AspNetCore.RateLimiting.EnableRateLimiting("AuthLogin")]
    public Task<IActionResult> Publica(string tipo,[FromQuery]int? paisId,[FromQuery]int? padreId,[FromQuery]int? divisionId,[FromQuery]int? localidadId,
        [FromQuery]string? buscar,[FromQuery]int pagina=1,[FromQuery]int tamano=25,CancellationToken ct=default)
    {
        // El middleware de la dirección publicada establece ambos marcadores.
        // Ninguna cabecera aportada por un navegador puede autorizar otra empresa.
        if(User.Identity?.IsAuthenticated==true||
            !HttpContext.Items.TryGetValue(AppDbContext.PublicStoreRegistryTenantItemKey,out var registro)||
            registro is not int empresa||empresa<=0||
            !HttpContext.Items.TryGetValue(AppDbContext.PublicStoreTenantItemKey,out var actual)||!Equals(actual,empresa))
            return Task.FromResult<IActionResult>(NotFound());
        return Consultar(tipo,paisId,padreId,divisionId,localidadId,buscar,pagina,tamano,ct);
    }

    private async Task<IActionResult> Consultar(string tipo,int? paisId,int? padreId,int? divisionId,int? localidadId,string? buscar,int pagina,int tamano,CancellationToken ct)
    {
        if(tipo=="resumen"&&paisId is >0&&padreId is null&&buscar is null)
        {
            var r=await geografia.ResolverAsync(new(paisId.Value,divisionId,localidadId,null,null,null),ct);
            return Ok(ApiResponse<Solqaryn.Domain.ValueObjects.DireccionGeograficaSnapshot>.Ok(r));
        }
        if(localidadId is not null)return NotFound();
        switch(tipo)
        {
            case "paises" when paisId is null&&padreId is null&&divisionId is null:
                return Ok(ApiResponse<GeoPaginaDto<PaisDireccionDto>>.Ok(await catalogo.PaisesAsync(buscar,pagina,tamano,ct)));
            case "divisiones" when paisId is >0&&divisionId is null:
                return Ok(ApiResponse<GeoPaginaDto<DivisionDireccionDto>>.Ok(await catalogo.DivisionesAsync(paisId.Value,padreId,buscar,pagina,tamano,ct)));
            case "localidades" when paisId is >0&&divisionId is >0&&padreId is null:
                return Ok(ApiResponse<GeoPaginaDto<LocalidadDireccionDto>>.Ok(await catalogo.LocalidadesAsync(paisId.Value,divisionId.Value,buscar,pagina,tamano,ct)));
            default:
                return NotFound();
        }
    }
}
