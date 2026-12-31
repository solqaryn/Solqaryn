using Solqaryn.Infrastructure.Persistence;
using Xunit;
namespace Solqaryn.Tests;
public sealed class QaCorreoRecuperacionHostingerTemporalTests
{
    [Fact] public void ExactamenteMismosGrantsSoloOrigenHostPrivado()
    {
        const string schema="solqaryn_qa",usuario="solqaryn_qa_recovery_mail";
        var previo=QaCorreoRecuperacionGrants.Para(schema,usuario,"172.29.20.11");
        var temporal=QaCorreoRecuperacionGrants.ParaEnsayoHostingerTemporal(schema,usuario,"172.29.20.1");
        Assert.Equal(previo.Select(x=>x.Replace("'172.29.20.11'","'172.29.20.1'")).ToArray(),temporal.ToArray());
        Assert.Equal(19,temporal.Count);
        Assert.All(temporal,x=>{Assert.DoesNotContain("PasswordHash",x);Assert.DoesNotContain("GRANT ALL",x);Assert.DoesNotContain("GRANT DELETE",x);Assert.Contains("TO 'solqaryn_qa_recovery_mail'@'172.29.20.1'",x);});
        Assert.Throws<ArgumentException>(()=>QaCorreoRecuperacionGrants.Para(schema,usuario,"172.29.20.1"));
        Assert.Throws<ArgumentException>(()=>QaWhatsAppRecuperacionGrants.Para(schema,"solqaryn_qa_recovery_wa","172.29.20.1"));
        Assert.Throws<ArgumentException>(()=>QaSmsRecuperacionGrants.Para(schema,"solqaryn_qa_recovery_sms","172.29.20.1"));
    }
    [Theory, InlineData("solqaryn_prod","solqaryn_qa_recovery_mail","172.29.20.1"),InlineData("solqaryn_qa","root","172.29.20.1"),
     InlineData("solqaryn_qa","solqaryn_qa_recovery_mail","%"),InlineData("solqaryn_qa","solqaryn_qa_recovery_mail","172.29.20.11"),
     InlineData("solqaryn_qa","solqaryn_qa_recovery_mail","172.29.20.2")]
    public void NiegaEsquemaIdentidadUOrigenDistinto(string schema,string usuario,string host)
        =>Assert.Throws<ArgumentException>(()=>QaCorreoRecuperacionGrants.ParaEnsayoHostingerTemporal(schema,usuario,host));
}
