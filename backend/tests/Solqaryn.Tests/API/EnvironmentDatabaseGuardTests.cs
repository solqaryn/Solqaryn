using Solqaryn.API.Configuration;
using Xunit;

namespace Solqaryn.Tests.API;

public sealed class EnvironmentDatabaseGuardTests
{
    [Theory]
    [InlineData("Development", "solqaryn_dev", "solqaryn_dev_user")]
    [InlineData("Staging", "solqaryn_qa", "solqaryn_render_qa_app")]
    [InlineData("Production", "solqaryn_prod", "solqaryn_prod_user")]
    public void ValidateRenderBinding_AceptaBindingCanonico(string environment, string database, string user)
    {
        var connection = CanonicalConnection(environment, database, user);
        EnvironmentDatabaseGuard.ValidateRenderBinding(environment, connection);
    }

    [Theory]
    [InlineData("Development", "solqaryn_prod", "solqaryn_dev_user")]
    [InlineData("Development", "solqaryn_dev", "solqaryn_prod_user")]
    [InlineData("Development", "solqaryn_qa", "solqaryn_qa_user")]
    [InlineData("Staging", "solqaryn_dev", "solqaryn_render_qa_app")]
    [InlineData("Staging", "solqaryn_qa", "solqaryn_qa_user")]
    [InlineData("Staging", "solqaryn_qa", "solqaryn_dev_user")]
    [InlineData("Staging", "solqaryn_prod", "solqaryn_prod_user")]
    [InlineData("Production", "solqaryn_dev", "solqaryn_prod_user")]
    [InlineData("Production", "solqaryn_prod", "solqaryn_dev_user")]
    [InlineData("Production", "solqaryn_qa", "solqaryn_qa_user")]
    public void ValidateRenderBinding_RechazaBaseOUsuarioCruzado(string environment, string database, string user)
    {
        var connection = CanonicalConnection(environment, database, user);
        Assert.Throws<InvalidOperationException>(() =>
            EnvironmentDatabaseGuard.ValidateRenderBinding(environment, connection));
    }

    [Fact]
    public void ValidateRenderBinding_QA_RechazaAivenAnterior()
    {
        var priorQaConnection = CanonicalConnection("Development", "solqaryn_qa", "solqaryn_qa_user");
        Assert.Throws<InvalidOperationException>(() =>
            EnvironmentDatabaseGuard.ValidateRenderBinding("Staging", priorQaConnection));
    }

    private static string CanonicalConnection(string environment, string database, string user)
    {
        var endpoint = environment == "Staging" ? "127.0.0.1;Port=13306" : "solqaryn-mysql-solqaryn.h.aivencloud.com;Port=14402";
        return $"Server={endpoint};Database={database};User ID={user};Password=test;SslMode=Required;";
    }

    [Theory]
    [InlineData("")]
    [InlineData("QA")]
    [InlineData("DEV")]
    [InlineData("PROD")]
    public void ValidateRenderBinding_RechazaEntornoAmbiguoONoCanonico(string environment)
    {
        const string connection = "Server=solqaryn-mysql-solqaryn.h.aivencloud.com;Port=14402;Database=solqaryn_dev;User ID=solqaryn_dev_user;Password=test;SslMode=Required;";
        Assert.Throws<InvalidOperationException>(() =>
            EnvironmentDatabaseGuard.ValidateRenderBinding(environment, connection));
    }

    [Theory]
    [InlineData("Server=otro.example;Port=14402;Database=solqaryn_dev;User ID=solqaryn_dev_user;Password=test;SslMode=Required;")]
    [InlineData("Server=solqaryn-mysql-solqaryn.h.aivencloud.com;Port=3306;Database=solqaryn_dev;User ID=solqaryn_dev_user;Password=test;SslMode=Required;")]
    [InlineData("Server=solqaryn-mysql-solqaryn.h.aivencloud.com;Port=14402;Database=solqaryn_dev;User ID=solqaryn_dev_user;Password=test;SslMode=None;")]
    public void ValidateRenderBinding_RechazaEndpointOTlsNoCanonico(string connection)
    {
        Assert.Throws<InvalidOperationException>(() =>
            EnvironmentDatabaseGuard.ValidateRenderBinding("Development", connection));
    }

    [Fact]
    public void ValidateRenderBinding_RechazaCadenaSinBaseCanonica()
    {
        const string connection = "Server=solqaryn-mysql-solqaryn.h.aivencloud.com;Port=14402;User ID=solqaryn_dev_user;Password=test;SslMode=Required;";
        Assert.Throws<InvalidOperationException>(() =>
            EnvironmentDatabaseGuard.ValidateRenderBinding("Development", connection));
    }
}
