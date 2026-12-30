using System.Text.Json;
using Xunit;
using Solqaryn.Application.Services;
using Solqaryn.Application.DTOs;
using Solqaryn.Application.Exceptions;

namespace Solqaryn.Tests;
public sealed class QaAud10HondurasPhoneCandidateTests
{
    private static IReadOnlyList<RangoTelefonicoDto> Read()
    {
        var path = Environment.GetEnvironmentVariable("QA_AUD10_HN_JSON") ?? throw new InvalidOperationException("QA fixture path");
        using var j = JsonDocument.Parse(File.ReadAllText(path));
        Assert.Equal("HN", j.RootElement.GetProperty("country").GetString());
        Assert.Equal("504", j.RootElement.GetProperty("callingCode").GetString());
        var ranges = j.RootElement.GetProperty("ranges").EnumerateArray().Select(x => new RangoTelefonicoDto(x.GetProperty("prefijoNacional").GetString()!,x.GetProperty("longitudMin").GetInt32(),x.GetProperty("longitudMax").GetInt32(),null)).ToArray();
        Assert.Equal(57,ranges.Length);
        NormalizacionTelefonica.ValidarRegla("504",ranges);
        return ranges;
    }
    [Theory]
    [InlineData("22220000","+50422220000")]
    [InlineData("28800000","+50428800000")]
    [InlineData("31234567","+50431234567")]
    [InlineData("71234567","+50471234567")]
    [InlineData("81234567","+50481234567")]
    [InlineData("91234567","+50491234567")]
    [InlineData("80011234","+50480011234")]
    [InlineData("90011234","+50490011234")]
    [InlineData("+504 2222-0000","+50422220000")]
    public void Accepts_Structural_Contact_Format(string input,string expected)
        => Assert.Equal(expected,NormalizacionTelefonica.Normalizar(input,"504",Read(),true));
    [Theory]
    [InlineData("80001234")]
    [InlineData("90001234")]
    [InlineData("41234567")]
    [InlineData("51234567")]
    [InlineData("61234567")]
    [InlineData("12345678")]
    [InlineData("2222000")]
    [InlineData("222200000")]
    [InlineData("+50222220000")]
    [InlineData("abc")]
    [InlineData("+504+22220000")]
    public void Rejects_Reserved_Length_And_Wrong_Country(string input)
        => Assert.Throws<BusinessRuleException>(()=>NormalizacionTelefonica.Normalizar(input,"504",Read(),true));
}
