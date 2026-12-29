using System.Security.Cryptography;
using Microsoft.AspNetCore.Http;
using Solqaryn.Application.Exceptions;
using Solqaryn.Application.Interfaces;

namespace Solqaryn.Infrastructure.Services.Media;

// Clave privada por empresa, variante, lote y evento. Las imágenes se
// sanitizan; los PDF son adjuntos no ejecutados ni servidos inline.
internal sealed class R2LoteExpedienteStorage(R2PrivateGalleryStorage store):ILoteExpedienteStorage
{
    public async Task<EvidenciaLotePreparada> PrepararAsync(IFormFile archivo,CancellationToken ct)
    {
        if(archivo.Length is <=0 or >EvidenciaLoteUpload.MaxBytes)throw Error();
        using var timeout=CancellationTokenSource.CreateLinkedTokenSource(ct);
        timeout.CancelAfter(TimeSpan.FromSeconds(45));
        MemoryStream bytes;
        string mime;
        if(archivo.ContentType=="application/pdf")
        {
            if(!string.Equals(Path.GetExtension(archivo.FileName),".pdf",StringComparison.OrdinalIgnoreCase))throw Error();
            bytes=new MemoryStream((int)archivo.Length);
            try
            {
                await using var input=archivo.OpenReadStream();
                var buffer=new byte[64*1024];int n;
                while((n=await input.ReadAsync(buffer.AsMemory(),timeout.Token))!=0)
                {
                    if(bytes.Length+n>EvidenciaLoteUpload.MaxBytes)throw Error();
                    await bytes.WriteAsync(buffer.AsMemory(0,n),timeout.Token);
                }
                if(bytes.Length!=archivo.Length||!PdfValido(bytes.ToArray()))throw Error();
                mime="application/pdf";
            }
            catch {bytes.Dispose();throw;}
        }
        else
        {
            if(archivo.ContentType is not ("image/jpeg" or "image/png" or "image/webp"))throw Error();
            using var safe=await ImagenUploadSecurity.ProcesarGaleriaRegistroAsync(archivo,timeout.Token);
            if(safe.Contenido.Length<=0||safe.Contenido.Length>4*1024*1024)throw Error();
            mime=safe.ContentType;
            bytes=new MemoryStream(safe.Contenido.ToArray(),writable:false);
        }
        bytes.Position=0;
        return new(bytes,mime,Hash(bytes));
    }
    public async Task SubirAsync(StorageTenantContext tenant,EvidenciaLote evidencia,EvidenciaLotePreparada archivo,CancellationToken ct)
    {
        tenant.ExigirEscritura();tenant.ExigirEmpresa(evidencia.EmpresaId);
        if(evidencia.Estado!=0||evidencia.Mime!=archivo.Mime||evidencia.Bytes!=archivo.Contenido.Length||evidencia.Sha256!=Hash(archivo.Contenido))throw Error();
        await store.PutVerifiedAsync(Key(tenant,evidencia.VarianteId,evidencia.LoteId,evidencia.EventoId,evidencia.Id,evidencia.Mime),archivo.Contenido,archivo.Mime,ct);
    }
    public Task<Stream?> DescargarAsync(StorageTenantContext tenant,EvidenciaLote evidencia,CancellationToken ct)
    {
        tenant.ExigirEmpresa(evidencia.EmpresaId);
        if(evidencia.Estado!=1)throw new ForbiddenAccessException("Evidencia no disponible.");
        return LeerAsync(tenant,evidencia.VarianteId,evidencia.LoteId,evidencia.EventoId,evidencia.Id,evidencia.Mime,evidencia.Sha256,evidencia.Bytes,ct);
    }
    public Task<Stream?> DescargarRespaldoAsync(StorageTenantContext tenant,int variante,int lote,int evento,string id,string mime,string sha256,long bytes,CancellationToken ct)
    {
        if(!tenant.SoloLecturaRespaldo)throw new ForbiddenAccessException("El respaldo no está acreditado.");
        return LeerAsync(tenant,variante,lote,evento,id,mime,sha256,bytes,ct);
    }
    public async Task RetirarAsync(StorageTenantContext tenant,EvidenciaLote evidencia,CancellationToken ct)
    {
        tenant.ExigirEscritura();tenant.ExigirEmpresa(evidencia.EmpresaId);
        if(evidencia.Estado!=2)throw new ForbiddenAccessException("Retiro no autorizado.");
        var key=Key(tenant,evidencia.VarianteId,evidencia.LoteId,evidencia.EventoId,evidencia.Id,evidencia.Mime);
        await store.DeleteAsync(key,ct);
        using var resto=await store.GetVerifiedAsync(key,evidencia.Mime,ct);
        if(resto is not null)throw Error();
    }
    private async Task<Stream?> LeerAsync(StorageTenantContext tenant,int variante,int lote,int evento,string id,string mime,string hash,long bytes,CancellationToken ct)
    {
        var result=await store.GetVerifiedAsync(Key(tenant,variante,lote,evento,id,mime),mime,ct);
        if(result is null)return null;
        if(result.Length!=bytes||Hash(result)!=hash||(mime=="application/pdf"&&!PdfValido(result.ToArray())))
        { result.Dispose();throw Error(); }
        result.Position=0;return result;
    }
    private static R2TenantMediaKey Key(StorageTenantContext tenant,int variante,int lote,int evento,string id,string mime)
        =>R2TenantMediaKey.EvidenciaLote(tenant,variante,lote,evento,id,mime);
    private static string Hash(MemoryStream bytes)=>Convert.ToHexString(SHA256.HashData(bytes.ToArray())).ToLowerInvariant();
    internal static bool PdfValido(byte[] bytes)
    {
        // Contenedor PDF acotado; no se afirma antivirus ni desactivación de código.
        // Rechazar firmas no PDF, truncamiento y PDF activo conocido, entregar sólo attachment.
        var b=bytes.AsSpan();
        if(b.Length<16||(!b.StartsWith("%PDF-1."u8)&&!b.StartsWith("%PDF-2."u8)))return false;
        int end=b.Length;while(end>0&&b[end-1] is 9 or 10 or 13 or 32)end--;
        return end>=5&&b[..end].EndsWith("%%EOF"u8)&&b.IndexOf("/JavaScript"u8)<0&&b.IndexOf("/JS"u8)<0
            &&b.IndexOf("/Launch"u8)<0&&b.IndexOf("/EmbeddedFile"u8)<0&&b.IndexOf("/RichMedia"u8)<0&&b.IndexOf("/OpenAction"u8)<0
            &&b.IndexOf("/Encrypt"u8)<0&&b.IndexOf("/ObjStm"u8)<0&&b.IndexOf("/AcroForm"u8)<0
            &&b.IndexOf("/XFA"u8)<0&&b.IndexOf("/SubmitForm"u8)<0&&b.IndexOf("/GoToR"u8)<0&&b.IndexOf("/AA"u8)<0;
    }
    private static BusinessRuleException Error()=>new("El anexo privado no tiene un formato admitido o íntegro.");
}
