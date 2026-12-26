namespace Solqaryn.Domain.ValueObjects;

/// <summary>Una cotización dirigida expresa destino por una unidad de origen.</summary>
public sealed record CotizacionFxVersion(
    int TasaId,int OrigenEspecificacionId,int DestinoEspecificacionId,
    int FuenteId,decimal DestinoPorOrigen,DateTime DesdeUtc,DateTime HastaUtc);

public sealed record ConversionMonetariaSnapshot(
    int TasaId,int OrigenEspecificacionId,int DestinoEspecificacionId,int FuenteId,
    decimal Tasa,DateTime FechaOperacionUtc,decimal ImporteOrigen,
    int DecimalesOrigen,decimal ImporteDestino,int DecimalesDestino)
{
    // Contrato común con columnas monetarias decimal(18,2), incluso si
    // la especificación de origen o destino usa cero decimales.
    public const decimal ImporteMaximo=9999999999999999.99m;

    public static ConversionMonetariaSnapshot Crear(
        CotizacionFxVersion tasa,int origen,int destino,decimal importeOrigen,
        int decimalesOrigen,int decimalesDestino,DateTime operacionUtc)
    {
        ArgumentNullException.ThrowIfNull(tasa);
        if(origen<=0||destino<=0||origen==destino||tasa.TasaId<=0||tasa.FuenteId<=0||
           tasa.OrigenEspecificacionId!=origen||tasa.DestinoEspecificacionId!=destino||
           tasa.DestinoPorOrigen<=0||tasa.DestinoPorOrigen>=10000000000m||decimal.Round(tasa.DestinoPorOrigen,10)!=tasa.DestinoPorOrigen||
           tasa.DesdeUtc.Kind!=DateTimeKind.Utc||tasa.HastaUtc.Kind!=DateTimeKind.Utc||
           operacionUtc.Kind!=DateTimeKind.Utc||tasa.DesdeUtc>=tasa.HastaUtc||
           operacionUtc<tasa.DesdeUtc||operacionUtc>=tasa.HastaUtc)
            throw new InvalidOperationException("No existe una cotización dirigida vigente y autorizada.");
        if(decimalesOrigen is <0 or >2||decimalesDestino is <0 or >2||importeOrigen<=0||importeOrigen>ImporteMaximo||
           Math.Round(importeOrigen,decimalesOrigen,MidpointRounding.AwayFromZero)!=importeOrigen)
            throw new InvalidOperationException("El importe de origen no es representable.");
        var importeDestino=Math.Round(checked(importeOrigen*tasa.DestinoPorOrigen),decimalesDestino,MidpointRounding.AwayFromZero);
        if(importeDestino<=0||importeDestino>ImporteMaximo)throw new InvalidOperationException("La conversión no produce un importe de destino representable.");
        return new(tasa.TasaId,origen,destino,tasa.FuenteId,tasa.DestinoPorOrigen,
            operacionUtc,importeOrigen,decimalesOrigen,importeDestino,decimalesDestino);
    }
}
