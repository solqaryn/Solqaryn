// AUTH-03: candidato local, pendiente de validación causal en QA.
// histórico primero; no habilitar raw lookup de payload ni ignorar filtros.
using System.Data;
using System.Data.Common;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Storage;
using Solqaryn.Domain.Entities;
using Solqaryn.Domain.Security;
using Solqaryn.Infrastructure.Persistence;

namespace Solqaryn.Infrastructure.Services;
internal sealed record PropietarioReferenciaRecuperacion(PropietarioRecuperacion Propietario,CanalContactoRecuperacion Canal);

internal sealed class RecuperacionBloqueos(AppDbContext db)
{
    private DbCommand Comando(string sql)
    {
        if(db.Database.ProviderName?.Contains("MySQL",StringComparison.OrdinalIgnoreCase)!=true)
            throw new InvalidOperationException("Motor de recuperación requiere el proveedor MySQL acreditado.");
        var tx=db.Database.CurrentTransaction?.GetDbTransaction()??throw new InvalidOperationException("Falta transacción de recuperación.");
        var cmd=db.Database.GetDbConnection().CreateCommand();
        cmd.Transaction=tx;cmd.CommandText=sql;return cmd;
    }
    private static void Parametro(DbCommand c,string nombre,object valor,DbType tipo)
    {
        var p=c.CreateParameter();p.ParameterName=nombre;p.DbType=tipo;p.Value=valor;c.Parameters.Add(p);
    }
    // Lookup de la referencia opaca y contexto ya acreditado. Leer exclusivamente
    // IDs de autoridad y canal, nunca destino, prueba, HMAC ni password.
    // No mutar antes de resolver dueño único y bloquearlo. Revalidar bajo lock:
    // la referencia puede haber sido consumida o quedar invalidada concurrentemente.
    public async Task<PropietarioReferenciaRecuperacion?> IdentificarAsync(ContextoRutaRecuperacion contexto,
        Guid referencia,CancellationToken ct)
    {
        if(referencia==Guid.Empty)return null;
        var hash=contexto.Huella();
        var encontrados=new List<PropietarioReferenciaRecuperacion>(2);
        await using(var cmd=Comando("SELECT UsuarioId,Canal FROM UsuarioRecuperacionDesafios WHERE Id=@id AND EmpresaEntradaId=@entrada AND OrigenCanonicoHash=@hash LIMIT 2"))
        {
            Parametro(cmd,"@id",referencia.ToString("D"),DbType.String);
            Parametro(cmd,"@entrada",contexto.EmpresaEntrada,DbType.Int32);
            Parametro(cmd,"@hash",hash,DbType.Binary);
            await using var r=await cmd.ExecuteReaderAsync(ct);
            while(await r.ReadAsync(ct))
            {
                var canal=(CanalContactoRecuperacion)r.GetInt32(1);
                if(!Enum.IsDefined(canal))throw new InvalidOperationException("Contrato de canal inválido.");
                encontrados.Add(new(new(r.GetInt32(0),null,null),canal));
            }
        }
        if(contexto.Origen==OrigenRecuperacion.Publica)
        {
            await using var cmd=Comando("SELECT CuentaClienteId,Canal FROM CuentaClienteRecuperacionDesafios WHERE Id=@id AND EmpresaId=@entrada AND EmpresaEntradaId=@entrada AND OrigenCanonicoHash=@hash LIMIT 2");
            Parametro(cmd,"@id",referencia.ToString("D"),DbType.String);
            Parametro(cmd,"@entrada",contexto.EmpresaEntrada,DbType.Int32);
            Parametro(cmd,"@hash",hash,DbType.Binary);
            await using var r=await cmd.ExecuteReaderAsync(ct);
            while(await r.ReadAsync(ct))
            {
                var canal=(CanalContactoRecuperacion)r.GetInt32(1);
                if(!Enum.IsDefined(canal))throw new InvalidOperationException("Contrato de canal inválido.");
                encontrados.Add(new(new(null,contexto.EmpresaEntrada,r.GetInt32(0)),canal));
            }
        }
        return encontrados.Count==1?encontrados[0]:null;
    }
    // Mismo orden de locking que AUTH02: dueño primero, política global luego.
    public async Task<bool> BloquearPropietarioAsync(PropietarioRecuperacion p,CancellationToken ct)
    {
        bool cliente=p.CuentaClienteId.HasValue;
        if(cliente?p.EmpresaId is not >0||p.CuentaClienteId is not >0||p.UsuarioId.HasValue
            :p.UsuarioId is not >0||p.EmpresaId.HasValue)return false;
        await using var cmd=Comando(cliente?
            "SELECT Id FROM TiendaCuentasCliente WHERE EmpresaId=@empresa AND Id=@id FOR UPDATE":
            "SELECT Id FROM Usuarios WHERE Id=@id FOR UPDATE");
        Parametro(cmd,"@id",cliente?p.CuentaClienteId!.Value:p.UsuarioId!.Value,DbType.Int32);
        if(cliente)Parametro(cmd,"@empresa",p.EmpresaId!.Value,DbType.Int32);
        return await cmd.ExecuteScalarAsync(ct) is not null;
    }
    public async Task BloquearPoliticaCompartidaAsync(PropositoIntento proposito,CancellationToken ct)
    {
        if(proposito is not (PropositoIntento.SolicitudRecuperacion or PropositoIntento.ComprobanteRecuperacion))
            throw new InvalidOperationException("Propósito de recuperación inválido.");
        await using var cmd=Comando("SELECT Proposito FROM PoliticasIntentosGlobales WHERE Proposito=@proposito FOR SHARE");
        Parametro(cmd,"@proposito",(int)proposito,DbType.Int32);
        if(await cmd.ExecuteScalarAsync(ct) is null)throw new InvalidOperationException("Política de recuperación no disponible.");
    }
}
