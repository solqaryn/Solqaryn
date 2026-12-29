using System.Data;
using System.Data.Common;
using System.Globalization;
using System.Security.Cryptography;
using System.Text;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Storage;
using Solqaryn.Application.Exceptions;
using Solqaryn.Domain.ValueObjects;
using Solqaryn.Infrastructure.Persistence;

namespace Solqaryn.Infrastructure.Repositories;

/// <summary>
/// Transacción de evento de pasarela sobre intención persistida. Candidato sin DI ni endpoint.
/// El llamador debe tener ámbito empresarial acreditado y aportar evidencia del verificador
/// y consulta autenticada de la misma cuenta; no se acepta body o identidad HTTP directa.
/// </summary>
public sealed class PagoSandboxEventoRepository(AppDbContext db,TimeProvider hora)
{
    private sealed record Intencion(string Id,string Ern,decimal Importe,string Moneda,EstadoPagoExterno Estado,long Version,
        byte[] TokenSha,byte[]? ReferenciaSha);
    private sealed record EventoPrevio(string IntencionId,byte[] EventoSha,byte[] NotificacionSha,byte[] CuerpoSha);
    private static byte[] Hash(string value)=>SHA256.HashData(Encoding.UTF8.GetBytes(value));
    private static bool Igual(byte[] a,byte[] b)=>CryptographicOperations.FixedTimeEquals(a,b);
    private static int I(DbDataReader r,int i)=>Convert.ToInt32(r.GetValue(i),CultureInfo.InvariantCulture);
    private static long L(DbDataReader r,int i)=>Convert.ToInt64(r.GetValue(i),CultureInfo.InvariantCulture);
    private static byte[] B(DbDataReader r,int i)=>(byte[])r.GetValue(i);

