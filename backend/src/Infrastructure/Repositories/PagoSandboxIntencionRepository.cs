using System.Data;
using System.Data.Common;
using System.Globalization;
using System.Security.Cryptography;
using System.Text;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Storage;
using Solqaryn.Application.Exceptions;
using Solqaryn.Domain.Entities;
using Solqaryn.Domain.ValueObjects;
using Solqaryn.Infrastructure.Persistence;
using Solqaryn.Infrastructure.Services;

namespace Solqaryn.Infrastructure.Repositories;

public sealed record ReservaPagoSandbox(Guid Id,int PedidoId,int ClienteId,string Ern,decimal Importe,string Moneda,
    int Intento,int EstadoRegistro,EstadoPagoExterno Estado,long Version);

/// <summary>
/// Escrituras internas y deshabilitadas en composición HTTP. El cliente autorizado
/// debe proceder de una sesión verificada y la cuenta de la configuración empresarial.
/// </summary>
public sealed class PagoSandboxIntencionRepository(AppDbContext db,TimeProvider hora)
{
    private sealed record Existente(ReservaPagoSandbox Reserva,string Cuenta,byte[] Huella);
    private static int I(DbDataReader r,int i)=>Convert.ToInt32(r.GetValue(i),CultureInfo.InvariantCulture);
    private static long L(DbDataReader r,int i)=>Convert.ToInt64(r.GetValue(i),CultureInfo.InvariantCulture);
    private static byte[] B(DbDataReader r,int i)=>(byte[])r.GetValue(i);
    private static byte[] Hash(string s)=>SHA256.HashData(Encoding.UTF8.GetBytes(s));
    private void Scope(AlcancePagoExterno alcance)
    {
        if(alcance is null||alcance.EmpresaId<=0||db.AuthorizedEmpresaId!=alcance.EmpresaId||alcance.CuentaProveedorId==Guid.Empty)
            throw new ForbiddenAccessException("Ámbito sandbox no autorizado.");
    }

