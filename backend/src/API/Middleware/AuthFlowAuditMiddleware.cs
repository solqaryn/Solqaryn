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
    private static readonly object ResolutionDecisionKey = new();

    // Only fixed, server-generated decision codes are retained; never the DTO.
    public static void RecordTenantResolutionDecision(HttpContext context, string code)
    {
        if (GetOperation(context) != "TENANT_RESOLUTION") return;
        context.Items[ResolutionDecisionKey] = code switch
        {
            "CLIENT_OR_MISSING_AUTHORITY_DENIED" or "INVALID_SELECTED_TENANT" or
            "EXPLICIT_SWITCH_TARGET_REQUIRED" or "CURRENT_AUTHORITY_STORE_UNAVAILABLE" or
            "AUTHENTICATED_CURRENT_MEMBERSHIPS_REQUIRED" or "MEMBERSHIP_SNAPSHOT_CAPACITY_INVALID" or
            "CROSS_ACTOR_MEMBERSHIP_SNAPSHOT_DENIED" or "AMBIGUOUS_OR_INVALID_ACTIVE_MEMBERSHIP" or
            "MEMBERSHIP_SNAPSHOT_COUNT_MISMATCH" or "STALE_OR_REVOKED_SESSION_DENIED" or
            "ACTIVE_SESSION_REQUIRED_TO_SWITCH" or "GLOBAL_CONSOLE_AUTHENTICATED_ADAPTER_REQUIRED" or
            "NO_AUTHORIZED_ENTERPRISE" or "FOREIGN_OR_REVOKED_TENANT_DENIED" or
            "EXPLICIT_SWITCH_REQUIRED" or "SWITCH_REISSUE_REQUIRED" or
            "CURRENT_SESSION_BACKEND_CHECK_REQUIRED" or "CHOICE_REISSUE_REQUIRED" or
            "ONE_TENANT_REISSUE_REQUIRED" or "PREFERENCE_REISSUE_REQUIRED" or
            "SELECT_VERIFIED_TENANT" => code,
            _ => "RESOLUTION_UNCLASSIFIED"
        };
    }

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
            var outcome = operation == "TENANT_RESOLUTION" && status is >= 200 and < 300
                ? context.Items[ResolutionDecisionKey] as string ?? "RESOLUTION_UNCLASSIFIED"
                : OutcomeForStatus(status);
            Emit(operation, outcome, correlation, status);
        }
        catch (OperationCanceledException) when (context.RequestAborted.IsCancellationRequested)
        {
            Emit(operation, "CANCELLED", correlation, 0);
            throw;
        }
        catch (Exception ex)
        {
            // Match the sanitized outer handler, not an incomplete response.
            var status = context.Response.HasStarted ? 0 :
                (int)ExceptionHandlingMiddleware.MapAuthExceptionStatus(ex);
            Emit(operation, status == 0 ? "FAILED" : OutcomeForStatus(status), correlation, status);
            throw;
        }
    }

    private static string OutcomeForStatus(int status) => status switch
    {
        >= 200 and < 300 => "SUCCESS",
        >= 400 and < 500 => "REJECTED",
        >= 500 => "FAILED",
        _ => "OTHER"
    };

    private void Emit(string operation, string outcome, string correlation, int status)
        => logger.LogInformation("AUTH_FLOW {Operation} {Outcome} {Correlation} {Status}",
            operation, outcome, correlation, status);
}
