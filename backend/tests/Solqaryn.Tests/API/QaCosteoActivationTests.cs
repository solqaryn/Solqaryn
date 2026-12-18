using Microsoft.Extensions.Configuration;
using Solqaryn.API.Configuration;
using Xunit;

namespace Solqaryn.Tests.API;

public sealed class QaCosteoActivationTests
{
    private const string Sha = "1234567890123456789012345678901234567890";

    private static IConfiguration Config(string? activacion, string host = "solqaryn.onrender.com",
        string migrations = "false") => new ConfigurationBuilder().AddInMemoryCollection(new Dictionary<string, string?>
    {
        ["AllowedHosts"] = host,
        ["AppSettings:BackendPublicUrl"] = "https://solqaryn.onrender.com",
        ["Database:ApplyMigrationsOnStartup"] = migrations,
        ["CosteoQa:Certificacion"] = activacion
    }).Build();

    [Fact]
    public void Requiere_qa_verificado_sha_exacto_y_empresa_autorizada()
    {
        var config = Config($"qa-fn03-p1:{Sha}:42");
        var activation = QaCosteoActivation.Resolver(true, "Staging", "Staging", config, Sha);
        Assert.NotNull(activation);
        Assert.True(activation.IncluyeEmpresa(42));
        Assert.False(activation.IncluyeEmpresa(41));
        Assert.False(activation.IncluyeEmpresa(null));
        Assert.Null(QaCosteoActivation.Resolver(false, "Staging", "Staging", config, Sha));
        Assert.Null(QaCosteoActivation.Resolver(true, "Production", "Production", config, Sha));
        Assert.Null(QaCosteoActivation.Resolver(true, "Staging", "Development", config, Sha));
        Assert.Null(QaCosteoActivation.Resolver(true, "Staging", "Staging", config, new string('a', 40)));
        Assert.Null(QaCosteoActivation.Resolver(true, "Staging", "Staging", Config(null), Sha));
        Assert.Null(QaCosteoActivation.Resolver(true, "Staging", "Staging", Config($"qa-fn03-p1:{Sha}:0"), Sha));
        Assert.Null(QaCosteoActivation.Resolver(true, "Staging", "Staging", Config($"qa-fn03-p1:{Sha}:42", "localhost"), Sha));
        Assert.Null(QaCosteoActivation.Resolver(true, "Staging", "Staging", Config($"qa-fn03-p1:{Sha}:42", migrations: "true"), Sha));
    }

    [Fact]
    public void Resuelve_despues_del_filtro_y_no_conserva_acceso_si_cambia_la_empresa()
    {
        int? empresa = null;
        var instancia = new object();
        var resoluciones = 0;
        var resolver = new QaCosteoActivation(42).Diferir(() => empresa, () =>
        {
            resoluciones++;
            return instancia;
        });
        Assert.Null(resolver());
        empresa = 41;
        Assert.Null(resolver());
        Assert.Equal(0, resoluciones);
        empresa = 42;
        Assert.Same(instancia, resolver());
        empresa = null;
        Assert.Null(resolver());
        Assert.Equal(1, resoluciones);
    }
}
