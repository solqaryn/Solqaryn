using Solqaryn.Application.Common;
using Solqaryn.Application.Exceptions;
using Solqaryn.Application.Interfaces;
using Solqaryn.Domain.Entities;
using Solqaryn.Domain.Enums;
using Solqaryn.Infrastructure.Persistence;
using Microsoft.AspNetCore.Http;
using Microsoft.EntityFrameworkCore;

namespace Solqaryn.Infrastructure.Repositories;

public class FacturaCompartirRepository : IFacturaCompartirRepository
{
    private readonly AppDbContext _context;
    private readonly IHttpContextAccessor? _httpContextAccessor;

    public FacturaCompartirRepository(
        AppDbContext context,
        IHttpContextAccessor? httpContextAccessor = null)
    {
        _context = context;
        _httpContextAccessor = httpContextAccessor;
    }

    public async Task<EnlacePublicoFactura?> GetPorTokenHashAsync(string tokenHash)
    {
        var enlace = await _context.EnlacesPublicosFactura
            .FirstOrDefaultAsync(e => e.Token == tokenHash);

        // La marca vive exclusivamente durante esta solicitud. El servicio aún
        // valida expiración, revocación y límite de accesos antes de solicitar el
        // PDF; nunca se almacena el token completo.
        if (enlace is not null && _httpContextAccessor?.HttpContext is { } httpContext)
            httpContext.Items[PublicInvoiceAccessContext.FacturaIdKey] = enlace.FacturaId;

        return enlace;
    }

    public async Task<int> ExpirarVigentesAsync(int facturaId, DateTime fechaExpiracion)
    {
        var enlaces = await _context.EnlacesPublicosFactura
            .Where(e => e.FacturaId == facturaId && e.FechaExpiracion > fechaExpiracion)
            .ToListAsync();

        foreach (var enlace in enlaces)
            enlace.FechaExpiracion = fechaExpiracion;

        return enlaces.Count;
    }

    public async Task AddEnlaceAsync(EnlacePublicoFactura enlace) =>
        await _context.EnlacesPublicosFactura.AddAsync(enlace);

    public void UpdateEnlace(EnlacePublicoFactura enlace) =>
        _context.EnlacesPublicosFactura.Update(enlace);

    public async Task AddHistorialAsync(HistorialEnvioFactura historial) =>
        await _context.HistorialEnviosFactura.AddAsync(historial);

    public async Task<List<HistorialEnvioFactura>> GetHistorialAsync(int facturaId) =>
        await _context.HistorialEnviosFactura
            .Where(h => h.FacturaId == facturaId)
            .OrderByDescending(h => h.Fecha)
            .ToListAsync();

    public async Task SaveChangesAsync() =>
        await _context.SaveChangesAsync();

    public async Task<ReservaCorreoFactura> ReservarCorreoAsync(int facturaId, string clave,
        string huellaSolicitud, CancellationToken cancellationToken = default)
    {
        var empresa = await ExigirFacturaEmpresaAsync(facturaId, cancellationToken);
        var agregado = facturaId.ToString(System.Globalization.CultureInfo.InvariantCulture);
        var payload = System.Text.Json.JsonSerializer.Serialize(new { huella = huellaSolicitud });
        var mensajes = _context.MensajesOutbox;
        var existente = await mensajes.AsNoTracking().SingleOrDefaultAsync(x =>
            x.EmpresaId == empresa && x.ClaveIdempotencia == clave, cancellationToken);
        if (existente is null)
        {
            // Crear y reclamar con una sola escritura. No hay destinatario, PDF
            // ni credencial. La unicidad tenant/clave arbitra procesos paralelos.
            var nuevo = MensajeOutbox.Crear(empresa, ReservaCorreoFactura.TipoEvento,
                payload, clave, "Factura", agregado);
            nuevo.MarcarProcesando(DateTime.UtcNow);
            try
            {
                await mensajes.AddAsync(nuevo, cancellationToken);
                await _context.SaveChangesAsync(cancellationToken);
                return new(nuevo.Id, nuevo.Intentos, true, "RESERVADO");
            }
            catch (DbUpdateException)
            {
                _context.Entry(nuevo).State = EntityState.Detached;
                existente = await mensajes.AsNoTracking().SingleOrDefaultAsync(x =>
                    x.EmpresaId == empresa && x.ClaveIdempotencia == clave, cancellationToken);
                if (existente is null) throw;
            }
        }

        if (existente.TipoEvento != ReservaCorreoFactura.TipoEvento || existente.IdAgregado != agregado ||
            existente.PayloadJson != payload)
            return new(0, 0, false, "CLAVE_REUTILIZADA");

        if (existente.Estado == EstadoMensajeOutbox.Entregado)
            return new(existente.Id, existente.Intentos, false, "ENVIADO", existente.CorrelationId);
        if (existente.Estado == EstadoMensajeOutbox.DeadLetter)
            return new(existente.Id, existente.Intentos, false, existente.UltimoError ?? "SMTP_ERROR",
                existente.CorrelationId);
        if (existente.Estado != EstadoMensajeOutbox.Fallido)
            return new(existente.Id, existente.Intentos, false, "SMTP_ESTADO_INCIERTO", existente.CorrelationId);

        // Reintento solo tras rechazo explícito/pre-envío conocido y después de
        // su ventana. Una caída mientras Procesando jamás se reclama a ciegas.
        var ahora = DateTime.UtcNow;
        if (existente.DisponibleDesdeUtc > ahora)
            return new(existente.Id, existente.Intentos, false, "SMTP_TEMPORAL", existente.CorrelationId);
        var cambiados = await mensajes.Where(x => x.Id == existente.Id && x.EmpresaId == empresa &&
            x.TipoEvento == ReservaCorreoFactura.TipoEvento && x.IdAgregado == agregado &&
            x.Estado == EstadoMensajeOutbox.Fallido && x.Intentos == existente.Intentos &&
            x.DisponibleDesdeUtc <= ahora && x.ProcesandoDesdeUtc == null)
            .ExecuteUpdateAsync(t => t.SetProperty(x => x.Estado, EstadoMensajeOutbox.Procesando)
                .SetProperty(x => x.Intentos, x => x.Intentos + 1)
                .SetProperty(x => x.ProcesandoDesdeUtc, ahora)
                .SetProperty(x => x.UltimoIntentoEnUtc, ahora)
                .SetProperty(x => x.UltimoError, (string?)null)
                .SetProperty(x => x.FechaActualizacion, ahora), cancellationToken);
        return cambiados == 1
            ? new(existente.Id, existente.Intentos + 1, true, "RESERVADO")
            : new(existente.Id, existente.Intentos, false, "SMTP_ESTADO_INCIERTO");
    }

