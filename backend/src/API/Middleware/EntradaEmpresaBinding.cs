using System.Security.Claims;
using Microsoft.AspNetCore.Authorization;
using Solqaryn.API.Filters;
using Solqaryn.Domain.Enums;
using Solqaryn.Application.Interfaces;

namespace Solqaryn.API.Middleware;

[AttributeUsage(AttributeTargets.Method | AttributeTargets.Class)]
public sealed class PermiteSesionPlataformaAttribute : Attribute { }

/// <summary>A JWT issued from an enterprise address is never accepted for another tenant.</summary>
public static class EntradaEmpresaBinding
{
    public static async Task<bool> AplicarAsync(HttpContext context, IUsuarioScopeService scope)
    {
        var claims = context.User.FindAll("empresaEntrada").ToArray();
        if (context.User.Identity?.IsAuthenticated != true) return true;
        var ids=context.User.FindAll("id").ToArray();
        var versiones=context.User.FindAll("versionSesion").ToArray();
        if(ids.Length>0 && (ids.Length!=1 || versiones.Length!=1 || !int.TryParse(versiones[0].Value,out var version) || version<1 ||
            !await scope.VersionSesionVigenteAsync(version,context.RequestAborted)))
        {context.Items["SOLQARYN_SESSION_REVOKED"]=true;return false;}
        var plataforma = context.User.FindAll("sesionPlataforma").ToArray();
        var revision=context.User.FindAll("revisionPlataforma").ToArray();
        if(revision.Length>0 && (revision.Length!=1 || plataforma.Length!=0 || claims.Length!=1 || !Guid.TryParseExact(revision[0].Value,"N",out _))) return false;
        if (plataforma.Length > 0)
        {
            if (plataforma.Length != 1 || plataforma[0].Value != "true" || claims.Length != 0 || context.Request.Headers.ContainsKey("X-Empresa-Id")) return false;
            var metadata = context.GetEndpoint()?.Metadata;
            if (metadata?.GetMetadata<IAllowAnonymous>() is not null) return true;
            if (metadata?.GetMetadata<PermiteSesionPlataformaAttribute>() is null && metadata?.GetMetadata<RequierePermisoAttribute>()?.Plataforma != true) return false;
            return await scope.TieneAccesoPlataformaAsync(context.RequestAborted);
        }
        if (claims.Length == 0) return true;
        var requested = context.Request.Headers["X-Empresa-Id"];
        if (claims.Length != 1 || !int.TryParse(claims[0].Value, out var empresa) || empresa <= 0 ||
            (requested.Count > 0 && (requested.Count != 1 || requested[0] != empresa.ToString()))) return false;
        var current = await scope.ObtenerActualAsync(empresa, context.RequestAborted);
        if (current?.EmpresaId != empresa || current.RolId <= 0 || context.User.FindFirstValue("id") != current.UsuarioId.ToString() ||
            current.EsRevisionPlataforma!=(revision.Length==1)) return false;
        if(current.EsRevisionPlataforma)context.Items["SOLQARYN_AUTHORIZED_REVISION"]=true;
        // A previously issued administrator claim must never survive a role change.
        // Existing permission filters still verify grants independently in MySQL.
        if (context.User.Identity is not ClaimsIdentity identity) return false;
        foreach (var claim in identity.Claims.Where(c => c.Type is "rolId" or "rol" or "esAdministrador" || c.Type == identity.RoleClaimType).ToArray()) identity.RemoveClaim(claim);
        identity.AddClaims(new[] { new Claim("rolId",current.RolId.ToString()), new Claim("rol",current.RolNombre),
            new Claim("esAdministrador",current.EsAdministrador.ToString()), new Claim(identity.RoleClaimType,current.RolNombre) });
        context.Request.Headers["X-Empresa-Id"] = empresa.ToString();
        return true;
    }
}
