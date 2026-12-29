using Solqaryn.Domain.Common;
using Xunit;
using P=Solqaryn.Domain.Common.ActivoCicloPolicy;
namespace Solqaryn.Tests;

public sealed class ActivoCicloPolicyTests
{
    private static readonly DateOnly Compra=new(2026,12,1),Hoy=new(2026,12,29);
    private static P.Evento Evento(int tipo,bool doc=false)=>new(tipo,Hoy,null,null,null,null,null,null,null,null,false,false,doc);
    private static P.Proyeccion Aplicar(P.Proyeccion p,P.Evento e,int clase=1)=>P.Aplicar(p,e,clase,Compra,null,Hoy);
    [Fact] public void Reparacion_no_permite_baja_ni_traslado_hasta_cierre_documentado()
    {
        var inicial=Aplicar(P.Inicial(),Evento(P.AbrirReparacion));
        Assert.Equal(P.EnReparacion,inicial.Estado);
        Assert.Throws<ArgumentException>(()=>Aplicar(inicial,Evento(P.Disponer,true)));
        Assert.Throws<ArgumentException>(()=>Aplicar(inicial,Evento(P.Trasladar) with{Destino=true}));
        Assert.Throws<ArgumentException>(()=>Aplicar(inicial,Evento(P.CerrarReparacion)));
        var terminado=Aplicar(inicial,Evento(P.CerrarReparacion,true) with{Costo=25.50m,Condicion=2});
        Assert.Equal(P.Operativo,terminado.Estado);
        var baja=Aplicar(terminado,Evento(P.Disponer,true));
        Assert.Equal(P.Dispuesto,baja.Estado);
        Assert.Throws<ArgumentException>(()=>Aplicar(baja,Evento(P.Inspeccionar,true) with{Condicion=1}));
    }
    [Fact] public void Programacion_y_lecturas_monotonicas_generan_alertas()
    {
        var p=Aplicar(P.Inicial(),Evento(P.ProgramarMantenimiento) with{Kilometros=100,ProximosKilometros=120});
        Assert.False(P.Alerta(p,Hoy));Assert.Throws<ArgumentException>(()=>Aplicar(p,Evento(P.Inspeccionar,true) with{Kilometros=99,Condicion=1}));
        p=Aplicar(p,Evento(P.Inspeccionar,true) with{Kilometros=120,Condicion=1});
        Assert.True(P.Alerta(p,Hoy));
        p=Aplicar(p,Evento(P.AbrirMantenimiento));
        Assert.Equal(P.EnMantenimiento,p.Estado);
        p=Aplicar(p,Evento(P.CerrarMantenimiento,true) with{ProximaFecha=Hoy.AddDays(10),Condicion=1});
        Assert.False(P.Alerta(p,Hoy));Assert.True(P.Alerta(p,Hoy.AddDays(10)));
    }
    [Fact] public void Garantia_asignacion_y_traslado_son_eventos_distintos()
    {
        var p=P.Inicial();
        Assert.Throws<ArgumentException>(()=>Aplicar(p,Evento(P.Asignar)));
        Assert.Throws<ArgumentException>(()=>Aplicar(p,Evento(P.Trasladar) with{Custodio=true}));
        Assert.Throws<ArgumentException>(()=>Aplicar(p,Evento(P.Garantia,true)));
        Assert.Throws<ArgumentException>(()=>Aplicar(p,Evento(P.Garantia) with{GarantiaHasta=Hoy.AddDays(90)}));
        Assert.Equal(P.Operativo,Aplicar(p,Evento(P.Garantia,true) with{GarantiaHasta=Hoy.AddDays(90)}).Estado);
        Assert.Equal(P.Operativo,Aplicar(p,Evento(P.Asignar) with{Custodio=true}).Estado);
        Assert.Equal(P.Operativo,Aplicar(p,Evento(P.Trasladar) with{Destino=true}).Estado);
    }
    [Fact] public void Rechaza_fechas_de_futuro_lecturas_ajenas_y_costos_invalidos()
    {
        Assert.Throws<ArgumentException>(()=>Aplicar(P.Inicial(),Evento(P.Asignar) with{Fecha=Hoy.AddDays(1),Custodio=true}));
        Assert.Throws<ArgumentException>(()=>Aplicar(P.Inicial(),Evento(P.Inspeccionar,true) with{Kilometros=50,Condicion=1},2));
        Assert.Throws<ArgumentException>(()=>Aplicar(P.Inicial(),Evento(P.Inspeccionar,true) with{Horas=1,Condicion=1},4));
        Assert.Throws<ArgumentException>(()=>Aplicar(P.Inicial(),Evento(P.Disponer,true) with{Costo=-1}));
        Assert.Throws<ArgumentException>(()=>Aplicar(P.Inicial(),Evento(P.ProgramarMantenimiento) with{ProximaFecha=Hoy}));
        Assert.Throws<ArgumentException>(()=>P.Aplicar(P.Inicial(),Evento(P.Asignar) with{Custodio=true,Fecha=Hoy.AddDays(-1)},1,Compra,Hoy,Hoy));
    }
}
