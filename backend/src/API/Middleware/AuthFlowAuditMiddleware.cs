using Microsoft.AspNetCore.Mvc.Controllers;
using Solqaryn.API.Controllers;

namespace Solqaryn.API.Middleware;

/// <summary>
/// Fixed structured authentication/context outcomes, never a grant or a source
/// of tenant authority. Mounted after routing and before authentication/rate
/// limiting. Existing durable login audit is preserved; this is operational
/// telemetry, not an assertion of durable retention by a log provider.
/// </summary>
public sealed class AuthFlowAuditMiddleware(RequestDelegate next, ILogger<AuthFlowAuditMiddleware> logger)
{
    public static string? GetOperation(HttpContext context)
    {
        var action = context.GetEndpoint()?.Metadata.GetMetadata<ControllerActionDescriptor>();
        if (action is null) return null;
        var type = action.ControllerTypeInfo.AsType();
        var method = action.MethodInfo.Name;
        if (type == typeof(AuthController))
            return method switch
            {
                nameof(AuthController.Login) => "LOGIN",
                nameof(AuthController.Renovar) => "REFRESH",
                _ => null
            };
        if (type == typeof(TenantContextController))
            return method switch
            {
                nameof(TenantContextController.ListarEmpresas) => "TENANT_LIST",
                nameof(TenantContextController.ResolverLoginSoloDev) => "TENANT_RESOLUTION",
                nameof(TenantContextController.Obtener) => "TENANT_VALIDATE",
                _ => null
            };
        if (type == typeof(TenantSessionController))
            return method switch
            {
                nameof(TenantSessionController.ListarSucursales) => "BRANCH_LIST",
                nameof(TenantSessionController.Emitir) => "CONTEXT_ISSUE",
                nameof(TenantSessionController.Obtener) => "CONTEXT_VALIDATE",
                nameof(TenantSessionController.ObtenerPermisos) => "CONTEXT_PERMISSIONS",
                nameof(TenantSessionController.ObtenerSucursal) => "CONTEXT_BRANCH",
                _ => null
            };
        return null;
    }

    public async Task InvokeAsync(HttpContext context)
    {
        var operation = GetOperation(context);
        if (operation is null)
        {
            await next(context);
            return;
        }

        // The production correlation middleware generates this ID server-side
        // for these exact MVC endpoints. No body, claim, header, URL, username,
        // tenant, branch, token, or exception is accepted into the event.
        var correlation = context.Items[CorrelationIdMiddleware.ItemKey] is string value &&
            Guid.TryParseExact(value, "N", out _) ? value : Guid.NewGuid().ToString("N");
        Emit(operation, "ATTEMPT", correlation, 0);
        try
        {
            await next(context);
            var status = context.Response.StatusCode;
            var outcome = status switch
            {
                >= 200 and < 300 => "SUCCESS",
                >= 400 and < 500 => "REJECTED",
                >= 500 => "FAILED",
                _ => "OTHER"
            };
            Emit(operation, outcome, correlation, status);
        }
        catch (OperationCanceledException) when (context.RequestAborted.IsCancellationRequested)
        {
            Emit(operation, "CANCELLED", correlation, 0);
            throw;
        }
        catch
        {
            // The outer exception handler returns a sanitized error. Never
            // log the exception payload or mislabel an incomplete response 200.
            Emit(operation, "FAILED", correlation, 0);
            throw;
        }
    }

    private void Emit(string operation, string outcome, string correlation, int status)
        => logger.LogInformation("AUTH_FLOW {Operation} {Outcome} {Correlation} {Status}",
            operation, outcome, correlation, status);
}
