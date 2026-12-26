using Microsoft.EntityFrameworkCore;
using Solqaryn.Application.Exceptions;
using Solqaryn.Domain.Entities;
namespace Solqaryn.Infrastructure.Persistence;
/// <summary>El día operativo se calcula con la zona institucional de la empresa
/// autorizada, nunca con la preferencia personal ni con el reloj local del servidor.</summary>
public static class CalendarioEmpresa
{
    public static async Task<TimeZoneInfo> ZonaAsync(AppDbContext db,int empresa,bool escritura=false,CancellationToken ct=default)
    {
        if(db.AuthorizedEmpresaId!=empresa&&db.CommercialReadEmpresaId!=empresa)
            throw new ForbiddenAccessException("Empresa no autorizada para calendario.");
        var z=await db.Set<ConfigEmpresa>().AsNoTracking().Where(x=>x.EmpresaId==empresa).Select(x=>x.ZonaHoraria).SingleOrDefaultAsync(ct);
        if(z is not null&&z.Contains('/')&&TimeZoneInfo.TryConvertIanaIdToWindowsId(z,out _)&&TimeZoneInfo.TryFindSystemTimeZoneById(z,out var zona))
            return zona;
        if(z=="UTC")return TimeZoneInfo.Utc;
        if(escritura)throw new BusinessRuleException("Configura una zona IANA válida antes de operar el día comercial.");
        // Read-only technical report: UTC is explicit, not an inferred local zone.
        return TimeZoneInfo.Utc;
    }
    public static DateTimeOffset InstanteUtc(DateTime valor)=>new(valor.Kind==DateTimeKind.Local?valor.ToUniversalTime():DateTime.SpecifyKind(valor,DateTimeKind.Utc));
    public static DateOnly FechaCivil(DateTimeOffset instante,TimeZoneInfo zona)=>DateOnly.FromDateTime(TimeZoneInfo.ConvertTime(instante,zona).DateTime);
}
