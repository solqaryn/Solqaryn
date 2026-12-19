using Solqaryn.Application.Exceptions;
using Solqaryn.Application.Services;
using Solqaryn.Domain.Entities;
using Solqaryn.Domain.Enums;
using Xunit;

namespace Solqaryn.Tests;

public sealed class QaFn02P2CuarentenaTests
{
    private static readonly DevolucionClientePlanificadorFisico.Llave Origen = new(11, 12, 13);
    private static Almacen Almacen(int id, TipoAlmacen tipo, int empresa = 7) =>
        new() { Id=id, Tipo=tipo, SucursalId=8, Sucursal=new Sucursal { Id=8, EmpresaId=empresa, Activa=true } };

    [Fact]
    public void Guarda_en_cuarentena_de_la_misma_empresa_sin_cambiar_variante()
    {
        var c = Almacen(30, TipoAlmacen.Cuarentena);
        var u = new UbicacionAlmacen { Id=31, AlmacenId=c.Id, Activa=true };
        var destino = DevolucionClienteDestinoFisico.Resolver(7, Origen, true, c, u);
        Assert.Equal(new DevolucionClientePlanificadorFisico.Llave(11, 30, 31), destino);
        Assert.Throws<BusinessRuleException>(() => DevolucionClienteDestinoFisico.Resolver(7, Origen, true, c,
            new UbicacionAlmacen { Id=42, AlmacenId=99, Activa=true }));
    }

    [Fact]
    public void Rechaza_destino_vendible_ajeno_o_inactivo_si_es_cuarentena()
    {
        Assert.Throws<BusinessRuleException>(() => DevolucionClienteDestinoFisico.Resolver(7, Origen, true,
            Almacen(30, TipoAlmacen.Tienda), null));
        Assert.Throws<BusinessRuleException>(() => DevolucionClienteDestinoFisico.Resolver(7, Origen, true,
            Almacen(30, TipoAlmacen.Cuarentena, empresa: 9), null));
        var fuera = Almacen(30, TipoAlmacen.Cuarentena);
        fuera.Activo=false;
        Assert.Throws<BusinessRuleException>(() => DevolucionClienteDestinoFisico.Resolver(7, Origen, true, fuera, null));
    }

    [Fact]
    public void Apta_vuelve_a_la_misma_posicion_no_a_otro_almacen()
    {
        var a = Almacen(12, TipoAlmacen.Bodega);
        var u = new UbicacionAlmacen { Id=13, AlmacenId=12, Activa=true };
        Assert.Equal(Origen, DevolucionClienteDestinoFisico.Resolver(7, Origen, false, a, u));
        Assert.Throws<BusinessRuleException>(() => DevolucionClienteDestinoFisico.Resolver(7, Origen, false, a, null));
        Assert.Throws<BusinessRuleException>(() => DevolucionClienteDestinoFisico.Resolver(7, Origen, false,
            Almacen(12, TipoAlmacen.Cuarentena), u));
    }

    [Fact]
    public void Serie_en_cuarentena_no_puede_reservarse_venderse_ni_usar_transito_para_liberarla()
    {
        var serie = new SerieInventario { ProductoVarianteId=11 };
        serie.ConfigurarIdentidad("QA-SERIE-RET");
        serie.Vender();
        serie.ReingresarPorDevolucionCliente(cuarentena:true);
        Assert.Equal(EstadoSerieInventario.EnCuarentena, serie.Estado);
        Assert.Throws<InvalidOperationException>(serie.Reservar);
        Assert.Throws<InvalidOperationException>(serie.Vender);
        Assert.Throws<InvalidOperationException>(serie.MarcarEnTransito);
        serie.RevertirReingresoPorDevolucionCliente(cuarentena:true);
        Assert.Equal(EstadoSerieInventario.Vendida, serie.Estado);
        Assert.Throws<InvalidOperationException>(() => serie.RevertirReingresoPorDevolucionCliente(cuarentena:true));
    }

    [Fact]
    public void No_anula_serie_apta_si_una_operacion_posterior_la_reservo()
    {
        var serie = new SerieInventario { ProductoVarianteId=11 };
        serie.Vender();
        serie.ReingresarPorDevolucionCliente(cuarentena:false);
        serie.Reservar();
        Assert.Throws<InvalidOperationException>(() => serie.RevertirReingresoPorDevolucionCliente(cuarentena:false));
        Assert.Equal(EstadoSerieInventario.Reservada, serie.Estado);
    }
}
