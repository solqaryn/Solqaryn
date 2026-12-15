using System.Collections.Concurrent;
using System.Reflection;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc.Controllers;
using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Logging.Abstractions;
using Solqaryn.API.Controllers;
using Solqaryn.API.Middleware;
using Solqaryn.Application.Exceptions;
using Xunit;

namespace Solqaryn.Tests.API;

internal sealed class AuthFlowAuditCapture : ILogger<AuthFlowAuditMiddleware>
{
    internal sealed record Entry(string Operation, string Outcome, string Correlation, int Status);
    internal ConcurrentQueue<Entry> Events { get; } = new();
    public IDisposable? BeginScope<TState>(TState state) where TState : notnull => null;
    public bool IsEnabled(LogLevel logLevel) => true;
    public void Log<TState>(LogLevel logLevel, EventId eventId, TState state,
        Exception? exception, Func<TState, Exception?, string> formatter)
    {
        Assert.Null(exception);
        var fields = Assert.IsAssignableFrom<IEnumerable<KeyValuePair<string, object?>>>(state)
            .ToDictionary(pair => pair.Key, pair => pair.Value);
        Assert.Equal(new[] { "Correlation", "Operation", "Outcome", "Status", "{OriginalFormat}" },
            fields.Keys.OrderBy(x => x, StringComparer.Ordinal).ToArray());
        Events.Enqueue(new Entry(
            Assert.IsType<string>(fields["Operation"]), Assert.IsType<string>(fields["Outcome"]),
            Assert.IsType<string>(fields["Correlation"]), Assert.IsType<int>(fields["Status"])));
    }
}

public sealed class C0301M0306AuthFlowAuditTests
{
    private static DefaultHttpContext Context(Type controller, string method)
    {
        var context = new DefaultHttpContext();
        context.Request.Headers["X-Correlation-ID"] = "sensitive-client-marker";
        context.Request.Headers.Authorization = "Bearer sensitive-client-marker";
        context.Request.Headers["X-Empresa-Id"] = "foreign-tenant-marker";
        context.SetEndpoint(new Endpoint(_ => Task.CompletedTask,
            new EndpointMetadataCollection(new ControllerActionDescriptor
            {
                ControllerTypeInfo = controller.GetTypeInfo(),
                MethodInfo = controller.GetMethod(method)!
            }), "sensitive-client-marker"));
        return context;
    }

    [Theory]
    [InlineData(typeof(AuthController), nameof(AuthController.Login), 200, "LOGIN", "SUCCESS")]
    [InlineData(typeof(AuthController), nameof(AuthController.Login), 401, "LOGIN", "REJECTED")]
    [InlineData(typeof(AuthController), nameof(AuthController.Login), 429, "LOGIN", "REJECTED")]
    [InlineData(typeof(AuthController), nameof(AuthController.Renovar), 401, "REFRESH", "REJECTED")]
    [InlineData(typeof(TenantContextController), nameof(TenantContextController.ResolverLoginSoloDev), 200, "TENANT_RESOLUTION", "RESOLUTION_UNCLASSIFIED")]
    [InlineData(typeof(TenantContextController), nameof(TenantContextController.ResolverLoginSoloDev), 404, "TENANT_RESOLUTION", "REJECTED")]
    [InlineData(typeof(TenantSessionController), nameof(TenantSessionController.Emitir), 403, "CONTEXT_ISSUE", "REJECTED")]
    [InlineData(typeof(TenantSessionController), nameof(TenantSessionController.Emitir), 503, "CONTEXT_ISSUE", "FAILED")]
    public async Task FixedEventsUseServerCorrelation(Type controller, string method, int status,
        string operation, string outcome)
    {
        var context = Context(controller, method);
        var capture = new AuthFlowAuditCapture();
        var audit = new AuthFlowAuditMiddleware(http =>
        {
            http.Response.StatusCode = status;
            return Task.CompletedTask;
        }, capture);
        await new CorrelationIdMiddleware(audit.InvokeAsync,
            NullLogger<CorrelationIdMiddleware>.Instance).InvokeAsync(context);

        var events = capture.Events.ToArray();
        Assert.Equal(2, events.Length);
        Assert.Equal("ATTEMPT", events[0].Outcome);
        Assert.Equal(0, events[0].Status);
        Assert.Equal(operation, events[0].Operation);
        Assert.Equal(new AuthFlowAuditCapture.Entry(operation, outcome, events[0].Correlation, status), events[1]);
        Assert.True(Guid.TryParseExact(events[0].Correlation, "N", out _));
        Assert.Equal(events[0].Correlation, context.Response.Headers["X-Correlation-ID"].ToString());
        Assert.DoesNotContain("sensitive-client-marker", string.Join("|", events.Select(x => x.ToString())));
        Assert.DoesNotContain("foreign-tenant-marker", string.Join("|", events.Select(x => x.ToString())));
        Assert.Equal(status, context.Response.StatusCode);
    }

