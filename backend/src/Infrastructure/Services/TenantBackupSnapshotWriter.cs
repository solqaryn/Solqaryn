using System.Data;
using System.Data.Common;
using System.IO.Compression;
using System.Security.Cryptography;
using System.Text.Json;
using Solqaryn.Infrastructure.Persistence;
using Solqaryn.Application.Interfaces;
using Solqaryn.Domain.Entities;

namespace Solqaryn.Infrastructure.Services;

/// <summary>Las referencias de archivos se leen de la misma transacción, a través
/// de resolvers tenant-aware. El implementador jamás devuelve URLs al archivo.</summary>
public interface ITenantBackupAttachmentWriter
{
    Task<IReadOnlyList<TenantBackupSnapshotWriter.Adjunto>> EscribirAsync(StorageTenantContext tenant,TenantBackupContract.Consulta consulta,
        DbConnection connection,DbTransaction transaction,ZipArchive zip,long maxBytes,CancellationToken ct);
}
public sealed class TenantBackupSnapshotWriter(TenantBackupContract contract,ITenantBackupAttachmentWriter adjuntos)
{
    public sealed record Adjunto(string Tabla,string Registro,string Ruta,string Tipo,long Bytes,string Sha256,int Orden);
    public sealed record Tabla(string Nombre,long Filas,string Sha256,bool SoloReferencia);
    public sealed record Manifiesto(int Version,int EmpresaId,DateTime GeneradoUtc,string Migracion,string Frecuencia,IReadOnlyList<Tabla> Tablas,IReadOnlyList<Adjunto> Adjuntos);
    // Sólo un trabajo previamente autorizado puede llamar este método. La conexión
    // se crea con una cuenta exclusivamente SELECT, sin privilegios de escritura.
    public async Task<Manifiesto> EscribirZipAsync(DbConnection connection,TrabajoRespaldoEmpresa trabajo,string lease,DateTime ahoraUtc,Stream destino,long maxBytes,CancellationToken ct)
    {
        var tenant=StorageTenantContext.DesdeTrabajoRespaldo(trabajo,lease,ahoraUtc);var empresa=tenant.EmpresaId;
        if(empresa<=0||maxBytes<=0)throw new ArgumentException("Respaldo fuera de alcance.");
        if(connection.State!=ConnectionState.Open)await connection.OpenAsync(ct);
        await using var tx=await connection.BeginTransactionAsync(IsolationLevel.RepeatableRead,ct);
        try
        {
            var schema=await LeerEsquemaAsync(connection,tx,ct);
            var migracion=await MigracionAsync(connection,tx,ct);
            var consultas=contract.Preparar(schema,migracion);
            if(!await EmpresaActivaAsync(connection,tx,empresa,ct))throw new InvalidOperationException("Empresa no habilitada.");
            var tablas=new List<Tabla>();var attachments=new List<Adjunto>();long total=0;
            using(var zip=new ZipArchive(destino,ZipArchiveMode.Create,leaveOpen:true))
            {
                foreach(var q in consultas)
                {
                    var entry=zip.CreateEntry("datos/"+q.Tabla+".jsonl",CompressionLevel.Optimal);
                    long filas=0;
                    using var hash=IncrementalHash.CreateHash(HashAlgorithmName.SHA256);
                    await using(var file=entry.Open())
                    await using(var cmd=CrearComando(connection,tx,q.Sql,empresa))
                    await using(var reader=await cmd.ExecuteReaderAsync(CommandBehavior.SequentialAccess,ct))
                    {
                        if(reader.FieldCount!=q.Columnas.Count)throw new InvalidOperationException("Columnas de respaldo no coinciden.");
                        for(int i=0;i<reader.FieldCount;i++)if(reader.GetName(i)!=q.Columnas[i])throw new InvalidOperationException("Identidad de columna no confirmada.");
                        while(await reader.ReadAsync(ct))
                        {
                            var row=new Dictionary<string,object?>(reader.FieldCount,StringComparer.Ordinal);
                            for(int i=0;i<reader.FieldCount;i++)row[reader.GetName(i)]=await reader.IsDBNullAsync(i,ct)?null:reader.GetValue(i);
                            var bytes=JsonSerializer.SerializeToUtf8Bytes(row);
                            if(bytes.Length>16*1024*1024)throw new InvalidOperationException("Fila excede tamaño máximo de respaldo.");
                            total=checked(total+bytes.Length+1);if(total>maxBytes)throw new InvalidOperationException("Cuota de copia excedida.");
                            hash.AppendData(bytes);hash.AppendData(new byte[]{10});
                            await file.WriteAsync(bytes,ct);await file.WriteAsync(new byte[]{10},ct);filas++;
                            CryptographicOperations.ZeroMemory(bytes);
                        }
                    }
                    tablas.Add(new(q.Tabla,filas,Convert.ToHexString(hash.GetHashAndReset()).ToLowerInvariant(),q.SoloReferencia));
                    if(q.Adjuntos is not null)
                    {
                        var escritos=await adjuntos.EscribirAsync(tenant,q,connection,tx,zip,maxBytes-total,ct);
                        foreach(var archivo in escritos)
                        {
                            if(archivo.Tabla!=q.Tabla||archivo.Bytes<=0||archivo.Sha256.Length!=64||!archivo.Ruta.StartsWith("adjuntos/"+q.Tabla+"/",StringComparison.Ordinal)||
                                archivo.Ruta.Contains("..")||archivo.Ruta.Contains('\\')||attachments.Any(x=>x.Ruta==archivo.Ruta))
                                throw new InvalidOperationException("Referencia de archivo de respaldo no válida.");
                            total=checked(total+archivo.Bytes);if(total>maxBytes)throw new InvalidOperationException("Cuota de archivos excedida.");
                            attachments.Add(archivo);
                        }
                    }
                }
                var manifest=new Manifiesto(2,empresa,DateTime.UtcNow,migracion,contract.Frecuencia,tablas,attachments);
                await using(var output=zip.CreateEntry("manifiesto.json",CompressionLevel.Optimal).Open())
                    await JsonSerializer.SerializeAsync(output,manifest,cancellationToken:ct);
                await tx.CommitAsync(ct);
                return manifest;
            }
        }
        catch{try{await tx.RollbackAsync(CancellationToken.None);}catch{ /* preserva el resultado original: nunca publicar una copia parcial */}throw;}
    }
    private static DbCommand CrearComando(DbConnection c,DbTransaction tx,string sql,int? empresa=null)
    {
        var cmd=c.CreateCommand();cmd.Transaction=tx;cmd.CommandText=sql;cmd.CommandTimeout=120;
        if(empresa is int id){var p=cmd.CreateParameter();p.ParameterName="@empresa";p.DbType=DbType.Int32;p.Value=id;cmd.Parameters.Add(p);}
        return cmd;
    }
    private static async Task<IReadOnlyDictionary<string,IReadOnlyList<string>>> LeerEsquemaAsync(DbConnection c,DbTransaction tx,CancellationToken ct)
    {
        await using var cmd=CrearComando(c,tx,"SELECT TABLE_NAME,COLUMN_NAME FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=DATABASE() ORDER BY TABLE_NAME,ORDINAL_POSITION");
        await using var reader=await cmd.ExecuteReaderAsync(ct);
        var d=new Dictionary<string,List<string>>(StringComparer.Ordinal);
        while(await reader.ReadAsync(ct))
        {
            var t=reader.GetString(0);if(!d.TryGetValue(t,out var cols))d[t]=cols=[];
            cols.Add(reader.GetString(1));
        }
        return d.ToDictionary(x=>x.Key,x=>(IReadOnlyList<string>)x.Value,StringComparer.Ordinal);
    }
    private static async Task<string> MigracionAsync(DbConnection c,DbTransaction tx,CancellationToken ct)
    {
        await using var cmd=CrearComando(c,tx,"SELECT MigrationId FROM `__EFMigrationsHistory` ORDER BY MigrationId DESC LIMIT 1");
        return (await cmd.ExecuteScalarAsync(ct)) as string??throw new InvalidOperationException("Historial de migración ausente.");
    }
    private static async Task<bool> EmpresaActivaAsync(DbConnection c,DbTransaction tx,int empresa,CancellationToken ct)
    {
        await using var cmd=CrearComando(c,tx,"SELECT COUNT(*) FROM Empresas WHERE Id=@empresa AND Activa=1 AND Eliminado=0",empresa);
        return Convert.ToInt64(await cmd.ExecuteScalarAsync(ct))==1;
    }
}
