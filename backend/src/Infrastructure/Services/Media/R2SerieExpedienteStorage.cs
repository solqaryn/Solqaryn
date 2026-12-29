using System.Security.Cryptography;
using Microsoft.AspNetCore.Http;
using Solqaryn.Application.Exceptions;
using Solqaryn.Application.Interfaces;

namespace Solqaryn.Infrastructure.Services.Media;

// Reuse certified binary sanitation and bounds; the provider namespace remains
// entirely separate and derives only from the exact internal serial identity.
internal sealed class R2SerieExpedienteStorage(R2PrivateGalleryStorage store):ISerieExpedienteStorage
{
    public Task<EvidenciaLotePreparada> PrepararAsync(IFormFile archivo,CancellationToken ct)
        =>new R2LoteExpedienteStorage(store).PrepararAsync(archivo,ct);

    public async Task SubirAsync(StorageTenantContext tenant,EvidenciaSerie e,EvidenciaLotePreparada archivo,CancellationToken ct)
    {
        tenant.ExigirEscritura();tenant.ExigirEmpresa(e.EmpresaId);
        if(e.Estado!=0||e.Mime!=archivo.Mime||e.Bytes!=archivo.Contenido.Length||e.Sha256!=Hash(archivo.Contenido))throw Error();
        await store.PutVerifiedAsync(Key(tenant,e.VarianteId,e.SerieId,e.EventoId,e.Id,e.Mime),
            archivo.Contenido,archivo.Mime,ct);
    }

    public Task<Stream?> DescargarAsync(StorageTenantContext tenant,EvidenciaSerie e,CancellationToken ct)
    {
        tenant.ExigirEmpresa(e.EmpresaId);
        if(e.Estado!=1)throw new ForbiddenAccessException("Evidencia no disponible.");
        return LeerAsync(tenant,e.VarianteId,e.SerieId,e.EventoId,e.Id,e.Mime,e.Sha256,e.Bytes,ct);
    }

    public Task<Stream?> DescargarRespaldoAsync(StorageTenantContext tenant,int variante,int serie,int evento,string id,string mime,string sha256,long bytes,CancellationToken ct)
    {
        if(!tenant.SoloLecturaRespaldo)throw new ForbiddenAccessException("El respaldo no está acreditado.");
        return LeerAsync(tenant,variante,serie,evento,id,mime,sha256,bytes,ct);
    }

    public async Task RetirarAsync(StorageTenantContext tenant,EvidenciaSerie e,CancellationToken ct)
    {
        tenant.ExigirEscritura();tenant.ExigirEmpresa(e.EmpresaId);
        if(e.Estado!=2)throw new ForbiddenAccessException("Retiro no autorizado.");
        var key=Key(tenant,e.VarianteId,e.SerieId,e.EventoId,e.Id,e.Mime);
        await store.DeleteAsync(key,ct);
        using var resto=await store.GetVerifiedAsync(key,e.Mime,ct);
        if(resto is not null)throw Error();
    }

    private async Task<Stream?> LeerAsync(StorageTenantContext tenant,int variante,int serie,int evento,string id,string mime,string sha,long bytes,CancellationToken ct)
    {
        var result=await store.GetVerifiedAsync(Key(tenant,variante,serie,evento,id,mime),mime,ct);
        if(result is null)return null;
        if(result.Length!=bytes||Hash(result)!=sha||(mime=="application/pdf"&&!R2LoteExpedienteStorage.PdfValido(result.ToArray())))
        {result.Dispose();throw Error();}
        result.Position=0;return result;
    }

    private static R2TenantMediaKey Key(StorageTenantContext tenant,int variante,int serie,int evento,string id,string mime)
        =>R2TenantMediaKey.EvidenciaSerie(tenant,variante,serie,evento,id,mime);
    private static string Hash(MemoryStream bytes)=>Convert.ToHexString(SHA256.HashData(bytes.ToArray())).ToLowerInvariant();
    private static BusinessRuleException Error()=>new("El anexo privado de la unidad no tiene un formato admitido o íntegro.");
}
