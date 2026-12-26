using System.Globalization;

namespace Solqaryn.Domain.ValueObjects;

/// <summary>Presentación estricta. La autoridad de las referencias y del ámbito
/// se comprueba antes en aplicación. Los importes, códigos e instantes no se convierten.</summary>
public sealed class PresentacionRegional
{
    public CultureInfo Cultura {get;}
    public TimeZoneInfo Zona {get;}
    public PresentacionRegional(string locale,string zonaIana)
    {
        if(string.IsNullOrWhiteSpace(locale)||locale.Length>85||locale.Any(char.IsControl)||
            !locale.Contains('-')||locale.Contains('_'))
            throw new ArgumentException("Se requiere un locale explícito y específico.",nameof(locale));
        Cultura=CultureInfo.GetCultureInfo(locale);
        if(Cultura.IsNeutralCulture||string.IsNullOrEmpty(Cultura.Name))
            throw new ArgumentException("Se requiere cultura regional específica.",nameof(locale));
        if(string.IsNullOrWhiteSpace(zonaIana)||zonaIana.Length>100||
            (zonaIana!="UTC"&&!zonaIana.Contains('/'))||zonaIana.Any(char.IsControl)||
            (!TimeZoneInfo.TryConvertIanaIdToWindowsId(zonaIana,out _)&&zonaIana!="UTC"))
            throw new ArgumentException("Selecciona una zona IANA válida.",nameof(zonaIana));
        Zona=TimeZoneInfo.FindSystemTimeZoneById(zonaIana);
    }
    /// <summary>Contrato de intercambio: decimal con punto, sin grupos ni notación ambigua.</summary>
    public static bool TryDecimalIntercambio(string valor,out decimal resultado)
        =>decimal.TryParse(valor,NumberStyles.AllowLeadingSign|NumberStyles.AllowDecimalPoint|NumberStyles.AllowLeadingWhite|NumberStyles.AllowTrailingWhite,CultureInfo.InvariantCulture,out resultado);
    public string Importe(decimal monto,string codigo,int decimales)
    {
        if(codigo.Length!=3||codigo.Any(c=>c<'A'||c>'Z')||decimales is <0 or >2)
            throw new ArgumentException("Unidad monetaria transaccional explícita requerida.");
        // Never guess a currency symbol from the culture. The ISO code belongs
        // to the historical transaction; precision belongs to its specification.
        return monto.ToString("N"+decimales,Cultura)+" "+codigo;
    }
    public string Instante(DateTimeOffset utc)=>TimeZoneInfo.ConvertTime(utc,Zona).ToString("g zzz",Cultura);
    public string FechaCivil(DateOnly fecha)=>fecha.ToString("d",Cultura);
    public RangoDiaUtc DiaCivil(DateOnly fecha)=>LimitesDiaCivil.Calcular(fecha,Zona);
}
