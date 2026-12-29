using Solqaryn.Domain.Common;
using Solqaryn.Domain.Entities;
using Solqaryn.Domain.Enums;
using Xunit;

namespace Solqaryn.Tests;

public sealed class CustodiaSerieTransferenciaTests
{
    [Fact]
    public void Traslado_Venta_Devolucion_ConservaIdentidadYOrigen()
    {
        var identidad=new IdentidadCustodiaComercial(1,2,3,null,null,4);
        var c=new CustodiaTrazableComercial(identidad,10,1);
        var despacho=new EventoCustodiaComercial(EtapaCustodiaComercial.DespachoTransferencia,11,1);
        Assert.True(c.Aplicar(identidad,despacho));Assert.Equal(0,c.Disponible);
        Assert.False(c.Aplicar(identidad,despacho));
        Assert.Throws<InvalidOperationException>(()=>c.Aplicar(identidad,new(EtapaCustodiaComercial.Reserva,12,1)));
        Assert.Throws<InvalidOperationException>(()=>c.Aplicar(identidad,new(EtapaCustodiaComercial.RecepcionTransferencia,99,1)));
        Assert.True(c.Aplicar(identidad,new(EtapaCustodiaComercial.RecepcionTransferencia,11,1)));
        Assert.Equal(1,c.Disponible);
        Assert.True(c.Aplicar(identidad,new(EtapaCustodiaComercial.Reserva,12,1)));
        Assert.True(c.Aplicar(identidad,new(EtapaCustodiaComercial.Salida,13,1,DetalleReservaId:12)));
        Assert.Equal(0,c.Disponible);
        Assert.True(c.Aplicar(identidad,new(EtapaCustodiaComercial.DevolucionClienteApta,14,1,DetalleSalidaOriginalId:13)));
        Assert.Equal(1,c.Disponible);
        Assert.Equal(identidad,c.Identidad);Assert.Equal(10,c.Historial[0].DetalleOrigenId);
    }
    [Fact]
    public void BajaNoInterrumpeCustodiaNiReserva()
    {
        var s = new SerieInventario { ProductoVarianteId = 1 };s.ConfigurarIdentidad("SINTETICA-QA");
        s.Reservar();Assert.Throws<InvalidOperationException>(()=>s.DarDeBaja());
        s.LiberarReserva();s.MarcarEnTransito();Assert.Throws<InvalidOperationException>(()=>s.DarDeBaja());
        Assert.Equal(EstadoSerieInventario.EnTransito,s.Estado);s.RecibirDeTransito();Assert.Equal(EstadoSerieInventario.Disponible,s.Estado);
    }
    [Fact]
    public void Cancelacion_Exacta_NoDuplicada()
    {
        var identidad=new IdentidadCustodiaComercial(1,2,3,null,5,4);
        var c=new CustodiaTrazableComercial(identidad,10,1);
        c.Aplicar(identidad,new(EtapaCustodiaComercial.DespachoTransferencia,11,1));
        Assert.Throws<InvalidOperationException>(()=>c.Aplicar(identidad,new(EtapaCustodiaComercial.CancelacionTransferencia,12,1)));
        var cancelacion=new EventoCustodiaComercial(EtapaCustodiaComercial.CancelacionTransferencia,11,1);
        Assert.True(c.Aplicar(identidad,cancelacion));Assert.False(c.Aplicar(identidad,cancelacion));
        Assert.Equal(1,c.Disponible);
        Assert.Throws<InvalidOperationException>(()=>c.Aplicar(identidad,new(EtapaCustodiaComercial.RecepcionTransferencia,11,1)));
    }
}
