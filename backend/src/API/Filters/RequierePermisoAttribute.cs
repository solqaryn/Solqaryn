using Solqaryn.Application.Exceptions;
using Solqaryn.Application.Interfaces;
using Solqaryn.Domain.Enums;
using Microsoft.AspNetCore.Mvc.Filters;

namespace Solqaryn.API.Filters;

[AttributeUsage(AttributeTargets.Method | AttributeTargets.Class)]
public class RequierePermisoAttribute : Attribute, IAsyncActionFilter
{
    private readonly ModuloSistema _modulo;
    private readonly AccionPermiso _accion;

    public RequierePermisoAttribute(ModuloSistema modulo, AccionPermiso accion)
    {
        _modulo = modulo;
        _accion = accion;
    }

    // Opt-in: una ruta tenant-owned no puede utilizar el permiso de otra
    // membresía del mismo usuario. No modifica consumidores legacy del filtro.
    public bool VincularEmpresaRuta { get; set; }
    public bool Plataforma { get; set; }

    public async Task OnActionExecutionAsync(ActionExecutingContext context, ActionExecutionDelegate next)
    {
        if (Plataforma)
        {
            var scope = context.HttpContext.RequestServices.GetRequiredService<IUsuarioScopeService>();
            if (VincularEmpresaRuta || !await scope.TienePermisoPlataformaAsync(
                _modulo, _accion, context.HttpContext.RequestAborted))
                throw new ForbiddenAccessException("Se requiere autorización explícita de plataforma.");

            context.HttpContext.Items.Remove(TenantPermissionContext.AuthorizedEmpresaIdItemKey);
            context.HttpContext.Items["SOLQARYN_AUTHORIZED_PLATFORM"] = true;
            await next();
            return;
        }

        var empresaId = await TenantPermissionContext.RequireEmpresaIdAsync(context.HttpContext, context.HttpContext.RequestAborted);
        if (VincularEmpresaRuta &&
            (!context.RouteData.Values.TryGetValue("empresaId", out var valorRuta) ||
             !int.TryParse(valorRuta?.ToString(), out var empresaRuta) ||
             empresaRuta != empresaId))
        {
            throw new ForbiddenAccessException(
                "La empresa de la ruta no coincide con el contexto de autorización.");
        }

        var permisoService = context.HttpContext.RequestServices.GetRequiredService<IPermisoService>();
        await permisoService.VerificarPermisoAsync(empresaId, _modulo, _accion);
        TenantPermissionContext.MarkAuthorizedEmpresaId(context.HttpContext, empresaId);
        // Capture before the action reads or calculates amounts. GET consumers
        // that calculate resolve the same contract in their own service.
        if (!HttpMethods.IsGet(context.HttpContext.Request.Method)&&!HttpMethods.IsHead(context.HttpContext.Request.Method)&&
            context.HttpContext.RequestServices.GetService<IMonedaOperacionService>() is { } moneda)
            await moneda.ResolverOperacionAsync(context.HttpContext.RequestAborted);
        await next();
    }
}
