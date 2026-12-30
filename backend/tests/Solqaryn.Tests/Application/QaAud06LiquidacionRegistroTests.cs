using Solqaryn.Domain.Entities;
using Solqaryn.Domain.Entities.Bancos;
using Solqaryn.Domain.Enums;
using Solqaryn.Domain.ValueObjects;
using Xunit;

namespace Solqaryn.Tests.Application;

public sealed class QaAud06LiquidacionRegistroTests
{
    private static readonly DateTime Fecha = new(2026,12,30,5,0,0,DateTimeKind.Utc);
    private const int Base=1, Secundaria=2, Origen=11, Destino=12, Actor=4, Empresa=5;
    private static readonly string Clave=new('a',64), Huella=new('b',64);
    private static LiquidacionMonetariaOperacion Operacion(FinalidadLiquidacionFx finalidad,bool inversa=false)
        => LiquidacionMonetariaOperacion.Confirmar(finalidad,Base,
            new CotizacionFxVersion(3,inversa?Secundaria:Base,inversa?Base:Secundaria,6,inversa?25m:.04m,Fecha,Fecha.AddHours(1)),
            inversa?Secundaria:Base,inversa?Base:Secundaria,inversa?4m:100m,2,2,3,inversa?100m:4m,Fecha);

    private static LiquidacionMonetariaRegistro Registro(FinalidadLiquidacionFx finalidad,bool inversa=false)
    {
        var r=LiquidacionMonetariaRegistro.Crear(Empresa,Actor,Operacion(finalidad,inversa),2,
            finalidad==FinalidadLiquidacionFx.CobroFactura?null:Origen,
            finalidad==FinalidadLiquidacionFx.PagoObligacion?null:Destino,
            finalidad==FinalidadLiquidacionFx.CobroFactura?31:null,
            finalidad==FinalidadLiquidacionFx.PagoObligacion?32:null,Clave,Huella);
        // Simula exclusivamente la identidad generada por persistencia; no una prueba de MySQL.
        typeof(LiquidacionMonetariaRegistro).GetProperty(nameof(r.Id))!.SetValue(r,99);
        return r;
    }
    private static MovimientoFinanciero Pata(int cuenta,TipoMovimientoFinanciero tipo,
        CategoriaMovimientoFinanciero categoria=CategoriaMovimientoFinanciero.Otro)
        => new(){Fecha=Fecha,Tipo=tipo,Categoria=categoria,Monto=100m,ModuloOrigen="Bancos",
            ReferenciaId=cuenta,CreadoPorUsuarioId=Actor,Estado=EstadoMovimientoFinanciero.Pagado};

    [Theory]
    [InlineData(false)]
    [InlineData(true)]
    public void Transferencia_conserva_unidad_contable_y_dos_importes_nativos(bool inversa)
    {
        var r=Registro(FinalidadLiquidacionFx.TransferenciaBancaria,inversa);
        var salida=Pata(Origen,TipoMovimientoFinanciero.Egreso);
        var entrada=Pata(Destino,TipoMovimientoFinanciero.Ingreso);
        salida.VincularLiquidacionMonetaria(r,Origen);
        entrada.VincularLiquidacionMonetaria(r,Destino);
        Assert.Equal(100m,salida.Monto);
        Assert.Equal(100m,entrada.Monto);
        Assert.Equal((decimal?)(inversa?4m:100m),salida.MontoCuenta);
        Assert.Equal((decimal?)(inversa?100m:4m),entrada.MontoCuenta);
        Assert.Equal((int?)99,salida.LiquidacionMonetariaId);
        Assert.Equal((int?)99,entrada.LiquidacionMonetariaId);
        Assert.Throws<InvalidOperationException>(()=>salida.VincularLiquidacionMonetaria(r,Origen));
        Assert.Throws<InvalidOperationException>(()=>r.ImporteCuenta(7));
    }