    public async Task<ReservaPagoSandbox> ReservarAsync(AlcancePagoExterno alcance,int pedidoId,int clienteAutorizado,
        string clave,CancellationToken ct=default)
    {
        Scope(alcance);
        if(pedidoId<=0||clienteAutorizado<=0||!PagoExternoSandbox.Identificador(clave,128)||clave.Length<16)
            throw new ArgumentException("Identidad del pedido o solicitud inválida.");
        var empresa=alcance.EmpresaId;var cuenta=alcance.CuentaProveedorId.ToString("N");var keyHash=Hash(clave);
        await using var tx=await db.Database.BeginTransactionAsync(IsolationLevel.ReadCommitted,ct);
        var huella=(await Query("""
            SELECT UNHEX(SHA2(EntregaCheckoutJson,256)) FROM PedidosVenta
            WHERE EmpresaId=@e AND Id=@p AND ClienteId=@cli AND Estado IN(1,2) AND EntregaCheckoutJson IS NOT NULL FOR UPDATE
            """,r=>B(r,0),ct,("@e",empresa),("@p",pedidoId),("@cli",clienteAutorizado))).SingleOrDefault()
            ??throw new ForbiddenAccessException("Pedido no autorizado.");
        var repetida=(await Query("""
            SELECT Id,PedidoId,ClienteId,Ern,ImporteCobro,Moneda,Intento,EstadoRegistro,Estado,Version,CuentaId,HuellaPedido
            FROM IntencionesPagoSandbox WHERE EmpresaId=@e AND HuellaIdempotencia=@key FOR UPDATE
            """,r=>new Existente(new(Guid.ParseExact(r.GetString(0),"N"),I(r,1),I(r,2),r.GetString(3),r.GetDecimal(4),r.GetString(5),I(r,6),
              I(r,7),(EstadoPagoExterno)I(r,8),L(r,9)),r.GetString(10),B(r,11)),ct,("@e",empresa),("@key",keyHash))).SingleOrDefault();
        if(repetida is not null)
        {
            if(repetida.Reserva.PedidoId!=pedidoId||repetida.Reserva.ClienteId!=clienteAutorizado||repetida.Cuenta!=cuenta||
                !CryptographicOperations.FixedTimeEquals(repetida.Huella,huella))
                throw new ConflictException("Solicitud sandbox ya registrada con otro contenido.");
            await tx.CommitAsync(ct);return repetida.Reserva;
        }
        if((await Query("SELECT Id FROM IntencionesPagoSandbox WHERE EmpresaId=@e AND PedidoBloqueadoId=@p FOR UPDATE",
            r=>r.GetString(0),ct,("@e",empresa),("@p",pedidoId))).Count!=0)
            throw new ConflictException("El pedido ya tiene una intención activa o por conciliar.");
        var pedido=await db.Set<PedidoVenta>().AsNoTracking().Include(p=>p.Detalles)
            .SingleOrDefaultAsync(p=>p.Id==pedidoId&&p.ClienteId==clienteAutorizado&&EF.Property<int?>(p,"EmpresaId")==empresa,ct)
            ??throw new ForbiddenAccessException("Pedido no autorizado.");
        var id=Guid.NewGuid();var ern=id.ToString("N");var modelo=PagoExternoSandbox.DesdePedido(alcance,empresa,clienteAutorizado,pedido,ern);
        var esp=pedido.FiscalCheckout!.EspecificacionMonedaId??throw new InvalidOperationException("Especificación monetaria ausente.");
        var capacidades=await Query("""
            SELECT c.MonedaId FROM CapacidadesPasarelaSandbox c
            JOIN CuentasPasarelaSandbox a ON a.EmpresaId=c.EmpresaId AND a.Id=c.CuentaId
            JOIN Paises p ON p.Id=c.PaisId JOIN Monedas m ON m.Id=c.MonedaId
            JOIN MonedaEspecificaciones s ON s.MonedaId=c.MonedaId AND s.Id=c.MonedaEspecificacionId
            WHERE c.EmpresaId=@e AND c.CuentaId=@c AND c.MonedaEspecificacionId=@esp AND c.Habilitada=1
              AND a.Habilitada=1 AND p.Activo=1 AND m.Activa=1 AND BINARY m.Codigo=BINARY @moneda AND s.Activa=1 AND s.Decimales=2 FOR UPDATE
            """,r=>I(r,0),ct,("@e",empresa),("@c",cuenta),("@esp",esp),("@moneda",modelo.MonedaCobro));
        if(capacidades.Count!=1)throw new ForbiddenAccessException("Capacidad sandbox no disponible.");
        var n=(await Query("SELECT COALESCE(MAX(Intento),0)+1 FROM IntencionesPagoSandbox WHERE EmpresaId=@e AND PedidoId=@p",
            r=>I(r,0),ct,("@e",empresa),("@p",pedidoId))).Single();
        var ahora=hora.GetUtcNow().UtcDateTime;
        if(await Exec("""
            INSERT INTO IntencionesPagoSandbox(EmpresaId,Id,CuentaId,PedidoId,ClienteId,Intento,Ern,HuellaIdempotencia,HuellaPedido,
              MonedaId,MonedaEspecificacionId,Moneda,ImportePedido,ImporteCobro,CreadoUtc,ExpiraUtc)
            VALUES(@e,@id,@c,@p,@cli,@n,@ern,@key,@h,@mid,@esp,@mo,@imp,@cobro,@ahora,@expira)
            """,ct,("@e",empresa),("@id",id.ToString("N")),("@c",cuenta),("@p",pedidoId),("@cli",clienteAutorizado),("@n",n),("@ern",ern),
            ("@key",keyHash),("@h",huella),("@mid",capacidades.Single()),("@esp",esp),("@mo",modelo.MonedaCobro),("@imp",modelo.ImportePedido),
            ("@cobro",modelo.ImporteCobro),("@ahora",ahora),("@expira",ahora.AddMinutes(10)))!=1)
            throw new InvalidOperationException("Reserva sandbox no persistida.");
        await tx.CommitAsync(ct);
        return new(id,pedidoId,clienteAutorizado,ern,modelo.ImporteCobro,modelo.MonedaCobro,n,0,EstadoPagoExterno.Pendiente,1);
    }

