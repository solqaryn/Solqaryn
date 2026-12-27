using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Storage;
using Solqaryn.Application.Exceptions;
using Solqaryn.Domain.Security;
using Solqaryn.Infrastructure.Persistence;

namespace Solqaryn.Infrastructure.Services;

// Reutiliza el candado de dueño empleado por login y recuperación. La autoridad
// administrativa se acredita por el llamador y se verifica nuevamente bajo lock.
internal static class DesbloqueoTemporal
{
    internal static async Task BloquearUsuarioAsync(AppDbContext db,int id,CancellationToken ct)
    {
        if(!await new RecuperacionBloqueos(db).BloquearPropietarioAsync(new(id,null,null),ct))
            throw new ForbiddenAccessException("Identidad no disponible.");
    }

    internal static async Task BloquearClienteAsync(AppDbContext db,int empresa,int cuenta,CancellationToken ct)
    {
        if(!await new RecuperacionBloqueos(db).BloquearPropietarioAsync(new(null,empresa,cuenta),ct))
            throw new ForbiddenAccessException("Identidad no disponible.");
    }
    private static async Task<PoliticaIntentos> PoliticaAsync(AppDbContext db,CancellationToken ct)
    {
        await using var cmd=db.Database.GetDbConnection().CreateCommand();
        cmd.Transaction=db.Database.CurrentTransaction!.GetDbTransaction();
        cmd.CommandText="SELECT Proposito FROM PoliticasIntentosGlobales WHERE Proposito=@proposito FOR SHARE";
        var parametro=cmd.CreateParameter();parametro.ParameterName="@proposito";parametro.Value=(int)PropositoIntento.Login;
        cmd.Parameters.Add(parametro);
        if(await cmd.ExecuteScalarAsync(ct) is null)throw new InvalidOperationException("Política de acceso no disponible.");
        return (await db.Set<PoliticaIntentosGlobal>().AsNoTracking()
            .SingleAsync(x=>x.Proposito==PropositoIntento.Login,ct)).Obtener();
    }
    internal static async Task<bool> ClienteAsync(AppDbContext db,int empresa,int cliente,int cuenta,CancellationToken ct)
    {
        db.AutorizarDesbloqueoTemporalCliente(empresa,cliente,cuenta);
        var global=await PoliticaAsync(db,ct);
        var local=await db.Set<PoliticaIntentosEmpresa>().AsNoTracking().SingleOrDefaultAsync(x=>x.EmpresaId==empresa&&x.Proposito==PropositoIntento.Login,ct);
        var politica=PoliticaIntentosEfectiva.Resolver(global,local?.Obtener());
        var estado=await db.Set<CuentaClienteEstadoIntentos>().SingleOrDefaultAsync(x=>x.EmpresaId==empresa&&x.CuentaClienteId==cuenta&&x.Proposito==PropositoIntento.Login,ct);
        if(estado is null)return false;
        var decision=EvaluadorIntentos.DesbloquearTemporal(politica.Valores,estado.Obtener(),DateTime.UtcNow);
        if(!decision.Mutado)return false;
        estado.Aplicar(decision,global.Version,politica.RevisionEmpresa,estado.Revision);
        return true;
    }
    internal static async Task<bool> PersonalAsync(AppDbContext db,int? empresa,int id,CancellationToken ct)
    {
        db.AutorizarDesbloqueoTemporal(empresa,id);
        var politica=await PoliticaAsync(db,ct);
        var estado=await db.Set<UsuarioEstadoIntentos>().SingleOrDefaultAsync(x=>x.UsuarioId==id&&x.Proposito==PropositoIntento.Login,ct);
        if(estado is null)return false;
        var decision=EvaluadorIntentos.DesbloquearTemporal(politica,estado.Obtener(),DateTime.UtcNow);
        if(!decision.Mutado)return false;
        estado.Aplicar(decision,politica.Version,estado.Revision);
        return true;
    }
}
