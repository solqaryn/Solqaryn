using Solqaryn.Domain.ValueObjects;
using Xunit;
namespace Solqaryn.Tests.Application;
public sealed class LimitesDiaCivilTests
{
    [Theory]
    [InlineData(2026,3,8,23)]
    [InlineData(2026,11,1,25)]
    [InlineData(2026,6,1,24)]
    public void Dia_civil_modela_DST_y_fin_exclusivo(int a,int m,int d,int horas)
    {
        var zona=TimeZoneInfo.FindSystemTimeZoneById("America/New_York");
        var fecha=new DateOnly(a,m,d);
        var r=LimitesDiaCivil.Calcular(fecha,zona);
        Assert.Equal(horas,(r.FinExclusivo-r.Inicio).TotalHours);
        Assert.True(r.Contiene(r.Inicio));Assert.False(r.Contiene(r.FinExclusivo));
        Assert.Equal(r.FinExclusivo,LimitesDiaCivil.Calcular(fecha.AddDays(1),zona).Inicio);
        var otra=LimitesDiaCivil.Calcular(fecha,TimeZoneInfo.FindSystemTimeZoneById("America/Tegucigalpa"));
        Assert.Equal(24,(otra.FinExclusivo-otra.Inicio).TotalHours);
    }
}
