using Microsoft.AspNetCore.Http;
using Solqaryn.Domain.Common;

namespace Solqaryn.Application.Interfaces;

// Expediente documental, nunca una nueva autoridad de inventario o galería comercial.
public enum TipoEvidenciaLote { Recepcion=1, Inspeccion, EtiquetaFabricacion, EtiquetaVencimiento, Danos, ControlCalidad }
public enum EstadoEvidenciaLote { Pendiente=0, Disponible=1, RetiroPendiente=2, Retirado=3 }

public sealed record EventoExpedienteLote(int EmpresaId, int VarianteId, int LoteId, int PartidaId, int EventoId,
    int Etapa, int DetalleOrigenId, int RecepcionId, int RecepcionDetalleId, string NumeroRecepcion, DateTime FechaEventoUtc);
public sealed record EvidenciaLote(string Id, int EmpresaId, int VarianteId, int LoteId, int PartidaId, int EventoId,
    int Tipo, int Etapa, int DetalleOrigenId, int RecepcionId, int RecepcionDetalleId, string NumeroRecepcion,
    DateTime FechaEventoUtc, DateTime FechaRegistroUtc, int ResponsableUsuarioId, int RetencionDias,
    DateTime RetenerHastaUtc, string Mime, long Bytes, string Sha256, int Estado, DateTime? RetiradoUtc);

public sealed class EvidenciaLoteUpload
{
    public string Id { get; set; } = "";
    public int EventoId { get; set; }
    public TipoEvidenciaLote Tipo { get; set; }
    public int RetencionDias { get; set; } = -1;
    public IFormFile? Archivo { get; set; }
    public const long MaxBytes = 10L*1024*1024;
    public const long MaxRequestBytes = MaxBytes+64*1024;
}

public sealed record EvidenciaLotePreparada(MemoryStream Contenido, string Mime, string Sha256) : IDisposable
{
    public void Dispose()=>Contenido.Dispose();
}
public sealed record LoteExpedienteDto(IReadOnlyList<EventoExpedienteLote> Eventos,
    IReadOnlyList<EvidenciaLoteDto> Evidencias, bool PuedeAnexar, bool PuedeRetirar, int? SiguienteDesdeEvento);
public sealed record EvidenciaLoteDto(string Id,int EventoId,int PartidaId,int Tipo,int Etapa,
    int DetalleOrigenId,int RecepcionId,int RecepcionDetalleId,string NumeroRecepcion,
    DateTime FechaEventoUtc,DateTime FechaRegistroUtc,int ResponsableUsuarioId,
    int RetencionDias,DateTime RetenerHastaUtc,string Mime,long Bytes,int Estado,DateTime? RetiradoUtc)
{
    public static EvidenciaLoteDto Desde(EvidenciaLote e)=>new(e.Id,e.EventoId,e.PartidaId,e.Tipo,e.Etapa,e.DetalleOrigenId,
        e.RecepcionId,e.RecepcionDetalleId,e.NumeroRecepcion,Utc(e.FechaEventoUtc),Utc(e.FechaRegistroUtc),e.ResponsableUsuarioId,
        e.RetencionDias,Utc(e.RetenerHastaUtc),e.Mime,e.Bytes,e.Estado,e.RetiradoUtc.HasValue?Utc(e.RetiradoUtc.Value):null);
    private static DateTime Utc(DateTime v)=>DateTime.SpecifyKind(v,DateTimeKind.Utc);
}
public interface ILoteExpedienteRepository
{
    Task<bool> ExisteLoteAsync(StorageTenantContext tenant,int variante,int lote,CancellationToken ct);
    Task<IReadOnlyList<EventoExpedienteLote>> EventosAsync(StorageTenantContext tenant,int variante,int lote,int desdeEvento,CancellationToken ct);
    Task<EventoExpedienteLote?> EventoAsync(StorageTenantContext tenant,int variante,int lote,int evento,CancellationToken ct);
    Task<IReadOnlyList<EvidenciaLote>> EvidenciasAsync(StorageTenantContext tenant,int variante,int lote,int evento,CancellationToken ct);
    Task<EvidenciaLote?> ObtenerAsync(StorageTenantContext tenant,int variante,int lote,int evento,string id,CancellationToken ct);
    // Reservar metadata antes del proveedor evita objetos huérfanos; reintento sólo del mismo actor, ámbito y huella.
    Task<EvidenciaLote> ReservarAsync(StorageTenantContext tenant,EventoExpedienteLote evento,EvidenciaLoteUpload upload,
        EvidenciaLotePreparada archivo,CancellationToken ct);
    Task<EvidenciaLote> ConfirmarAsync(StorageTenantContext tenant,EvidenciaLote evidencia,Func<EvidenciaLote,CancellationToken,Task> subir,CancellationToken ct);
    Task<EvidenciaLote> IniciarRetiroAsync(StorageTenantContext tenant,EvidenciaLote evidencia,CancellationToken ct);
    Task<EvidenciaLote> TerminarRetiroAsync(StorageTenantContext tenant,EvidenciaLote evidencia,CancellationToken ct);
}
public interface ILoteExpedienteStorage
{
    Task<EvidenciaLotePreparada> PrepararAsync(IFormFile archivo,CancellationToken ct);
    Task SubirAsync(StorageTenantContext tenant,EvidenciaLote evidencia,EvidenciaLotePreparada archivo,CancellationToken ct);
    Task<Stream?> DescargarAsync(StorageTenantContext tenant,EvidenciaLote evidencia,CancellationToken ct);
    Task RetirarAsync(StorageTenantContext tenant,EvidenciaLote evidencia,CancellationToken ct);
    Task<Stream?> DescargarRespaldoAsync(StorageTenantContext tenant,int variante,int lote,int evento,string id,string mime,string sha256,long bytes,CancellationToken ct);
}
