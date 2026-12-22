using Solqaryn.API.Configuration;
using Xunit;

namespace Solqaryn.Tests;

public class QaHostingerBindingTests
{
    private const string Qa = "Server=127.0.0.1;Port=13306;Database=solqaryn_qa;User ID=solqaryn_render_qa_app;Password=fixture-not-a-secret;SslMode=Required";
    private const string Aiven = "Server=solqaryn-mysql-solqaryn.h.aivencloud.com;Port=14402;Database=";
    [Fact]
    public void StagingAcceptsOnlyTheLocalTunnelBinding() =>
        EnvironmentDatabaseGuard.ValidateRenderBinding("Staging", Qa);

    [Theory]
    [InlineData("127.0.0.1", "10.0.0.1")]
    [InlineData("13306", "3306")]
    [InlineData("solqaryn_qa", "solqaryn_prod")]
    [InlineData("solqaryn_render_qa_app", "solqaryn_qa_user")]
    [InlineData("Required", "Disabled")]
    [InlineData("fixture-not-a-secret", "")]
    [InlineData(";Port=13306", ";Port=13306;Host=10.0.0.1")]
    public void StagingRejectsUnapprovedBindings(string before, string after) =>
        Assert.Throws<InvalidOperationException>(() =>
            EnvironmentDatabaseGuard.ValidateRenderBinding("Staging", Qa.Replace(before, after)));

    [Fact]
    public void StagingDoesNotFallbackToAiven() =>
        Assert.Throws<InvalidOperationException>(() =>
            EnvironmentDatabaseGuard.ValidateRenderBinding("Staging", Aiven +
                "solqaryn_qa;User ID=solqaryn_qa_user;Password=fixture;SslMode=Required"));

    [Theory]
    [InlineData("Development", "solqaryn_dev")]
    [InlineData("Production", "solqaryn_prod")]
    public void OtherEnvironmentsKeepTheirCurrentBinding(string environment, string db)
    {
        EnvironmentDatabaseGuard.ValidateRenderBinding(environment,
            Aiven + db + ";User ID=" + db + "_user;Password=fixture;SslMode=Required");
        Assert.Throws<InvalidOperationException>(() =>
            EnvironmentDatabaseGuard.ValidateRenderBinding(environment, Qa));
    }
}