    public async Task<DecisionPagoExterno> RegistrarAsync(EvidenciaPagoExterno evento,ConsultaPagoExterno consulta,CancellationToken ct=default)
    {
        ArgumentNullException.ThrowIfNull(evento);
        ArgumentNullException.ThrowIfNull(consulta);
        var alcance=evento.Alcance;
        if(alcance is null||alcance.EmpresaId<=0||db.AuthorizedEmpresaId!=alcance.EmpresaId||
            alcance.CuentaProveedorId==Guid.Empty||consulta.Alcance!=alcance)
            throw new ForbiddenAccessException("Ámbito sandbox no autorizado.");
        if(!PagoExternoSandbox.Identificador(evento.Token,128)||!PagoExternoSandbox.Identificador(evento.Ern,64)||
            !PagoExternoSandbox.Identificador(evento.EventoId,128)||!PagoExternoSandbox.Identificador(evento.NotificacionId,128)||
            !PagoExternoSandbox.Huella(evento.HuellaCuerpo))
            return new(AccionPagoExterno.Rechazar,EstadoPagoExterno.Pendiente);
        var empresa=alcance.EmpresaId;var cuenta=alcance.CuentaProveedorId.ToString("N");
        var token=Hash(evento.Token);var eventoHash=Hash(evento.EventoId);var notificacionHash=Hash(evento.NotificacionId!);
        var cuerpo=Convert.FromHexString(evento.HuellaCuerpo);
        await using var tx=await db.Database.BeginTransactionAsync(IsolationLevel.ReadCommitted,ct);
        var actual=(await Query("""
            SELECT Id,Ern,ImporteCobro,Moneda,Estado,Version,TokenSha256,ReferenciaSha256
            FROM IntencionesPagoSandbox WHERE EmpresaId=@e AND CuentaId=@c AND TokenSha256=@token AND EstadoRegistro=2 FOR UPDATE
            """,r=>new Intencion(r.GetString(0),r.GetString(1),r.GetDecimal(2),r.GetString(3),(EstadoPagoExterno)I(r,4),L(r,5),B(r,6),r.IsDBNull(7)?null:B(r,7)),ct,
            ("@e",empresa),("@c",cuenta),("@token",token))).SingleOrDefault();
        if(actual is null||!Igual(actual.TokenSha,token)||actual.Ern!=evento.Ern)
            return new(AccionPagoExterno.Rechazar,EstadoPagoExterno.Pendiente);

        var previos=await Query("""
            SELECT IntencionId,EventoSha256,NotificacionSha256,CuerpoSha256 FROM EventosPagoSandbox
            WHERE EmpresaId=@e AND CuentaId=@c AND (EventoSha256=@ev OR NotificacionSha256=@no) FOR UPDATE
            """,r=>new EventoPrevio(r.GetString(0),B(r,1),B(r,2),B(r,3)),ct,
            ("@e",empresa),("@c",cuenta),("@ev",eventoHash),("@no",notificacionHash));
        if(previos.Count!=0)
        {
            var repetido=previos.Count==1&&previos[0].IntencionId==actual.Id&&Igual(previos[0].EventoSha,eventoHash)&&Igual(previos[0].CuerpoSha,cuerpo);
            // Mismo evento con mismo cuerpo, aun si el proveedor retransmite otra notificación.
            // Una notificación que corresponde a otro evento o contenido distinto siempre es conflicto.
            await tx.CommitAsync(ct);
            return new(repetido?AccionPagoExterno.Ignorar:AccionPagoExterno.Rechazar,actual.Estado);
        }

        byte[]? referencia=evento.Referencia is null?null:Hash(evento.Referencia);
        if(actual.ReferenciaSha is not null && (evento.Estado is EstadoRespuestaPasarela.Completado or EstadoRespuestaPasarela.Revocado) &&
            (referencia is null||!Igual(actual.ReferenciaSha,referencia)))
            return new(AccionPagoExterno.Rechazar,actual.Estado);
        var decision=PagoExternoSandbox.EvaluarSnapshot(alcance,actual.Ern,actual.Importe,actual.Moneda,
            evento.Token,actual.Estado,evento,consulta,actual.ReferenciaSha is null?null:evento.Referencia);
        if(decision.Accion is AccionPagoExterno.Rechazar or AccionPagoExterno.EsperarConsulta)return decision;
        var cambia=decision.Estado!=actual.Estado;
        var siguiente=cambia?checked(actual.Version+1):actual.Version;
        var accion=decision.Accion switch{AccionPagoExterno.Ignorar=>0,AccionPagoExterno.Aplicar=>1,AccionPagoExterno.Conciliar=>2,
            _=>throw new InvalidOperationException("Decisión externa inválida.")};
        if(await Exec("""
            INSERT INTO EventosPagoSandbox(EmpresaId,CuentaId,IntencionId,EventoSha256,NotificacionSha256,CuerpoSha256,
              TokenSha256,ReferenciaSha256,Importe,Moneda,EstadoNotificacion,EstadoConsulta,EstadoOrigen,EstadoResultado,
              VersionOrigen,VersionResultado,Accion,RecibidoUtc)
            VALUES(@e,@c,@id,@ev,@no,@body,@token,@referencia,@importe,@moneda,@en,@ec,@eo,@er,@vo,@vr,@ac,@fecha)
            """,ct,("@e",empresa),("@c",cuenta),("@id",actual.Id),("@ev",eventoHash),("@no",notificacionHash),("@body",cuerpo),
            ("@token",token),("@referencia",referencia),("@importe",evento.Importe),("@moneda",evento.Moneda),
            ("@en",(int)evento.Estado),("@ec",(int)consulta.Estado),("@eo",(int)actual.Estado),("@er",(int)decision.Estado),
            ("@vo",actual.Version),("@vr",siguiente),("@ac",accion),("@fecha",hora.GetUtcNow().UtcDateTime))!=1)
            throw new InvalidOperationException("Evento sandbox no persistido.");
        if(cambia)
        {
            var referenciaNueva=decision.Estado is EstadoPagoExterno.CompletadoProveedor or EstadoPagoExterno.RevocadoPorConciliar
                ?referencia:actual.ReferenciaSha;
            if(await Exec("""
                UPDATE IntencionesPagoSandbox SET Estado=@estado,Version=@nueva,ReferenciaSha256=@ref
                WHERE EmpresaId=@e AND CuentaId=@c AND Id=@id AND Estado=@anterior AND Version=@version
                """,ct,("@estado",(int)decision.Estado),("@nueva",siguiente),("@ref",referenciaNueva),("@e",empresa),("@c",cuenta),
                ("@id",actual.Id),("@anterior",(int)actual.Estado),("@version",actual.Version))!=1)
                throw new InvalidOperationException("Conflicto de versión sandbox.");
        }
        await tx.CommitAsync(ct);
        return decision;
    }

    private DbCommand Command(string sql,(string,object?)[] args)
    {
        var tx=db.Database.CurrentTransaction??throw new InvalidOperationException("Operación sandbox sin transacción.");
        var cmd=db.Database.GetDbConnection().CreateCommand();
        cmd.CommandText=sql;cmd.Transaction=tx.GetDbTransaction();
        foreach(var (name,value) in args){var p=cmd.CreateParameter();p.ParameterName=name;p.Value=value??DBNull.Value;cmd.Parameters.Add(p);}
        return cmd;
    }
    private async Task<List<T>> Query<T>(string sql,Func<DbDataReader,T> map,CancellationToken ct,params (string,object?)[] args)
    {
        await using var cmd=Command(sql,args);await using var reader=await cmd.ExecuteReaderAsync(ct);
        var list=new List<T>();while(await reader.ReadAsync(ct))list.Add(map(reader));return list;
    }
    private async Task<int> Exec(string sql,CancellationToken ct,params (string,object?)[] args)
    {await using var cmd=Command(sql,args);return await cmd.ExecuteNonQueryAsync(ct);}
}
