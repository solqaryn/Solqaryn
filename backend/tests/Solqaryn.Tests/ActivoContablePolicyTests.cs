using Solqaryn.Domain.Common;
using Xunit;

namespace Solqaryn.Tests;

public sealed class ActivoContablePolicyTests
{
    private static readonly DateOnly Inicio = new(2026,1,31);
    private static ActivoContablePolicy.Contrato Lineal(decimal costo=100m, decimal residual=10m,
        int meses=3,int decimales=2) => new(ActivoContablePolicy.LineaRectaMensual,costo,residual,
            meses,null,decimales,MidpointRounding.AwayFromZero,Inicio);

    [Fact] public void Lineal_ConciliaRedondeoYResidualSinDeriva()
    {
        var c=Lineal(100m,1m,7);
        decimal previo=0m, total=0m;
        for(int m=1;m<=7;m++)
        {
            var d=ActivoContablePolicy.Mensual(c,m-1,previo,Inicio.AddMonths(m));
            Assert.Equal(m,d.Mes);
            Assert.Equal(c.Costo,d.Acumulado+d.ValorLibro);
            Assert.True(d.ValorLibro>=c.Residual);
            total+=d.Importe;
            previo=d.Acumulado;
        }
        Assert.Equal(99m,total);
        Assert.Equal(1m,c.Costo-previo);
        Assert.Throws<ArgumentException>(()=>ActivoContablePolicy.Mensual(c,7,previo,Inicio.AddMonths(8)));
    }

    [Fact] public void Lineal_NoAceptaMesAnticipadoNiAcumuladoManipulado()
    {
        var c=Lineal();
        Assert.Throws<ArgumentException>(()=>ActivoContablePolicy.Mensual(c,0,0,Inicio.AddDays(1)));
        Assert.Throws<ArgumentException>(()=>ActivoContablePolicy.Mensual(c,1,29,Inicio.AddMonths(2)));
        Assert.Equal(30m,ActivoContablePolicy.Mensual(c,0,0,Inicio.AddMonths(1)).Importe);
    }

    [Fact] public void Produccion_AcumulaSinExcesoYConcilia()
    {
        var c=Lineal() with { Metodo=ActivoContablePolicy.UnidadesProduccion,VidaUnidades=7m };
        var primero=ActivoContablePolicy.Unidades(c,0m,0m,2m,Inicio);
        Assert.Equal(25.71m,primero.Importe);
        var segundo=ActivoContablePolicy.Unidades(c,2m,primero.Acumulado,5m,Inicio.AddDays(1));
        Assert.Equal(90m,segundo.Acumulado);
        Assert.Equal(10m,segundo.ValorLibro);
        Assert.Throws<ArgumentException>(()=>ActivoContablePolicy.Unidades(c,2m,primero.Acumulado,6m,Inicio));
        Assert.Throws<ArgumentException>(()=>ActivoContablePolicy.Unidades(c,2m,25m,1m,Inicio));
        Assert.Throws<ArgumentException>(()=>ActivoContablePolicy.Unidades(c,0m,0m,0m,Inicio));
    }

    [Fact] public void Baja_ConciliaDebeHaberYNoGeneraPago()
    {
        var baja=ActivoContablePolicy.Disponer(Lineal(),60m);
        Assert.Equal(100m,baja.Costo);
        Assert.Equal(60m,baja.DepreciacionAcumulada);
        Assert.Equal(40m,baja.ValorLibro);
        Assert.Equal(baja.Costo,baja.DepreciacionAcumulada+baja.ValorLibro);
        Assert.Throws<ArgumentException>(()=>ActivoContablePolicy.Disponer(Lineal(),91m));
    }

    [Theory]
    [InlineData(0)]
    [InlineData(3)]
    public void MetodoNoAutorizadoSeRechaza(int metodo)
        =>Assert.Throws<ArgumentException>(()=>ActivoContablePolicy.Validar(Lineal() with { Metodo=metodo }));

    [Fact] public void ContratoRechazaPrecisionResidualVidaYRedondeoInvalidos()
    {
        Assert.Throws<ArgumentException>(()=>ActivoContablePolicy.Validar(Lineal(residual:100m)));
        Assert.Throws<ArgumentException>(()=>ActivoContablePolicy.Validar(Lineal(meses:0)));
        Assert.Throws<ArgumentException>(()=>ActivoContablePolicy.Validar(Lineal(decimales:3)));
        Assert.Throws<ArgumentException>(()=>ActivoContablePolicy.Validar(Lineal(costo:100.001m)));
        Assert.Throws<ArgumentException>(()=>ActivoContablePolicy.Validar(Lineal() with { Redondeo=MidpointRounding.ToZero }));
    }

    [Fact] public void MonedaCeroDecimales_ConciliaAunqueExistanCuotasCero()
    {
        var c=Lineal(2m,0m,3,0);
        var a=ActivoContablePolicy.Mensual(c,0,0,Inicio.AddMonths(1));
        var b=ActivoContablePolicy.Mensual(c,1,a.Acumulado,Inicio.AddMonths(2));
        var d=ActivoContablePolicy.Mensual(c,2,b.Acumulado,Inicio.AddMonths(3));
        Assert.Equal(2m,a.Importe+b.Importe+d.Importe);
        Assert.Equal(0m,d.ValorLibro);
    }
}
