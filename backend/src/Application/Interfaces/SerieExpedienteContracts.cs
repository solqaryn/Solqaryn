using Microsoft.AspNetCore.Http;
using Solqaryn.Domain.Common;
using Solqaryn.Domain.Enums;

namespace Solqaryn.Application.Interfaces;

// Individual physical unit evidence. An attachment is not a movement, service order,
// dispatch or warranty claim. It documents an accredited origin; it does not create it.
public enum TipoEvidenciaSerie { Condicion = 1, Despacho, Entrega, Garantia, Mantenimiento, Devolucion }
public enum EstadoEvidenciaSerie { Pendiente = 0, Disponible, RetiroPendiente, Retirado }

public sealed record IdentidadExpedienteSerie(int EmpresaId, int VarianteId, int SerieId, int? LoteId,
    EstadoSerieInventario Estado, string NumeroSerie);

public sealed record EventoExpedienteSerie(int EmpresaId, int VarianteId, int SerieId, int? LoteId,
    int PartidaId, int EventoId, int Etapa, int DetalleOrigenId, int RecepcionId,
    int RecepcionDetalleId, string NumeroRecepcion, DateTime FechaEventoUtc, int? TransferenciaId = null, int? MovimientoId = null);

public sealed record EvidenciaSerie(string Id, int EmpresaId, int VarianteId, int SerieId, int? LoteId,
    int PartidaId, int EventoId, int Tipo, int Etapa, int DetalleOrigenId, int RecepcionId,
    int RecepcionDetalleId, string NumeroRecepcion, DateTime FechaEventoUtc, DateTime FechaRegistroUtc,
    int ResponsableUsuarioId, int RetencionDias, DateTime RetenerHastaUtc, string Mime, long Bytes,
    string Sha256, int Estado, DateTime? RetiradoUtc);

public sealed class EvidenciaSerieUpload
{
    public string Id { get; set; } = "";
    public int EventoId { get; set; }
    public TipoEvidenciaSerie Tipo { get; set; }
    public int RetencionDias { get; set; } = -1;
    public IFormFile? Archivo { get; set; }
    public const long MaxBytes = EvidenciaLoteUpload.MaxBytes;
    public const long MaxRequestBytes = EvidenciaLoteUpload.MaxRequestBytes;
}

public sealed record SerieExpedienteDto(int SerieId, int? LoteId, string SerieVisible,
    EstadoSerieInventario Estado, IReadOnlyList<EventoExpedienteSerie> Eventos,
    IReadOnlyList<EvidenciaSerieDto> Evidencias, bool PuedeAnexar, bool PuedeRetirar,
    int? SiguienteDesdeEvento);

public sealed record EvidenciaSerieDto(string Id, int EventoId, int PartidaId, int SerieId, int? LoteId,
    int Tipo, int Etapa, int DetalleOrigenId, int RecepcionId, int RecepcionDetalleId,
    string NumeroRecepcion, DateTime FechaEventoUtc, DateTime FechaRegistroUtc, int ResponsableUsuarioId,
    int RetencionDias, DateTime RetenerHastaUtc, string Mime, long Bytes, int Estado, DateTime? RetiradoUtc)
{
    public static EvidenciaSerieDto Desde(EvidenciaSerie e) =>
        new(e.Id, e.EventoId, e.PartidaId, e.SerieId, e.LoteId, e.Tipo, e.Etapa,
            e.DetalleOrigenId, e.RecepcionId, e.RecepcionDetalleId, e.NumeroRecepcion,
            Utc(e.FechaEventoUtc), Utc(e.FechaRegistroUtc), e.ResponsableUsuarioId, e.RetencionDias,
            Utc(e.RetenerHastaUtc), e.Mime, e.Bytes, e.Estado,
            e.RetiradoUtc.HasValue ? Utc(e.RetiradoUtc.Value) : null);

    private static DateTime Utc(DateTime v) => DateTime.SpecifyKind(v, DateTimeKind.Utc);
}

// Identity is always read in the current authorized tenant, never derived from a
// product photo, free-text serial or generic transfer's variant/quantity.
public interface ISerieExpedienteRepository
{
    Task<IdentidadExpedienteSerie?> IdentidadAsync(StorageTenantContext tenant, int variante, int serie, CancellationToken ct);
    Task<IReadOnlyList<EventoExpedienteSerie>> EventosAsync(StorageTenantContext tenant, int variante, int serie, int desdeEvento, CancellationToken ct);
    Task<EventoExpedienteSerie?> EventoAsync(StorageTenantContext tenant, int variante, int serie, int evento, CancellationToken ct);
    Task<IReadOnlyList<EvidenciaSerie>> EvidenciasAsync(StorageTenantContext tenant, int variante, int serie, int evento, CancellationToken ct);
    Task<EvidenciaSerie?> ObtenerAsync(StorageTenantContext tenant, int variante, int serie, int evento, string id, CancellationToken ct);
    Task<EvidenciaSerie> ReservarAsync(StorageTenantContext tenant, EventoExpedienteSerie evento, EvidenciaSerieUpload upload, EvidenciaLotePreparada archivo, CancellationToken ct);
    Task<EvidenciaSerie> ConfirmarAsync(StorageTenantContext tenant, EvidenciaSerie evidencia, Func<EvidenciaSerie, CancellationToken, Task> subir, CancellationToken ct);
    Task<EvidenciaSerie> IniciarRetiroAsync(StorageTenantContext tenant, EvidenciaSerie evidencia, CancellationToken ct);
    Task<EvidenciaSerie> TerminarRetiroAsync(StorageTenantContext tenant, EvidenciaSerie evidencia, CancellationToken ct);
}

// Same vetted file preparation, separate key namespace and immutable unit identity.
public interface ISerieExpedienteStorage
{
    Task<EvidenciaLotePreparada> PrepararAsync(IFormFile archivo, CancellationToken ct);
    Task SubirAsync(StorageTenantContext tenant, EvidenciaSerie evidencia, EvidenciaLotePreparada archivo, CancellationToken ct);
    Task<Stream?> DescargarAsync(StorageTenantContext tenant, EvidenciaSerie evidencia, CancellationToken ct);
    Task RetirarAsync(StorageTenantContext tenant, EvidenciaSerie evidencia, CancellationToken ct);
    Task<Stream?> DescargarRespaldoAsync(StorageTenantContext tenant, int variante, int serie, int evento,
        string id, string mime, string sha256, long bytes, CancellationToken ct);
}
