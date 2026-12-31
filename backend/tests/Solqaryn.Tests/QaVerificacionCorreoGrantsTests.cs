using Solqaryn.Infrastructure.Persistence;
using Xunit;

namespace Solqaryn.Tests;

public sealed class QaVerificacionCorreoGrantsTests
{
    [Fact]
    public void IdentidadTemporalReutilizaCorreoYAgregaSolamenteCincoPermisos()
    {
        var anteriores=QaCorreoRecuperacionGrants.ParaEnsayoHostingerTemporal("solqaryn_qa","solqaryn_qa_recovery_mail","172.29.20.1");
        var todos=QaCorreoRecuperacionGrants.ParaEnsayoVerificacionHostingerTemporal("solqaryn_qa","solqaryn_qa_recovery_mail","172.29.20.1");
        Assert.Equal(19,anteriores.Count);Assert.Equal(24,todos.Count);
        Assert.Equal(anteriores,todos.Take(19).ToArray());
        var extra=todos.Skip(19).ToArray();Assert.Equal(4,extra.Count(x=>x.StartsWith("GRANT SELECT",StringComparison.Ordinal)));
        string update=Assert.Single(extra,x=>x.StartsWith("GRANT UPDATE",StringComparison.Ordinal));
        Assert.Contains("ON `solqaryn_qa`.`VerificacionContactoCorreoOutbox`",update);
        foreach(var columna in new[]{"UsuarioId","EmpresaId","CuentaClienteId","DesafioId","ExpiraUtc"})Assert.DoesNotContain(columna,update);
        Assert.All(todos,x=>{
            Assert.DoesNotContain("PasswordHash",x,StringComparison.OrdinalIgnoreCase);
            Assert.DoesNotContain("TokenHash",x,StringComparison.OrdinalIgnoreCase);
            Assert.DoesNotContain("GRANT ALL",x,StringComparison.OrdinalIgnoreCase);
            Assert.DoesNotContain("GRANT OPTION",x,StringComparison.OrdinalIgnoreCase);
            Assert.DoesNotContain("GRANT DELETE",x,StringComparison.OrdinalIgnoreCase);
            Assert.DoesNotContain("GRANT INSERT",x,StringComparison.OrdinalIgnoreCase);
            Assert.EndsWith("TO 'solqaryn_qa_recovery_mail'@'172.29.20.1'",x);
        });
    }

    [Theory]
    [InlineData("solqaryn_prod","solqaryn_qa_recovery_mail","172.29.20.1")]
    [InlineData("solqaryn_qa","root","172.29.20.1")]
    [InlineData("solqaryn_qa","solqaryn_qa_recovery_mail","%")]
    [InlineData("solqaryn_qa","solqaryn_qa_recovery_mail","172.29.20.11")]
    [InlineData("solqaryn_qa","solqaryn_qa_recovery_wa","172.29.20.1")]
    public void RechazaPrincipalEntornoUOrigenAjeno(string esquema,string usuario,string host)
        =>Assert.Throws<ArgumentException>(()=>QaCorreoRecuperacionGrants.ParaEnsayoVerificacionHostingerTemporal(esquema,usuario,host));

    [Fact]
    public void FixtureSoloMySqlDesechableYUsuarioSintetico()
    {
        string esquema="test_qa_auth01_"+new string('a',32),usuario="qa_vmail_"+new string('b',16);
        Assert.Equal(24,QaCorreoRecuperacionGrants.ParaFixtureVerificacion(esquema,usuario,"%").Count);
        Assert.Throws<ArgumentException>(()=>QaCorreoRecuperacionGrants.ParaFixtureVerificacion("solqaryn_qa",usuario,"%"));
        Assert.Throws<ArgumentException>(()=>QaCorreoRecuperacionGrants.ParaFixtureVerificacion(esquema,"root","%"));
    }
}
