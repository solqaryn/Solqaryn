using System.Globalization;
using System;
using System.Linq;

namespace Solqaryn.Application.Services;

/// <summary>
/// Presenta la moneda persistida sin convertir ni recalcular importes.
/// </summary>
public static class FacturaMonedaFormato
{
    public static string Importe(string? moneda, decimal monto,string? locale=null,int? decimales=null)
    {
        var codigo = moneda?.Trim().ToUpperInvariant();
        if (codigo is null || codigo.Length != 3 || codigo.Any(c => c < 'A' || c > 'Z'))
            throw new InvalidOperationException("La factura no tiene una moneda válida.");

        var prefijo = codigo == "HNL" ? "L." : codigo;
        var cultura=CultureInfo.InvariantCulture;
        if(!string.IsNullOrWhiteSpace(locale))
        {
            try{var c=CultureInfo.GetCultureInfo(locale);if(!c.IsNeutralCulture)cultura=c;}
            catch(CultureNotFoundException){}
        }
        var precision=decimales is >=0 and <=2?decimales.Value:2;
        return $"{prefijo} {monto.ToString("N"+precision,cultura)}"+(codigo=="HNL"&&locale is not null?" HNL":"");
    }
    public static string Fecha(DateTime fecha,string? locale,string? zona)
    {
        var instante=new DateTimeOffset(fecha.Kind==DateTimeKind.Local?fecha.ToUniversalTime():DateTime.SpecifyKind(fecha,DateTimeKind.Utc));
        if(locale is not null&&zona is not null)
        {
            try{return new Solqaryn.Domain.ValueObjects.PresentacionRegional(locale,zona).Instante(instante);}
            catch(ArgumentException){}
        }
        if(zona is not null&&TimeZoneInfo.TryFindSystemTimeZoneById(zona,out var tz))
            instante=TimeZoneInfo.ConvertTime(instante,tz);
        return instante.ToString("yyyy-MM-dd HH:mm zzz",CultureInfo.InvariantCulture);
    }
}
