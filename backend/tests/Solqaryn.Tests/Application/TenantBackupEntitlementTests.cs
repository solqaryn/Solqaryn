using Solqaryn.Infrastructure.Services;
using Xunit;
namespace Solqaryn.Tests.Application;
public class TenantBackupEntitlementTests
{
    [Fact]
    public void SoloPlanSemanalConCuotasExplicitasNoExisteFallback()
    {
        var d= new Dictionary<string,int?>{{TenantBackupEntitlement.Semanal,1},{TenantBackupEntitlement.Retencion,2},{TenantBackupEntitlement.MaxMegabytes,250}};
        var v=TenantBackupEntitlement.Interpretar(d);
        Assert.NotNull(v);Assert.Equal(1,v.CopiasSemanales);Assert.Equal(2,v.RetencionSemanas);Assert.Equal(250L*1024*1024,v.MaxBytes);
        d[TenantBackupEntitlement.Semanal]=7;Assert.Null(TenantBackupEntitlement.Interpretar(d));
        d[TenantBackupEntitlement.Semanal]=1;d[TenantBackupEntitlement.Retencion]=null;Assert.Null(TenantBackupEntitlement.Interpretar(d));
        d[TenantBackupEntitlement.Retencion]=2;d.Remove(TenantBackupEntitlement.MaxMegabytes);Assert.Null(TenantBackupEntitlement.Interpretar(d));
    }
}
