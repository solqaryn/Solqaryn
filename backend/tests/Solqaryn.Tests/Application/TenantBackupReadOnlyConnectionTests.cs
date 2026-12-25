using Solqaryn.Infrastructure.Services;
using Xunit;
namespace Solqaryn.Tests.Application;
public sealed class TenantBackupReadOnlyConnectionTests
{
    private const string Ip="172.29.20.10",Cuenta=" TO `solqaryn_qa_backup_reader`@`"+Ip+"`";
    [Fact]
    public void PrivilegiosLimitadosConEscapingDelEsquema()
    {
        string usage="GRANT USAGE ON *.*"+Cuenta,select="GRANT SELECT ON `solqaryn\\_qa`.*"+Cuenta;
        Assert.True(TenantBackupReadOnlyConnection.GrantsValidos([usage,select],Ip,false));
        Assert.False(TenantBackupReadOnlyConnection.GrantsValidos([usage,"GRANT SELECT ON `solqaryn_qa`.*"+Cuenta],Ip,false));
        Assert.True(TenantBackupReadOnlyConnection.GrantsValidos([usage,"GRANT SELECT ON `solqaryn_qa`.*"+Cuenta],Ip,true));
        Assert.False(TenantBackupReadOnlyConnection.GrantsValidos([usage,select+" WITH GRANT OPTION"],Ip,false));
        Assert.False(TenantBackupReadOnlyConnection.GrantsValidos([usage,select,"GRANT INSERT ON `solqaryn\\_qa`.*"+Cuenta],Ip,false));
        Assert.False(TenantBackupReadOnlyConnection.GrantsValidos([usage,"GRANT SELECT ON *.*"+Cuenta],Ip,false));
        Assert.False(TenantBackupReadOnlyConnection.GrantsValidos([usage,select],"%",false));
        Assert.False(TenantBackupReadOnlyConnection.GrantsValidos([usage,select],"8.8.8.8",false));
    }
    [Theory]
    [InlineData("Database=otro")]
    [InlineData("User ID=root")]
    [InlineData("SslMode=Required")]
    [InlineData("Server=ajeno")]
    [InlineData("Pooling=true")]
    [InlineData("AllowLoadLocalInfile=true")]
    public void BloqueaConexionFueraDeContratoAntesDeAbrir(string overrideOption)
    {
        const string baseCs="Server=mysql;Database=solqaryn_qa;User ID=solqaryn_qa_backup_reader;Password=clave-sintetica;SslMode=VerifyFull;Pooling=false;AllowLoadLocalInfile=false";
        Assert.Throws<InvalidOperationException>(()=>TenantBackupReadOnlyConnection.Crear(baseCs+";"+overrideOption,"mysql"));
    }
}
