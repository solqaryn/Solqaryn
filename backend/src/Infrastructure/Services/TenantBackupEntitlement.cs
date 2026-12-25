using Microsoft.EntityFrameworkCore;
using Solqaryn.Domain.Entities;
using Solqaryn.Infrastructure.Persistence;

namespace Solqaryn.Infrastructure.Services;

/// <summary>El contrato efectivo pertenece al plan persistido de la empresa.
/// No hay periodicidad diaria ni copias ilimitadas por omisión.</summary>
public sealed class TenantBackupEntitlement(AppDbContext db,TimeProvider reloj)
{
    public const string Semanal="RESPALDOS_SEMANALES",Retencion="RESPALDOS_RETENCION",MaxMegabytes="RESPALDOS_MAX_MB";
    public sealed record Limite(int CopiasSemanales,int RetencionSemanas,long MaxBytes);
    public async Task<Limite?> LeerAsync(int empresa,CancellationToken ct)
    {
        if(empresa<=0)return null;
        var utc=reloj.GetUtcNow().UtcDateTime;
        if(!await db.Set<Empresa>().AsNoTracking().AnyAsync(x=>x.Id==empresa&&x.Activa&&!x.Eliminado,ct))return null;
        var planIds=await db.Set<Suscripcion>().AsNoTracking().Where(x=>x.EmpresaId==empresa&&x.Estado==EstadoSuscripcion.Activa&&x.InicioUtc<=utc&&(x.FinUtc==null||x.FinUtc>utc)).Select(x=>x.PlanId).Take(2).ToArrayAsync(ct);
        if(planIds.Length!=1)return null;
        var plan=await db.Set<Plan>().AsNoTracking().Include(x=>x.Limites).SingleOrDefaultAsync(x=>x.Id==planIds[0]&&x.Activo&&!x.Eliminado,ct);
        if(plan is null)return null;
        var limites=plan.Limites.ToDictionary(x=>x.Clave,x=>x.ValorMaximo,StringComparer.Ordinal);
        return Interpretar(limites);
    }
    public static Limite? Interpretar(IReadOnlyDictionary<string,int?> limites)
    {
        if(!limites.TryGetValue(Semanal,out var semana)||semana!=1||
           !limites.TryGetValue(Retencion,out var retencion)||retencion is not (>=1 and <=12)||
           !limites.TryGetValue(MaxMegabytes,out var mb)||mb is not (>=1 and <=8192))return null;
        return new(1,retencion.Value,checked((long)mb.Value*1024*1024));
    }
}
