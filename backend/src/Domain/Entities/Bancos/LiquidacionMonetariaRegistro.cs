using Solqaryn.Domain.ValueObjects;
using Solqaryn.Domain.Enums;

namespace Solqaryn.Domain.Entities.Bancos;

/// <summary>Snapshot inmutable de una liquidación interna. No representa una orden a un banco.</summary>
public sealed class LiquidacionMonetariaRegistro
{
    private LiquidacionMonetariaRegistro() { }
    public int Id {get;private set;}
    public int EmpresaId {get;private set;}
    public int ActorId {get;private set;}
    public FinalidadLiquidacionFx Finalidad {get;private set;}
    public int TasaId {get;private set;}
    public long TasaRevision {get;private set;}
    public int FuenteId {get;private set;}
    public int BaseEspecificacionId {get;private set;}
    public int OrigenEspecificacionId {get;private set;}
    public int DestinoEspecificacionId {get;private set;}
    public decimal Tasa {get;private set;}
    public DateTime FechaOperacionUtc {get;private set;}
    public decimal ImporteOrigen {get;private set;}
    public decimal ImporteDestino {get;private set;}
    public decimal ImporteBase {get;private set;}
    public int DecimalesOrigen {get;private set;}
    public int DecimalesDestino {get;private set;}
    public int? CuentaOrigenId {get;private set;}
    public int? CuentaDestinoId {get;private set;}
    public int? FacturaPagoId {get;private set;}
    public int? PagoProveedorAplicacionId {get;private set;}
    public string ClaveIdempotenciaHash {get;private set;}="";
    public string HuellaSolicitud {get;private set;}="";

    public static LiquidacionMonetariaRegistro Crear(int empresa,int actor,LiquidacionMonetariaOperacion operacion,
        long tasaRevision,int? cuentaOrigen,int? cuentaDestino,int? facturaPago,int? pagoProveedor,
        string claveHash,string huella)
    {
        ArgumentNullException.ThrowIfNull(operacion);
        static bool HashValido(string valor)=>valor is {Length:64}&&valor.All(c=>c is >= '0' and <= '9' or >= 'a' and <= 'f');
        if(empresa<=0||actor<=0||tasaRevision<=0||!HashValido(claveHash)||!HashValido(huella))
            throw new InvalidOperationException("La liquidación requiere identidad, versión y solicitud exactas.");
        bool forma=operacion.Finalidad switch
        {
            FinalidadLiquidacionFx.TransferenciaBancaria=>cuentaOrigen is >0&&cuentaDestino is >0&&cuentaOrigen!=cuentaDestino&&facturaPago is null&&pagoProveedor is null,
            FinalidadLiquidacionFx.CobroFactura=>cuentaOrigen is null&&cuentaDestino is >0&&facturaPago is >0&&pagoProveedor is null,
            FinalidadLiquidacionFx.PagoObligacion=>cuentaOrigen is >0&&cuentaDestino is null&&facturaPago is null&&pagoProveedor is >0,
            _=>false
        };
        if(!forma)throw new InvalidOperationException("La finalidad monetaria no corresponde a sus vínculos.");
        var c=operacion.Conversion;
        return new LiquidacionMonetariaRegistro
        {
            EmpresaId=empresa,ActorId=actor,Finalidad=operacion.Finalidad,TasaId=c.TasaId,TasaRevision=tasaRevision,
            FuenteId=c.FuenteId,BaseEspecificacionId=operacion.BaseEspecificacionId,
            OrigenEspecificacionId=c.OrigenEspecificacionId,DestinoEspecificacionId=c.DestinoEspecificacionId,
            Tasa=c.Tasa,FechaOperacionUtc=c.FechaOperacionUtc,ImporteOrigen=c.ImporteOrigen,ImporteDestino=c.ImporteDestino,
            ImporteBase=operacion.ImporteBase,DecimalesOrigen=c.DecimalesOrigen,DecimalesDestino=c.DecimalesDestino,
            CuentaOrigenId=cuentaOrigen,CuentaDestinoId=cuentaDestino,FacturaPagoId=facturaPago,PagoProveedorAplicacionId=pagoProveedor,
            ClaveIdempotenciaHash=claveHash,HuellaSolicitud=huella
        };
    }

    /// <summary>Comprueba la forma exacta de la pata; no acredita el tenant ni la tasa.</summary>
    public void ValidarMovimiento(MovimientoFinanciero movimiento,int cuenta)
    {
        ArgumentNullException.ThrowIfNull(movimiento);
        bool corresponde=Finalidad switch
        {
            FinalidadLiquidacionFx.TransferenciaBancaria=>
                !movimiento.EsAutomatico&&movimiento.Categoria==CategoriaMovimientoFinanciero.Otro&&
                movimiento.CobroFacturaPagoId is null&&movimiento.PagoProveedorAplicacionId is null&&
                ((cuenta==CuentaOrigenId&&movimiento.Tipo==TipoMovimientoFinanciero.Egreso)||
                 (cuenta==CuentaDestinoId&&movimiento.Tipo==TipoMovimientoFinanciero.Ingreso)),
            FinalidadLiquidacionFx.CobroFactura=>
                cuenta==CuentaDestinoId&&movimiento.Tipo==TipoMovimientoFinanciero.Ingreso&&
                movimiento.EsAutomatico&&movimiento.Categoria==CategoriaMovimientoFinanciero.Venta&&
                movimiento.CobroFacturaPagoId==FacturaPagoId&&movimiento.PagoProveedorAplicacionId is null,
            FinalidadLiquidacionFx.PagoObligacion=>
                cuenta==CuentaOrigenId&&movimiento.Tipo==TipoMovimientoFinanciero.Egreso&&
                movimiento.EsAutomatico&&movimiento.Categoria==CategoriaMovimientoFinanciero.Compra&&
                movimiento.PagoProveedorAplicacionId==PagoProveedorAplicacionId&&movimiento.CobroFacturaPagoId is null,
            _=>false
        };
        if(!corresponde||movimiento.ModuloOrigen!="Bancos"||movimiento.ReferenciaId!=cuenta||
            movimiento.CreadoPorUsuarioId!=ActorId||movimiento.Monto!=ImporteBase||
            movimiento.Fecha!=FechaOperacionUtc||movimiento.Estado!=EstadoMovimientoFinanciero.Pagado)
            throw new InvalidOperationException("La pata bancaria no corresponde al snapshot confirmado.");
    }

    // Un pago proveedor consume cuenta nativa de destino de la cotización (el documento origina en moneda base).
    public decimal ImporteCuenta(int cuenta)
    {
        if(Finalidad==FinalidadLiquidacionFx.TransferenciaBancaria&&cuenta==CuentaOrigenId)return ImporteOrigen;
        if((Finalidad!=FinalidadLiquidacionFx.PagoObligacion&&cuenta==CuentaDestinoId)||
            (Finalidad==FinalidadLiquidacionFx.PagoObligacion&&cuenta==CuentaOrigenId))return ImporteDestino;
        throw new InvalidOperationException("La cuenta no corresponde a la liquidación original.");
    }
}
