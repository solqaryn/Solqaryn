using Solqaryn.Application.Exceptions;
using Solqaryn.Application.Security;
using Solqaryn.Domain.Security;
using Microsoft.AspNetCore.Http;

namespace Solqaryn.Application.Interfaces;

/// <summary>
/// Contexto de almacenamiento tenant-aware construido exclusivamente desde un
/// <see cref="ContextoTenantActual"/> ya verificado por el servidor.
///
/// Este contrato separa identidad/autorización del actor de la propiedad tenant
/// del recurso y evita que rutas, carpetas o EmpresaId enviados por el cliente se
/// utilicen como autoridad de almacenamiento.
/// </summary>
public sealed record StorageTenantContext
{
    private StorageTenantContext(int empresaId, int usuarioId)
    {
        EmpresaId = empresaId;
        UsuarioId = usuarioId;
    }

    public int EmpresaId { get; }

    /// <summary>
    /// Actor autenticado que originó la operación. Es metadato de autorización/
    /// auditoría y nunca sustituye <see cref="EmpresaId"/> como scope del recurso.
    /// </summary>
    public int UsuarioId { get; }

    /// <summary>
    /// Prefijo lógico canónico para persistencia tenant-owned. La capa de
    /// infraestructura puede anteponer además su prefijo de ambiente.
    /// </summary>
    public string TenantPrefix => $"empresas/{EmpresaId}";

    /// <summary>
    /// Construye el scope únicamente desde un contexto tenant previamente
    /// verificado. La ausencia de tenant falla cerrado.
    /// </summary>
    public static StorageTenantContext Desde(ContextoTenantActual? contexto)
    {
        if (contexto is null)
        {
            throw new InvalidOperationException(
                "Se requiere un contexto tenant verificado para operar almacenamiento tenant-owned.");
        }

        if (contexto.EmpresaId <= 0 || contexto.UsuarioId <= 0)
        {
            throw new InvalidOperationException(
                "El contexto tenant verificado contiene identificadores inválidos.");
        }

        return new StorageTenantContext(contexto.EmpresaId, contexto.UsuarioId);
    }

    /// <summary>
    /// Construye el scope de almacenamiento desde el resultado tenant-aware de
    /// <see cref="IUsuarioScopeService"/>. Ese resultado ya fue resuelto
    /// server-side contra una membresía UsuarioEmpresa activa; nunca se aceptan
    /// EmpresaId/UsuarioId suministrados directamente por el cliente.
    /// </summary>
    public static StorageTenantContext Desde(UsuarioTenantScopeActual? contexto)
    {
        if (contexto is null)
        {
            throw new InvalidOperationException(
                "Se requiere un contexto tenant verificado para operar almacenamiento tenant-owned.");
        }

        if (contexto.EmpresaId <= 0 || contexto.UsuarioId <= 0)
        {
            throw new InvalidOperationException(
                "El contexto tenant verificado contiene identificadores inválidos.");
        }

        return new StorageTenantContext(contexto.EmpresaId, contexto.UsuarioId);
    }

    /// <summary>
    /// Impide reutilizar este scope para un recurso de otra Empresa.
    /// </summary>
    public void ExigirEmpresa(int empresaId)
    {
        if (empresaId <= 0)
        {
            throw new ArgumentOutOfRangeException(
                nameof(empresaId),
                "El identificador de Empresa debe ser positivo.");
        }

        if (EmpresaId != empresaId)
        {
            throw new InvalidOperationException(
                "El recurso de almacenamiento no pertenece al contexto tenant verificado.");
        }
    }

    /// <summary>
    /// Devuelve un prefijo relativo seguro bajo empresas/{EmpresaId}. No acepta
    /// segmentos vacíos ni con traversal.
    /// </summary>
    public string ConstruirPrefijo(string segmento)
    {
        if (string.IsNullOrWhiteSpace(segmento))
        {
            throw new ArgumentException("El segmento de almacenamiento es obligatorio.", nameof(segmento));
        }

        var normalizado = segmento.Trim().Trim('/');
        if (normalizado.Length == 0 ||
            normalizado.Contains("..", StringComparison.Ordinal) ||
            normalizado.Contains('\\'))
        {
            throw new ArgumentException(
                "El segmento de almacenamiento no puede escapar del scope tenant.",
                nameof(segmento));
        }

        return $"{TenantPrefix}/{normalizado}";
    }
}

/// <summary>
/// Resuelve el tenant de storage desde el header de contexto de la petición y lo
/// confirma server-side contra UsuarioEmpresa. El EmpresaId enviado por el cliente
/// sólo identifica el tenant solicitado: nunca se convierte en autoridad hasta que
/// <see cref="IUsuarioScopeService"/> confirma una membresía activa del usuario.
/// </summary>
public static class StorageTenantContextResolver
{
    public const string EmpresaHeader = "X-Empresa-Id";

    public static async Task<StorageTenantContext> ResolverRequeridoAsync(
        IHttpContextAccessor? httpContextAccessor,
        IUsuarioScopeService? usuarioScopeService,
        CancellationToken cancellationToken = default)
    {
        var httpContext = httpContextAccessor?.HttpContext;
        if (httpContext is null || usuarioScopeService is null)
        {
            throw new ForbiddenAccessException(
                "La operación de almacenamiento requiere un contexto tenant verificado por el servidor.");
        }

        cancellationToken.ThrowIfCancellationRequested();
        var principal = httpContext.User;
        var selector = httpContext.Request.Headers[EmpresaHeader];
        if (selector.Count != 1 || !int.TryParse(selector[0], out var empresaId) || empresaId <= 0)
        {
            throw new ForbiddenAccessException(
                "La operación de almacenamiento requiere un EmpresaId de contexto válido.");
        }

        // Si RequierePermiso ya autorizó una empresa, una segunda membresía
        // válida no permite reutilizar el endpoint ni el almacenamiento de otra.
        // X-Empresa-Id selecciona; VerifiedCommercialTenant es la autoridad.
        var empresaRbac = VerifiedCommercialTenant.Resolve(httpContext);
        if (empresaRbac is > 0 && empresaRbac.Value != empresaId)
        {
            throw new ForbiddenAccessException(
                "La empresa solicitada no coincide con la autorización de la operación.");
        }

        var scope = await usuarioScopeService.ObtenerActualAsync(empresaId, cancellationToken);
        cancellationToken.ThrowIfCancellationRequested();

        // La autorización obtenida durante el await solo corresponde a la
        // petición, actor y selección originales. No reutilizarla si cambian.
        var selectorActual = httpContext.Request.Headers[EmpresaHeader];
        if (!ReferenceEquals(httpContextAccessor?.HttpContext, httpContext) ||
            !ReferenceEquals(httpContext.User, principal) ||
            selectorActual.Count != 1 ||
            !int.TryParse(selectorActual[0], out var empresaActual) ||
            empresaActual != empresaId ||
            VerifiedCommercialTenant.Resolve(httpContext) != empresaRbac)
        {
            throw new ForbiddenAccessException(
                "El contexto tenant cambió durante la verificación de almacenamiento.");
        }

        if (scope is null || scope.EmpresaId != empresaId)
        {
            throw new ForbiddenAccessException(
                "El usuario autenticado no tiene una membresía activa en la empresa solicitada.");
        }

        return DesdeScope(scope);
    }

    private static StorageTenantContext DesdeScope(UsuarioTenantScopeActual scope) =>
        StorageTenantContext.Desde(scope);
}
