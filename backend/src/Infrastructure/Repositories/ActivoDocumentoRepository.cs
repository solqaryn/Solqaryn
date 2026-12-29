using System.Data;
using System.Data.Common;
using System.Globalization;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Storage;
using MySql.Data.MySqlClient;
using Solqaryn.Application.Exceptions;
using Solqaryn.Application.Interfaces;
using Solqaryn.Domain.Enums;
using Solqaryn.Infrastructure.Persistence;

namespace Solqaryn.Infrastructure.Repositories;

public sealed class ActivoDocumentoRepository(AppDbContext db,IAuditoriaService auditoria,TimeProvider hora):IActivoDocumentoRepository
{
    private const string Cols="Id,EmpresaId,ActivoFijoId,Tipo,Nombre,Mime,Bytes,Sha256,Estado,FechaCreacion,RetenerHastaUtc,FechaRetiro,CreadoPorUsuarioId,RetiradoPorUsuarioId";
    private const string Table=" FROM ActivosFijosDocumentos WHERE EmpresaId=@e AND ActivoFijoId=@a";
    private void Scope(StorageTenantContext t,int activo)
    {
        if(t.SoloLecturaRespaldo||t.EmpresaId<=0||t.UsuarioId<=0||activo<=0||db.AuthorizedEmpresaId!=t.EmpresaId)
            throw new ForbiddenAccessException("Empresa patrimonial no autorizada.");
    }
    private DbCommand Cmd(string sql,params (string,object?)[] parms)
    {
        var cmd=db.Database.GetDbConnection().CreateCommand();cmd.CommandText=sql;
        if(db.Database.CurrentTransaction is { } tx)cmd.Transaction=tx.GetDbTransaction();
        foreach(var (n,v) in parms){var p=cmd.CreateParameter();p.ParameterName=n;p.Value=v??DBNull.Value;cmd.Parameters.Add(p);}
        return cmd;
    }
    private static ActivoDocumento Map(DbDataReader r)=>new(r.GetString(0),r.GetInt32(1),r.GetInt32(2),r.GetInt32(3),
        r.GetString(4),r.GetString(5),Convert.ToInt64(r.GetValue(6),CultureInfo.InvariantCulture),r.GetString(7),r.GetInt32(8),
        r.GetDateTime(9),r.GetDateTime(10),r.IsDBNull(11)?null:r.GetDateTime(11),r.GetInt32(12),r.IsDBNull(13)?null:r.GetInt32(13));
    private async Task<List<ActivoDocumento>> Query(string sql,CancellationToken ct,params (string,object?)[] args)
    {
        var cn=db.Database.GetDbConnection();var own=cn.State!=ConnectionState.Open;if(own)await cn.OpenAsync(ct);
        try{await using var cmd=Cmd(sql,args);await using var rd=await cmd.ExecuteReaderAsync(ct);var rows=new List<ActivoDocumento>();
            while(await rd.ReadAsync(ct))rows.Add(Map(rd));return rows;}
        finally{if(own)await cn.CloseAsync();}
    }
    private async Task<long> Scalar(string sql,CancellationToken ct,params (string,object?)[] args)
    {
        var cn=db.Database.GetDbConnection();var own=cn.State!=ConnectionState.Open;if(own)await cn.OpenAsync(ct);
        try{await using var cmd=Cmd(sql,args);return Convert.ToInt64(await cmd.ExecuteScalarAsync(ct),CultureInfo.InvariantCulture);}
        finally{if(own)await cn.CloseAsync();}
    }
    private async Task Write(string sql,CancellationToken ct,params (string,object?)[] args)
    {
        if(db.Database.CurrentTransaction is null)throw new InvalidOperationException("Documento sin transacción.");
        await using var cmd=Cmd(sql,args);if(await cmd.ExecuteNonQueryAsync(ct)!=1)throw new ConflictException("Documento patrimonial actualizado; recarga.");
    }
    public async Task<bool> ExisteActivoAsync(StorageTenantContext t,int activo,bool habilitado,CancellationToken ct)
    {
        Scope(t,activo);
        return await Scalar("SELECT COUNT(*) FROM ActivosFijos WHERE EmpresaId=@e AND Id=@a"+(habilitado?" AND Activo=1":""),ct,("@e",t.EmpresaId),("@a",activo))==1;
    }
    public async Task<IReadOnlyList<ActivoDocumento>> ListarAsync(StorageTenantContext t,int activo,CancellationToken ct)
    {
        Scope(t,activo);
        return await Query("SELECT "+Cols+Table+" ORDER BY FechaCreacion DESC,Id LIMIT 100",ct,("@e",t.EmpresaId),("@a",activo));
    }
    public async Task<ActivoDocumento?> ObtenerAsync(StorageTenantContext t,int activo,string id,CancellationToken ct)
    {
        Scope(t,activo);
        return (await Query("SELECT "+Cols+Table+" AND Id=@id",ct,("@e",t.EmpresaId),("@a",activo),("@id",id))).SingleOrDefault();
    }
    private async Task<T> Tx<T>(StorageTenantContext t,int activo,bool habilitado,Func<CancellationToken,Task> auth,Func<Task<T>> op,CancellationToken ct)
    {
        Scope(t,activo);await using var tx=await db.Database.BeginTransactionAsync(IsolationLevel.ReadCommitted,ct);
        try{
            var owner=await Scalar("SELECT Id FROM ActivosFijos WHERE EmpresaId=@e AND Id=@a"+(habilitado?" AND Activo=1":"")+" FOR UPDATE",ct,("@e",t.EmpresaId),("@a",activo));
            if(owner!=activo)throw new ForbiddenAccessException("Activo patrimonial no disponible.");
            await auth(ct);Scope(t,activo);
            var result=await op();await tx.CommitAsync(ct);return result;
        }catch(MySqlException ex) when(ex.Number is 1062 or 1205 or 1213){throw new ConflictException("Documento patrimonial modificado; recarga.");}
    }
    private async Task<ActivoDocumento?> Bloqueado(StorageTenantContext t,int activo,string id,CancellationToken ct)=>
        (await Query("SELECT "+Cols+Table+" AND Id=@id FOR UPDATE",ct,("@e",t.EmpresaId),("@a",activo),("@id",id))).SingleOrDefault();
    private Task Audit(ActivoDocumento? anterior,ActivoDocumento nuevo,string texto)=>
        auditoria.RegistrarEstrictoAsync(ModuloSistema.ActivosFijos,AccionPermiso.Editar,texto,nuevo.ActivoFijoId,"ActivoFijoDocumento",
            anterior is null?null:new{anterior.Id,anterior.Estado},new{nuevo.Id,nuevo.Estado,nuevo.Tipo,nuevo.Bytes,nuevo.Sha256});
    private static bool Misma(ActivoDocumento a,ActivoDocumento b)=>a.EmpresaId==b.EmpresaId&&a.ActivoFijoId==b.ActivoFijoId&&
        a.Id==b.Id&&a.Tipo==b.Tipo&&a.Nombre==b.Nombre&&a.Mime==b.Mime&&a.Bytes==b.Bytes&&a.Sha256==b.Sha256&&a.CreadoPorUsuarioId==b.CreadoPorUsuarioId;
    public Task<ActivoDocumento> ReservarAsync(StorageTenantContext t,int activo,ActivoDocumentoUpload u,EvidenciaLotePreparada archivo,Func<CancellationToken,Task> auth,CancellationToken ct)=>
        Tx(t,activo,true,auth,async()=>{
            var anterior=await Bloqueado(t,activo,u.Id,ct);
            if(anterior is not null){
                if(anterior.Estado is not (0 or 1)||anterior.CreadoPorUsuarioId!=t.UsuarioId||anterior.Tipo!=u.Tipo||
                   anterior.Nombre!=u.Nombre||anterior.Mime!=archivo.Mime||anterior.Bytes!=archivo.Contenido.Length||anterior.Sha256!=archivo.Sha256||
                   (anterior.RetenerHastaUtc-anterior.FechaCreacion).TotalDays!=u.RetencionDias)
                    throw new ConflictException("Identificador documental ya usado.");
                return anterior;
            }
            if(await Scalar("SELECT COUNT(*) FROM ActivosFijosDocumentos WHERE EmpresaId=@e AND ActivoFijoId=@a",ct,("@e",t.EmpresaId),("@a",activo))>=100)
                throw new BusinessRuleException("Se alcanzó el máximo de anexos históricos para este activo.");
            var creada=hora.GetUtcNow().UtcDateTime;creada=new DateTime(creada.Ticks/10*10,DateTimeKind.Utc);
            await Write("""
                INSERT INTO ActivosFijosDocumentos(Id,EmpresaId,ActivoFijoId,Tipo,Nombre,Mime,Bytes,Sha256,Estado,FechaCreacion,RetenerHastaUtc,CreadoPorUsuarioId)
                VALUES(@id,@e,@a,@tipo,@nombre,@mime,@bytes,@sha,0,@fecha,@hasta,@u)
                """,ct,("@id",u.Id),("@e",t.EmpresaId),("@a",activo),("@tipo",u.Tipo),("@nombre",u.Nombre),("@mime",archivo.Mime),
                ("@bytes",archivo.Contenido.Length),("@sha",archivo.Sha256),("@fecha",creada),("@hasta",creada.AddDays(u.RetencionDias)),("@u",t.UsuarioId));
            var row=await Bloqueado(t,activo,u.Id,ct)??throw new InvalidOperationException("Reserva documental no persistida.");
            await Audit(null,row,"Reserva de anexo patrimonial privado.");return row;
        },ct);
    public Task<ActivoDocumento> ConfirmarAsync(StorageTenantContext t,ActivoDocumento doc,Func<ActivoDocumento,CancellationToken,Task> subir,Func<CancellationToken,Task> auth,CancellationToken ct)=>
        Tx(t,doc.ActivoFijoId,true,auth,async()=>{
            var anterior=await Bloqueado(t,doc.ActivoFijoId,doc.Id,ct);
            if(anterior is null||!Misma(anterior,doc)||anterior.CreadoPorUsuarioId!=t.UsuarioId||anterior.Estado is not(0 or 1))throw new ConflictException("Reserva documental incompatible.");
            if(anterior.Estado==1)return anterior;
            await subir(anterior,ct);await auth(ct);
            await Write("UPDATE ActivosFijosDocumentos SET Estado=1 WHERE EmpresaId=@e AND ActivoFijoId=@a AND Id=@id AND Estado=0",ct,("@e",t.EmpresaId),("@a",doc.ActivoFijoId),("@id",doc.Id));
            var row=await Bloqueado(t,doc.ActivoFijoId,doc.Id,ct)??throw new InvalidOperationException("Documento no confirmado.");await Audit(anterior,row,"Anexo patrimonial privado confirmado.");return row;
        },ct);
    public Task<ActivoDocumento> IniciarRetiroAsync(StorageTenantContext t,ActivoDocumento doc,Func<CancellationToken,Task> auth,CancellationToken ct)=>
        Tx(t,doc.ActivoFijoId,false,auth,async()=>{
            var anterior=await Bloqueado(t,doc.ActivoFijoId,doc.Id,ct);
            if(anterior is null||!Misma(anterior,doc))throw new ConflictException("Documento incompatible.");
            if(anterior.Estado is 2 or 3)return anterior;
            if(anterior.Estado==1&&hora.GetUtcNow().UtcDateTime<anterior.RetenerHastaUtc)throw new BusinessRuleException("Retención documental vigente.");
            await Write("UPDATE ActivosFijosDocumentos SET Estado=2,FechaRetiro=UTC_TIMESTAMP(6),RetiradoPorUsuarioId=@u WHERE EmpresaId=@e AND ActivoFijoId=@a AND Id=@id AND Estado IN(0,1)",ct,("@e",t.EmpresaId),("@a",doc.ActivoFijoId),("@id",doc.Id),("@u",t.UsuarioId));
            var row=await Bloqueado(t,doc.ActivoFijoId,doc.Id,ct)??throw new InvalidOperationException("Retiro no reservado.");await Audit(anterior,row,"Retiro patrimonial reservado.");return row;
        },ct);
    public Task<ActivoDocumento> TerminarRetiroAsync(StorageTenantContext t,ActivoDocumento doc,Func<CancellationToken,Task> auth,CancellationToken ct)=>
        Tx(t,doc.ActivoFijoId,false,auth,async()=>{
            var anterior=await Bloqueado(t,doc.ActivoFijoId,doc.Id,ct);
            if(anterior is null||!Misma(anterior,doc)||anterior.Estado is not(2 or 3))throw new ConflictException("Retiro incompatible.");
            if(anterior.Estado==3)return anterior;
            await Write("UPDATE ActivosFijosDocumentos SET Estado=3 WHERE EmpresaId=@e AND ActivoFijoId=@a AND Id=@id AND Estado=2",ct,("@e",t.EmpresaId),("@a",doc.ActivoFijoId),("@id",doc.Id));
            var row=await Bloqueado(t,doc.ActivoFijoId,doc.Id,ct)??throw new InvalidOperationException("Retiro no confirmado.");await Audit(anterior,row,"Retiro patrimonial R2 confirmado.");return row;
        },ct);
}