    [Theory]
    [InlineData(false, 400)]
    [InlineData(true, 403)]
    public async Task ExceptionIsNotLoggedOrReturnedAndIsNotSuccess(bool forbidden, int status)
    {
        var context = Context(typeof(AuthController), nameof(AuthController.Login));
        using var body = new MemoryStream();
        context.Response.Body = body;
        var capture = new AuthFlowAuditCapture();
        var audit = new AuthFlowAuditMiddleware(_ => throw (forbidden
            ? (Exception)new ForbiddenAccessException("sensitive-client-marker")
            : new BusinessRuleException("sensitive-client-marker")), capture);
        var handler = new ExceptionHandlingMiddleware(audit.InvokeAsync, NullLogger<ExceptionHandlingMiddleware>.Instance);
        await new CorrelationIdMiddleware(handler.InvokeAsync,
            NullLogger<CorrelationIdMiddleware>.Instance).InvokeAsync(context);
        Assert.Equal(status, context.Response.StatusCode);
        Assert.DoesNotContain("sensitive-client-marker", System.Text.Encoding.UTF8.GetString(body.ToArray()));
        Assert.Equal(new[] { "ATTEMPT", "REJECTED" }, capture.Events.Select(x => x.Outcome).ToArray());
        Assert.Equal(status, capture.Events.Last().Status);
    }

    [Theory]
    [InlineData("ONE_TENANT_REISSUE_REQUIRED", "ONE_TENANT_REISSUE_REQUIRED")]
    [InlineData("SELECT_VERIFIED_TENANT", "SELECT_VERIFIED_TENANT")]
    [InlineData("NO_AUTHORIZED_ENTERPRISE", "NO_AUTHORIZED_ENTERPRISE")]
    [InlineData("CURRENT_AUTHORITY_STORE_UNAVAILABLE", "CURRENT_AUTHORITY_STORE_UNAVAILABLE")]
    [InlineData("sensitive-client-marker", "RESOLUTION_UNCLASSIFIED")]
    public async Task ResolutionUsesOnlyFixedDecisionCodes(string code, string outcome)
    {
        var context = Context(typeof(TenantContextController), nameof(TenantContextController.ResolverLoginSoloDev));
        var capture = new AuthFlowAuditCapture();
        var audit = new AuthFlowAuditMiddleware(http =>
        {
            AuthFlowAuditMiddleware.RecordTenantResolutionDecision(http, code);
            http.Response.StatusCode = 200;
            return Task.CompletedTask;
        }, capture);
        await new CorrelationIdMiddleware(audit.InvokeAsync,
            NullLogger<CorrelationIdMiddleware>.Instance).InvokeAsync(context);
        var events = capture.Events.ToArray();
        Assert.Equal(2, events.Length);
        Assert.Equal(new AuthFlowAuditCapture.Entry("TENANT_RESOLUTION", outcome, events[0].Correlation, 200), events[1]);
        Assert.DoesNotContain("sensitive-client-marker", string.Join("|", events.Select(x => x.ToString())));
    }

    [Fact]
    public async Task NonAuthRouteRetainsExistingCorrelationAndHasNoAuthEvent()
    {
        var context = new DefaultHttpContext();
        context.Request.Headers["X-Correlation-ID"] = "ordinary-request";
        var capture = new AuthFlowAuditCapture();
        var audit = new AuthFlowAuditMiddleware(_ => Task.CompletedTask, capture);
        await new CorrelationIdMiddleware(audit.InvokeAsync,
            NullLogger<CorrelationIdMiddleware>.Instance).InvokeAsync(context);
        Assert.Empty(capture.Events);
        Assert.Equal("ordinary-request", context.Response.Headers["X-Correlation-ID"].ToString());
    }
}
