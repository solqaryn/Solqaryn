using System.Net;
using System.Text.Json;
using FluentValidation;
using Solqaryn.Application.Common;
using Solqaryn.Application.Exceptions;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace Solqaryn.API.Middleware;

public class ExceptionHandlingMiddleware
{
    private static readonly JsonSerializerOptions JsonOptions = new()
    {
        PropertyNamingPolicy = JsonNamingPolicy.CamelCase
    };

    private readonly RequestDelegate _next;
    private readonly ILogger<ExceptionHandlingMiddleware> _logger;

    public ExceptionHandlingMiddleware(RequestDelegate next, ILogger<ExceptionHandlingMiddleware> logger)
    {
        _next = next;
        _logger = logger;
    }

    public async Task InvokeAsync(HttpContext context)
    {
        try
        {
            await _next(context);
        }
        catch (OperationCanceledException) when (context.RequestAborted.IsCancellationRequested)
        {
            _logger.LogDebug(
                "Petición cancelada por el cliente. Referencia {Referencia}",
                context.TraceIdentifier);
        }
        catch (Exception ex) when (AuthFlowAuditMiddleware.GetOperation(context) is not null)
        {
            // Authentication failures may carry credentials, personal or foreign
            // tenant data. Never pass their exception objects/messages to logs or HTTP.
            var status = MapAuthExceptionStatus(ex);
            _logger.LogWarning("AUTH_FLOW_EXCEPTION {StatusCode}", (int)status);
            if (context.Response.HasStarted)
            {
                context.Abort();
                return;
            }
            await EscribirAsync(context, status, ApiResponse<object>.Fail(
                "No fue posible completar la solicitud de acceso. Verifica tus datos o intenta nuevamente."));
        }
        catch (ValidationException ex)
        {
            _logger.LogWarning(ex, "Error de validación");
            await EscribirAsync(
                context,
                HttpStatusCode.BadRequest,
                ApiResponse<object>.Fail("Error de validación.", ex.Errors.Select(e => e.ErrorMessage).ToList()));
        }
        catch (BusinessRuleException ex)
        {
            _logger.LogWarning(ex, "Regla de negocio violada");
            await EscribirAsync(context, HttpStatusCode.BadRequest, ApiResponse<object>.Fail(ex.Message));
        }
        catch (ArgumentException ex)
        {
            // Nunca enviar el texto arbitrario de la excepción al cliente ni al log:
            // puede incorporar identificadores de tenant, credenciales o datos privados.
            _logger.LogWarning(
                "Solicitud con argumento inválido. Tipo {ExceptionType}; Referencia {Referencia}",
                ex.GetType().Name,
                context.TraceIdentifier);
            await EscribirProblemaAsync(
                context,
                HttpStatusCode.BadRequest,
                "Solicitud inválida",
                "La solicitud contiene un parámetro inválido.");
        }
        catch (ForbiddenAccessException ex)
        {
            _logger.LogWarning(ex, "Acceso denegado por permisos");
            await EscribirAsync(context, HttpStatusCode.Forbidden, ApiResponse<object>.Fail(ex.Message));
        }
        catch (ResourceNotFoundException ex)
        {
            _logger.LogInformation(ex, "Recurso no encontrado");
            await EscribirProblemaAsync(context, HttpStatusCode.NotFound, "Recurso no encontrado", ex.Message);
        }
        catch (ConflictException ex)
        {
            _logger.LogWarning(ex, "Conflicto de operación");
            await EscribirProblemaAsync(context, HttpStatusCode.Conflict, "Conflicto de operación", ex.Message);
        }
        catch (UniqueConstraintViolationException ex)
        {
            _logger.LogWarning(ex, "Conflicto de unicidad {Constraint}", ex.ConstraintName);
            await EscribirProblemaAsync(context, HttpStatusCode.Conflict, "Conflicto de unicidad", ex.Message);
        }
        catch (DbUpdateConcurrencyException ex)
        {
            _logger.LogWarning(ex, "Conflicto de concurrencia optimista");
            await EscribirProblemaAsync(
                context,
                HttpStatusCode.Conflict,
                "Conflicto de concurrencia",
                "La información cambió desde la última lectura. Recarga e intenta nuevamente.");
        }
        catch (DbUpdateException ex)
        {
            var referencia = context.TraceIdentifier;
            var detalleTecnico = ex.InnerException?.Message ?? ex.Message;
            _logger.LogError(ex, "Error de persistencia. Referencia {Referencia}", referencia);

            if (detalleTecnico.Contains("Duplicate entry", StringComparison.OrdinalIgnoreCase) ||
                detalleTecnico.Contains("UNIQUE constraint", StringComparison.OrdinalIgnoreCase))
            {
                await EscribirAsync(
                    context,
                    HttpStatusCode.Conflict,
                    ApiResponse<object>.Fail($"Ya existe un registro con el mismo color, SKU o código de barras. Referencia: {referencia}."));
                return;
            }

            var estructuraDesactualizada =
                detalleTecnico.Contains("doesn't exist", StringComparison.OrdinalIgnoreCase) ||
                detalleTecnico.Contains("Unknown column", StringComparison.OrdinalIgnoreCase) ||
                detalleTecnico.Contains("no such table", StringComparison.OrdinalIgnoreCase);

            var mensaje = estructuraDesactualizada
                ? $"El entorno de datos se está actualizando. Reintenta en unos minutos. Referencia: {referencia}."
                : $"No fue posible guardar la información. Reintenta nuevamente. Referencia: {referencia}.";

            await EscribirAsync(context, HttpStatusCode.ServiceUnavailable, ApiResponse<object>.Fail(mensaje));
        }
        catch (Exception ex)
        {
            var referencia = context.TraceIdentifier;
            _logger.LogError(ex, "Error no controlado. Referencia {Referencia}", referencia);
            await EscribirAsync(
                context,
                HttpStatusCode.InternalServerError,
                ApiResponse<object>.Fail($"Ocurrió un error interno. Intenta nuevamente más tarde. Referencia: {referencia}."));
        }
    }

    internal static HttpStatusCode MapAuthExceptionStatus(Exception ex) => ex switch
    {
        ValidationException or BusinessRuleException or ArgumentException => HttpStatusCode.BadRequest,
        ForbiddenAccessException => HttpStatusCode.Forbidden,
        ResourceNotFoundException => HttpStatusCode.NotFound,
        ConflictException or UniqueConstraintViolationException or DbUpdateConcurrencyException => HttpStatusCode.Conflict,
        DbUpdateException => HttpStatusCode.ServiceUnavailable,
        _ => HttpStatusCode.InternalServerError
    };

    private static async Task EscribirProblemaAsync(
        HttpContext context,
        HttpStatusCode statusCode,
        string title,
        string detail)
    {
        var problem = new ProblemDetails
        {
            Status = (int)statusCode,
            Title = title,
            Detail = detail,
            Instance = context.Request.Path
        };
        problem.Extensions["traceId"] = context.TraceIdentifier;
        context.Response.ContentType = "application/problem+json";
        context.Response.StatusCode = (int)statusCode;
        await context.Response.WriteAsync(JsonSerializer.Serialize(problem, JsonOptions));
    }

    private static async Task EscribirAsync(HttpContext context, HttpStatusCode statusCode, ApiResponse<object> response)
    {
        context.Response.ContentType = "application/json";
        context.Response.StatusCode = (int)statusCode;
        await context.Response.WriteAsync(JsonSerializer.Serialize(response, JsonOptions));
    }
}