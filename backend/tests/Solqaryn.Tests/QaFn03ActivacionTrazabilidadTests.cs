using Microsoft.Extensions.Configuration;
using Solqaryn.API.Configuration;
using Xunit;

namespace Solqaryn.Tests;

public sealed class QaFn03ActivacionTrazabilidadTests
{
    private const string Sha = "789c4da60000e6e1af849a3153cddd4c4d92f631";
    private const string Valida = "qa-fn03-p3:" + Sha + ":201:202";
    private static IConfiguration Config(string? ajuste = Valida, bool autoMigra = false, string host = "solqaryn.onrender.com") =>
        new ConfigurationBuilder().AddInMemoryCollection(new Dictionary<string, string?>
        {
            ["AllowedHosts"] = host,
            ["AppSettings:BackendPublicUrl"] = "https://solqaryn.onrender.com",
            ["Database:ApplyMigrationsOnStartup"] = autoMigra ? "true" : "false",
            ["TrazabilidadComercialQa:Certificacion"] = ajuste,
        }).Build();

    [Fact]
    public void Selecciona_solo_dos_empresas_y_no_cachea_el_contexto_anterior()
    {
        var qa = Assert.IsType<QaTrazabilidadComercialActivation>(
            QaTrazabilidadComercialActivation.Resolver(true, "Staging", "Staging", Config(), Sha));
        int? empresa = null;
        var lecturas = 0;
        var resolver = qa.Diferir(() => empresa, () => { lecturas++; return new object(); });
        Assert.Null(resolver());
        empresa = 201;
        Assert.NotNull(resolver());
        empresa = 202;
        Assert.NotNull(resolver());
        empresa = 186;
        Assert.Null(resolver());
        empresa = null;
        Assert.Null(resolver());
        Assert.Equal(2, lecturas);
    }

    [Fact]
    public void Rechaza_host_entorno_sha_fijos_y_migracion_automatica()
    {
        Assert.Null(QaTrazabilidadComercialActivation.Resolver(false, "Staging", "Staging", Config(), Sha));
        Assert.Null(QaTrazabilidadComercialActivation.Resolver(true, "Production", "Staging", Config(), Sha));
        Assert.Null(QaTrazabilidadComercialActivation.Resolver(true, "Staging", "Production", Config(), Sha));
        Assert.Null(QaTrazabilidadComercialActivation.Resolver(true, "Staging", "Staging", Config(host: "other.invalid"), Sha));
        Assert.Null(QaTrazabilidadComercialActivation.Resolver(true, "Staging", "Staging", Config(autoMigra: true), Sha));
        Assert.Null(QaTrazabilidadComercialActivation.Resolver(true, "Staging", "Staging", Config(), new string('a', 40)));
    }

    [Theory]
    [InlineData(null)]
    [InlineData("0:202")]
    [InlineData("1:202")]
    [InlineData("201:201")]
    [InlineData("201:202:203")]
    public void Rechaza_lista_ausente_repetida_o_no_valida(string? empresas)
    {
        var ajuste = empresas is null ? null : "qa-fn03-p3:" + Sha + ":" + empresas;
        Assert.Null(QaTrazabilidadComercialActivation.Resolver(true, "Staging", "Staging", Config(ajuste), Sha));
    }
}
