using System.Data;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Storage;
using Solqaryn.Application.Interfaces;
using Solqaryn.Domain.Entities;
using Solqaryn.Domain.Security;
using Solqaryn.Infrastructure.Persistence;

namespace Solqaryn.Infrastructure.Services;

public sealed class IntentosAccesoService(AppDbContext db,TimeProvider reloj):IIntentosAccesoService
{
    private const PropositoIntento Proposito=PropositoIntento.Login;
    private static readonly Lazy<string> Simulado=new(()=>BCrypt.Net.BCrypt.HashPassword(Guid.NewGuid().ToString(),workFactor:12));
    private static bool ClaveValida(string? clave,string hash)
    {
        if(string.IsNullOrEmpty(clave)||clave.Length>128)return false;
        return AccesoEmpresaPublicaService.VerificarClave(clave,hash);
    }
    public void Simular(string? clave)=>_=ClaveValida(clave,Simulado.Value);
    private IsolationLevel Aislamiento=>db.Database.ProviderName?.Contains("Sqlite",StringComparison.OrdinalIgnoreCase)==true?IsolationLevel.Serializable:IsolationLevel.ReadCommitted;
    private async Task<bool> BloquearAsync(int? empresa,int id,CancellationToken ct)
    {
        if(db.Database.ProviderName?.Contains("MySQL",StringComparison.OrdinalIgnoreCase)!=true)return true;
        await using var cmd=db.Database.GetDbConnection().CreateCommand();
        cmd.Transaction=db.Database.CurrentTransaction?.GetDbTransaction()??throw new InvalidOperationException("Transacción de inicio requerida.");
        cmd.CommandText=empresa.HasValue?"SELECT Id FROM TiendaCuentasCliente WHERE EmpresaId=@empresa AND Id=@id FOR UPDATE":"SELECT Id FROM Usuarios WHERE Id=@id FOR UPDATE";
        var p=cmd.CreateParameter();p.ParameterName="@id";p.Value=id;cmd.Parameters.Add(p);
        if(empresa.HasValue){p=cmd.CreateParameter();p.ParameterName="@empresa";p.Value=empresa.Value;cmd.Parameters.Add(p);}
        return await cmd.ExecuteScalarAsync(ct) is not null;
    }
    private async Task<PoliticaIntentosGlobal> GlobalAsync(CancellationToken ct)
    {
        // Shared row lock serializes policy revisions with a login without serializing
        // independent owners. Policy management holds the same row FOR UPDATE.
        if(db.Database.ProviderName?.Contains("MySQL",StringComparison.OrdinalIgnoreCase)==true)
        {
            await using var cmd=db.Database.GetDbConnection().CreateCommand();
            cmd.Transaction=db.Database.CurrentTransaction?.GetDbTransaction()??throw new InvalidOperationException("Transacción requerida.");
            cmd.CommandText="SELECT Proposito FROM PoliticasIntentosGlobales WHERE Proposito=@proposito FOR SHARE";
            var p=cmd.CreateParameter();p.ParameterName="@proposito";p.Value=(int)Proposito;cmd.Parameters.Add(p);
            if(await cmd.ExecuteScalarAsync(ct) is null)throw new InvalidOperationException("Política de acceso no disponible.");
        }
        return await db.Set<PoliticaIntentosGlobal>().AsNoTracking().SingleAsync(x=>x.Proposito==Proposito,ct);
    }
    private static EstadoIntentos Vacio(long revision)=>new(0,null,null,0,revision);
    private static bool Bloqueado(EstadoIntentos e,DateTime ahora)=>e.BloqueadoHastaUtc is DateTime hasta&&hasta>ahora;

