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
internal sealed record PistaEntregaRecuperacion(PropietarioRecuperacion Propietario,int Entrada,Guid Desafio);
internal sealed record PropietarioReferenciaRecuperacion(PropietarioRecuperacion Propietario,CanalContactoRecuperacion Canal);
internal sealed record PistaSesionRecuperacion(PropietarioRecuperacion Propietario,CanalContactoRecuperacion Canal,Guid Desafio);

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
    // Sólo descubre la FK de la sesión opaca en el origen acreditado. No lee su secreto ni concede acceso al titular.
    public async Task<PistaSesionRecuperacion?> IdentificarSesionAsync(ContextoRutaRecuperacion contexto, Guid sesion, CancellationToken ct)
    {
        if(sesion==Guid.Empty)return null;
        var hash=contexto.Huella();
        var encontrados=new List<PistaSesionRecuperacion>(2);
        foreach(bool cliente in new[]{false,true})
        {
            if(cliente&&contexto.Origen!=OrigenRecuperacion.Publica)continue;
            string sql=cliente?
                "SELECT s.CuentaClienteId,d.Canal,d.Id FROM CuentaClienteRecuperacionSesiones s JOIN CuentaClienteRecuperacionDesafios d ON s.EmpresaId=d.EmpresaId AND s.CuentaClienteId=d.CuentaClienteId AND s.DesafioId=d.Id WHERE s.Id=@id AND d.EmpresaId=@entrada AND d.EmpresaEntradaId=@entrada AND d.OrigenCanonicoHash=@hash LIMIT 2":
                "SELECT s.UsuarioId,d.Canal,d.Id FROM UsuarioRecuperacionSesiones s JOIN UsuarioRecuperacionDesafios d ON s.UsuarioId=d.UsuarioId AND s.DesafioId=d.Id WHERE s.Id=@id AND d.EmpresaEntradaId=@entrada AND d.OrigenCanonicoHash=@hash LIMIT 2";
            await using var cmd=Comando(sql);
            Parametro(cmd,"@id",sesion.ToString("D"),DbType.String);
            Parametro(cmd,"@entrada",contexto.EmpresaEntrada,DbType.Int32);
            Parametro(cmd,"@hash",hash,DbType.Binary);
            await using var lector=await cmd.ExecuteReaderAsync(ct);
            while(await lector.ReadAsync(ct))
            {
                var canal=(CanalContactoRecuperacion)lector.GetInt32(1);
                if(!Enum.IsDefined(canal))return null;
                var p=cliente?new PropietarioRecuperacion(null,contexto.EmpresaEntrada,lector.GetInt32(0)):new(lector.GetInt32(0),null,null);
                encontrados.Add(new(p,canal,Guid.Parse(lector.GetValue(2).ToString()!)));
            }
        }
        return encontrados.Count==1?encontrados[0]:null;
    }
    // La lista de trabajo no contiene destinatarios, pruebas ni payloads.
    // Una pista puede quedar obsoleta; sólo otorga derecho a intentar el lock
    // y verificar nuevamente el desafío, contacto, ruta y revisión.
    public async Task<IReadOnlyList<PistaEntregaRecuperacion>> DescubrirEntregaAsync(CanalContactoRecuperacion canal,DateTime now,CancellationToken ct)
    {
        if(!db.ProcesoEntregaRecuperacionAcreditable||canal is not (CanalContactoRecuperacion.Correo or CanalContactoRecuperacion.WhatsApp or CanalContactoRecuperacion.Sms)||now.Kind!=DateTimeKind.Utc)
            throw new InvalidOperationException("Proceso de recuperación no acreditado.");
        var lista=new List<PistaEntregaRecuperacion>(32);
        foreach(bool cliente in new[]{false,true})
        {
            string sql=cliente?
                "SELECT d.EmpresaId,d.CuentaClienteId,d.EmpresaEntradaId,d.Id FROM CuentaClienteRecuperacionDesafios d JOIN CuentaClienteRecuperacionOutbox o ON d.EmpresaId=o.EmpresaId AND d.CuentaClienteId=o.CuentaClienteId AND d.Id=o.DesafioId WHERE d.Canal=@canal AND ((o.Estado=1 AND o.NoAntesUtc<=@now) OR (o.Estado=2 AND o.LeaseHastaUtc<=@now)) ORDER BY o.NoAntesUtc,d.Id LIMIT 16":
                "SELECT 0,d.UsuarioId,d.EmpresaEntradaId,d.Id FROM UsuarioRecuperacionDesafios d JOIN UsuarioRecuperacionOutbox o ON d.UsuarioId=o.UsuarioId AND d.Id=o.DesafioId WHERE d.Canal=@canal AND ((o.Estado=1 AND o.NoAntesUtc<=@now) OR (o.Estado=2 AND o.LeaseHastaUtc<=@now)) ORDER BY o.NoAntesUtc,d.Id LIMIT 16";
            await using var cmd=Comando(sql);
            Parametro(cmd,"@canal",(int)canal,DbType.Int32);
            Parametro(cmd,"@now",now,DbType.DateTime);
            await using var r=await cmd.ExecuteReaderAsync(ct);
            while(await r.ReadAsync(ct))
            {
                var empresa=r.GetInt32(0);var owner=r.GetInt32(1);
                var p=cliente?new PropietarioRecuperacion(null,empresa,owner):new(owner,null,null);
                var id=Guid.Parse(r.GetValue(3).ToString()!);
                lista.Add(new(p,r.GetInt32(2),id));
            }
        }
        return lista;
    }

    // El trabajador no tiene UPDATE de Usuarios ni de TiendaCuentasCliente.
    // FOR SHARE protege contra la revisión/consumo concurrente (AUTH03 usa
    // FOR UPDATE del dueño); luego se serializan trabajadores por outbox.
    public async Task<bool> BloquearEntregaAsync(PistaEntregaRecuperacion pista,CanalContactoRecuperacion canal,CancellationToken ct)
    {
        if(!db.ProcesoEntregaRecuperacionAcreditable||canal is not (CanalContactoRecuperacion.Correo or CanalContactoRecuperacion.WhatsApp or CanalContactoRecuperacion.Sms))return false;
        var p=pista.Propietario;bool cliente=p.CuentaClienteId.HasValue;
        if(cliente?(p.EmpresaId is not >0||p.CuentaClienteId is not >0||p.UsuarioId.HasValue):
            (p.UsuarioId is not >0||p.EmpresaId.HasValue))return false;
        await using(var cmd=Comando(cliente?
            "SELECT Id FROM TiendaCuentasCliente WHERE EmpresaId=@empresa AND Id=@id FOR SHARE":
            "SELECT Id FROM Usuarios WHERE Id=@id FOR SHARE"))
        {
            Parametro(cmd,"@id",cliente?p.CuentaClienteId!.Value:p.UsuarioId!.Value,DbType.Int32);
            if(cliente)Parametro(cmd,"@empresa",p.EmpresaId!.Value,DbType.Int32);
            if(await cmd.ExecuteScalarAsync(ct) is null)return false;
        }
        await BloquearPoliticaCompartidaAsync(PropositoIntento.SolicitudRecuperacion,ct);
        // Acreditar el canal físico bajo el lock del titular antes de acceder al
        // outbox. Una referencia de otro canal no otorga autoridad de entrega.
        await using(var d=Comando(cliente?
            "SELECT Id FROM CuentaClienteRecuperacionDesafios WHERE EmpresaId=@empresa AND CuentaClienteId=@id AND Id=@ref AND EmpresaEntradaId=@entrada AND Canal=@canal FOR SHARE":
            "SELECT Id FROM UsuarioRecuperacionDesafios WHERE UsuarioId=@id AND Id=@ref AND EmpresaEntradaId=@entrada AND Canal=@canal FOR SHARE"))
        {
            Parametro(d,"@id",cliente?p.CuentaClienteId!.Value:p.UsuarioId!.Value,DbType.Int32);
            if(cliente)Parametro(d,"@empresa",p.EmpresaId!.Value,DbType.Int32);
            Parametro(d,"@ref",pista.Desafio.ToString("D"),DbType.String);
            Parametro(d,"@entrada",pista.Entrada,DbType.Int32);
            Parametro(d,"@canal",(int)canal,DbType.Int32);
            if(await d.ExecuteScalarAsync(ct) is null)return false;
        }
        await using(var cmd=Comando(cliente?
            "SELECT DesafioId FROM CuentaClienteRecuperacionOutbox WHERE EmpresaId=@empresa AND CuentaClienteId=@id AND DesafioId=@ref FOR UPDATE":
            "SELECT DesafioId FROM UsuarioRecuperacionOutbox WHERE UsuarioId=@id AND DesafioId=@ref FOR UPDATE"))
        {
            Parametro(cmd,"@id",cliente?p.CuentaClienteId!.Value:p.UsuarioId!.Value,DbType.Int32);
            if(cliente)Parametro(cmd,"@empresa",p.EmpresaId!.Value,DbType.Int32);
            Parametro(cmd,"@ref",pista.Desafio.ToString("D"),DbType.String);
            return await cmd.ExecuteScalarAsync(ct) is not null;
        }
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
    internal async Task<bool> ClienteDeCuentaActivoAsync(int empresa,int cliente,CanalContactoRecuperacion canal,CancellationToken ct)
    {
        if(empresa<=0||cliente<=0||!db.EntregaRecuperacionEmpresaAutorizada(empresa,canal))return false;
        await using var cmd=Comando("SELECT Id FROM Clientes WHERE EmpresaId=@empresa AND Id=@id AND Activo=1 LIMIT 1");
        Parametro(cmd,"@empresa",empresa,DbType.Int32);
        Parametro(cmd,"@id",cliente,DbType.Int32);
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
