using Microsoft.AspNetCore.Http;
using System.ComponentModel.DataAnnotations;

namespace Solqaryn.Application.Interfaces;

public sealed class ActivoDocumentoUpload
{
    public const long MaxBytes=10*1024*1024;
    [Required,MaxLength(32)] public string Id {get;set;}="";
    [Required,MaxLength(180)] public string Nombre {get;set;}="";
    [Range(1,5)] public int Tipo {get;set;}
    [Range(0,3650)] public int RetencionDias {get;set;}
    [Required] public IFormFile Archivo {get;set;}=null!;
}
public sealed record ActivoDocumento(string Id,int EmpresaId,int ActivoFijoId,int Tipo,string Nombre,string Mime,long Bytes,string Sha256,
    int Estado,DateTime FechaCreacion,DateTime RetenerHastaUtc,DateTime? FechaRetiro,int CreadoPorUsuarioId,int? RetiradoPorUsuarioId);
public sealed record ActivoDocumentoDto(string Id,int Tipo,string Nombre,string Mime,long Bytes,int Estado,
    DateTime FechaCreacion,DateTime RetenerHastaUtc,DateTime? FechaRetiro,int EmpresaId,int ActivoFijoId)
{
    public static ActivoDocumentoDto Desde(ActivoDocumento a)=>new(a.Id,a.Tipo,a.Nombre,a.Mime,a.Bytes,a.Estado,
        DateTime.SpecifyKind(a.FechaCreacion,DateTimeKind.Utc),DateTime.SpecifyKind(a.RetenerHastaUtc,DateTimeKind.Utc),
        a.FechaRetiro.HasValue?DateTime.SpecifyKind(a.FechaRetiro.Value,DateTimeKind.Utc):null,a.EmpresaId,a.ActivoFijoId);
}
public interface IActivoDocumentoStorage
{
    Task<EvidenciaLotePreparada> PrepararAsync(IFormFile archivo,CancellationToken ct);
    Task SubirAsync(StorageTenantContext tenant,ActivoDocumento documento,EvidenciaLotePreparada archivo,CancellationToken ct);
    Task<Stream?> DescargarAsync(StorageTenantContext tenant,ActivoDocumento documento,CancellationToken ct);
    Task<Stream?> DescargarRespaldoAsync(StorageTenantContext tenant,int activo,string id,string mime,string sha,long bytes,CancellationToken ct);
    Task RetirarAsync(StorageTenantContext tenant,ActivoDocumento documento,CancellationToken ct);
}
public interface IActivoDocumentoRepository
{
    Task<bool> ExisteActivoAsync(StorageTenantContext tenant,int activo,bool requiereHabilitado,CancellationToken ct);
    Task<IReadOnlyList<ActivoDocumento>> ListarAsync(StorageTenantContext tenant,int activo,CancellationToken ct);
    Task<ActivoDocumento?> ObtenerAsync(StorageTenantContext tenant,int activo,string id,CancellationToken ct);
    Task<ActivoDocumento> ReservarAsync(StorageTenantContext tenant,int activo,ActivoDocumentoUpload upload,EvidenciaLotePreparada archivo,Func<CancellationToken,Task> auth,CancellationToken ct);
    Task<ActivoDocumento> ConfirmarAsync(StorageTenantContext tenant,ActivoDocumento doc,Func<ActivoDocumento,CancellationToken,Task> subir,Func<CancellationToken,Task> auth,CancellationToken ct);
    Task<ActivoDocumento> IniciarRetiroAsync(StorageTenantContext tenant,ActivoDocumento doc,Func<CancellationToken,Task> auth,CancellationToken ct);
    Task<ActivoDocumento> TerminarRetiroAsync(StorageTenantContext tenant,ActivoDocumento doc,Func<CancellationToken,Task> auth,CancellationToken ct);
}
