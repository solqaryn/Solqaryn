using System.Text.Json;
using Solqaryn.API.Services;
using Xunit;

namespace Solqaryn.Tests.Application;

public sealed class QaEdgeDomainVerifierTests
{
    [Fact]
    public void Firma_coincide_con_vector_de_node_y_no_acepta_replay()
    {
        var key = string.Concat(Enumerable.Repeat("ab", 32));
        var nonce = string.Concat(Enumerable.Repeat("cd", 32));
        const string firma = "bd192054c59e3ee8c0408cf77071ba70cb07be0a88993a53abf7aedc1c80e17c";
        Assert.True(VercelTiendaDominioVerifier.CoincideFirmaQa(key, "empresa-a.test", nonce, firma));
        Assert.False(VercelTiendaDominioVerifier.CoincideFirmaQa(key, "empresa-b.test", nonce, firma));
        Assert.False(VercelTiendaDominioVerifier.CoincideFirmaQa(key, "empresa-a.test", string.Concat(Enumerable.Repeat("ef", 32)), firma));
        Assert.False(VercelTiendaDominioVerifier.CoincideFirmaQa(key, "empresa-a.test", nonce, "invalid"));
    }

    [Theory]
    [InlineData("216.198.79.1", "64.29.17.1", false, true)]
    [InlineData("127.0.0.1", "64.29.17.1", false, false)]
    [InlineData("216.198.79.1", "10.0.0.2", false, false)]
    [InlineData("216.198.79.1", "216.198.79.1", false, false)]
    [InlineData("216.198.79.1", "64.29.17.1", true, false)]
    public void Ingreso_exige_ambas_ip_y_no_acepta_ipv6_ajena(string a, string b, bool ipv6, bool esperado)
    {
        using var ipv4 = JsonDocument.Parse(JsonSerializer.Serialize(new { Status = 0, Answer = new[] {
            new { name = "empresa-a.test.", type = 1, data = a },
            new { name = "empresa-a.test.", type = 1, data = b }
        }}));
        using var v6 = JsonDocument.Parse(ipv6 ? "{\"Status\":0,\"Answer\":[{\"name\":\"empresa-a.test.\",\"type\":28,\"data\":\"::1\"}]}" : "{\"Status\":0}");
        Assert.Equal(esperado, VercelTiendaDominioVerifier.CoincideIngresoQa(ipv4.RootElement, v6.RootElement, "empresa-a.test"));
        Assert.False(VercelTiendaDominioVerifier.CoincideIngresoQa(ipv4.RootElement, v6.RootElement, "empresa-b.test"));
    }
}