    [Fact]
    public void Cobro_y_pago_vinculan_documento_y_sentido_exactos()
    {
        var cobro=Registro(FinalidadLiquidacionFx.CobroFactura);
        var ingreso=Pata(Destino,TipoMovimientoFinanciero.Ingreso,CategoriaMovimientoFinanciero.Venta);
        ingreso.EsAutomatico=true;ingreso.CobroFacturaPagoId=31;
        ingreso.VincularLiquidacionMonetaria(cobro,Destino);
        Assert.Equal((decimal?)4m,ingreso.MontoCuenta);

        var pago=Registro(FinalidadLiquidacionFx.PagoObligacion);
        var egreso=Pata(Origen,TipoMovimientoFinanciero.Egreso,CategoriaMovimientoFinanciero.Compra);
        egreso.EsAutomatico=true;egreso.PagoProveedorAplicacionId=32;
        egreso.VincularLiquidacionMonetaria(pago,Origen);
        Assert.Equal((decimal?)4m,egreso.MontoCuenta);
        Assert.Equal(100m,egreso.Monto);

        var otro=Pata(Destino,TipoMovimientoFinanciero.Ingreso,CategoriaMovimientoFinanciero.Venta);
        otro.EsAutomatico=true;otro.CobroFacturaPagoId=32;
        Assert.Throws<InvalidOperationException>(()=>otro.VincularLiquidacionMonetaria(cobro,Destino));
    }

    [Fact]
    public void Rechaza_pata_ajena_invertida_alterada_o_preexistente()
    {
        var r=Registro(FinalidadLiquidacionFx.TransferenciaBancaria);
        var invertida=Pata(Origen,TipoMovimientoFinanciero.Ingreso);
        Assert.Throws<InvalidOperationException>(()=>invertida.VincularLiquidacionMonetaria(r,Origen));
        var ajena=Pata(Origen,TipoMovimientoFinanciero.Egreso);ajena.CreadoPorUsuarioId=8;
        Assert.Throws<InvalidOperationException>(()=>ajena.VincularLiquidacionMonetaria(r,Origen));
        var monto=Pata(Origen,TipoMovimientoFinanciero.Egreso);monto.Monto=99.99m;
        Assert.Throws<InvalidOperationException>(()=>monto.VincularLiquidacionMonetaria(r,Origen));
        var vieja=Pata(Origen,TipoMovimientoFinanciero.Egreso);vieja.Id=100;
        Assert.Throws<InvalidOperationException>(()=>vieja.VincularLiquidacionMonetaria(r,Origen));
        Assert.Null(vieja.LiquidacionMonetariaId);Assert.Null(vieja.MontoCuenta);
        var fecha=Pata(Origen,TipoMovimientoFinanciero.Egreso);fecha.Fecha=Fecha.AddSeconds(1);
        Assert.Throws<InvalidOperationException>(()=>fecha.VincularLiquidacionMonetaria(r,Origen));
    }

    [Fact]
    public void Rechaza_forma_incompleta_y_version_no_acreditada()
    {
        var o=Operacion(FinalidadLiquidacionFx.TransferenciaBancaria);
        Assert.Throws<InvalidOperationException>(()=>LiquidacionMonetariaRegistro.Crear(Empresa,Actor,o,2,Origen,Origen,null,null,Clave,Huella));
        Assert.Throws<InvalidOperationException>(()=>LiquidacionMonetariaRegistro.Crear(Empresa,Actor,o,0,Origen,Destino,null,null,Clave,Huella));
        Assert.Throws<InvalidOperationException>(()=>LiquidacionMonetariaRegistro.Crear(Empresa,Actor,o,2,Origen,Destino,31,null,Clave,Huella));
        Assert.Throws<InvalidOperationException>(()=>LiquidacionMonetariaRegistro.Crear(Empresa,Actor,o,2,Origen,Destino,null,null,"sin hash",Huella));
    }
}
