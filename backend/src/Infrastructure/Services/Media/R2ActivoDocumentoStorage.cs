using System.Security.Cryptography;
using Microsoft.AspNetCore.Http;
using Solqaryn.Application.Exceptions;
using Solqaryn.Application.Interfaces;

namespace Solqaryn.Infrastructure.Services.Media;

/// <summary>Reutiliza sanitización y proveedor R2 ya certificados; clave privada independiente por activo.</summary>
internal sealed class R2ActivoDocumentoStorage(R2PrivateGalleryStorage store):IActivoDocumentoStorage
{
    public Task<EvidenciaLotePreparada> PrepararAsync(IFormFile archivo,CancellationToken ct)=>
        new R2LoteExpedienteStorage(store).PrepararAsync(archivo,ct);
    public async Task SubirAsync(StorageTenantContext t,ActivoDocumento d,EvidenciaLotePreparada archivo,CancellationToken ct)
    {
        t.ExigirEscritura();t.ExigirEmpresa(d.EmpresaId);
        if(d.Estado!=0||d.Mime!=archivo.Mime||d.Bytes!=archivo.Contenido.Length||d.Sha256!=Hash(archivo.Contenido))throw Error();
        await store.PutVerifiedAsync(Key(t,d.ActivoFijoId,d.Id,d.Mime),archivo.Contenido,d.Mime,ct);
    }
    public Task<Stream?> DescargarAsync(StorageTenantContext t,ActivoDocumento d,CancellationToken ct)
    {
        t.ExigirEmpresa(d.EmpresaId);
        if(d.Estado!=1)throw new ForbiddenAccessException("Documento privado no disponible.");
        return LeerAsync(t,d.ActivoFijoId,d.Id,d.Mime,d.Sha256,d.Bytes,ct);
    }
    public Task<Stream?> DescargarRespaldoAsync(StorageTenantContext t,int activo,string id,string mime,string sha,long bytes,CancellationToken ct)
    {
        if(!t.SoloLecturaRespaldo)throw new ForbiddenAccessException("El respaldo no está acreditado.");
        return LeerAsync(t,activo,id,mime,sha,bytes,ct);
    }
    public async Task RetirarAsync(StorageTenantContext t,ActivoDocumento d,CancellationToken ct)
    {
        t.ExigirEscritura();t.ExigirEmpresa(d.EmpresaId);
        if(d.Estado!=2)throw new ForbiddenAccessException("Retiro no autorizado.");
        var key=Key(t,d.ActivoFijoId,d.Id,d.Mime);
        await store.DeleteAsync(key,ct);
        using var resto=await store.GetVerifiedAsync(key,d.Mime,ct);
        if(resto is not null)throw Error();
    }
    private async Task<Stream?> LeerAsync(StorageTenantContext t,int activo,string id,string mime,string sha,long bytes,CancellationToken ct)
    {
        var result=await store.GetVerifiedAsync(Key(t,activo,id,mime),mime,ct);
        if(result is null)return null;
        if(result.Length!=bytes||Hash(result)!=sha||(mime=="application/pdf"&&!R2LoteExpedienteStorage.PdfValido(result.ToArray())))
        {result.Dispose();throw Error();}
        result.Position=0;return result;
    }
    private static R2TenantMediaKey Key(StorageTenantContext t,int activo,string id,string mime)=>R2TenantMediaKey.ActivoDocumento(t,activo,id,mime);
    private static string Hash(MemoryStream bytes)=>Convert.ToHexString(SHA256.HashData(bytes.ToArray())).ToLowerInvariant();
    private static BusinessRuleException Error()=>new("El anexo patrimonial privado no tiene un formato admitido o íntegro.");
}