    public async Task<(T? Resultado,bool CredencialValida)> PersonalAsync<T>(int usuarioId,int? empresaId,string clave,
        Func<Usuario,CancellationToken,Task<T?>> completar,CancellationToken ct=default) where T:class
    {
        if(usuarioId<=0||empresaId is <=0){Simular(clave);return(null,false);}
        await using var tx=await db.Database.BeginTransactionAsync(Aislamiento,ct);
        if(!await BloquearAsync(null,usuarioId,ct)){Simular(clave);return(null,false);}
        var u=await db.Usuarios.AsNoTracking().Include(x=>x.RolEntidad).SingleOrDefaultAsync(x=>x.Id==usuarioId&&!x.Eliminado&&x.Activo&&!x.Bloqueado,ct);
        // A tenant route without a real grant cannot mutate global identity state.
        if(u is null || empresaId.HasValue&&!await UsuarioScopeService.ContextosTenantValidos(db,usuarioId,empresaId.Value).AnyAsync(ct))
        {Simular(clave);return(null,false);}
        db.AutorizarIntentoPersonal(usuarioId);
        var global=(await GlobalAsync(ct)).Obtener();
        var estado=await db.Set<UsuarioEstadoIntentos>().SingleOrDefaultAsync(x=>x.UsuarioId==usuarioId&&x.Proposito==Proposito,ct);
        var anterior=estado?.Obtener()??Vacio(global.Version);
        var ahora=reloj.GetUtcNow().UtcDateTime;
        if(Bloqueado(anterior,ahora)){Simular(clave);return(null,false);}
        var correcta=ClaveValida(clave,u.PasswordHash);
        T? respuesta=null;
        if(correcta)
        {
            respuesta=await completar(u,ct); // volver a verificar grants y preparar token, no retornarlo aún
            if(respuesta is null){await tx.CommitAsync(ct);return(null,true);} // sin limpiar ni incrementar por falta de autoridad
        }
        var cambio=EvaluadorIntentos.Aplicar(global,anterior,ahora,correcta);
        if(!correcta||estado is not null)
        {
            if(estado is null){estado=new(usuarioId,Proposito,global.Version);db.Add(estado);}
            estado.Aplicar(cambio,global.Version,estado.Revision);
            await db.SaveChangesAsync(ct);
        }
        await tx.CommitAsync(ct);
        return(respuesta,correcta);
    }

    public async Task<T?> ClienteAsync<T>(int empresaId,int cuentaId,string clave,
        Func<TiendaCuentaCliente,CancellationToken,Task<T?>> completar,CancellationToken ct=default) where T:class
    {
        if(empresaId<=0||cuentaId<=0){Simular(clave);return null;}
        await using var tx=await db.Database.BeginTransactionAsync(Aislamiento,ct);
        if(!await BloquearAsync(empresaId,cuentaId,ct)){Simular(clave);return null;}
        var c=await db.TiendaCuentasCliente.SingleOrDefaultAsync(x=>x.EmpresaId==empresaId&&x.Id==cuentaId&&x.Activa&&
            db.Clientes.Any(cliente=>cliente.Id==x.ClienteId&&cliente.Activo),ct);
        if(c is null){Simular(clave);return null;}
        db.AutorizarIntentoCliente(empresaId,cuentaId);
        var global=(await GlobalAsync(ct)).Obtener();
        var overrideEmpresa=await db.Set<PoliticaIntentosEmpresa>().AsNoTracking().SingleOrDefaultAsync(x=>x.EmpresaId==empresaId&&x.Proposito==Proposito,ct);
        var politica=PoliticaIntentosEfectiva.Resolver(global,overrideEmpresa?.Obtener());
        var estado=await db.Set<CuentaClienteEstadoIntentos>().SingleOrDefaultAsync(x=>x.EmpresaId==empresaId&&x.CuentaClienteId==cuentaId&&x.Proposito==Proposito,ct);
        var anterior=estado?.Obtener()??Vacio(global.Version);
        var ahora=reloj.GetUtcNow().UtcDateTime;
        if(Bloqueado(anterior,ahora)){Simular(clave);return null;}
        var correcta=ClaveValida(clave,c.PasswordHash);
        T? respuesta=null;
        if(correcta)
        {
            respuesta=await completar(c,ct); // sesión cliente se escribe dentro de la misma transacción
            if(respuesta is null){await tx.CommitAsync(ct);return null;}
        }
        var cambio=EvaluadorIntentos.Aplicar(politica.Valores,anterior,ahora,correcta);
        if(!correcta||estado is not null)
        {
            if(estado is null){estado=new(empresaId,cuentaId,Proposito,global.Version,politica.RevisionEmpresa);db.Add(estado);}
            estado.Aplicar(cambio,global.Version,politica.RevisionEmpresa,estado.Revision);
            await db.SaveChangesAsync(ct);
        }
        await tx.CommitAsync(ct);
        return respuesta;
    }
}
