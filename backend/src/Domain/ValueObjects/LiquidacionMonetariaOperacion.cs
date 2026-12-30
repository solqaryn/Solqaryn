namespace Solqaryn.Domain.ValueObjects;

/// <summary>Finalidad comprobada por la aplicación; no es autoridad de tenant ni de tasa.</summary>
public enum FinalidadLiquidacionFx
{
    TransferenciaBancaria = 1,
    CobroFactura = 2,
    PagoObligacion = 3
}

/// <summary>
/// Importe contable en la moneda base y las dos unidades nativas de una operación
/// interna. Reutiliza la conversión dirigida GEO-06; no deduce tasas inversas ni
/// aplica cambio adicional. La aplicación debe resolver y bloquear las referencias
/// acreditadas, la cuenta, el período y el documento antes de confirmar.
/// </summary>
public sealed class LiquidacionMonetariaOperacion
{
    private LiquidacionMonetariaOperacion(FinalidadLiquidacionFx finalidad,
        int baseEspecificacionId, ConversionMonetariaSnapshot conversion)
    {
        Finalidad = finalidad;
        BaseEspecificacionId = baseEspecificacionId;
        Conversion = conversion;
    }

    public FinalidadLiquidacionFx Finalidad { get; }
    public int BaseEspecificacionId { get; }
    public ConversionMonetariaSnapshot Conversion { get; }
    public decimal ImporteBase => Conversion.OrigenEspecificacionId == BaseEspecificacionId
        ? Conversion.ImporteOrigen : Conversion.ImporteDestino;

    /// <summary>Importe de la pata nativa; el consumidor debe acreditar la cuenta exacta.</summary>
    public decimal ImporteEn(int especificacionId)
    {
        if (especificacionId == Conversion.OrigenEspecificacionId) return Conversion.ImporteOrigen;
        if (especificacionId == Conversion.DestinoEspecificacionId) return Conversion.ImporteDestino;
        throw new InvalidOperationException("La unidad solicitada no pertenece a la liquidación original.");
    }

    public static LiquidacionMonetariaOperacion Confirmar(
        FinalidadLiquidacionFx finalidad, int baseEspecificacionId, CotizacionFxVersion tasa,
        int origen, int destino, decimal importeOrigen, int decimalesOrigen, int decimalesDestino,
        int tasaEsperadaId, decimal importeDestinoEsperado, DateTime operacionUtc)
    {
        if (!Enum.IsDefined(finalidad) || baseEspecificacionId <= 0 ||
            (origen != baseEspecificacionId && destino != baseEspecificacionId) ||
            (finalidad != FinalidadLiquidacionFx.TransferenciaBancaria && origen != baseEspecificacionId))
            throw new InvalidOperationException("La operación requiere la unidad base autorizada y el sentido acreditado.");
        if (tasaEsperadaId <= 0 || tasa is null || tasa.TasaId != tasaEsperadaId)
            throw new InvalidOperationException("La cotización confirmada no coincide con la versión esperada.");
        var conversion = ConversionMonetariaSnapshot.Crear(tasa, origen, destino, importeOrigen,
            decimalesOrigen, decimalesDestino, operacionUtc);
        if (conversion.ImporteDestino != importeDestinoEsperado)
            throw new InvalidOperationException("El importe liquidado cambió. Confirme una cotización vigente.");
        return new LiquidacionMonetariaOperacion(finalidad, baseEspecificacionId, conversion);
    }
}
