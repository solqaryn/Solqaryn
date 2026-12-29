using Solqaryn.Domain.Common;
using Xunit;

namespace Solqaryn.Tests;
public sealed class ActivoFijoPolicyTests
{
    [Fact] public void CodigoSerieYPlacaNormalizados_SinCaracteresControl()
    {
        Assert.Equal("AF-01",ActivoFijoPolicy.Codigo(" af-01 "));
        Assert.Equal("Á-11",ActivoFijoPolicy.Serie("a\u0301-11"));
        Assert.Null(ActivoFijoPolicy.Placa(" "));
        Assert.Throws<ArgumentException>(()=>ActivoFijoPolicy.Codigo("A\nB"));
        Assert.Throws<ArgumentException>(()=>ActivoFijoPolicy.Nombre("x\u202ey"));
    }
    [Theory]
    [InlineData(0,false,false)]
    [InlineData(6,false,false)]
    [InlineData(3,false,true)]
    public void CategoriaEspecialNoPermiteContratoInvalido(int clase,bool serie,bool placa)=>
        Assert.Throws<ArgumentException>(()=>ActivoFijoPolicy.ValidarCategoria(clase,serie,placa));
    [Fact] public void IdentidadCondicionMonedaFechaYOrigenValidos()
    {
        var f=new DateOnly(2026,12,28);var hoy=f.AddDays(1);
        ActivoFijoPolicy.ValidarActivo(1,true,true,"SERIE","PLACA",f,hoy,f.AddYears(1),12.34m,"HNL","HNL",2,1,2,3,4,null,"DOC-01");
        Assert.Throws<ArgumentException>(()=>ActivoFijoPolicy.ValidarActivo(1,true,true,null,"PLACA",f,hoy,null,12,"USD","USD",2,1,null,null,4,1,null));
        Assert.Throws<ArgumentException>(()=>ActivoFijoPolicy.ValidarActivo(3,false,false,null,"PLACA",f,hoy,null,12,"USD","USD",2,1,null,null,4,1,null));
        Assert.Throws<ArgumentException>(()=>ActivoFijoPolicy.ValidarActivo(5,false,false,null,null,f.AddDays(4),hoy,null,12,"USD","USD",2,1,null,null,4,1,null));
        Assert.Throws<ArgumentException>(()=>ActivoFijoPolicy.ValidarActivo(5,false,false,null,null,f,hoy,null,12.345m,"USD","USD",2,1,null,null,4,1,null));
        Assert.Throws<ArgumentException>(()=>ActivoFijoPolicy.ValidarActivo(5,false,false,null,null,f,hoy,null,12,"USD","HNL",2,1,null,null,4,1,null));
        Assert.Throws<ArgumentException>(()=>ActivoFijoPolicy.ValidarActivo(5,false,false,null,null,f,hoy,null,12,"USD","USD",2,1,3,null,4,null,"D"));
        Assert.Throws<ArgumentException>(()=>ActivoFijoPolicy.ValidarActivo(5,false,false,null,null,f,hoy,null,12,"USD","USD",2,1,null,null,4,null,null));
    }
}