    public async Task<bool> FinalizarCorreoAsync(int facturaId, int reservaId, int intento, string codigo,
        bool aceptado, bool reintentar, string? mensajeId, CancellationToken cancellationToken = default)
    {
        var empresa = await ExigirFacturaEmpresaAsync(facturaId, cancellationToken);
        var agregado = facturaId.ToString(System.Globalization.CultureInfo.InvariantCulture);
        var ahora = DateTime.UtcNow;
        // No aceptar IDs arbitrarios del transporte; solo el correlativo local.
        var idSeguro = mensajeId is not null && mensajeId.StartsWith("solqaryn-", StringComparison.Ordinal) &&
            Guid.TryParseExact(mensajeId["solqaryn-".Length..], "N", out _) ? mensajeId : null;
        var admiteRetry = reintentar && !aceptado && intento < 3 &&
            codigo is "SMTP_TEMPORAL" or "SMTP_TIMEOUT" or "SMTP_CONEXION";
        var estado = aceptado ? EstadoMensajeOutbox.Entregado :
            admiteRetry ? EstadoMensajeOutbox.Fallido : EstadoMensajeOutbox.DeadLetter;
        var siguiente = admiteRetry ? ahora.AddSeconds(30) : ahora;
        var cambiados = await _context.MensajesOutbox.Where(x => x.Id == reservaId && x.EmpresaId == empresa &&
            x.TipoEvento == ReservaCorreoFactura.TipoEvento && x.IdAgregado == agregado &&
            x.Estado == EstadoMensajeOutbox.Procesando && x.Intentos == intento && x.ProcesandoDesdeUtc != null)
            .ExecuteUpdateAsync(t => t.SetProperty(x => x.Estado, estado)
                .SetProperty(x => x.DisponibleDesdeUtc, siguiente)
                .SetProperty(x => x.EntregadoEnUtc, aceptado ? (DateTime?)ahora : null)
                .SetProperty(x => x.ProcesandoDesdeUtc, (DateTime?)null)
                .SetProperty(x => x.UltimoError, aceptado ? null : codigo)
                .SetProperty(x => x.CorrelationId, idSeguro)
                .SetProperty(x => x.FechaActualizacion, ahora), cancellationToken);
        return cambiados == 1;
    }

    private async Task<int> ExigirFacturaEmpresaAsync(int facturaId, CancellationToken cancellationToken)
    {
        var empresa = _context.AuthorizedEmpresaId ??
            throw new ForbiddenAccessException("Se requiere autoridad empresarial privada para enviar correo.");
        var pertenece = await _context.Facturas.AsNoTracking().AnyAsync(x => x.Id == facturaId &&
            EF.Property<int?>(x, "EmpresaId") == empresa, cancellationToken);
        if (!pertenece)
            throw new ForbiddenAccessException("La factura no pertenece a la empresa autorizada.");
        return empresa;
    }

}
