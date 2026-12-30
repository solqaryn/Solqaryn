using System.Data;
using System.Data.Common;
using System.Globalization;
using System.IO.Compression;
using System.Security.Cryptography;
using System.Text.Json;
using Solqaryn.Application.Interfaces;
using Solqaryn.Domain.Entities;
using Solqaryn.Infrastructure.Persistence;

namespace Solqaryn.Infrastructure.Services;

public sealed class TenantBackupAttachmentWriter(IImageStorageService imagenes,ICompraDocumentoStorageService documentos,
    ISucursalGaleriaStorage sucursales,IRegistroGaleriaStorage registros,ILoteExpedienteStorage? expediente=null,ISerieExpedienteStorage? expedienteSerie=null,IActivoDocumentoStorage? activoDocumento=null):ITenantBackupAttachmentWriter
{
    private sealed record Foto(string Id,string? ContentType,string? Url,string? PublicId);
    private sealed record Referencia(int Registro,string Id,int Orden,string? Url,string? Mime,long? Bytes=null,string? Sha256=null);
    public async Task<IReadOnlyList<TenantBackupSnapshotWriter.Adjunto>> EscribirAsync(StorageTenantContext tenant,TenantBackupContract.Consulta consulta,
        DbConnection c,DbTransaction tx,ZipArchive zip,long limite,CancellationToken ct)
    {
        if(!tenant.SoloLecturaRespaldo)throw new InvalidOperationException("Scope de respaldo exclusivo requerido.");
        if(consulta.Adjuntos=="expediente-lote"&&consulta.Tabla=="LotesExpedienteEvidencias")
            return await EscribirExpedienteAsync(tenant,c,tx,zip,limite,false,ct);
        if(consulta.Adjuntos=="expediente-serie"&&consulta.Tabla=="SeriesExpedienteEvidencias")
            return await EscribirExpedienteAsync(tenant,c,tx,zip,limite,true,ct);
        if(consulta.Adjuntos=="documento-activo"&&consulta.Tabla=="ActivosFijosDocumentos")
            return await EscribirDocumentosActivosAsync(tenant,c,tx,zip,limite,ct);
        var (sql,galeria)=consulta.Adjuntos switch
        {
            "logo-empresa" when consulta.Tabla=="Empresas"=>("SELECT Id,LogoUrl,LogoPublicId FROM Empresas WHERE Id=@empresa",false),
            "imagen-producto" when consulta.Tabla=="ProductoImagenes"=>("SELECT Id,Url,PublicId FROM ProductoImagenes WHERE EmpresaId=@empresa ORDER BY Id",false),
            "documento-compra" when consulta.Tabla=="CompraDocumentos"=>("SELECT Id,Url,PublicId,ContentType,SizeBytes,Sha256 FROM CompraDocumentos WHERE EmpresaId=@empresa AND Eliminado=0 AND EstadoCarga=1 ORDER BY Id",false),
            "galeria-categoria" when consulta.Tabla=="CategoriasGalerias"=>("SELECT CategoriaId,ImagenesJson FROM CategoriasGalerias WHERE EmpresaId=@empresa ORDER BY CategoriaId",true),
            "galeria-sucursal" when consulta.Tabla=="SucursalesGalerias"=>("SELECT SucursalId,ImagenesJson FROM SucursalesGalerias WHERE EmpresaId=@empresa ORDER BY SucursalId",true),
            "galeria-almacen" when consulta.Tabla=="AlmacenesGalerias"=>("SELECT AlmacenId,ImagenesJson FROM AlmacenesGalerias WHERE EmpresaId=@empresa ORDER BY AlmacenId",true),
            "galeria-ubicacion" when consulta.Tabla=="UbicacionesAlmacenGalerias"=>("SELECT UbicacionAlmacenId,ImagenesJson FROM UbicacionesAlmacenGalerias WHERE EmpresaId=@empresa ORDER BY UbicacionAlmacenId",true),
            "galeria-caja" when consulta.Tabla=="CajasGalerias"=>("SELECT CajaId,ImagenesJson FROM CajasGalerias WHERE EmpresaId=@empresa ORDER BY CajaId",true),
            "galeria-activo" when consulta.Tabla=="ActivosFijosGalerias"=>("SELECT ActivoFijoId,ImagenesJson FROM ActivosFijosGalerias WHERE EmpresaId=@empresa ORDER BY ActivoFijoId",true),
            "galeria-proveedor" when consulta.Tabla=="ProveedoresGalerias"=>("SELECT ProveedorId,ImagenesJson FROM ProveedoresGalerias WHERE EmpresaId=@empresa ORDER BY ProveedorId",true),
            _=>throw new InvalidOperationException("Adjunto no homologado.")
        };
        var refs=new List<Referencia>();
        await using(var cmd=c.CreateCommand())
        {
            cmd.Transaction=tx;cmd.CommandText=sql;cmd.CommandTimeout=120;var p=cmd.CreateParameter();p.ParameterName="@empresa";p.Value=tenant.EmpresaId;p.DbType=DbType.Int32;cmd.Parameters.Add(p);
            await using var reader=await cmd.ExecuteReaderAsync(ct);
            while(await reader.ReadAsync(ct))
            {
                var id=reader.GetInt32(0);
                if(id<=0)throw new InvalidOperationException("Registro de adjunto inválido.");
                if(galeria)
                {
                    if(reader.IsDBNull(1))throw new InvalidOperationException("Galería sin contrato.");
                    var raw=reader.GetString(1);if(raw.Length>64*1024)throw new InvalidOperationException("Metadatos de galería exceden límite.");
                    var fotos=JsonSerializer.Deserialize<List<Foto>>(raw)??throw new InvalidOperationException("Galería inválida.");
                    if(fotos.Count>5||fotos.Any(f=>f is null||!Guid.TryParseExact(f.Id,"N",out var guid)||f.Id!=guid.ToString("N"))||
                        fotos.Select(f=>f.Id).Distinct(StringComparer.Ordinal).Count()!=fotos.Count)throw new InvalidOperationException("Referencias de galería inválidas.");
                    for(int i=0;i<fotos.Count;i++)
                    {
                        var f=fotos[i];if(consulta.Adjuntos=="galeria-categoria"&&(string.IsNullOrWhiteSpace(f.Url)||string.IsNullOrWhiteSpace(f.PublicId)))throw new InvalidOperationException("Imagen de categoría incompleta.");
                        if(consulta.Adjuntos!="galeria-categoria"&&f.ContentType is not ("image/jpeg" or "image/png" or "image/webp"))throw new InvalidOperationException("MIME de galería no autorizado.");
                        refs.Add(new(id,f.Id,i,f.Url,f.ContentType));
                    }
                }
                else
                {
                    var url=reader.IsDBNull(1)?null:reader.GetString(1);var locator=reader.IsDBNull(2)?null:reader.GetString(2);
                    if(consulta.Adjuntos=="logo-empresa"&&string.IsNullOrEmpty(url)&&string.IsNullOrEmpty(locator))continue;
                    if(string.IsNullOrWhiteSpace(url)||string.IsNullOrWhiteSpace(locator))throw new InvalidOperationException("Referencia de archivo incompleta.");
                    refs.Add(consulta.Adjuntos=="documento-compra"
                        ? new(id,"original",0,url,reader.GetString(3),reader.GetInt64(4),reader.IsDBNull(5)?null:reader.GetString(5))
                        : new(id,"original",0,url,null));
                }
                if(refs.Count>100000)throw new InvalidOperationException("Cantidad de adjuntos excede capacidad.");
            }
        }
        var ret=new List<TenantBackupSnapshotWriter.Adjunto>();long total=0;
        foreach(var r in refs)
        {
            (Stream Contenido,string ContentType)? bytes;
            switch(consulta.Adjuntos)
            {
                case "logo-empresa" or "imagen-producto" or "galeria-categoria":
                    bytes=await imagenes.DownloadAsync(tenant,r.Url!,ct);break;
                case "documento-compra":
                    bytes=await documentos.DownloadAsync(tenant,r.Url!,ct);break;
                case "galeria-sucursal":
                    var suc=await sucursales.DescargarAsync(tenant,r.Registro,r.Id,r.Mime!,ct);bytes=suc is null?null:(suc.Contenido,suc.ContentType);break;
                default:
                    var tipo=consulta.Adjuntos switch{"galeria-almacen"=>TipoRegistroGaleria.Almacen,"galeria-ubicacion"=>TipoRegistroGaleria.UbicacionAlmacen,"galeria-proveedor"=>TipoRegistroGaleria.Proveedor,"galeria-caja"=>TipoRegistroGaleria.Caja,"galeria-activo"=>TipoRegistroGaleria.ActivoFijo,_=>throw new InvalidOperationException("No autorizado.")};
                    var reg=await registros.DescargarAsync(tenant,new RegistroGaleriaClave(tipo,r.Registro),r.Id,r.Mime!,ct);bytes=reg is null?null:(reg.Contenido,reg.ContentType);break;
            }
            if(bytes is null)throw new IOException("Archivo tenant no disponible; la copia no se certificará.");
            await using var source=bytes.Value.Contenido;
            if(r.Mime is not null&&bytes.Value.ContentType!=r.Mime)throw new IOException("MIME de adjunto no coincide.");
            if(bytes.Value.ContentType.Length>100||bytes.Value.ContentType.Any(char.IsControl))throw new IOException("MIME de adjunto inválido.");
            var registro=r.Registro.ToString(CultureInfo.InvariantCulture);
            var route="adjuntos/"+consulta.Tabla+"/"+registro+"/"+r.Id+".bin";
            await using var dest=zip.CreateEntry(route,CompressionLevel.NoCompression).Open();
            using var sha=IncrementalHash.CreateHash(HashAlgorithmName.SHA256);var buffer=new byte[64*1024];long count=0;
            try{
                while(true)
                {
                    int n=await source.ReadAsync(buffer.AsMemory(),ct);if(n==0)break;
                    count=checked(count+n);total=checked(total+n);
                    if(total>limite)throw new IOException("Cuota de adjuntos excedida.");
                    sha.AppendData(buffer,0,n);await dest.WriteAsync(buffer.AsMemory(0,n),ct);
                }
                if(count<=0)throw new IOException("Adjunto vacío.");
                var hash=Convert.ToHexString(sha.GetHashAndReset()).ToLowerInvariant();
                if((r.Bytes.HasValue&&r.Bytes.Value!=count)||
                    (r.Sha256 is not null&&!string.Equals(r.Sha256,hash,StringComparison.OrdinalIgnoreCase)))
                    throw new IOException("El adjunto no coincide con su integridad documental registrada.");
                ret.Add(new(consulta.Tabla,registro,route,bytes.Value.ContentType,count,hash,r.Orden));
            }
            finally{CryptographicOperations.ZeroMemory(buffer);}
        }
        return ret;
    }
    private async Task<IReadOnlyList<TenantBackupSnapshotWriter.Adjunto>> EscribirExpedienteAsync(
        StorageTenantContext tenant,DbConnection c,DbTransaction tx,ZipArchive zip,long limite,bool serie,CancellationToken ct)
    {
        var refs=new List<(int Variante,int Identidad,int Evento,string Id,string Mime,long Bytes,string Hash)>();
        await using(var cmd=c.CreateCommand())
        {
            cmd.Transaction=tx;cmd.CommandText=serie
                ?"SELECT VarianteId,SerieId,EventoId,Id,Mime,Bytes,Sha256 FROM SeriesExpedienteEvidencias WHERE EmpresaId=@empresa AND Estado=1 ORDER BY FechaRegistroUtc,Id"
                :"SELECT VarianteId,LoteId,EventoId,Id,Mime,Bytes,Sha256 FROM LotesExpedienteEvidencias WHERE EmpresaId=@empresa AND Estado=1 ORDER BY FechaRegistroUtc,Id";
            cmd.CommandTimeout=120;var p=cmd.CreateParameter();p.ParameterName="@empresa";p.DbType=DbType.Int32;p.Value=tenant.EmpresaId;cmd.Parameters.Add(p);
            await using var reader=await cmd.ExecuteReaderAsync(ct);
            while(await reader.ReadAsync(ct))
            {
                var v=reader.GetInt32(0);var l=reader.GetInt32(1);var e=reader.GetInt32(2);var id=reader.GetString(3);var mime=reader.GetString(4);var bytes=reader.GetInt64(5);var hash=reader.GetString(6);
                if(v<=0||l<=0||e<=0||!Guid.TryParseExact(id,"N",out var guid)||guid.ToString("N")!=id||
                   mime is not ("application/pdf" or "image/jpeg" or "image/png" or "image/webp")||
                   bytes is <=0 or >EvidenciaLoteUpload.MaxBytes||hash.Length!=64||!hash.All(Uri.IsHexDigit))
                    throw new IOException("Metadatos de expediente inválidos.");
                refs.Add((v,l,e,id,mime,bytes,hash));if(refs.Count>100000)throw new IOException("Cantidad de anexos excedida.");
            }
        }
        var ret=new List<TenantBackupSnapshotWriter.Adjunto>();long total=0;
        foreach(var r in refs)
        {
            if(serie ? expedienteSerie is null : expediente is null)throw new IOException("Adaptador privado de expediente no disponible.");
            await using var source=(serie
                ?await expedienteSerie!.DescargarRespaldoAsync(tenant,r.Variante,r.Identidad,r.Evento,r.Id,r.Mime,r.Hash,r.Bytes,ct)
                :await expediente!.DescargarRespaldoAsync(tenant,r.Variante,r.Identidad,r.Evento,r.Id,r.Mime,r.Hash,r.Bytes,ct))
                ??throw new IOException("Anexo privado no disponible; la copia no se certificará.");
            var tabla=serie?"SeriesExpedienteEvidencias":"LotesExpedienteEvidencias";
            var route="adjuntos/"+tabla+"/"+r.Id+"/original.bin";
            await using var dest=zip.CreateEntry(route,CompressionLevel.NoCompression).Open();
            using var sha=IncrementalHash.CreateHash(HashAlgorithmName.SHA256);var buffer=new byte[64*1024];long count=0;
            try
            {
                int n;while((n=await source.ReadAsync(buffer.AsMemory(),ct))!=0)
                {
                    count=checked(count+n);total=checked(total+n);
                    if(count>r.Bytes||total>limite)throw new IOException("Cuota de anexo excedida.");
                    sha.AppendData(buffer,0,n);await dest.WriteAsync(buffer.AsMemory(0,n),ct);
                }
                var hash=Convert.ToHexString(sha.GetHashAndReset()).ToLowerInvariant();
                if(count!=r.Bytes||hash!=r.Hash)throw new IOException("Huella del anexo no coincide.");
                ret.Add(new(tabla,r.Id,route,r.Mime,count,hash,0));
            }
            finally{CryptographicOperations.ZeroMemory(buffer);}
        }
        return ret;
    }

    private async Task<IReadOnlyList<TenantBackupSnapshotWriter.Adjunto>> EscribirDocumentosActivosAsync(
        StorageTenantContext tenant,DbConnection c,DbTransaction tx,ZipArchive zip,long limite,CancellationToken ct)
    {
        var referencias=new List<(int Activo,string Id,string Mime,long Bytes,string Hash)>();
        await using(var cmd=c.CreateCommand())
        {
            cmd.Transaction=tx;cmd.CommandText="SELECT ActivoFijoId,Id,Mime,Bytes,Sha256 FROM ActivosFijosDocumentos WHERE EmpresaId=@empresa AND Estado=1 ORDER BY FechaCreacion,Id";
            cmd.CommandTimeout=120;var p=cmd.CreateParameter();p.ParameterName="@empresa";p.DbType=DbType.Int32;p.Value=tenant.EmpresaId;cmd.Parameters.Add(p);
            await using var rd=await cmd.ExecuteReaderAsync(ct);
            while(await rd.ReadAsync(ct))
            {
                var activo=rd.GetInt32(0);var id=rd.GetString(1);var mime=rd.GetString(2);var bytes=rd.GetInt64(3);var hash=rd.GetString(4);
                if(activo<=0||!Guid.TryParseExact(id,"N",out var guid)||guid.ToString("N")!=id||
                    mime is not ("application/pdf" or "image/jpeg" or "image/png" or "image/webp")||
                    bytes is <=0 or >ActivoDocumentoUpload.MaxBytes||hash.Length!=64||!hash.All(Uri.IsHexDigit))
                    throw new IOException("Metadatos patrimoniales inválidos.");
                referencias.Add((activo,id,mime,bytes,hash));
                if(referencias.Count>100000)throw new IOException("Cantidad de anexos excedida.");
            }
        }
        var resultado=new List<TenantBackupSnapshotWriter.Adjunto>();long total=0;
        foreach(var r in referencias)
        {
            if(activoDocumento is null)throw new IOException("Adaptador patrimonial privado no disponible.");
            await using var source=await activoDocumento.DescargarRespaldoAsync(tenant,r.Activo,r.Id,r.Mime,r.Hash,r.Bytes,ct)
                ??throw new IOException("Documento patrimonial no disponible; la copia no se certificará.");
            const string tabla="ActivosFijosDocumentos";
            var route="adjuntos/"+tabla+"/"+r.Id+"/original.bin";
            await using var dest=zip.CreateEntry(route,CompressionLevel.NoCompression).Open();
            using var sha=IncrementalHash.CreateHash(HashAlgorithmName.SHA256);var buffer=new byte[64*1024];long count=0;
            try
            {
                int n;while((n=await source.ReadAsync(buffer.AsMemory(),ct))!=0)
                {
                    count=checked(count+n);total=checked(total+n);
                    if(count>r.Bytes||total>limite)throw new IOException("Cuota de anexo excedida.");
                    sha.AppendData(buffer,0,n);await dest.WriteAsync(buffer.AsMemory(0,n),ct);
                }
                var hash=Convert.ToHexString(sha.GetHashAndReset()).ToLowerInvariant();
                if(count!=r.Bytes||hash!=r.Hash)throw new IOException("Huella de documento patrimonial no coincide.");
                resultado.Add(new(tabla,r.Id,route,r.Mime,count,hash,0));
            }
            finally{CryptographicOperations.ZeroMemory(buffer);}
        }
        return resultado;
    }
}