    // Ejecutar antes del envío externo: si el resultado es incierto, queda bloqueado y no se crea otro ERN.
    public async Task<bool> MarcarEnvioInciertoAsync(AlcancePagoExterno alcance,Guid id,long version,CancellationToken ct=default)
    {
        Scope(alcance);
        if(id==Guid.Empty||version<=0)throw new ArgumentException("Intención sandbox inválida.");
        await using var tx=await db.Database.BeginTransactionAsync(IsolationLevel.ReadCommitted,ct);
        var n=await Exec("""
            UPDATE IntencionesPagoSandbox i
            JOIN CuentasPasarelaSandbox a ON a.EmpresaId=i.EmpresaId AND a.Id=i.CuentaId
            JOIN CapacidadesPasarelaSandbox cp ON cp.EmpresaId=i.EmpresaId AND cp.CuentaId=i.CuentaId
              AND cp.MonedaId=i.MonedaId AND cp.MonedaEspecificacionId=i.MonedaEspecificacionId
            JOIN PedidosVenta p ON p.EmpresaId=i.EmpresaId AND p.Id=i.PedidoId AND p.ClienteId=i.ClienteId
            JOIN Monedas m ON m.Id=i.MonedaId JOIN MonedaEspecificaciones s ON s.MonedaId=i.MonedaId AND s.Id=i.MonedaEspecificacionId
            SET i.EstadoRegistro=1,i.Version=i.Version+1
            WHERE i.EmpresaId=@e AND i.CuentaId=@c AND i.Id=@id AND i.EstadoRegistro=0 AND i.Estado=0 AND i.Version=@v
              AND i.ExpiraUtc>@fecha AND a.Habilitada=1 AND cp.Habilitada=1 AND m.Activa=1 AND s.Activa=1
              AND p.Estado IN(1,2) AND UNHEX(SHA2(p.EntregaCheckoutJson,256))=i.HuellaPedido
            """,ct,("@e",alcance.EmpresaId),("@c",alcance.CuentaProveedorId.ToString("N")),("@id",id.ToString("N")),
            ("@v",version),("@fecha",hora.GetUtcNow().UtcDateTime));
        await tx.CommitAsync(ct);return n==1;
    }

    // Sólo después de obtener identidad real de transacción por mecanismo acreditado, nunca desde retorno del navegador.
    public async Task<bool> VincularTokenAsync(AlcancePagoExterno alcance,Guid id,long version,string token,
        PagoSandboxTokenProtector protector,CancellationToken ct=default)
    {
        Scope(alcance);ArgumentNullException.ThrowIfNull(protector);
        if(id==Guid.Empty||version<=0||!PagoExternoSandbox.Identificador(token,128))throw new ArgumentException("Intención sandbox inválida.");
        var encrypted=protector.Cifrar(alcance,id,token);
        await using var tx=await db.Database.BeginTransactionAsync(IsolationLevel.ReadCommitted,ct);
        var n=await Exec("""
            UPDATE IntencionesPagoSandbox SET EstadoRegistro=2,Version=Version+1,TokenSha256=@h,TokenCifrado=@cipher,TokenClaveId=@keyId
            WHERE EmpresaId=@e AND CuentaId=@c AND Id=@id AND EstadoRegistro=1 AND Estado=0 AND Version=@v
            """,ct,("@h",Hash(token)),("@cipher",encrypted),("@keyId",protector.IdClave),("@e",alcance.EmpresaId),("@c",alcance.CuentaProveedorId.ToString("N")),
            ("@id",id.ToString("N")),("@v",version));
        await tx.CommitAsync(ct);return n==1;
    }

    // Sólo para el adaptador de consulta servidor-a-servidor; no exponer en DTO ni registrar.
    public async Task<string?> LeerTokenAsync(AlcancePagoExterno alcance,Guid id,PagoSandboxTokenProtector protector,CancellationToken ct=default)
    {
        Scope(alcance);ArgumentNullException.ThrowIfNull(protector);
        if(id==Guid.Empty)throw new ArgumentException("Intención sandbox inválida.");
        await using var tx=await db.Database.BeginTransactionAsync(IsolationLevel.ReadCommitted,ct);
        var valores=await Query("""
            SELECT TokenCifrado,TokenSha256,TokenClaveId FROM IntencionesPagoSandbox
            WHERE EmpresaId=@e AND CuentaId=@c AND Id=@id AND EstadoRegistro=2
            """,r=>(B(r,0),B(r,1),r.GetString(2)),ct,("@e",alcance.EmpresaId),("@c",alcance.CuentaProveedorId.ToString("N")),("@id",id.ToString("N")));
        if(valores.Count==0)return null;
        var v=valores.Single();
        if(v.Item3!=protector.IdClave)throw new CryptographicException("Versión de clave sandbox no disponible.");
        var token=protector.Descifrar(alcance,id,v.Item1);
        if(!CryptographicOperations.FixedTimeEquals(Hash(token),v.Item2))throw new CryptographicException("Token sandbox inconsistente.");
        await tx.CommitAsync(ct);return token;
    }

    private DbCommand Command(string sql,(string,object?)[] args)
    {
        var tx=db.Database.CurrentTransaction??throw new InvalidOperationException("Operación sandbox sin transacción.");
        var cmd=db.Database.GetDbConnection().CreateCommand();cmd.CommandText=sql;cmd.Transaction=tx.GetDbTransaction();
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
